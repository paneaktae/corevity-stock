/**
 * Room shapes for the gym space designer. A room is a polygon of corners in cm.
 * Floors saved before shapes existed have no outline: they are rectangles.
 */
export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; d: number };
type RoomLike = { roomW: number; roomD: number; outline?: Point[] };

const EPS = 1e-6;

export const rectOutline = (roomW: number, roomD: number): Point[] => [
  { x: 0, y: 0 }, { x: roomW, y: 0 }, { x: roomW, y: roomD }, { x: 0, y: roomD },
];
export const roomOutline = (room: RoomLike): Point[] => room.outline ?? rectOutline(room.roomW, room.roomD);
export const isRectangle = (room: RoomLike) => !room.outline;

export function signedArea(points: Point[]) {
  let sum = 0;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  });
  return sum / 2;
}
export const polygonArea = (points: Point[]) => Math.abs(signedArea(points));
export const roomArea = (room: RoomLike) => (room.outline ? polygonArea(room.outline) : room.roomW * room.roomD);
export const perimeter = (points: Point[]) => points.reduce((sum, a, i) => sum + edgeLength(a, points[(i + 1) % points.length]), 0);
export const edgeLength = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

function onSegment(p: Point, a: Point, b: Point) {
  const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  if (Math.abs(cross) > EPS * Math.max(1, edgeLength(a, b))) return false;
  return p.x >= Math.min(a.x, b.x) - EPS && p.x <= Math.max(a.x, b.x) + EPS && p.y >= Math.min(a.y, b.y) - EPS && p.y <= Math.max(a.y, b.y) + EPS;
}

/** True for points inside the polygon or on its wall. */
export function pointInPolygon(p: Point, points: Point[]) {
  let inside = false;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (onSegment(p, a, b)) return true;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Whether a wall segment passes through the inside of a rectangle (touching its edge does not count). */
function crossesInterior(a: Point, b: Point, r: Rect) {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const clip = (p: number, q: number) => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
    return true;
  };
  if (!clip(-dx, a.x - r.x) || !clip(dx, r.x + r.w - a.x) || !clip(-dy, a.y - r.y) || !clip(dy, r.y + r.d - a.y)) return false;
  if (t1 - t0 < EPS) return false;
  const mx = a.x + dx * ((t0 + t1) / 2);
  const my = a.y + dy * ((t0 + t1) / 2);
  return mx > r.x + EPS && mx < r.x + r.w - EPS && my > r.y + EPS && my < r.y + r.d - EPS;
}

/** A rectangle is inside the room when no wall cuts through it and its centre is in the room. */
export function rectInside(rect: Rect, points: Point[]) {
  if (!pointInPolygon({ x: rect.x + rect.w / 2, y: rect.y + rect.d / 2 }, points)) return false;
  return !points.some((a, i) => crossesInterior(a, points[(i + 1) % points.length], rect));
}

/**
 * Stretches of a line that lie inside the room: for axis 'x' the line is the
 * vertical x = value and the spans are [y1, y2] pairs, for 'y' the other way.
 */
export function insideSpans(points: Point[], axis: 'x' | 'y', value: number): [number, number][] {
  const along = axis === 'x' ? (p: Point) => p.y : (p: Point) => p.x;
  const across = axis === 'x' ? (p: Point) => p.x : (p: Point) => p.y;
  const crossings: number[] = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    // Half-open so a corner that sits exactly on the line counts once.
    if (across(a) > value !== across(b) > value) {
      const t = (value - across(a)) / (across(b) - across(a));
      crossings.push(along(a) + t * (along(b) - along(a)));
    }
  });
  crossings.sort((p, q) => p - q);
  const spans: [number, number][] = [];
  for (let i = 0; i + 1 < crossings.length; i += 2) spans.push([crossings[i], crossings[i + 1]]);
  return spans;
}

/** Cells (size cm) whose centre is in the room, as a row-major mask. */
export function roomMask(points: Point[], cols: number, rows: number, size: number) {
  const mask = new Uint8Array(cols * rows);
  for (let row = 0; row < rows; row++)
    for (const [from, to] of insideSpans(points, 'y', (row + 0.5) * size))
      for (let col = Math.max(0, Math.ceil(from / size - 0.5)); col < Math.min(cols, Math.ceil(to / size - 0.5)); col++) mask[row * cols + col] = 1;
  return mask;
}

const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
function segmentsTouch(a: Point, b: Point, c: Point, d: Point) {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  return onSegment(c, a, b) || onSegment(d, a, b) || onSegment(a, c, d) || onSegment(b, c, d);
}

/** A usable room: three or more corners, real area, and walls that never cross or touch except at shared corners. */
export function isSimplePolygon(points: Point[]) {
  const n = points.length;
  if (n < 3 || polygonArea(points) < 1) return false;
  for (let i = 0; i < n; i++) {
    if (edgeLength(points[i], points[(i + 1) % n]) < 1) return false;
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) {
        // Neighbouring walls meet at their shared corner only: they must not fold back on each other.
        const shared = j === i + 1 ? points[j] : points[0];
        const a = j === i + 1 ? points[i] : points[j];
        const b = j === i + 1 ? points[(j + 1) % n] : points[1];
        if (Math.abs(cross(shared, a, b)) < EPS && (a.x - shared.x) * (b.x - shared.x) + (a.y - shared.y) * (b.y - shared.y) > 0) return false;
        continue;
      }
      if (segmentsTouch(points[i], points[(i + 1) % n], points[j], points[(j + 1) % n])) return false;
    }
  }
  return true;
}

/** Unit normals pointing out of the room, one per wall (wall i runs from corner i to the next). */
export function outwardNormals(points: Point[]): Point[] {
  const flip = signedArea(points) > 0 ? 1 : -1;
  return points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    const length = edgeLength(a, b) || 1;
    return { x: (flip * (b.y - a.y)) / length, y: (-flip * (b.x - a.x)) / length };
  });
}

/** Moves the corners so the room starts at 0,0 and reports how far they moved and the new bounding box. */
export function normalizeOutline(points: Point[]) {
  const minX = Math.min(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y));
  const moved = points.map((p) => ({ x: p.x - minX, y: p.y - minY }));
  return { points: moved, dx: 0 - minX, dy: 0 - minY, roomW: Math.max(...moved.map((p) => p.x)), roomD: Math.max(...moved.map((p) => p.y)) };
}

export const shapeKeys = ['rectangle', 'l', 'l-mirror', 't', 'u', 'corner-cut', 'trapezoid'] as const;
export type ShapeKey = (typeof shapeKeys)[number];
export const shapeNames: Record<ShapeKey, { en: string; th: string }> = {
  rectangle: { en: 'Rectangle', th: 'สี่เหลี่ยม' },
  l: { en: 'L-shape', th: 'รูปตัว L' },
  'l-mirror': { en: 'L-shape (mirrored)', th: 'รูปตัว L กลับด้าน' },
  t: { en: 'T-shape', th: 'รูปตัว T' },
  u: { en: 'U-shape', th: 'รูปตัว U' },
  'corner-cut': { en: 'Cut corner', th: 'ตัดมุม' },
  trapezoid: { en: 'Trapezoid', th: 'สี่เหลี่ยมคางหมู' },
};

/** Starting corners for a shape that fits the given bounding box, on the 10 cm grid. */
export function shapeCorners(shape: ShapeKey, roomW: number, roomD: number): Point[] {
  const g = (v: number) => Math.round(v / 10) * 10;
  const w = roomW;
  const d = roomD;
  const a = g(w * 0.45);
  const b = g(d * 0.45);
  switch (shape) {
    case 'l': return [[0, 0], [a, 0], [a, d - b], [w, d - b], [w, d], [0, d]].map(([x, y]) => ({ x, y }));
    case 'l-mirror': return [[w - a, 0], [w, 0], [w, d], [0, d], [0, d - b], [w - a, d - b]].map(([x, y]) => ({ x, y }));
    case 't': { const s = g(w * 0.33); const e = g(w * 0.67); return [[0, 0], [w, 0], [w, b], [e, b], [e, d], [s, d], [s, b], [0, b]].map(([x, y]) => ({ x, y })); }
    case 'u': { const s = g(w * 0.33); const e = g(w * 0.67); return [[0, 0], [s, 0], [s, d - b], [e, d - b], [e, 0], [w, 0], [w, d], [0, d]].map(([x, y]) => ({ x, y })); }
    case 'corner-cut': { const c = g(Math.min(w, d) * 0.3); return [[c, 0], [w, 0], [w, d], [0, d], [0, c]].map(([x, y]) => ({ x, y })); }
    case 'trapezoid': { const inset = g(w * 0.2); return [[inset, 0], [w - inset, 0], [w, d], [0, d]].map(([x, y]) => ({ x, y })); }
    default: return rectOutline(w, d);
  }
}

/** Walls that run straight along the axes. */
export const isRectilinear = (points: Point[]) => points.every((p, i) => {
  const q = points[(i + 1) % points.length];
  return p.x === q.x || p.y === q.y;
});
