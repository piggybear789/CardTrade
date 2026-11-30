'use client';

// components/account/ListingDraftList.tsx
//
// Saved listing drafts (0131) under My listings: what each one is, when it was last
// saved, and the two things to do with it — carry on, or throw it away.

import { useState, useTransition } from 'react';
import { IntentLink as Link } from '@/components/ui/intent-link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { deleteListingDraft, type ListingDraftSummary } from '@/lib/actions/listingDrafts';
import { Button } from '@/components/ui/button';
import { formatRelativeTime } from '@/lib/format';

export function ListingDraftList({ drafts }: { drafts: readonly ListingDraftSummary[] }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // OPTIMISTIC DELETE. The row goes on the tap and the delete runs behind it; a failed
  // delete brings the row back with the reason. Kept as local state rather than
  // `useOptimistic`, which reverts when its transition ends and would flash the row back
  // for the moment between the delete landing and the refreshed list arriving.
  const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());

  function remove(id: string) {
    setRemoved((current) => new Set(current).add(id));
    startTransition(async () => {
      const result = await deleteListingDraft(id);
      if (!result.ok) {
        setRemoved((current) => {
          const next = new Set(current);
          next.delete(id);
          return next;
        });
        toast.error(result.message);
        return;
      }
      router.refresh();
    });
  }

  const shown = drafts.filter((draft) => !removed.has(draft.id));
  if (shown.length === 0) return null;

  return (
    <ul className="divide-y divide-border overflow-hidden surface rounded-xl bg-card">
      {shown.map((draft) => (
        <li key={draft.id} className="flex flex-wrap items-center gap-x-group gap-y-snug px-group py-cozy">
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-medium text-foreground">{draft.title}</p>
            <p className="text-meta text-muted-foreground" suppressHydrationWarning>
              {[draft.game, `Saved ${formatRelativeTime(draft.updatedAt)}`].filter(Boolean).join(' · ')}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-snug">
            <Button type="button" variant="ghost" size="sm" onClick={() => remove(draft.id)}>
              Delete
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link href={`/listings/new?draft=${draft.id}`}>Continue</Link>
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
