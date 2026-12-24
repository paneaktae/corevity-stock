import * as THREE from 'three';
import {
  add, barbell, beam, block, box, cable, card, cushion, disc, dumbbell, foot, grip, horn, kettlebell, knob, material, materials as m, pipe,
  plate, post, pulley, ring, roller, sides, sized, tube, turned, weightStack, type Builder, type Vec,
} from './parts';

/** Benches, racks, bars, storage, cable stations and functional training kit. */
type G = THREE.Group;
const green = material(0x2d7a45, 0.98, 0);
const white = material(0xf1f3f6, 0.6, 0.02);
const blueCanvas = material(0x3468ab, 0.85, 0);
const oak = material(0xc79f6c, 0.6, 0);
const rope = material(0x24262a, 0.98, 0);

/** Square rack upright with its row of adjustment holes, front and back. */
function upright(g: G, x: number, z: number, height: number, section = 0.075) {
  beam(g, [[x, 0.02, z], [x, height, z]], section, section, m.frame);
  for (let y = 0.35; y < height - 0.15; y += 0.1)
    sides((s) => add(g, new THREE.CylinderGeometry(0.011, 0.011, 0.002, 10).rotateX(Math.PI / 2), m.silver, [x, y, z + s * (section / 2 + 0.0008)]));
}
/** J-hook with a plastic liner, on the +Z face of an upright. */
function hook(g: G, x: number, y: number, z: number) {
  box(g, [0.085, 0.16, 0.012], [x, y, z + 0.044], m.trim, 0.004);
  box(g, [0.05, 0.02, 0.09], [x, y - 0.05, z + 0.09], m.trim, 0.006);
  box(g, [0.05, 0.075, 0.014], [x, y - 0.015, z + 0.132], m.trim, 0.005);
  box(g, [0.052, 0.012, 0.08], [x, y - 0.035, z + 0.085], m.red, 0.004);
}
const safety = (g: G, x: number, y: number, from: number, to: number) => {
  beam(g, [[x, y, from], [x, y, to]], 0.05, 0.07, m.trim);
  box(g, [0.052, 0.012, Math.abs(to - from) * 0.96], [x, y + 0.04, (from + to) / 2], m.red, 0.004);
};
const base = (g: G, x: number, from: number, to: number) => {
  beam(g, [[x, 0.04, from], [x, 0.04, to]], 0.08, 0.075, m.frame);
  [from, to].forEach((z) => box(g, [0.09, 0.08, 0.02], [x, 0.04, z], m.rubber, 0.006));
};
const chinBar = (g: G, half: number, y: number, z: number) => {
  tube(g, [-half, y, z], [half, y, z], 0.017, m.silver);
  sides((s) => pipe(g, [[s * 0.12, y, z], [s * 0.12, y, z + 0.2], [s * half * 0.8, y, z + 0.24], [s * half, y, z + 0.04]], 0.015, m.frame, 0.06));
};

const rack = sized(2.2, 1.6, (g) => {
  const x = 0.56;
  sides((s) => {
    [-0.62, -0.18, 0.5].forEach((z) => upright(g, s * x, z, 2.3));
    base(g, s * x, -0.76, 0.76);
    beam(g, [[s * x, 2.27, -0.62], [s * x, 2.27, 0.5]], 0.075, 0.075, m.frame);
    safety(g, s * x, 0.82, -0.14, 0.46);
    hook(g, s * x, 1.36, 0.5);
    horn(g, s, x + 0.04, 0.5, -0.62, 0.24, [0.225, 0.225]);
    horn(g, s, x + 0.04, 1.0, -0.62, 0.24, [0.225]);
    horn(g, s, x + 0.04, 1.5, -0.62, 0.24, [0.17, 0.14]);
  });
  [[2.27, -0.62], [2.27, -0.18], [0.3, -0.62]].forEach(([y, z]) => beam(g, [[-x, y, z], [x, y, z]], 0.075, 0.075, m.frame));
  box(g, [0.7, 0.13, 0.012], [0, 2.27, -0.135], m.red);
  chinBar(g, x, 2.27, 0.5);
  barbell(g, 2.1, 1.36, 0.585, [0.225, 0.225]);
});
const halfRack = sized(2.0, 1.5, (g) => {
  const x = 0.56;
  sides((s) => {
    upright(g, s * x, -0.05, 2.35);
    upright(g, s * x, -0.6, 2.35);
    base(g, s * x, -0.7, 0.7);
    [0.3, 1.2, 2.32].forEach((y) => beam(g, [[s * x, y, -0.6], [s * x, y, -0.05]], 0.06, 0.06, m.frame));
    safety(g, s * x, 0.76, 0, 0.55);
    hook(g, s * x, 1.36, -0.05);
    [0.55, 1.0, 1.45].forEach((y, i) => horn(g, s, x + 0.04, y, -0.6, 0.22, i === 2 ? [0.17] : [0.225, 0.225]));
  });
  [[2.32, -0.6], [0.3, -0.6]].forEach(([y, z]) => beam(g, [[-x, y, z], [x, y, z]], 0.075, 0.075, m.frame));
  chinBar(g, x, 2.32, -0.05);
  barbell(g, 1.95, 1.36, 0.035, [0.225]);
});
const squatStand = sized(1.7, 1.1, (g) => {
  const x = 0.55;
  sides((s) => {
    upright(g, s * x, -0.05, 1.75);
    base(g, s * x, -0.5, 0.5);
    beam(g, [[s * x, 0.06, -0.42], [s * x, 0.5, -0.07]], 0.05, 0.05, m.frame);
    hook(g, s * x, 1.4, -0.05);
    safety(g, s * x, 0.78, 0, 0.4);
  });
  beam(g, [[-x, 0.04, -0.4], [x, 0.04, -0.4]], 0.075, 0.06, m.frame);
  barbell(g, 1.68, 1.4, 0.035, [0.225]);
});
const smith = sized(2.2, 1.4, (g) => {
  const x = 0.62;
  sides((s) => {
    beam(g, [[s * x, 0.05, 0.6], [s * x, 2.26, 0.5], [s * x, 2.26, -0.56], [s * x, 0.05, -0.62]], 0.07, 0.09, m.platinum, 0.14);
    beam(g, [[s * x, 0.045, -0.66], [s * x, 0.045, 0.66]], 0.08, 0.075, m.platinum);
    [-0.66, 0.66].forEach((z) => box(g, [0.09, 0.085, 0.025], [s * x, 0.045, z], m.rubber, 0.006));
    // Guide rod, linear carriage, catch pegs and safety stop.
    tube(g, [s * (x - 0.09), 0.08, 0.03], [s * (x - 0.09), 2.22, 0.03], 0.0155, m.silver);
    beam(g, [[s * (x - 0.02), 0.08, 0.03], [s * (x - 0.02), 2.22, 0.03]], 0.03, 0.06, m.frame);
    for (let y = 0.35; y < 2.0; y += 0.14) add(g, new THREE.CylinderGeometry(0.01, 0.01, 0.05, 8).rotateX(Math.PI / 2), m.silver, [s * (x - 0.02), y, 0.08]);
    box(g, [0.065, 0.16, 0.075], [s * (x - 0.09), 1.3, 0.03], m.trim);
    box(g, [0.06, 0.07, 0.07], [s * (x - 0.09), 0.62, 0.03], m.red);
    [0.5, 0.98].forEach((y, i) => horn(g, s, x + 0.04, y, -0.6, 0.22, i ? [0.17] : [0.225, 0.225]));
    horn(g, s, x + 0.04, 0.5, 0.58, 0.2, [0.17]);
  });
  beam(g, [[-x, 2.26, -0.5], [x, 2.26, -0.5]], 0.07, 0.08, m.platinum);
  beam(g, [[-x, 0.045, -0.55], [x, 0.045, -0.55]], 0.07, 0.07, m.platinum);
  tube(g, [-x, 2.26, 0.46], [x, 2.26, 0.46], 0.018, m.silver);
  barbell(g, 2.1, 1.3, 0.03, [0.225]);
  card(g, [x, 1.5, 0.592], 0.2);
});
const platform: Builder = (g, w, d) => {
  box(g, [w, 0.05, d], [0, 0.025, 0], m.rubber, 0.006);
  const middle = w * 0.42, boards = 8;
  for (let i = 0; i < boards; i++) block(g, [middle / boards - 0.002, 0.054, d * 0.985], [-middle / 2 + (middle / boards) * (i + 0.5), 0.028, 0], i % 2 ? oak : m.wood);
  sides((s) => {
    block(g, [0.03, 0.06, d], [s * (middle / 2 + 0.015), 0.03, 0], m.frame);
    block(g, [0.03, 0.06, d], [s * (w / 2 - 0.015), 0.03, 0], m.frame);
  });
  const bar = Math.min(2.2, w * 0.92);
  const sleeve = Math.min(0.41, bar * 0.19);
  const bumper = [m.red, m.accent];
  tube(g, [-bar / 2 + sleeve, 0.275, 0], [bar / 2 - sleeve, 0.275, 0], 0.0145, m.silver);
  sides((s) => {
    const inner = s * (bar / 2 - sleeve);
    tube(g, [inner, 0.275, 0], [(s * bar) / 2, 0.275, 0], 0.025, m.silver);
    disc(g, 0.038, 0.026, [inner, 0.275, 0], m.silver);
    bumper.forEach((mat, i) => plate(g, 0.225, inner + s * (0.05 + i * 0.075), 0.275, 0, 0.07, mat));
  });
};

const barbellRack: Builder = (g, w, d) => {
  const x = w * 0.27, tiers = 5;
  sides((s) => {
    beam(g, [[s * x, 0.04, d * 0.44], [s * x, 0.04, -d * 0.44]], 0.07, 0.07, m.frame);
    beam(g, [[s * x, 0.05, -d * 0.3], [s * x, 1.5, -d * 0.12]], 0.07, 0.09, m.frame);
    for (let i = 0; i < tiers; i++) {
      const y = 0.32 + i * 0.27, z = -d * (0.24 - i * 0.03);
      beam(g, [[s * x, y, z], [s * x, y + 0.01, z + 0.15], [s * x, y + 0.045, z + 0.18]], 0.05, 0.022, m.trim, 0.03);
    }
  });
  [0.2, 1.42].forEach((y) => beam(g, [[-x, y, -d * (y < 1 ? 0.28 : 0.13)], [x, y, -d * (y < 1 ? 0.28 : 0.13)]], 0.06, 0.06, m.frame));
  // Fixed-weight barbells: solid round heads on a plain bar.
  for (let i = 0; i < tiers; i++) {
    const y = 0.32 + i * 0.27 + 0.028, z = -d * (0.24 - i * 0.03) + 0.1, r = 0.125 - i * 0.012;
    tube(g, [-w * 0.42, y, z], [w * 0.42, y, z], 0.0155, m.silver);
    sides((s) => {
      disc(g, r, 0.13, [s * w * 0.42, y, z], m.rubber);
      disc(g, r * 0.62, 0.134, [s * w * 0.42, y, z], m.trim);
    });
  }
};
const dumbbellRack: Builder = (g, w, d) => {
  sides((s) => {
    const x = s * w * 0.4;
    beam(g, [[x, 0.04, -d * 0.44], [x, 0.04, d * 0.44]], 0.07, 0.07, m.frame);
    beam(g, [[x, 0.05, d * 0.18], [x, 1.02, -d * 0.24]], 0.07, 0.1, m.frame);
    beam(g, [[x, 0.05, -d * 0.36], [x, 0.7, -d * 0.12]], 0.05, 0.06, m.frame);
  });
  const count = Math.max(2, Math.floor((w * 0.94) / 0.19));
  [[0.3, d * 0.2], [0.66, d * 0.04], [1.02, -d * 0.12]].forEach(([y, z], row) => {
    // Two angled rails per tier carry the heads.
    sides((s) => beam(g, [[-w * 0.49, y - s * 0.03, z + s * 0.09], [w * 0.49, y - s * 0.03, z + s * 0.09]], 0.075, 0.02, m.trim));
    sides((s) => box(g, [0.012, 0.1, 0.32], [s * w * 0.492, y, z], m.frame, 0.004));
    for (let i = 0; i < count; i++) {
      const radius = 0.056 + ((2 - row) * count + i) * (0.03 / (3 * count));
      dumbbell(g, -w * 0.44 + (i * w * 0.88) / (count - 1), y + 0.012 + radius * 0.9, z + 0.005, radius, 0.32);
    }
  });
};
const kettlebells: Builder = (g, w, d) => {
  const bands = [m.yellow, m.accent, m.red, green, m.trim];
  sides((s) => {
    beam(g, [[s * w * 0.46, 0.04, -d * 0.45], [s * w * 0.46, 0.04, d * 0.45]], 0.06, 0.06, m.frame);
    beam(g, [[s * w * 0.46, 0.05, d * 0.1], [s * w * 0.46, 1.0, -d * 0.2]], 0.06, 0.09, m.frame);
  });
  const count = Math.max(3, Math.floor(w / 0.24));
  [[0.24, d * 0.08], [0.62, -d * 0.02], [1.0, -d * 0.12]].forEach(([y, z], row) => {
    box(g, [w * 0.97, 0.025, d * 0.52], [0, y, z], m.trim, 0.006);
    box(g, [w * 0.97, 0.05, 0.012], [0, y + 0.02, z + d * 0.26], m.frame, 0.004);
    for (let i = 0; i < count; i++) {
      const radius = 0.066 + ((2 - row) * count + i) * (0.034 / (3 * count));
      kettlebell(g, -w * 0.41 + (i * w * 0.82) / (count - 1), y + 0.013, z, radius, bands[(i + row) % bands.length]);
    }
  });
};
const plateTree: Builder = (g, w, d) => {
  sides((s) => {
    beam(g, [[s * 0.08, 0.05, d * 0.3], [s * 0.05, 1.18, 0]], 0.05, 0.05, m.frame);
    beam(g, [[s * 0.08, 0.05, -d * 0.3], [s * 0.05, 1.18, 0]], 0.05, 0.05, m.frame);
  });
  foot(g, w * 0.86, -d * 0.34, m.frame);
  foot(g, w * 0.86, d * 0.34, m.frame);
  beam(g, [[0, 0.045, -d * 0.34], [0, 0.045, d * 0.34]], 0.07, 0.06, m.frame);
  box(g, [0.16, 0.07, 0.07], [0, 1.2, 0], m.frame);
  sides((s) => {
    [[0.34, d * 0.15, 0.225], [0.34, -d * 0.15, 0.17], [0.78, 0, 0.19], [1.12, 0, 0.125]].forEach(([y, z, r], i) => {
      const inner = 0.07;
      tube(g, [s * 0.05, y, z], [s * (w / 2 - 0.01), y, z], 0.024, m.silver);
      for (let k = 0; k < (i === 3 ? 2 : 3); k++) plate(g, Math.min(r, i < 2 ? d * 0.2 + 0.08 : r), s * (inner + 0.04 + k * 0.05), y, z);
    });
  });
};
const barHolder = sized(0.5, 0.5, (g) => {
  box(g, [0.44, 0.02, 0.44], [0, 0.012, 0], m.frame);
  const spots: [number, number][] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, 0]];
  spots.forEach(([x, z], i) => {
    const px = x * 0.145, pz = z * 0.145;
    turned(g, [[0.031, -0.15], [0.036, -0.15], [0.036, 0.15], [0.031, 0.15]], [px, 0.17, pz], m.frame, 20).rotation.z = Math.PI / 2;
    if (i % 2 === 0) {
      tube(g, [px, 0.03, pz], [px, 0.45, pz], 0.025, m.silver);
      disc(g, 0.037, 0.026, [px, 0.46, pz], m.silver).rotation.z = Math.PI / 2;
      tube(g, [px, 0.46, pz], [px, 1.76, pz], 0.0145, m.silver);
      disc(g, 0.037, 0.026, [px, 1.76, pz], m.silver).rotation.z = Math.PI / 2;
      tube(g, [px, 1.76, pz], [px, 2.18, pz], 0.025, m.silver);
    }
  });
});

const wheels = (g: G, z: number, half: number) => sides((s) => disc(g, 0.045, 0.03, [s * half, 0.05, z], m.rubber));
const bench = sized(0.65, 1.4, (g) => {
  // Adjustable: ladder support under a raised back pad.
  beam(g, [[0, 0.09, -0.58], [0, 0.09, 0.56]], 0.07, 0.07, m.frame);
  foot(g, 0.6, -0.58, m.frame);
  foot(g, 0.46, 0.58, m.frame);
  wheels(g, 0.64, 0.12);
  beam(g, [[0, 0.1, 0.34], [0, 0.4, 0.2]], 0.07, 0.08, m.frame);
  cushion(g, [0.3, 0.085, 0.36], [0, 0.46, 0.34], -0.16);
  beam(g, [[0, 0.41, 0.1], [0, 0.375, 0.5]], 0.05, 0.05, m.frame);
  cushion(g, [0.3, 0.085, 0.84], [0, 0.72, -0.23], 0.72);
  beam(g, [[0, 0.4, 0.12], [0, 0.94, -0.5]], 0.05, 0.05, m.frame);
  beam(g, [[0, 0.72, -0.27], [0, 0.18, -0.36]], 0.045, 0.05, m.trim);
  for (let i = 0; i < 7; i++) sides((s) => box(g, [0.014, 0.07, 0.035], [s * 0.045, 0.15, -0.5 + i * 0.06], m.trim, 0.004));
  pipe(g, [[-0.02, 0.375, 0.48], [-0.07, 0.36, 0.56], [-0.07, 0.33, 0.62], [0.07, 0.33, 0.62], [0.07, 0.36, 0.56], [0.02, 0.375, 0.48]], 0.011, m.silver, 0.03);
});
const flatBench = sized(0.55, 1.2, (g) => {
  cushion(g, [0.3, 0.09, 1.16], [0, 0.42, 0]);
  beam(g, [[0, 0.34, -0.5], [0, 0.34, 0.5]], 0.075, 0.075, m.frame);
  sides((s) => {
    beam(g, [[0, 0.06, s * 0.46], [0, 0.32, s * 0.38]], 0.075, 0.075, m.frame);
    foot(g, 0.5, s * 0.48, m.frame);
  });
  wheels(g, 0.54, 0.1);
});
/** Olympic bench: pad, uprights with three catch heights and a loaded bar. */
const benchStation = (kind: 'flat' | 'incline' | 'decline', depth: number) => sized(1.7, depth, (g) => {
  const up = -depth / 2 + 0.36, x = 0.54, high = kind === 'incline' ? 1.32 : kind === 'decline' ? 0.98 : 1.08;
  sides((s) => {
    beam(g, [[s * x, 0.045, up - 0.28], [s * x, 0.045, up + 0.46]], 0.08, 0.075, m.frame);
    beam(g, [[s * x, 0.06, up], [s * x, high + 0.12, up - 0.06]], 0.075, 0.09, m.frame);
    [0, 0.13, 0.26].forEach((drop) => {
      beam(g, [[s * x, high - drop - 0.035, up], [s * x, high - drop - 0.03, up + 0.09], [s * x, high - drop + 0.02, up + 0.11]], 0.045, 0.02, m.trim, 0.03);
    });
    horn(g, s, x + 0.04, 0.42, up - 0.02, 0.2, [0.225]);
  });
  beam(g, [[-x, 0.3, up - 0.02], [x, 0.3, up - 0.02]], 0.07, 0.07, m.frame);
  beam(g, [[0, 0.09, up], [0, 0.09, depth / 2 - 0.12]], 0.08, 0.08, m.frame);
  foot(g, 0.62, depth / 2 - 0.12, m.frame);
  if (kind === 'flat') {
    cushion(g, [0.3, 0.095, 1.18], [0, 0.44, up + 0.62]);
    [up + 0.2, up + 1.0].forEach((z) => beam(g, [[0, 0.1, z], [0, 0.38, z]], 0.075, 0.075, m.frame));
  } else if (kind === 'incline') {
    cushion(g, [0.32, 0.095, 0.9], [0, 0.8, up + 0.42], 0.86);
    cushion(g, [0.32, 0.095, 0.38], [0, 0.45, up + 0.86], -0.12);
    beam(g, [[0, 0.1, up + 0.86], [0, 0.4, up + 0.84]], 0.075, 0.075, m.frame);
    beam(g, [[0, 0.1, up + 0.2], [0, 0.76, up + 0.36]], 0.075, 0.075, m.frame);
    box(g, [0.36, 0.03, 0.4], [0, 0.2, up - 0.1], m.rubber);
  } else {
    cushion(g, [0.3, 0.095, 1.12], [0, 0.46, up + 0.62], -0.24);
    [[up + 0.24, 0.3], [up + 1.0, 0.5]].forEach(([z, y]) => beam(g, [[0, 0.1, z], [0, y, z]], 0.075, 0.075, m.frame));
    beam(g, [[0, 0.46, up + 1.0], [0, 0.76, up + 1.3]], 0.05, 0.05, m.frame);
    roller(g, 0.44, 0.74, up + 1.24, 0.055);
    roller(g, 0.44, 0.5, up + 1.34, 0.055);
    beam(g, [[0, 0.66, up + 1.2], [0, 0.48, up + 1.34]], 0.04, 0.04, m.frame);
  }
  barbell(g, 1.68, high, up + 0.055, [0.225, 0.225]);
});
const preacher = sized(0.8, 1.1, (g) => {
  beam(g, [[0, 0.05, -0.42], [0, 0.05, 0.42]], 0.075, 0.075, m.frame);
  foot(g, 0.66, -0.42, m.frame);
  foot(g, 0.56, 0.44, m.frame);
  beam(g, [[0, 0.06, 0.3], [0, 0.44, 0.3]], 0.075, 0.08, m.frame);
  cushion(g, [0.36, 0.09, 0.3], [0, 0.5, 0.3]);
  beam(g, [[0, 0.06, -0.1], [0, 0.6, -0.08]], 0.075, 0.08, m.frame);
  beam(g, [[0, 0.5, -0.08], [0, 0.82, -0.07]], 0.055, 0.055, m.silver);
  knob(g, 0.04, 0.56, -0.08);
  cushion(g, [0.62, 0.085, 0.36], [0, 0.92, -0.08], 0.8);
  sides((s) => {
    beam(g, [[0, 0.76, -0.1], [s * 0.28, 0.72, -0.28], [s * 0.28, 0.78, -0.36]], 0.04, 0.05, m.frame, 0.08);
    box(g, [0.05, 0.02, 0.08], [s * 0.28, 0.8, -0.38], m.trim, 0.006);
  });
  // Cambered curl bar.
  const y = 0.83, z = -0.38;
  pipe(g, [[-0.26, y, z], [-0.17, y + 0.04, z], [-0.08, y, z], [0.08, y, z], [0.17, y + 0.04, z], [0.26, y, z]], 0.0135, m.silver, 0.03);
  sides((s) => {
    tube(g, [s * 0.26, y, z], [s * 0.4, y, z], 0.022, m.silver);
    disc(g, 0.034, 0.02, [s * 0.265, y, z], m.silver);
    plate(g, 0.115, s * 0.31, y, z, 0.035);
  });
});
const abBench = sized(0.65, 1.6, (g) => {
  beam(g, [[0, 0.09, -0.66], [0, 0.09, 0.62]], 0.07, 0.07, m.frame);
  foot(g, 0.56, -0.68, m.frame);
  foot(g, 0.56, 0.62, m.frame);
  cushion(g, [0.32, 0.09, 1.1], [0, 0.44, -0.16], -0.3);
  beam(g, [[0, 0.1, -0.56], [0, 0.24, -0.5]], 0.07, 0.07, m.frame);
  beam(g, [[0, 0.1, 0.44], [0, 0.6, 0.42], [0, 0.83, 0.47]], 0.06, 0.06, m.frame, 0.08);
  knob(g, 0.04, 0.4, 0.44);
  [[0.82, 0.5], [0.6, 0.64]].forEach(([y, z]) => {
    beam(g, [[0, y, 0.46], [0, y, z]], 0.035, 0.035, m.frame);
    roller(g, 0.46, y, z, 0.055);
  });
});

/** Cable column: stack, guide rail with holes, and a swivel pulley carriage at `at` height. */
function column(g: G, x: number, z: number, height: number, at: number, turn = 0) {
  const group = new THREE.Group();
  beam(group, [[-0.17, 0.05, 0], [-0.17, height, 0], [0.17, height, 0], [0.17, 0.05, 0]], 0.05, 0.09, m.platinum, 0.1);
  weightStack(group, 0, 0, 0.2, 16, height - 0.1);
  box(group, [0.3, height - 0.3, 0.014], [0, height / 2, -0.08], m.shell);
  beam(group, [[0, 0.06, 0.16], [0, height - 0.02, 0.16]], 0.055, 0.055, m.silver);
  for (let y = 0.3; y < height - 0.2; y += 0.09) add(group, new THREE.CylinderGeometry(0.008, 0.008, 0.002, 8).rotateX(Math.PI / 2), m.frame, [0, y, 0.1885]);
  box(group, [0.4, 0.05, 0.4], [0, 0.03, 0.05], m.platinum);
  beam(group, [[0, height, -0.02], [0, height, 0.18]], 0.06, 0.05, m.platinum);
  pulley(group, 0, height - 0.07, 0.08, 0.05);
  // Carriage.
  box(group, [0.09, 0.17, 0.09], [0, at, 0.165], m.frame);
  knob(group, 0.045, at, 0.17);
  pulley(group, 0, at, 0.26, 0.045);
  sides((s) => box(group, [0.008, 0.08, 0.11], [s * 0.022, at, 0.24], m.trim, 0.003));
  group.position.set(x, 0, z);
  group.rotation.y = turn;
  g.add(group);
}
/** Stirrup hanging from a cable end. */
function stirrup(g: G, from: Vec, at: Vec) {
  cable(g, [from, at]);
  const [x, y, z] = at;
  pipe(g, [[x, y, z], [x - 0.055, y - 0.1, z], [x + 0.055, y - 0.1, z], [x, y, z]], 0.006, m.rubber, 0.02);
  tube(g, [x - 0.06, y - 0.115, z], [x + 0.06, y - 0.115, z], 0.0165, m.rubber);
}
const chinGrips = (g: G, half: number, y: number, z: number) =>
  sides((s) => {
    pipe(g, [[s * 0.06, y, z], [s * half * 0.7, y, z], [s * half, y - 0.09, z + 0.05]], 0.0165, m.rubber, 0.06);
    beam(g, [[s * half * 0.4, y - 0.12, z - 0.04], [s * half * 0.4, y, z]], 0.03, 0.04, m.platinum);
  });
const crossover: Builder = (g, w, d) => {
  const x = w / 2 - 0.22, z = -d * 0.2;
  sides((s) => {
    column(g, s * x, z, 2.3, 1.95, -s * 0.5);
    const px = s * x - s * Math.sin(0.5) * 0.3, pz = z + Math.cos(0.5) * 0.3;
    stirrup(g, [px, 1.93, pz], [px - s * 0.12, 1.36, pz + 0.05]);
  });
  beam(g, [[-x, 2.33, z], [x, 2.33, z]], 0.07, 0.09, m.platinum);
  chinGrips(g, 0.62, 2.48, z + 0.06);
};
const functional = sized(1.6, 1.0, (g) => {
  sides((s) => {
    column(g, s * 0.56, -0.18, 2.16, 1.7, -s * 0.35);
    const px = s * 0.56 - s * Math.sin(0.35) * 0.3, pz = -0.18 + Math.cos(0.35) * 0.3;
    stirrup(g, [px, 1.68, pz], [px - s * 0.05, 1.2, pz + 0.05]);
  });
  beam(g, [[-0.56, 2.18, -0.2], [0.56, 2.18, -0.2]], 0.08, 0.09, m.platinum);
  beam(g, [[-0.4, 0.05, -0.22], [0.4, 0.05, -0.22]], 0.07, 0.06, m.platinum);
  // Accessory panel between the columns.
  box(g, [0.62, 0.5, 0.02], [0, 1.2, -0.24], m.shell);
  beam(g, [[-0.4, 1.38, -0.25], [0.4, 1.38, -0.25]], 0.04, 0.05, m.platinum);
  [-0.22, -0.07, 0.08, 0.23].forEach((x) => tube(g, [x, 1.36, -0.23], [x, 1.375, -0.16], 0.007, m.silver));
  chinGrips(g, 0.46, 2.32, -0.16);
  card(g, [0, 1.08, -0.225], 0.2);
});
const singlePulley = sized(0.8, 0.9, (g) => {
  column(g, 0, -0.22, 2.24, 1.4);
  foot(g, 0.72, 0.36);
  beam(g, [[0, 0.045, -0.2], [0, 0.045, 0.36]], 0.08, 0.06, m.platinum);
  stirrup(g, [0, 1.38, 0.085], [0, 1.02, 0.16]);
});
const cableStation = sized(2.2, 1.5, (g) => {
  // Smith machine with a cable column on each side.
  sides((s) => {
    column(g, s * 0.9, -0.3, 2.24, 1.8);
    stirrup(g, [s * 0.9, 1.78, 0.0], [s * 0.88, 1.3, 0.06]);
    beam(g, [[s * 0.62, 0.05, 0.62], [s * 0.62, 2.24, 0.42], [s * 0.62, 2.24, -0.34]], 0.07, 0.09, m.platinum, 0.14);
    beam(g, [[s * 0.62, 0.045, -0.62], [s * 0.62, 0.045, 0.66]], 0.08, 0.075, m.platinum);
    tube(g, [s * 0.55, 0.08, 0.1], [s * 0.55, 2.2, 0.1], 0.0155, m.silver);
    box(g, [0.065, 0.16, 0.075], [s * 0.55, 1.25, 0.1], m.trim);
    box(g, [0.06, 0.07, 0.07], [s * 0.55, 0.62, 0.1], m.red);
  });
  beam(g, [[-1.05, 2.26, -0.3], [1.05, 2.26, -0.3]], 0.08, 0.09, m.platinum);
  chinGrips(g, 0.5, 2.4, -0.26);
  barbell(g, 1.75, 1.25, 0.1, [0.225]);
});
const multiStation = sized(2.8, 2.6, (g) => {
  // Four selector stations round a shared core.
  const stations: { at: Vec; turn: number; kind: number }[] = [
    { at: [0, 0, 0.34], turn: 0, kind: 0 }, { at: [0.34, 0, 0], turn: Math.PI / 2, kind: 1 },
    { at: [0, 0, -0.34], turn: Math.PI, kind: 2 }, { at: [-0.34, 0, 0], turn: -Math.PI / 2, kind: 3 },
  ];
  sides((sx) => sides((sz) => beam(g, [[sx * 0.4, 0.05, sz * 0.4], [sx * 0.4, 2.22, sz * 0.4]], 0.08, 0.08, m.platinum)));
  sides((s) => {
    beam(g, [[-0.42, 2.2, s * 0.4], [0.42, 2.2, s * 0.4]], 0.07, 0.09, m.platinum);
    beam(g, [[s * 0.4, 2.2, -0.42], [s * 0.4, 2.2, 0.42]], 0.07, 0.09, m.platinum);
  });
  stations.forEach(({ at, turn, kind }) => {
    const s = new THREE.Group() as G;
    weightStack(s, 0, -0.08, 0.26, 15, 2.1);
    beam(s, [[0, 0.045, 0.02], [0, 0.045, 0.86]], 0.08, 0.065, m.platinum);
    foot(s, 0.56, 0.86);
    if (kind === 0 || kind === 2) {
      beam(s, [[0, 2.24, -0.1], [0, 2.24, 0.52]], 0.06, 0.08, m.platinum);
      pulley(s, 0, 2.16, 0.48);
      cable(s, [[0, 2.12, 0.53], [0, 1.78, 0.53]]);
      pipe(s, [[-0.5, 1.66, 0.53], [-0.36, 1.76, 0.53], [0.36, 1.76, 0.53], [0.5, 1.66, 0.53]], 0.014, m.silver, 0.05);
    }
    beam(s, [[0, 0.06, 0.56], [0, 0.44, 0.56]], 0.07, 0.07, m.platinum);
    cushion(s, [0.34, 0.085, 0.38], [0, 0.5, 0.56]);
    if (kind === 1 || kind === 3) {
      cushion(s, [0.3, 0.66, 0.085], [0, 0.92, 0.32], 0.06, 1);
      sides((side) => {
        beam(s, [[side * 0.2, 1.62, 0.12], [side * 0.34, 1.3, 0.34], [side * 0.34, 0.98, 0.6]], 0.045, 0.065, m.frame, 0.12);
        grip(s, [side * 0.34, 0.98, 0.6], [side * 0.16, 0.98, 0.64]);
      });
      beam(s, [[-0.24, 1.62, 0.12], [0.24, 1.62, 0.12]], 0.06, 0.06, m.platinum);
      roller(s, 0.36, 0.22, 0.84, 0.05);
    } else roller(s, 0.4, 0.72, 0.36, 0.06);
    s.position.set(...at);
    s.rotation.y = turn;
    g.add(s);
  });
});
const rig: Builder = (g, w, d) => {
  const bays = Math.max(2, Math.round(w / 1.2)), z = d * 0.42;
  const at = (i: number) => -w / 2 + 0.06 + (i * (w - 0.12)) / bays;
  for (let i = 0; i <= bays; i++) {
    sides((s) => {
      upright(g, at(i), s * z, 2.6);
      box(g, [0.14, 0.012, 0.14], [at(i), 0.006, s * z], m.frame, 0.004);
    });
    beam(g, [[at(i), 2.56, -z], [at(i), 2.56, z]], 0.075, 0.075, m.frame);
  }
  for (let i = 0; i < bays; i++) sides((s) => tube(g, [at(i), 2.38 + (i % 2) * 0.12, s * z], [at(i + 1), 2.38 + (i % 2) * 0.12, s * z], 0.017, m.silver));
  const bay = at(1) - at(0);
  hook(g, at(0), 1.3, z);
  hook(g, at(1), 1.3, z);
  barbell(g, Math.min(2.1, bay + 0.75), 1.3, z + 0.085, [0.225], Math.max((at(0) + at(1)) / 2, -w / 2 + Math.min(2.1, bay + 0.75) / 2));
  // Gymnastic rings in the last bay and a wall-ball target.
  const middle = (at(bays) + at(bays - 1)) / 2;
  sides((s) => {
    beam(g, [[middle + s * 0.24, 2.5, 0], [middle + s * 0.24, 1.6, 0]], 0.03, 0.004, m.rubber);
    ring(g, 0.1, 0.014, [middle + s * 0.24, 1.49, 0], oak);
  });
  beam(g, [[at(bays - 1), 2.56, 0], [at(bays), 2.56, 0]], 0.05, 0.05, m.frame);
  disc(g, 0.25, 0.02, [at(bays) - 0.02, 2.2, 0], m.red);
};

const sled = sized(0.8, 1.1, (g) => {
  sides((s) => {
    pipe(g, [[s * 0.32, 0.12, -0.52], [s * 0.32, 0.035, -0.4], [s * 0.32, 0.035, 0.4], [s * 0.32, 0.12, 0.52]], 0.032, m.frame, 0.1);
    beam(g, [[s * 0.32, 0.06, 0.36], [s * 0.32, 0.34, 0.36]], 0.06, 0.06, m.frame);
    pipe(g, [[s * 0.32, 0.08, 0.36], [s * 0.32, 1.02, 0.44]], 0.022, m.silver);
    grip(g, [s * 0.32, 0.7, 0.413], [s * 0.32, 1.02, 0.44], 0.025);
    beam(g, [[s * 0.32, 0.08, -0.3], [0, 0.1, -0.12]], 0.05, 0.05, m.frame);
  });
  [-0.32, 0.36, -0.02].forEach((z) => beam(g, [[-0.32, 0.08, z], [0.32, 0.08, z]], 0.06, 0.06, m.frame));
  box(g, [0.34, 0.016, 0.34], [0, 0.12, -0.02], m.frame);
  tube(g, [0, 0.12, -0.02], [0, 0.62, -0.02], 0.024, m.silver);
  [m.plate, m.plate, m.red].forEach((mat, i) => {
    const holder = new THREE.Group();
    plate(holder, 0.225, 0, 0, 0, 0.05, mat);
    holder.rotation.z = Math.PI / 2;
    holder.position.set(0, 0.155 + i * 0.054, -0.02);
    g.add(holder);
  });
});
const turf: Builder = (g, w, d) => {
  block(g, [w, 0.018, d], [0, 0.009, 0], green);
  sides((s) => block(g, [0.04, 0.02, d * 0.99], [s * w * 0.46, 0.0105, 0], white));
  const marks = Math.max(1, Math.floor(d));
  for (let i = 0; i <= marks; i++) {
    const z = -d / 2 + 0.05 + (i * (d - 0.1)) / marks, full = i % 5 === 0;
    if (full) block(g, [w * 0.92, 0.02, 0.05], [0, 0.0105, z], white);
    else sides((s) => block(g, [w * 0.14, 0.02, 0.04], [s * w * 0.38, 0.0105, z], white));
  }
};
const battleRope: Builder = (g, w, d) => {
  post(g, 0.09, 0.02, [0, 0.01, -d * 0.47], m.frame);
  tube(g, [0, 0, -d * 0.47], [0, 0.22, -d * 0.47], 0.035, m.frame);
  ring(g, 0.06, 0.012, [0, 0.16, -d * 0.47 + 0.07], m.silver);
  sides((s) => {
    const points: Vec[] = [[0, 0.12, -d * 0.455]];
    for (let i = 1; i <= 40; i++) {
      const t = i / 40;
      points.push([s * w * 0.32 * Math.min(1, t * 1.6) + Math.sin(t * 16 + s) * w * 0.05, 0.026 + Math.max(0, 1 - t * 8) * 0.08, -d * 0.455 + t * d * 0.86]);
    }
    pipe(g, points, 0.0225, rope, 0.04);
    const end = points[points.length - 1];
    pipe(g, [end, [end[0], end[1], end[2] + d * 0.05]], 0.026, m.red, 0);
  });
};
const plyo: Builder = (g, w, d) => {
  const crate = (sx: number, sy: number, sz: number, x: number, z: number, turn: number) => {
    const group = new THREE.Group();
    const t = 0.02;
    sides((s) => {
      block(group, [t, sy, sz], [s * (sx / 2 - t / 2), sy / 2, 0], oak);
      block(group, [sx - t * 2, sy, t], [0, sy / 2, s * (sz / 2 - t / 2)], m.wood);
      // Hand slot.
      box(group, [0.13, 0.036, 0.003], [0, sy * 0.72, s * (sz / 2 + 0.0008)], m.rubber);
      [0.08, 0.5, 0.92].forEach((k) => sides((q) => add(group, new THREE.CylinderGeometry(0.007, 0.007, 0.002, 8).rotateX(Math.PI / 2), m.frame, [q * (sx / 2 - 0.035), sy * k, s * (sz / 2 + 0.0008)])));
    });
    block(group, [sx, t, sz], [0, sy + t / 2, 0], oak);
    group.position.set(x, 0, z);
    group.rotation.y = turn;
    g.add(group);
  };
  crate(w * 0.5, 0.73, d * 0.44, -w * 0.22, -d * 0.24, 0.05);
  crate(w * 0.44, 0.58, d * 0.38, w * 0.25, -d * 0.02, -0.12);
  crate(w * 0.42, 0.48, d * 0.36, -w * 0.18, d * 0.27, 0.1);
};
const punchingBag = sized(1.2, 1.2, (g) => {
  beam(g, [[0, 0.05, -0.5], [0, 2.3, -0.46], [0, 2.3, 0.22]], 0.09, 0.1, m.frame, 0.16);
  beam(g, [[0, 1.9, -0.46], [0, 2.26, -0.08]], 0.05, 0.06, m.frame);
  sides((s) => {
    beam(g, [[0, 0.045, -0.5], [s * 0.5, 0.045, 0.46]], 0.08, 0.075, m.frame);
    box(g, [0.1, 0.085, 0.1], [s * 0.5, 0.045, 0.46], m.rubber);
    tube(g, [s * 0.16, 0.08, -0.52], [s * 0.16, 0.44, -0.52], 0.024, m.silver);
  });
  beam(g, [[-0.2, 0.08, -0.52], [0.2, 0.08, -0.52]], 0.08, 0.06, m.frame);
  // Bag with stitched bands, hung on four chains.
  add(g, new THREE.CapsuleGeometry(0.17, 0.86, 8, 32), m.red, [0, 1.1, 0.18]);
  [0.72, 1.1, 1.48].forEach((y) => post(g, 0.1725, 0.03, [0, y, 0.18], m.rubber));
  post(g, 0.165, 0.05, [0, 1.63, 0.18], m.rubber);
  [0, 1, 2, 3].forEach((i) => tube(g, [Math.cos(i * 1.571 + 0.785) * 0.14, 1.65, 0.18 + Math.sin(i * 1.571 + 0.785) * 0.14], [0, 2.02, 0.18], 0.006, m.silver));
  tube(g, [0, 2.0, 0.18], [0, 2.25, 0.18], 0.012, m.silver);
});
const medicineBalls: Builder = (g, w, d) => {
  sides((s) => {
    beam(g, [[s * w * 0.46, 0.04, -d * 0.44], [s * w * 0.46, 0.04, d * 0.44]], 0.06, 0.06, m.frame);
    beam(g, [[s * w * 0.46, 0.05, -d * 0.1], [s * w * 0.46, 1.3, -d * 0.1]], 0.06, 0.08, m.frame);
  });
  const colours = [m.accent, m.red, m.yellow, m.rubber, green];
  const count = Math.max(2, Math.floor(w / 0.31));
  [0.24, 0.64, 1.04].forEach((y, row) => {
    [-0.07, 0.12].forEach((z) => tube(g, [-w * 0.46, y, z], [w * 0.46, y, z], 0.014, m.silver));
    sides((s) => beam(g, [[s * w * 0.46, y, -d * 0.1], [s * w * 0.46, y, 0.13]], 0.03, 0.03, m.frame));
    for (let i = 0; i < count; i++) {
      const x = -w * 0.46 + (w * 0.92 * (i + 0.5)) / count, r = 0.125 - row * 0.012;
      add(g, new THREE.SphereGeometry(r, 26, 20), m.rubber, [x, y + r * 0.72, 0.025]);
      ring(g, r * 0.985, 0.0065, [x, y + r * 0.72, 0.025], colours[(i + row) % 5]);
      const seam = ring(g, r * 0.985, 0.0065, [x, y + r * 0.72, 0.025], colours[(i + row) % 5]);
      seam.rotation.y = Math.PI / 2;
    }
  });
};
const boxingRing: Builder = (g, w, d) => {
  box(g, [w * 0.99, 0.42, d * 0.99], [0, 0.22, 0], m.shell, 0.02);
  sides((s) => {
    block(g, [w * 0.7, 0.18, 0.004], [0, 0.24, s * d * 0.4965], m.red);
    block(g, [0.004, 0.18, d * 0.7], [s * w * 0.4965, 0.24, 0], m.red);
  });
  box(g, [w, 0.04, d], [0, 0.45, 0], blueCanvas, 0.015);
  box(g, [w * 0.86, 0.01, d * 0.86], [0, 0.472, 0], white, 0.004);
  const x = w * 0.45, z = d * 0.45;
  const corners: [number, number][] = [[-x, -z], [x, -z], [x, z], [-x, z]];
  corners.forEach(([px, pz], i) => {
    post(g, 0.055, 1.42, [px, 1.16, pz], m.trim);
    post(g, 0.06, 0.03, [px, 1.88, pz], m.silver);
    const pad = box(g, [0.24, 1.12, 0.1], [px * (1 - 0.14 / x), 1.22, pz * (1 - 0.14 / z)], i === 1 ? m.red : i === 3 ? m.accent : white, 0.04);
    pad.rotation.y = Math.atan2(-px, -pz);
    const [nx, nz] = corners[(i + 1) % 4];
    [0.78, 1.08, 1.38, 1.68].forEach((y, level) => tube(g, [px, y, pz], [nx, y, nz], 0.019, [m.red, white, m.accent, m.red][level]));
    [0.34, 0.66].forEach((t) => tube(g, [px + (nx - px) * t, 0.78, pz + (nz - pz) * t], [px + (nx - px) * t, 1.68, pz + (nz - pz) * t], 0.01, white));
  });
};

export const freeModels: Record<string, Builder> = {
  Rack: rack,
  'Half Rack': halfRack,
  'Squat Stand': squatStand,
  'Smith Machine': smith,
  'Lifting Platform': platform,
  'Barbell+Rack': barbellRack,
  'Dumbbell+Rack': dumbbellRack,
  'Kettlebell Rack': kettlebells,
  'Plate Tree': plateTree,
  'Bar Holder': barHolder,
  Bench: bench,
  'Flat Bench': flatBench,
  'Bench Press': benchStation('flat', 1.7),
  'Incline Bench Press': benchStation('incline', 1.8),
  'Decline Bench Press': benchStation('decline', 1.9),
  'Preacher Curl': preacher,
  'Ab Bench': abBench,
  'Station/Cable/Smith': cableStation,
  'Cable Crossover': crossover,
  'Functional Trainer': functional,
  'Single Pulley': singlePulley,
  'Multi Station': multiStation,
  'Pull Up Rig': rig,
  Sled: sled,
  Turf: turf,
  'Battle Rope': battleRope,
  'Plyo Box': plyo,
  'Punching Bag': punchingBag,
  'Medicine Ball Rack': medicineBalls,
  'Boxing Ring': boxingRing,
};
