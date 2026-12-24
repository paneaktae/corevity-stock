import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Facing } from '../../../shared/space-facing';
import { cardioModels } from './cardio';
import { freeModels } from './free';
import { strengthModels } from './strength';
import { bake, box, material, materials as m, type Builder } from './parts';

export type { Builder } from './parts';

const crate = material(0x8a96a8, 0.7);
const other: Builder = (g, w, d) => {
  box(g, [w * 0.96, 0.1, d * 0.96], [0, 0.05, 0], m.frame);
  box(g, [w * 0.92, 0.6, d * 0.92], [0, 0.4, 0], crate, 0.02);
  box(g, [w * 0.96, 0.05, d * 0.96], [0, 0.72, 0], m.accent);
};
const builders: Record<string, Builder> = { ...cardioModels, ...strengthModels, ...freeModels, Other: other };

type Part = { geometry: THREE.BufferGeometry; material: THREE.Material };
/** Finished machines by type and size: a floor often holds many of the same one, and is redrawn on every change. */
const finished = new Map<string, Part[]>();
const keep = 160;

function partsOf(type: string, builder: Builder, width: number, depth: number) {
  const key = `${type}|${width.toFixed(3)}|${depth.toFixed(3)}`;
  let parts = finished.get(key);
  if (!parts) {
    const draft = new THREE.Group();
    builder(draft, width, depth);
    parts = bake(draft);
    if (finished.size >= keep) {
      const [oldest, dropped] = finished.entries().next().value!;
      dropped.forEach((part) => part.geometry.dispose());
      finished.delete(oldest);
    }
    finished.set(key, parts);
  }
  return parts;
}

/**
 * The model for a placed item: centred on its footprint (width along X, depth
 * along Z), standing on y = 0. Models are built facing the top of the plan (-Z);
 * the footprint is the turned one, so a quarter turn swaps width and depth back
 * before the model is built and then turns it.
 */
export function equipmentModel(type: string, width: number, depth: number, extra: Record<string, Builder> = {}, facing: Facing = 0) {
  const group = new THREE.Group();
  const builder = builders[type] ?? extra[type] ?? other;
  const quarter = facing % 180 !== 0;
  const inner = new THREE.Group();
  for (const part of partsOf(type, builder, quarter ? depth : width, quarter ? width : depth)) {
    const mesh = new THREE.Mesh(part.geometry, part.material);
    mesh.userData.shared = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    inner.add(mesh);
  }
  inner.rotation.y = (-facing * Math.PI) / 180;
  group.add(inner);
  return group;
}

/** Frees the graphics memory of all finished machines when the 3D view closes; they are uploaded again when next drawn. */
export function releaseMachines() {
  for (const parts of finished.values())
    for (const { geometry, material: mat } of parts) {
      geometry.dispose();
      const { map, emissiveMap } = mat as THREE.MeshStandardMaterial;
      map?.dispose();
      emissiveMap?.dispose();
      mat.dispose();
    }
}

/** Speckled rubber gym flooring; one repeat covers a square metre. */
export function rubberFloor() {
  const mat = new THREE.MeshStandardMaterial({ color: 0x5b616b, roughness: 0.95, side: THREE.DoubleSide });
  const pen = document.createElement('canvas').getContext('2d');
  if (!pen) return mat;
  pen.canvas.width = pen.canvas.height = 512;
  pen.fillStyle = '#5b616b';
  pen.fillRect(0, 0, 512, 512);
  // A fixed sequence, so that the floor looks the same each time it is drawn.
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 3200; i++) {
    pen.fillStyle = ['#4d535c', '#666d78', '#7d8591', '#525862'][i % 4];
    pen.globalAlpha = 0.55;
    pen.fillRect(next() * 512, next() * 512, 1 + next() * 3, 1 + next() * 3);
  }
  const map = new THREE.CanvasTexture(pen.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  mat.map = map;
  mat.color.set(0xffffff);
  return mat;
}

/** Soft indoor light with reflections, so that steel, paint and upholstery look different from each other. */
export function studioLight(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  const generator = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const target = generator.fromScene(room, 0.03);
  scene.environment = target.texture;
  scene.environmentIntensity = 0.75;
  room.dispose();
  generator.dispose();
  return target;
}
