import { z } from 'zod';

export const bankAccountInput = z
  .object({
    bankName: z.string().trim().max(100).default(''),
    accountName: z.string().trim().min(1, 'Enter the account name.').max(300),
    accountNameEn: z.string().trim().max(300).default(''),
    accountNumber: z.string().trim().min(1, 'Enter the account number.').max(100),
    isDefault: z.boolean().default(false),
    active: z.boolean().default(true),
    /** SWIFT/BIC, 8 or 11 characters; spaces are removed. */
    swiftCode: z
      .string()
      .max(30)
      .transform((value) => value.replace(/\s/g, '').toUpperCase())
      .pipe(z.string().regex(/^([A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?)?$/, 'Enter a SWIFT code of 8 or 11 characters.'))
      .default(''),
  })
  .strict()
  .refine((value) => !value.isDefault || value.active, {
    path: ['isDefault'],
    message: 'The default account must be active.',
  });
export type BankAccountInput = z.infer<typeof bankAccountInput>;

export type BankAccount = BankAccountInput & {
  id: string;
  sortOrder: number;
  /** Quotations and invoices that use this account (it cannot be deleted while > 0). */
  usageCount: number;
};

/** Bank fields printed on a document; the account chosen for it, else the default. */
export type DocumentBankAccount = {
  id: string;
  bankName: string;
  accountName: string;
  accountNameEn: string;
  accountNumber: string;
  swiftCode: string;
};
