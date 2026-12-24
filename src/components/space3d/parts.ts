import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The parts gym machines are made of: bent steel tubing, moulded covers,
 * upholstery, weight plates, stacks, pulleys and displays. Units are metres.
 */
export type Vec = [number, number, number];
export type Builder = (g: THREE.Group, w: number, d: number) => void;
type Node = THREE.Object3D;

export const material = (color: number, roughness = 0.6, metalness = 0.1) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** A drawn surface (display, instruction placard). Plain colour where there is no canvas. */
function drawn(width: number, height: number, fallback: number, glow: number, draw: (pen: CanvasRenderingContext2D) => void) {
  const mat = material(fallback, 0.25, 0);
  const pen = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!pen) return mat;
  pen.canvas.width = width;
  pen.canvas.height = height;
  draw(pen);
  const map = new THREE.CanvasTexture(pen.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  if (glow) {
    mat.color.set(0x05070a);
    mat.emissive.set(0xffffff);
    mat.emissiveIntensity = glow;
    mat.emissiveMap = map;
  } else {
    mat.color.set(0xffffff);
    mat.map = map;
  }
  return mat;
}
const touchScreen = drawn(512, 320, 0x0b1220, 0.85, (pen) => {
  pen.fillStyle = '#0c1118';
  pen.fillRect(0, 0, 512, 320);
  pen.fillStyle = '#e8edf4';
  pen.font = '600 22px sans-serif';
  pen.fillText('12:45', 22, 36);
  pen.fillText('8.5 km/h', 390, 36);
  ['#d9772b', '#2d7fd3', '#b83a4b', '#3a9a63', '#7757b8', '#c9a02c'].forEach((color, i) => {
    pen.fillStyle = color;
    pen.beginPath();
    pen.roundRect(22 + (i % 3) * 160, 58 + Math.floor(i / 3) * 104, 148, 92, 8);
    pen.fill();
    pen.fillStyle = 'rgba(255,255,255,0.85)';
    pen.fillRect(34 + (i % 3) * 160, 130 + Math.floor(i / 3) * 104, 70, 7);
  });
  pen.fillStyle = '#2fbf71';
  pen.beginPath();
  pen.roundRect(196, 274, 120, 30, 15);
  pen.fill();
});
const ledPanel = drawn(384, 256, 0x14181f, 0.7, (pen) => {
  pen.fillStyle = '#12161d';
  pen.fillRect(0, 0, 384, 256);
  pen.fillStyle = '#06080b';
  pen.fillRect(28, 22, 328, 106);
  for (let i = 0; i < 20; i++) {
    const bars = 1 + Math.round(3 + 2.6 * Math.sin(i * 0.7));
    for (let j = 0; j < bars; j++) {
      pen.fillStyle = '#ff5a36';
      pen.fillRect(40 + i * 15.5, 112 - j * 13, 11, 9);
    }
  }
  pen.fillStyle = '#6fe08a';
  pen.font = '700 26px monospace';
  pen.fillText('12:45  148  85', 74, 160);
  for (let i = 0; i < 9; i++) {
    pen.fillStyle = i === 4 ? '#d23b32' : i === 3 ? '#39a85b' : '#59636f';
    pen.beginPath();
    pen.arc(48 + i * 36, 206, 12, 0, Math.PI * 2);
    pen.fill();
  }
});
const placard = drawn(128, 256, 0xe6e9ed, 0, (pen) => {
  pen.fillStyle = '#eef0f3';
  pen.fillRect(0, 0, 128, 256);
  pen.fillStyle = '#23364f';
  pen.fillRect(0, 0, 128, 44);
  pen.fillStyle = '#fff';
  pen.fillRect(14, 18, 74, 8);
  pen.fillStyle = '#c33a35';
  pen.fillRect(26, 62, 28, 60);
  pen.fillStyle = '#9aa4b0';
  pen.fillRect(74, 62, 28, 60);
  pen.fillStyle = '#8a94a1';
  for (let i = 0; i < 9; i++) pen.fillRect(14, 138 + i * 12, i % 3 === 2 ? 60 : 100, 4);
});

export const materials = {
  /** Graphite powder coat. */
  frame: material(0x2c3037, 0.46, 0.35),
  /** Platinum powder coat of selectorised machines. */
  platinum: material(0xb4b9bf, 0.42, 0.45),
  /** Polished steel: guide rods, bars, sleeves. */
  silver: material(0xd4d8dd, 0.18, 1),
  rubber: material(0x17191c, 0.92, 0),
  pad: material(0x1c1e22, 0.56, 0),
  /** Moulded plastic covers. */
  shell: material(0x202328, 0.5, 0.05),
  trim: material(0x6f767f, 0.42, 0.45),
  accent: material(0x1f62b8, 0.48, 0.1),
  red: material(0xb3231f, 0.42, 0.12),
  yellow: material(0xe3b31c, 0.5, 0.05),
  screen: touchScreen,
  led: ledPanel,
  placard,
  wood: material(0xb58a5c, 0.55, 0),
  plate: material(0x25282d, 0.58, 0.35),
  bronze: material(0x9a7b45, 0.35, 0.8),
};
const m = materials;

export function add(g: Node, geometry: THREE.BufferGeometry, mat: THREE.Material, position: Vec = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...position);
  g.add(mesh);
  return mesh;
}
export const sides = (fn: (side: -1 | 1) => void) => {
  fn(-1);
  fn(1);
};
/** Sharp-edged block for small or flat pieces. */
export const block = (g: Node, size: Vec, position: Vec, mat: THREE.Material) => add(g, new THREE.BoxGeometry(...size), mat, position);
/** Box with softened edges. */
export function box(g: Node, size: Vec, position: Vec, mat: THREE.Material, radius = 0.012) {
  const least = Math.min(...size);
  if (least < 0.012) return block(g, size, position, mat);
  return add(g, new RoundedBoxGeometry(...size, 2, Math.min(radius, least * 0.48)), mat, position);
}
/** Upholstered cushion on its backing board; the thinnest side is the thickness. */
export function cushion(g: Node, size: Vec, position: Vec, tilt = 0, board: 1 | -1 = -1, mat: THREE.Material = m.pad) {
  const group = new THREE.Group();
  const thin = size.indexOf(Math.min(...size));
  add(group, new RoundedBoxGeometry(...size, 4, size[thin] * 0.42), mat);
  const back: Vec = [size[0] * 0.94, size[1] * 0.94, size[2] * 0.94];
  back[thin] = 0.014;
  const offset: Vec = [0, 0, 0];
  offset[thin] = board * (size[thin] / 2 + 0.004);
  block(group, back, offset, m.rubber);
  group.position.set(...position);
  group.rotation.x = tilt;
  g.add(group);
  return group;
}

type Rim = { x: number; y: number; nx: number; ny: number }[];
const roundRim = (rx: number, ry: number, count: number): Rim =>
  Array.from({ length: count + 1 }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    const nx = Math.cos(a) / rx, ny = Math.sin(a) / ry, l = Math.hypot(nx, ny);
    return { x: Math.cos(a) * rx, y: Math.sin(a) * ry, nx: nx / l, ny: ny / l };
  });
function boxRim(w: number, h: number): Rim {
  const r = Math.min(w, h) * 0.2;
  const rim: Rim = [];
  for (let corner = 0; corner < 4; corner++)
    for (let i = 0; i <= 2; i++) {
      const a = ((corner + i / 2) * Math.PI) / 2;
      const cx = (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - r);
      const cy = (corner < 2 ? 1 : -1) * (h / 2 - r);
      rim.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) });
    }
  return [...rim, rim[0]];
}
/** Replaces every corner of a path with an arc-like bend. */
function bendPath(points: Vec[], radius: number) {
  const path = points.map((p) => new THREE.Vector3(...p));
  if (!radius || path.length < 3) return path;
  const out = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const p = path[i];
    const before = path[i - 1].clone().sub(p), after = path[i + 1].clone().sub(p);
    const cut = Math.min(radius, before.length() * 0.48, after.length() * 0.48);
    const a = p.clone().addScaledVector(before.normalize(), cut);
    const b = p.clone().addScaledVector(after.normalize(), cut);
    const steps = 6;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      out.push(a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(b, t * t));
    }
  }
  return [...out, path[path.length - 1]];
}
/** Sweeps a tube section along a path, closed at both ends. */
function sweep(path: THREE.Vector3[], rim: Rim) {
  const position: number[] = [], normal: number[] = [], index: number[] = [];
  const n = path.length, count = rim.length;
  const tangents = path.map((p, i) => {
    const t = new THREE.Vector3();
    if (i > 0) t.add(p.clone().sub(path[i - 1]).normalize());
    if (i < n - 1) t.add(path[i + 1].clone().sub(p).normalize());
    return t.normalize();
  });
  // Sections lie flat: their width runs level, or along X on upright tubes.
  const first = tangents[0];
  let across = Math.abs(first.y) < 0.95 ? new THREE.Vector3().crossVectors(first, new THREE.Vector3(0, 1, 0)) : new THREE.Vector3(1, 0, 0);
  const frames = tangents.map((t, i) => {
    if (i > 0) across = across.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(tangents[i - 1], t));
    across = across.addScaledVector(t, -across.dot(t)).normalize();
    return { u: across.clone(), v: new THREE.Vector3().crossVectors(across, t) };
  });
  const push = (p: THREE.Vector3, r: Rim[number], f: { u: THREE.Vector3; v: THREE.Vector3 }, flat?: THREE.Vector3) => {
    const at = p.clone().addScaledVector(f.u, r.x).addScaledVector(f.v, r.y);
    const out = flat ?? f.u.clone().multiplyScalar(r.nx).addScaledVector(f.v, r.ny);
    position.push(at.x, at.y, at.z);
    normal.push(out.x, out.y, out.z);
  };
  path.forEach((p, i) => rim.forEach((r) => push(p, r, frames[i])));
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < count - 1; j++) {
      const a = i * count + j, b = a + count;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  [0, n - 1].forEach((i) => {
    const start = position.length / 3;
    const flat = tangents[i].clone().multiplyScalar(i ? 1 : -1);
    rim.forEach((r) => push(path[i], r, frames[i], flat));
    for (let j = 1; j < count - 1; j++) index.push(start, ...(i ? [start + j + 1, start + j] : [start + j, start + j + 1]));
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}
/** Round bar or bent tube through the points. */
export const pipe = (g: Node, points: Vec[], radius: number, mat: THREE.Material = m.frame, bend = 0.08) =>
  add(g, sweep(bendPath(points, bend), roundRim(radius, radius, radius < 0.01 ? 6 : 14)), mat);
/** Rectangular steel tube; `w` is its width across, `h` the other way. */
export const beam = (g: Node, points: Vec[], w = 0.05, h = 0.1, mat: THREE.Material = m.platinum, bend = 0) =>
  add(g, sweep(bendPath(points, bend), boxRim(w, h)), mat);
/** Flat-oval tube. */
export const oval = (g: Node, points: Vec[], w = 0.05, h = 0.1, mat: THREE.Material = m.frame, bend = 0) =>
  add(g, sweep(bendPath(points, bend), roundRim(w / 2, h / 2, 18)), mat);
/** Older name for a straight round bar. */
export const tube = (g: Node, from: Vec, to: Vec, radius: number, mat: THREE.Material = m.frame) => pipe(g, [from, to], radius, mat, 0);
export const cable = (g: Node, points: Vec[]) => pipe(g, points, 0.004, m.rubber, 0);

/** Moulded cover: a side outline of [z, y] points, extruded across X. */
export function shell(g: Node, outline: [number, number][], width: number, x: number, mat: THREE.Material = m.shell, smooth = true, bevel = 0.012) {
  const points = outline.map(([z, y]) => new THREE.Vector2(-z, y));
  const shape = new THREE.Shape(smooth ? new THREE.SplineCurve([...points, points[0]]).getPoints(points.length * 5).slice(0, -1) : points);
  const edge = Math.min(bevel, width * 0.4);
  const depth = width - edge * 2;
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 2, steps: 1 });
  geometry.translate(0, 0, -depth / 2);
  geometry.rotateY(Math.PI / 2);
  return add(g, toCreasedNormals(geometry, 0.7), mat, [x, 0, 0]);
}
/** Flat piece cut to a plan outline of [x, z] points. */
export function cutout(g: Node, outline: [number, number][], thickness: number, position: Vec, mat: THREE.Material, smooth = true, bevel = 0.012) {
  const points = outline.map(([x, z]) => new THREE.Vector2(x, -z));
  const shape = new THREE.Shape(smooth ? new THREE.SplineCurve([...points, points[0]]).getPoints(points.length * 5).slice(0, -1) : points);
  const edge = Math.min(bevel, thickness * 0.4);
  const depth = thickness - edge * 2;
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 3, steps: 1 });
  geometry.translate(0, 0, -depth / 2);
  geometry.rotateX(-Math.PI / 2);
  return add(g, toCreasedNormals(geometry, 0.9), mat, position);
}
/** Turned part on an axle along X, from a profile of [radius, x] points. */
export function turned(g: Node, profile: [number, number][], position: Vec, mat: THREE.Material, segments = 40) {
  const geometry = new THREE.LatheGeometry(profile.map(([r, x]) => new THREE.Vector2(r, x)), segments);
  geometry.rotateZ(-Math.PI / 2);
  return add(g, toCreasedNormals(geometry, 0.5), mat, position);
}
export function disc(g: Node, radius: number, thickness: number, position: Vec, mat: THREE.Material = m.plate) {
  const h = thickness / 2, e = Math.min(0.006, h * 0.5);
  return turned(g, [[0, -h], [radius - e, -h], [radius, -h + e], [radius, h - e], [radius - e, h], [0, h]], position, mat);
}
export function ring(g: Node, radius: number, thickness: number, position: Vec, mat: THREE.Material) {
  const geometry = new THREE.TorusGeometry(radius, thickness, 10, 44);
  geometry.rotateY(Math.PI / 2);
  return add(g, geometry, mat, position);
}
/** Upright cylinder. */
export const post = (g: Node, radius: number, height: number, position: Vec, mat: THREE.Material, top = radius) =>
  add(g, new THREE.CylinderGeometry(top, radius, height, 28), mat, position);

/** Olympic plate: raised rim, dished face, hub and steel bush. */
export function plate(g: Node, radius: number, x: number, y: number, z: number, thickness = 0.045, mat: THREE.Material = m.plate) {
  const h = thickness / 2, dish = h * 0.45;
  turned(g, [[0.026, -h], [0.05, -h], [0.056, -dish], [radius * 0.78, -dish], [radius * 0.82, -h], [radius - 0.006, -h], [radius, -h + 0.006], [radius, h - 0.006], [radius - 0.006, h], [radius * 0.82, h], [radius * 0.78, dish], [0.056, dish], [0.05, h], [0.026, h]], [x, y, z], mat, 36);
  turned(g, [[0.024, -h - 0.002], [0.034, -h - 0.002], [0.034, h + 0.002], [0.024, h + 0.002]], [x, y, z], m.silver, 20);
}
/** Loading pin along X with plates on it. `side` points outwards. */
export function horn(g: Node, side: number, x: number, y: number, z: number, length: number, radii: number[]) {
  disc(g, 0.045, 0.012, [side * x, y, z], m.trim);
  tube(g, [side * x, y, z], [side * (x + length), y, z], 0.024, m.silver);
  radii.forEach((radius, i) => plate(g, radius, side * (x + 0.034 + i * 0.05), y, z));
}
/** Olympic bar: knurled shaft, thicker sleeves, collars and optional plates. */
export function barbell(g: Node, length: number, y: number, z: number, radii: number[] = [], x = 0) {
  const sleeve = Math.min(0.41, length * 0.19);
  tube(g, [x - length / 2 + sleeve, y, z], [x + length / 2 - sleeve, y, z], 0.0145, m.silver);
  sides((s) => {
    const inner = x + s * (length / 2 - sleeve);
    tube(g, [inner, y, z], [x + (s * length) / 2, y, z], 0.025, m.silver);
    disc(g, 0.038, 0.026, [inner, y, z], m.silver);
    radii.forEach((radius, i) => plate(g, radius, inner + s * (0.04 + i * 0.05), y, z));
    if (radii.length) disc(g, 0.042, 0.03, [inner + s * (0.036 + radii.length * 0.05), y, z], m.rubber);
  });
}
/** Hexagonal dumbbell lying along Z. */
export function dumbbell(g: Node, x: number, y: number, z: number, radius: number, tilt = 0) {
  const bell = new THREE.Group();
  const half = 0.062;
  const head = 0.05 + radius * 0.75;
  tube(bell, [0, 0, -half], [0, 0, half], 0.0155, m.silver);
  sides((s) => {
    const geometry = new THREE.CylinderGeometry(radius * 0.86, radius, head * 0.25, 6);
    const middle = new THREE.CylinderGeometry(radius, radius, head * 0.6, 6);
    geometry.rotateX((s * Math.PI) / 2);
    middle.rotateX((s * Math.PI) / 2);
    add(bell, toCreasedNormals(geometry, 0.4), m.rubber, [0, 0, s * (half + head * 0.72)]);
    add(bell, toCreasedNormals(middle, 0.4), m.rubber, [0, 0, s * (half + head * 0.3)]);
    const face = new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, 0.004, 20);
    face.rotateX(Math.PI / 2);
    add(bell, face, m.trim, [0, 0, s * (half + head * 0.85)]);
  });
  bell.position.set(x, y, z);
  bell.rotation.x = tilt;
  g.add(bell);
}
export function kettlebell(g: Node, x: number, y: number, z: number, radius: number, band: THREE.Material) {
  const body = new THREE.SphereGeometry(radius, 24, 18);
  add(g, body, m.plate, [x, y + radius * 0.94, z]);
  post(g, radius * 0.62, 0.012, [x, y + 0.006, z], m.plate);
  pipe(g, [[x - radius * 0.62, y + radius * 1.5, z], [x - radius * 0.78, y + radius * 2.45, z], [x + radius * 0.78, y + radius * 2.45, z], [x + radius * 0.62, y + radius * 1.5, z]], 0.0155, m.plate, 0.04);
  sides((s) => add(g, new THREE.CylinderGeometry(0.0175, 0.0175, 0.018, 14), band, [x + s * radius * 0.72, y + radius * 1.86, z]));
}
/** Grooved cable wheel between two cheek plates; its axle runs along X. */
export function pulley(g: Node, x: number, y: number, z: number, radius = 0.055, mat: THREE.Material = m.rubber) {
  turned(g, [[0, -0.012], [radius, -0.012], [radius, -0.008], [radius - 0.01, 0], [radius, 0.008], [radius, 0.012], [0, 0.012]], [x, y, z], mat, 28);
  disc(g, 0.012, 0.05, [x, y, z], m.silver);
}
/** Selector weight stack with guide rods, stem and pin. Its face looks along +Z. */
export function weightStack(g: Node, x: number, z: number, width: number, count = 15, top = 1.75, depth = 0.115) {
  const pitch = 0.0335, base = 0.13;
  for (let i = 0; i < count; i++) box(g, [width, 0.03, depth], [x, base + i * pitch, z], m.plate, 0.004);
  for (let i = 0; i < count; i++) block(g, [0.03, 0.012, 0.002], [x - width * 0.32, base + i * pitch, z + depth / 2 + 0.001], m.placard);
  const head = base + count * pitch;
  box(g, [width * 0.72, 0.045, depth * 0.8], [x, head + 0.008, z], m.trim, 0.006);
  tube(g, [x, head, z], [x, head + 0.16, z], 0.013, m.silver);
  sides((s) => {
    tube(g, [x + s * width * 0.33, 0.05, z], [x + s * width * 0.33, top, z], 0.0125, m.silver);
    post(g, 0.022, 0.05, [x + s * width * 0.33, base - 0.04, z], m.rubber);
  });
  const pin = base + Math.floor(count * 0.6) * pitch;
  add(g, new THREE.CylinderGeometry(0.0055, 0.0055, 0.06, 8).rotateX(Math.PI / 2), m.silver, [x, pin, z + depth / 2 + 0.02]);
  add(g, new THREE.CylinderGeometry(0.017, 0.017, 0.03, 16).rotateX(Math.PI / 2), m.yellow, [x, pin, z + depth / 2 + 0.055]);
  cable(g, [[x, head + 0.16, z], [x, top + 0.02, z]]);
}
/** Display in a slim housing, tilted towards someone standing on the +Z side. */
export function display(g: Node, width: number, position: Vec, kind: 'touch' | 'led' = 'touch', tilt = -0.35) {
  const height = width * (kind === 'touch' ? 0.62 : 0.68);
  const group = new THREE.Group();
  box(group, [width, height, 0.035], [0, 0, 0], m.shell, 0.014);
  add(group, new THREE.PlaneGeometry(width * 0.93, height * 0.9), kind === 'touch' ? m.screen : m.led, [0, 0, 0.0185]);
  box(group, [width * 0.5, height * 0.5, 0.03], [0, -height * 0.05, -0.025], m.shell);
  group.position.set(...position);
  group.rotation.x = tilt;
  g.add(group);
  return group;
}
/** Instruction card facing along +Z. */
export const card = (g: Node, position: Vec, height = 0.24) => {
  block(g, [height * 0.54, height + 0.01, 0.006], [position[0], position[1], position[2] - 0.004], m.frame);
  return add(g, new THREE.PlaneGeometry(height * 0.5, height), m.placard, position);
};
/** Spring pin for seat and pad adjustment, pointing outwards. */
export function knob(g: Node, x: number, y: number, z: number, side = 1) {
  tube(g, [x, y, z], [x + side * 0.05, y, z], 0.007, m.silver);
  disc(g, 0.02, 0.028, [x + side * 0.055, y, z], m.yellow);
}
/** Foam or upholstered roller across X with end caps. */
export function roller(g: Node, width: number, y: number, z: number, radius = 0.06, x = 0) {
  const h = width / 2;
  turned(g, [[0, -h], [radius * 0.75, -h], [radius, -h + radius * 0.3], [radius, h - radius * 0.3], [radius * 0.75, h], [0, h]], [x, y, z], m.pad, 26);
  sides((s) => disc(g, radius * 0.42, 0.012, [x + s * (h + 0.004), y, z], m.silver));
}
/** Hand grip with end collars. */
export function grip(g: Node, from: Vec, to: Vec, radius = 0.018) {
  tube(g, from, to, radius, m.rubber);
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const step = b.clone().sub(a).normalize().multiplyScalar(0.012);
  tube(g, b.toArray() as Vec, b.clone().add(step).toArray() as Vec, radius * 1.25, m.silver);
}
/** Cross foot with rubber ends. */
export function foot(g: Node, width: number, z: number, mat: THREE.Material = m.platinum, h = 0.06, d = 0.085) {
  beam(g, [[-width / 2 + 0.02, h / 2 + 0.012, z], [width / 2 - 0.02, h / 2 + 0.012, z]], d, h, mat);
  sides((s) => {
    box(g, [0.03, h + 0.006, d + 0.006], [s * (width / 2 - 0.015), h / 2 + 0.012, z], m.rubber, 0.008);
    post(g, 0.028, 0.014, [s * (width / 2 - 0.07), 0.007, z], m.rubber);
  });
}
/** Exercise-bike saddle; the nose points to -Z. */
export function saddle(g: Node, y: number, z: number) {
  cutout(g, [[0, -0.155], [0.028, -0.13], [0.036, -0.03], [0.1, 0.06], [0.098, 0.115], [0, 0.125], [-0.098, 0.115], [-0.1, 0.06], [-0.036, -0.03], [-0.028, -0.13]], 0.062, [0, y, z], m.pad, true, 0.024);
  box(g, [0.05, 0.03, 0.12], [0, y - 0.045, z + 0.01], m.trim);
}
/** Crank arms and caged pedals either side of a housing; `half` is where they start. */
export function cranks(g: Node, half: number, y: number, z: number, length = 0.17, angle = 0.5) {
  sides((s) => {
    const py = y + s * Math.sin(angle) * length, pz = z - s * Math.cos(angle) * length;
    disc(g, 0.032, 0.03, [s * (half + 0.01), y, z], m.silver);
    beam(g, [[s * (half + 0.02), y, z], [s * (half + 0.02), py, pz]], 0.016, 0.03, m.silver);
    box(g, [0.085, 0.022, 0.09], [s * (half + 0.075), py, pz], m.rubber);
    block(g, [0.09, 0.006, 0.075], [s * (half + 0.075), py + 0.014, pz], m.trim);
    pipe(g, [[s * (half + 0.035), py, pz - 0.03], [s * (half + 0.04), py + 0.065, pz - 0.055], [s * (half + 0.112), py + 0.065, pz - 0.055], [s * (half + 0.115), py, pz - 0.03]], 0.006, m.rubber, 0.03);
  });
}

/**
 * A machine drawn at its real size (`w` x `d` metres). It is stretched to the
 * footprint asked for, which normally differs by only a few centimetres.
 */
export const sized = (w: number, d: number, build: (g: THREE.Group) => void): Builder => (g, width, depth) => {
  const inner = new THREE.Group();
  build(inner);
  inner.scale.set(width / w, 1, depth / d);
  g.add(inner);
};

/** Joins all parts of one material, so that a machine costs a handful of draw calls instead of a hundred. */
export function bake(source: THREE.Object3D) {
  source.updateMatrixWorld(true);
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  source.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const mat = object.material as THREE.MeshStandardMaterial;
    const original = object.geometry as THREE.BufferGeometry;
    const geometry = original.index ? original.toNonIndexed() : original.clone();
    for (const name of Object.keys(geometry.attributes))
      if (name !== 'position' && name !== 'normal' && !(name === 'uv' && (mat.map || mat.emissiveMap))) geometry.deleteAttribute(name);
    geometry.clearGroups();
    geometry.applyMatrix4(object.matrixWorld);
    original.dispose();
    const list = byMaterial.get(mat);
    if (list) list.push(geometry);
    else byMaterial.set(mat, [geometry]);
  });
  return [...byMaterial].map(([mat, list]) => ({ material: mat, geometry: mergeGeometries(list) }));
}
