import * as THREE from 'three';
import {
  beam, block, box, cable, card, cushion, disc, foot, grip, horn, knob, materials as m, oval, pipe, pulley, roller, shell, sides, sized,
  tube, weightStack, type Builder, type Vec,
} from './parts';

/**
 * Strength machines, drawn at common commercial sizes. The weight stack stands
 * at the back (-Z), which is also the side the plan arrow points to.
 */
type G = THREE.Group;

/** Bent-steel tower around a weight stack, with rear cover, top wheels and instruction card. */
function tower(g: G, z: number, height: number, options: { x?: number; width?: number; count?: number; cover?: boolean; base?: number } = {}) {
  const { x = 0, width = 0.46, count = 15, cover = true, base = width + 0.18 } = options;
  const half = width / 2;
  beam(g, [[x - half, 0.05, z], [x - half, height, z], [x + half, height, z], [x + half, 0.05, z]], 0.05, 0.09, m.platinum, 0.12);
  const under = new THREE.Group();
  foot(under, base, z);
  under.position.x = x;
  g.add(under);
  weightStack(g, x, z, Math.min(0.3, width * 0.64), count, height - 0.08);
  box(g, [width - 0.05, 0.05, 0.12], [x, 0.09, z], m.platinum);
  if (cover) {
    box(g, [width - 0.045, height - 0.24, 0.016], [x, height / 2 + 0.02, z - 0.085], m.shell);
    sides((s) => box(g, [0.045, height * 0.62, 0.016], [x + s * (half - 0.055), height * 0.4, z + 0.08], m.shell));
  }
  pulley(g, x, height - 0.09, z + 0.0);
  card(g, [x + half + 0.001, height * 0.72, z + 0.054], 0.2);
}
/** Floor beam from the tower to a cross foot under the user. */
function spine(g: G, from: number, to: number, width = 0.62) {
  beam(g, [[0, 0.045, from], [0, 0.045, to]], 0.1, 0.065, m.platinum);
  foot(g, width, to);
}
type SeatOptions = { back?: 'behind' | 'front' | 'none'; y?: number; height?: number; lean?: number; width?: number };
/** Height-adjustable seat; `behind` has its backrest on the tower side. */
function seat(g: G, z: number, { back = 'behind', y = 0.5, height = 0.7, lean = 0.1, width = 0.36 }: SeatOptions = {}) {
  beam(g, [[0, 0.06, z], [0, y - 0.16, z]], 0.075, 0.075, m.platinum);
  beam(g, [[0, y - 0.2, z], [0, y - 0.05, z]], 0.056, 0.056, m.silver);
  knob(g, 0.038, y - 0.18, z);
  box(g, [0.14, 0.02, 0.26], [0, y - 0.055, z], m.platinum);
  cushion(g, [width, 0.085, 0.4], [0, y, z], -0.04);
  if (back === 'none') return;
  const s = back === 'behind' ? -1 : 1;
  const at = z + s * 0.24;
  cushion(g, [width * 0.86, height, 0.085], [0, y + 0.09 + height / 2, at], s * lean, s as 1 | -1);
  beam(g, [[0, y - 0.09, z + s * 0.1], [0, y - 0.06, at + s * 0.09], [0, y + height * 0.85, at + s * (0.09 + lean * 0.4)]], 0.06, 0.05, m.platinum, 0.08);
}
/** Mirrored lever arms along a path, ending in a grip. */
function levers(g: G, path: Vec[], hold: [Vec, Vec], mat: THREE.Material = m.frame, axle = true) {
  sides((s) => {
    const flip = ([x, y, z]: Vec): Vec => [s * x, y, z];
    oval(g, path.map(flip), 0.05, 0.075, mat, 0.12);
    if (axle) {
      disc(g, 0.062, 0.075, flip(path[0]), m.trim);
      disc(g, 0.032, 0.086, flip(path[0]), m.silver);
    }
    grip(g, flip(hold[0]), flip(hold[1]));
  });
}

const chestPress = sized(1.3, 1.5, (g) => {
  tower(g, -0.62, 1.75);
  spine(g, -0.6, 0.62);
  seat(g, 0.12);
  // Converging arms hang from an axle carried forward by the tower.
  sides((s) => beam(g, [[s * 0.2, 1.62, -0.62], [s * 0.3, 1.66, -0.24]], 0.045, 0.08, m.platinum));
  beam(g, [[-0.42, 1.66, -0.22], [0.42, 1.66, -0.22]], 0.07, 0.07, m.platinum);
  levers(g, [[0.44, 1.66, -0.22], [0.56, 1.36, -0.02], [0.56, 1.02, 0.2], [0.44, 0.98, 0.34]], [[0.47, 0.985, 0.33], [0.25, 0.98, 0.38]]);
  levers(g, [[0.54, 1.12, 0.14], [0.48, 1.1, 0.33]], [[0.46, 1.17, 0.35], [0.46, 0.93, 0.35]], m.frame, false);
  beam(g, [[0.09, 0.05, 0.46], [0.09, 0.2, 0.56]], 0.04, 0.05, m.platinum);
  box(g, [0.34, 0.03, 0.12], [0, 0.22, 0.56], m.rubber);
});
const inclinePress = sized(1.3, 1.6, (g) => {
  tower(g, -0.66, 1.55);
  spine(g, -0.64, 0.68);
  seat(g, 0.18, { lean: 0.42, y: 0.46, height: 0.74 });
  sides((s) => beam(g, [[s * 0.05, 0.08, -0.32], [s * 0.4, 0.5, -0.4]], 0.05, 0.08, m.platinum));
  beam(g, [[-0.42, 0.52, -0.4], [0.42, 0.52, -0.4]], 0.07, 0.07, m.platinum);
  levers(g, [[0.46, 0.52, -0.4], [0.58, 0.86, -0.18], [0.56, 1.2, 0.06], [0.42, 1.28, 0.22]], [[0.44, 1.275, 0.2], [0.22, 1.29, 0.24]]);
  tube(g, [-0.44, 0.52, -0.4], [0.44, 0.52, -0.4], 0.02, m.silver);
});
const shoulderPress = sized(1.3, 1.5, (g) => {
  tower(g, -0.62, 1.7);
  spine(g, -0.6, 0.62);
  seat(g, 0.16, { height: 0.76, lean: 0.12 });
  sides((s) => beam(g, [[s * 0.2, 1.0, -0.6], [s * 0.4, 1.02, -0.34]], 0.05, 0.08, m.platinum));
  levers(g, [[0.44, 1.02, -0.34], [0.56, 1.2, -0.16], [0.54, 1.44, 0.06], [0.4, 1.44, 0.16]], [[0.43, 1.44, 0.15], [0.2, 1.44, 0.19]]);
  levers(g, [[0.55, 1.34, -0.02], [0.44, 1.4, 0.1]], [[0.4, 1.43, 0.28], [0.4, 1.44, 0.12]], m.frame, false);
  tube(g, [-0.44, 1.02, -0.34], [0.44, 1.02, -0.34], 0.022, m.silver);
});
const pecDeck = sized(1.5, 1.3, (g) => {
  tower(g, -0.52, 2.02);
  spine(g, -0.5, 0.54);
  seat(g, 0.1);
  beam(g, [[0, 1.94, -0.5], [0, 1.94, 0.02]], 0.09, 0.1, m.platinum);
  beam(g, [[-0.26, 1.96, 0.02], [0.26, 1.96, 0.02]], 0.1, 0.07, m.platinum);
  sides((s) => {
    // Range-of-motion cam above each arm.
    const cam = disc(g, 0.13, 0.022, [s * 0.26, 2.0, 0.02], m.trim);
    cam.rotation.z = Math.PI / 2;
    knob(g, s * 0.36, 1.99, 0.04, s);
    oval(g, [[s * 0.26, 1.9, 0.02], [s * 0.66, 1.88, 0.06], [s * 0.7, 1.62, 0.1], [s * 0.68, 1.0, 0.16]], 0.05, 0.07, m.frame, 0.16);
    grip(g, [s * 0.66, 1.0, 0.2], [s * 0.66, 1.26, 0.18], 0.02);
    const pad = cushion(g, [0.07, 0.34, 0.16], [s * 0.6, 1.1, 0.24], 0, 1);
    pad.rotation.y = s * 0.25;
  });
});

const latPulldown = sized(1.2, 1.6, (g) => {
  tower(g, -0.66, 2.24);
  spine(g, -0.64, 0.7);
  seat(g, 0.32, { back: 'none', y: 0.48 });
  beam(g, [[0, 2.16, -0.64], [0, 2.3, -0.1], [0, 2.3, 0.3]], 0.06, 0.1, m.platinum, 0.2);
  pulley(g, 0, 2.2, -0.52);
  pulley(g, 0, 2.21, 0.26, 0.06);
  cable(g, [[0, 2.255, -0.52], [0, 2.27, 0.26]]);
  cable(g, [[0, 2.21, 0.32], [0, 1.83, 0.32]]);
  tube(g, [0, 1.83, 0.32], [0, 1.77, 0.32], 0.012, m.silver);
  // Lat bar with angled ends.
  pipe(g, [[-0.58, 1.65, 0.32], [-0.4, 1.76, 0.32], [0.4, 1.76, 0.32], [0.58, 1.65, 0.32]], 0.0145, m.silver, 0.06);
  sides((s) => grip(g, [s * 0.42, 1.748, 0.32], [s * 0.58, 1.65, 0.32], 0.0185));
  // Thigh rollers on an adjustable post in front of the seat.
  beam(g, [[0, 0.06, 0.06], [0, 0.62, 0.06]], 0.07, 0.07, m.platinum);
  beam(g, [[0, 0.56, 0.06], [0, 0.76, 0.06]], 0.052, 0.052, m.silver);
  knob(g, 0.036, 0.58, 0.06);
  tube(g, [-0.3, 0.72, 0.1], [0.3, 0.72, 0.1], 0.014, m.silver);
  sides((s) => roller(g, 0.24, 0.72, 0.1, 0.065, s * 0.16));
});
const footPlates = (g: G, z: number, y = 0.36, spread = 0.2) =>
  sides((s) => {
    const board = new THREE.Group();
    box(board, [0.17, 0.025, 0.32], [0, 0, 0], m.rubber);
    for (let i = 0; i < 6; i++) block(board, [0.13, 0.005, 0.01], [0, 0.0145, -0.11 + i * 0.044], m.trim);
    board.position.set(s * spread, y, z);
    board.rotation.x = 1.0;
    g.add(board);
    beam(g, [[0, y - 0.14, z - 0.05], [s * spread, y - 0.03, z - 0.03]], 0.05, 0.05, m.platinum);
  });
const seatedRow = sized(1.0, 2.2, (g) => {
  tower(g, -0.94, 1.7);
  spine(g, -0.92, 1.0);
  footPlates(g, -0.36, 0.36);
  beam(g, [[0, 0.06, -0.38], [0, 0.26, -0.4]], 0.08, 0.08, m.platinum);
  beam(g, [[0, 0.24, -0.4], [0, 0.36, 0.0], [0, 0.36, 0.86]], 0.07, 0.09, m.platinum, 0.14);
  beam(g, [[0, 0.06, 0.72], [0, 0.34, 0.72]], 0.07, 0.08, m.platinum);
  cushion(g, [0.36, 0.085, 0.86], [0, 0.46, 0.42]);
  beam(g, [[0, 0.66, -0.94], [0, 0.66, -0.76]], 0.06, 0.09, m.platinum);
  pulley(g, 0, 0.63, -0.72);
  cable(g, [[0, 0.69, -0.72], [0, 0.78, -0.1]]);
  // Close-grip V handle.
  sides((s) => {
    pipe(g, [[0, 0.78, -0.1], [s * 0.07, 0.78, -0.02], [s * 0.07, 0.72, 0.0]], 0.01, m.silver, 0.03);
    grip(g, [s * 0.07, 0.85, -0.02], [s * 0.07, 0.7, 0.01], 0.017);
  });
});
const rowMachine = sized(1.2, 1.5, (g) => {
  tower(g, -0.62, 1.6);
  spine(g, -0.6, 0.62);
  seat(g, 0.3, { back: 'none', y: 0.5 });
  beam(g, [[0, 0.06, -0.1], [0, 0.7, -0.1], [0, 0.96, -0.04]], 0.07, 0.08, m.platinum, 0.1);
  cushion(g, [0.3, 0.42, 0.085], [0, 1.0, 0.03], 0.02, -1);
  beam(g, [[-0.36, 1.5, -0.42], [0.36, 1.5, -0.42]], 0.07, 0.07, m.platinum);
  sides((s) => beam(g, [[s * 0.2, 1.48, -0.6], [s * 0.3, 1.5, -0.42]], 0.045, 0.07, m.platinum));
  levers(g, [[0.4, 1.5, -0.42], [0.46, 1.2, -0.22], [0.44, 0.95, -0.12], [0.36, 0.94, 0.0]], [[0.34, 1.03, 0.0], [0.34, 0.82, 0.0]]);
  levers(g, [[0.44, 1.05, -0.15], [0.42, 1.06, -0.02]], [[0.44, 1.06, -0.01], [0.24, 1.08, 0.0]], m.frame, false);
  sides((s) => box(g, [0.14, 0.025, 0.24], [s * 0.2, 0.18, -0.08], m.rubber));
});
const pullover = sized(1.2, 1.4, (g) => {
  tower(g, -0.56, 1.75);
  spine(g, -0.54, 0.58);
  seat(g, 0.12);
  sides((s) => {
    beam(g, [[s * 0.2, 0.96, -0.56], [s * 0.4, 1.0, -0.12]], 0.05, 0.08, m.platinum);
    disc(g, 0.13, 0.025, [s * 0.44, 1.0, -0.1], m.trim);
    disc(g, 0.05, 0.06, [s * 0.44, 1.0, -0.1], m.silver);
    oval(g, [[s * 0.47, 1.0, -0.1], [s * 0.48, 1.4, 0.02], [s * 0.4, 1.62, 0.18]], 0.045, 0.07, m.frame, 0.14);
    cushion(g, [0.13, 0.05, 0.22], [s * 0.4, 1.3, 0.02], 1.1);
  });
  pipe(g, [[-0.41, 1.6, 0.17], [-0.2, 1.62, 0.26], [0.2, 1.62, 0.26], [0.41, 1.6, 0.17]], 0.019, m.rubber, 0.08);
  box(g, [0.36, 0.03, 0.14], [0, 0.2, 0.5], m.rubber);
  beam(g, [[0, 0.06, 0.4], [0, 0.18, 0.5]], 0.05, 0.05, m.platinum);
});
const assisted = sized(1.3, 1.5, (g) => {
  tower(g, -0.62, 2.28, { width: 0.5 });
  spine(g, -0.6, 0.62, 0.9);
  sides((s) => {
    beam(g, [[s * 0.25, 2.2, -0.62], [s * 0.36, 2.3, -0.3], [s * 0.36, 2.3, 0.02]], 0.05, 0.08, m.platinum, 0.12);
    beam(g, [[s * 0.25, 1.24, -0.6], [s * 0.34, 1.24, -0.3]], 0.05, 0.08, m.platinum);
    // Dip handles and angled chin-up grips.
    pipe(g, [[s * 0.34, 1.24, -0.32], [s * 0.3, 1.24, 0.12]], 0.02, m.frame, 0);
    grip(g, [s * 0.316, 1.24, -0.06], [s * 0.3, 1.24, 0.12], 0.022);
    pipe(g, [[s * 0.06, 2.24, 0.0], [s * 0.36, 2.24, 0.0], [s * 0.58, 2.14, 0.04]], 0.0165, m.rubber, 0.06);
    grip(g, [s * 0.14, 2.24, -0.02], [s * 0.14, 2.24, 0.2], 0.0175);
    // Two-step entry.
    beam(g, [[s * 0.4, 0.05, 0.1], [s * 0.4, 0.05, 0.62]], 0.05, 0.06, m.platinum);
    [[0.24, 0.26], [0.46, 0.06]].forEach(([y, z]) => {
      box(g, [0.17, 0.03, 0.18], [s * 0.4, y, z], m.rubber);
      beam(g, [[s * 0.4, 0.06, z], [s * 0.4, y - 0.02, z]], 0.05, 0.05, m.platinum);
    });
  });
  tube(g, [-0.36, 2.26, 0], [0.36, 2.26, 0], 0.02, m.platinum);
  // Knee platform on its counterbalance arm.
  beam(g, [[0, 0.62, -0.56], [0, 0.72, -0.3], [0, 0.72, 0.1]], 0.07, 0.07, m.frame, 0.1);
  cushion(g, [0.46, 0.085, 0.3], [0, 0.8, 0.0]);
});

const lateralRaise = sized(1.2, 1.1, (g) => {
  tower(g, -0.42, 1.6);
  spine(g, -0.4, 0.44);
  seat(g, 0.14, { back: 'behind', height: 0.62 });
  sides((s) => {
    beam(g, [[s * 0.12, 1.4, -0.4], [s * 0.24, 1.28, -0.2]], 0.05, 0.07, m.platinum);
    const cam = disc(g, 0.085, 0.05, [s * 0.25, 1.24, -0.16], m.trim);
    cam.rotation.y = Math.PI / 2;
    oval(g, [[s * 0.25, 1.24, -0.12], [s * 0.42, 1.18, -0.08], [s * 0.5, 0.94, 0.0], [s * 0.48, 0.92, 0.2]], 0.045, 0.06, m.frame, 0.1);
    const pad = cushion(g, [0.075, 0.13, 0.26], [s * 0.42, 0.97, 0.16], 0, s as 1 | -1);
    pad.rotation.z = s * 0.15;
    grip(g, [s * 0.44, 0.88, 0.3], [s * 0.44, 1.0, 0.34], 0.017);
  });
});
const armMachine = (curl: boolean) => sized(1.1, 1.3, (g) => {
  tower(g, -0.52, 1.5);
  spine(g, -0.5, 0.54);
  seat(g, 0.36, { back: 'none', y: 0.52 });
  beam(g, [[0, 0.06, -0.02], [0, 0.72, 0.02]], 0.075, 0.08, m.platinum);
  cushion(g, [0.52, 0.075, 0.36], [0, 0.88, 0.04], curl ? 0.62 : 0.3);
  sides((s) => {
    beam(g, [[s * 0.05, 0.6, -0.02], [s * 0.34, 0.8, -0.08]], 0.045, 0.06, m.platinum);
    disc(g, 0.1, 0.03, [s * 0.36, 0.84, -0.1], m.trim);
    disc(g, 0.04, 0.06, [s * 0.37, 0.84, -0.1], m.silver);
    oval(g, curl ? [[s * 0.4, 0.84, -0.1], [s * 0.4, 0.7, -0.3], [s * 0.3, 0.68, -0.36]] : [[s * 0.4, 0.84, -0.1], [s * 0.4, 1.12, -0.06], [s * 0.3, 1.2, 0.02]], 0.04, 0.055, m.frame, 0.08);
    if (curl) grip(g, [s * 0.31, 0.685, -0.36], [s * 0.12, 0.7, -0.34], 0.02);
    else grip(g, [s * 0.27, 1.12, 0.03], [s * 0.27, 1.28, 0.01], 0.02);
  });
  if (curl) tube(g, [-0.31, 0.69, -0.36], [0.31, 0.69, -0.36], 0.013, m.silver);
  else cushion(g, [0.3, 0.32, 0.075], [0, 0.82, 0.58], 0.05, 1);
  if (!curl) beam(g, [[0, 0.44, 0.42], [0, 0.46, 0.62], [0, 0.85, 0.63]], 0.05, 0.035, m.platinum, 0.05);
});
const seatedDip = sized(1.1, 1.4, (g) => {
  tower(g, -0.56, 1.55);
  spine(g, -0.54, 0.58);
  seat(g, 0.12, { y: 0.46 });
  sides((s) => beam(g, [[s * 0.2, 1.1, -0.56], [s * 0.36, 1.1, -0.36]], 0.05, 0.08, m.platinum));
  levers(g, [[0.4, 1.1, -0.36], [0.44, 0.94, -0.08], [0.42, 0.72, 0.1], [0.36, 0.7, 0.16]], [[0.34, 0.71, 0.12], [0.31, 0.7, 0.34]]);
  tube(g, [-0.4, 1.1, -0.36], [0.4, 1.1, -0.36], 0.022, m.silver);
  roller(g, 0.44, 0.7, 0.4, 0.05);
  beam(g, [[0.25, 0.42, 0.14], [0.25, 0.7, 0.4]], 0.035, 0.045, m.platinum);
});

const pinMachine = chestPress;

/** Frame of the plate-loaded line: heavy oval tubing in graphite. */
const runner = (g: G, half: number, from: number, to: number) =>
  sides((s) => {
    beam(g, [[s * half, 0.05, from], [s * half, 0.05, to]], 0.075, 0.075, m.frame);
    sides((t) => box(g, [0.085, 0.085, 0.03], [s * half, 0.05, t < 0 ? from : to], m.rubber, 0.008));
  });
const cross = (g: G, half: number, y: number, z: number, mat: THREE.Material = m.frame) => beam(g, [[-half, y, z], [half, y, z]], 0.075, 0.075, mat);

const plateMachine = sized(1.4, 1.9, (g) => {
  // Iso-lateral chest press with a loading pin on each arm.
  runner(g, 0.36, -0.78, 0.74);
  cross(g, 0.36, 0.05, -0.62);
  cross(g, 0.36, 0.05, 0.6);
  beam(g, [[0, 0.05, -0.62], [0, 0.05, 0.6]], 0.075, 0.075, m.frame);
  seat(g, 0.24, { height: 0.72, lean: 0.14 });
  sides((s) => {
    beam(g, [[s * 0.36, 0.06, -0.72], [s * 0.34, 1.52, -0.36], [s * 0.36, 0.06, 0.02]], 0.07, 0.09, m.frame, 0.14);
    disc(g, 0.07, 0.09, [s * 0.35, 1.44, -0.35], m.silver);
    oval(g, [[s * 0.42, 1.44, -0.35], [s * 0.5, 1.24, -0.04], [s * 0.46, 1.0, 0.36], [s * 0.36, 0.98, 0.44]], 0.055, 0.085, m.red, 0.14);
    grip(g, [s * 0.4, 0.985, 0.42], [s * 0.19, 0.98, 0.47], 0.02);
    horn(g, s, 0.52, 1.18, 0.05, 0.19, [0.225, 0.225]);
    horn(g, s, 0.4, 0.46, -0.62, 0.18, [0.225, 0.17]);
  });
  cross(g, 0.34, 1.46, -0.36);
  card(g, [0.0, 1.46, -0.315], 0.1);
});

const tBarRow = sized(1.0, 2.0, (g) => {
  beam(g, [[0, 0.05, -0.84], [0, 0.05, 0.92]], 0.08, 0.08, m.frame);
  foot(g, 0.9, -0.84, m.frame);
  foot(g, 0.76, 0.92, m.frame);
  sides((s) => {
    const board = box(g, [0.26, 0.03, 0.46], [s * 0.2, 0.2, 0.5], m.rubber);
    board.rotation.x = 0.16;
    beam(g, [[s * 0.2, 0.06, 0.62], [s * 0.2, 0.17, 0.6]], 0.05, 0.05, m.frame);
  });
  beam(g, [[-0.3, 0.07, 0.64], [0.3, 0.07, 0.64]], 0.06, 0.06, m.frame);
  // Chest pad on an angled mast.
  beam(g, [[0, 0.06, -0.1], [0, 0.6, -0.02], [0, 1.0, 0.1]], 0.075, 0.09, m.frame, 0.2);
  cushion(g, [0.3, 0.62, 0.09], [0, 1.0, 0.2], -0.5, -1);
  // Lever with its loading pin and handles.
  oval(g, [[0, 0.3, 0.86], [0, 0.5, 0.3], [0, 0.62, -0.46], [0, 0.66, -0.74]], 0.06, 0.09, m.red, 0.2);
  beam(g, [[0, 0.06, 0.88], [0, 0.32, 0.86]], 0.07, 0.07, m.frame);
  disc(g, 0.05, 0.1, [0, 0.3, 0.86], m.silver);
  sides((s) => {
    horn(g, s, 0.04, 0.66, -0.7, 0.24, [0.225, 0.225]);
    pipe(g, [[0, 0.64, -0.32], [s * 0.3, 0.66, -0.3], [s * 0.42, 0.7, -0.22]], 0.017, m.frame, 0.08);
    grip(g, [s * 0.24, 0.655, -0.3], [s * 0.42, 0.7, -0.22], 0.021);
    grip(g, [s * 0.14, 0.64, -0.31], [s * 0.14, 0.74, -0.12], 0.02);
  });
  beam(g, [[0, 0.06, -0.62], [0, 0.56, -0.6]], 0.06, 0.06, m.frame);
});

/** 45-degree sled frame shared by the leg press and hack squat. `rise` is the height at the back. */
function sledFrame(g: G, half: number, low: Vec, high: Vec) {
  sides((s) => {
    tube(g, [s * half, low[1], low[2]], [s * half, high[1], high[2]], 0.024, m.silver);
    beam(g, [[s * (half + 0.1), 0.05, -1.0], [s * (half + 0.1), 0.05, 1.0]], 0.075, 0.075, m.frame);
    beam(g, [[s * (half + 0.1), 0.06, -0.96], [s * half, high[1] + 0.02, high[2] - 0.03]], 0.07, 0.09, m.frame);
    beam(g, [[s * (half + 0.1), 0.06, low[2] - 0.14], [s * half, low[1], low[2]]], 0.06, 0.08, m.frame);
    sides((t) => box(g, [0.085, 0.085, 0.03], [s * (half + 0.1), 0.05, t], m.rubber, 0.008));
  });
  cross(g, half + 0.1, 0.05, -0.92);
  cross(g, half + 0.1, 0.05, 0.86);
  cross(g, half, high[1] + 0.03, high[2] - 0.02);
}
/** Ribbed foot plate. */
function footPlate(g: G, width: number, length: number, position: Vec, tilt: number) {
  const board = new THREE.Group();
  box(board, [width, 0.03, length], [0, 0, 0], m.trim, 0.01);
  box(board, [width * 0.94, 0.012, length * 0.92], [0, 0.018, 0], m.rubber, 0.005);
  const ribs = Math.floor(length / 0.055);
  for (let i = 0; i < ribs; i++) block(board, [width * 0.86, 0.005, 0.01], [0, 0.026, -length * 0.42 + i * 0.055], m.frame);
  board.position.set(...position);
  board.rotation.x = tilt;
  g.add(board);
}
const legPress = sized(1.6, 2.3, (g) => {
  // The user lies back at the +Z end and pushes the carriage up the rails.
  sledFrame(g, 0.4, [0, 0.36, 0.42], [0, 1.42, -0.86]);
  const slope = Math.atan2(1.06, 1.28);
  const on = (t: number): [number, number] => [0.36 + 1.06 * t, 0.42 - 1.28 * t];
  const [py, pz] = on(0.62);
  footPlate(g, 0.78, 0.56, [0, py + 0.12, pz + 0.05], Math.PI / 2 - slope + 0.12);
  sides((s) => {
    const [ay, az] = on(0.52), [by, bz] = on(0.78);
    beam(g, [[s * 0.4, ay, az], [s * 0.4, by, bz]], 0.09, 0.09, m.red);
    horn(g, s, 0.46, on(0.72)[0], on(0.72)[1], 0.27, [0.225, 0.225, 0.225]);
    // Safety stops within reach of the hands.
    pipe(g, [[s * 0.4, 0.42, 0.36], [s * 0.42, 0.56, 0.5], [s * 0.42, 0.56, 0.62]], 0.017, m.frame, 0.06);
    grip(g, [s * 0.42, 0.56, 0.5], [s * 0.42, 0.56, 0.64], 0.021);
  });
  cross(g, 0.4, py - 0.02, pz, m.red);
  beam(g, [[0, 0.06, 0.86], [0, 0.26, 0.5]], 0.08, 0.08, m.frame);
  cushion(g, [0.46, 0.1, 0.42], [0, 0.33, 0.46], -0.16);
  cushion(g, [0.46, 0.1, 0.74], [0, 0.56, 0.9], -0.72);
  cushion(g, [0.3, 0.09, 0.18], [0, 0.86, 1.12], -0.72);
  beam(g, [[0, 0.06, 0.92], [0, 0.6, 1.02]], 0.06, 0.08, m.frame);
});
const seatedLegPress = sized(1.2, 2.0, (g) => {
  tower(g, -0.84, 1.7);
  spine(g, -0.82, 0.88, 0.76);
  footPlate(g, 0.6, 0.62, [0, 0.72, -0.42], Math.PI / 2 - 0.12);
  beam(g, [[0, 0.06, -0.52], [0, 0.72, -0.5]], 0.09, 0.09, m.platinum);
  sides((s) => tube(g, [s * 0.09, 0.2, -0.46], [s * 0.09, 0.2, 0.84], 0.02, m.silver));
  beam(g, [[0, 0.06, 0.82], [0, 0.22, 0.82]], 0.26, 0.05, m.platinum);
  // Seat carriage.
  box(g, [0.32, 0.09, 0.5], [0, 0.24, 0.42], m.frame);
  cushion(g, [0.42, 0.095, 0.42], [0, 0.4, 0.3], -0.12);
  cushion(g, [0.4, 0.78, 0.1], [0, 0.78, 0.66], 0.4, 1);
  beam(g, [[0, 0.28, 0.5], [0, 0.4, 0.66], [0, 1.02, 0.86]], 0.07, 0.06, m.frame, 0.1);
  beam(g, [[0, 0.27, 0.32], [0, 0.35, 0.3]], 0.2, 0.2, m.frame);
  sides((s) => {
    pipe(g, [[s * 0.14, 0.3, 0.36], [s * 0.28, 0.34, 0.36], [s * 0.28, 0.48, 0.3]], 0.017, m.frame, 0.06);
    grip(g, [s * 0.28, 0.44, 0.32], [s * 0.28, 0.5, 0.18], 0.02);
  });
});
const hackSquat = sized(1.5, 2.2, (g) => {
  sledFrame(g, 0.36, [0, 0.3, 0.5], [0, 1.62, -0.84]);
  const slope = Math.atan2(1.32, 1.34);
  const on = (t: number): [number, number] => [0.3 + 1.32 * t, 0.5 - 1.34 * t];
  footPlate(g, 0.72, 0.52, [0, 0.24, 0.66], 0.42);
  beam(g, [[0, 0.06, 0.8], [0, 0.2, 0.68]], 0.3, 0.08, m.frame);
  // Carriage: back pad, shoulder pads, handles and loading pins.
  const [y, z] = on(0.52);
  cushion(g, [0.34, 0.84, 0.09], [0, y + 0.09, z + 0.09], -(Math.PI / 2 - slope), -1);
  cross(g, 0.36, on(0.36)[0], on(0.36)[1], m.red);
  cross(g, 0.36, on(0.72)[0], on(0.72)[1], m.red);
  sides((s) => {
    beam(g, [[s * 0.36, ...on(0.32)], [s * 0.36, ...on(0.8)]], 0.085, 0.085, m.red);
    const pad = cushion(g, [0.14, 0.12, 0.3], [s * 0.16, on(0.8)[0] + 0.2, on(0.8)[1] + 0.16], -(Math.PI / 2 - slope) + 0.1, 1);
    pad.rotation.z = 0;
    beam(g, [[s * 0.16, on(0.76)[0], on(0.76)[1]], [s * 0.16, on(0.8)[0] + 0.24, on(0.8)[1] + 0.1]], 0.05, 0.05, m.red);
    pipe(g, [[s * 0.25, on(0.76)[0] + 0.04, on(0.76)[1]], [s * 0.27, on(0.8)[0] + 0.18, on(0.8)[1] + 0.2], [s * 0.27, on(0.8)[0] + 0.3, on(0.8)[1] + 0.3]], 0.018, m.rubber, 0.08);
    horn(g, s, 0.42, on(0.5)[0], on(0.5)[1], 0.26, [0.225, 0.225]);
    horn(g, s, 0.48, 0.42, -0.86, 0.2, [0.225]);
  });
});
const vSquat = sized(1.5, 2.0, (g) => {
  runner(g, 0.44, -0.9, 0.9);
  cross(g, 0.44, 0.05, -0.8);
  cross(g, 0.44, 0.05, 0.78);
  footPlate(g, 0.76, 0.6, [0, 0.2, -0.4], 0.16);
  beam(g, [[-0.44, 0.1, -0.4], [0.44, 0.1, -0.4]], 0.3, 0.07, m.frame);
  sides((s) => {
    beam(g, [[s * 0.44, 0.06, 0.8], [s * 0.4, 0.72, 0.76]], 0.075, 0.1, m.frame);
    beam(g, [[s * 0.44, 0.06, 0.3], [s * 0.4, 0.7, 0.74]], 0.06, 0.08, m.frame);
    disc(g, 0.065, 0.1, [s * 0.4, 0.7, 0.75], m.silver);
    oval(g, [[s * 0.33, 0.7, 0.75], [s * 0.31, 1.12, 0.1], [s * 0.24, 1.46, -0.3]], 0.06, 0.1, m.red, 0.25);
    cushion(g, [0.14, 0.11, 0.32], [s * 0.16, 1.44, -0.36], 0.35, 1);
    pipe(g, [[s * 0.25, 1.48, -0.32], [s * 0.27, 1.46, -0.52], [s * 0.27, 1.34, -0.6]], 0.018, m.rubber, 0.06);
    horn(g, s, 0.36, 1.16, 0.06, 0.32, [0.225, 0.225]);
    horn(g, s, 0.48, 0.44, 0.76, 0.2, [0.225]);
  });
  cross(g, 0.31, 1.08, 0.16, m.red);
  beam(g, [[0, 1.08, 0.16], [0, 1.3, -0.12]], 0.06, 0.08, m.red);
  cushion(g, [0.32, 0.7, 0.09], [0, 1.16, -0.16], 0.36, 1);
});
const pendulum = sized(1.4, 2.1, (g) => {
  runner(g, 0.46, -0.95, 0.95);
  cross(g, 0.46, 0.05, -0.86);
  cross(g, 0.46, 0.05, 0.84);
  sides((s) => {
    beam(g, [[s * 0.46, 0.06, -0.12], [s * 0.4, 2.0, 0.3], [s * 0.46, 0.06, 0.8]], 0.075, 0.1, m.frame, 0.12);
    disc(g, 0.075, 0.09, [s * 0.38, 1.9, 0.3], m.silver);
    oval(g, [[s * 0.3, 1.9, 0.3], [s * 0.28, 1.2, 0.14], [s * 0.26, 0.86, -0.1]], 0.055, 0.1, m.red, 0.3);
    oval(g, [[s * 0.3, 1.9, 0.3], [s * 0.3, 1.5, 0.66], [s * 0.3, 1.04, 0.78]], 0.05, 0.08, m.red, 0.2);
    horn(g, s, 0.34, 1.04, 0.78, 0.26, [0.225, 0.225]);
    cushion(g, [0.14, 0.11, 0.28], [s * 0.15, 1.52, -0.2], 0.2, 1);
    pipe(g, [[s * 0.26, 1.42, 0.06], [s * 0.3, 1.46, -0.18], [s * 0.3, 1.34, -0.34]], 0.018, m.rubber, 0.08);
  });
  cross(g, 0.38, 1.9, 0.3, m.trim);
  cross(g, 0.3, 1.04, 0.78, m.red);
  cross(g, 0.27, 0.94, -0.04, m.red);
  cushion(g, [0.36, 0.78, 0.1], [0, 1.08, -0.1], 0.16, 1);
  beam(g, [[0, 0.92, -0.02], [0, 1.44, 0.04]], 0.08, 0.05, m.red);
  footPlate(g, 0.72, 0.56, [0, 0.26, -0.62], 0.32);
  beam(g, [[0, 0.06, -0.84], [0, 0.2, -0.66]], 0.4, 0.07, m.frame);
});
const beltSquat = sized(1.5, 1.8, (g) => {
  sides((s) => {
    shell(g, [[-0.6, 0.02], [-0.6, 0.3], [0.44, 0.3], [0.56, 0.18], [0.56, 0.02]], 0.42, s * 0.36, m.frame, false, 0.01);
    footPlate(g, 0.4, 0.96, [s * 0.36, 0.325, -0.1], 0);
    beam(g, [[s * 0.5, 0.3, -0.62], [s * 0.5, 1.02, -0.7], [s * 0.3, 1.14, -0.7]], 0.06, 0.06, m.frame, 0.14);
    grip(g, [s * 0.5, 1.0, -0.68], [s * 0.5, 1.02, -0.42], 0.02);
    horn(g, s, 0.32, 0.5, 0.66, 0.34, [0.225, 0.225]);
  });
  tube(g, [-0.32, 1.14, -0.7], [0.32, 1.14, -0.7], 0.02, m.rubber);
  oval(g, [[0, 0.2, -0.78], [0, 0.34, 0.0], [0, 0.5, 0.68]], 0.07, 0.1, m.red, 0.2);
  cross(g, 0.34, 0.5, 0.66, m.red);
  beam(g, [[-0.4, 0.05, -0.76], [0.4, 0.05, -0.76]], 0.08, 0.075, m.frame);
  // Belt and chain on the lever.
  cable(g, [[0, 0.36, -0.02], [0, 0.62, -0.02]]);
  sides((s) => pipe(g, [[0, 0.62, -0.02], [s * 0.18, 0.8, -0.1], [s * 0.16, 0.82, 0.12], [0, 0.8, 0.16]], 0.022, m.rubber, 0.1));
});

const legExtension = sized(1.1, 1.4, (g) => {
  tower(g, -0.54, 1.55);
  spine(g, -0.52, 0.5);
  seat(g, 0.04, { y: 0.56, lean: 0.2, height: 0.66 });
  sides((s) => {
    grip(g, [s * 0.24, 0.46, -0.08], [s * 0.24, 0.54, 0.12], 0.019);
    beam(g, [[0, 0.42, 0.0], [s * 0.25, 0.44, 0.0]], 0.04, 0.05, m.platinum);
  });
  disc(g, 0.15, 0.03, [0.26, 0.56, 0.24], m.trim);
  disc(g, 0.05, 0.07, [0.27, 0.56, 0.24], m.silver);
  beam(g, [[0.05, 0.42, 0.1], [0.25, 0.52, 0.22]], 0.05, 0.06, m.platinum);
  oval(g, [[0.3, 0.56, 0.24], [0.3, 0.26, 0.4], [0.24, 0.2, 0.42]], 0.045, 0.07, m.frame, 0.08);
  tube(g, [-0.2, 0.2, 0.43], [0.28, 0.2, 0.43], 0.014, m.silver);
  roller(g, 0.38, 0.2, 0.46, 0.065);
});
const legCurlSeated = sized(1.1, 1.5, (g) => {
  tower(g, -0.6, 1.55);
  spine(g, -0.58, 0.58);
  seat(g, -0.02, { y: 0.56, lean: 0.24, height: 0.66 });
  disc(g, 0.15, 0.03, [0.28, 0.56, 0.18], m.trim);
  disc(g, 0.05, 0.07, [0.29, 0.56, 0.18], m.silver);
  beam(g, [[0.05, 0.42, 0.06], [0.26, 0.52, 0.17]], 0.05, 0.06, m.platinum);
  oval(g, [[0.32, 0.56, 0.18], [0.32, 0.6, 0.46], [0.26, 0.6, 0.54]], 0.045, 0.07, m.frame, 0.08);
  roller(g, 0.42, 0.56, 0.56, 0.065);
  // Thigh hold-down.
  beam(g, [[-0.27, 0.4, 0.1], [-0.27, 0.84, 0.16]], 0.05, 0.05, m.platinum);
  beam(g, [[0, 0.4, 0.1], [-0.27, 0.42, 0.1]], 0.05, 0.05, m.platinum);
  tube(g, [-0.28, 0.8, 0.16], [0.18, 0.8, 0.16], 0.014, m.silver);
  roller(g, 0.38, 0.77, 0.17, 0.06);
  sides((s) => grip(g, [s * 0.08, 0.86, 0.17], [s * 0.08, 1.0, 0.13], 0.017));
});
const legCurlProne = sized(1.1, 1.8, (g) => {
  tower(g, -0.74, 1.45);
  spine(g, -0.72, 0.74);
  beam(g, [[0, 0.06, -0.24], [0, 0.56, -0.2]], 0.08, 0.08, m.platinum);
  beam(g, [[0, 0.06, 0.36], [0, 0.6, 0.34]], 0.08, 0.08, m.platinum);
  beam(g, [[0, 0.52, -0.34], [0, 0.62, 0.12], [0, 0.55, 0.5]], 0.07, 0.07, m.platinum, 0.2);
  cushion(g, [0.4, 0.09, 0.66], [0, 0.64, -0.16], -0.18);
  cushion(g, [0.4, 0.09, 0.42], [0, 0.65, 0.36], 0.2);
  sides((s) => {
    pipe(g, [[0, 0.5, -0.36], [s * 0.26, 0.48, -0.36], [s * 0.28, 0.46, -0.22]], 0.017, m.frame, 0.06);
    grip(g, [s * 0.275, 0.475, -0.34], [s * 0.28, 0.45, -0.18], 0.02);
    cushion(g, [0.12, 0.06, 0.24], [s * 0.3, 0.58, -0.24]);
    beam(g, [[0, 0.46, -0.22], [s * 0.3, 0.54, -0.24]], 0.04, 0.04, m.platinum);
  });
  disc(g, 0.14, 0.03, [0.26, 0.56, 0.52], m.trim);
  disc(g, 0.05, 0.07, [0.27, 0.56, 0.52], m.silver);
  beam(g, [[0.03, 0.5, 0.4], [0.25, 0.54, 0.5]], 0.05, 0.06, m.platinum);
  oval(g, [[0.3, 0.56, 0.52], [0.3, 0.64, 0.74], [0.24, 0.68, 0.8]], 0.045, 0.065, m.frame, 0.06);
  roller(g, 0.42, 0.7, 0.8, 0.065);
});
const hipThrust = sized(1.5, 1.7, (g) => {
  runner(g, 0.46, -0.76, 0.76);
  cross(g, 0.46, 0.05, 0.62);
  cross(g, 0.46, 0.05, -0.66);
  footPlate(g, 0.78, 0.4, [0, 0.13, -0.5], 0.2);
  // Pivoting back rest.
  sides((s) => beam(g, [[s * 0.3, 0.06, 0.52], [s * 0.3, 0.36, 0.52]], 0.07, 0.08, m.frame));
  cross(g, 0.34, 0.36, 0.52);
  cushion(g, [0.86, 0.12, 0.34], [0, 0.46, 0.5], 0.18);
  cushion(g, [0.42, 0.1, 0.2], [0, 0.24, 0.12]);
  beam(g, [[0, 0.05, 0.6], [0, 0.18, 0.12]], 0.07, 0.07, m.frame);
  sides((s) => {
    disc(g, 0.065, 0.09, [s * 0.46, 0.32, 0.6], m.silver);
    beam(g, [[s * 0.46, 0.06, 0.6], [s * 0.46, 0.32, 0.6]], 0.07, 0.09, m.frame);
    oval(g, [[s * 0.53, 0.32, 0.6], [s * 0.53, 0.5, 0.2], [s * 0.53, 0.54, -0.14]], 0.05, 0.08, m.red, 0.2);
    horn(g, s, 0.56, 0.54, -0.12, 0.18, [0.225, 0.225]);
    horn(g, s, 0.5, 0.34, -0.66, 0.16, [0.17]);
    beam(g, [[s * 0.46, 0.06, -0.66], [s * 0.46, 0.38, -0.66]], 0.06, 0.07, m.frame);
  });
  tube(g, [-0.54, 0.54, -0.12], [0.54, 0.54, -0.12], 0.02, m.silver);
  roller(g, 0.6, 0.54, -0.12, 0.08);
});
const kickback = sized(1.0, 1.6, (g) => {
  tower(g, -0.66, 1.6);
  spine(g, -0.64, 0.66);
  beam(g, [[0, 0.06, -0.16], [0, 0.84, -0.16], [0, 1.0, -0.12]], 0.08, 0.08, m.platinum, 0.08);
  cushion(g, [0.34, 0.09, 0.46], [0, 1.02, -0.1], 0.35);
  sides((s) => {
    pipe(g, [[0, 0.98, -0.3], [s * 0.2, 1.0, -0.36], [s * 0.22, 1.14, -0.34]], 0.017, m.frame, 0.06);
    grip(g, [s * 0.215, 1.05, -0.35], [s * 0.225, 1.2, -0.33], 0.02);
  });
  footPlate(g, 0.3, 0.42, [-0.2, 0.18, 0.12], 0.08);
  beam(g, [[0, 0.06, 0.12], [-0.2, 0.15, 0.12]], 0.06, 0.05, m.platinum);
  disc(g, 0.15, 0.03, [0.16, 0.82, -0.1], m.trim);
  disc(g, 0.05, 0.07, [0.17, 0.82, -0.1], m.silver);
  oval(g, [[0.21, 0.82, -0.1], [0.21, 0.5, 0.14], [0.2, 0.42, 0.46]], 0.05, 0.08, m.frame, 0.16);
  const board = box(g, [0.2, 0.26, 0.03], [0.2, 0.42, 0.48], m.rubber);
  board.rotation.x = -0.2;
});
const abductor = sized(0.9, 1.6, (g) => {
  tower(g, -0.66, 1.5);
  spine(g, -0.64, 0.4, 0.5);
  seat(g, -0.08, { y: 0.52, lean: 0.24, height: 0.68 });
  box(g, [0.24, 0.12, 0.2], [0, 0.32, 0.18], m.shell, 0.03);
  sides((s) => {
    disc(g, 0.06, 0.03, [s * 0.09, 0.39, 0.18], m.silver).rotation.z = Math.PI / 2;
    oval(g, [[s * 0.09, 0.34, 0.18], [s * 0.24, 0.34, 0.4], [s * 0.36, 0.34, 0.66]], 0.07, 0.05, m.frame, 0.1);
    beam(g, [[s * 0.25, 0.35, 0.42], [s * 0.25, 0.66, 0.42]], 0.045, 0.045, m.frame);
    const pad = cushion(g, [0.085, 0.24, 0.3], [s * 0.18, 0.66, 0.42], 0, s as 1 | -1);
    pad.rotation.y = s * 0.5;
    box(g, [0.12, 0.022, 0.24], [s * 0.36, 0.2, 0.66], m.rubber);
    beam(g, [[s * 0.36, 0.34, 0.66], [s * 0.36, 0.2, 0.66]], 0.04, 0.04, m.frame);
    pipe(g, [[s * 0.1, 0.42, -0.04], [s * 0.26, 0.44, -0.04], [s * 0.26, 0.6, 0.04]], 0.016, m.frame, 0.06);
    grip(g, [s * 0.26, 0.54, 0.01], [s * 0.26, 0.66, 0.07], 0.019);
  });
});
const calfStand = sized(1.0, 1.4, (g) => {
  tower(g, -0.56, 2.0);
  spine(g, -0.54, 0.56);
  footPlate(g, 0.56, 0.2, [0, 0.2, 0.12], 0);
  box(g, [0.5, 0.13, 0.16], [0, 0.12, 0.12], m.platinum);
  sides((s) => tube(g, [s * 0.08, 0.7, -0.44], [s * 0.08, 1.9, -0.44], 0.018, m.silver));
  box(g, [0.26, 0.18, 0.09], [0, 1.5, -0.43], m.frame);
  oval(g, [[0, 1.5, -0.42], [0, 1.54, -0.12]], 0.08, 0.1, m.frame);
  beam(g, [[-0.2, 1.56, -0.08], [0.2, 1.56, -0.08]], 0.08, 0.05, m.frame);
  sides((s) => {
    cushion(g, [0.15, 0.11, 0.34], [s * 0.17, 1.56, 0.06], 0.08, 1);
    pipe(g, [[s * 0.24, 1.55, -0.06], [s * 0.3, 1.5, 0.12], [s * 0.3, 1.38, 0.26]], 0.017, m.frame, 0.08);
    grip(g, [s * 0.3, 1.46, 0.17], [s * 0.3, 1.36, 0.28], 0.02);
  });
});
const calfSeated = sized(0.8, 1.5, (g) => {
  beam(g, [[0, 0.05, -0.66], [0, 0.05, 0.66]], 0.075, 0.075, m.frame);
  foot(g, 0.7, -0.64, m.frame);
  foot(g, 0.6, 0.64, m.frame);
  beam(g, [[0, 0.06, 0.4], [0, 0.42, 0.4]], 0.075, 0.08, m.frame);
  cushion(g, [0.36, 0.09, 0.34], [0, 0.5, 0.4]);
  footPlate(g, 0.52, 0.16, [0, 0.2, -0.16], -0.2);
  box(g, [0.44, 0.12, 0.12], [0, 0.12, -0.16], m.frame);
  beam(g, [[0, 0.06, -0.6], [0, 0.52, -0.5]], 0.07, 0.08, m.frame);
  disc(g, 0.05, 0.1, [0, 0.54, -0.5], m.silver);
  oval(g, [[0, 0.56, -0.5], [0, 0.78, -0.2], [0, 0.78, 0.12]], 0.06, 0.085, m.red, 0.16);
  sides((s) => {
    cushion(g, [0.22, 0.1, 0.2], [s * 0.13, 0.72, 0.1], 0, 1);
    grip(g, [s * 0.1, 0.8, -0.02], [s * 0.1, 0.98, -0.06], 0.019);
    horn(g, s, 0.05, 0.72, -0.3, 0.22, [0.19, 0.19]);
  });
  beam(g, [[-0.22, 0.79, 0.1], [0.22, 0.79, 0.1]], 0.08, 0.04, m.red);
  beam(g, [[-0.1, 0.8, -0.02], [0.1, 0.8, -0.02]], 0.03, 0.03, m.red);
});

const abCrunch = sized(1.1, 1.3, (g) => {
  tower(g, -0.52, 1.72);
  spine(g, -0.5, 0.54);
  seat(g, 0.06, { height: 0.5 });
  sides((s) => {
    beam(g, [[s * 0.2, 1.1, -0.5], [s * 0.34, 1.08, -0.16]], 0.05, 0.07, m.platinum);
    disc(g, 0.08, 0.05, [s * 0.36, 1.08, -0.15], m.trim);
    oval(g, [[s * 0.4, 1.08, -0.15], [s * 0.4, 1.46, -0.08], [s * 0.26, 1.52, 0.02]], 0.045, 0.07, m.frame, 0.12);
    grip(g, [s * 0.17, 1.5, 0.02], [s * 0.17, 1.34, 0.12], 0.019);
    cushion(g, [0.13, 0.26, 0.07], [s * 0.1, 1.34, 0.06], -0.2, -1);
  });
  tube(g, [-0.27, 1.51, 0.02], [0.27, 1.51, 0.02], 0.02, m.frame);
  beam(g, [[0, 0.06, 0.42], [0, 0.3, 0.46]], 0.05, 0.05, m.platinum);
  roller(g, 0.42, 0.3, 0.46, 0.055);
  roller(g, 0.42, 0.14, 0.38, 0.045);
});
const rotary = sized(1.1, 1.3, (g) => {
  tower(g, -0.52, 1.6);
  spine(g, -0.5, 0.54);
  beam(g, [[0, 0.06, 0.16], [0, 0.32, 0.16]], 0.1, 0.1, m.platinum);
  disc(g, 0.18, 0.04, [0, 0.36, 0.16], m.trim).rotation.z = Math.PI / 2;
  cushion(g, [0.38, 0.09, 0.38], [0, 0.46, 0.16]);
  beam(g, [[0, 0.3, 0.2], [0, 0.34, 0.5], [0, 1.0, 0.52]], 0.06, 0.06, m.platinum, 0.08);
  cushion(g, [0.28, 0.44, 0.085], [0, 0.98, 0.45], 0, 1);
  sides((s) => {
    oval(g, [[0, 1.02, 0.52], [s * 0.3, 1.06, 0.46], [s * 0.32, 1.06, 0.26]], 0.05, 0.05, m.frame, 0.12);
    cushion(g, [0.07, 0.16, 0.2], [s * 0.3, 1.06, 0.26], 0, s as 1 | -1);
    grip(g, [s * 0.2, 1.0, 0.4], [s * 0.2, 1.18, 0.4], 0.019);
    cushion(g, [0.07, 0.13, 0.22], [s * 0.2, 0.58, 0.34], 0, s as 1 | -1);
  });
  box(g, [0.4, 0.025, 0.2], [0, 0.18, 0.46], m.rubber);
});
const backExtension = sized(1.1, 1.4, (g) => {
  tower(g, -0.56, 1.55);
  spine(g, -0.54, 0.58);
  seat(g, 0.08, { back: 'none', y: 0.54 });
  cushion(g, [0.32, 0.2, 0.08], [0, 0.72, -0.12], 0.1, -1);
  sides((s) => {
    disc(g, 0.11, 0.035, [s * 0.3, 0.68, -0.06], m.trim);
    oval(g, [[s * 0.34, 0.68, -0.06], [s * 0.34, 1.0, -0.14], [s * 0.28, 1.12, -0.18]], 0.045, 0.07, m.frame, 0.08);
    beam(g, [[0, 0.42, 0.02], [s * 0.3, 0.62, -0.05]], 0.045, 0.06, m.platinum);
    beam(g, [[0, 0.44, 0.1], [s * 0.27, 0.5, 0.12]], 0.035, 0.045, m.platinum);
    grip(g, [s * 0.27, 0.48, 0.12], [s * 0.27, 0.66, 0.18], 0.019);
  });
  tube(g, [-0.3, 1.12, -0.18], [0.3, 1.12, -0.18], 0.016, m.silver);
  roller(g, 0.46, 1.12, -0.16, 0.075);
  footPlate(g, 0.5, 0.24, [0, 0.24, 0.5], 0.7);
  beam(g, [[0, 0.06, 0.52], [0, 0.22, 0.52]], 0.06, 0.06, m.platinum);
});

const romanChair = sized(0.8, 1.3, (g) => {
  beam(g, [[0, 0.05, -0.54], [0, 0.05, 0.56]], 0.075, 0.075, m.frame);
  foot(g, 0.7, -0.52, m.frame);
  foot(g, 0.64, 0.56, m.frame);
  beam(g, [[0, 0.06, 0.4], [0, 0.42, 0.18], [0, 0.82, -0.1]], 0.075, 0.09, m.frame, 0.1);
  beam(g, [[0, 0.06, -0.3], [0, 0.6, 0.02]], 0.06, 0.07, m.frame);
  beam(g, [[0, 0.7, -0.02], [0, 0.9, -0.16]], 0.055, 0.06, m.silver);
  knob(g, 0.038, 0.7, -0.01);
  beam(g, [[-0.16, 0.9, -0.17], [0.16, 0.9, -0.17]], 0.06, 0.04, m.frame);
  sides((s) => {
    cushion(g, [0.2, 0.09, 0.34], [s * 0.13, 0.95, -0.12], 0.72);
    pipe(g, [[s * 0.1, 0.72, -0.06], [s * 0.3, 0.72, -0.1], [s * 0.32, 0.86, -0.28]], 0.017, m.frame, 0.08);
    grip(g, [s * 0.313, 0.8, -0.2], [s * 0.32, 0.88, -0.31], 0.02);
  });
  footPlate(g, 0.42, 0.3, [0, 0.24, 0.42], 0.75);
  beam(g, [[0, 0.3, 0.26], [0, 0.46, 0.36]], 0.05, 0.05, m.frame);
  roller(g, 0.44, 0.46, 0.35, 0.055);
});
const captainChair = sized(0.8, 1.2, (g) => {
  sides((s) => {
    beam(g, [[s * 0.33, 0.05, 0.54], [s * 0.33, 0.05, -0.42], [s * 0.31, 1.3, -0.3], [s * 0.28, 2.18, -0.24]], 0.06, 0.08, m.frame, 0.12);
    box(g, [0.07, 0.085, 0.03], [s * 0.33, 0.05, 0.55], m.rubber, 0.008);
    beam(g, [[s * 0.31, 1.1, -0.31], [s * 0.3, 1.1, 0.2]], 0.05, 0.06, m.frame);
    cushion(g, [0.13, 0.07, 0.36], [s * 0.3, 1.17, -0.04]);
    grip(g, [s * 0.3, 1.12, 0.19], [s * 0.3, 1.32, 0.22], 0.021);
    grip(g, [s * 0.3, 0.86, -0.1], [s * 0.3, 0.86, 0.24], 0.021);
    beam(g, [[s * 0.32, 0.86, -0.34], [s * 0.3, 0.86, -0.08]], 0.04, 0.05, m.frame);
    box(g, [0.15, 0.03, 0.16], [s * 0.33, 0.32, 0.26], m.rubber);
    beam(g, [[s * 0.33, 0.06, 0.26], [s * 0.33, 0.31, 0.26]], 0.05, 0.05, m.frame);
    pipe(g, [[0, 2.2, -0.2], [s * 0.26, 2.2, -0.14], [s * 0.38, 2.1, 0.04]], 0.0165, m.rubber, 0.08);
  });
  cross(g, 0.33, 0.05, -0.42);
  cross(g, 0.31, 1.08, -0.32);
  cross(g, 0.28, 2.16, -0.24);
  cushion(g, [0.3, 0.72, 0.085], [0, 1.4, -0.22], 0, -1);
  beam(g, [[0, 1.08, -0.32], [0, 1.74, -0.28]], 0.06, 0.05, m.frame);
});

export const strengthModels: Record<string, Builder> = {
  'Machine Pin': pinMachine,
  'Plate Load': plateMachine,
  'Chest Press': chestPress,
  'Incline Press': inclinePress,
  'Pec Deck': pecDeck,
  'Lat Pulldown': latPulldown,
  'Seated Row': seatedRow,
  'Row Machine': rowMachine,
  'T-Bar Row': tBarRow,
  Pullover: pullover,
  'Assisted Chin Dip': assisted,
  'Shoulder Press': shoulderPress,
  'Lateral Raise': lateralRaise,
  'Biceps Curl': armMachine(true),
  'Triceps Extension': armMachine(false),
  'Seated Dip': seatedDip,
  'Leg Press': legPress,
  'Seated Leg Press': seatedLegPress,
  'Hack Squat': hackSquat,
  'Pendulum Squat': pendulum,
  'V Squat': vSquat,
  'Belt Squat': beltSquat,
  'Leg Extension': legExtension,
  'Leg Curl Seated': legCurlSeated,
  'Leg Curl Prone': legCurlProne,
  'Hip Thrust': hipThrust,
  'Glute Kickback': kickback,
  'Hip Abductor': abductor,
  'Calf Raise': calfStand,
  'Seated Calf': calfSeated,
  'Ab Crunch': abCrunch,
  'Rotary Torso': rotary,
  'Back Extension': backExtension,
  'Roman Chair': romanChair,
  'Captain Chair': captainChair,
};
