// tests/unit/referenceCheckReuse.test.ts
//
// When a background check runs again (`domain/references/checkReuse.ts`). A new check is
// a web search plus two model calls, so the property that matters for cost is pinned:
// with the public route's floor, Refresh never pays for a person checked within it.

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  CHECK_REFRESH_FLOOR_MS,
  CHECK_REUSE_MS,
  decideCheckRun,
} from '@/domain/references/checkReuse';

const HOUR = 60 * 60 * 1000;
const NOW = new Date('2026-12-01T00:00:00.000Z');

/** A stored check that ran `ageMs` before NOW and is reused for `CHECK_REUSE_MS`. */
function storedAt(ageMs: number) {
  const created = NOW.getTime() - ageMs;
  return {
    createdAt: new Date(created).toISOString(),
    expiresAt: new Date(created + CHECK_REUSE_MS).toISOString(),
  };
}

describe('decideCheckRun', () => {
  it('runs a new check when nothing is stored', () => {
    expect(
      decideCheckRun({ newest: null, now: NOW, forceRefresh: false, minRefreshAgeMs: CHECK_REFRESH_FLOOR_MS }),
    ).toBe('fresh');
  });

  it('shows a stored check until it expires, and runs a new one after', () => {
    const base = { now: NOW, forceRefresh: false, minRefreshAgeMs: CHECK_REFRESH_FLOOR_MS };
    expect(decideCheckRun({ ...base, newest: storedAt(3 * 24 * HOUR) })).toBe('reuse');
    expect(decideCheckRun({ ...base, newest: storedAt(CHECK_REUSE_MS + HOUR) })).toBe('fresh');
  });

  it('holds Refresh to the floor: a check from two hours ago is shown again', () => {
    expect(
      decideCheckRun({
        newest: storedAt(2 * HOUR),
        now: NOW,
        forceRefresh: true,
        minRefreshAgeMs: CHECK_REFRESH_FLOOR_MS,
      }),
    ).toBe('reuse');
  });

  it('lets Refresh run a new check once the stored one is older than the floor', () => {
    expect(
      decideCheckRun({
        newest: storedAt(CHECK_REFRESH_FLOOR_MS + HOUR),
        now: NOW,
        forceRefresh: true,
        minRefreshAgeMs: CHECK_REFRESH_FLOOR_MS,
      }),
    ).toBe('fresh');
  });

  it('with no floor (internal tools), Refresh always runs a new check', () => {
    expect(
      decideCheckRun({ newest: storedAt(60 * 1000), now: NOW, forceRefresh: true, minRefreshAgeMs: 0 }),
    ).toBe('fresh');
  });

  it('replaces a stored check whose timestamps cannot be read', () => {
    const bad = { createdAt: 'not a date', expiresAt: 'not a date' };
    expect(
      decideCheckRun({ newest: bad, now: NOW, forceRefresh: false, minRefreshAgeMs: CHECK_REFRESH_FLOOR_MS }),
    ).toBe('fresh');
    expect(
      decideCheckRun({ newest: bad, now: NOW, forceRefresh: true, minRefreshAgeMs: CHECK_REFRESH_FLOOR_MS }),
    ).toBe('fresh');
  });

  it('keeps the floor inside the reuse window', () => {
    expect(CHECK_REFRESH_FLOOR_MS).toBeLessThan(CHECK_REUSE_MS);
  });

  it('never runs a new check for a person checked within the floor, however it is asked', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: CHECK_REFRESH_FLOOR_MS - 1 }),
        fc.boolean(),
        (ageMs, forceRefresh) =>
          decideCheckRun({
            newest: storedAt(ageMs),
            now: NOW,
            forceRefresh,
            minRefreshAgeMs: CHECK_REFRESH_FLOOR_MS,
          }) === 'reuse',
      ),
    );
  });
});
