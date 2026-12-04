// domain/references/checkReuse.ts
//
// When a background check ("Is this person real?") is run again, and when the stored
// one is shown instead.
//
// A NEW CHECK COSTS MONEY. It is a web search plus two model calls (about 47k input
// tokens) and, for an Instagram handle, a SocialCrawl credit. Reading a stored check
// costs nothing, so a stored check is shown whenever it is recent enough. Two windows
// decide it:
//
//   * CHECK_REUSE_MS (7 days): a stored check is shown for this long before a visit
//     runs it again. New runs set `identity_check_runs.expires_at` from it.
//   * CHECK_REFRESH_FLOOR_MS (24 hours): a check younger than this is shown even when
//     Refresh is asked for. The public route applies it, so however many visitors,
//     reloads or "thin" re-reads ask, one person costs at most one new check a day.
//     Internal tools (the profiling script) pass 0 and can always run a new one.
//
// The daily caps on new checks (per visitor and for the whole site) are the other half,
// in `lib/rateLimitDb.ts`; they are asked only when this says 'fresh'.
//
// Pure: no I/O.

/** How long a stored check is shown before a visit runs it again. */
export const CHECK_REUSE_MS = 7 * 24 * 60 * 60 * 1000;

/** How old a stored check must be before Refresh runs a new one (public route). */
export const CHECK_REFRESH_FLOOR_MS = 24 * 60 * 60 * 1000;

/** The newest stored check for a person, as far as reuse is concerned. */
export interface StoredCheckTimes {
  /** `identity_check_runs.created_at`: when the check ran. */
  createdAt: string;
  /** `identity_check_runs.expires_at`: until when a visit shows it without asking. */
  expiresAt: string;
}

export type CheckRunDecision = 'reuse' | 'fresh';

/**
 * Whether to show the newest stored check or run a new one.
 *
 * An unreadable timestamp counts as old, so a bad row is replaced rather than shown
 * for ever.
 */
export function decideCheckRun(input: {
  newest: StoredCheckTimes | null;
  now: Date;
  /** Refresh was asked for: a person, or a page replacing a stored check it cannot use. */
  forceRefresh: boolean;
  /** A check younger than this is reused even on Refresh. 0 lets Refresh always run. */
  minRefreshAgeMs: number;
}): CheckRunDecision {
  if (!input.newest) return 'fresh';
  const now = input.now.getTime();

  const createdAt = Date.parse(input.newest.createdAt);
  if (Number.isFinite(createdAt) && now - createdAt < input.minRefreshAgeMs) return 'reuse';
  if (input.forceRefresh) return 'fresh';

  const expiresAt = Date.parse(input.newest.expiresAt);
  return Number.isFinite(expiresAt) && expiresAt > now ? 'reuse' : 'fresh';
}
