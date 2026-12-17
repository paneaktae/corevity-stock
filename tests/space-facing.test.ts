import { describe, expect, it } from 'vitest';
import { faceItem, facingOf, turnClockwise, turnCounterClockwise, type Facing } from '../shared/space-facing';
import { spaceLayoutItem } from '../shared/space-layouts';

const treadmill: { type: string; x: number; y: number; w: number; d: number; facing?: Facing } = { type: 'Treadmills', x: 100, y: 100, w: 90, d: 210 };

describe('item facing', () => {
  it('defaults to up, and reads old turned items as facing left', () => {
    expect(facingOf(treadmill)).toBe(0);
    expect(facingOf({ ...treadmill, w: 210, d: 90 })).toBe(270);
    expect(facingOf({ type: 'Plant', x: 0, y: 0, w: 50, d: 50 })).toBe(0);
  });
  it('swaps the footprint only on a quarter turn and keeps the centre', () => {
    const right = faceItem(treadmill, 90, 1000, 1000);
    expect([right.w, right.d, right.facing]).toEqual([210, 90, 90]);
    expect([right.x + right.w / 2, right.y + right.d / 2]).toEqual([145, 205]);
    const down = faceItem(treadmill, 180, 1000, 1000);
    expect([down.w, down.d, down.x, down.y]).toEqual([90, 210, 100, 100]);
    const back = faceItem(right, 270, 1000, 1000);
    expect([back.w, back.d]).toEqual([210, 90]);
    expect(faceItem(right, 0, 1000, 1000)).toMatchObject({ w: 90, d: 210, facing: 0 });
  });
  it('stays inside the room when turned against a wall', () => {
    const turned = faceItem({ ...treadmill, x: 0, y: 0 }, 90, 250, 250);
    expect(turned.x).toBeGreaterThanOrEqual(0);
    expect(turned.x + turned.w).toBeLessThanOrEqual(250);
  });
  it('turns around the compass', () => {
    let facing: Facing = 0;
    const seen: Facing[] = [];
    for (let i = 0; i < 4; i++) { facing = turnClockwise(facing); seen.push(facing); }
    expect(seen).toEqual([90, 180, 270, 0]);
    expect(turnCounterClockwise(0)).toBe(270);
  });
  it('is saved with the layout and optional for old layouts', () => {
    const base = { id: 'a', type: 'Treadmills', label: 'x', x: 0, y: 0, w: 90, d: 210 };
    expect(spaceLayoutItem.safeParse(base).success).toBe(true);
    expect(spaceLayoutItem.safeParse({ ...base, facing: 180 }).success).toBe(true);
    expect(spaceLayoutItem.safeParse({ ...base, facing: 45 }).success).toBe(false);
  });
});
