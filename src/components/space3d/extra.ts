import { toolkit, type Builder } from './models';

const { THREE, add, box, tube, disc, ring, console_, sides, saddle, feet, barbell, weightStack, material, materials: m } = toolkit;
const red = m.red;
const turfGreen = material(0x2f7d46, 0.95, 0);
const white = material(0xf1f3f6, 0.6, 0.05);
const glass = material(0xbfd6ea, 0.08, 0.9);
const leaf = material(0x3f8f4f, 0.8, 0);
const matBlue = material(0x3f79c9, 0.85, 0);
const ball = (g: Parameters<Builder>[0], radius: number, position: [number, number, number], mat: typeof m.pad) =>
  add(g, new THREE.SphereGeometry(radius, 20, 16), mat, position);

/** Upright frame with a weight stack behind the user, shared by the seated selector machines. */
function stackFrame(g: Parameters<Builder>[0], w: number, d: number, height = 1.55, stack = true) {
  const back = -d * 0.38;
  sides((s) => {
    tube(g, [s * w * 0.28, 0, back], [s * w * 0.28, height, back], 0.04, m.silver);
    tube(g, [s * w * 0.42, 0.05, back], [s * w * 0.42, 0.05, d * 0.42], 0.038);
  });
  tube(g, [-w * 0.28, height, back], [w * 0.28, height, back], 0.04, m.silver);
  if (stack) {
    weightStack(g, 0, back, w * 0.3);
    box(g, [w * 0.52, height - 0.25, 0.02], [0, height / 2 + 0.05, back - 0.11], m.accent);
  }
  feet(g, w * 0.84, [back, d * 0.42]);
}
/** Seat with an optional backrest. */
function seat(g: Parameters<Builder>[0], w: number, z: number, back: 'behind' | 'front' | 'none' = 'behind', y = 0.5) {
  tube(g, [0, 0.05, z], [0, y - 0.05, z], 0.048);
  box(g, [w * 0.32, 0.09, 0.34], [0, y, z], m.pad);
  if (back === 'behind') box(g, [w * 0.28, 0.6, 0.09], [0, y + 0.38, z - 0.2], m.pad);
  if (back === 'front') box(g, [w * 0.24, 0.42, 0.09], [0, y + 0.32, z + 0.24], m.pad);
}
/** Two arms from a pivot to hand grips. */
function arms(g: Parameters<Builder>[0], pivot: [number, number, number], grip: [number, number, number], mat = m.frame) {
  sides((s) => {
    const a: [number, number, number] = [s * pivot[0], pivot[1], pivot[2]];
    const b: [number, number, number] = [s * grip[0], grip[1], grip[2]];
    tube(g, a, b, 0.03, mat);
    tube(g, b, [b[0] - s * 0.14, b[1], b[2]], 0.024, m.rubber);
  });
}
const roller = (g: Parameters<Builder>[0], width: number, y: number, z: number) => {
  tube(g, [-width / 2, y, z], [width / 2, y, z], 0.075, m.pad);
};

const selector = (w: number, d: number, g: Parameters<Builder>[0]) => ({
  press(grip: [number, number, number], pivot: [number, number, number] = [w * 0.32, 1.45, -d * 0.3]) {
    stackFrame(g, w, d);
    seat(g, w, d * 0.08);
    arms(g, pivot, grip);
  },
});

const chestPress: Builder = (g, w, d) => selector(w, d, g).press([w * 0.34, 0.98, d * 0.14]);
const inclinePress: Builder = (g, w, d) => selector(w, d, g).press([w * 0.3, 1.28, d * 0.18], [w * 0.36, 0.8, -d * 0.3]);
const shoulderPress: Builder = (g, w, d) => selector(w, d, g).press([w * 0.3, 1.42, d * 0.04], [w * 0.36, 1.05, -d * 0.32]);
const pecDeck: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.9);
  seat(g, w, d * 0.1);
  sides((s) => {
    tube(g, [s * w * 0.24, 1.86, -d * 0.36], [s * w * 0.3, 1.86, d * 0.04], 0.03);
    tube(g, [s * w * 0.3, 1.86, d * 0.04], [s * w * 0.42, 1.05, d * 0.14], 0.03);
    tube(g, [s * w * 0.42, 0.85, d * 0.14], [s * w * 0.42, 1.2, d * 0.14], 0.045, m.pad);
  });
};
const latPulldown: Builder = (g, w, d) => {
  stackFrame(g, w, d, 2.25);
  seat(g, w, d * 0.18, 'none');
  roller(g, w * 0.5, 0.7, d * 0.3);
  tube(g, [0, 2.25, -d * 0.38], [0, 2.25, d * 0.14], 0.045);
  disc(g, 0.08, 0.04, [0, 2.19, d * 0.14], m.silver);
  tube(g, [0, 2.17, d * 0.14], [0, 1.62, d * 0.14], 0.006, m.silver);
  tube(g, [-w * 0.46, 1.56, d * 0.14], [-w * 0.3, 1.62, d * 0.14], 0.018, m.silver);
  tube(g, [-w * 0.3, 1.62, d * 0.14], [w * 0.3, 1.62, d * 0.14], 0.018, m.silver);
  tube(g, [w * 0.3, 1.62, d * 0.14], [w * 0.46, 1.56, d * 0.14], 0.018, m.silver);
};
const seatedRow: Builder = (g, w, d) => {
  tube(g, [0, 0.14, -d * 0.4], [0, 0.14, d * 0.42], 0.05);
  sides((s) => tube(g, [s * w * 0.2, 0, -d * 0.4], [s * w * 0.2, 1.5, -d * 0.4], 0.04, m.silver));
  weightStack(g, 0, -d * 0.4, w * 0.3);
  box(g, [w * 0.34, 0.09, 0.6], [0, 0.45, d * 0.22], m.pad);
  tube(g, [0, 0.14, d * 0.22], [0, 0.42, d * 0.22], 0.045);
  sides((s) => {
    const plate = box(g, [w * 0.22, 0.3, 0.04], [s * w * 0.2, 0.36, -d * 0.16], m.rubber);
    plate.rotation.x = -0.45;
  });
  tube(g, [0, 0.62, -d * 0.38], [0, 0.75, d * 0.02], 0.006, m.silver);
  tube(g, [-w * 0.18, 0.75, d * 0.03], [w * 0.18, 0.75, d * 0.03], 0.02, m.rubber);
  feet(g, w * 0.6, [-d * 0.4, d * 0.4]);
};
const rowMachine: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.35);
  seat(g, w, d * 0.2, 'none');
  tube(g, [0, 0.1, -d * 0.05], [0, 0.9, -d * 0.02], 0.04);
  box(g, [w * 0.24, 0.36, 0.09], [0, 1.0, -d * 0.01], m.pad);
  arms(g, [w * 0.34, 0.35, -d * 0.2], [w * 0.3, 1.02, d * 0.1], red);
};
const tBarRow: Builder = (g, w, d) => {
  box(g, [w * 0.7, 0.05, d * 0.3], [0, 0.04, d * 0.24], m.rubber);
  tube(g, [0, 0.12, d * 0.45], [0, 0.55, -d * 0.3], 0.045, red);
  disc(g, 0.21, 0.06, [-0.09, 0.5, -d * 0.22]);
  disc(g, 0.21, 0.06, [0.09, 0.5, -d * 0.22]);
  tube(g, [-w * 0.28, 0.55, -d * 0.3], [w * 0.28, 0.55, -d * 0.3], 0.02, m.rubber);
  tube(g, [0, 0.1, -d * 0.06], [0, 0.85, d * 0.02], 0.04);
  box(g, [w * 0.3, 0.45, 0.09], [0, 0.95, d * 0.04], m.pad);
  feet(g, w * 0.7, [d * 0.45, -d * 0.06]);
};
const pullover: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.6);
  seat(g, w, d * 0.1);
  sides((s) => {
    disc(g, 0.11, 0.05, [s * w * 0.26, 1.02, -d * 0.1], m.silver);
    tube(g, [s * w * 0.26, 1.02, -d * 0.1], [s * w * 0.24, 1.5, d * 0.14], 0.03, red);
  });
  tube(g, [-w * 0.24, 1.5, d * 0.14], [w * 0.24, 1.5, d * 0.14], 0.04, m.pad);
};
const assisted: Builder = (g, w, d) => {
  stackFrame(g, w, d, 2.3);
  tube(g, [0, 2.3, -d * 0.38], [0, 2.3, -d * 0.04], 0.045);
  sides((s) => {
    tube(g, [0, 2.3, -d * 0.04], [s * w * 0.38, 2.28, -d * 0.02], 0.025, m.rubber);
    tube(g, [s * w * 0.22, 1.35, -d * 0.36], [s * w * 0.22, 1.35, d * 0.02], 0.03, m.rubber);
    box(g, [w * 0.2, 0.05, d * 0.14], [s * w * 0.26, 0.3, d * 0.2], m.rubber);
  });
  box(g, [w * 0.4, 0.08, d * 0.18], [0, 0.65, -d * 0.04], m.pad);
  tube(g, [0, 0.65, -d * 0.36], [0, 0.62, -d * 0.04], 0.035);
};
const lateralRaise: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.45);
  seat(g, w, d * 0.14);
  sides((s) => {
    disc(g, 0.09, 0.05, [s * w * 0.26, 1.15, d * 0.02], m.silver);
    tube(g, [s * w * 0.26, 1.15, d * 0.02], [s * w * 0.44, 0.92, d * 0.2], 0.028);
    tube(g, [s * w * 0.44, 0.92, d * 0.06], [s * w * 0.44, 0.92, d * 0.28], 0.055, m.pad);
  });
};
const armPad = (curl: boolean): Builder => (g, w, d) => {
  stackFrame(g, w, d, 1.35);
  seat(g, w, d * 0.24, 'none');
  const pad = box(g, [w * 0.5, 0.06, 0.34], [0, 0.88, d * 0.04], m.pad);
  pad.rotation.x = curl ? 0.6 : 0.15;
  tube(g, [0, 0.05, -d * 0.04], [0, 0.82, d * 0.02], 0.045);
  arms(g, [w * 0.34, 0.9, -d * 0.04], [w * 0.22, curl ? 0.75 : 1.2, d * 0.14], red);
};
const seatedDip: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.4);
  seat(g, w, d * 0.1);
  arms(g, [w * 0.36, 1.1, -d * 0.3], [w * 0.34, 0.68, d * 0.14]);
};
const preacher: Builder = (g, w, d) => {
  box(g, [w * 0.42, 0.08, d * 0.24], [0, 0.52, d * 0.26], m.pad);
  tube(g, [0, 0.05, d * 0.26], [0, 0.48, d * 0.26], 0.048);
  tube(g, [0, 0.06, d * 0.26], [0, 0.06, -d * 0.3], 0.045);
  tube(g, [0, 0.06, -d * 0.08], [0, 0.85, -d * 0.08], 0.045);
  const pad = box(g, [w * 0.72, 0.08, 0.36], [0, 0.92, -d * 0.08], m.pad);
  pad.rotation.x = 0.7;
  barbell(g, w * 0.95, 0.75, -d * 0.38, false);
  sides((s) => tube(g, [s * w * 0.22, 0.05, -d * 0.36], [s * w * 0.22, 0.75, -d * 0.38], 0.025));
  feet(g, w * 0.7, [d * 0.28, -d * 0.32]);
};

/** Angled sled on two rails: leg press, hack squat and V-squat. */
function sledRails(g: Parameters<Builder>[0], w: number, d: number, top: number) {
  sides((s) => {
    tube(g, [s * w * 0.26, 0.18, d * 0.32], [s * w * 0.26, top, -d * 0.38], 0.035, m.silver);
    tube(g, [s * w * 0.4, 0.05, -d * 0.44], [s * w * 0.4, 0.05, d * 0.44], 0.045);
    tube(g, [s * w * 0.4, 0.05, -d * 0.4], [s * w * 0.26, top, -d * 0.38], 0.04);
  });
  feet(g, w * 0.82, [-d * 0.42, d * 0.42]);
}
function sidePlates(g: Parameters<Builder>[0], x: number, y: number, z: number) {
  sides((s) => {
    tube(g, [s * x * 0.6, y, z], [s * (x + 0.14), y, z], 0.025, m.silver);
    disc(g, 0.22, 0.05, [s * x, y, z]);
    disc(g, 0.22, 0.05, [s * (x + 0.07), y, z]);
  });
}
const legPress: Builder = (g, w, d) => {
  sledRails(g, w, d, 1.35);
  const platform = box(g, [w * 0.52, 0.6, 0.06], [0, 0.95, -d * 0.16], m.rubber);
  platform.rotation.x = 0.75;
  sidePlates(g, w * 0.36, 0.95, -d * 0.2);
  box(g, [w * 0.36, 0.1, 0.45], [0, 0.34, d * 0.24], m.pad);
  const back = box(g, [w * 0.36, 0.1, 0.75], [0, 0.55, d * 0.42], m.pad);
  back.rotation.x = -0.55;
};
const seatedLegPress: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.5);
  box(g, [w * 0.62, 0.62, 0.07], [0, 0.72, -d * 0.2], m.rubber);
  seat(g, w, d * 0.2, 'none', 0.45);
  const back = box(g, [w * 0.36, 0.7, 0.1], [0, 0.82, d * 0.34], m.pad);
  back.rotation.x = 0.3;
  tube(g, [0, 0.12, -d * 0.3], [0, 0.12, d * 0.34], 0.055, red);
};
const hackSquat: Builder = (g, w, d) => {
  sledRails(g, w, d, 1.55);
  const back = box(g, [w * 0.34, 0.1, 0.8], [0, 0.95, -d * 0.1], m.pad);
  back.rotation.x = 0.85;
  sides((s) => box(g, [w * 0.14, 0.14, 0.3], [s * w * 0.11, 1.34, -d * 0.24], m.pad));
  const plate = box(g, [w * 0.55, 0.06, d * 0.22], [0, 0.2, d * 0.3], m.rubber);
  plate.rotation.x = 0.4;
  sidePlates(g, w * 0.36, 0.9, -d * 0.08);
};
const vSquat: Builder = (g, w, d) => {
  sides((s) => {
    tube(g, [s * w * 0.36, 0.05, -d * 0.44], [s * w * 0.36, 0.05, d * 0.44], 0.045);
    tube(g, [s * w * 0.36, 0.05, d * 0.38], [s * w * 0.3, 0.55, d * 0.3], 0.045);
    tube(g, [s * w * 0.3, 0.55, d * 0.3], [s * w * 0.16, 1.4, -d * 0.12], 0.04, red);
    box(g, [w * 0.13, 0.12, 0.28], [s * w * 0.14, 1.42, -d * 0.16], m.pad);
    tube(g, [s * w * 0.3, 0.55, d * 0.3], [s * w * 0.5, 0.6, d * 0.3], 0.025, m.silver);
    disc(g, 0.22, 0.05, [s * w * 0.45, 0.6, d * 0.3]);
  });
  box(g, [w * 0.6, 0.06, d * 0.28], [0, 0.12, -d * 0.2], m.rubber);
  feet(g, w * 0.75, [-d * 0.42, d * 0.42]);
};
const pendulum: Builder = (g, w, d) => {
  sides((s) => {
    tube(g, [s * w * 0.36, 0.05, -d * 0.44], [s * w * 0.36, 0.05, d * 0.44], 0.045);
    tube(g, [s * w * 0.36, 0.05, d * 0.1], [s * w * 0.14, 1.95, d * 0.1], 0.045);
    disc(g, 0.22, 0.05, [s * w * 0.4, 0.75, d * 0.36]);
  });
  disc(g, 0.1, w * 0.34, [0, 1.95, d * 0.1], m.silver);
  tube(g, [0, 1.95, d * 0.1], [0, 0.95, -d * 0.1], 0.05, red);
  tube(g, [-w * 0.4, 0.75, d * 0.36], [w * 0.4, 0.75, d * 0.36], 0.025, m.silver);
  tube(g, [0, 0.95, -d * 0.1], [0, 0.75, d * 0.36], 0.045, red);
  box(g, [w * 0.34, 0.75, 0.1], [0, 0.95, -d * 0.12], m.pad);
  box(g, [w * 0.6, 0.06, d * 0.22], [0, 0.14, -d * 0.3], m.rubber);
  feet(g, w * 0.75, [-d * 0.42, d * 0.42]);
};
const beltSquat: Builder = (g, w, d) => {
  sides((s) => {
    box(g, [w * 0.28, 0.28, d * 0.6], [s * w * 0.24, 0.16, d * 0.02], m.frame);
    box(g, [w * 0.28, 0.02, d * 0.58], [s * w * 0.24, 0.31, d * 0.02], m.rubber);
    tube(g, [s * w * 0.34, 0.3, -d * 0.3], [s * w * 0.34, 1.25, -d * 0.34], 0.035);
    disc(g, 0.22, 0.05, [s * w * 0.46, 0.45, d * 0.34]);
  });
  tube(g, [-w * 0.34, 1.25, -d * 0.34], [w * 0.34, 1.25, -d * 0.34], 0.03, m.rubber);
  tube(g, [0, 0.12, -d * 0.4], [0, 0.45, d * 0.38], 0.05, red);
  tube(g, [-w * 0.46, 0.45, d * 0.34], [w * 0.46, 0.45, d * 0.34], 0.025, m.silver);
};
const legExtension: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.4);
  seat(g, w, -d * 0.02);
  disc(g, 0.09, w * 0.4, [0, 0.56, d * 0.16], m.silver);
  tube(g, [w * 0.2, 0.56, d * 0.16], [w * 0.2, 0.2, d * 0.28], 0.03, red);
  roller(g, w * 0.44, 0.2, d * 0.28);
};
const legCurlSeated: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.4);
  seat(g, w, -d * 0.08);
  roller(g, w * 0.4, 0.74, d * 0.1);
  disc(g, 0.09, w * 0.4, [0, 0.56, d * 0.14], m.silver);
  tube(g, [w * 0.2, 0.56, d * 0.14], [w * 0.2, 0.6, d * 0.34], 0.03, red);
  roller(g, w * 0.44, 0.6, d * 0.34);
};
const legCurlProne: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.3);
  const chest = box(g, [w * 0.32, 0.1, d * 0.34], [0, 0.66, -d * 0.04], m.pad);
  chest.rotation.x = 0.16;
  const hips = box(g, [w * 0.32, 0.1, d * 0.26], [0, 0.66, d * 0.22], m.pad);
  hips.rotation.x = -0.14;
  [-d * 0.1, d * 0.24].forEach((z) => tube(g, [0, 0.05, z], [0, 0.6, z], 0.045));
  tube(g, [w * 0.2, 0.62, d * 0.32], [w * 0.2, 0.62, d * 0.44], 0.03, red);
  roller(g, w * 0.44, 0.72, d * 0.43);
};
const hipThrust: Builder = (g, w, d) => {
  box(g, [w * 0.62, 0.32, d * 0.2], [0, 0.22, d * 0.3], m.pad);
  box(g, [w * 0.66, 0.1, d * 0.22], [0, 0.05, d * 0.3], m.frame);
  box(g, [w * 0.55, 0.06, d * 0.26], [0, 0.04, -d * 0.3], m.rubber);
  sides((s) => {
    tube(g, [s * w * 0.3, 0.05, d * 0.34], [s * w * 0.3, 0.55, -d * 0.04], 0.035, red);
    tube(g, [s * w * 0.3, 0.05, d * 0.34], [s * w * 0.3, 0.05, -d * 0.4], 0.04);
    disc(g, 0.22, 0.05, [s * w * 0.42, 0.55, -d * 0.04]);
    tube(g, [s * w * 0.3, 0.55, -d * 0.04], [s * w * 0.47, 0.55, -d * 0.04], 0.025, m.silver);
  });
  roller(g, w * 0.6, 0.55, -d * 0.04);
};
const kickback: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.45);
  box(g, [w * 0.3, 0.1, 0.34], [0, 1.05, -d * 0.04], m.pad);
  tube(g, [0, 0.05, -d * 0.1], [0, 1.0, -d * 0.04], 0.045);
  box(g, [w * 0.5, 0.05, d * 0.2], [-w * 0.1, 0.16, d * 0.16], m.rubber);
  tube(g, [w * 0.2, 0.7, -d * 0.02], [w * 0.2, 0.4, d * 0.3], 0.03, red);
  box(g, [0.2, 0.2, 0.06], [w * 0.16, 0.4, d * 0.32], m.pad);
};
const abductor: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.4);
  seat(g, w, -d * 0.04);
  sides((s) => {
    tube(g, [s * w * 0.08, 0.42, -d * 0.02], [s * w * 0.4, 0.55, d * 0.22], 0.03, red);
    box(g, [0.06, 0.24, 0.16], [s * w * 0.38, 0.6, d * 0.2], m.pad);
    box(g, [0.14, 0.03, 0.18], [s * w * 0.4, 0.22, d * 0.3], m.rubber);
    tube(g, [s * w * 0.4, 0.55, d * 0.22], [s * w * 0.4, 0.22, d * 0.3], 0.02);
  });
};
const calfStand: Builder = (g, w, d) => {
  stackFrame(g, w, d, 2.0);
  box(g, [w * 0.55, 0.14, d * 0.16], [0, 0.08, d * 0.12], m.rubber);
  sides((s) => box(g, [w * 0.14, 0.12, 0.28], [s * w * 0.14, 1.52, d * 0.04], m.pad));
  tube(g, [0, 1.55, -d * 0.36], [0, 1.55, -d * 0.04], 0.045, red);
};
const calfSeated: Builder = (g, w, d) => {
  box(g, [w * 0.45, 0.08, d * 0.2], [0, 0.5, d * 0.24], m.pad);
  tube(g, [0, 0.05, d * 0.24], [0, 0.46, d * 0.24], 0.048);
  tube(g, [0, 0.06, d * 0.3], [0, 0.06, -d * 0.4], 0.05);
  box(g, [w * 0.6, 0.12, d * 0.12], [0, 0.09, -d * 0.12], m.rubber);
  tube(g, [0, 0.66, -d * 0.36], [0, 0.66, d * 0.02], 0.04, red);
  tube(g, [0, 0.06, -d * 0.36], [0, 0.66, -d * 0.36], 0.04);
  roller(g, w * 0.6, 0.66, d * 0.02);
  tube(g, [-w * 0.5, 0.66, -d * 0.24], [w * 0.5, 0.66, -d * 0.24], 0.025, m.silver);
  sides((s) => disc(g, 0.21, 0.05, [s * w * 0.38, 0.66, -d * 0.24]));
  feet(g, w * 0.8, [-d * 0.4, d * 0.3]);
};
const abCrunch: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.55);
  seat(g, w, d * 0.08);
  roller(g, w * 0.5, 0.18, d * 0.3);
  sides((s) => tube(g, [s * w * 0.3, 1.4, -d * 0.28], [s * w * 0.16, 1.2, d * 0.1], 0.028, red));
  roller(g, w * 0.34, 1.2, d * 0.1);
};
const rotary: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.5);
  seat(g, w, d * 0.16, 'front');
  disc(g, 0.16, 0.05, [0, 0.4, d * 0.16], m.silver);
  sides((s) => tube(g, [s * w * 0.18, 1.02, d * 0.3], [s * w * 0.3, 1.02, d * 0.14], 0.03, m.rubber));
};
const backExtension: Builder = (g, w, d) => {
  stackFrame(g, w, d, 1.4);
  seat(g, w, d * 0.06, 'none');
  tube(g, [w * 0.24, 0.6, -d * 0.02], [w * 0.24, 1.1, -d * 0.18], 0.035, red);
  roller(g, w * 0.5, 1.1, -d * 0.18);
  box(g, [w * 0.5, 0.05, d * 0.14], [0, 0.18, d * 0.32], m.rubber);
};
const romanChair: Builder = (g, w, d) => {
  tube(g, [0, 0.08, -d * 0.4], [0, 0.08, d * 0.4], 0.045);
  tube(g, [0, 0.08, -d * 0.2], [0, 0.82, -d * 0.02], 0.045);
  sides((s) => {
    const pad = box(g, [w * 0.24, 0.1, 0.34], [s * w * 0.14, 0.86, -d * 0.02], m.pad);
    pad.rotation.x = -0.75;
    box(g, [w * 0.26, 0.04, 0.24], [s * w * 0.18, 0.18, d * 0.3], m.rubber);
  });
  roller(g, w * 0.6, 0.36, d * 0.36);
  sides((s) => tube(g, [s * w * 0.36, 0.1, -d * 0.24], [s * w * 0.36, 0.9, -d * 0.24], 0.022, m.silver));
  feet(g, w * 0.85, [-d * 0.38, d * 0.38]);
};
const captainChair: Builder = (g, w, d) => {
  sides((s) => {
    tube(g, [s * w * 0.34, 0, -d * 0.3], [s * w * 0.34, 1.6, -d * 0.3], 0.04);
    tube(g, [s * w * 0.34, 0.05, -d * 0.4], [s * w * 0.34, 0.05, d * 0.42], 0.04);
    box(g, [w * 0.18, 0.07, d * 0.34], [s * w * 0.34, 1.12, -d * 0.08], m.pad);
    tube(g, [s * w * 0.34, 1.16, d * 0.1], [s * w * 0.34, 1.34, d * 0.12], 0.025, m.rubber);
  });
  box(g, [w * 0.38, 0.6, 0.08], [0, 1.3, -d * 0.28], m.pad);
  feet(g, w * 0.7, [-d * 0.34, d * 0.38]);
};
const abBench: Builder = (g, w, d) => {
  const pad = box(g, [w * 0.55, 0.09, d * 0.72], [0, 0.46, -d * 0.04], m.pad);
  pad.rotation.x = -0.28;
  [-d * 0.34, d * 0.34].forEach((z, index) => tube(g, [0, 0.04, z], [0, index ? 0.55 : 0.3, z], 0.045));
  roller(g, w * 0.8, 0.72, d * 0.4);
  roller(g, w * 0.8, 0.5, d * 0.44);
  feet(g, w * 0.9, [-d * 0.38, d * 0.36]);
};

/** Olympic bench with uprights; `angle` tilts the pad. */
const benchStation = (angle: number): Builder => (g, w, d) => {
  const pad = box(g, [w * 0.18, 0.1, d * 0.62], [0, 0.45 + Math.abs(angle) * 0.3, d * 0.1], m.pad);
  pad.rotation.x = angle;
  [-d * 0.1, d * 0.34].forEach((z) => tube(g, [0, 0.04, z], [0, 0.44, z], 0.05));
  sides((s) => {
    tube(g, [s * w * 0.3, 0, -d * 0.26], [s * w * 0.3, 1.25 + Math.max(0, angle) * 0.4, -d * 0.26], 0.045, red);
    tube(g, [s * w * 0.3, 0.05, -d * 0.42], [s * w * 0.3, 0.05, d * 0.06], 0.045);
  });
  barbell(g, w * 0.96, 1.28 + Math.max(0, angle) * 0.4, -d * 0.24);
  feet(g, w * 0.66, [-d * 0.34, d * 0.38]);
};
const uprights = (g: Parameters<Builder>[0], x: number, z: number, height: number) =>
  sides((s) => box(g, [0.075, height, 0.075], [s * x, height / 2, z], m.frame));
const halfRack: Builder = (g, w, d) => {
  uprights(g, w * 0.28, -d * 0.1, 2.3);
  uprights(g, w * 0.28, -d * 0.4, 2.0);
  sides((s) => {
    tube(g, [s * w * 0.28, 2.0, -d * 0.4], [s * w * 0.28, 2.2, -d * 0.1], 0.03);
    box(g, [0.09, 0.05, d * 0.9], [s * w * 0.28, 0.025, 0], m.frame);
    box(g, [0.07, 0.05, d * 0.34], [s * w * 0.28, 0.75, d * 0.06], m.silver);
    disc(g, 0.22, 0.05, [s * w * 0.36, 0.55, -d * 0.4]);
  });
  tube(g, [-w * 0.28, 2.28, -d * 0.1], [w * 0.28, 2.28, -d * 0.1], 0.022, m.silver);
  barbell(g, w * 0.98, 1.45, -d * 0.02);
};
const squatStand: Builder = (g, w, d) => {
  uprights(g, w * 0.3, 0, 1.7);
  sides((s) => {
    box(g, [0.09, 0.06, d * 0.9], [s * w * 0.3, 0.03, 0], m.frame);
    box(g, [0.08, 0.05, 0.16], [s * w * 0.3, 1.45, 0.08], red);
  });
  barbell(g, w * 0.98, 1.5, 0.12);
};
const smith: Builder = (g, w, d) => {
  const x = w * 0.3;
  sides((s) => {
    sides((t) => box(g, [0.07, 2.25, 0.07], [s * x, 1.125, t * d * 0.32], m.frame));
    tube(g, [s * x * 0.9, 0.1, 0.02], [s * x * 0.9, 2.2, 0.02], 0.016, m.silver);
    box(g, [0.08, 0.14, 0.12], [s * x * 0.9, 1.3, 0.02], red);
    tube(g, [s * x, 2.22, -d * 0.32], [s * x, 2.22, d * 0.32], 0.035);
    box(g, [0.09, 0.06, d * 0.84], [s * x, 0.03, 0], m.frame);
    disc(g, 0.2, 0.05, [s * (x + 0.09), 0.5, -d * 0.32]);
  });
  tube(g, [-x, 2.22, -d * 0.32], [x, 2.22, -d * 0.32], 0.035);
  barbell(g, w * 0.96, 1.3, 0.02);
};
const platform: Builder = (g, w, d) => {
  box(g, [w, 0.05, d], [0, 0.025, 0], m.rubber);
  box(g, [w * 0.42, 0.055, d * 0.98], [0, 0.028, 0], m.wood);
  barbell(g, w * 0.72, 0.28, 0);
};
const kettlebells: Builder = (g, w, d) => {
  sides((s) => box(g, [0.05, 0.9, d * 0.8], [s * w * 0.48, 0.45, 0], m.frame));
  [0.3, 0.75].forEach((y, row) => {
    box(g, [w * 0.96, 0.04, d * 0.6], [0, y, 0], m.silver);
    const count = Math.max(3, Math.floor(w / 0.26));
    for (let i = 0; i < count; i++) {
      const x = -w * 0.42 + (i * w * 0.84) / (count - 1);
      const radius = 0.065 + (i / count) * 0.035;
      const color = row ? m.accent : m.plate;
      ball(g, radius, [x, y + 0.02 + radius, 0], color);
      const handle = add(g, new THREE.TorusGeometry(radius * 0.6, 0.014, 8, 20), m.frame, [x, y + 0.02 + radius * 1.95, 0]);
      handle.rotation.y = 0;
    }
  });
};
const plateTree: Builder = (g, w, d) => {
  tube(g, [0, 0, 0], [0, 1.15, 0], 0.045);
  feet(g, w * 0.9, [-d * 0.3, d * 0.3]);
  tube(g, [0, 0.04, -d * 0.3], [0, 0.04, d * 0.3], 0.035);
  sides((s) => [0.3, 0.62, 0.94].forEach((y, i) => {
    tube(g, [0, y, 0], [s * w * 0.46, y, 0], 0.022, m.silver);
    disc(g, 0.21 - i * 0.04, 0.05, [s * w * 0.3, y, 0], i === 1 ? m.accent : m.plate);
  }));
};
const barHolder: Builder = (g, w) => {
  box(g, [w * 0.8, 0.12, w * 0.8], [0, 0.06, 0], m.frame);
  [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].forEach(([x, z], i) => tube(g, [x * w * 0.24, 0.1, z * w * 0.24], [x * w * 0.24, 1.55 + i * 0.09, z * w * 0.24], 0.015, m.silver));
};
const flatBench: Builder = (g, w, d) => {
  box(g, [w * 0.55, 0.1, d * 0.96], [0, 0.45, 0], m.pad);
  tube(g, [0, 0.34, -d * 0.36], [0, 0.34, d * 0.36], 0.045);
  [-d * 0.38, d * 0.38].forEach((z) => tube(g, [0, 0.04, z], [0, 0.4, z], 0.05));
  feet(g, w * 0.95, [-d * 0.38, d * 0.38]);
};

const tower = (g: Parameters<Builder>[0], x: number, z: number, height = 2.3) => {
  sides((t) => tube(g, [x + t * 0.11, 0, z], [x + t * 0.11, height, z], 0.035));
  weightStack(g, x, z, 0.18);
  tube(g, [x, height, z], [x, height, z + 0.14], 0.035);
  box(g, [0.3, 0.06, 0.5], [x, 0.03, z + 0.06], m.frame);
  disc(g, 0.07, 0.03, [x, height - 0.08, z + 0.14], m.silver);
};
const crossover: Builder = (g, w, d) => {
  sides((s) => {
    const x = s * (w / 2 - 0.2);
    tower(g, x, -d * 0.1);
    tube(g, [x, 2.22, -d * 0.1 + 0.14], [x * 0.82, 1.45, d * 0.2], 0.006, m.silver);
    ring(g, 0.06, 0.012, [x * 0.82, 1.39, d * 0.2], m.rubber);
  });
  tube(g, [-w / 2 + 0.2, 2.34, -d * 0.1], [w / 2 - 0.2, 2.34, -d * 0.1], 0.04);
  tube(g, [-w * 0.18, 2.46, -d * 0.1], [w * 0.18, 2.46, -d * 0.1], 0.022, m.silver);
};
const functional: Builder = (g, w, d) => {
  sides((s) => {
    const x = s * w * 0.34;
    tower(g, x, -d * 0.18, 2.15);
    tube(g, [x, 2.07, -d * 0.18 + 0.14], [x * 0.75, 1.1, d * 0.28], 0.006, m.silver);
    ring(g, 0.055, 0.012, [x * 0.75, 1.04, d * 0.28], m.rubber);
  });
  tube(g, [-w * 0.34, 2.18, -d * 0.18], [w * 0.34, 2.18, -d * 0.18], 0.045);
  box(g, [w * 0.4, 0.22, 0.04], [0, 1.95, -d * 0.18], m.accent);
};
const singlePulley: Builder = (g, w, d) => {
  tower(g, 0, -d * 0.2);
  tube(g, [0, 2.22, -d * 0.06], [0, 1.2, d * 0.22], 0.006, m.silver);
  ring(g, 0.055, 0.012, [0, 1.14, d * 0.22], m.rubber);
  feet(g, w * 0.9, [d * 0.3]);
};
const multiStation: Builder = (g, w, d) => {
  const posts: [number, number][] = [[-w * 0.3, -d * 0.3], [w * 0.3, -d * 0.3], [-w * 0.3, d * 0.3], [w * 0.3, d * 0.3]];
  posts.forEach(([x, z]) => box(g, [0.08, 2.2, 0.08], [x, 1.1, z], m.frame));
  posts.forEach(([x, z], i) => {
    const [nx, nz] = posts[[1, 3, 0, 2][i]];
    tube(g, [x, 2.2, z], [nx, 2.2, nz], 0.035);
  });
  weightStack(g, -w * 0.12, -d * 0.04, 0.22);
  weightStack(g, w * 0.12, d * 0.06, 0.22);
  sides((s) => {
    box(g, [0.34, 0.09, 0.34], [s * w * 0.38, 0.5, s * d * 0.05], m.pad);
    tube(g, [s * w * 0.38, 0.05, s * d * 0.05], [s * w * 0.38, 0.46, s * d * 0.05], 0.045);
    tube(g, [s * w * 0.3, 1.4, -d * 0.1], [s * w * 0.44, 1.0, d * 0.16], 0.028, red);
  });
  box(g, [0.55, 0.06, 0.4], [0, 0.2, d * 0.4], m.rubber);
};
const rig: Builder = (g, w, d) => {
  const bays = Math.max(2, Math.round(w / 1.2));
  for (let i = 0; i <= bays; i++) {
    const x = -w / 2 + 0.06 + (i * (w - 0.12)) / bays;
    sides((s) => box(g, [0.08, 2.5, 0.08], [x, 1.25, s * d * 0.4], m.frame));
    tube(g, [x, 2.5, -d * 0.4], [x, 2.5, d * 0.4], 0.035);
  }
  sides((s) => tube(g, [-w / 2 + 0.06, 2.42, s * d * 0.4], [w / 2 - 0.06, 2.42, s * d * 0.4], 0.022, m.silver));
  barbell(g, Math.min(2.1, w * 0.6), 1.5, d * 0.46);
  sides((s) => {
    tube(g, [s * w * 0.2, 2.42, -d * 0.4], [s * w * 0.2, 1.5, -d * 0.4], 0.01, m.rubber);
    ring(g, 0.09, 0.016, [s * w * 0.2, 1.42, -d * 0.4], m.wood);
  });
};
const sled: Builder = (g, w, d) => {
  sides((s) => {
    tube(g, [s * w * 0.4, 0.05, -d * 0.46], [s * w * 0.4, 0.05, d * 0.46], 0.04, m.silver);
    tube(g, [s * w * 0.34, 0.08, d * 0.36], [s * w * 0.34, 1.05, d * 0.42], 0.03, red);
  });
  box(g, [w * 0.8, 0.06, d * 0.6], [0, 0.11, 0], m.frame);
  tube(g, [0, 0.1, -d * 0.1], [0, 0.6, -d * 0.1], 0.025, m.silver);
  [0.19, 0.25].forEach((y) => add(g, new THREE.CylinderGeometry(0.22, 0.22, 0.05, 28), m.plate, [0, y, -d * 0.1]));
};
const turf: Builder = (g, w, d) => {
  box(g, [w, 0.02, d], [0, 0.01, 0], turfGreen);
  sides((s) => box(g, [0.03, 0.022, d * 0.98], [s * w * 0.44, 0.012, 0], white));
  const marks = Math.floor(d);
  for (let i = 0; i <= marks; i++) box(g, [w * 0.88, 0.022, 0.025], [0, 0.012, -d / 2 + 0.05 + (i * (d - 0.1)) / Math.max(1, marks)], white);
};
const battleRope: Builder = (g, w, d) => {
  box(g, [0.3, 0.12, 0.16], [0, 0.06, -d * 0.47], m.frame);
  sides((s) => {
    let from: [number, number, number] = [0, 0.1, -d * 0.45];
    for (let i = 1; i <= 24; i++) {
      const t = i / 24;
      const to: [number, number, number] = [s * w * 0.3 * t, 0.05 + Math.abs(Math.sin(t * Math.PI * 5)) * 0.16 * t, -d * 0.45 + t * d * 0.92];
      tube(g, from, to, 0.028, m.rubber);
      from = to;
    }
  });
};
const plyo: Builder = (g, w, d) => {
  box(g, [w * 0.55, 0.6, d * 0.55], [-w * 0.2, 0.3, -d * 0.2], m.wood);
  box(g, [w * 0.45, 0.45, d * 0.45], [w * 0.24, 0.23, -d * 0.02], m.wood);
  box(g, [w * 0.4, 0.3, d * 0.4], [-w * 0.1, 0.15, d * 0.28], m.wood);
};
const punchingBag: Builder = (g, w, d) => {
  box(g, [w * 0.8, 0.06, d * 0.5], [0, 0.03, -d * 0.2], m.frame);
  tube(g, [0, 0, -d * 0.3], [0, 2.3, -d * 0.3], 0.055);
  tube(g, [0, 2.3, -d * 0.3], [0, 2.3, d * 0.1], 0.045);
  tube(g, [0, 2.3, d * 0.1], [0, 1.75, d * 0.1], 0.008, m.silver);
  add(g, new THREE.CylinderGeometry(0.18, 0.18, 1.0, 24), red, [0, 1.22, d * 0.1]);
};
const medicineBalls: Builder = (g, w, d) => {
  sides((s) => box(g, [0.05, 1.1, d * 0.6], [s * w * 0.48, 0.55, 0], m.frame));
  [0.2, 0.55, 0.9].forEach((y, row) => {
    box(g, [w * 0.96, 0.03, 0.06], [0, y, -0.08], m.silver);
    box(g, [w * 0.96, 0.03, 0.06], [0, y, 0.08], m.silver);
    for (let i = 0; i < 3; i++) ball(g, 0.14, [-w * 0.3 + i * w * 0.3, y + 0.14, 0], [m.accent, red, m.pad][(i + row) % 3]);
  });
};
const boxingRing: Builder = (g, w, d) => {
  box(g, [w, 0.45, d], [0, 0.23, 0], m.frame);
  box(g, [w * 0.94, 0.02, d * 0.94], [0, 0.47, 0], matBlue);
  const x = w * 0.45, z = d * 0.45;
  [[-x, -z], [x, -z], [x, z], [-x, z]].forEach(([px, pz], i, all) => {
    add(g, new THREE.CylinderGeometry(0.07, 0.07, 1.4, 16), i % 2 ? red : matBlue, [px, 1.15, pz]);
    const [nx, nz] = all[(i + 1) % 4];
    [0.8, 1.15, 1.5].forEach((y, level) => tube(g, [px, y, pz], [nx, y, nz], 0.02, level === 1 ? white : red));
  });
};

const cadillac: Builder = (g, w, d) => {
  box(g, [w * 0.82, 0.14, d * 0.88], [0, 0.55, 0], m.pad);
  box(g, [w * 0.86, 0.08, d * 0.9], [0, 0.45, 0], m.wood);
  sides((s) => sides((t) => {
    tube(g, [s * w * 0.42, 0, t * d * 0.45], [s * w * 0.42, 2.1, t * d * 0.45], 0.022, m.silver);
  }));
  sides((s) => tube(g, [s * w * 0.42, 2.1, -d * 0.45], [s * w * 0.42, 2.1, d * 0.45], 0.022, m.silver));
  sides((t) => tube(g, [-w * 0.42, 2.1, t * d * 0.45], [w * 0.42, 2.1, t * d * 0.45], 0.022, m.silver));
  tube(g, [-w * 0.3, 1.35, -d * 0.45], [w * 0.3, 1.35, -d * 0.45], 0.025, m.wood);
};
const pilatesChair: Builder = (g, w, d) => {
  box(g, [w * 0.82, 0.55, d * 0.55], [0, 0.29, -d * 0.16], m.wood);
  box(g, [w * 0.86, 0.09, d * 0.6], [0, 0.61, -d * 0.16], m.pad);
  const pedal = box(g, [w * 0.7, 0.07, 0.2], [0, 0.28, d * 0.34], m.pad);
  pedal.rotation.x = 0.3;
  sides((s) => tube(g, [s * w * 0.3, 0.1, d * 0.06], [s * w * 0.3, 0.28, d * 0.34], 0.018, m.silver));
};
const ladderBarrel: Builder = (g, w, d) => {
  sides((s) => box(g, [0.05, 0.14, d * 0.9], [s * w * 0.4, 0.07, 0], m.wood));
  const barrel = add(g, new THREE.CylinderGeometry(0.3, 0.3, w * 0.7, 28, 1, false, 0, Math.PI), m.pad, [0, 0.65, d * 0.24]);
  barrel.rotation.z = Math.PI / 2;
  box(g, [w * 0.7, 0.55, 0.5], [0, 0.38, d * 0.24], m.wood);
  sides((s) => box(g, [0.05, 1.05, 0.05], [s * w * 0.36, 0.55, -d * 0.34], m.wood));
  [0.25, 0.45, 0.65, 0.85, 1.05].forEach((y) => tube(g, [-w * 0.36, y, -d * 0.34], [w * 0.36, y, -d * 0.34], 0.018, m.wood));
};
const yogaMat: Builder = (g, w, d) => {
  box(g, [w * 0.95, 0.015, d * 0.97], [0, 0.008, 0], matBlue);
  tube(g, [-w * 0.45, 0.07, -d * 0.46], [w * 0.45, 0.07, -d * 0.46], 0.06, matBlue);
};
const exerciseBall: Builder = (g, w) => void ball(g, w * 0.46, [0, w * 0.46, 0], m.accent);

const reception: Builder = (g, w, d) => {
  box(g, [w * 0.96, 1.05, d * 0.3], [0, 0.53, d * 0.3], m.wood);
  box(g, [w, 0.05, d * 0.46], [0, 1.08, d * 0.27], white);
  box(g, [w * 0.9, 0.05, d * 0.4], [0, 0.75, -d * 0.04], white);
  box(g, [w * 0.6, 0.08, 0.02], [0, 0.75, d * 0.46], m.accent);
  console_(g, 0.45, [w * 0.2, 1.0, -d * 0.04]);
};
const lockers: Builder = (g, w, d) => {
  const count = Math.max(1, Math.round(w / 0.4));
  const each = w / count;
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + each * (i + 0.5);
    [0.47, 1.39].forEach((y) => {
      box(g, [each * 0.96, 0.9, d * 0.92], [x, y, 0], m.silver);
      box(g, [0.02, 0.14, 0.02], [x + each * 0.3, y, d * 0.47], m.frame);
    });
  }
};
const changingBench: Builder = (g, w, d) => {
  [-0.26, 0, 0.26].forEach((p) => box(g, [w, 0.04, d * 0.22], [0, 0.45, p * d], m.wood));
  sides((s) => box(g, [0.05, 0.43, d * 0.8], [s * w * 0.42, 0.22, 0], m.frame));
};
const sofa: Builder = (g, w, d) => {
  box(g, [w * 0.98, 0.3, d * 0.85], [0, 0.24, 0.02], m.accent);
  box(g, [w * 0.98, 0.55, d * 0.24], [0, 0.6, -d * 0.36], m.accent);
  sides((s) => box(g, [w * 0.12, 0.28, d * 0.85], [s * w * 0.43, 0.52, 0.02], m.accent));
  sides((s) => box(g, [w * 0.36, 0.1, d * 0.6], [s * w * 0.18, 0.44, d * 0.08], m.pad));
};
const tableSet: Builder = (g, w, d) => {
  const top = Math.min(w, d) * 0.3;
  add(g, new THREE.CylinderGeometry(top, top, 0.04, 32), white, [0, 0.74, 0]);
  tube(g, [0, 0, 0], [0, 0.72, 0], 0.045, m.silver);
  [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([x, z]) => {
    const px = x * w * 0.38, pz = z * d * 0.38;
    box(g, [0.38, 0.05, 0.38], [px, 0.45, pz], m.wood);
    tube(g, [px, 0, pz], [px, 0.43, pz], 0.03);
    box(g, [x ? 0.05 : 0.36, 0.4, z ? 0.05 : 0.36], [px + x * 0.18, 0.68, pz + z * 0.18], m.wood);
  });
};
const waterCooler: Builder = (g, w, d) => {
  box(g, [w * 0.85, 1.0, d * 0.85], [0, 0.5, 0], white);
  add(g, new THREE.CylinderGeometry(w * 0.3, w * 0.3, 0.38, 24), glass, [0, 1.2, 0]);
  box(g, [w * 0.5, 0.16, 0.02], [0, 0.75, d * 0.44], m.accent);
};
const towelShelf: Builder = (g, w, d) => {
  sides((s) => box(g, [0.04, 1.6, d * 0.9], [s * w * 0.48, 0.8, 0], m.wood));
  [0.2, 0.65, 1.1, 1.55].forEach((y, row) => {
    box(g, [w * 0.96, 0.03, d * 0.9], [0, y, 0], m.wood);
    if (row < 3) for (let i = 0; i < 3; i++) tube(g, [-w * 0.28 + i * w * 0.28, y + 0.1, -d * 0.3], [-w * 0.28 + i * w * 0.28, y + 0.1, d * 0.3], 0.075, white);
  });
};
const mirror: Builder = (g, w, d) => {
  box(g, [w, 2.1, Math.max(0.03, d * 0.6)], [0, 1.1, 0], glass);
  [0.04, 2.16].forEach((y) => box(g, [w, 0.05, Math.max(0.05, d)], [0, y, 0], m.silver));
};
const partition: Builder = (g, w, d) => void box(g, [w, 2.2, Math.max(0.06, d)], [0, 1.1, 0], white);
const pillar: Builder = (g, w, d) => void box(g, [w, 2.7, d], [0, 1.35, 0], white);
const plant: Builder = (g, w) => {
  add(g, new THREE.CylinderGeometry(w * 0.34, w * 0.24, 0.42, 20), m.wood, [0, 0.21, 0]);
  ([[0, 0.78, 0, 0.34], [-0.2, 0.62, 0.08, 0.2], [0.18, 0.66, -0.1, 0.22], [0.02, 1.06, 0.04, 0.2]] as const)
    .forEach(([x, y, z, r]) => ball(g, r * w * 1.3, [x * w, y, z * w], leaf));
};
const verticalClimber: Builder = (g, w, d) => {
  box(g, [w * 0.6, 0.12, d * 0.8], [0, 0.07, 0], m.frame);
  tube(g, [0, 0.1, d * 0.1], [0, 2.3, -d * 0.36], 0.06);
  sides((s) => {
    tube(g, [s * w * 0.22, 0.12, d * 0.2], [s * w * 0.22, 2.1, -d * 0.3], 0.022, m.silver);
    box(g, [w * 0.18, 0.05, 0.22], [s * w * 0.22, s > 0 ? 0.6 : 0.4, d * 0.16], m.rubber);
    tube(g, [s * w * 0.4, s > 0 ? 1.55 : 1.75, -d * 0.16], [s * w * 0.22, s > 0 ? 1.55 : 1.75, -d * 0.2], 0.026, m.rubber);
  });
  console_(g, w * 0.34, [0, 2.3, -d * 0.34]);
  saddle(g, 0.95, d * 0.2, [0, 0.9, -d * 0.02]);
  feet(g, w * 0.9, [-d * 0.36, d * 0.36]);
};
const arcTrainer: Builder = (g, w, d) => {
  box(g, [w * 0.36, 0.14, d * 0.86], [0, 0.11, 0], m.frame);
  box(g, [w * 0.5, 0.55, d * 0.24], [0, 0.42, -d * 0.3], m.frame);
  tube(g, [0, 0.6, -d * 0.34], [0, 1.45, -d * 0.36], 0.055);
  console_(g, w * 0.5, [0, 1.56, -d * 0.37]);
  sides((s) => {
    tube(g, [s * w * 0.26, 0.5, -d * 0.2], [s * w * 0.26, 0.34 + (s > 0 ? 0.14 : 0), d * 0.18], 0.03, m.silver);
    box(g, [w * 0.2, 0.05, d * 0.2], [s * w * 0.26, 0.4 + (s > 0 ? 0.14 : 0), d * 0.18], m.rubber);
    tube(g, [s * w * 0.3, 0.6, -d * 0.24], [s * w * 0.4, 1.5, -d * 0.1 + s * 0.12], 0.024);
    tube(g, [s * w * 0.42, 0.05, d * 0.3], [s * w * 0.42, 0.85, d * 0.12], 0.02, m.silver);
  });
  feet(g, w * 0.85, [-d * 0.4, d * 0.4]);
};
const waterRower: Builder = (g, w, d) => {
  sides((s) => box(g, [0.06, 0.12, d * 0.94], [s * w * 0.26, 0.28, 0], m.wood));
  add(g, new THREE.CylinderGeometry(w * 0.34, w * 0.34, 0.2, 32), glass, [0, 0.42, -d * 0.34]);
  add(g, new THREE.CylinderGeometry(w * 0.36, w * 0.36, 0.03, 32), m.wood, [0, 0.54, -d * 0.34]);
  box(g, [w * 0.5, 0.07, 0.25], [0, 0.4, d * 0.18], m.pad);
  sides((s) => {
    const plate = box(g, [w * 0.2, 0.26, 0.04], [s * w * 0.18, 0.38, -d * 0.14], m.rubber);
    plate.rotation.x = -0.6;
  });
  tube(g, [-w * 0.26, 0.62, -d * 0.2], [w * 0.26, 0.62, -d * 0.2], 0.022, m.wood);
  console_(g, w * 0.3, [0, 0.78, -d * 0.24]);
  sides((s) => [-d * 0.44, d * 0.44].forEach((z) => box(g, [0.07, 0.24, 0.09], [s * w * 0.26, 0.12, z], m.wood)));
};
export const extraModels: Record<string, Builder> = {
  'Vertical Climber': verticalClimber,
  'Cross Trainer Arc': arcTrainer,
  'Water Rower': waterRower,
  'Chest Press': chestPress,
  'Incline Press': inclinePress,
  'Pec Deck': pecDeck,
  'Bench Press': benchStation(0),
  'Incline Bench Press': benchStation(0.5),
  'Decline Bench Press': benchStation(-0.3),
  'Lat Pulldown': latPulldown,
  'Seated Row': seatedRow,
  'Row Machine': rowMachine,
  'T-Bar Row': tBarRow,
  Pullover: pullover,
  'Assisted Chin Dip': assisted,
  'Shoulder Press': shoulderPress,
  'Lateral Raise': lateralRaise,
  'Biceps Curl': armPad(true),
  'Triceps Extension': armPad(false),
  'Seated Dip': seatedDip,
  'Preacher Curl': preacher,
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
  'Ab Bench': abBench,
  'Half Rack': halfRack,
  'Squat Stand': squatStand,
  'Smith Machine': smith,
  'Lifting Platform': platform,
  'Kettlebell Rack': kettlebells,
  'Plate Tree': plateTree,
  'Bar Holder': barHolder,
  'Flat Bench': flatBench,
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
