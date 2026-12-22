import { z } from 'zod';
import type { InvoiceReminderSummary } from './invoices';
export const productStatuses = [
  'AVAILABLE',
  'NOT_AVAILABLE',
  'RESERVED',
  'SOLD',
] as const;
export const leadStatuses = [
  'NEW',
  'CONTACTED',
  'INTERESTED',
  'QUOTED',
  'WON',
  'LOST',
] as const;
/** Where a lead first came from. '' means not recorded. */
export const leadSources = [
  'INSTAGRAM',
  'FACEBOOK',
  'MESSENGER',
  'TIKTOK',
  'LINE',
  'WEBSITE',
  'EMAIL',
  'PHONE',
  'WALK_IN',
  'REFERRAL',
  'OTHER',
] as const;
export type LeadSource = (typeof leadSources)[number];
/** Why a lead was lost. Required when a lead moves to LOST. */
export const lostReasons = [
  'PRICE',
  'CONDITION',
  'COMPETITOR',
  'NO_BUDGET',
  'NO_RESPONSE',
  'TIMING',
  'NOT_AVAILABLE',
  'OTHER',
] as const;
export type LostReason = (typeof lostReasons)[number];
const text = z.string().trim().max(10000).default('');
export const money = z
  .number()
  .finite()
  .min(0)
  .max(999999999)
  .refine(
    (v) => Math.abs(v * 100 - Math.round(v * 100)) < 0.00001,
    'Use no more than two decimal places',
  )
  .default(0);
export const productInput = z.object({
  brand: z.string().trim().min(1).max(100),
  model: z.string().trim().min(1).max(200),
  targetBodyPart: text,
  sku: z.string().trim().max(100).optional(),
  // Settings allow category names up to 120 characters; keep product writes aligned.
  category: z.string().trim().min(1, 'Category is required').max(120),
  serialNumber: text,
  condition: text,
  purchaseCost: money,
  sellingPrice: money,
  status: z.enum(productStatuses).default('AVAILABLE'),
  location: text,
  catalogDetail: text,
  descriptionTh: text,
  descriptionEn: text,
  shortDescription: text,
  facebookCaption: text,
  notes: text,
});
const rating = z.number().finite().min(0).max(10).nullable();
const bulletList = z.array(z.string().trim().min(1).max(500)).max(8);
const sourceList = z
  .array(
    z
      .object({
        title: z.string().trim().min(1).max(300),
        url: z.string().url().max(2000),
      })
      .strict(),
  )
  .max(10);
const ratingReasons = z
  .object({
    price: z.string().trim().max(1000),
    design: z.string().trim().max(1000),
    qualityPerformance: z.string().trim().max(1000),
  })
  .strict();
export const productUpdateInput = productInput.partial().extend({
  priceRating: rating.optional(),
  designRating: rating.optional(),
  qualityPerformanceRating: rating.optional(),
  features: bulletList.optional(),
  strengths: bulletList.optional(),
  weaknesses: bulletList.optional(),
  analysisSources: sourceList.optional(),
  ratingReasons: ratingReasons.optional(),
});
/** Accepts "@name", "name" or a profile URL and returns the bare lowercase handle. */
export const normalizeInstagram = (value: string) =>
  value
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '')
    .replace(/^@/, '')
    .replace(/[/?#].*$/, '')
    .toLowerCase();
const instagramHandle = z
  .string()
  .max(200)
  .transform(normalizeInstagram)
  .pipe(z.string().regex(/^[a-z0-9._]{0,30}$/, 'Enter a valid Instagram username.'));
export const instagramLeadInput = z.object({
  instagram: instagramHandle.pipe(z.string().min(1, 'Enter a valid Instagram username.')),
  name: z.string().trim().max(200).default(''),
  productIds: z.array(z.string()).max(100).default([]),
  notes: text,
  nextFollowUpAt: z.string().datetime().nullable().default(null),
});
export const customerInput = z.object({
  name: z.string().trim().min(1).max(200),
  companyName: text,
  contactName: text,
  phone: text,
  lineId: text,
  instagram: instagramHandle.default(''),
  email: z.union([z.literal(''), z.string().email()]).default(''),
  billingAddress: text,
  budget: money,
  interestedIn: text,
  notes: text,
});
export const leadInput = z.object({
  customerId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  status: z.enum(leadStatuses).default('NEW'),
  assignedTo: z.union([z.literal(''), z.string().email()]).default(''),
  estimatedValue: money,
  lastContactAt: z.string().datetime().nullable().default(null),
  viewingAt: z.string().datetime().nullable().default(null),
  nextFollowUpAt: z.string().datetime().nullable().default(null),
  notes: text,
  source: z.enum(['', ...leadSources]).default(''),
  lostReason: z.enum(['', ...lostReasons]).default(''),
  lostNote: z.string().trim().max(1000).default(''),
  productIds: z.array(z.string()).max(100).default([]),
});
export const descriptionSchema = z
  .object({
    descriptionTh: z.string().max(10000),
    descriptionEn: z.string().max(10000),
    shortDescription: z.string().max(2000),
    facebookCaption: z.string().max(10000),
    priceRating: rating,
    designRating: rating,
    qualityPerformanceRating: rating,
    features: bulletList.default([]),
    strengths: bulletList,
    weaknesses: bulletList,
    analysisSources: sourceList.default([]),
    ratingReasons: ratingReasons.default({
      price: '',
      design: '',
      qualityPerformance: '',
    }),
  })
  .strict();
export const generateInput = z.object({
  target: z
    .enum([
      'all',
      'descriptionTh',
      'descriptionEn',
      'shortDescription',
      'facebookCaption',
    ])
    .default('all'),
});
export type ProductInput = z.infer<typeof productInput>;
export type CustomerInput = z.infer<typeof customerInput>;
export type LeadInput = z.infer<typeof leadInput>;
export type Descriptions = z.infer<typeof descriptionSchema>;
export type Product = ProductInput & {
  id: string;
  sku: string;
  isPublished: boolean;
  showPrice: boolean;
  publicSlug: string | null;
  publicDescriptionTh: string;
  publicDescriptionEn: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  soldAt: string | null;
  archivedAt: string | null;
  priceRating: number | null;
  designRating: number | null;
  qualityPerformanceRating: number | null;
  features: string[];
  strengths: string[];
  weaknesses: string[];
  analysisSources: { title: string; url: string }[];
  ratingReasons: {
    price: string;
    design: string;
    qualityPerformance: string;
  };
  primaryImageId?: string | null;
  reservedCustomerName?: string | null;
};
export type ProductImage = {
  id: string;
  productId: string;
  r2Key: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  sortOrder: number;
  isPrimary: boolean;
  createdAt: string;
};
export type Customer = CustomerInput & {
  id: string;
  createdAt: string;
  updatedAt: string;
};
export type Lead = LeadInput & {
  id: string;
  createdAt: string;
  updatedAt: string;
  customerName?: string;
  products?: Product[];
};
export type Activity = {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  description: string;
  userEmail: string;
  createdAt: string;
};
export type Reservation = {
  id: string;
  productId: string;
  customerId: string;
  leadId: string | null;
  reservedAt: string;
  expiresAt: string | null;
  notes: string;
  customerName?: string;
};
export type Settings = {
  brands: string[];
  categories: string[];
  conditions: string[];
  userEmail: string;
  environment: string;
  aiConfigured: boolean;
  maxUploadMB: number;
  timezone: string;
  canManageUsers: boolean;
};
export type ProductDetail = {
  product: Product;
  images: ProductImage[];
  reservation: Reservation | null;
  activities: Activity[];
};
export type CustomerDetail = {
  customer: Customer;
  leads: Lead[];
  activities: Activity[];
  quotations?: {
    id: string;
    quotationNumber: string;
    status: string;
    issueDate: string;
    validUntil: string;
    currency: 'THB' | 'USD';
    grandTotal: number;
  }[];
};
export type LeadDetail = {
  messenger?: { conversationId: string; source: string; displayName: string } | null;
  lead: Lead;
  customer: Customer;
  products: Product[];
  activities: Activity[];
};
export type Dashboard = {
  available: number;
  reserved: number;
  soldThisMonth: number;
  inventoryCostValue: number;
  activeLeads: number;
  dueToday: number;
  overdue: number;
  recentProducts: Product[];
  followups: Lead[];
  recentSales: Product[];
  invoices: InvoiceReminderSummary;
  leadSources: {
    /** First Bangkok day counted (90 days including today). */
    since: string;
    sources: {
      source: LeadInput['source'];
      leads: number;
      won: number;
      lost: number;
      wonValue: number;
    }[];
    lostReasons: { reason: LeadInput['lostReason']; count: number }[];
  };
};

export const salespersonInput = z
  .object({
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    phone: z.string().trim().max(50).default(''),
    /** Left as it is when not sent. */
    jobTitle: z.string().trim().max(100).optional(),
  })
  .strict();
export type SalespersonInput = z.infer<typeof salespersonInput>;
export const salespersonCommissionInput = z
  .object({
    percent: z.number().min(0).max(100).refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'Use at most 2 decimals.'),
  })
  .strict();
export type Salesperson = SalespersonInput & {
  email: string;
  lineReady: boolean;
  /** Share of every commission note, in percent. */
  commissionPercent: number;
  jobTitle?: string;
  isAdmin: boolean;
};
export function salespersonName(sale: Salesperson) {
  return (
    [sale.firstName, sale.lastName].filter(Boolean).join(' ') || sale.email
  );
}

export const chatInput = z
  .object({
    requestId: z.string().uuid(),
    body: z.string().trim().max(2000).default(''),
    productIds: z.array(z.string().min(1).max(100)).max(3).default([]),
    mentions: z
      .array(
        z
          .object({
            email: z.string().email().max(254),
            token: z.string().trim().min(2).max(120),
          })
          .strict(),
      )
      .max(10)
      .default([]),
  })
  .strict()
  .refine((v) => !!v.body || v.productIds.length > 0, {
    message: 'Write a message or attach equipment.',
  })
  .refine((v) => new Set(v.productIds).size === v.productIds.length, {
    message: 'Each equipment item can only be attached once.',
  });
export const inventoryAssistantInput = z
  .object({
    message: z.string().trim().min(1).max(1000),
    language: z.enum(['th', 'en']),
    history: z
      .array(
        z
          .object({
            role: z.enum(['user', 'assistant']),
            content: z.string().trim().min(1).max(1000),
          })
          .strict(),
      )
      .max(8)
      .default([]),
  })
  .strict();
export type InventoryAssistantInput = z.infer<typeof inventoryAssistantInput>;
export type ChatProduct = Pick<
  Product,
  | 'id'
  | 'sku'
  | 'brand'
  | 'model'
  | 'status'
  | 'sellingPrice'
  | 'primaryImageId'
  | 'archivedAt'
>;
export type ChatMessage = {
  id: number;
  senderEmail: string;
  senderName: string;
  body: string;
  mentions: { email: string; token: string }[];
  createdAt: string;
  products: ChatProduct[];
  reactions: ChatReaction[];
  readCount?: number;
};
export type ChatReaction = { emoji: string; count: number; reactedByMe: boolean };
export type ChatReadCursor = { email: string; lastReadMessageId: number };
export type ChatPage = {
  messages: ChatMessage[];
  hasMore: boolean;
  userEmail: string;
  readCursors?: ChatReadCursor[];
};
