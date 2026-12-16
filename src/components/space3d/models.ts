import * as THREE from 'three';
import { equipment } from '../../../shared/space-equipment';

/**
 * Simplified, recognisable models of the equipment types in the space designer.
 * Units are metres. A model is centred on its footprint (width along X, depth
 * along Z), stands on y = 0, and faces -Z (the top of the floor plan).
 */
const material = (color: number, roughness = 0.6, metalness = 0.1) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
export const materials = {
  frame: material(0x2b313c, 0.42, 0.65),
  silver: material(0xc3c9d2, 0.3, 0.85),
  rubber: material(0x16181d, 0.92, 0),
  pad: material(0x1f232b, 0.75, 0),
  accent: material(0x1769d2, 0.45, 0.25),
  red: material(0xc0392b, 0.5, 0.2),
  screen: material(0x0b1220, 0.15, 0.3),
  wood: material(0xb98a5a, 0.55, 0.05),
  plate: material(0x22262e, 0.55, 0.45),
};
const m = materials;

type Vec = [number, number, number];

function add(group: THREE.Object3D, geometry: THREE.BufferGeometry, mat: THREE.Material, position: Vec) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
const box = (g: THREE.Object3D, size: Vec, position: Vec, mat: THREE.Material) =>
  add(g, new THREE.BoxGeometry(...size), mat, position);
/** A round bar between two points. */
function tube(g: THREE.Object3D, from: Vec, to: Vec, radius: number, mat: THREE.Material = m.frame) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const direction = b.clone().sub(a);
  const mesh = add(g, new THREE.CylinderGeometry(radius, radius, direction.length(), 14), mat, [0, 0, 0]);
  mesh.position.copy(a.clone().add(b).multiplyScalar(0.5));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}
/** A wheel, drum or weight plate whose axle runs along X. */
function disc(g: THREE.Object3D, radius: number, thickness: number, position: Vec, mat: THREE.Material = m.plate) {
  const mesh = add(g, new THREE.CylinderGeometry(radius, radius, thickness, 32), mat, position);
  mesh.rotation.z = Math.PI / 2;
  return mesh;
}
function ring(g: THREE.Object3D, radius: number, thickness: number, position: Vec, mat: THREE.Material) {
  const mesh = add(g, new THREE.TorusGeometry(radius, thickness, 10, 36), mat, position);
  mesh.rotation.y = Math.PI / 2;
  return mesh;
}
function console_(g: THREE.Object3D, width: number, position: Vec) {
  const panel = box(g, [width, width * 0.6, 0.05], position, m.screen);
  panel.rotation.x = -0.35;
  box(g, [width * 0.5, 0.012, 0.012], [position[0], position[1] - width * 0.22, position[2] + 0.075], m.accent);
}
const sides = (fn: (side: -1 | 1) => void) => {
  fn(-1);
  fn(1);
};
/** Saddle with a seat post down to the frame. */
function saddle(g: THREE.Object3D, y: number, z: number, from: Vec) {
  tube(g, from, [0, y - 0.04, z], 0.028, m.silver);
  box(g, [0.18, 0.06, 0.27], [0, y, z], m.pad);
}
function cranks(g: THREE.Object3D, width: number, y: number, z: number) {
  disc(g, 0.08, width * 0.3, [0, y, z], m.silver);
  sides((s) => {
    const x = s * width * 0.22;
    tube(g, [x, y, z], [x, y - s * 0.14, z + s * 0.06], 0.012, m.silver);
    box(g, [0.11, 0.03, 0.09], [x + s * 0.05, y - s * 0.14, z + s * 0.06], m.rubber);
  });
}
function feet(g: THREE.Object3D, width: number, zs: number[]) {
  zs.forEach((z) => tube(g, [-width / 2, 0.04, z], [width / 2, 0.04, z], 0.035));
}
function barbell(g: THREE.Object3D, width: number, y: number, z: number, plates = true) {
  tube(g, [-width / 2, y, z], [width / 2, y, z], 0.015, m.silver);
  if (plates)
    sides((s) => {
      disc(g, 0.22, 0.05, [s * (width / 2 - 0.16), y, z]);
      disc(g, 0.17, 0.04, [s * (width / 2 - 0.1), y, z], m.accent);
    });
}
function dumbbell(g: THREE.Object3D, x: number, y: number, z: number, radius: number) {
  const bell = new THREE.Group();
  tube(bell, [0, 0, -0.11], [0, 0, 0.11], 0.016, m.silver);
  [-0.11, 0.11].forEach((end) => {
    const head = add(bell, new THREE.CylinderGeometry(radius, radius, 0.075, 6), m.plate, [0, 0, end]);
    head.rotation.x = Math.PI / 2;
  });
  bell.position.set(x, y, z);
  g.add(bell);
}
function weightStack(g: THREE.Object3D, x: number, z: number, width: number) {
  for (let i = 0; i < 14; i++) box(g, [width, 0.045, 0.14], [x, 0.14 + i * 0.052, z], m.plate);
  box(g, [width * 1.05, 0.05, 0.15], [x, 0.14 + 3 * 0.052, z], m.accent);
  sides((s) => tube(g, [x + s * width * 0.3, 0.05, z], [x + s * width * 0.3, 1.75, z], 0.014, m.silver));
}

type Builder = (g: THREE.Group, w: number, d: number) => void;

const treadmill: Builder = (g, w, d) => {
  box(g, [w * 0.86, 0.16, d * 0.8], [0, 0.12, d * 0.08], m.frame);
  box(g, [w * 0.6, 0.03, d * 0.72], [0, 0.215, d * 0.1], m.rubber);
  sides((s) => box(g, [w * 0.11, 0.05, d * 0.76], [s * w * 0.37, 0.22, d * 0.09], m.silver));
  box(g, [w * 0.86, 0.26, d * 0.2], [0, 0.17, -d * 0.39], m.frame);
  sides((s) => {
    tube(g, [s * w * 0.38, 0.2, -d * 0.34], [s * w * 0.38, 1.28, -d * 0.4], 0.04);
    tube(g, [s * w * 0.38, 1.0, -d * 0.37], [s * w * 0.38, 1.0, -d * 0.08], 0.024, m.silver);
  });
  tube(g, [-w * 0.38, 1.1, -d * 0.38], [w * 0.38, 1.1, -d * 0.38], 0.026);
  console_(g, w * 0.66, [0, 1.38, -d * 0.41]);
};
const skillMill: Builder = (g, w, d) => {
  for (let i = 0; i < 22; i++) {
    const t = i / 21;
    const z = d * (0.36 - t * 0.72);
    const slat = box(g, [w * 0.6, 0.04, d * 0.04], [0, 0.2 + 0.34 * t * t, z], m.rubber);
    slat.rotation.x = Math.atan((0.68 * t) / (d * 0.72));
  }
  sides((s) => {
    const x = s * w * 0.38;
    for (let i = 0; i < 6; i++) {
      const a = i / 6, b = (i + 1) / 6;
      tube(g, [x, 0.14 + 0.34 * a * a, d * (0.4 - a * 0.8)], [x, 0.14 + 0.34 * b * b, d * (0.4 - b * 0.8)], 0.055);
    }
    tube(g, [x, 0.45, -d * 0.38], [x, 1.25, -d * 0.34], 0.035);
    tube(g, [x, 1.25, -d * 0.34], [x, 1.0, d * 0.2], 0.028, m.silver);
    tube(g, [x, 1.0, d * 0.2], [x, 0.2, d * 0.36], 0.028);
  });
  tube(g, [-w * 0.38, 1.25, -d * 0.34], [w * 0.38, 1.25, -d * 0.34], 0.028);
  console_(g, w * 0.4, [0, 1.38, -d * 0.36]);
  feet(g, w * 0.82, [-d * 0.4, d * 0.4]);
};
const climbMill: Builder = (g, w, d) => {
  box(g, [w * 0.84, 0.2, d * 0.9], [0, 0.11, 0], m.frame);
  for (let i = 0; i < 5; i++) {
    const rise = 0.2 + i * 0.16;
    box(g, [w * 0.66, 0.05, d * 0.13], [0, rise + 0.05, d * (0.26 - i * 0.12)], m.rubber);
    box(g, [w * 0.66, 0.13, 0.02], [0, rise - 0.02, d * (0.2 - i * 0.12)], m.silver);
  }
  box(g, [w * 0.84, 1.05, d * 0.2], [0, 0.62, -d * 0.36], m.frame);
  sides((s) => {
    const x = s * w * 0.42;
    tube(g, [x, 0.2, d * 0.4], [x, 1.15, d * 0.3], 0.03);
    tube(g, [x, 1.15, d * 0.3], [x, 1.9, -d * 0.28], 0.03, m.silver);
    tube(g, [x, 1.9, -d * 0.28], [x, 1.1, -d * 0.36], 0.03);
    box(g, [0.03, 0.34, d * 0.5], [x, 0.5, -d * 0.02], m.accent);
  });
  console_(g, w * 0.6, [0, 1.95, -d * 0.34]);
};
const elliptical: Builder = (g, w, d) => {
  disc(g, 0.33, w * 0.24, [0, 0.42, d * 0.3], m.frame);
  disc(g, 0.2, w * 0.27, [0, 0.42, d * 0.3], m.accent);
  box(g, [w * 0.3, 0.12, d * 0.82], [0, 0.11, 0], m.frame);
  tube(g, [0, 0.15, -d * 0.3], [0, 1.4, -d * 0.36], 0.055);
  console_(g, w * 0.5, [0, 1.52, -d * 0.37]);
  sides((s) => {
    const x = s * w * 0.27;
    const lift = s > 0 ? 0.1 : -0.02;
    tube(g, [x, 0.42 - lift, d * 0.3], [x, 0.3 + lift, -d * 0.26], 0.028, m.silver);
    box(g, [w * 0.2, 0.05, d * 0.2], [x, 0.36 + lift * 0.5, -d * 0.02 + s * 0.08], m.rubber);
    tube(g, [x, 0.3 + lift, -d * 0.26], [s * w * 0.36, 1.55, -d * 0.2 + s * 0.14], 0.022);
    tube(g, [s * w * 0.36, 1.25, -d * 0.23 + s * 0.11], [s * w * 0.36, 1.55, -d * 0.2 + s * 0.14], 0.03, m.rubber);
  });
  feet(g, w * 0.8, [-d * 0.4, d * 0.4]);
};
const recumbentBike: Builder = (g, w, d) => {
  box(g, [w * 0.24, 0.12, d * 0.85], [0, 0.11, 0], m.frame);
  disc(g, 0.27, w * 0.34, [0, 0.4, -d * 0.27], m.frame);
  disc(g, 0.16, w * 0.37, [0, 0.4, -d * 0.27], m.accent);
  cranks(g, w, 0.4, -d * 0.27);
  tube(g, [0, 0.15, d * 0.2], [0, 0.48, d * 0.22], 0.045);
  box(g, [w * 0.55, 0.09, d * 0.22], [0, 0.52, d * 0.22], m.pad);
  const back = box(g, [w * 0.55, 0.55, 0.08], [0, 0.86, d * 0.36], m.pad);
  back.rotation.x = 0.28;
  sides((s) => tube(g, [s * w * 0.34, 0.5, d * 0.1], [s * w * 0.34, 0.68, d * 0.32], 0.022, m.silver));
  tube(g, [0, 0.4, -d * 0.32], [0, 1.02, -d * 0.36], 0.035);
  console_(g, w * 0.55, [0, 1.12, -d * 0.36]);
  feet(g, w * 0.85, [-d * 0.4, d * 0.4]);
};
const uprightBike: Builder = (g, w, d) => {
  box(g, [w * 0.18, 0.1, d * 0.78], [0, 0.1, 0], m.frame);
  disc(g, 0.24, w * 0.3, [0, 0.38, -d * 0.16], m.frame);
  disc(g, 0.14, w * 0.33, [0, 0.38, -d * 0.16], m.accent);
  cranks(g, w, 0.38, -d * 0.16);
  saddle(g, 0.98, d * 0.22, [0, 0.14, d * 0.12]);
  tube(g, [0, 0.14, -d * 0.3], [0, 1.15, -d * 0.3], 0.04);
  tube(g, [-w * 0.4, 1.15, -d * 0.3], [w * 0.4, 1.15, -d * 0.3], 0.02, m.rubber);
  console_(g, w * 0.45, [0, 1.3, -d * 0.32]);
  feet(g, w * 0.9, [-d * 0.4, d * 0.4]);
};
const spinningBike: Builder = (g, w, d) => {
  disc(g, 0.25, 0.06, [0, 0.36, -d * 0.24], m.silver);
  ring(g, 0.24, 0.02, [0, 0.36, -d * 0.24], m.red);
  tube(g, [0, 0.08, d * 0.3], [0, 0.45, d * 0.02], 0.035, m.red);
  tube(g, [0, 0.45, d * 0.02], [0, 0.66, -d * 0.24], 0.035, m.red);
  tube(g, [0, 0.36, -d * 0.24], [0, 1.02, -d * 0.26], 0.03);
  cranks(g, w, 0.45, d * 0.02);
  saddle(g, 0.95, d * 0.2, [0, 0.45, d * 0.04]);
  tube(g, [-w * 0.34, 1.02, -d * 0.26], [w * 0.34, 1.02, -d * 0.26], 0.018, m.rubber);
  sides((s) => tube(g, [s * w * 0.34, 1.02, -d * 0.26], [s * w * 0.34, 1.06, -d * 0.42], 0.018, m.rubber));
  feet(g, w * 0.95, [-d * 0.36, d * 0.34]);
};
const airBike: Builder = (g, w, d) => {
  const z = -d * 0.2;
  ring(g, 0.34, 0.022, [0, 0.48, z], m.frame);
  ring(g, 0.24, 0.012, [0, 0.48, z], m.silver);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const blade = box(g, [w * 0.18, 0.2, 0.012], [0, 0.48 + Math.sin(a) * 0.19, z + Math.cos(a) * 0.19], m.silver);
    blade.rotation.x = -a;
  }
  disc(g, 0.07, w * 0.3, [0, 0.48, z], m.red);
  box(g, [w * 0.16, 0.1, d * 0.75], [0, 0.1, 0.02], m.frame);
  cranks(g, w, 0.4, d * 0.1);
  saddle(g, 0.96, d * 0.28, [0, 0.12, d * 0.16]);
  sides((s) => {
    tube(g, [s * w * 0.2, 0.48, z], [s * w * 0.36, 1.3, z + 0.08], 0.024);
    tube(g, [s * w * 0.36, 1.12, z + 0.06], [s * w * 0.36, 1.34, z + 0.09], 0.032, m.rubber);
  });
  tube(g, [0, 0.5, z + 0.3], [0, 1.2, z + 0.1], 0.028);
  console_(g, w * 0.3, [0, 1.3, z + 0.08]);
  feet(g, w * 0.9, [-d * 0.4, d * 0.4]);
};
const armBike: Builder = (g, w, d) => {
  box(g, [w * 0.22, 0.1, d * 0.85], [0, 0.09, 0], m.frame);
  tube(g, [0, 0.1, -d * 0.3], [0, 1.0, -d * 0.3], 0.06);
  disc(g, 0.17, w * 0.3, [0, 1.05, -d * 0.3], m.frame);
  cranks(g, w, 1.05, -d * 0.3);
  console_(g, w * 0.34, [0, 1.34, -d * 0.34]);
  tube(g, [0, 0.1, d * 0.24], [0, 0.48, d * 0.24], 0.05);
  box(g, [w * 0.55, 0.09, d * 0.3], [0, 0.52, d * 0.22], m.pad);
  box(g, [w * 0.55, 0.55, 0.08], [0, 0.86, d * 0.39], m.pad);
  feet(g, w * 0.85, [-d * 0.4, d * 0.4]);
};
const rower: Builder = (g, w, d) => {
  box(g, [w * 0.18, 0.07, d * 0.72], [0, 0.3, d * 0.12], m.silver);
  disc(g, 0.27, w * 0.34, [0, 0.42, -d * 0.34], m.frame);
  disc(g, 0.2, w * 0.37, [0, 0.42, -d * 0.34], m.rubber);
  box(g, [w * 0.42, 0.07, 0.25], [0, 0.39, d * 0.2], m.pad);
  sides((s) => {
    const plate = box(g, [w * 0.2, 0.26, 0.04], [s * w * 0.18, 0.36, -d * 0.17], m.rubber);
    plate.rotation.x = -0.6;
  });
  tube(g, [-w * 0.24, 0.62, -d * 0.2], [w * 0.24, 0.62, -d * 0.2], 0.018, m.rubber);
  tube(g, [0, 0.55, -d * 0.3], [0, 0.62, -d * 0.2], 0.006, m.silver);
  tube(g, [0, 0.4, -d * 0.34], [0, 0.98, -d * 0.24], 0.025);
  console_(g, w * 0.34, [0, 1.05, -d * 0.23]);
  tube(g, [0, 0.04, d * 0.47], [0, 0.3, d * 0.46], 0.035);
  tube(g, [0, 0.04, -d * 0.4], [0, 0.34, -d * 0.36], 0.05);
  feet(g, w * 0.85, [-d * 0.4, d * 0.47]);
};
const ski: Builder = (g, w, d) => {
  box(g, [w * 0.9, 0.05, d * 0.55], [0, 0.03, d * 0.18], m.rubber);
  box(g, [w * 0.18, 2.05, 0.11], [0, 1.03, -d * 0.3], m.frame);
  disc(g, 0.24, w * 0.3, [0, 1.75, -d * 0.36], m.rubber);
  console_(g, w * 0.34, [0, 1.38, -d * 0.2]);
  sides((s) => {
    tube(g, [s * w * 0.3, 2.05, -d * 0.26], [s * w * 0.3, 1.15, -d * 0.04], 0.006, m.silver);
    tube(g, [s * w * 0.3, 1.17, -d * 0.04], [s * w * 0.3, 1.02, -d * 0.02], 0.026, m.rubber);
  });
  tube(g, [-w * 0.34, 2.06, -d * 0.27], [w * 0.34, 2.06, -d * 0.27], 0.022);
  feet(g, w * 0.95, [-d * 0.4, -d * 0.1]);
};
const stepper: Builder = (g, w, d) => {
  box(g, [w * 0.7, 0.18, d * 0.6], [0, 0.11, d * 0.05], m.frame);
  sides((s) => {
    box(g, [w * 0.3, 0.06, d * 0.45], [s * w * 0.2, s > 0 ? 0.36 : 0.26, d * 0.1], m.rubber);
    tube(g, [s * w * 0.42, 0.2, -d * 0.3], [s * w * 0.42, 1.2, -d * 0.3], 0.03);
    tube(g, [s * w * 0.42, 1.2, -d * 0.3], [s * w * 0.42, 1.05, d * 0.22], 0.025, m.silver);
  });
  tube(g, [0, 0.2, -d * 0.36], [0, 1.4, -d * 0.34], 0.045);
  console_(g, w * 0.55, [0, 1.52, -d * 0.36]);
  feet(g, w * 0.9, [-d * 0.36, d * 0.38]);
};
const pinMachine: Builder = (g, w, d) => {
  const back = -d * 0.38;
  sides((s) => {
    tube(g, [s * w * 0.3, 0, back], [s * w * 0.3, 1.85, back], 0.04, m.silver);
    tube(g, [s * w * 0.44, 0.05, back], [s * w * 0.44, 0.05, d * 0.4], 0.04);
  });
  tube(g, [-w * 0.3, 1.85, back], [w * 0.3, 1.85, back], 0.04, m.silver);
  box(g, [w * 0.56, 1.5, 0.02], [0, 0.95, back - 0.11], m.accent);
  weightStack(g, 0, back, w * 0.34);
  feet(g, w * 0.88, [back, d * 0.4]);
  tube(g, [0, 0.06, d * 0.14], [0, 0.46, d * 0.14], 0.05);
  box(g, [w * 0.34, 0.09, d * 0.24], [0, 0.5, d * 0.16], m.pad);
  const rest = box(g, [w * 0.3, 0.62, 0.09], [0, 0.88, d * 0.02], m.pad);
  rest.rotation.x = -0.08;
  tube(g, [0, 0.1, back], [0, 1.15, -d * 0.04], 0.035);
  sides((s) => {
    tube(g, [s * w * 0.1, 1.5, back], [s * w * 0.36, 1.35, -d * 0.02], 0.03);
    tube(g, [s * w * 0.36, 1.35, -d * 0.02], [s * w * 0.38, 0.95, d * 0.16], 0.03);
    tube(g, [s * w * 0.38, 0.95, d * 0.16], [s * w * 0.24, 0.95, d * 0.18], 0.024, m.rubber);
  });
};
const plateMachine: Builder = (g, w, d) => {
  sides((s) => {
    const x = s * w * 0.34;
    tube(g, [x, 0.05, -d * 0.4], [x, 0.05, d * 0.4], 0.045);
    tube(g, [x, 0.05, -d * 0.36], [x, 1.45, -d * 0.12], 0.045, m.red);
    tube(g, [x, 1.45, -d * 0.12], [x, 0.05, d * 0.1], 0.045, m.red);
    tube(g, [x, 1.3, -d * 0.12], [s * w * 0.24, 1.0, d * 0.22], 0.03);
    tube(g, [s * w * 0.24, 1.0, d * 0.22], [s * w * 0.14, 1.0, d * 0.24], 0.026, m.rubber);
    tube(g, [x, 1.2, -d * 0.08], [s * w * 0.5, 1.2, -d * 0.08], 0.025, m.silver);
    disc(g, 0.22, 0.05, [s * w * 0.42, 1.2, -d * 0.08]);
    disc(g, 0.22, 0.05, [s * w * 0.47, 1.2, -d * 0.08]);
    tube(g, [x, 0.3, d * 0.34], [s * w * 0.48, 0.3, d * 0.34], 0.02, m.silver);
    disc(g, 0.18, 0.045, [s * w * 0.45, 0.3, d * 0.34], m.accent);
  });
  feet(g, w * 0.7, [-d * 0.4, d * 0.4]);
  tube(g, [-w * 0.34, 1.45, -d * 0.12], [w * 0.34, 1.45, -d * 0.12], 0.04, m.red);
  tube(g, [0, 0.05, d * 0.16], [0, 0.46, d * 0.16], 0.05);
  box(g, [w * 0.3, 0.09, d * 0.2], [0, 0.5, d * 0.18], m.pad);
  const rest = box(g, [w * 0.26, 0.64, 0.09], [0, 0.88, d * 0.05], m.pad);
  rest.rotation.x = -0.12;
};
const cableStation: Builder = (g, w, d) => {
  sides((s) => {
    const x = s * w * 0.4;
    sides((t) => tube(g, [x + t * 0.1, 0, -d * 0.2], [x + t * 0.1, 2.3, -d * 0.2], 0.035));
    weightStack(g, x, -d * 0.2, 0.17);
    tube(g, [x, 0.04, -d * 0.45], [x, 0.04, d * 0.4], 0.045);
    tube(g, [x, 2.3, -d * 0.2], [x, 2.3, d * 0.02], 0.03);
    disc(g, 0.07, 0.03, [x, 2.24, d * 0.02], m.silver);
    tube(g, [x, 2.22, d * 0.02], [x * 0.9, 1.3, d * 0.06], 0.006, m.silver);
    ring(g, 0.06, 0.012, [x * 0.9, 1.24, d * 0.06], m.rubber);
  });
  tube(g, [-w * 0.4, 2.3, -d * 0.2], [w * 0.4, 2.3, -d * 0.2], 0.05);
  tube(g, [-w * 0.2, 2.42, -d * 0.2], [w * 0.2, 2.42, -d * 0.2], 0.022, m.silver);
  box(g, [w * 0.3, 0.2, 0.05], [0, 2.14, -d * 0.2], m.accent);
  // Smith bar guided between the two columns.
  barbell(g, w * 0.78, 1.15, d * 0.06, false);
  sides((s) => tube(g, [s * w * 0.3, 0, d * 0.06], [s * w * 0.3, 2.3, -d * 0.2], 0.018, m.silver));
};
const rack: Builder = (g, w, d) => {
  const x = w * 0.28;
  sides((s) => {
    sides((t) => {
      box(g, [0.07, 2.25, 0.07], [s * x, 1.125, t * d * 0.3], m.frame);
      box(g, [0.075, 0.05, 0.11], [s * x, 1.4, t * d * 0.3 + 0.06], m.red);
    });
    tube(g, [s * x, 2.22, -d * 0.3], [s * x, 2.22, d * 0.3], 0.035);
    box(g, [0.06, 0.05, d * 0.6], [s * x, 0.85, 0], m.silver);
    box(g, [0.09, 0.05, d * 0.9], [s * x, 0.025, 0], m.frame);
    disc(g, 0.22, 0.05, [s * (x + 0.08), 0.5, -d * 0.3]);
    disc(g, 0.17, 0.05, [s * (x + 0.08), 0.95, -d * 0.3], m.accent);
  });
  tube(g, [-x, 2.22, -d * 0.3], [x, 2.22, -d * 0.3], 0.035);
  tube(g, [-x, 2.28, d * 0.3], [x, 2.28, d * 0.3], 0.02, m.silver);
  barbell(g, w * 0.98, 1.45, d * 0.34);
};
const barbellRack: Builder = (g, w, d) => {
  sides((s) => {
    const x = s * w * 0.3;
    box(g, [0.07, 1.35, 0.07], [x, 0.68, -d * 0.1], m.frame);
    box(g, [0.09, 0.05, d * 0.95], [x, 0.025, 0], m.frame);
    for (let i = 0; i < 4; i++) box(g, [0.05, 0.04, 0.2], [x, 0.36 + i * 0.3, d * 0.03], m.silver);
  });
  for (let i = 0; i < 4; i++) barbell(g, w * 0.96, 0.4 + i * 0.3, d * 0.1, true);
};
const dumbbellRack: Builder = (g, w, d) => {
  sides((s) => box(g, [0.06, 0.95, d * 0.8], [s * w * 0.47, 0.48, 0], m.frame));
  [[0.42, d * 0.14], [0.82, -d * 0.12]].forEach(([y, z]) => {
    box(g, [w * 0.94, 0.04, d * 0.46], [0, y, z], m.silver);
    const count = Math.max(2, Math.floor((w * 0.9) / 0.22));
    for (let i = 0; i < count; i++) {
      const x = -w * 0.43 + (i * w * 0.86) / (count - 1);
      const radius = 0.06 + (i / count) * 0.035;
      dumbbell(g, x, y + 0.02 + radius * 0.87, z, radius);
    }
  });
};
const bench: Builder = (g, w, d) => {
  box(g, [w * 0.45, 0.09, d * 0.36], [0, 0.45, d * 0.22], m.pad);
  const back = box(g, [w * 0.45, 0.09, d * 0.54], [0, 0.66, -d * 0.2], m.pad);
  back.rotation.x = 0.5;
  tube(g, [0, 0.36, -d * 0.4], [0, 0.36, d * 0.36], 0.045);
  tube(g, [0, 0.36, -d * 0.22], [0, 0.66, -d * 0.2], 0.03, m.silver);
  [-d * 0.36, d * 0.34].forEach((z) => tube(g, [0, 0.04, z], [0, 0.38, z], 0.045));
  feet(g, w * 0.95, [-d * 0.38]);
  feet(g, w * 0.7, [d * 0.36]);
};
const reformer: Builder = (g, w, d) => {
  sides((s) => {
    box(g, [0.07, 0.12, d * 0.94], [s * w * 0.42, 0.34, 0], m.wood);
    [-d * 0.44, d * 0.44].forEach((z) => box(g, [0.08, 0.34, 0.09], [s * w * 0.42, 0.17, z], m.wood));
    box(g, [w * 0.18, 0.13, 0.09], [s * w * 0.2, 0.52, d * 0.02], m.pad);
    tube(g, [s * w * 0.36, 0.34, -d * 0.4], [s * w * 0.36, 0.78, -d * 0.36], 0.02, m.silver);
  });
  tube(g, [-w * 0.36, 0.78, -d * 0.36], [w * 0.36, 0.78, -d * 0.36], 0.028, m.rubber);
  box(g, [w * 0.74, 0.1, d * 0.36], [0, 0.42, d * 0.14], m.pad);
  box(g, [w * 0.3, 0.07, d * 0.08], [0, 0.5, d * 0.28], m.accent);
  for (let i = 0; i < 4; i++) tube(g, [-w * 0.18 + i * w * 0.12, 0.34, -d * 0.4], [-w * 0.18 + i * w * 0.12, 0.34, -d * 0.04], 0.012, m.silver);
  box(g, [w * 0.84, 0.12, 0.08], [0, 0.34, d * 0.46], m.wood);
  box(g, [w * 0.84, 0.12, 0.08], [0, 0.34, -d * 0.46], m.wood);
  sides((s) => tube(g, [s * w * 0.34, 0.4, d * 0.46], [s * w * 0.34, 0.9, d * 0.46], 0.018, m.silver));
};
const other: Builder = (g, w, d) => {
  box(g, [w * 0.92, 0.7, d * 0.92], [0, 0.35, 0], material(0x8a96a8, 0.7));
  box(g, [w * 0.94, 0.05, d * 0.94], [0, 0.72, 0], m.accent);
};

export const toolkit = { THREE, add, box, tube, disc, ring, console_, sides, saddle, feet, barbell, dumbbell, weightStack, material, materials };
export type { Builder };

const builders: Record<string, Builder> = {
  Treadmills: treadmill,
  'Skill Mill': skillMill,
  ClimbMill: climbMill,
  Elliptical: elliptical,
  'Recumbent Bike': recumbentBike,
  'Upright Bike': uprightBike,
  'Spinning Bike': spinningBike,
  'Air Bike': airBike,
  'Arm Bike': armBike,
  Rowwing: rower,
  Ski: ski,
  Stepper: stepper,
  'Machine Pin': pinMachine,
  'Plate Load': plateMachine,
  'Station/Cable/Smith': cableStation,
  Rack: rack,
  'Barbell+Rack': barbellRack,
  'Dumbbell+Rack': dumbbellRack,
  Bench: bench,
  Pilatis: reformer,
  Other: other,
};

const normalShape = new Map(equipment.map((entry) => [entry.key, Math.sign(entry.w - entry.d)]));

/**
 * The model for a placed item. The floor plan only stores width and depth, so a
 * footprint turned against the type's normal shape means the item was rotated.
 */
export function equipmentModel(type: string, width: number, depth: number, extra: Record<string, Builder> = {}) {
  const group = new THREE.Group();
  const builder = builders[type] ?? extra[type] ?? other;
  const shape = normalShape.get(type) ?? 0;
  const turned = shape !== 0 && Math.sign(width - depth) === -shape;
  const inner = new THREE.Group();
  builder(inner, turned ? depth : width, turned ? width : depth);
  if (turned) inner.rotation.y = Math.PI / 2;
  group.add(inner);
  return group;
}
