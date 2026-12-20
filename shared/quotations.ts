import { z } from 'zod';
import type { DocumentIssuer } from './signature';
import { documentWarranty, type DocumentWarranty } from './warranty';
import { money } from './schemas';
import type { QuotationInvoiceLink } from './invoices';

export const quotationStatuses = [
  'DRAFT',
  'SENT',
  'ACCEPTED',
  'REJECTED',
  'EXPIRED',
  'CANCELLED',
] as const;
export type QuotationStatus = (typeof quotationStatuses)[number];

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const quotationItemInput = z
  .object({
    productId: z.string().min(1),
    imageId: z.string().max(100).nullable().default(null),
    displayName: z.string().trim().min(1).max(200),
    description: z.string().trim().max(3000).default(''),
    /** Print the description on the document; false hides it for this item. */
    showDescription: z.boolean().default(true),
    quantity: z.number().int().min(1).max(10000),
    unitPrice: money,
    discount: money,
  })
  .strict();
export const quotationInput = z
  .object({
    customerId: z.string().min(1),
    leadId: z.string().min(1).nullable().default(null),
    issueDate: date,
    validUntil: date,
    currency: z.enum(['THB', 'USD']).default('THB'),
    items: z.array(quotationItemInput).min(1).max(100),
    discount: money,
    /** Deposit asked for, as a percentage of the net payable (0 = none). */
    depositPercent: z.number().finite().min(0).max(100).default(0),
    deliveryFee: money,
    installationFee: money,
    otherCharges: money,
    vatEnabled: z.boolean().default(false),
    vatRate: z.number().finite().min(0).max(100).default(7),
    taxMode: z.enum(['EXCLUSIVE', 'INCLUSIVE']).default('EXCLUSIVE'),
    paymentTerms: z.string().trim().max(2000).default(''),
    deliveryTerms: z.string().trim().max(2000).default(''),
    warrantyTerms: z.string().trim().max(2000).default(''),
    paymentTermsEn: z.string().trim().max(2000).default(''),
    deliveryTermsEn: z.string().trim().max(2000).default(''),
    warrantyTermsEn: z.string().trim().max(2000).default(''),
    /** Print the bank account name and number from Settings on this quotation. */
    showBankAccount: z.boolean().default(false),
    /** Account to print when showBankAccount is on; null = the default account. */
    bankAccountId: z.string().min(1).nullable().default(null),
    /** Withholding tax (3% of the amount before VAT) deducted from what the customer pays. */
    whtEnabled: z.boolean().default(false),
    /** Copy of the chosen warranty set; null = none. */
    warranty: documentWarranty.nullable().default(null),
    notes: z.string().trim().max(5000).default(''),
  })
  .strict()
  .refine((value) => value.validUntil >= value.issueDate, {
    path: ['validUntil'],
    message: 'Valid until must be on or after issue date.',
  });
export type QuotationInput = z.infer<typeof quotationInput>;
export type QuotationItemInput = z.infer<typeof quotationItemInput>;

export const quotationSettingsInput = z
  .object({
    companyNameTh: z.string().trim().max(200),
    companyNameEn: z.string().trim().max(200),
    address: z.string().trim().max(2000),
    phone: z.string().trim().max(100),
    email: z.union([z.literal(''), z.string().email()]),
    taxId: z.string().trim().max(100),
    lineUrl: z.union([z.literal(''), z.string().url()]).default(''),
    facebookUrl: z.union([z.literal(''), z.string().url()]).default(''),
    /** International format without "+", e.g. 66812345678; spaces, dashes and "+" are removed. */
    whatsappNumber: z
      .string()
      .max(40)
      .transform((value) => value.replace(/[\s()+-]/g, ''))
      .pipe(z.string().regex(/^([1-9]\d{7,14})?$/, 'Enter the WhatsApp number with its country code, e.g. 66812345678.'))
      .default(''),
    instagramUrl: z
      .union([
        z.literal(''),
        z.string().regex(/^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]{1,30}\/?$/, 'Enter an Instagram profile URL.'),
      ])
      .default(''),
    bankDetails: z.string().trim().max(2000),
    paymentTerms: z.string().trim().max(2000),
    deliveryTerms: z.string().trim().max(2000),
    warrantyTerms: z.string().trim().max(2000),
    paymentTermsEn: z.string().trim().max(2000).default(''),
    deliveryTermsEn: z.string().trim().max(2000).default(''),
    warrantyTermsEn: z.string().trim().max(2000).default(''),
    bankDetailsEn: z.string().trim().max(2000).default(''),
    /** Printed on invoices with the account name (bankDetails / bankDetailsEn). */
    bankAccountNumber: z.string().trim().max(100).default(''),
    defaultVatRate: z.number().finite().min(0).max(100),
  })
  .strict();
export type QuotationSettingsInput = z.infer<typeof quotationSettingsInput>;

export type QuotationCustomerSnapshot = {
  name: string;
  companyName: string;
  contactName: string;
  phone: string;
  email: string;
  billingAddress: string;
};
export type QuotationCompanySnapshot = QuotationSettingsInput & {
  logoAvailable: boolean;
  /** Bank name of the account chosen for the document (bankDetails/bankAccountNumber hold the rest). */
  bankName?: string;
  swiftCode?: string;
};
export type QuotationItem = {
  id: string;
  productId: string | null;
  productName: string;
  brand: string;
  model: string;
  sku: string;
  description: string;
  /** Whether the description is printed on the document. */
  showDescription: boolean;
  condition: string;
  /** Product specification (Inventory "Specification"), read live from the product. */
  specification: string;
  imageAvailable: boolean;
  imageId: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  lineTotal: number;
  sortOrder: number;
  productStatus: string | null;
};
export type Quotation = {
  id: string;
  quotationNumber: string;
  customerId: string;
  leadId: string | null;
  status: QuotationStatus;
  issueDate: string;
  validUntil: string;
  currency: 'THB' | 'USD';
  customer: QuotationCustomerSnapshot;
  company: QuotationCompanySnapshot;
  salesContactEmail: string;
  salesContactName: string;
  items: QuotationItem[];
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
  /** Deposit percentage of the net payable, and the amount it comes to. */
  depositPercent: number;
  depositAmount: number;
  paymentTerms: string;
  deliveryTerms: string;
  warrantyTerms: string;
  paymentTermsEn: string;
  deliveryTermsEn: string;
  warrantyTermsEn: string;
  showBankAccount: boolean;
  bankAccountId: string | null;
  warranty: DocumentWarranty | null;
  whtEnabled: boolean;
  /** Percent (3). */
  whtRate: number;
  whtAmount: number;
  netPayable: number;
  notes: string;
  createdBy: string;
  issuer?: DocumentIssuer;
  createdAt: string;
  updatedAt: string;
  /** Latest invoice issued from this quotation (a cancelled one only if no other exists). */
  invoice?: QuotationInvoiceLink | null;
  history: {
    id: string;
    fromStatus: QuotationStatus | null;
    toStatus: QuotationStatus;
    changedBy: string;
    createdAt: string;
  }[];
};

/** Brand name printed as the company title on English quotations. */
export const QUOTATION_ENGLISH_BRAND = 'COREVITY';

/**
 * Company title and optional second line for a quotation header/footer.
 * Thai: Thai name, with the English name underneath. English: COREVITY, with
 * the English company name underneath when it says something more.
 */
export function quotationCompanyNames(
  company: Pick<QuotationSettingsInput, 'companyNameTh' | 'companyNameEn'>,
  language: 'th' | 'en',
): { title: string; subtitle: string } {
  if (language === 'en') {
    const english = company.companyNameEn.trim();
    return {
      title: QUOTATION_ENGLISH_BRAND,
      subtitle:
        english.toUpperCase() === QUOTATION_ENGLISH_BRAND ? '' : english,
    };
  }
  return {
    title: company.companyNameTh || company.companyNameEn || 'Corevity',
    subtitle:
      company.companyNameTh && company.companyNameEn
        ? company.companyNameEn
        : '',
  };
}

/**
 * Name shown for a quotation item: the saved product name followed by the
 * product's specification (skipped when the name already contains it).
 */
export function quotationItemTitle(name: string, specification: string): string {
  const spec = specification.trim();
  if (!spec || name.toLowerCase().includes(spec.toLowerCase())) return name;
  return `${name} ${spec}`;
}

/** Thai and English versions of the terms printed at the bottom of a document. */
export type BilingualTerms = {
  paymentTerms: string;
  paymentTermsEn: string;
  deliveryTerms: string;
  deliveryTermsEn: string;
  warrantyTerms: string;
  warrantyTermsEn: string;
};
/**
 * The stored English term, or the English default from Settings when the
 * document has none and its Thai text is still the default.
 */
export function englishTerm(thai: string, english: string | undefined, defaultThai: string, defaultEnglish: string) {
  if (english?.trim()) return english;
  const same = (value: string) => value.replace(/\s+/g, ' ').trim();
  return same(thai) && same(thai) === same(defaultThai) ? defaultEnglish : '';
}

/**
 * Picks a term for the document language: Thai uses the Thai text, English
 * uses the English text; either falls back to the other when it is empty.
 */
export function termFor(
  thai: string | undefined,
  english: string | undefined,
  language: 'th' | 'en',
): string {
  const [first = '', second = ''] = language === 'en' ? [english, thai] : [thai, english];
  return first.trim() ? first : second;
}
