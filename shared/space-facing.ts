import { equipment } from './space-equipment';

/**
 * Which way an item faces on the plan, in degrees clockwise from the top of the
 * plan (0 = up, 90 = right, 180 = down, 270 = left). The front is the side the
 * user stands on: the console of a treadmill, the seat of a press.
 */
export const facings = [0, 90, 180, 270] as const;
export type Facing = (typeof facings)[number];

const normalShape = new Map(equipment.map((entry) => [entry.key, Math.sign(entry.w - entry.d)]));

type Turnable = { type: string; x: number; y: number; w: number; d: number; facing?: Facing };

/**
 * Layouts saved before facing existed only kept width and depth, so an item whose
 * footprint is turned against its type's normal shape was shown turned to the left.
 */
export function facingOf(item: Turnable): Facing {
  if (item.facing !== undefined) return item.facing;
  const shape = normalShape.get(item.type) ?? 0;
  return shape !== 0 && Math.sign(item.w - item.d) === -shape ? 270 : 0;
}

/** The item turned to face a direction; the footprint swaps when it turns a quarter, around its centre. */
export function faceItem<T extends Turnable>(item: T, facing: Facing, roomW: number, roomD: number): T {
  const swap = (facingOf(item) % 180 === 0) !== (facing % 180 === 0);
  if (!swap) return { ...item, facing };
  const w = item.d;
  const d = item.w;
  const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));
  return {
    ...item,
    facing,
    w,
    d,
    x: clamp(Math.round(item.x + item.w / 2 - w / 2), Math.max(0, roomW - w)),
    y: clamp(Math.round(item.y + item.d / 2 - d / 2), Math.max(0, roomD - d)),
  };
}

export const turnClockwise = (facing: Facing): Facing => ((facing + 90) % 360) as Facing;
export const turnCounterClockwise = (facing: Facing): Facing => ((facing + 270) % 360) as Facing;
