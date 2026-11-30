'use client';

// components/admin/FeedbackActions.tsx
//
// Triage controls for one feedback row in the operations console (0120).
//
// DELIBERATELY THINNER THAN `ReportActions`. That component can hide a listing, because
// a report names something a moderator can act on. Feedback names nothing — there is no
// target to hide and no account to look at — so the only moves are the two that shrink
// the backlog. Anything that actually happens as a result of this row happens in a repo,
// not here.

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Icon } from '@/components/ui/icon';
import { CheckIcon, XIcon } from '@/components/ui/icons';

import { Button } from '@/components/ui/button';
import { setFeedbackStatus, type AdminActionResult } from '@/lib/actions/admin';

/** Human-readable copy for each admin action error. */
const ERROR_MESSAGES: Record<string, string> = {
  'not-authenticated': 'Your session has expired. Please sign in again.',
  'not-authorized': 'You are not authorized to perform this action.',
  'not-found': 'That record no longer exists.',
  'persistence-error': 'Something went wrong. Please try again.',
};

function reportError(result: Extract<AdminActionResult, { ok: false }>): string {
  return ERROR_MESSAGES[result.error] ?? result.message ?? 'Action failed.';
}

export interface FeedbackActionsProps {
  feedbackId: string;
}

export function FeedbackActions({ feedbackId }: FeedbackActionsProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // OPTIMISTIC: the row says what was decided on the press; the save runs behind it,
  // and a refusal brings the two buttons back with the reason.
  const [settled, setSettled] = useState<'ACTIONED' | 'DISMISSED' | null>(null);

  function run(status: 'ACTIONED' | 'DISMISSED') {
    setSettled(status);
    startTransition(async () => {
      const result = await setFeedbackStatus(feedbackId, status);
      if (result.ok) {
        router.refresh();
        return;
      }
      setSettled(null);
      toast.error(reportError(result));
    });
  }

  if (settled) {
    return (
      <span className="inline-flex min-h-9 items-center gap-tight text-body font-medium text-muted-foreground">
        <Icon icon={settled === 'ACTIONED' ? CheckIcon : XIcon} aria-hidden />
        {settled === 'ACTIONED' ? 'Handled' : 'Dismissed'}
      </span>
    );
  }

  return (
    <div className="flex flex-wrap gap-snug">
      <Button type="button" variant="default" onClick={() => run('ACTIONED')}>
        <Icon icon={CheckIcon} aria-hidden />
        Mark handled
      </Button>

      <Button type="button" variant="ghost" onClick={() => run('DISMISSED')}>
        <Icon icon={XIcon} aria-hidden />
        Dismiss
      </Button>
    </div>
  );
}
