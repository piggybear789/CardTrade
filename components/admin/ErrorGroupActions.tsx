'use client';

// components/admin/ErrorGroupActions.tsx
//
// The one control on an error group in the operations console (0123): mark it
// resolved. There is no "dismiss" and no "reopen", deliberately — a group reopens by
// itself when the error happens again, so the only decision an operator makes is "this
// is fixed", and the error log checks that claim for them.

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Icon } from '@/components/ui/icon';
import { CheckIcon } from '@/components/ui/icons';

import { Button } from '@/components/ui/button';
import { resolveErrorGroup } from '@/lib/actions/admin';

/** Human-readable copy for each admin action error. */
const ERROR_MESSAGES: Record<string, string> = {
  'not-authenticated': 'Your session has expired. Please sign in again.',
  'not-authorized': 'You are not authorized to perform this action.',
  'not-found': 'That error group no longer exists.',
  'persistence-error': 'Something went wrong. Please try again.',
};

export function ErrorGroupActions({ fingerprint }: { fingerprint: string }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // OPTIMISTIC: the group reads as resolved on the press, and the save runs behind it.
  // A refusal puts the button back with the reason.
  const [resolved, setResolved] = useState(false);

  function resolve() {
    setResolved(true);
    startTransition(async () => {
      const result = await resolveErrorGroup(fingerprint);
      if (result.ok) {
        toast.success(
          result.data.resolved === 1
            ? 'Marked 1 occurrence resolved.'
            : `Marked ${result.data.resolved} occurrences resolved.`,
        );
        router.refresh();
        return;
      }
      setResolved(false);
      toast.error(ERROR_MESSAGES[result.error] ?? result.message ?? 'Action failed.');
    });
  }

  if (resolved) {
    return (
      <span className="inline-flex min-h-9 items-center gap-tight text-body font-medium text-muted-foreground">
        <Icon icon={CheckIcon} aria-hidden />
        Resolved
      </span>
    );
  }

  return (
    <Button type="button" size="sm" onClick={resolve}>
      <Icon icon={CheckIcon} aria-hidden />
      Mark resolved
    </Button>
  );
}
