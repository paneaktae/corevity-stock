import {
  add, beam, block, box, cable, cranks, cushion, cutout, disc, display, foot, grip, material, materials as m, oval, pipe, post, pulley, ring,
  saddle, shell, sides, sized, tube, turned, type Builder,
} from './parts';
import * as THREE from 'three';

/** Cardio machines, drawn at the size of common commercial models. The user faces -Z. */

const treadmill = sized(0.9, 2.1, (g) => {
  // Running deck: side rails with a ribbed step, belt over rollers, rear end caps.
  sides((s) => {
    shell(g, [[-0.95, 0.07], [0.98, 0.05], [1.03, 0.09], [1.02, 0.17], [0.96, 0.2], [-0.95, 0.23]], 0.13, s * 0.375, m.shell, false, 0.016);
    for (let i = 0; i < 44; i++) block(g, [0.085, 0.006, 0.012], [s * 0.372, 0.2255 - i * 0.00052, -0.5 + i * 0.033], m.trim);
    block(g, [0.004, 0.035, 1.5], [s * 0.4415, 0.125, 0.12], m.silver);
    sides((t) => post(g, 0.035, 0.05, [s * 0.36, 0.025, t * 0.88], m.rubber));
  });
  shell(g, [[-0.66, 0.1], [0.97, 0.08], [1.005, 0.1], [1.015, 0.14], [1.0, 0.178], [0.965, 0.192], [-0.66, 0.217]], 0.6, 0, m.rubber, false, 0.004);
  [-0.35, 0.66].forEach((z) => [-0.055, 0, 0.055].forEach((x, i) => block(g, [i === 1 ? 0.05 : 0.02, 0.003, 0.028], [x, 0.2045 - z * 0.0155 + 0.0045, z], m.trim)));
  // Motor cover.
  shell(g, [[-1.0, 0.08], [-1.02, 0.2], [-0.97, 0.31], [-0.84, 0.335], [-0.68, 0.29], [-0.56, 0.232], [-0.56, 0.1]], 0.84, 0, m.shell, true, 0.03);
  box(g, [0.24, 0.008, 0.05], [0, 0.325, -0.79], m.trim);
  // Uprights lean back towards the runner and carry the arm rests.
  sides((s) => {
    beam(g, [[s * 0.405, 0.1, -0.9], [s * 0.405, 0.6, -0.78], [s * 0.405, 1.06, -0.64]], 0.055, 0.15, m.platinum, 0.3);
    oval(g, [[s * 0.4, 1.09, -0.86], [s * 0.4, 1.09, -0.3], [s * 0.4, 1.07, -0.12]], 0.075, 0.085, m.shell, 0.1);
    tube(g, [s * 0.35, 1.085, -0.5], [s * 0.35, 1.085, -0.3], 0.018, m.silver);
    // Cup holders.
    turned(g, [[0.045, -0.05], [0.05, -0.05], [0.05, 0.05], [0.045, 0.05]], [s * 0.27, 1.1, -0.72], m.rubber).rotation.z = Math.PI / 2;
  });
  shell(g, [[-0.93, 1.06], [-0.9, 1.14], [-0.74, 1.13], [-0.58, 1.09], [-0.58, 1.05], [-0.75, 1.03]], 0.78, 0, m.shell, true, 0.02);
  // Front sensor bar and emergency stop.
  pipe(g, [[-0.3, 1.075, -0.6], [-0.26, 1.09, -0.48], [0.26, 1.09, -0.48], [0.3, 1.075, -0.6]], 0.02, m.silver, 0.08);
  box(g, [0.07, 0.03, 0.05], [0, 1.115, -0.6], m.red);
  beam(g, [[0, 1.08, -0.85], [0, 1.32, -0.9]], 0.2, 0.05, m.shell);
  display(g, 0.6, [0, 1.4, -0.85], 'touch', -0.38);
});

/** Height of a curved running surface along its length (t from -1 at the front to 1 at the back). */
const curve = (t: number) => 0.2 + 0.24 * (t < 0 ? 1.05 : 0.55) * t * t;
const skillMill = sized(0.9, 1.9, (g) => {
  for (let i = 0; i < 46; i++) {
    const t = -1 + (i + 0.5) / 23;
    const slat = block(g, [0.52, 0.018, 0.031], [0, curve(t) - 0.005, t * 0.78], m.rubber);
    slat.rotation.x = -Math.atan((curve(t + 0.01) - curve(t - 0.01)) / 0.0156);
  }
  const top: [number, number][] = [], bottom: [number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const t = -1 + i / 8;
    top.push([t * 0.84, curve(t) + 0.035]);
    bottom.unshift([t * 0.86, curve(t) - 0.12]);
  }
  sides((s) => {
    shell(g, [...top, ...bottom], 0.1, s * 0.33, m.shell, false, 0.02);
    for (let i = 0; i < 30; i++) {
      const t = -0.8 + i * 0.053;
      block(g, [0.06, 0.005, 0.012], [s * 0.33, curve(t) + 0.049, t * 0.84], m.trim);
    }
    // Continuous hand rail arching from the front foot to the back.
    pipe(g, [[s * 0.4, 0.06, -0.72], [s * 0.4, 0.95, -0.78], [s * 0.4, 1.16, -0.62], [s * 0.4, 1.02, 0.02], [s * 0.4, 0.86, 0.22], [s * 0.4, 0.2, 0.42]], 0.026, m.frame, 0.28);
    tube(g, [s * 0.4, 1.128, -0.5], [s * 0.4, 1.045, -0.1], 0.031, m.rubber);
  });
  foot(g, 0.84, -0.72, m.frame);
  foot(g, 0.84, 0.72, m.frame);
  sides((s) => sides((t) => beam(g, [[s * 0.33, 0.06, t * 0.72], [s * 0.33, curve(t * 0.86) - 0.03, t * 0.72]], 0.05, 0.08, m.frame)));
  pipe(g, [[-0.4, 1.1, -0.72], [0, 1.16, -0.8], [0.4, 1.1, -0.72]], 0.026, m.frame, 0.2);
  tube(g, [0, 1.14, -0.76], [0, 1.27, -0.8], 0.022, m.frame);
  display(g, 0.3, [0, 1.33, -0.78], 'led');
});

const climbMill = sized(0.9, 1.6, (g) => {
  const step = (i: number): [number, number] => [0.52 - i * 0.215, 0.33 + i * 0.2];
  for (let i = 0; i < 5; i++) {
    const [z, y] = step(i);
    box(g, [0.56, 0.035, 0.235], [0, y, z], m.rubber, 0.01);
    block(g, [0.54, 0.016, 0.012], [0, y + 0.006, z + 0.118], m.yellow);
    for (let k = 0; k < 6; k++) block(g, [0.52, 0.004, 0.008], [0, y + 0.0195, z - 0.07 + k * 0.03], m.trim);
    block(g, [0.55, 0.17, 0.014], [0, y - 0.1, z + 0.09], m.trim);
  }
  // Body panels follow the pitch of the stairs.
  sides((s) => {
    shell(g, [[0.72, 0.03], [0.74, 0.3], [0.62, 0.44], [-0.32, 1.32], [-0.5, 1.42], [-0.7, 1.4], [-0.74, 1.2], [-0.74, 0.03]], 0.09, s * 0.34, m.shell, false, 0.022);
    shell(g, [[0.56, 0.16], [0.56, 0.28], [-0.38, 1.16], [-0.6, 1.2], [-0.6, 0.16]], 0.02, s * 0.388, m.trim, false, 0.006);
    pipe(g, [[s * 0.36, 0.3, 0.66], [s * 0.4, 1.02, 0.66], [s * 0.4, 1.3, 0.48], [s * 0.38, 1.92, -0.3], [s * 0.34, 1.98, -0.52], [s * 0.3, 1.38, -0.6]], 0.021, m.silver, 0.22);
    pipe(g, [[s * 0.34, 1.62, -0.52], [s * 0.36, 1.62, -0.12], [s * 0.36, 1.26, -0.02]], 0.02, m.rubber, 0.1);
  });
  box(g, [0.62, 1.34, 0.2], [0, 0.72, -0.62], m.shell, 0.03);
  box(g, [0.6, 0.2, 0.3], [0, 0.13, 0.56], m.shell, 0.03);
  beam(g, [[0, 1.35, -0.6], [0, 1.82, -0.62]], 0.24, 0.07, m.shell);
  shell(g, [[-0.72, 1.7], [-0.7, 1.78], [-0.5, 1.72], [-0.44, 1.66], [-0.6, 1.62]], 0.62, 0, m.shell, true, 0.02);
  display(g, 0.54, [0, 1.95, -0.58], 'touch');
  foot(g, 0.84, -0.6, m.frame);
  foot(g, 0.84, 0.66, m.frame);
});

const verticalClimber = sized(0.8, 1.3, (g) => {
  foot(g, 0.76, -0.52, m.frame);
  foot(g, 0.62, 0.54, m.frame);
  beam(g, [[0, 0.055, -0.52], [0, 0.055, 0.54]], 0.09, 0.06, m.frame);
  beam(g, [[0, 0.07, 0.22], [0, 2.25, -0.42]], 0.12, 0.16, m.shell);
  beam(g, [[0, 0.08, -0.5], [0, 1.2, -0.12]], 0.05, 0.08, m.platinum);
  sides((s) => {
    const lift = s > 0 ? 0.24 : 0;
    const on = (y: number): number => 0.22 - ((y - 0.07) / 2.18) * 0.64;
    tube(g, [s * 0.09, 0.2, on(0.2) + 0.075], [s * 0.09, 2.15, on(2.15) + 0.075], 0.014, m.silver);
    // Carriage: pedal and hand grip travel together.
    beam(g, [[s * 0.09, 0.42 + lift, on(0.42 + lift) + 0.1], [s * 0.09, 1.72 + lift, on(1.72 + lift) + 0.1]], 0.035, 0.05, m.trim);
    box(g, [0.16, 0.035, 0.3], [s * 0.2, 0.42 + lift, on(0.42 + lift) + 0.14], m.rubber);
    tube(g, [s * 0.09, 1.66 + lift, on(1.66 + lift) + 0.1], [s * 0.2, 1.66 + lift, on(1.66 + lift) + 0.12], 0.016, m.silver);
    grip(g, [s * 0.2, 1.6 + lift, on(1.6 + lift) + 0.13], [s * 0.25, 1.82 + lift, on(1.82 + lift) + 0.18], 0.02);
    pipe(g, [[s * 0.08, 1.35, -0.12], [s * 0.3, 1.38, 0.0], [s * 0.3, 1.3, 0.24]], 0.018, m.silver, 0.1);
  });
  disc(g, 0.17, 0.09, [0, 0.42, -0.24], m.trim);
  beam(g, [[0, 0.72, 0.06], [0, 0.72, 0.3]], 0.05, 0.05, m.trim);
  tube(g, [0, 0.72, 0.28], [0, 0.88, 0.28], 0.02, m.silver);
  saddle(g, 0.94, 0.28);
  display(g, 0.28, [0, 1.98, -0.2], 'led');
});

const elliptical = sized(0.75, 2.0, (g) => {
  // Drive housing at the front, roller track behind.
  shell(g, [[-0.86, 0.1], [-0.92, 0.42], [-0.84, 0.78], [-0.6, 0.92], [-0.34, 0.78], [-0.24, 0.42], [-0.3, 0.1], [-0.6, 0.06]], 0.2, 0, m.shell, true, 0.04);
  sides((s) => {
    disc(g, 0.27, 0.026, [s * 0.112, 0.47, -0.58], m.trim);
    disc(g, 0.09, 0.05, [s * 0.12, 0.47, -0.58], m.shell);
  });
  beam(g, [[0, 0.075, -0.86], [0, 0.075, 0.9]], 0.11, 0.075, m.frame);
  foot(g, 0.7, -0.84, m.frame);
  foot(g, 0.7, 0.86, m.frame);
  sides((s) => {
    const x = s * 0.2, up = s > 0 ? 0.12 : -0.08;
    beam(g, [[x, 0.13, 0.2], [x, 0.24, 0.84]], 0.045, 0.05, m.silver);
    beam(g, [[x, 0.13, 0.22], [0, 0.09, 0.2]], 0.05, 0.05, m.frame);
    beam(g, [[x, 0.23, 0.82], [x, 0.06, 0.86]], 0.05, 0.05, m.frame);
    // Crank, pedal bar and moulded foot plate.
    beam(g, [[s * 0.13, 0.47, -0.58], [s * 0.14, 0.47 + up * 1.5, -0.58 - s * 0.14]], 0.022, 0.05, m.silver);
    beam(g, [[x, 0.47 + up * 1.5, -0.58 - s * 0.14], [x, 0.36 + up * 0.7, 0.12], [x, 0.24, 0.52 - s * 0.06]], 0.045, 0.075, m.platinum, 0.2);
    disc(g, 0.045, 0.04, [x, 0.245, 0.52 - s * 0.06], m.rubber);
    const pedal = new THREE.Group();
    box(pedal, [0.17, 0.035, 0.42], [0, 0, 0], m.rubber, 0.015);
    sides((t) => box(pedal, [0.014, 0.06, 0.4], [t * 0.085, 0.022, 0], m.shell, 0.006));
    box(pedal, [0.17, 0.08, 0.02], [0, 0.03, -0.2], m.shell, 0.008);
    for (let i = 0; i < 9; i++) block(pedal, [0.13, 0.005, 0.012], [0, 0.0195, -0.15 + i * 0.038], m.trim);
    pedal.position.set(x + s * 0.03, 0.42 + up * 0.8, 0.06 - s * 0.06);
    pedal.rotation.x = 0.1;
    g.add(pedal);
    // Swinging arm with its long curved grip.
    const swing = s * 0.1;
    beam(g, [[x, 0.4 + up * 0.8, -0.18 - s * 0.05], [s * 0.27, 0.95, -0.56]], 0.03, 0.06, m.platinum);
    disc(g, 0.045, 0.05, [s * 0.24, 0.95, -0.56], m.trim);
    tube(g, [s * 0.08, 0.95, -0.56], [s * 0.27, 0.95, -0.56], 0.022, m.silver);
    pipe(g, [[s * 0.28, 0.95, -0.56], [s * 0.3, 1.25, -0.5 + swing * 0.4], [s * 0.32, 1.48, -0.34 + swing], [s * 0.28, 1.68, -0.42 + swing]], 0.02, m.silver, 0.2);
    pipe(g, [[s * 0.306, 1.32, -0.455 + swing * 0.6], [s * 0.32, 1.48, -0.34 + swing], [s * 0.281, 1.67, -0.416 + swing]], 0.026, m.rubber, 0.2);
    // Fixed grips with pulse sensors.
    pipe(g, [[s * 0.05, 1.14, -0.62], [s * 0.17, 1.17, -0.55], [s * 0.19, 1.2, -0.3]], 0.018, m.rubber, 0.08);
    tube(g, [s * 0.185, 1.19, -0.42], [s * 0.189, 1.198, -0.32], 0.021, m.silver);
  });
  oval(g, [[0, 0.8, -0.66], [0, 1.3, -0.72]], 0.13, 0.09, m.shell);
  shell(g, [[-0.8, 1.2], [-0.78, 1.28], [-0.62, 1.24], [-0.56, 1.18], [-0.66, 1.14]], 0.34, 0, m.shell, true, 0.02);
  display(g, 0.48, [0, 1.44, -0.72], 'touch');
});

const arcTrainer = sized(0.85, 1.9, (g) => {
  shell(g, [[-0.8, 0.08], [-0.86, 0.5], [-0.78, 0.98], [-0.52, 1.02], [-0.32, 0.72], [-0.12, 0.42], [-0.1, 0.1]], 0.24, 0, m.shell, true, 0.04);
  shell(g, [[-0.72, 0.24], [-0.74, 0.8], [-0.56, 0.86], [-0.36, 0.52], [-0.3, 0.24]], 0.26, 0, m.trim, true, 0.02);
  beam(g, [[0, 0.075, -0.82], [0, 0.075, 0.82]], 0.13, 0.08, m.frame);
  foot(g, 0.8, -0.78, m.frame);
  foot(g, 0.8, 0.8, m.frame);
  sides((s) => {
    const up = s > 0 ? 0.16 : 0;
    // Pedal hangs from an overhead link and follows an arc.
    beam(g, [[s * 0.17, 0.86, -0.46], [s * 0.2, 0.5 + up, 0.02 - up * 0.4], [s * 0.2, 0.3 + up, 0.12 - up * 0.4]], 0.04, 0.08, m.platinum, 0.16);
    beam(g, [[s * 0.2, 0.3 + up, 0.1 - up * 0.4], [s * 0.2, 0.28 + up, 0.5 - up * 0.4]], 0.05, 0.05, m.platinum);
    box(g, [0.17, 0.035, 0.38], [s * 0.21, 0.33 + up, 0.32 - up * 0.4], m.rubber, 0.015);
    sides((t) => box(g, [0.014, 0.07, 0.38], [s * 0.21 + t * 0.085, 0.35 + up, 0.32 - up * 0.4], m.shell, 0.006));
    disc(g, 0.055, 0.06, [s * 0.16, 0.86, -0.46], m.silver);
    pipe(g, [[s * 0.2, 0.86, -0.46], [s * 0.3, 1.1, -0.5], [s * 0.32, 1.5, -0.24 + s * 0.1], [s * 0.28, 1.72, -0.32 + s * 0.1]], 0.02, m.silver, 0.2);
    pipe(g, [[s * 0.315, 1.34, -0.35 + s * 0.06], [s * 0.32, 1.5, -0.24 + s * 0.1], [s * 0.281, 1.71, -0.316 + s * 0.1]], 0.026, m.rubber, 0.16);
    pipe(g, [[s * 0.06, 1.14, -0.64], [s * 0.2, 1.16, -0.58], [s * 0.22, 1.18, -0.3]], 0.018, m.rubber, 0.08);
    // Step-up rail at the back.
    pipe(g, [[s * 0.38, 0.06, 0.78], [s * 0.38, 0.86, 0.6], [s * 0.38, 0.92, 0.3], [s * 0.38, 0.1, 0.2]], 0.019, m.silver, 0.16);
  });
  oval(g, [[0, 0.9, -0.68], [0, 1.36, -0.72]], 0.14, 0.09, m.shell);
  display(g, 0.5, [0, 1.48, -0.72], 'touch');
});

const recumbentBike = sized(0.7, 1.7, (g) => {
  shell(g, [[-0.76, 0.1], [-0.8, 0.4], [-0.68, 0.7], [-0.46, 0.74], [-0.24, 0.52], [-0.1, 0.26], [-0.12, 0.1]], 0.18, 0, m.shell, true, 0.04);
  sides((s) => disc(g, 0.16, 0.02, [s * 0.098, 0.43, -0.5], m.trim));
  cranks(g, 0.11, 0.43, -0.5, 0.17, 0.25);
  beam(g, [[0, 0.1, -0.72], [0, 0.1, 0.02], [0, 0.26, 0.2], [0, 0.32, 0.72]], 0.12, 0.09, m.frame, 0.16);
  foot(g, 0.6, -0.7, m.frame);
  foot(g, 0.66, 0.68, m.frame);
  beam(g, [[0, 0.06, 0.68], [0, 0.3, 0.66]], 0.1, 0.07, m.frame);
  // Seat carriage slides on the rear rail.
  box(g, [0.2, 0.07, 0.32], [0, 0.39, 0.4], m.trim);
  cutout(g, [[-0.2, -0.2], [0, -0.23], [0.2, -0.2], [0.23, 0.05], [0.2, 0.2], [-0.2, 0.2], [-0.23, 0.05]], 0.09, [0, 0.47, 0.36], m.pad, true, 0.03);
  const back = cutout(g, [[-0.2, -0.24], [0, -0.27], [0.2, -0.24], [0.22, 0], [0.17, 0.27], [0, 0.3], [-0.17, 0.27], [-0.22, 0]], 0.08, [0, 0.83, 0.64], m.pad, true, 0.03);
  back.rotation.x = Math.PI / 2 - 0.22 + Math.PI;
  beam(g, [[0, 0.42, 0.5], [0, 0.56, 0.62], [0, 0.98, 0.72]], 0.08, 0.035, m.frame, 0.1);
  sides((s) => {
    pipe(g, [[s * 0.08, 0.42, 0.46], [s * 0.28, 0.42, 0.44], [s * 0.29, 0.66, 0.36], [s * 0.29, 0.68, 0.14]], 0.018, m.silver, 0.1);
    tube(g, [s * 0.29, 0.675, 0.28], [s * 0.29, 0.68, 0.13], 0.024, m.rubber);
    pipe(g, [[0, 1.0, -0.56], [s * 0.22, 1.02, -0.52], [s * 0.24, 1.06, -0.38]], 0.017, m.rubber, 0.08);
  });
  oval(g, [[0, 0.62, -0.62], [0, 1.1, -0.58]], 0.1, 0.07, m.shell);
  display(g, 0.46, [0, 1.2, -0.56], 'touch', -0.28);
});

const uprightBike = sized(0.6, 1.1, (g) => {
  shell(g, [[-0.44, 0.1], [-0.48, 0.4], [-0.38, 0.66], [-0.16, 0.7], [0.08, 0.54], [0.18, 0.3], [0.14, 0.1]], 0.17, 0, m.shell, true, 0.04);
  sides((s) => disc(g, 0.15, 0.02, [s * 0.094, 0.36, -0.06], m.trim));
  cranks(g, 0.105, 0.36, -0.06, 0.17, 1.0);
  beam(g, [[0, 0.075, -0.44], [0, 0.075, 0.44]], 0.11, 0.075, m.frame);
  foot(g, 0.54, -0.44, m.frame);
  foot(g, 0.56, 0.44, m.frame);
  oval(g, [[0, 0.3, 0.1], [0, 0.72, 0.22]], 0.08, 0.13, m.shell);
  oval(g, [[0, 0.7, 0.215], [0, 0.94, 0.283]], 0.045, 0.075, m.silver);
  saddle(g, 1.0, 0.27);
  oval(g, [[0, 0.58, -0.3], [0, 1.14, -0.36]], 0.1, 0.08, m.shell);
  sides((s) => {
    pipe(g, [[0, 1.1, -0.35], [s * 0.2, 1.1, -0.32], [s * 0.24, 1.12, -0.16], [s * 0.22, 1.2, -0.02]], 0.017, m.rubber, 0.1);
    pipe(g, [[s * 0.12, 1.1, -0.33], [s * 0.13, 1.2, -0.46], [s * 0.1, 1.28, -0.5]], 0.017, m.rubber, 0.08);
    tube(g, [s * 0.236, 1.135, -0.12], [s * 0.226, 1.175, -0.055], 0.021, m.silver);
  });
  display(g, 0.42, [0, 1.3, -0.37], 'touch');
});

const spinningBike = sized(0.55, 1.2, (g) => {
  // Open flywheel with a painted rim, belt cover beside it.
  const z = -0.33, y = 0.34;
  turned(g, [[0, -0.012], [0.2, -0.012], [0.205, -0.02], [0.236, -0.02], [0.236, 0.02], [0.205, 0.02], [0.2, 0.012], [0, 0.012]], [0, y, z], m.silver, 56);
  ring(g, 0.236, 0.0165, [0, y, z], m.red);
  turned(g, [[0, -0.05], [0.02, -0.05], [0.05, -0.012], [0.05, 0.012], [0.02, 0.05], [0, 0.05]], [0, y, z], m.trim);
  shell(g, [[-0.42, 0.34], [-0.34, 0.45], [-0.1, 0.5], [0.12, 0.5], [0.2, 0.38], [0.12, 0.28], [-0.1, 0.24], [-0.34, 0.24]], 0.045, 0.07, m.shell, true, 0.014);
  // Frame: two feet, spine, seat mast and forward head tube.
  foot(g, 0.5, -0.52, m.frame, 0.055, 0.09);
  foot(g, 0.5, 0.5, m.frame, 0.055, 0.09);
  beam(g, [[0, 0.07, 0.5], [0, 0.07, 0.06]], 0.085, 0.05, m.frame);
  sides((s) => beam(g, [[s * 0.045, 0.07, 0.08], [s * 0.05, 0.07, -0.52]], 0.025, 0.045, m.frame));
  sides((s) => beam(g, [[s * 0.045, 0.07, -0.46], [s * 0.045, 0.36, z]], 0.014, 0.04, m.frame));
  beam(g, [[0, 0.06, 0.12], [0, 0.4, 0.1], [0, 0.72, 0.24]], 0.055, 0.1, m.frame, 0.12);
  beam(g, [[0, 0.44, 0.08], [0, 0.62, -0.1], [0, 0.88, -0.3]], 0.055, 0.11, m.frame, 0.14);
  beam(g, [[0, 0.7, 0.232], [0, 0.9, 0.32]], 0.034, 0.055, m.silver);
  beam(g, [[0, 0.9, 0.22], [0, 0.9, 0.4]], 0.034, 0.028, m.trim);
  saddle(g, 0.98, 0.32);
  beam(g, [[0, 0.86, -0.285], [0, 1.03, -0.415]], 0.034, 0.05, m.silver);
  beam(g, [[0, 1.03, -0.46], [0, 1.03, -0.32]], 0.034, 0.028, m.trim);
  // Multi-grip handlebar.
  sides((s) => {
    pipe(g, [[0, 1.06, -0.4], [s * 0.17, 1.06, -0.36], [s * 0.21, 1.07, -0.24]], 0.016, m.rubber, 0.08);
    pipe(g, [[s * 0.13, 1.06, -0.37], [s * 0.21, 1.08, -0.42], [s * 0.2, 1.13, -0.6]], 0.016, m.rubber, 0.08);
    pipe(g, [[s * 0.05, 1.06, -0.39], [s * 0.06, 1.12, -0.52], [s * 0.05, 1.17, -0.6]], 0.015, m.rubber, 0.05);
    disc(g, 0.022, 0.012, [s * 0.16, 0.06, -0.575], m.rubber);
  });
  display(g, 0.13, [0, 1.13, -0.42], 'led', -0.6);
  // Resistance and height knobs.
  tube(g, [0, 0.7, -0.17], [0, 0.78, -0.12], 0.009, m.silver);
  add(g, new THREE.SphereGeometry(0.022, 16, 12), m.red, [0, 0.79, -0.112]);
  sides((s) => disc(g, 0.028, 0.03, [0.05, s > 0 ? 0.68 : 0.82, s > 0 ? 0.22 : -0.255], m.rubber));
  cranks(g, 0.1, 0.38, 0.06, 0.17, 0.35);
});

const airBike = sized(0.65, 1.3, (g) => {
  const z = -0.3, y = 0.42;
  // Caged fan.
  sides((s) => {
    [0.36, 0.27, 0.18, 0.1].forEach((r) => ring(g, r, r > 0.3 ? 0.013 : 0.004, [s * (r > 0.3 ? 0.06 : 0.075), y, z], m.frame));
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pipe(g, [[s * 0.08, y + Math.sin(a) * 0.06, z + Math.cos(a) * 0.06], [s * 0.06, y + Math.sin(a) * 0.36, z + Math.cos(a) * 0.36]], 0.003, m.frame, 0);
    }
    disc(g, 0.07, 0.02, [s * 0.085, y, z], m.red);
  });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const blade = block(g, [0.09, 0.19, 0.003], [0, y + Math.sin(a) * 0.235, z + Math.cos(a) * 0.235], m.silver);
    blade.rotation.order = 'XYZ';
    blade.rotation.x = Math.PI / 2 - a;
  }
  shell(g, [[-0.36, 0.42], [-0.28, 0.5], [0.06, 0.45], [0.16, 0.36], [0.06, 0.27], [-0.28, 0.34]], 0.05, 0.14, m.shell, true, 0.014);
  foot(g, 0.62, -0.54, m.frame);
  foot(g, 0.62, 0.55, m.frame);
  sides((s) => beam(g, [[s * 0.11, 0.07, -0.54], [s * 0.06, 0.07, 0.1], [s * 0.04, 0.07, 0.55]], 0.04, 0.06, m.frame));
  sides((s) => beam(g, [[s * 0.105, 0.08, -0.36], [s * 0.105, 0.42, z]], 0.02, 0.05, m.frame));
  beam(g, [[0, 0.08, 0.14], [0, 0.38, 0.14], [0, 0.74, 0.3]], 0.06, 0.1, m.frame, 0.14);
  beam(g, [[0, 0.42, 0.12], [0, 0.86, -0.02], [0, 1.12, -0.18]], 0.05, 0.08, m.frame, 0.12);
  beam(g, [[0, 0.72, 0.292], [0, 0.92, 0.38]], 0.036, 0.055, m.silver);
  saddle(g, 0.99, 0.38);
  cranks(g, 0.16, 0.36, 0.08, 0.16, 0.7);
  sides((s) => {
    const reach = s * 0.07;
    disc(g, 0.04, 0.03, [s * 0.18, y + 0.02, z + 0.14], m.silver);
    pipe(g, [[s * 0.2, 0.36, 0.0], [s * 0.21, 0.5, -0.16], [s * 0.27, 1.06, -0.2 + reach], [s * 0.27, 1.28, -0.06 + reach]], 0.0185, m.frame, 0.16);
    pipe(g, [[s * 0.27, 1.1, -0.175 + reach], [s * 0.27, 1.3, -0.047 + reach]], 0.024, m.rubber, 0);
    tube(g, [s * 0.21, 0.36, 0.02], [s * 0.31, 0.36, 0.02], 0.016, m.silver);
  });
  display(g, 0.2, [0, 1.2, -0.18], 'led');
});

const armBike = sized(0.7, 1.1, (g) => {
  beam(g, [[0, 0.075, -0.46], [0, 0.075, 0.48]], 0.11, 0.07, m.frame);
  foot(g, 0.62, -0.46, m.frame);
  foot(g, 0.62, 0.48, m.frame);
  oval(g, [[0, 0.1, -0.36], [0, 0.98, -0.3]], 0.13, 0.12, m.shell);
  shell(g, [[-0.5, 0.94], [-0.46, 1.14], [-0.28, 1.24], [-0.12, 1.14], [-0.08, 0.98], [-0.2, 0.84], [-0.4, 0.82]], 0.17, 0, m.shell, true, 0.035);
  sides((s) => {
    disc(g, 0.12, 0.016, [s * 0.092, 1.03, -0.26], m.trim);
    const pz = -0.26 + s * 0.12, py = 1.03 + s * 0.08;
    beam(g, [[s * 0.115, 1.03, -0.26], [s * 0.115, py, pz]], 0.016, 0.034, m.silver);
    grip(g, [s * 0.12, py, pz], [s * 0.26, py, pz], 0.02);
  });
  oval(g, [[0, 1.15, -0.32], [0, 1.32, -0.33]], 0.07, 0.05, m.shell);
  display(g, 0.34, [0, 1.36, -0.3], 'touch', -0.25);
  oval(g, [[0, 0.1, 0.24], [0, 0.44, 0.24]], 0.09, 0.09, m.frame);
  cushion(g, [0.42, 0.085, 0.36], [0, 0.5, 0.22]);
  cushion(g, [0.4, 0.48, 0.08], [0, 0.86, 0.43], 0.12, 1);
  beam(g, [[0, 0.44, 0.3], [0, 0.46, 0.47], [0, 0.9, 0.5]], 0.07, 0.035, m.frame, 0.06);
  sides((s) => box(g, [0.13, 0.03, 0.26], [s * 0.15, 0.15, -0.24], m.rubber));
});

const footboards = (g: THREE.Group, x: number, y: number, z: number) =>
  sides((s) => {
    const board = new THREE.Group();
    box(board, [0.115, 0.02, 0.32], [0, 0, 0], m.rubber, 0.008);
    box(board, [0.115, 0.05, 0.02], [0, 0.03, 0.15], m.rubber, 0.008);
    pipe(board, [[-0.058, 0.01, -0.03], [-0.05, 0.075, -0.035], [0.05, 0.075, -0.035], [0.058, 0.01, -0.03]], 0.008, m.trim, 0.04);
    board.position.set(s * x, y, z);
    board.rotation.x = 0.72;
    g.add(board);
  });
const rower = sized(0.6, 2.4, (g) => {
  // Flywheel cage with vent slots, aluminium monorail, sliding seat.
  const z = -0.86, y = 0.36;
  turned(g, [[0, -0.1], [0.22, -0.1], [0.265, -0.07], [0.27, 0], [0.265, 0.07], [0.22, 0.1], [0, 0.1]], [0, y, z], m.shell, 48);
  sides((s) => {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const slot = block(g, [0.004, 0.085, 0.012], [s * 0.101, y + Math.sin(a) * 0.15, z + Math.cos(a) * 0.15], m.trim);
      slot.rotation.x = Math.PI / 2 - a;
    }
    disc(g, 0.05, 0.02, [s * 0.1, y, z], m.trim);
    beam(g, [[s * 0.08, 0.28, -0.62], [s * 0.2, 0.03, -1.0]], 0.035, 0.05, m.frame);
  });
  beam(g, [[-0.25, 0.03, -1.02], [0.25, 0.03, -1.02]], 0.05, 0.045, m.frame);
  beam(g, [[0, 0.28, -0.72], [0, 0.35, 1.13]], 0.055, 0.1, m.silver);
  block(g, [0.03, 0.004, 1.5], [0, 0.378, 0.3], m.frame).rotation.x = -0.038;
  beam(g, [[0, 0.34, 1.02], [0, 0.05, 1.12]], 0.05, 0.05, m.frame);
  foot(g, 0.42, 1.12, m.frame, 0.045, 0.06);
  cutout(g, [[-0.16, -0.08], [0, -0.05], [0.16, -0.08], [0.18, 0.05], [0.12, 0.13], [0, 0.1], [-0.12, 0.13], [-0.18, 0.05]], 0.05, [0, 0.455, 0.34], m.pad, true, 0.02);
  box(g, [0.1, 0.045, 0.16], [0, 0.405, 0.34], m.trim);
  footboards(g, 0.11, 0.4, -0.5);
  box(g, [0.2, 0.06, 0.12], [0, 0.31, -0.5], m.frame);
  tube(g, [-0.25, 0.57, -0.56], [0.25, 0.57, -0.56], 0.0165, m.rubber);
  box(g, [0.09, 0.04, 0.05], [0, 0.57, -0.575], m.shell);
  cable(g, [[0, 0.57, -0.6], [0, 0.46, -0.72]]);
  pipe(g, [[0, 0.56, -0.92], [0, 0.94, -0.86], [0, 1.02, -0.6]], 0.02, m.frame, 0.14);
  display(g, 0.2, [0, 1.04, -0.55], 'led', -0.25);
});
const water = material(0x5c9fcb, 0.06, 0.15);
const waterRower = sized(0.6, 2.1, (g) => {
  sides((s) => {
    box(g, [0.045, 0.1, 1.98], [s * 0.15, 0.3, 0], m.wood, 0.014);
    [-0.94, 0.94].forEach((z) => box(g, [0.045, 0.27, 0.12], [s * 0.15, 0.14, z], m.wood, 0.014));
    block(g, [0.012, 0.01, 1.2], [s * 0.12, 0.352, 0.3], m.silver);
  });
  [-0.94, 0.94].forEach((z) => box(g, [0.27, 0.07, 0.06], [0, 0.18, z], m.wood));
  const tank = (r: number, h: number, y: number, mat: THREE.Material) => post(g, r, h, [0, y, -0.68], mat);
  tank(0.262, 0.035, 0.375, m.wood);
  tank(0.25, 0.13, 0.455, water);
  tank(0.262, 0.03, 0.535, m.wood);
  tank(0.05, 0.06, 0.575, m.frame);
  sides((s) => box(g, [0.05, 0.3, 0.09], [s * 0.15, 0.48, -0.42], m.wood));
  box(g, [0.36, 0.06, 0.12], [0, 0.63, -0.45], m.wood);
  footboards(g, 0.09, 0.42, -0.24);
  cutout(g, [[-0.16, -0.08], [0, -0.05], [0.16, -0.08], [0.18, 0.05], [0.12, 0.13], [0, 0.1], [-0.12, 0.13], [-0.18, 0.05]], 0.055, [0, 0.43, 0.4], m.pad, true, 0.02);
  box(g, [0.26, 0.03, 0.18], [0, 0.385, 0.4], m.wood);
  tube(g, [-0.24, 0.6, -0.32], [0.24, 0.6, -0.32], 0.017, m.wood);
  cable(g, [[0, 0.6, -0.32], [0, 0.56, -0.44]]);
  display(g, 0.2, [0, 0.76, -0.45], 'led', -0.4);
});

const ski = sized(0.6, 1.3, (g) => {
  box(g, [0.56, 0.035, 0.95], [0, 0.02, 0.16], m.rubber, 0.012);
  for (let i = 0; i < 11; i++) block(g, [0.5, 0.004, 0.012], [0, 0.039, -0.16 + i * 0.07], m.trim);
  foot(g, 0.58, -0.52, m.frame);
  beam(g, [[0, 0.05, -0.5], [0, 2.05, -0.5]], 0.13, 0.08, m.platinum);
  sides((s) => beam(g, [[s * 0.06, 0.6, -0.5], [s * 0.24, 0.06, -0.5]], 0.04, 0.04, m.frame));
  // Fan housing at the top with the two drive cords.
  const fan = turned(g, [[0, -0.07], [0.2, -0.07], [0.24, -0.04], [0.245, 0], [0.24, 0.04], [0.2, 0.07], [0, 0.07]], [0, 1.8, -0.4], m.shell, 48);
  fan.rotation.y = Math.PI / 2;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const slot = block(g, [0.08, 0.011, 0.004], [Math.cos(a) * 0.14, 1.8 + Math.sin(a) * 0.14, -0.329], m.trim);
    slot.rotation.z = a;
  }
  shell(g, [[-0.56, 1.98], [-0.56, 2.12], [-0.4, 2.14], [-0.28, 2.08], [-0.28, 1.98]], 0.5, 0, m.shell, true, 0.03);
  sides((s) => {
    pulley(g, s * 0.2, 2.05, -0.29, 0.035);
    cable(g, [[s * 0.2, 2.04, -0.255], [s * 0.19, 1.5, -0.2]]);
    pipe(g, [[s * 0.19, 1.5, -0.2], [s * 0.185, 1.42, -0.2], [s * 0.2, 1.32, -0.17]], 0.018, m.rubber, 0.04);
    pipe(g, [[s * 0.19, 1.47, -0.18], [s * 0.19, 1.45, -0.1], [s * 0.2, 1.34, -0.1], [s * 0.2, 1.33, -0.17]], 0.007, m.rubber, 0.04);
  });
  display(g, 0.22, [0, 1.38, -0.4], 'led', -0.2);
});

const stepper = sized(0.7, 1.2, (g) => {
  shell(g, [[-0.52, 0.06], [-0.55, 0.4], [-0.46, 0.68], [-0.26, 0.66], [-0.08, 0.4], [0.06, 0.24], [0.06, 0.06]], 0.26, 0, m.shell, true, 0.04);
  beam(g, [[0, 0.07, -0.5], [0, 0.07, 0.5]], 0.12, 0.07, m.frame);
  foot(g, 0.66, -0.48, m.frame);
  foot(g, 0.66, 0.5, m.frame);
  sides((s) => {
    const y = s > 0 ? 0.42 : 0.24;
    beam(g, [[s * 0.17, 0.4, -0.3], [s * 0.18, y, 0.32]], 0.04, 0.07, m.platinum);
    box(g, [0.18, 0.04, 0.38], [s * 0.18, y + 0.045, 0.22], m.rubber, 0.015);
    sides((t) => box(g, [0.014, 0.07, 0.36], [s * 0.18 + t * 0.09, y + 0.065, 0.22], m.shell, 0.006));
    for (let i = 0; i < 8; i++) block(g, [0.14, 0.005, 0.012], [s * 0.18, y + 0.067, 0.08 + i * 0.038], m.trim);
    disc(g, 0.05, 0.05, [s * 0.155, 0.4, -0.3], m.silver);
    pipe(g, [[s * 0.1, 1.1, -0.42], [s * 0.32, 1.12, -0.38], [s * 0.33, 1.08, 0.06], [s * 0.33, 0.82, 0.16], [s * 0.14, 0.62, -0.3]], 0.019, m.silver, 0.12);
    tube(g, [s * 0.327, 1.112, -0.26], [s * 0.33, 1.088, -0.02], 0.025, m.rubber);
  });
  oval(g, [[0, 0.6, -0.42], [0, 1.3, -0.46]], 0.14, 0.09, m.shell);
  display(g, 0.48, [0, 1.42, -0.45], 'touch');
});

export const cardioModels: Record<string, Builder> = {
  Treadmills: treadmill,
  'Skill Mill': skillMill,
  ClimbMill: climbMill,
  'Vertical Climber': verticalClimber,
  Elliptical: elliptical,
  'Cross Trainer Arc': arcTrainer,
  'Recumbent Bike': recumbentBike,
  'Upright Bike': uprightBike,
  'Spinning Bike': spinningBike,
  'Air Bike': airBike,
  'Arm Bike': armBike,
  Rowwing: rower,
  'Water Rower': waterRower,
  Ski: ski,
  Stepper: stepper,
};
