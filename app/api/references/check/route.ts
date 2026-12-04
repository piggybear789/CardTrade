// app/api/references/check/route.ts
//
// Public, rate-limited API for running and polling "Is this person real?" background
// checks across eBay, Sherlock OSINT, pgvector/graph similarity, and anonymized
// scam-report fingerprints.
//
// COST. Anyone may read a check and anyone may start one, but a NEW check is a web search
// plus two model calls, so this route applies the cost rules (`freshRunPolicy`): a stored
// check is shown for 7 days, Refresh runs a new one at most once a day per person, and new
// checks are capped per visitor and for the whole site each day (`lib/rateLimitDb.ts`).
//
// WHAT IT ACCEPTS. Only what the check panel sends: who to look up and where. The
// orchestrator can also take a pasted DM, payment details, profile figures, a PSA cert
// and a price, but those are one caller's evidence, and a stored check is shown to every
// later visitor, so a public caller could otherwise write what everyone else reads (and
// profile figures skipped the cache, buying a new check on every call).

import { createHash } from 'node:crypto';

import { NextResponse, type NextRequest } from 'next/server';

import { CHECK_REFRESH_FLOOR_MS } from '@/domain/references/checkReuse';
import { CHECK_STREAM_CONTENT_TYPE, type CheckStreamEvent } from '@/domain/references/enrichment';
import { rateLimitIdentifier } from '@/lib/rateLimit';
import { consumeDbRateLimit } from '@/lib/rateLimitDb';
import { referenceCheckLimiter, referenceCheckPollLimiter } from '@/lib/rateLimiters';
import {
  BackgroundCheckBudgetError,
  loadBackgroundCheckRun,
  startOrLoadBackgroundCheck,
  type FreshRunPolicy,
  type StartCheckInput,
} from '@/lib/references/enrichment';
import { getCachedAuthUser } from '@/lib/supabase/cachedAuth';

const INVALID_QUERY_MESSAGE = 'Enter a valid handle, profile link, or full name (at least 2 characters).';
const UNAVAILABLE_MESSAGE = 'Background check is temporarily unavailable. Please try again.';
// Seen only for someone with no stored check: anyone already checked is shown that check.
const BUDGET_MESSAGES: Record<BackgroundCheckBudgetError['scope'], string> = {
  visitor: 'You’ve started a lot of new checks today. Try again tomorrow.',
  site: 'New checks are paused for today. Try again tomorrow.',
};

/**
 * The cost rules for one visitor. The daily counts live in Postgres so they hold across
 * instances; the visitor (member id, else IP) is hashed first so the table holds no IP.
 * The visitor's own count is taken first, so someone over their limit never uses up the
 * site's.
 */
function freshRunPolicyFor(identifier: string): FreshRunPolicy {
  const visitor = createHash('sha256').update(identifier).digest('hex').slice(0, 32);
  return {
    minRefreshAgeMs: CHECK_REFRESH_FLOOR_MS,
    allow: async () => {
      if (!(await consumeDbRateLimit('referenceCheckVisitor', visitor))) return 'visitor';
      if (!(await consumeDbRateLimit('referenceCheckSite', 'all'))) return 'site';
      return 'allowed';
    },
  };
}

export async function POST(request: NextRequest) {
  const user = await getCachedAuthUser().catch(() => null);
  const identifier = await rateLimitIdentifier(user?.id ?? null);
  if (!(await referenceCheckLimiter.check(identifier)).allowed) {
    return NextResponse.json(
      { error: 'Too many background checks. Please wait a minute and try again.' },
      { status: 429, headers: { 'Retry-After': '60' } },
    );
  }

  const body = (await request.json().catch(() => null)) as
    | {
        query?: string;
        platform?: string | null;
        location?: string | null;
        facebookUrl?: string | null;
        secondaryHandle?: string | null;
        forceRefresh?: boolean;
      }
    | null;

  if (!body || typeof body.query !== 'string') {
    return NextResponse.json({ error: 'Enter a handle, profile URL, or name to check.' }, { status: 400 });
  }

  const input: StartCheckInput = {
    query: body.query,
    platform: body.platform ?? null,
    location: body.location ?? null,
    facebookUrl: body.facebookUrl ?? null,
    secondaryHandle: body.secondaryHandle ?? null,
    forceRefresh: Boolean(body.forceRefresh),
    requestedBy: user?.id ?? null,
  };
  const freshRunPolicy = freshRunPolicyFor(identifier);

  if (request.headers.get('accept')?.includes(CHECK_STREAM_CONTENT_TYPE)) {
    return streamCheck(input, freshRunPolicy);
  }

  try {
    const dossier = await startOrLoadBackgroundCheck(input, { freshRunPolicy });

    if (!dossier) {
      return NextResponse.json({ error: INVALID_QUERY_MESSAGE }, { status: 400 });
    }

    return NextResponse.json(dossier, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof BackgroundCheckBudgetError) {
      return NextResponse.json(
        { error: BUDGET_MESSAGES[error.scope] },
        { status: 429, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('[api/references/check] POST failed:', error);
    return NextResponse.json(
      { error: UNAVAILABLE_MESSAGE },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

/**
 * The same check, answered as it runs: one JSON event per line (`CheckStreamEvent`). A
 * `step` line as each part finishes, then the `dossier`, or an `error` in its place.
 * Asked for with `Accept: application/x-ndjson`, by a reader who is watching it run.
 *
 * The status is 200 before the check has started, so a failure is an `error` line, not
 * a status code. A reader who leaves mid-check does not stop it: the run is still
 * stored, and is there when they come back.
 */
function streamCheck(input: StartCheckInput, freshRunPolicy: FreshRunPolicy): Response {
  const encoder = new TextEncoder();
  let listening = true;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: CheckStreamEvent) => {
        if (!listening) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          listening = false;
        }
      };

      try {
        const dossier = await startOrLoadBackgroundCheck(input, {
          onStep: (result) => send({ type: 'step', result }),
          freshRunPolicy,
        });
        send(dossier ? { type: 'dossier', dossier } : { type: 'error', error: INVALID_QUERY_MESSAGE });
      } catch (error) {
        if (error instanceof BackgroundCheckBudgetError) {
          send({ type: 'error', error: BUDGET_MESSAGES[error.scope] });
        } else {
          console.error('[api/references/check] POST (stream) failed:', error);
          send({ type: 'error', error: UNAVAILABLE_MESSAGE });
        }
      } finally {
        if (listening) {
          try {
            controller.close();
          } catch {
            // Already closed by the reader.
          }
        }
      }
    },
    cancel() {
      listening = false;
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': `${CHECK_STREAM_CONTENT_TYPE}; charset=utf-8`,
      'Cache-Control': 'no-store, no-transform',
      'X-Content-Type-Options': 'nosniff',
      // A reverse proxy that buffers would hold every line until the last one.
      'X-Accel-Buffering': 'no',
    },
  });
}

export async function GET(request: NextRequest) {
  const user = await getCachedAuthUser().catch(() => null);
  const identifier = await rateLimitIdentifier(user?.id ?? null);
  if (!(await referenceCheckPollLimiter.check(identifier)).allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': '30' } },
    );
  }

  const runId = request.nextUrl.searchParams.get('runId')?.trim() ?? '';
  if (!runId) {
    return NextResponse.json({ error: 'Missing runId.' }, { status: 400 });
  }

  const dossier = await loadBackgroundCheckRun(runId).catch(() => undefined);
  if (dossier === undefined) {
    return NextResponse.json({ error: 'Could not load check status.' }, { status: 503 });
  }
  if (!dossier) {
    return NextResponse.json({ error: 'Background check not found.' }, { status: 404 });
  }

  return NextResponse.json(dossier, { headers: { 'Cache-Control': 'no-store' } });
}
