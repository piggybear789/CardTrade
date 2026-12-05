// tests/unit/carrierOptions.test.ts
//
// The carrier picker is narrowed by the contract's currency, so a US seller is offered
// USPS rather than Australia Post, while stored carriers from any region still resolve.

import { describe, expect, it } from 'vitest';
import {
  CARRIER_OPTIONS,
  CARRIERS,
  OTHER_CARRIER,
  carrierOptionsForCurrency,
  carrierTrackingUrl,
  findCarrier,
} from '@/domain/services/tracking/carriers';

const GLOBAL = CARRIERS.filter((carrier) => !carrier.countries).map((carrier) => carrier.label);

describe('carrierOptionsForCurrency', () => {
  it('offers USPS and no Australian carriers on a USD contract', () => {
    const options = carrierOptionsForCurrency('usd');
    expect(options).toContain('USPS');
    expect(options).not.toContain('Australia Post');
    expect(options).not.toContain('StarTrack');
    expect(options).not.toContain('Sendle');
  });

  it('offers the Australian carriers and not USPS on an AUD contract', () => {
    const options = carrierOptionsForCurrency('AUD');
    expect(options.slice(0, 5)).toEqual([
      'Australia Post',
      'StarTrack',
      'Sendle',
      'Aramex',
      'Couriers Please',
    ]);
    expect(options).not.toContain('USPS');
  });

  it('offers Royal Mail and Evri on a GBP contract, Canada Post on CAD', () => {
    expect(carrierOptionsForCurrency('gbp')).toEqual(
      expect.arrayContaining(['Royal Mail', 'Evri']),
    );
    expect(carrierOptionsForCurrency('cad')).toContain('Canada Post');
  });

  it('always offers every global carrier, with Other last', () => {
    for (const currency of ['usd', 'aud', 'eur', 'gbp']) {
      const options = carrierOptionsForCurrency(currency);
      expect(options).toEqual(expect.arrayContaining(GLOBAL));
      expect(options[options.length - 1]).toBe(OTHER_CARRIER);
    }
  });

  it('falls back to every carrier for an unknown or missing currency', () => {
    expect(carrierOptionsForCurrency('xyz')).toEqual(CARRIER_OPTIONS);
    expect(carrierOptionsForCurrency(null)).toEqual(CARRIER_OPTIONS);
  });
});

describe('lookups ignore region', () => {
  it('still resolves carriers from any region', () => {
    expect(findCarrier('Australia Post')?.label).toBe('Australia Post');
    expect(findCarrier('usps')?.label).toBe('USPS');
    expect(findCarrier('hermes')?.label).toBe('Evri');
    expect(carrierTrackingUrl('USPS', '9400 1112')).toBe(
      'https://tools.usps.com/go/TrackConfirmAction?tLabels=9400%201112',
    );
  });
});
