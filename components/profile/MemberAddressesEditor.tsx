'use client';

// components/profile/MemberAddressesEditor.tsx
//
// The member's PRIVATE saved-address book, managed from the Profile tab. A saved
// address is only ever a SOURCE a member copies from into a purchase or trade; it is
// never disclosed to a counterparty. That disclosure lives on the per-contract
// delivery tables and is unchanged here.
//
// Resting state lists the saved addresses (default first) with per-row controls to
// rename the label, make it the default, or remove it. Adding one reuses the same
// PlacePicker the contract flows use, so a stored address is always provider-resolved
// — the server refuses a `text:`/`legacy:` place, matching the contract rule.

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Icon } from '@/components/ui/icon';
import { CheckIcon, CircleNotchIcon, PlusIcon, StarIcon, XIcon } from '@/components/ui/icons';

import {
  deleteAddress,
  listMyAddresses,
  saveAddress,
  setDefaultAddress,
  type SavedAddress,
} from '@/lib/actions/addresses';
import { readAddressBook, rememberAddressBook } from '@/lib/addresses/addressBookCache';
import { PlacePicker, type PlaceValue } from '@/components/location';
import { SettingsPlaceholder } from '@/components/account/SettingsPrimitives';
import { PendingLabel } from '@/components/ui/pending-label';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/**
 * Undo one optimistic change (`before` → `after`) on the list as it is NOW.
 *
 * Fields this change altered go back to their old values on the current rows, and rows
 * it removed are put back where they were. Anything else in `current` (another change
 * still saving) is left alone.
 */
function revertChange(
  current: SavedAddress[],
  before: SavedAddress[],
  after: SavedAddress[],
): SavedAddress[] {
  const beforeById = new Map(before.map((entry) => [entry.id, entry]));
  const afterById = new Map(after.map((entry) => [entry.id, entry]));
  const reverted = current.map((entry) => {
    const old = beforeById.get(entry.id);
    const changed = afterById.get(entry.id);
    if (!old || !changed) return entry;
    return {
      ...entry,
      ...(changed.label !== old.label ? { label: old.label } : {}),
      ...(changed.isDefault !== old.isDefault ? { isDefault: old.isDefault } : {}),
    };
  });
  before.forEach((old, index) => {
    if (afterById.has(old.id) || reverted.some((entry) => entry.id === old.id)) return;
    reverted.splice(Math.min(index, reverted.length), 0, old);
  });
  return reverted;
}

/** True for a place the server would accept: resolved, with real coordinates. */
function isResolved(place: PlaceValue | null): place is PlaceValue {
  return Boolean(
    place &&
      !place.placeId.startsWith('text:') &&
      !place.placeId.startsWith('legacy:') &&
      Number.isFinite(place.lat) &&
      Number.isFinite(place.lng),
  );
}

export function MemberAddressesEditor({ onSaved }: { onSaved?: () => void }) {
  const router = useRouter();
  // Seeded from the tab's remembered book (see `lib/addresses/addressBookCache.ts`), so
  // reopening the Addresses dialog paints the list at once instead of a one-line
  // "Loading…" that then grew into rows and moved the dialog under the pointer.
  const [addresses, setAddresses] = useState<SavedAddress[] | null>(() => readAddressBook());
  const [loadFailed, setLoadFailed] = useState(false);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void listMyAddresses().then((result) => {
      if (cancelled) return;
      if (result.ok) {
        rememberAddressBook(result.data);
        setAddresses(result.data);
      } else if (readAddressBook() === null) {
        // Only when there is nothing to show: a failed revalidation must not replace a
        // list the member is already looking at.
        setLoadFailed(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function refresh() {
    void listMyAddresses().then((result) => {
      if (result.ok) {
        rememberAddressBook(result.data);
        setAddresses(result.data);
      }
    });
    router.refresh();
  }

  /**
   * Apply a change to the list NOW, before the server answers, and hand back the undo.
   * Default, remove and relabel are all shown on the tap; the row calls the undo only
   * if the save is refused.
   *
   * THE UNDO REVERTS THIS CHANGE ONLY, never a snapshot of the whole list: a snapshot
   * taken while another change was still saving would put that one back too, and show
   * an address book the server never held. It then re-reads the book from the server,
   * which is the answer either way.
   */
  function applyOptimistic(update: (list: SavedAddress[]) => SavedAddress[]): () => void {
    const before = addresses ?? [];
    const after = update(before);
    setAddresses((current) => (current ? update(current) : current));
    return () => {
      setAddresses((current) => (current ? revertChange(current, before, after) : current));
      refresh();
    };
  }

  if (loadFailed) {
    return (
      <SettingsPlaceholder>
        Your saved addresses are unavailable right now. Reload to try again.
      </SettingsPlaceholder>
    );
  }

  if (addresses === null) {
    return (
      <SettingsPlaceholder>
        <span className="inline-flex items-center gap-snug">
          <Icon icon={CircleNotchIcon} className="size-4 animate-spin" aria-hidden />
          Loading your saved addresses…
        </span>
      </SettingsPlaceholder>
    );
  }

  return (
    <div className="flex flex-col gap-cozy">
      {addresses.length === 0 && !adding ? (
        <SettingsPlaceholder
          action={
            <Button type="button" variant="secondary" size="sm" onClick={() => setAdding(true)}>
              <Icon icon={PlusIcon} aria-hidden />
              Add an address
            </Button>
          }
        >
          No saved addresses yet.
        </SettingsPlaceholder>
      ) : null}

      {addresses.length > 0 ? (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card max-md:rounded-none max-md:border-0 max-md:bg-transparent">
          {addresses.map((address) => (
            <SavedAddressRow
              key={address.id}
              address={address}
              onChanged={refresh}
              onOptimistic={applyOptimistic}
              onSavedLabel={onSaved}
            />
          ))}
        </ul>
      ) : null}

      {adding ? (
        <AddAddressForm
          onCancel={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            refresh();
            onSaved?.();
          }}
          isFirst={addresses.length === 0}
        />
      ) : addresses.length > 0 ? (
        <div>
          <Button type="button" variant="secondary" size="sm" onClick={() => setAdding(true)}>
            <Icon icon={PlusIcon} aria-hidden />
            Add another
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function SavedAddressRow({
  address,
  onChanged,
  onOptimistic,
  onSavedLabel,
}: {
  address: SavedAddress;
  onChanged: () => void;
  /** Show a change at once; returns the undo for a refused save. */
  onOptimistic: (update: (list: SavedAddress[]) => SavedAddress[]) => () => void;
  onSavedLabel?: () => void;
}) {
  const [label, setLabel] = useState(address.label ?? '');
  const [, startTransition] = useTransition();

  const labelDirty = (address.label ?? '') !== label.trim();

  function saveLabel() {
    if (!labelDirty) return;
    const nextLabel = label.trim() || null;
    const undo = onOptimistic((list) =>
      list.map((entry) => (entry.id === address.id ? { ...entry, label: nextLabel } : entry)),
    );
    startTransition(async () => {
      const result = await saveAddress({
        id: address.id,
        label: nextLabel,
        place: {
          label: address.addressLabel,
          placeId: address.placeId,
          countryCode: address.countryCode,
          lat: address.lat,
          lng: address.lng,
        },
      });
      if (!result.ok) {
        undo();
        toast.error(result.message ?? 'That address could not be saved.');
        return;
      }
      onChanged();
      onSavedLabel?.();
    });
  }

  function makeDefault() {
    const undo = onOptimistic((list) =>
      list.map((entry) => ({ ...entry, isDefault: entry.id === address.id })),
    );
    startTransition(async () => {
      const result = await setDefaultAddress(address.id);
      if (!result.ok) {
        undo();
        toast.error(result.message ?? 'Could not set the default address.');
        return;
      }
      onChanged();
    });
  }

  function remove() {
    const undo = onOptimistic((list) => list.filter((entry) => entry.id !== address.id));
    startTransition(async () => {
      const result = await deleteAddress(address.id);
      if (!result.ok) {
        undo();
        toast.error(result.message ?? 'Could not remove that address.');
        return;
      }
      onChanged();
    });
  }

  return (
    <li className="flex flex-col gap-snug px-group py-group">
      <div className="flex items-start justify-between gap-cozy">
        <div className="min-w-0">
          <p className="truncate text-body font-medium text-foreground">
            {address.label?.trim() || address.addressLabel}
          </p>
          {address.label?.trim() ? (
            <p className="truncate text-meta text-muted-foreground">{address.addressLabel}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-snug">
          {address.isDefault ? (
            <span className="inline-flex items-center gap-tight text-meta font-medium text-muted-foreground">
              <Icon icon={StarIcon} className="size-3.5" aria-hidden />
              Default
            </span>
          ) : (
            <button
              type="button"
              onClick={makeDefault}
              className="text-meta font-medium text-muted-foreground hover:text-foreground"
            >
              Set default
            </button>
          )}
          <button
            type="button"
            onClick={remove}
            aria-label="Remove address"
            className="flex size-8 items-center justify-center rounded-md border border-transparent text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:border-ring"
          >
            <Icon icon={XIcon} className="size-4" aria-hidden />
          </button>
        </div>
      </div>
      <div className="flex items-center gap-snug">
        <Input
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="Label (e.g. Home)"
          maxLength={120}
          aria-label="Address label"
          className="h-9"
        />
        {labelDirty ? (
          <Button type="button" size="sm" onClick={saveLabel}>
            <Icon icon={CheckIcon} aria-hidden />
            Save
          </Button>
        ) : null}
      </div>
    </li>
  );
}

function AddAddressForm({
  onCancel,
  onAdded,
  isFirst,
}: {
  onCancel: () => void;
  onAdded: () => void;
  isFirst: boolean;
}) {
  const [place, setPlace] = useState<PlaceValue | null>(null);
  const [label, setLabel] = useState('');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit() {
    if (!isResolved(place)) {
      setError('Choose a suggested address so it can be verified before saving.');
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await saveAddress({
        label: label.trim() || null,
        place: {
          label: place.label,
          placeId: place.placeId,
          countryCode: place.countryCode ?? null,
          lat: place.lat,
          lng: place.lng,
        },
        // The first saved address becomes the default automatically, so a member
        // who saves one address is not left with a book that has no default to
        // prefill.
        isDefault: isFirst,
      });
      if (!result.ok) {
        setError(result.message ?? 'That address could not be saved.');
        return;
      }
      onAdded();
    });
  }

  return (
    <div className={cn('flex flex-col gap-cozy surface rounded-xl bg-card p-group')}>
      <PlacePicker
        id="new-saved-address"
        label="Address"
        precision="exact"
        value={place}
        onChange={setPlace}
        required
        requireResolved
        showMap={false}
        placeholder="Search your address"
        error={error ?? undefined}
        hint="Saved only to your account. Shared with a seller only when you use it for a purchase or trade."
        textFallbackPlaceholder="Search your address"
      />
      <div className="space-y-snug">
        <Label htmlFor="new-saved-address-label">
          Label <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id="new-saved-address-label"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="Home"
          maxLength={120}
          disabled={pending}
        />
      </div>
      <div className="flex items-center justify-end gap-cozy">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="button" size="sm" onClick={submit} disabled={pending} aria-busy={pending}>
          {/* Width-stable: the spinner used to be PREPENDED, widening the button and
              sliding Cancel beside it. */}
          <PendingLabel pending={pending}>Save address</PendingLabel>
        </Button>
      </div>
    </div>
  );
}
