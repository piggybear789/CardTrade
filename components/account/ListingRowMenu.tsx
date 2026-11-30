'use client';

// components/account/ListingRowMenu.tsx
//
// The "⋯" on a My listings row: the rarer actions, so the row keeps one visible verb.

import { IntentLink as Link } from '@/components/ui/intent-link';
import { toast } from 'sonner';
import { Icon } from '@/components/ui/icon';
import { DotsThreeIcon, EyeIcon, LinkIcon, PencilSimpleIcon } from '@/components/ui/icons';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export function ListingRowMenu({
  itemId,
  itemTitle,
  editable,
}: {
  itemId: string;
  itemTitle: string;
  /** False for a sold or closed listing, which is a record rather than a thing to edit. */
  editable: boolean;
}) {
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/listings/${itemId}`);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`More actions for ${itemTitle}`}
          className="text-muted-foreground hover:text-foreground"
        >
          <Icon icon={DotsThreeIcon} aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem asChild>
          <Link href={`/listings/${itemId}`}>
            <Icon icon={EyeIcon} aria-hidden />
            View listing
          </Link>
        </DropdownMenuItem>
        {editable ? (
          <DropdownMenuItem asChild>
            <Link href={`/listings/${itemId}/edit`}>
              <Icon icon={PencilSimpleIcon} aria-hidden />
              Edit listing
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={() => void copyLink()}>
          <Icon icon={LinkIcon} aria-hidden />
          Copy link
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
