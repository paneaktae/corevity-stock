import { describe, expect, it } from 'vitest';
import { autoLayout, layoutStyles, usedShare, type PlacedItem } from '../shared/space-autolayout';
import { equipment } from '../shared/space-equipment';
import { rectInside, shapeCorners } from '../shared/space-room';

const rooms: [number, number][] = [[200, 200], [300, 400], [400, 500], [600, 800], [1000, 1200], [1200, 2000], [3000, 4000], [250, 1500], [1500, 300]];
const tooClose = (a: PlacedItem, b: PlacedItem, gap: number) =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.d + gap && b.y < a.y + a.d + gap;

describe('automatic gym layout', () => {
  it('stays inside every room with the walking gap kept between items', () => {
    for (const [roomW, roomD] of rooms)
      for (const { key } of layoutStyles)
        for (const clearance of [0, 60, 100]) {
          const items = autoLayout({ roomW, roomD, style: key, clearance, includeFacility: true });
          const where = `${key} ${roomW}x${roomD} gap ${clearance}`;
          expect(items.length, where).toBeLessThanOrEqual(300);
          for (const [index, item] of items.entries()) {
            expect(equipment.some((entry) => entry.key === item.type), where).toBe(true);
            expect(item.x >= 0 && item.y >= 0 && item.x + item.w <= roomW && item.y + item.d <= roomD, `${where} ${item.type}`).toBe(true);
            expect(Number.isInteger(item.x) && Number.isInteger(item.y), where).toBe(true);
            for (const other of items.slice(index + 1)) expect(tooClose(item, other, Math.max(clearance, 40) - 1), `${where} ${item.type}/${other.type}`).toBe(false);
          }
        }
  });
  it('gives a bigger room more equipment and follows the chosen style', () => {
    const make = (roomW: number, roomD: number, style: 'general' | 'cardio' | 'pilates') => autoLayout({ roomW, roomD, style, clearance: 60, includeFacility: false });
    expect(make(1200, 1600, 'general').length).toBeGreaterThan(make(600, 800, 'general').length);
    expect(make(600, 800, 'general').length).toBeGreaterThan(3);
    const count = (items: PlacedItem[], type: string) => items.filter((item) => item.type === type).length;
    expect(count(make(1000, 1200, 'cardio'), 'Treadmills')).toBeGreaterThan(count(make(1000, 1200, 'general'), 'Treadmills') - 1);
    expect(make(800, 1000, 'pilates').some((item) => item.type === 'Pilatis')).toBe(true);
  });
  it('puts reception at the entrance when asked', () => {
    const items = autoLayout({ roomW: 1200, roomD: 1600, style: 'general', clearance: 60, includeFacility: true });
    const reception = items.find((item) => item.type === 'Reception')!;
    const cardio = items.find((item) => item.type === 'Treadmills')!;
    expect(reception.y).toBeGreaterThan(cardio.y);
    expect(autoLayout({ roomW: 1200, roomD: 1600, style: 'general', clearance: 60, includeFacility: false }).some((item) => item.type === 'Reception')).toBe(false);
  });
  it('keeps the floor walkable at the balanced density', () => {
    const room = { roomW: 1000, roomD: 1200, style: 'general' as const, clearance: 60, includeFacility: true };
    const balanced = autoLayout({ ...room, maxUsed: 0.749 });
    expect(usedShare(balanced, 1000, 1200, 60)).toBeLessThanOrEqual(0.749);
    expect(autoLayout(room).length).toBeGreaterThan(balanced.length);
    expect(autoLayout({ ...room, roomW: 250, roomD: 300, maxUsed: 0.749 }).length).toBeGreaterThan(0);
  });
  it('fits an L-shaped room: every item inside the walls and apart from the others', () => {
    const outline = shapeCorners('l', 1200, 1000);
    for (const { key } of layoutStyles)
      for (const clearance of [0, 60]) {
        const items = autoLayout({ roomW: 1200, roomD: 1000, outline, style: key, clearance, includeFacility: true });
        expect(items.length, key).toBeGreaterThan(0);
        for (const [index, item] of items.entries()) {
          expect(rectInside({ x: item.x, y: item.y, w: item.w, d: item.d }, outline), `${key} ${item.type}`).toBe(true);
          for (const other of items.slice(index + 1)) expect(tooClose(item, other, Math.max(clearance, 40) - 1), `${key} ${item.type}/${other.type}`).toBe(false);
        }
      }
    const rectangle = autoLayout({ roomW: 1200, roomD: 1000, style: 'general', clearance: 60, includeFacility: false });
    const shaped = autoLayout({ roomW: 1200, roomD: 1000, outline, style: 'general', clearance: 60, includeFacility: false });
    expect(shaped.length).toBeLessThan(rectangle.length);
    expect(usedShare(shaped, 1200, 1000, 60, outline)).toBeLessThanOrEqual(1);
  });
});
