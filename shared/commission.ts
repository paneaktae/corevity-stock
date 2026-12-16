import { z } from 'zod';

export const COMMISSION_RATE_PERCENT = 15;

const amount = z.number().finite().min(0).max(1_000_000_000);
const signed = z.number().finite().min(-1_000_000_000).max(1_000_000_000);
export const commissionData = z
  .object({
    lines: z
      .array(
        z
          .object({
            name: z.string().trim().max(500),
            sku: z.string().trim().max(100).default(''),
            sale: amount,
            cost: amount,
          })
          .strict(),
      )
      .max(200),
    /** Delivery, installation and other charges billed to the customer. */
    charges: amount,
    /** Invoice-level discount. */
    discount: amount,
    /** VAT contained in the prices above (tax-inclusive invoices only). */
    vatIncluded: amount,
    transportCost: amount,
    repairCost: amount,
    otherCost: amount,
    ratePercent: z.number().finite().min(0).max(100),
    /** Typed-in profit; null = calculated from the figures above. */
    profitOverride: signed.nullable(),
    /** Typed-in commission; null = rate × profit. */
    commissionOverride: amount.nullable(),
    notes: z.string().trim().max(5000),
  })
  .strict();
export type CommissionData = z.infer<typeof commissionData>;

/** All amounts in THB; calculated in satang to avoid rounding drift. */
export function calculateCommission(data: CommissionData) {
  const minor = (value: number) => Math.round(value * 100);
  const saleMinor =
    data.lines.reduce((sum, line) => sum + minor(line.sale), 0) +
    minor(data.charges) -
    minor(data.discount) -
    minor(data.vatIncluded);
  const costMinor =
    data.lines.reduce((sum, line) => sum + minor(line.cost), 0) +
    minor(data.transportCost) +
    minor(data.repairCost) +
    minor(data.otherCost);
  const profitMinor =
    data.profitOverride === null ? saleMinor - costMinor : minor(data.profitOverride);
  // A loss earns no commission.
  const commissionMinor =
    data.commissionOverride === null
      ? Math.round((Math.max(0, profitMinor) * data.ratePercent) / 100)
      : minor(data.commissionOverride);
  return {
    sale: saleMinor / 100,
    cost: costMinor / 100,
    profit: profitMinor / 100,
    commission: commissionMinor / 100,
    ownerShare: (profitMinor - commissionMinor) / 100,
    profitMinor,
    commissionMinor,
  };
}

export type CommissionListItem = {
  id: string;
  noteNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  customerName: string;
  paidDate: string;
  profit: number;
  commission: number;
  edited: boolean;
};
export type CommissionNote = CommissionListItem & {
  data: CommissionData;
  updatedAt: string;
  updatedBy: string;
};
