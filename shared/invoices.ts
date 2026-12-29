import { z } from 'zod';
import type { DocumentIssuer } from './signature';
import { documentWarranty, type DocumentWarranty } from './warranty';
import { money } from './schemas';
import type {
  QuotationCompanySnapshot,
  QuotationCustomerSnapshot,
} from './quotations';

export const invoiceStatuses = [
  'DRAFT',
  'ISSUED',
  'DEPOSIT_COMPLETE',
  'PAYMENT_COMPLETE',
  'CANCELLED',
] as const;
export type InvoiceStatus = (typeof invoiceStatuses)[number];

/**
 * Allowed status changes. DEPOSIT_COMPLETE reserves the invoice's products and
 * PAYMENT_COMPLETE sells them; a fully paid invoice can no longer change.
 */
export const invoiceTransitions: Record<InvoiceStatus, readonly InvoiceStatus[]> = {
  DRAFT: ['ISSUED', 'CANCELLED'],
  ISSUED: ['DEPOSIT_COMPLETE', 'PAYMENT_COMPLETE', 'CANCELLED'],
  DEPOSIT_COMPLETE: ['PAYMENT_COMPLETE', 'CANCELLED'],
  PAYMENT_COMPLETE: [],
  CANCELLED: [],
};

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const invoiceItemUpdate = z
  .object({
    id: z.string().min(1),
    displayName: z.string().trim().min(1).max(200),
    description: z.string().trim().max(3000).default(''),
    showDescription: z.boolean().default(true),
    quantity: z.number().int().min(1).max(10000),
    unitPrice: money,
    discount: money,
  })
  .strict();
export const invoiceUpdateInput = z
  .object({
    issueDate: date,
    dueDate: date,
    items: z.array(invoiceItemUpdate).min(1).max(100),
    discount: money,
    deliveryFee: money,
    installationFee: money,
    otherCharges: money,
    vatEnabled: z.boolean(),
    vatRate: z.number().finite().min(0).max(100),
    taxMode: z.enum(['EXCLUSIVE', 'INCLUSIVE']),
    depositAmount: money,
    whtEnabled: z.boolean().default(false),
    warranty: documentWarranty.nullable().default(null),
    /** Account to print; null = the default account. */
    bankAccountId: z.string().min(1).nullable().default(null),
    paymentTerms: z.string().trim().max(2000).default(''),
    paymentTermsEn: z.string().trim().max(2000).default(''),
    warrantyTerms: z.string().trim().max(2000).default(''),
    warrantyTermsEn: z.string().trim().max(2000).default(''),
    notes: z.string().trim().max(5000).default(''),
  })
  .strict()
  .refine((value) => value.dueDate >= value.issueDate, {
    path: ['dueDate'],
    message: 'Due date must be on or after issue date.',
  });
export type InvoiceUpdateInput = z.infer<typeof invoiceUpdateInput>;

export const invoiceAttachmentLimit = 5;
export const invoiceAttachmentMaxBytes = 10 * 1024 * 1024;
export type InvoiceAttachment = {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  createdBy: string;
  createdAt: string;
};
/** One deposit installment received on an invoice. */
export type InvoiceDeposit = {
  id: string;
  amount: number;
  /** YYYY-MM-DD the money arrived. */
  receivedDate: string;
  note: string;
  createdBy: string;
  createdAt: string;
};
export const invoiceDepositInput = z.object({
  amount: z.number().finite().positive().max(1_000_000_000),
  receivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().trim().max(500).default(''),
});
export type InvoiceItem = {
  id: string;
  productId: string | null;
  productName: string;
  brand: string;
  model: string;
  sku: string;
  description: string;
  /** Whether the description is printed on the document. */
  showDescription: boolean;
  specification: string;
  imageAvailable: boolean;
  quantity: number;
  unitPrice: number;
  discount: number;
  lineTotal: number;
  sortOrder: number;
  productStatus: string | null;
  /** Customer the product is currently reserved for, when reserved. */
  reservedForCustomerId: string | null;
};
export type Invoice = {
  id: string;
  invoiceNumber: string;
  quotationId: string;
  quotationNumber: string;
  customerId: string;
  leadId: string | null;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  currency: 'THB' | 'USD';
  customer: QuotationCustomerSnapshot;
  company: QuotationCompanySnapshot;
  salesContactEmail: string;
  salesContactName: string;
  items: InvoiceItem[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  installationFee: number;
  otherCharges: number;
  vatEnabled: boolean;
  vatRate: number;
  taxMode: 'EXCLUSIVE' | 'INCLUSIVE';
  vatAmount: number;
  grandTotal: number;
  beforeTax: number;
  /** Total received so far: the sum of {@link deposits}. */
  depositAmount: number;
  deposits: InvoiceDeposit[];
  whtEnabled: boolean;
  warranty: DocumentWarranty | null;
  /** Percent (3). */
  whtRate: number;
  whtAmount: number;
  netPayable: number;
  bankAccountId: string | null;
  /** Invoices carry payment and warranty terms only (no delivery terms). */
  paymentTerms: string;
  paymentTermsEn: string;
  warrantyTerms: string;
  warrantyTermsEn: string;
  notes: string;
  issuer?: DocumentIssuer;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  /** Payment slips and other evidence (max {@link invoiceAttachmentLimit}). */
  attachments: InvoiceAttachment[];
  history: {
    id: string;
    fromStatus: InvoiceStatus | null;
    toStatus: InvoiceStatus;
    changedBy: string;
    createdAt: string;
  }[];
};
/** Statuses that still have money to collect. */
export const openInvoiceStatuses: readonly InvoiceStatus[] = ['ISSUED', 'DEPOSIT_COMPLETE'];
/** Open invoices due within this many days (including today) count as due soon. */
export const invoiceDueSoonDays = 3;
export type InvoiceDueState = 'OVERDUE' | 'DUE_SOON' | null;

/** Whole days from `from` to `to` (both YYYY-MM-DD); negative when `to` is earlier. */
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * Overdue: open and the due date has passed (Bangkok business day).
 * Due soon: open and due today or within the next few days.
 */
export function invoiceDueState(status: InvoiceStatus, dueDate: string, today: string): InvoiceDueState {
  if (!openInvoiceStatuses.includes(status)) return null;
  const days = daysBetween(today, dueDate);
  if (days < 0) return 'OVERDUE';
  if (days < invoiceDueSoonDays) return 'DUE_SOON';
  return null;
}

/** Money still to collect: the full total, or the balance after a received deposit. */
export function invoiceBalanceMinor(
  status: InvoiceStatus,
  grandTotalMinor: number,
  depositMinor: number,
  whtMinor = 0,
) {
  // The customer pays the grand total less any withholding tax.
  if (status === 'ISSUED') return Math.max(0, grandTotalMinor - whtMinor);
  if (status === 'DEPOSIT_COMPLETE') return Math.max(0, grandTotalMinor - whtMinor - depositMinor);
  return 0;
}

/** Note of the installment the system adds when a deposit invoice is marked paid; translated on screen. */
export const REMAINING_BALANCE_NOTE = 'Remaining balance, recorded when marked paid';

/** An open invoice that is overdue or due soon, for the dashboard and bell. */
export type InvoiceReminder = {
  id: string;
  invoiceNumber: string;
  customerName: string;
  dueDate: string;
  currency: 'THB' | 'USD';
  status: InvoiceStatus;
  balanceDue: number;
  salesContactEmail: string;
  salesContactName: string;
  dueState: Exclude<InvoiceDueState, null>;
  /** Days past due (positive) or until due (zero or negative). */
  daysOverdue: number;
};
export type InvoiceReminderSummary = {
  overdueCount: number;
  dueSoonCount: number;
  /** Overdue balance per currency. */
  overdueTotals: { currency: 'THB' | 'USD'; amount: number }[];
  /** Overdue first (oldest due date first), then due soon. */
  items: InvoiceReminder[];
};

export type InvoiceListItem = Pick<
  Invoice,
  | 'id'
  | 'invoiceNumber'
  | 'quotationId'
  | 'quotationNumber'
  | 'customerId'
  | 'customer'
  | 'issueDate'
  | 'dueDate'
  | 'currency'
  | 'status'
  | 'createdAt'
> & { total: number; balanceDue: number; dueState: InvoiceDueState };
/** Invoice linked to a quotation, shown on the quotation page. */
export type QuotationInvoiceLink = {
  id: string;
  invoiceNumber: string;
  status: InvoiceStatus;
};
