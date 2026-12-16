import { z } from 'zod';

export const warrantyItem = z
  .object({
    /** Covered part, e.g. "โครงสร้างหลัก". */
    name: z.string().trim().min(1, 'Enter the covered part.').max(200),
    /** Period, e.g. "1 ปี". */
    duration: z.string().trim().min(1, 'Enter the warranty period.').max(100),
    nameEn: z.string().trim().max(200).default(''),
    durationEn: z.string().trim().max(100).default(''),
  })
  .strict();
export type WarrantyItem = z.infer<typeof warrantyItem>;

/** A cause of damage the company does not cover. */
export const warrantyExclusion = z
  .object({
    text: z.string().trim().min(1, 'Enter the exclusion.').max(500),
    textEn: z.string().trim().max(500).default(''),
  })
  .strict();
export type WarrantyExclusion = z.infer<typeof warrantyExclusion>;
export const warrantyExclusionHeading = 'The company is not liable for damage caused by';

/** The copy of a set kept on a quotation or invoice. */
export const documentWarranty = z
  .object({
    name: z.string().trim().max(200),
    items: z.array(warrantyItem).min(1).max(30),
    exclusions: z.array(warrantyExclusion).max(30).default([]),
  })
  .strict();
export type DocumentWarranty = z.infer<typeof documentWarranty>;

export const warrantySetInput = z
  .object({
    name: z.string().trim().min(1, 'Enter the warranty set name.').max(200),
    items: z.array(warrantyItem).min(1, 'Add at least one warranty item.').max(30),
    exclusions: z.array(warrantyExclusion).max(30).default([]),
    isDefault: z.boolean().default(false),
  })
  .strict();
export type WarrantySetInput = z.infer<typeof warrantySetInput>;
export type WarrantySet = WarrantySetInput & { id: string };

export function parseWarranty(value: string | null | undefined): DocumentWarranty | null {
  if (!value) return null;
  try {
    const result = documentWarranty.safeParse(JSON.parse(value));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** Item text for a document language; either language falls back to the other. */
export function warrantyText(item: WarrantyItem, language: 'th' | 'en') {
  return {
    name: (language === 'en' && item.nameEn) || item.name,
    duration: (language === 'en' && item.durationEn) || item.duration,
  };
}
