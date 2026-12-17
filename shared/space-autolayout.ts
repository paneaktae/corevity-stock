import { equipment } from './space-equipment';
import { polygonArea, rectInside, roomMask, type Point } from './space-room';

/**
 * Automatic floor plan. The room is filled in rows from the back wall to the
 * entrance (bottom of the plan): cardio first, then machines, free weights,
 * open training and reception. Items are added one at a time in order of
 * importance for the chosen gym style, and kept only if every row still fits
 * with a walking gap, so the result never overlaps or crowds itself.
 */
type Zone = 'cardio' | 'machines' | 'weights' | 'open' | 'studio' | 'facility';
/** `[type, most copies]` in order of importance. */
type Wish = [string, number];

export const layoutStyles = [
  { key: 'general', en: 'Full fitness club', th: 'ฟิตเนสครบวงจร' },
  { key: 'strength', en: 'Strength training', th: 'เวทเทรนนิ่ง' },
  { key: 'cardio', en: 'Cardio focus', th: 'เน้นคาร์ดิโอ' },
  { key: 'functional', en: 'Functional / cross training', th: 'ฟังก์ชันนัล / ครอสเทรนนิ่ง' },
  { key: 'compact', en: 'Hotel / condo gym', th: 'ฟิตเนสโรงแรม / คอนโด' },
  { key: 'pilates', en: 'Pilates & yoga studio', th: 'สตูดิโอพิลาทิส / โยคะ' },
] as const;
export type LayoutStyle = (typeof layoutStyles)[number]['key'];

const wishes: Record<LayoutStyle, Wish[]> = {
  general: [
    ['Treadmills', 8], ['Dumbbell+Rack', 2], ['Bench', 4], ['Station/Cable/Smith', 1], ['Rack', 2], ['Elliptical', 4],
    ['Lat Pulldown', 1], ['Chest Press', 1], ['Leg Press', 1], ['Upright Bike', 3], ['Seated Row', 1], ['Shoulder Press', 1],
    ['Leg Extension', 1], ['Leg Curl Seated', 1], ['Smith Machine', 1], ['Pec Deck', 1], ['Recumbent Bike', 2], ['ClimbMill', 2],
    ['Bench Press', 1], ['Spinning Bike', 4], ['Hip Abductor', 1], ['Biceps Curl', 1], ['Triceps Extension', 1], ['Ab Crunch', 1],
    ['Functional Trainer', 1], ['Rowwing', 2], ['Back Extension', 1], ['Hack Squat', 1], ['Incline Bench Press', 1], ['Plate Tree', 4],
    ['Kettlebell Rack', 1], ['Hip Thrust', 1], ['Assisted Chin Dip', 1], ['Yoga Mat', 6], ['Air Bike', 2], ['Calf Raise', 1],
  ],
  strength: [
    ['Rack', 4], ['Dumbbell+Rack', 3], ['Bench', 5], ['Bench Press', 2], ['Station/Cable/Smith', 2], ['Smith Machine', 1],
    ['Leg Press', 1], ['Hack Squat', 1], ['Lat Pulldown', 1], ['Seated Row', 1], ['Chest Press', 1], ['Incline Bench Press', 1],
    ['Plate Tree', 6], ['Barbell+Rack', 2], ['Shoulder Press', 1], ['T-Bar Row', 1], ['Leg Extension', 1], ['Leg Curl Prone', 1],
    ['Hip Thrust', 1], ['Pec Deck', 1], ['Preacher Curl', 1], ['Lifting Platform', 2], ['Pendulum Squat', 1], ['Belt Squat', 1],
    ['Row Machine', 1], ['Incline Press', 1], ['Seated Calf', 1], ['Roman Chair', 1], ['Captain Chair', 1], ['Treadmills', 3],
    ['Air Bike', 2], ['Glute Kickback', 1], ['Lateral Raise', 1], ['Pullover', 1],
  ],
  cardio: [
    ['Treadmills', 14], ['Elliptical', 8], ['Upright Bike', 6], ['Recumbent Bike', 4], ['ClimbMill', 4], ['Spinning Bike', 10],
    ['Dumbbell+Rack', 1], ['Bench', 2], ['Rowwing', 4], ['Air Bike', 4], ['Skill Mill', 3], ['Station/Cable/Smith', 1],
    ['Cross Trainer Arc', 3], ['Stepper', 2], ['Ski', 2], ['Arm Bike', 1], ['Yoga Mat', 8], ['Exercise Ball', 3],
  ],
  functional: [
    ['Pull Up Rig', 2], ['Turf', 1], ['Rowwing', 6], ['Air Bike', 6], ['Kettlebell Rack', 2], ['Plyo Box', 3], ['Dumbbell+Rack', 2],
    ['Lifting Platform', 3], ['Squat Stand', 4], ['Ski', 4], ['Medicine Ball Rack', 2], ['Plate Tree', 4], ['Sled', 2],
    ['Battle Rope', 2], ['Flat Bench', 4], ['Punching Bag', 3], ['Functional Trainer', 2], ['Skill Mill', 3], ['Barbell+Rack', 2],
    ['Exercise Ball', 4], ['Yoga Mat', 8],
  ],
  compact: [
    ['Treadmills', 2], ['Dumbbell+Rack', 1], ['Bench', 1], ['Functional Trainer', 1], ['Upright Bike', 1], ['Elliptical', 1],
    ['Multi Station', 1], ['Recumbent Bike', 1], ['Yoga Mat', 3], ['Exercise Ball', 1], ['Rowwing', 1], ['Smith Machine', 1],
    ['Kettlebell Rack', 1], ['Spinning Bike', 2], ['Chest Press', 1], ['Lat Pulldown', 1], ['Leg Press', 1],
  ],
  pilates: [
    ['Pilatis', 10], ['Yoga Mat', 14], ['Pilates Chair', 4], ['Pilates Cadillac', 2], ['Ladder Barrel', 2], ['Exercise Ball', 6],
    ['Mirror', 2], ['Towel Shelf', 1], ['Dumbbell+Rack', 1],
  ],
};
/** Reception and comforts, placed by the entrance. */
const facilities: Wish[] = [['Reception', 1], ['Water Cooler', 1], ['Lockers', 3], ['Locker Bench', 2], ['Towel Shelf', 1], ['Sofa', 1], ['Plant', 2]];

const zoneOrder: Zone[] = ['cardio', 'machines', 'weights', 'studio', 'open', 'facility'];
const openTypes = new Set(['Yoga Mat', 'Exercise Ball', 'Turf', 'Battle Rope', 'Sled', 'Plyo Box', 'Punching Bag', 'Pull Up Rig', 'Lifting Platform']);
const byKey = new Map(equipment.map((entry) => [entry.key, entry]));
function zoneOf(type: string): Zone {
  if (openTypes.has(type)) return 'open';
  const group = byKey.get(type)!.group;
  if (group === 'cardio') return 'cardio';
  if (group === 'free') return 'weights';
  if (group === 'studio') return 'studio';
  if (group === 'facility') return 'facility';
  return 'machines';
}

export type PlacedItem = { type: string; x: number; y: number; w: number; d: number };
type Unit = { type: string; w: number; d: number; zone: Zone };

const WALL = 20;

/** Share of the floor covered by items plus their walking space, as the designer measures it. */
export function usedShare(items: PlacedItem[], roomW: number, roomD: number, clearance: number, outline?: Point[]) {
  const cell = 10;
  const cols = Math.ceil(roomW / cell);
  const rows = Math.ceil(roomD / cell);
  const cells = new Uint8Array(cols * rows);
  const mask = outline ? roomMask(outline, cols, rows, cell) : null;
  let count = 0;
  for (const item of items) {
    const x1 = Math.ceil(Math.min(roomW, item.x + item.w + clearance) / cell);
    const y1 = Math.ceil(Math.min(roomD, item.y + item.d + clearance) / cell);
    for (let y = Math.floor(Math.max(0, item.y - clearance) / cell); y < y1; y++)
      for (let x = Math.floor(Math.max(0, item.x - clearance) / cell); x < x1; x++)
        if (!cells[y * cols + x] && (!mask || mask[y * cols + x])) {
          cells[y * cols + x] = 1;
          count++;
        }
  }
  return (count * cell * cell) / (outline ? polygonArea(outline) : roomW * roomD);
}

/** Lays the units out in rows; null when they do not all fit. */
function arrange(units: Unit[], roomW: number, roomD: number, gap: number): PlacedItem[] | null {
  const width = roomW - WALL * 2;
  const ordered = [...units].sort((a, b) => zoneOrder.indexOf(a.zone) - zoneOrder.indexOf(b.zone) || b.d - a.d || a.type.localeCompare(b.type));
  const rows: { units: Unit[]; width: number; depth: number; zone: Zone }[] = [];
  for (const unit of ordered) {
    if (unit.w > width) return null;
    // Fill an earlier row of the same zone first; otherwise the neighbouring zone
    // may share the last row when the depths are alike, so little floor is wasted.
    const fits = (entry: (typeof rows)[number]) => entry.width + gap + unit.w <= width;
    const last = rows[rows.length - 1];
    const row =
      rows.find((entry) => entry.zone === unit.zone && fits(entry)) ??
      (last && fits(last) && Math.abs(last.depth - unit.d) <= 80 && (unit.zone === 'facility') === (last.zone === 'facility') ? last : undefined);
    if (row) {
      row.units.push(unit);
      row.width += gap + unit.w;
      row.depth = Math.max(row.depth, unit.d);
    } else rows.push({ units: [unit], width: unit.w, depth: unit.d, zone: unit.zone });
  }
  const used = rows.reduce((sum, row) => sum + row.depth, 0) + gap * Math.max(0, rows.length - 1);
  const spare = roomD - WALL * 2 - used;
  if (spare < 0) return null;
  // Share leftover depth between rows as wider aisles; reception stays at the entrance.
  const aisle = gap + (rows.length > 1 ? Math.min(150, Math.floor(spare / (rows.length - 1))) : 0);
  const placed: PlacedItem[] = [];
  let y = WALL;
  rows.forEach((row, index) => {
    const slack = width - row.width;
    const extra = row.units.length > 1 ? Math.min(60, Math.floor(slack / (row.units.length + 1))) : 0;
    let x = WALL + Math.floor((slack - extra * (row.units.length - 1)) / 2);
    const top = row.zone === 'facility' && index === rows.length - 1 ? roomD - WALL - row.depth : y;
    for (const unit of row.units) {
      placed.push({ type: unit.type, x, y: top, w: unit.w, d: unit.d });
      x += unit.w + gap + extra;
    }
    y += row.depth + aisle;
  });
  return placed;
}

/**
 * Rows for a room that is not a rectangle. Each row is as deep as its first item;
 * the stretches of the row where it fits between the walls (with the wall gap)
 * are filled from the left. Null when an item finds no place.
 */
function arrangeInside(units: Unit[], outline: Point[], roomD: number, gap: number): PlacedItem[] | null {
  const queue = [...units].sort((a, b) => zoneOrder.indexOf(a.zone) - zoneOrder.indexOf(b.zone) || b.d - a.d || a.type.localeCompare(b.type));
  const placed: PlacedItem[] = [];
  const xs = Math.max(...outline.map((p) => p.x));
  let y = WALL;
  while (queue.length && y + queue[0].d <= roomD - WALL) {
    const depth = queue[0].d;
    // Free stretches of this row, scanning in 10 cm steps with a wall gap around the band.
    const open = (x: number) => rectInside({ x: x - WALL, y: y - WALL, w: 10 + WALL * 2, d: depth + WALL * 2 }, outline);
    const spans: [number, number][] = [];
    for (let x = 0; x < xs; x += 10) {
      if (!open(x)) continue;
      const last = spans[spans.length - 1];
      if (last && last[1] === x) last[1] = x + 10;
      else spans.push([x, x + 10]);
    }
    let any = false;
    for (const [from, to] of spans) {
      let x = from + WALL;
      for (let i = 0; i < queue.length; ) {
        const unit = queue[i];
        if (unit.d <= depth + 40 && x + unit.w <= to - WALL + 10 && rectInside({ x: x - WALL, y: y - WALL, w: unit.w + WALL * 2, d: unit.d + WALL * 2 }, outline)) {
          placed.push({ type: unit.type, x, y, w: unit.w, d: unit.d });
          x += unit.w + gap;
          queue.splice(i, 1);
          any = true;
        } else i++;
      }
    }
    y += depth + (any ? gap + 60 : 10);
  }
  return queue.length ? null : placed;
}

export function autoLayout({
  roomW,
  roomD,
  outline,
  style,
  clearance,
  includeFacility,
  maxUsed = 1,
  maxItems = 300,
}: {
  roomW: number;
  roomD: number;
  /** Corners of a room that is not a rectangle. */
  outline?: Point[];
  style: LayoutStyle;
  clearance: number;
  includeFacility: boolean;
  /** Stop before items and walking space cover more than this share of the floor. */
  maxUsed?: number;
  maxItems?: number;
}): PlacedItem[] {
  // Never tighter than a person can pass, even when walking space is turned off.
  const gap = Math.max(clearance, 40);
  const units: Unit[] = [];
  let result: PlacedItem[] = [];
  const count = new Map<string, number>();
  // Plates are only useful next to something that uses them.
  const usesPlates = ['Rack', 'Half Rack', 'Squat Stand', 'Bench Press', 'Incline Bench Press', 'Smith Machine', 'Leg Press', 'Hack Squat', 'Lifting Platform'];
  const tryAdd = (type: string) => {
    const entry = byKey.get(type)!;
    if (units.length >= maxItems) return;
    if (type === 'Plate Tree' && !usesPlates.some((user) => count.has(user))) return;
    // Turn an item that is too wide for a narrow room.
    const turn = entry.w > roomW - WALL * 2 && entry.d <= roomW - WALL * 2;
    units.push({ type, w: turn ? entry.d : entry.w, d: turn ? entry.w : entry.d, zone: zoneOf(type) });
    const next = outline ? arrangeInside(units, outline, roomD, gap) : arrange(units, roomW, roomD, gap);
    // The first item is always allowed, so a small room is not left empty.
    if (next && (!result.length || maxUsed >= 1 || usedShare(next, roomW, roomD, clearance, outline) <= maxUsed)) {
      result = next;
      count.set(type, (count.get(type) ?? 0) + 1);
    } else units.pop();
  };
  // Reception first so it is not squeezed out by equipment (larger rooms only).
  if (includeFacility) {
    const area = outline ? polygonArea(outline) : roomW * roomD; // cm²
    const chosen = area >= 800_000 ? facilities.map(([type]) => type) : area >= 400_000 ? ['Reception', 'Water Cooler'] : ['Water Cooler'];
    chosen.forEach(tryAdd);
  }
  const list = wishes[style];
  // Further copies of the main items (treadmills, racks, benches) come before the
  // specialist machines far down the list: the n-th copy ranks like an item
  // `(n - 1) * 6` places lower.
  list
    .flatMap(([type, most], index) => Array.from({ length: most }, (_, copy) => ({ type, copy, rank: index + copy * 6 })))
    .sort((a, b) => a.rank - b.rank)
    .forEach(({ type, copy }) => {
      if ((count.get(type) ?? 0) >= copy) tryAdd(type);
    });
  return result;
}
