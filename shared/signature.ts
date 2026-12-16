import { z } from 'zod';

export const signatureMaxLength = 300_000;
export const signatureInput = z
  .object({
    /** PNG data URL; empty removes the signature. */
    signature: z
      .string()
      .max(signatureMaxLength, 'The signature image is too large.')
      .regex(/^(data:image\/png;base64,[A-Za-z0-9+/]+=*)?$/, 'The signature must be a PNG image.'),
  })
  .strict();

/** The person who created a document, printed in the issuer signature box. */
export type DocumentIssuer = { name: string; signature: string };
