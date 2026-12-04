// lib/rateLimitDb.ts
//
// A rate limit that holds across serverless instances (ESC-03 layer 4).
//
// `lib/rateLimit.ts` counts in process memory, so a burst spread over cold starts and
// regions is never counted as one: a stolen-card tester could add cards and attempt
// payments as fast as instances spin up. This one counts in Postgres through
// `cardtrade.consume_rate_limit` (0140, service role only).
//
// FAILS OPEN, deliberately, and logs once per failure. It is a brake on bursts, not a
// gate: a database hiccup must never stop an honest member paying. The refusal code is
// the existing `rate-limited`, so the member sees the same copy as every other limit.

import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { logBackgroundFailure } from '@/lib/errors/errorLog';

/**
 * The guarded paths and their limits: the money paths per member per hour (design
 * ESC-03), and new background checks per visitor and for the whole site per day.
 */
export const DB_RATE_LIMITS = {
  beginCardSetup: { limit: 5, windowSeconds: 3_600 },
  acceptCashSaleTerms: { limit: 10, windowSeconds: 3_600 },
  createDealInvite: { limit: 10, windowSeconds: 3_600 },
  claimDealInvite: { limit: 10, windowSeconds: 3_600 },
  initiateCashSale: { limit: 20, windowSeconds: 3_600 },
  // A NEW background check is a web search plus two model calls (about 47k input
  // tokens), so new ones are capped per visitor (member id, else IP, hashed by the
  // route) and for the whole site (key `all`). The window is a UTC day. Reading a
  // stored check is free and never counted (`domain/references/checkReuse.ts`).
  referenceCheckVisitor: { limit: 15, windowSeconds: 86_400 },
  referenceCheckSite: { limit: 100, windowSeconds: 86_400 },
} as const;

export type DbRateLimitName = keyof typeof DB_RATE_LIMITS;

/** The slice of the admin client this module calls. Injectable for tests. */
export interface RateLimitRpcClient {
  rpc(
    fn: 'consume_rate_limit',
    args: { p_key: string; p_limit: number; p_window_seconds: number },
  ): PromiseLike<{ data: boolean | null; error: { message: string } | null }>;
}

/**
 * Count one attempt for `memberId` on `name`. True while within the limit, and true
 * (logged) when the count could not be taken. `memberId` is any stable identifier: the
 * background-check limits pass a hashed visitor, or `all` for the site-wide count.
 */
export async function consumeDbRateLimit(
  name: DbRateLimitName,
  memberId: string,
  client?: RateLimitRpcClient,
): Promise<boolean> {
  const { limit, windowSeconds } = DB_RATE_LIMITS[name];
  try {
    // Created inside the try: a client that cannot be built (missing env) must fail
    // OPEN like any other limiter outage, not take the action down with it.
    const rpcClient = client ?? (createAdminClient() as unknown as RateLimitRpcClient);
    const { data, error } = await rpcClient.rpc('consume_rate_limit', {
      p_key: `${name}:${memberId}`,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) throw new Error(error.message);
    return data !== false;
  } catch (error) {
    await logBackgroundFailure({
      name: 'ratelimit.db',
      errorCode: 'RATE_LIMIT_UNAVAILABLE',
      error,
      context: { limit: name },
    });
    return true;
  }
}
