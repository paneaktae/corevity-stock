import { describe, expect, it } from 'vitest';
import {
  insideSpans, isSimplePolygon, normalizeOutline, pointInPolygon, polygonArea, rectInside, rectOutline, roomMask, shapeCorners, shapeKeys,
} from '../shared/space-room';
import { spaceFloor } from '../shared/space-layouts';

const L = shapeCorners('l', 1000, 800); // notch 550 wide and 440 deep

describe('room shapes', () => {
  it('measures area and point containment, walls included', () => {
    expect(polygonArea(rectOutline(400, 500))).toBe(200000);
    expect(polygonArea(L)).toBe(1000 * 800 - 550 * 440);
    expect(pointInPolygon({ x: 100, y: 100 }, L)).toBe(true);
    expect(pointInPolygon({ x: 800, y: 100 }, L)).toBe(false);
    expect(pointInPolygon({ x: 0, y: 0 }, L)).toBe(true);
  });
  it('knows which rectangles fit inside an L-shaped room', () => {
    expect(rectInside({ x: 0, y: 0, w: 450, d: 800 }, L)).toBe(true);
    expect(rectInside({ x: 0, y: 440, w: 1000, d: 360 }, L)).toBe(true);
    expect(rectInside({ x: 400, y: 100, w: 200, d: 200 }, L)).toBe(false);
    expect(rectInside({ x: 300, y: 300, w: 400, d: 300 }, L)).toBe(false);
    expect(rectInside({ x: 460, y: 440, w: 100, d: 100 }, L)).toBe(true);
  });
  it('finds the stretches of a line inside the room', () => {
    expect(insideSpans(L, 'x', 100)).toEqual([[0, 800]]);
    expect(insideSpans(L, 'x', 700)).toEqual([[440, 800]]);
    expect(insideSpans(L, 'y', 100)).toEqual([[0, 450]]);
  });
  it('builds a mask that counts the same area as the polygon', () => {
    const cols = 100;
    const rows = 80;
    const mask = roomMask(L, cols, rows, 10);
    expect(mask.reduce((sum, cell) => sum + cell, 0) * 100).toBe(polygonArea(L));
  });
  it('accepts every preset and rejects crossing or flat rooms', () => {
    for (const key of shapeKeys) {
      const corners = shapeCorners(key, 1200, 900);
      expect(isSimplePolygon(corners), key).toBe(true);
      const box = normalizeOutline(corners);
      expect([box.roomW, box.roomD, box.dx, box.dy], key).toEqual([1200, 900, 0, 0]);
    }
    expect(isSimplePolygon([{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 100, y: 0 }, { x: 0, y: 100 }])).toBe(false);
    expect(isSimplePolygon([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }])).toBe(false);
    expect(isSimplePolygon([{ x: 0, y: 0 }, { x: 100, y: 0 }])).toBe(false);
  });
  it('moves a room back to the origin', () => {
    const moved = normalizeOutline([{ x: 100, y: 50 }, { x: 400, y: 50 }, { x: 400, y: 300 }]);
    expect([moved.dx, moved.dy, moved.roomW, moved.roomD]).toEqual([-100, -50, 300, 250]);
  });
  it('is saved with the floor only when it matches the room box', () => {
    const base = { id: 'f', name: 'F', roomW: 1000, roomD: 800, items: [] };
    expect(spaceFloor.safeParse(base).success).toBe(true);
    expect(spaceFloor.safeParse({ ...base, outline: L }).success).toBe(true);
    expect(spaceFloor.safeParse({ ...base, roomW: 900, outline: L }).success).toBe(false);
    expect(spaceFloor.safeParse({ ...base, outline: [{ x: 0, y: 0 }, { x: 1000, y: 800 }, { x: 1000, y: 0 }, { x: 0, y: 800 }] }).success).toBe(false);
  });
});
