import { z } from 'zod';
import { isSimplePolygon, normalizeOutline } from './space-room';

/** Lengths are whole centimetres. */
export const spaceLayoutLimits = { minRoom: 100, maxRoom: 6000, minItem: 10, maxItem: 2000, maxClearance: 200, maxItems: 300, maxFloors: 20, maxCorners: 40 } as const;

const cm = (min: number, max: number) => z.number().int().min(min).max(max);

export const spaceLayoutItem = z.object({
  id: z.string().min(1).max(64),
  type: z.string().trim().min(1).max(60),
  label: z.string().max(80),
  x: cm(0, spaceLayoutLimits.maxRoom),
  y: cm(0, spaceLayoutLimits.maxRoom),
  w: cm(spaceLayoutLimits.minItem, spaceLayoutLimits.maxItem),
  d: cm(spaceLayoutLimits.minItem, spaceLayoutLimits.maxItem),
  /** Direction the front faces, degrees clockwise from the top of the plan. Older layouts have none. */
  facing: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
  /** The product in stock that is offered for this machine. It is a choice for this design only, not a reservation. */
  productId: z.string().min(1).max(64).optional(),
  /** Picked by hand, so matching again leaves it alone. */
  productLocked: z.literal(true).optional(),
}).strict();

const spaceCorner = z.object({ x: cm(0, spaceLayoutLimits.maxRoom), y: cm(0, spaceLayoutLimits.maxRoom) }).strict();

/** roomW and roomD are always the bounding box; an outline, when there is one, fills it from 0,0. */
export const spaceFloor = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1, 'Floor name is required').max(60),
  roomW: cm(spaceLayoutLimits.minRoom, spaceLayoutLimits.maxRoom),
  roomD: cm(spaceLayoutLimits.minRoom, spaceLayoutLimits.maxRoom),
  /** Corners of a room that is not a rectangle, in order around the walls. */
  outline: z.array(spaceCorner).min(3).max(spaceLayoutLimits.maxCorners).optional(),
  items: z.array(spaceLayoutItem).max(spaceLayoutLimits.maxItems).default([]),
}).strict().superRefine((floor, context) => {
  if (!floor.outline) return;
  const box = normalizeOutline(floor.outline);
  if (box.dx !== 0 || box.dy !== 0 || box.roomW !== floor.roomW || box.roomD !== floor.roomD)
    context.addIssue({ code: 'custom', path: ['outline'], message: 'The room outline must fill the room size.' });
  else if (!isSimplePolygon(floor.outline))
    context.addIssue({ code: 'custom', path: ['outline'], message: 'The room walls must not cross each other.' });
});

export const spaceLayoutInput = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  customer: z.string().trim().max(120).default(''),
  clearance: cm(0, spaceLayoutLimits.maxClearance).default(60),
  /** Equipment budget in THB. Null is no budget; a save that leaves it out keeps the stored one. */
  budget: z.number().finite().min(0).max(1_000_000_000).refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-4, 'Use at most two decimals.').nullable().optional(),
  floors: z.array(spaceFloor).min(1).max(spaceLayoutLimits.maxFloors),
}).strict();

/** A save sends the version it was edited from; a mismatch means someone else saved first. */
export const spaceLayoutUpdate = spaceLayoutInput.extend({ version: z.number().int().min(1) }).strict();

export type SpaceLayoutItem = z.infer<typeof spaceLayoutItem>;
export type SpaceFloor = z.infer<typeof spaceFloor>;
export type SpaceLayoutInput = z.infer<typeof spaceLayoutInput>;
export type SpaceLayout = SpaceLayoutInput & {
  id: string;
  version: number;
  budget: number | null;
  project: import('./gym-project').Project;
  projectVersion: number;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
};
