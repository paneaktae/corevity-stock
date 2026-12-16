import { describe, expect, it } from 'vitest';
import { calculateQuotationTotals, fromMinor, toMinor } from '../shared/quotation-money';

describe('quotation money', () => {
  it('uses integer minor units and rounds VAT to the nearest satang', () => {
    const totals = calculateQuotationTotals({
      lines: [{ quantity: 2, unitPriceMinor: toMinor(1000), discountMinor: toMinor(100) }],
      discountMinor: toMinor(50), deliveryFeeMinor: toMinor(100),
      installationFeeMinor: toMinor(10), otherChargesMinor: 0,
      vatEnabled: true, vatRateBps: 700, taxMode: 'EXCLUSIVE',
    });
    expect(totals.subtotalMinor).toBe(190000);
    expect(totals.beforeTaxMinor).toBe(196000);
    expect(totals.vatMinor).toBe(13720);
    expect(fromMinor(totals.grandTotalMinor)).toBe(2097.2);
  });
  it('extracts VAT from an inclusive total without adding it twice', () => {
    const totals = calculateQuotationTotals({
      lines: [{ quantity: 1, unitPriceMinor: 10700, discountMinor: 0 }],
      discountMinor: 0, deliveryFeeMinor: 0, installationFeeMinor: 0,
      otherChargesMinor: 0, vatEnabled: true, vatRateBps: 700, taxMode: 'INCLUSIVE',
    });
    expect(totals.vatMinor).toBe(700);
    expect(totals.grandTotalMinor).toBe(10700);
  });
  it('rejects discounts above a line and unsafe monetary values', () => {
    expect(() => calculateQuotationTotals({
      lines: [{ quantity: 1, unitPriceMinor: 100, discountMinor: 101 }],
      discountMinor: 0, deliveryFeeMinor: 0, installationFeeMinor: 0,
      otherChargesMinor: 0, vatEnabled: false, vatRateBps: 700, taxMode: 'EXCLUSIVE',
    })).toThrow(/discount/i);
    expect(() => toMinor(Number.MAX_SAFE_INTEGER)).toThrow(/range/i);
  });
});

describe('withholding tax', () => {
  const base = {
    lines: [{ quantity: 1, unitPriceMinor: 100000, discountMinor: 0 }],
    discountMinor: 0,
    deliveryFeeMinor: 20000,
    installationFeeMinor: 10000,
    otherChargesMinor: 5000,
    vatRateBps: 700,
  };
  it('is zero unless enabled', () => {
    const totals = calculateQuotationTotals({ ...base, vatEnabled: true, taxMode: 'EXCLUSIVE' });
    expect(totals.whtMinor).toBe(0);
    expect(totals.netPayableMinor).toBe(totals.grandTotalMinor);
  });
  it('takes 3% of delivery and installation only, before VAT', () => {
    const totals = calculateQuotationTotals({ ...base, vatEnabled: true, taxMode: 'EXCLUSIVE', whtEnabled: true });
    expect(totals.grandTotalMinor).toBe(144450);
    expect(totals.whtMinor).toBe(900);
    expect(totals.netPayableMinor).toBe(143550);
  });
  it('removes the VAT contained in the fees when prices include VAT', () => {
    const totals = calculateQuotationTotals({ ...base, vatEnabled: true, taxMode: 'INCLUSIVE', whtEnabled: true });
    // 30000 includes 1963 VAT, so the base is 28037 and 3% of it is 841.
    expect(totals.whtMinor).toBe(841);
  });
  it('withholds nothing when there is no delivery or installation fee', () => {
    const totals = calculateQuotationTotals({ ...base, deliveryFeeMinor: 0, installationFeeMinor: 0, vatEnabled: false, taxMode: 'EXCLUSIVE', whtEnabled: true });
    expect(totals.whtMinor).toBe(0);
    expect(totals.netPayableMinor).toBe(105000);
  });
});
