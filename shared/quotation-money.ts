export function toMinor(value: number): number {
  const result = Math.round(value * 100);
  if (!Number.isSafeInteger(result) || result < 0)
    throw new RangeError('Quotation amount exceeds the supported range.');
  return result;
}

export function fromMinor(value: number): number {
  return value / 100;
}

/**
 * Item discounts are entered per unit but stored per line (quantity × unit discount).
 * Whole satang, so the line and the document totals agree.
 */
export function lineDiscountFromUnit(unitDiscount: number, quantity: number): number {
  return Math.round(unitDiscount * quantity * 100) / 100;
}
/**
 * The per-unit discount of a stored line discount, for showing and editing. Eight decimals,
 * so a line discount that does not divide evenly (saved before discounts were per unit)
 * still comes back to the same satang amount when it is multiplied again.
 */
export function unitDiscountOf(lineDiscount: number, quantity: number): number {
  return quantity > 0 ? Number((lineDiscount / quantity).toFixed(8)) : 0;
}
/** The deposit asked for: a percentage (basis points) of the net payable, in satang. */
export function depositMinorFromPercent(netPayableMinor: number, percentBps: number): number {
  return Math.round((netPayableMinor * percentBps) / 10000);
}

export type LineInput = {
  quantity: number;
  unitPriceMinor: number;
  discountMinor: number;
};
/** Withholding tax rate (3%), taken from the delivery and installation fees only. */
export const WHT_RATE_BPS = 300;

export type TotalsInput = {
  lines: LineInput[];
  discountMinor: number;
  deliveryFeeMinor: number;
  installationFeeMinor: number;
  otherChargesMinor: number;
  vatEnabled: boolean;
  vatRateBps: number;
  taxMode: 'EXCLUSIVE' | 'INCLUSIVE';
  whtEnabled?: boolean;
  whtRateBps?: number;
};
export type Totals = {
  lineTotalsMinor: number[];
  subtotalMinor: number;
  beforeTaxMinor: number;
  vatMinor: number;
  grandTotalMinor: number;
  /** Withholding tax; 0 unless enabled. */
  whtMinor: number;
  /** Grand total less withholding tax: what the customer pays. */
  netPayableMinor: number;
};

function safe(value: number) {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new RangeError('Quotation total exceeds the supported range.');
  return value;
}

export function calculateQuotationTotals(input: TotalsInput): Totals {
  const lineTotalsMinor = input.lines.map((line) => {
    const gross = safe(line.quantity * line.unitPriceMinor);
    if (line.discountMinor > gross)
      throw new RangeError('Item discount cannot exceed its line amount.');
    return safe(gross - line.discountMinor);
  });
  const subtotalMinor = safe(
    lineTotalsMinor.reduce((sum, total) => safe(sum + total), 0),
  );
  if (input.discountMinor > subtotalMinor)
    throw new RangeError('Quotation discount cannot exceed the subtotal.');
  const beforeTaxMinor = safe(
    subtotalMinor -
      input.discountMinor +
      input.deliveryFeeMinor +
      input.installationFeeMinor +
      input.otherChargesMinor,
  );
  const vatMinor = input.vatEnabled
    ? input.taxMode === 'INCLUSIVE'
      ? Math.round(
          (beforeTaxMinor * input.vatRateBps) / (10000 + input.vatRateBps),
        )
      : Math.round((beforeTaxMinor * input.vatRateBps) / 10000)
    : 0;
  safe(vatMinor);
  const grandTotalMinor =
    input.vatEnabled && input.taxMode === 'INCLUSIVE'
      ? beforeTaxMinor
      : safe(beforeTaxMinor + vatMinor);
  // Withholding tax applies to the delivery and installation fees as entered;
  // VAT is not taken out of them, even when prices include VAT.
  const whtBaseMinor = input.deliveryFeeMinor + input.installationFeeMinor;
  const whtMinor = input.whtEnabled
    ? Math.round((whtBaseMinor * (input.whtRateBps ?? WHT_RATE_BPS)) / 10000)
    : 0;
  return {
    lineTotalsMinor,
    subtotalMinor,
    beforeTaxMinor,
    vatMinor,
    grandTotalMinor,
    whtMinor,
    netPayableMinor: grandTotalMinor - whtMinor,
  };
}
