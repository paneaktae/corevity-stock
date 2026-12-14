import { z } from 'zod';
import { money } from './schemas';
import type { InvoiceStatus } from './invoices';
import type {
  QuotationCompanySnapshot,
  QuotationCustomerSnapshot,
} from './quotations';

export const deliveryStatuses = [
  'SCHEDULED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const;
export type DeliveryStatus = (typeof deliveryStatuses)[number];

/** Invoices that can get a delivery note: the deposit or the full payment is in. */
export const deliverableInvoiceStatuses: readonly InvoiceStatus[] = [
  'DEPOSIT_COMPLETE',
  'PAYMENT_COMPLETE',
];

/**
 * Allowed status changes. Out for delivery can go back to scheduled when a trip
 * is postponed. Delivered and cancelled are final.
 */
export const deliveryTransitions: Record<
  DeliveryStatus,
  readonly DeliveryStatus[]
> = {
  SCHEDULED: ['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['SCHEDULED', 'DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
};
/** Delivery notes in these statuses can still be edited. */
export const editableDeliveryStatuses: readonly DeliveryStatus[] = [
  'SCHEDULED',
  'OUT_FOR_DELIVERY',
];

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optionalText = (max: number) => z.string().trim().max(max).default('');
const mapUrl = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (value) => !value || /^https:\/\//i.test(value),
    'Map link must start with https://',
  )
  .default('');

/** Fields the team edits while the delivery is not done. */
export const deliveryDetailsInput = z
  .object({
    deliveryDate: date,
    timeSlot: optionalText(60),
    recipientName: optionalText(200),
    recipientPhone: optionalText(60),
    deliveryAddress: optionalText(2000),
    mapUrl,
    installationRequired: z.boolean().default(false),
    deliveryTeam: optionalText(300),
    collectOnDelivery: money.default(0),
    notes: optionalText(4000),
  })
  .strict();
export type DeliveryDetailsInput = z.infer<typeof deliveryDetailsInput>;

export const deliveryCreateInput = deliveryDetailsInput
  .extend({
    invoiceId: z.string().min(1),
    invoiceItemIds: z
      .array(z.string().min(1))
      .min(1, 'Choose at least one product to deliver.')
      .max(100),
  })
  .strict();
export type DeliveryCreateInput = z.infer<typeof deliveryCreateInput>;

export const deliveryStatusInput = z
  .object({
    status: z.enum(deliveryStatuses),
    receivedBy: z.string().trim().max(200).optional(),
    completionNotes: z.string().trim().max(4000).optional(),
  })
  .strict();

export type DeliveryItem = {
  id: string;
  invoiceItemId: string;
  productId: string | null;
  productName: string;
  specification: string;
  sku: string;
  serialNumber: string;
  quantity: number;
  /** Internal storage location of the product, for picking. Never printed. */
  location: string;
};
export const deliveryPhotoLimit = 10;
export const deliveryPhotoMaxBytes = 10 * 1024 * 1024;
export type DeliveryPhoto = {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  createdBy: string;
  createdAt: string;
};

export type DeliveryNote = DeliveryDetailsInput & {
  id: string;
  deliveryNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceStatus: InvoiceStatus;
  customerId: string;
  status: DeliveryStatus;
  currency: 'THB' | 'USD';
  customer: QuotationCustomerSnapshot;
  /** Current company settings, as on invoices. */
  company: QuotationCompanySnapshot;
  items: DeliveryItem[];
  /** Proof-of-delivery photos (max {@link deliveryPhotoLimit}). */
  photos: DeliveryPhoto[];
  receivedBy: string;
  completionNotes: string;
  deliveredAt: string | null;
  cancelledAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  history: {
    id: string;
    description: string;
    userEmail: string;
    createdAt: string;
  }[];
};
export type DeliveryListItem = Pick<
  DeliveryNote,
  | 'id'
  | 'deliveryNumber'
  | 'invoiceId'
  | 'invoiceNumber'
  | 'customerId'
  | 'customer'
  | 'status'
  | 'deliveryDate'
  | 'timeSlot'
  | 'deliveryAddress'
  | 'installationRequired'
  | 'deliveryTeam'
  | 'collectOnDelivery'
  | 'currency'
  | 'deliveredAt'
> & { itemCount: number };

/** One invoice line and whether it is already on a delivery note that is not cancelled. */
export type DeliverableLine = {
  invoiceItemId: string;
  productName: string;
  specification: string;
  sku: string;
  serialNumber: string;
  quantity: number;
  deliveryId: string | null;
  deliveryNumber: string | null;
};
/** What the create form needs from an invoice. */
export type DeliveryInvoiceSource = {
  invoiceId: string;
  invoiceNumber: string;
  invoiceStatus: InvoiceStatus;
  currency: 'THB' | 'USD';
  customer: QuotationCustomerSnapshot;
  /** Unpaid balance: total − deposit while only the deposit is in, otherwise 0. */
  balanceDue: number;
  installationFee: number;
  lines: DeliverableLine[];
};
