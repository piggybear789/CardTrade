'use client';

// components/admin/ReportActions.tsx
//
// Client action buttons for triaging a single report in the admin console
// (Phase 6). Each button calls an admin-gated server action (which re-verifies
// `is_admin` server-side), toasts the outcome, and refreshes the server tree so
// the console reflects the new state.
//
// For item reports the moderator can hide the listing; every report can be
// marked actioned or dismissed.

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Icon } from '@/components/ui/icon';
import { CheckIcon, EyeSlashIcon, XIcon } from '@/components/ui/icons';

import { Button } from '@/components/ui/button';
import {
  hideItem,
  setReportStatus,
  type AdminActionResult,
} from '@/lib/actions/admin';
import type { ReportTargetType } from '@/lib/actions/reports';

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

export interface ReportActionsProps {
  reportId: string;
  targetType: ReportTargetType;
  /** The reported item's id — required to hide item listings. */
  targetId: string;
}

export function ReportActions({ reportId, targetType, targetId }: ReportActionsProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // OPTIMISTIC, per decision. Hiding the listing and closing the report are separate
  // calls, so each shows its own outcome on the press and undoes only itself if the
  // server refuses it.
  const [hidden, setHidden] = useState(false);
  const [settled, setSettled] = useState<'ACTIONED' | 'DISMISSED' | null>(null);

  function run(
    action: () => Promise<AdminActionResult>,
    show: () => void,
    undo: () => void,
  ) {
    show();
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        router.refresh();
        return;
      }
      undo();
      toast.error(reportError(result));
    });
  }

  function decide(status: 'ACTIONED' | 'DISMISSED') {
    run(
      () => setReportStatus(reportId, status),
      () => setSettled(status),
      () => setSettled(null),
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-snug">
      {targetType === 'item' &&
        (hidden ? (
          <span className="inline-flex min-h-9 items-center gap-tight text-body font-medium text-muted-foreground">
            <Icon icon={EyeSlashIcon} aria-hidden />
            Listing hidden
          </span>
        ) : (
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              run(
                () => hideItem(targetId),
                () => setHidden(true),
                () => setHidden(false),
              )
            }
          >
            <Icon icon={EyeSlashIcon} aria-hidden />
            Hide listing
          </Button>
        ))}

      {settled ? (
        <span className="inline-flex min-h-9 items-center gap-tight text-body font-medium text-muted-foreground">
          <Icon icon={settled === 'ACTIONED' ? CheckIcon : XIcon} aria-hidden />
          {settled === 'ACTIONED' ? 'Actioned' : 'Dismissed'}
        </span>
      ) : (
        <>
          <Button type="button" variant="default" onClick={() => decide('ACTIONED')}>
            <Icon icon={CheckIcon} aria-hidden />
            Mark actioned
          </Button>

          <Button type="button" variant="ghost" onClick={() => decide('DISMISSED')}>
            <Icon icon={XIcon} aria-hidden />
            Dismiss
          </Button>
        </>
      )}
    </div>
  );
}
