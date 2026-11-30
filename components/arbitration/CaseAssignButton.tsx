'use client';

// components/arbitration/CaseAssignButton.tsx
//
// Take or release an arbitration case.
//
// WHY ASSIGNMENT EXISTS AT ALL. Two support workers deciding the same dispute is not a
// harmless duplication: each outcome moves money, and the second one lands on a record
// the first has already resolved. Taking a case is the cheap coordination signal that
// stops that — it does not lock anything, and it is not permission, it is presence.
//
// It is deliberately NOT enforced as ownership. Anyone on staff can take a case someone
// else holds, because a worker who goes home mid-case must not be able to strand the
// queue behind their own name. The button says whose it is so that reassigning is a
// visible act rather than an accident.

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/ui/icon';
import { UserCheckIcon, UserPlusIcon } from '@/components/ui/icons';
import { toast } from 'sonner';

import { assignArbitrationCase } from '@/lib/actions/arbitration';
import type { ArbitrationCaseKind } from '@/domain/arbitration/arbitrationCase';
import { Button } from '@/components/ui/button';

const ERROR_MESSAGES: Record<string, string> = {
  'not-authenticated': 'Your session has expired. Please sign in again.',
  'not-authorized': 'You are not authorized to assign cases.',
  'persistence-error': 'The assignment could not be saved.',
};

export interface CaseAssignButtonProps {
  caseKind: ArbitrationCaseKind;
  caseRef: string;
  /** Who currently holds the case, or null when nobody does. */
  assigneeId: string | null;
  /** Display name of the holder, when it is somebody other than the viewer. */
  assigneeName?: string | null;
  viewerId: string;
}

/** Take, release, or reassign one case. */
export function CaseAssignButton({
  caseKind,
  caseRef,
  assigneeId,
  assigneeName,
  viewerId,
}: CaseAssignButtonProps) {
  const router = useRouter();
  const [isSaving, startTransition] = useTransition();
  // OPTIMISTIC: taking or releasing shows on the press. Assignment is presence, not a
  // lock (see above), so nothing is risked by showing it before the save lands.
  //
  // The local value only stands IN FRONT OF THE SERVER VALUE IT WAS MADE AGAINST
  // (`base`), plus while its own save is still running. Once the server reports a
  // different holder (this save landing, or another arbitrator taking the case), the
  // server wins. Otherwise a stale "yours" could survive a takeover, and Release would
  // clear someone else's assignment.
  const [override, setOverride] = useState<{ base: string | null; value: string | null } | null>(
    null,
  );
  const latestRequest = useRef(0);
  const holder =
    override !== null && (isSaving || override.base === assigneeId) ? override.value : assigneeId;

  const mine = holder === viewerId;
  // The name is the server's; a case this viewer just released reads as unheld.
  const heldByOther = holder !== null && !mine;

  function apply(next: string | null) {
    setOverride({ base: assigneeId, value: next });
    const request = ++latestRequest.current;
    startTransition(async () => {
      const result = await assignArbitrationCase(caseKind, caseRef, next);
      if (request !== latestRequest.current || result.ok) return;
      // Refused: show what the server holds, never an earlier press's guess, and
      // re-read it in case an earlier press in the same burst did land.
      setOverride(null);
      router.refresh();
      toast.error(result.message ?? ERROR_MESSAGES[result.error] ?? 'Could not update the case.');
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-snug">
      {heldByOther ? (
        <span className="text-body text-muted-foreground">
          Held by {assigneeName?.trim() || 'another arbitrator'}
        </span>
      ) : null}

      <Button
        type="button"
        size="sm"
        variant={mine ? 'secondary' : 'default'}
        onClick={() => apply(mine ? null : viewerId)}
      >
        {mine ? (
          <Icon icon={UserCheckIcon} aria-hidden />
        ) : (
          <Icon icon={UserPlusIcon} aria-hidden />
        )}
        {mine ? 'Release' : heldByOther ? 'Take over' : 'Take case'}
      </Button>
    </div>
  );
}
