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

export const commissionStatuses = ['WAITING_DELIVERY', 'PENDING', 'RECEIVED', 'NONE'] as const;
export type CommissionStatus = (typeof commissionStatuses)[number];
export const commissionStatusLabels: Record<CommissionStatus, string> = {
  WAITING_DELIVERY: 'Waiting for delivery',
  PENDING: 'Commission not received',
  RECEIVED: 'Commission received',
  NONE: 'No commission',
};
export const commissionReceivedInput = z
  .object({ receivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable() })
  .strict();

/**
 * The wait starts when the customer has paid and everything is delivered,
 * whichever happens last.
 */
export function commissionState(
  note: { paidDate: string; deliveredDate: string | null; receivedDate: string | null; commission: number },
  today: string,
): { status: CommissionStatus; daysWaiting: number | null } {
  if (note.receivedDate) return { status: 'RECEIVED', daysWaiting: null };
  if (note.commission <= 0) return { status: 'NONE', daysWaiting: null };
  if (!note.deliveredDate) return { status: 'WAITING_DELIVERY', daysWaiting: null };
  const start = note.deliveredDate > note.paidDate ? note.deliveredDate : note.paidDate;
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000);
  return { status: 'PENDING', daysWaiting: Math.max(0, days) };
}

export function pendingCommissions(notes: CommissionListItem[]) {
  const pending = notes.filter((note) => note.status === 'PENDING');
  return {
    count: pending.length,
    total: pending.reduce((sum, note) => sum + Math.round(note.commission * 100), 0) / 100,
    oldestDays: pending.reduce((max, note) => Math.max(max, note.daysWaiting ?? 0), 0),
  };
}

export type CommissionListItem = {
  id: string;
  noteNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  customerName: string;
  paidDate: string;
  /** Sale amount before VAT, after discount, including charges. */
  sale: number;
  profit: number;
  commission: number;
  edited: boolean;
  /** Bangkok date every invoice line was delivered; null while delivery is incomplete. */
  deliveredDate: string | null;
  /** Bangkok date the commission was received; null = not yet. */
  receivedDate: string | null;
  status: CommissionStatus;
  /** Every salesperson's share; frozen once the commission is received. */
  shares: CommissionShare[];
  /** Days since both paid and fully delivered; set only while PENDING. */
  daysWaiting: number | null;
};
/** A salesperson's percentage of a note's commission. */
export type CommissionShare = { email: string; name: string; percent: number };
/** Rounds down to the satang so the shares never exceed the commission. */
export const commissionShareAmount = (commission: number, percent: number) =>
  Math.floor((Math.round(commission * 100) * Math.round(percent * 100)) / 10000) / 100;
export const commissionImageLimit = 5;
export const commissionImageMaxBytes = 10 * 1024 * 1024;
export type CommissionImage = { id: string; fileName: string; mimeType: string; fileSize: number; createdBy: string; createdAt: string };
export type CommissionNote = CommissionListItem & {
  data: CommissionData;
  /** Photos attached to the note (max {@link commissionImageLimit}). */
  images: CommissionImage[];
  updatedAt: string;
  updatedBy: string;
};
