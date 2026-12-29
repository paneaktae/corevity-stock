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
    /** Tax the customer withheld: off the sale and also a cost, as the owner agreed; notes saved before this field have none. */
    withholdingTax: amount.default(0),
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
/** As stored: older notes have no withholding tax. */
export type CommissionData = Omit<z.infer<typeof commissionData>, 'withholdingTax'> & { withholdingTax?: number };

/** All amounts in THB; calculated in satang to avoid rounding drift. */
export function calculateCommission(data: CommissionData) {
  const minor = (value: number) => Math.round(value * 100);
  // Deliberately counted twice, the way the commission is settled: the sale is what the
  // customer really paid, and the tax is a cost as well.
  const withholdingMinor = minor(data.withholdingTax ?? 0);
  const saleMinor =
    data.lines.reduce((sum, line) => sum + minor(line.sale), 0) +
    minor(data.charges) -
    minor(data.discount) -
    minor(data.vatIncluded) -
    withholdingMinor;
  const costMinor =
    data.lines.reduce((sum, line) => sum + minor(line.cost), 0) +
    minor(data.transportCost) +
    minor(data.repairCost) +
    minor(data.otherCost) +
    withholdingMinor;
  const profitMinor =
    data.profitOverride === null ? saleMinor - costMinor : minor(data.profitOverride);
  // A loss earns no commission.
  const commissionMinor =
    data.commissionOverride === null
      ? Math.round((Math.max(0, profitMinor) * data.ratePercent) / 100)
      : minor(data.commissionOverride);
  return {
    /** Before VAT, after withholding tax. */
    sale: saleMinor / 100,
    withholdingTax: withholdingMinor / 100,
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
    // The money still to come in: the expenses are paid out of it afterwards.
    total: pending.reduce((sum, note) => sum + Math.round(note.commission * 100) + Math.round(note.deducted * 100), 0) / 100,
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
  /** Final commission, after the selected company expenses: what is shared and reported. */
  commission: number;
  /** Company expenses already taken off {@link commission}. */
  deducted: number;
  edited: boolean;
  /** Bangkok date every invoice line was delivered; null while delivery is incomplete. */
  deliveredDate: string | null;
  /** Bangkok date the commission was received; null = not yet. */
  receivedDate: string | null;
  status: CommissionStatus;
  /** Every salesperson's share; frozen once the commission is received. */
  shares: CommissionShare[];
  /** Salespeople left out of this note. */
  excluded: string[];
  /** Shares already paid out to salespeople. */
  payouts: CommissionPayout[];
  /** Days since both paid and fully delivered; set only while PENDING. */
  daysWaiting: number | null;
};
/** A salesperson's percentage of a note's commission. */
export type CommissionShare = { email: string; name: string; percent: number };
/** Rounds down to the satang so the shares never exceed the commission. */
export const commissionShareAmount = (commission: number, percent: number) =>
  // The small epsilon absorbs floating point error in uneven percentages such as 5/3.
  Math.floor((Math.round(commission * 100) * percent) / 100 + 1e-6) / 100;
export const formatPercent = (percent: number) => `${Math.round(percent * 100) / 100}%`;
/**
 * Splits the percentages of the salespeople left out equally between those who stay in.
 * Only people with a share above 0% take part.
 */
export function redistributeShares(shares: CommissionShare[], excluded: string[]): CommissionShare[] {
  const out = new Set(excluded);
  const staying = shares.filter((share) => share.percent > 0 && !out.has(share.email)).length;
  const freed = shares.reduce((sum, share) => sum + (out.has(share.email) ? share.percent : 0), 0);
  return shares.map((share) => ({
    ...share,
    percent: out.has(share.email) ? 0 : share.percent > 0 ? share.percent + freed / staying : 0,
  }));
}
export const commissionRecipientsInput = z.object({ excluded: z.array(z.string().trim().toLowerCase().max(254)).max(100) }).strict();
/** What happened to the LINE message about a payment; the payment is recorded either way. */
export type PayoutNotice = 'SENT' | 'NOT_LINKED' | 'NOT_CONFIGURED' | 'FAILED';
export type CommissionPayout = { email: string; amount: number; paidDate: string; slipId: string | null };
export const commissionSlipMaxBytes = 10 * 1024 * 1024;
/** LINE's limit for the preview picture. */
export const commissionSlipPreviewMaxBytes = 1024 * 1024;
/** How long the link LINE loads a slip from keeps working. */
export const commissionSlipLinkDays = 30;
export const commissionPayoutInput = z
  .object({
    email: z.string().trim().toLowerCase().max(254),
    noteIds: z.array(z.string().min(1).max(100)).min(1).max(200),
    paidDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    /** The total the administrator confirmed; a changed share rejects the payment. */
    expectedTotal: z.number().finite().positive(),
  })
  .strict();
export const commissionImageLimit = 5;
export const commissionImageMaxBytes = 10 * 1024 * 1024;
export type CommissionImage = { id: string; fileName: string; mimeType: string; fileSize: number; createdBy: string; createdAt: string };
/** A company expense that is, or can be, taken off a note's commission. */
export type CommissionExpense = {
  id: string;
  expenseNumber: string;
  expenseDate: string;
  description: string;
  vendor: string;
  categoryName: string;
  dueDate: string | null;
  /** Full amount in THB. */
  amount: number;
  /** Allocated to a product of this invoice, so probably already in the note's cost. */
  inCost: boolean;
};
/**
 * The invoice's totals. The note page adds the VAT to both the sale and the cost, so the
 * profit is the same as from the sale before VAT that {@link calculateCommission} uses.
 */
export type CommissionInvoice = { grandTotal: number; vat: number };
export type CommissionNote = CommissionListItem & {
  /** Expenses selected on this note; paid once the commission is received. */
  expenses: CommissionExpense[];
  data: CommissionData;
  invoice: CommissionInvoice;
  /** Photos attached to the note (max {@link commissionImageLimit}). */
  images: CommissionImage[];
  updatedAt: string;
  updatedBy: string;
};

/** PAID to the salesperson; READY when the company has the money; otherwise WAITING. */
export type SalesCommissionState = 'PAID' | 'READY' | 'WAITING';
export type SalesCommissionLine = { note: CommissionListItem; percent: number; amount: number; state: SalesCommissionState; paidDate: string | null; slipId: string | null };
export type SalesCommissionPerson = {
  email: string;
  name: string;
  percents: number[];
  total: number;
  paid: number;
  ready: number;
  waiting: number;
  paidInvoices: number;
  lines: SalesCommissionLine[];
};

/** Totals per salesperson, added up in satang. */
export function salesCommissionSummary(notes: CommissionListItem[]) {
  const people = new Map<string, SalesCommissionPerson>();
  const paidNotes = new Set<string>();
  let commission = 0;
  let shared = 0;
  for (const note of notes) {
    commission += Math.round(note.commission * 100);
    for (const share of note.shares) {
      const person = people.get(share.email) ?? { email: share.email, name: share.name, percents: [], total: 0, paid: 0, ready: 0, waiting: 0, paidInvoices: 0, lines: [] };
      people.set(share.email, person);
      if (share.percent && !person.percents.includes(share.percent)) person.percents.push(share.percent);
      const payout = note.payouts.find((item) => item.email === share.email);
      const amount = payout ? payout.amount : commissionShareAmount(note.commission, share.percent);
      if (!amount) continue;
      const state: SalesCommissionState = payout ? 'PAID' : note.receivedDate ? 'READY' : 'WAITING';
      const key = state === 'PAID' ? 'paid' : state === 'READY' ? 'ready' : 'waiting';
      const satang = Math.round(amount * 100);
      person.total += satang;
      person[key] += satang;
      shared += satang;
      if (payout) {
        person.paidInvoices += 1;
        paidNotes.add(note.id);
      }
      person.lines.push({ note, percent: share.percent, amount, state, paidDate: payout?.paidDate ?? null, slipId: payout?.slipId ?? null });
    }
  }
  const list = [...people.values()].map((person) => ({ ...person, total: person.total / 100, paid: person.paid / 100, ready: person.ready / 100, waiting: person.waiting / 100 }));
  const sum = (key: 'paid' | 'ready' | 'waiting') => list.reduce((total, person) => total + Math.round(person[key] * 100), 0) / 100;
  return { people: list, paid: sum('paid'), ready: sum('ready'), waiting: sum('waiting'), paidInvoices: paidNotes.size, company: (commission - shared) / 100 };
}
