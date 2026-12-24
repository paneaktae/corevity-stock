import * as THREE from 'three';
import {
  add, beam, block, box, cushion, cutout, disc, display, material, materials as m, pipe, post, ring, sides, tube, turned, type Builder, type Vec,
} from './parts';

/** Studio kit and the fixtures around the gym floor. */
const white = material(0xf1f3f6, 0.55, 0.02);
const oak = material(0xc79f6c, 0.55, 0);
const glass = material(0xa9cbe0, 0.05, 0.25);
const mirrorGlass = material(0xc3d3de, 0.06, 0.55);
const leaf = new THREE.MeshStandardMaterial({ color: 0x3b7d46, roughness: 0.7, side: THREE.DoubleSide });
const soil = material(0x3a2c22, 1, 0);
const matBlue = material(0x3f6fa8, 0.9, 0);
const sage = material(0x7d8f86, 0.9, 0);
const fabric = material(0x5a6472, 0.95, 0);
const locker = material(0x8d96a1, 0.5, 0.35);

const spring = (g: THREE.Group, x: number, y: number, from: number, to: number, tone: THREE.Material) => {
  tube(g, [x, y, from], [x, y, to], 0.0105, m.silver);
  const coils = Math.max(4, Math.round(Math.abs(to - from) / 0.03));
  for (let i = 0; i < coils; i++) add(g, new THREE.TorusGeometry(0.0125, 0.0022, 5, 10), m.silver, [x, y, from + ((to - from) * (i + 0.5)) / coils]);
  block(g, [0.022, 0.022, 0.03], [x, y, to], tone);
};
const reformer: Builder = (g, w, d) => {
  const x = w * 0.42;
  sides((s) => {
    box(g, [0.045, 0.14, d * 0.94], [s * x, 0.3, 0], oak, 0.016);
    block(g, [0.02, 0.012, d * 0.86], [s * (x - 0.034), 0.34, 0], m.silver);
    [-d * 0.44, 0, d * 0.44].forEach((z) => box(g, [0.06, 0.25, 0.08], [s * x, 0.125, z], oak, 0.014));
    // Shoulder rests, rope posts and ropes.
    cushion(g, [0.13, 0.15, 0.07], [s * w * 0.21, 0.5, d * 0.27], 0, 1);
    beam(g, [[s * (x - 0.02), 0.34, d * 0.44], [s * (x - 0.02), 0.72, d * 0.44]], 0.03, 0.03, m.silver);
    disc(g, 0.032, 0.02, [s * (x - 0.02), 0.72, d * 0.425], m.rubber);
    pipe(g, [[s * (x - 0.02), 0.74, d * 0.42], [s * w * 0.3, 0.5, d * 0.2], [s * w * 0.3, 0.46, d * 0.02]], 0.005, white, 0.05);
    pipe(g, [[s * w * 0.3, 0.45, d * 0.04], [s * w * 0.24, 0.45, -d * 0.02], [s * w * 0.32, 0.45, -d * 0.03], [s * w * 0.3, 0.45, d * 0.04]], 0.011, m.rubber, 0.05);
  });
  [-d * 0.455, d * 0.455].forEach((z) => box(g, [w * 0.84, 0.14, 0.045], [0, 0.3, z], oak, 0.014));
  cushion(g, [w * 0.74, 0.075, d * 0.3], [0, 0.42, d * 0.13]);
  cushion(g, [w * 0.4, 0.06, d * 0.09], [0, 0.45, d * 0.335], -0.3);
  box(g, [w * 0.74, 0.03, d * 0.4], [0, 0.365, d * 0.17], oak);
  [m.red, m.red, m.accent, m.yellow, m.red].forEach((tone, i) => spring(g, (i - 2) * w * 0.11, 0.31, -d * 0.36, d * 0.0, tone));
  beam(g, [[-w * 0.38, 0.32, -d * 0.37], [w * 0.38, 0.32, -d * 0.37]], 0.03, 0.05, m.silver);
  // Padded foot bar and platform.
  pipe(g, [[-x + 0.03, 0.34, -d * 0.36], [-x + 0.03, 0.68, -d * 0.31], [x - 0.03, 0.68, -d * 0.31], [x - 0.03, 0.34, -d * 0.36]], 0.015, m.silver, 0.07);
  tube(g, [-w * 0.32, 0.68, -d * 0.31], [w * 0.32, 0.68, -d * 0.31], 0.026, m.rubber);
  cushion(g, [w * 0.76, 0.05, d * 0.07], [0, 0.39, -d * 0.42]);
};
const cadillac: Builder = (g, w, d) => {
  const x = w * 0.43, z = d * 0.46;
  box(g, [w * 0.84, 0.1, d * 0.92], [0, 0.5, 0], oak, 0.016);
  cushion(g, [w * 0.82, 0.08, d * 0.9], [0, 0.59, 0]);
  sides((s) => sides((t) => {
    box(g, [0.07, 0.48, 0.07], [s * x * 0.92, 0.24, t * z * 0.94], oak, 0.014);
    tube(g, [s * x, 0.42, t * z], [s * x, 2.12, t * z], 0.02, m.silver);
    add(g, new THREE.SphereGeometry(0.034, 14, 10), m.silver, [s * x, 2.12, t * z]);
  }));
  sides((s) => {
    tube(g, [s * x, 2.12, -z], [s * x, 2.12, z], 0.02, m.silver);
    tube(g, [-x, 2.12, s * z], [x, 2.12, s * z], 0.02, m.silver);
    // Leg springs with loops.
    spring(g, s * w * 0.2, 1.62, z - 0.02, z - 0.34, m.rubber);
    ring(g, 0.05, 0.009, [s * w * 0.2, 1.62, z - 0.41], m.rubber);
    tube(g, [s * w * 0.3, 2.12, -d * 0.04], [s * w * 0.24, 1.7, -d * 0.04], 0.006, m.silver);
  });
  tube(g, [-x, 1.5, -z], [x, 1.5, -z], 0.016, m.silver);
  tube(g, [-x, 1.62, z], [x, 1.62, z], 0.016, m.silver);
  // Push-through bar and trapeze.
  pipe(g, [[-x * 0.86, 1.5, -z], [-x * 0.86, 1.1, -z + 0.3], [x * 0.86, 1.1, -z + 0.3], [x * 0.86, 1.5, -z]], 0.013, m.silver, 0.05);
  tube(g, [-w * 0.27, 1.1, -z + 0.3], [w * 0.27, 1.1, -z + 0.3], 0.019, oak);
  tube(g, [-w * 0.26, 1.7, -d * 0.04], [w * 0.26, 1.7, -d * 0.04], 0.017, oak);
};
const pilatesChair: Builder = (g, w, d) => {
  sides((s) => {
    box(g, [0.035, 0.6, d * 0.52], [s * w * 0.4, 0.31, -d * 0.18], oak);
    box(g, [0.045, 0.045, d * 0.94], [s * w * 0.4, 0.024, 0], oak);
    tube(g, [s * w * 0.4, 0.58, -d * 0.38], [s * w * 0.4, 1.12, -d * 0.4], 0.018, m.silver);
    tube(g, [s * w * 0.4, 1.02, -d * 0.4], [s * w * 0.4, 1.14, -d * 0.4], 0.024, m.rubber);
    tube(g, [s * w * 0.3, 0.12, -d * 0.1], [s * w * 0.3, 0.3, d * 0.36], 0.016, m.silver);
    spring(g, s * w * 0.18, 0.4, -d * 0.4, d * 0.0, m.red);
  });
  box(g, [w * 0.78, 0.55, 0.025], [0, 0.31, -d * 0.42], oak);
  cushion(g, [w * 0.84, 0.09, d * 0.54], [0, 0.66, -d * 0.18]);
  cushion(g, [w * 0.7, 0.06, 0.16], [0, 0.32, d * 0.37], 0.2);
};
const ladderBarrel: Builder = (g, w, d) => {
  const x = w * 0.42;
  sides((s) => {
    box(g, [0.045, 0.08, d * 0.94], [s * x, 0.04, 0], oak);
    beam(g, [[s * x, 0.06, -d * 0.4], [s * x, 1.06, -d * 0.34]], 0.04, 0.06, oak);
    box(g, [0.035, 0.52, 0.34], [s * w * 0.31, 0.32, d * 0.2], oak);
  });
  const barrel = add(g, new THREE.CylinderGeometry(0.33, 0.33, w * 0.66, 44, 1, false, 0, Math.PI), m.pad, [0, 0.54, d * 0.2]);
  barrel.rotation.z = Math.PI / 2;
  sides((s) => {
    const cheek = add(g, new THREE.CylinderGeometry(0.345, 0.345, 0.022, 44, 1, false, 0, Math.PI), oak, [s * w * 0.34, 0.54, d * 0.2]);
    cheek.rotation.z = Math.PI / 2;
  });
  box(g, [w * 0.66, 0.02, 0.64], [0, 0.535, d * 0.2], oak);
  [0.24, 0.42, 0.6, 0.78, 0.96].forEach((y) => tube(g, [-x, y, -d * (0.4 - y * 0.06)], [x, y, -d * (0.4 - y * 0.06)], 0.019, oak));
};
const yogaMat: Builder = (g, w, d) => {
  box(g, [w * 0.94, 0.012, d * 0.9], [0, 0.007, d * 0.04], matBlue);
  // The front end is still rolled up.
  const roll: Vec[] = [];
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * Math.PI * 5, r = 0.018 + (i / 60) * 0.034;
    roll.push([0, 0.054 + Math.sin(a) * r, -d * 0.43 + Math.cos(a) * r]);
  }
  beam(g, roll, w * 0.94, 0.006, matBlue);
  [-0.3, 0, 0.3].forEach((x) => block(g, [0.004, 0.0135, d * 0.82], [x * w, 0.0075, d * 0.05], white));
};
const exerciseBall: Builder = (g, w) => {
  const r = w * 0.46;
  add(g, new THREE.SphereGeometry(r, 48, 32), sage, [0, r, 0]);
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.15;
    const line = add(g, new THREE.TorusGeometry(Math.cos(a) * r, 0.004, 6, 56), sage, [0, r + Math.sin(a) * r, 0]);
    line.rotation.x = Math.PI / 2;
  }
};

const reception: Builder = (g, w, d) => {
  box(g, [w * 0.96, 1.02, 0.05], [0, 0.56, d * 0.36], m.shell, 0.01);
  const slats = Math.max(6, Math.round((w * 0.9) / 0.075));
  for (let i = 0; i < slats; i++) box(g, [0.042, 0.94, 0.022], [-w * 0.45 + (w * 0.9 * (i + 0.5)) / slats, 0.57, d * 0.36 + 0.035], oak, 0.005);
  box(g, [w, 0.045, d * 0.42], [0, 1.09, d * 0.27], white, 0.01);
  box(g, [w * 0.92, 0.09, 0.06], [0, 0.05, d * 0.34], m.frame);
  box(g, [w * 0.94, 0.035, d * 0.66], [0, 0.74, -d * 0.08], white, 0.008);
  sides((s) => box(g, [0.035, 0.72, d * 0.66], [s * w * 0.46, 0.37, -d * 0.08], white, 0.008));
  box(g, [0.4, 0.62, d * 0.5], [-w * 0.3, 0.42, -d * 0.1], white, 0.01);
  [0.26, 0.44, 0.62].forEach((y) => block(g, [0.14, 0.012, 0.014], [-w * 0.3, y, -d * 0.36], m.silver));
  // Monitor facing the receptionist, keyboard.
  const screen = display(g, 0.5, [w * 0.16, 0.99, d * 0.02], 'touch', 0);
  screen.rotation.y = Math.PI;
  tube(g, [w * 0.16, 0.76, d * 0.05], [w * 0.16, 0.92, d * 0.05], 0.018, m.silver);
  box(g, [0.2, 0.012, 0.14], [w * 0.16, 0.765, d * 0.05], m.silver);
  box(g, [0.36, 0.014, 0.12], [w * 0.16, 0.766, -d * 0.2], m.rubber);
};
const lockers: Builder = (g, w, d) => {
  const count = Math.max(1, Math.round(w / 0.36)), each = w / count;
  box(g, [w, 0.08, d * 0.88], [0, 0.04, -d * 0.02], m.frame, 0.006);
  box(g, [w, 1.8, d * 0.9], [0, 0.98, -d * 0.03], locker, 0.006);
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + each * (i + 0.5);
    [0.53, 1.43].forEach((y) => {
      box(g, [each - 0.012, 0.88, 0.02], [x, y, d * 0.42 + 0.012], i % 2 ? white : m.trim, 0.005);
      [0, 1, 2, 3].forEach((k) => block(g, [each * 0.42, 0.006, 0.003], [x, y + 0.36 - k * 0.022, d * 0.42 + 0.0232], m.frame));
      box(g, [0.045, 0.1, 0.012], [x + each * 0.34, y, d * 0.42 + 0.026], m.rubber, 0.005);
      disc(g, 0.012, 0.012, [x + each * 0.34, y + 0.02, d * 0.42 + 0.034], m.silver).rotation.y = Math.PI / 2;
      block(g, [0.05, 0.03, 0.002], [x, y + 0.25, d * 0.42 + 0.0235], m.placard);
    });
  }
};
const changingBench: Builder = (g, w, d) => {
  [-0.36, -0.12, 0.12, 0.36].forEach((p) => box(g, [w, 0.032, d * 0.2], [0, 0.44, p * d], oak, 0.008));
  sides((s) => {
    beam(g, [[s * w * 0.4, 0.02, -d * 0.4], [s * w * 0.4, 0.41, -d * 0.4], [s * w * 0.4, 0.41, d * 0.4], [s * w * 0.4, 0.02, d * 0.4]], 0.04, 0.04, m.frame, 0.03);
    beam(g, [[s * w * 0.4, 0.04, -d * 0.4], [s * w * 0.4, 0.04, d * 0.4]], 0.04, 0.03, m.frame);
  });
  beam(g, [[-w * 0.4, 0.14, 0], [w * 0.4, 0.14, 0]], 0.03, 0.03, m.frame);
};
const sofa: Builder = (g, w, d) => {
  const soft = (size: Vec, position: Vec, tilt = 0) => cushion(g, size, position, tilt, -1, fabric);
  box(g, [w * 0.96, 0.14, d * 0.86], [0, 0.2, 0], fabric, 0.03);
  sides((s) => sides((t) => post(g, 0.018, 0.14, [s * w * 0.43, 0.07, t * d * 0.36], oak, 0.026)));
  box(g, [w * 0.96, 0.5, d * 0.2], [0, 0.5, -d * 0.36], fabric, 0.06);
  sides((s) => box(g, [w * 0.1, 0.4, d * 0.88], [s * w * 0.44, 0.42, 0.01], fabric, 0.06));
  const seats = Math.max(1, Math.round((w * 0.76) / 0.68)), each = (w * 0.77) / seats;
  for (let i = 0; i < seats; i++) {
    const x = -w * 0.385 + each * (i + 0.5);
    soft([each - 0.012, 0.16, d * 0.64], [x, 0.36, d * 0.08]);
    soft([each - 0.02, 0.4, 0.16], [x, 0.62, -d * 0.2], -0.16);
  }
  const pillow = cushion(g, [0.36, 0.36, 0.12], [w * 0.27, 0.6, -d * 0.02], -0.35, -1, m.accent);
  pillow.rotation.z = 0.12;
};
const tableSet: Builder = (g, w, d) => {
  const top = Math.min(w, d) * 0.27;
  turned(g, [[0, -0.015], [top - 0.01, -0.015], [top, 0], [top - 0.006, 0.015], [0, 0.015]], [0, 0.74, 0], white, 56).rotation.z = Math.PI / 2;
  tube(g, [0, 0.03, 0], [0, 0.72, 0], 0.032, m.frame);
  turned(g, [[0, -0.012], [top * 0.62, -0.012], [top * 0.6, 0.004], [0.04, 0.02], [0, 0.02]], [0, 0.014, 0], m.frame).rotation.z = Math.PI / 2;
  [0, 1, 2, 3].forEach((i) => {
    const chair = new THREE.Group();
    cutout(chair, [[-0.2, -0.18], [0, -0.2], [0.2, -0.18], [0.21, 0.12], [0.16, 0.2], [-0.16, 0.2], [-0.21, 0.12]], 0.03, [0, 0.45, 0], oak);
    pipe(chair, [[-0.17, 0.46, 0.17], [-0.18, 0.8, 0.23], [0.18, 0.8, 0.23], [0.17, 0.46, 0.17]], 0.011, m.frame, 0.06);
    box(chair, [0.34, 0.17, 0.018], [0, 0.72, 0.215], oak).rotation.x = 0.16;
    sides((s) => sides((t) => tube(chair, [s * 0.14, 0.44, t * 0.13], [s * 0.19, 0, t * 0.19], 0.011, m.frame)));
    const a = (i * Math.PI) / 2;
    chair.position.set(Math.sin(a) * w * 0.355, 0, Math.cos(a) * d * 0.355);
    chair.rotation.y = a;
    g.add(chair);
  });
};
const waterCooler: Builder = (g, w, d) => {
  box(g, [w * 0.8, 1.0, d * 0.8], [0, 0.51, 0], white, 0.03);
  box(g, [w * 0.68, 0.3, 0.03], [0, 0.78, d * 0.395], m.shell, 0.01);
  sides((s) => {
    box(g, [0.03, 0.05, 0.05], [s * w * 0.14, 0.86, d * 0.43], s > 0 ? m.accent : m.red, 0.008);
    tube(g, [s * w * 0.14, 0.84, d * 0.44], [s * w * 0.14, 0.81, d * 0.44], 0.009, m.silver);
  });
  box(g, [w * 0.56, 0.02, 0.07], [0, 0.65, d * 0.42], m.trim, 0.006);
  // Standing bottle, neck down.
  const r = w * 0.33;
  const bottle: [number, number][] = [[0, 0], [0.03, 0], [0.035, 0.05], [r * 0.8, 0.1], [r, 0.15], [r, 0.22], [r * 0.96, 0.235], [r, 0.25], [r, 0.34], [r * 0.9, 0.38], [0, 0.38]];
  add(g, new THREE.LatheGeometry(bottle.map(([x, y]) => new THREE.Vector2(x, y)), 36), glass, [0, 1.0, 0]);
};
const towelShelf: Builder = (g, w, d) => {
  sides((s) => box(g, [0.028, 1.66, d * 0.92], [s * w * 0.48, 0.83, 0], oak, 0.006));
  box(g, [w * 0.95, 1.6, 0.01], [0, 0.84, -d * 0.45], oak);
  const count = Math.max(2, Math.floor((w * 0.9) / 0.15));
  [0.1, 0.5, 0.9, 1.3, 1.64].forEach((y, row) => {
    box(g, [w * 0.95, 0.024, d * 0.9], [0, y, 0], oak, 0.005);
    if (row === 4) return;
    for (let i = 0; i < count; i++) {
      const x = -w * 0.45 + (w * 0.9 * (i + 0.5)) / count;
      if (row % 2) {
        const towel = turned(g, [[0, -d * 0.36], [0.05, -d * 0.36], [0.062, -d * 0.34], [0.062, d * 0.34], [0.05, d * 0.36], [0, d * 0.36]], [x, y + 0.075, 0], white, 20);
        towel.rotation.y = Math.PI / 2;
      } else [0, 1, 2].forEach((k) => box(g, [0.135, 0.05, d * 0.7], [x, y + 0.038 + k * 0.053, 0.01], (i + k) % 3 ? white : sage, 0.022));
    }
  });
};
const mirror: Builder = (g, w, d) => {
  const panels = Math.max(1, Math.round(w / 1.2)), each = w / panels, t = Math.max(0.02, d * 0.5);
  for (let i = 0; i < panels; i++) box(g, [each - 0.004, 2.1, t], [-w / 2 + each * (i + 0.5), 1.15, 0], mirrorGlass, 0.004);
  [0.09, 2.21].forEach((y) => box(g, [w, 0.03, t + 0.012], [0, y, 0], m.silver, 0.004));
};
const partition: Builder = (g, w, d) => {
  box(g, [w, 2.2, Math.max(0.06, d)], [0, 1.1, 0], white, 0.006);
  box(g, [w, 0.09, Math.max(0.06, d) + 0.02], [0, 0.045, 0], m.trim, 0.005);
};
const pillar: Builder = (g, w, d) => {
  box(g, [w, 2.7, d], [0, 1.35, 0], white, 0.015);
  box(g, [w + 0.02, 0.1, d + 0.02], [0, 0.05, 0], m.trim, 0.005);
};
const plant: Builder = (g, w) => {
  const r = w * 0.34;
  add(g, new THREE.LatheGeometry([[0, 0], [r * 0.72, 0], [r * 0.78, 0.02], [r, 0.38], [r, 0.42], [r * 0.9, 0.42], [r * 0.88, 0.37], [0, 0.37]].map(([x, y]) => new THREE.Vector2(x, y)), 36), white);
  post(g, r * 0.88, 0.01, [0, 0.375, 0], soil);
  // Arching pointed leaves around the stem.
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, tall = 0.95 - (i % 13) * 0.045, reach = w * (0.12 + (i % 13) * 0.032), half = 0.03 + (i % 4) * 0.006;
    const position: number[] = [], steps = 8;
    const at = (k: number): Vec => {
      const t = k / steps, out = reach * t * (0.4 + t * 0.6), y = 0.37 + tall * (t * 1.5 - t * t * 0.62);
      return [Math.cos(a) * out, y, Math.sin(a) * out];
    };
    const wide = (k: number) => half * Math.sin(Math.PI * Math.min(1, 0.12 + (k / steps) * 0.88));
    for (let k = 0; k < steps; k++) {
      const p = at(k), q = at(k + 1), px = -Math.sin(a), pz = Math.cos(a);
      const quad = [[p, wide(k)], [p, -wide(k)], [q, wide(k + 1)], [q, -wide(k + 1)]].map(([v, o]) => {
        const [vx, vy, vz] = v as Vec;
        return [vx + px * (o as number), vy, vz + pz * (o as number)];
      });
      [0, 1, 2, 2, 1, 3].forEach((n) => position.push(...quad[n]));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.computeVertexNormals();
    add(g, geometry, leaf);
  }
};

export const extraModels: Record<string, Builder> = {
  Pilatis: reformer,
  'Pilates Cadillac': cadillac,
  'Pilates Chair': pilatesChair,
  'Ladder Barrel': ladderBarrel,
  'Yoga Mat': yogaMat,
  'Exercise Ball': exerciseBall,
  Reception: reception,
  Lockers: lockers,
  'Locker Bench': changingBench,
  Sofa: sofa,
  'Table Set': tableSet,
  'Water Cooler': waterCooler,
  'Towel Shelf': towelShelf,
  Mirror: mirror,
  Partition: partition,
  Pillar: pillar,
  Plant: plant,
};
