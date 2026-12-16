export function toMinor(value: number): number {
  const result = Math.round(value * 100);
  if (!Number.isSafeInteger(result) || result < 0)
    throw new RangeError('Quotation amount exceeds the supported range.');
  return result;
}

export function fromMinor(value: number): number {
  return value / 100;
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
  // Withholding tax applies to the service charges (delivery and installation), excluding VAT.
  const serviceMinor = input.deliveryFeeMinor + input.installationFeeMinor;
  const whtBaseMinor =
    input.vatEnabled && input.taxMode === 'INCLUSIVE'
      ? serviceMinor - Math.round((serviceMinor * input.vatRateBps) / (10000 + input.vatRateBps))
      : serviceMinor;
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
