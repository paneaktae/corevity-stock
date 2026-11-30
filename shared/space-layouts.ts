import { z } from 'zod';

/** Lengths are whole centimetres. */
export const spaceLayoutLimits = { minRoom: 100, maxRoom: 6000, minItem: 10, maxItem: 2000, maxClearance: 200, maxItems: 300 } as const;

const cm = (min: number, max: number) => z.number().int().min(min).max(max);

export const spaceLayoutItem = z.object({
  id: z.string().min(1).max(64),
  type: z.string().trim().min(1).max(60),
  label: z.string().max(80),
  x: cm(0, spaceLayoutLimits.maxRoom),
  y: cm(0, spaceLayoutLimits.maxRoom),
  w: cm(spaceLayoutLimits.minItem, spaceLayoutLimits.maxItem),
  d: cm(spaceLayoutLimits.minItem, spaceLayoutLimits.maxItem),
}).strict();

export const spaceLayoutInput = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  customer: z.string().trim().max(120).default(''),
  roomW: cm(spaceLayoutLimits.minRoom, spaceLayoutLimits.maxRoom),
  roomD: cm(spaceLayoutLimits.minRoom, spaceLayoutLimits.maxRoom),
  clearance: cm(0, spaceLayoutLimits.maxClearance).default(60),
  items: z.array(spaceLayoutItem).max(spaceLayoutLimits.maxItems).default([]),
}).strict();

/** A save sends the version it was edited from; a mismatch means someone else saved first. */
export const spaceLayoutUpdate = spaceLayoutInput.extend({ version: z.number().int().min(1) }).strict();

export type SpaceLayoutItem = z.infer<typeof spaceLayoutItem>;
export type SpaceLayoutInput = z.infer<typeof spaceLayoutInput>;
export type SpaceLayout = SpaceLayoutInput & {
  id: string;
  version: number;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
};
