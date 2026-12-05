'use client';

// components/fulfilment/RecordShipmentDialog.tsx
//
// Carrier + tracking capture, shared by the Cash_Sale and 2-way Trade rooms.
//
// Both had their own: an inline dialog inside the trade `ActionBar` and a pair of
// bare inputs in `CashSaleView`. The trade one accepted a blank carrier when the
// method was face to face, which is the shape of a form that had been asked to serve
// a flow it did not belong to. Carrier and tracking are now always required, because
// this dialog is only ever reached by a posted contract — a face-to-face exchange
// confirms a handover instead.

import { useEffect, useState } from 'react';
import { PendingLabel } from '@/components/ui/pending-label';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CarrierField, resolveCarrier } from './CarrierField';

/** What the caller receives when the form is submitted. */
export interface ShipmentInput {
  carrier: string;
  trackingNumber: string;
}

export interface RecordShipmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Runs the flow's own server action. Keep the dialog free of action wiring. */
  onSubmit: (shipment: ShipmentInput) => void;
  pending?: boolean;
  /** Who the parcel is going to, for the description line. */
  recipientName?: string | null;
  /**
   * Whether the recipient's postal address is available to the sender yet. When
   * false the dialog says so rather than letting someone post to nowhere.
   */
  recipientAddressKnown?: boolean;
  /**
   * Copy overrides for the RETURN leg (0088), where the same carrier capture is
   * reached by the Buyer sending goods BACK.
   *
   * Overrides rather than a second component: the carrier list, the "Other" branch
   * and the tracking floor are the parts that matter and duplicating them would let
   * the two drift. Only the words differ, and they must — "Record shipment" on a
   * return would read as if the buyer were sending the wrong parcel.
   */
  title?: string;
  description?: string;
  submitLabel?: string;
  /** The contract's currency, which picks the carriers offered (see `CarrierField`). */
  currency?: string | null;
}

/** Tracking numbers vary wildly; two characters is the only safe floor. */
const TRACKING_MIN = 2;

export function RecordShipmentDialog({
  open,
  onOpenChange,
  onSubmit,
  pending = false,
  recipientName,
  recipientAddressKnown = true,
  title,
  description,
  submitLabel,
  currency,
}: RecordShipmentDialogProps) {
  const [carrier, setCarrier] = useState('');
  const [customCarrier, setCustomCarrier] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');

  // Reset on close so a cancelled attempt does not prefill the next one.
  useEffect(() => {
    if (open) return;
    setCarrier('');
    setCustomCarrier('');
    setTrackingNumber('');
  }, [open]);

  const resolvedCarrier = resolveCarrier(carrier, customCarrier);
  const canSubmit =
    resolvedCarrier !== '' && trackingNumber.trim().length >= TRACKING_MIN;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title ?? 'Record shipment'}</DialogTitle>
          <DialogDescription>
            {description ?? (
              <>
                Add tracking for what you are sending
                {recipientName ? ` to ${recipientName}` : ''}.
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        {!recipientAddressKnown ? (
          <p
            role="alert"
            className="rounded-md border border-border bg-muted px-cozy py-snug text-body"
          >
            You do not have a delivery address for this contract yet. Ask the other
            party to add theirs before you post anything.
          </p>
        ) : null}

        {/* Stacked, not a three-column row: "Couriers Please" and a tracking
            number do not fit side by side, and choosing Other used to add a
            third field that broke the row and orphaned tracking below it. */}
        <div className="space-y-group">
          {/* The picker moved to `CarrierField` when the cash-sale Status tab needed
              the same control. The list itself is further out again, in
              `domain/services/tracking/carriers.ts`, shared with the two tracking
              bindings that have to recognise whatever is stored. */}
          <CarrierField
            idPrefix="ship"
            currency={currency}
            carrier={carrier}
            onCarrierChange={setCarrier}
            customCarrier={customCarrier}
            onCustomCarrierChange={setCustomCarrier}
            disabled={pending}
          />

          <div className="space-y-snug">
            <Label htmlFor="ship-tracking">Tracking number</Label>
            <Input
              id="ship-tracking"
              value={trackingNumber}
              onChange={(event) => setTrackingNumber(event.target.value)}
              placeholder="As printed on the receipt"
              autoComplete="off"
              disabled={pending}
              required
              aria-describedby="ship-tracking-hint"
            />
            {/* ESC-02: say up front what happens to a number that is already
                delivered, so an honest next-day courier user is not surprised. */}
            <p id="ship-tracking-hint" className="text-meta text-muted-foreground">
              Enter the number for this parcel only. If it already shows delivered,
              support confirms the delivery before the buyer&apos;s inspection starts.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button
            disabled={pending || !canSubmit}
            aria-busy={pending}
            onClick={() =>
              onSubmit({
                carrier: resolvedCarrier,
                trackingNumber: trackingNumber.trim(),
              })
            }
          >
            <PendingLabel pending={pending} pendingLabel="Saving…">
              {submitLabel ?? 'Record shipment'}
            </PendingLabel>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
