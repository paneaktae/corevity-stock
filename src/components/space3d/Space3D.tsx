import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { equipmentModel, releaseMachines, rubberFloor, studioLight } from './models';
import { extraModels } from './extra';
import { facingOf, turnClockwise, turnCounterClockwise, type Facing } from '../../../shared/space-facing';
import { insideSpans, outwardNormals, rectOutline, type Point } from '../../../shared/space-room';

type Item = { id: string; type: string; label: string; x: number; y: number; w: number; d: number; facing?: Facing };
type View = 'angle' | 'top' | 'eye';
type Stage = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  floor: THREE.MeshStandardMaterial;
  view: THREE.PerspectiveCamera;
  controls: OrbitControls;
  render: () => void;
  /** Machines that can be tapped. */
  pickable: THREE.Object3D[];
};

/** A name tag that always faces the camera. */
function nameTag(text: string) {
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d')!;
  const font = '600 40px sans-serif';
  pen.font = font;
  const shown = text.length > 28 ? `${text.slice(0, 27)}…` : text;
  canvas.width = Math.ceil(pen.measureText(shown).width) + 36;
  canvas.height = 62;
  pen.font = font;
  pen.fillStyle = 'rgba(255,255,255,0.92)';
  pen.beginPath();
  pen.roundRect(0, 0, canvas.width, canvas.height, 16);
  pen.fill();
  pen.fillStyle = '#1b2433';
  pen.textBaseline = 'middle';
  pen.fillText(shown, 18, canvas.height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
  sprite.scale.set(canvas.width / 300, canvas.height / 300, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/**
 * Three-dimensional view of one floor. Items are arranged in the 2D plan; here
 * they can be looked at from any side. Plan centimetres become scene metres.
 */
export default function Space3D({
  roomW,
  roomD,
  outline,
  items,
  overlapping,
  selectedId,
  onSelect,
  onFace,
  labels,
}: {
  roomW: number;
  roomD: number;
  /** Corners of a room that is not a rectangle. */
  outline?: Point[];
  items: Item[];
  overlapping: Set<string>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onFace: (id: string, facing: Facing) => void;
  labels: {
    angle: string; top: string; eye: string; names: string; hint: string; unsupported: string;
    facing: string; north: string; east: string; south: string; west: string; left: string; right: string;
  };
}) {
  const select = useRef(onSelect);
  select.current = onSelect;
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const shownRoom = useRef('');
  const [showNames, setShowNames] = useState(false);
  const [failed, setFailed] = useState(false);

  // The renderer, light and camera live as long as the view; only the contents below are rebuilt.
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // Nothing moves while looking around, so shadows are only worked out when the contents change.
    renderer.shadowMap.autoUpdate = false;
    element.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe9edf3);
    const surroundings = studioLight(renderer, scene);
    const sun = new THREE.DirectionalLight(0xffffff, 1.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.012;
    scene.add(sun, sun.target);
    const floor = rubberFloor();

    const view = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
    const controls = new OrbitControls(view, renderer.domElement);
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 0.8;
    const render = () => renderer.render(scene, view);
    const built: Stage = { renderer, scene, sun, floor, view, controls, render, pickable: [] };
    stage.current = built;
    const resize = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      view.aspect = width / height;
      view.updateProjectionMatrix();
      render();
    };
    resize();
    controls.addEventListener('change', render);
    // A tap (not a drag) on a machine selects it; a tap on the floor clears it.
    const ray = new THREE.Raycaster();
    let down: { x: number; y: number } | null = null;
    const onDown = (event: PointerEvent) => { down = { x: event.clientX, y: event.clientY }; };
    const onUp = (event: PointerEvent) => {
      if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) return;
      down = null;
      const box = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1), view);
      const hit = ray.intersectObjects(built.pickable, true)[0];
      let found: THREE.Object3D | null = hit?.object ?? null;
      while (found && !found.userData.id) found = found.parent;
      select.current(found ? (found.userData.id as string) : null);
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);
    const observer = new ResizeObserver(resize);
    observer.observe(element);

    return () => {
      stage.current = null;
      shownRoom.current = '';
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      observer.disconnect();
      controls.dispose();
      floor.map?.dispose();
      floor.dispose();
      surroundings.dispose();
      releaseMachines();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  const look = useCallback((mode: View) => {
    const current = stage.current;
    if (!current) return;
    const { view, controls } = current;
    const W = roomW / 100, D = roomD / 100, size = Math.max(W, D);
    // Pull back far enough for the whole room on narrow (phone) screens.
    const fit = Math.max(1, 1.25 / view.aspect);
    controls.target.set(W / 2, mode === 'eye' ? 1.1 : 0, mode === 'eye' ? D * 0.3 : D / 2);
    if (mode === 'top') view.position.set(W / 2, size * 1.35 * fit + 1.5, D / 2 + 0.01);
    else if (mode === 'eye') view.position.set(W / 2, 1.65, D * 1.02 + 1.2 * fit);
    else view.position.set(W / 2 + size * 0.42 * fit, size * 0.6 * fit + 1.4, D / 2 + size * 0.72 * fit + 0.6);
    controls.update();
    current.render();
  }, [roomW, roomD]);

  useEffect(() => {
    const current = stage.current;
    if (!current) return;
    const { scene, sun, renderer, controls } = current;
    const W = roomW / 100;
    const D = roomD / 100;
    const size = Math.max(W, D);
    sun.position.set(W * 0.9, size + 4, D * 1.1);
    sun.target.position.set(W / 2, 0, D / 2);
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.1, far: size * 4 + 10 });
    sun.shadow.camera.updateProjectionMatrix();
    controls.maxDistance = size * 4 + 6;
    const world = new THREE.Group();
    current.pickable = [];

    const flat = (w: number, d: number, color: number, x: number, z: number, y: number) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      world.add(mesh);
      return mesh;
    };
    const corners = outline ?? rectOutline(roomW, roomD);
    // The floor takes the shape of the room (scene x = plan x, scene z = plan y).
    const floorShape = new THREE.Shape(corners.map((corner) => new THREE.Vector2(corner.x / 100, corner.y / 100)));
    const floorMesh = new THREE.Mesh(new THREE.ShapeGeometry(floorShape), current.floor);
    floorMesh.rotation.x = Math.PI / 2;
    floorMesh.receiveShadow = true;
    world.add(floorMesh);
    // One-metre lines help judge distances, only where there is floor.
    const points: number[] = [];
    for (let x = 1; x < W; x++) for (const [from, to] of insideSpans(corners, 'x', x * 100)) points.push(x, 0.003, from / 100, x, 0.003, to / 100);
    for (let z = 1; z < D; z++) for (const [from, to] of insideSpans(corners, 'y', z * 100)) points.push(from / 100, 0.003, z, to / 100, 0.003, z);
    const grid = new THREE.BufferGeometry();
    grid.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    world.add(new THREE.LineSegments(grid, new THREE.LineBasicMaterial({ color: 0x848c99 })));
    const wall = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.9 });
    // Walls facing away from the camera (up and left on the plan) are tall; the rest stay low so we can look in.
    const normals = outwardNormals(corners);
    corners.forEach((a, index) => {
      const b = corners[(index + 1) % corners.length];
      const length = Math.hypot(b.x - a.x, b.y - a.y) / 100;
      if (length < 0.02) return;
      const normal = normals[index];
      const tall = normal.x + normal.y < -0.01;
      const thickness = tall ? 0.1 : 0.08;
      const height = tall ? 2.7 : 0.12;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(length + thickness, height, thickness), wall);
      // Sit just outside the room, centred on the wall line.
      mesh.position.set((a.x + b.x) / 200 + normal.x * thickness / 2, height / 2, (a.y + b.y) / 200 + normal.y * thickness / 2);
      mesh.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
      mesh.receiveShadow = true;
      world.add(mesh);
    });

    for (const item of items) {
      const x = (item.x + item.w / 2) / 100;
      const z = (item.y + item.d / 2) / 100;
      if (overlapping.has(item.id)) flat(item.w / 100, item.d / 100, 0xd9534f, x, z, 0.006);
      const model = equipmentModel(item.type, item.w / 100, item.d / 100, extraModels, facingOf(item));
      model.position.set(x, 0, z);
      model.userData.id = item.id;
      world.add(model);
      current.pickable.push(model);
      if (item.id === selectedId) {
        // A blue plate under the chosen machine, with an arrow on the side it faces.
        flat(item.w / 100 + 0.12, item.d / 100 + 0.12, 0x2f6fed, x, z, 0.008);
        const sideX = [0, 1, 0, -1][facingOf(item) / 90];
        const sideZ = [-1, 0, 1, 0][facingOf(item) / 90];
        const reach = (sideX ? item.w : item.d) / 200 + 0.28;
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.34, 3), new THREE.MeshBasicMaterial({ color: 0x2f6fed }));
        arrow.rotation.order = 'YXZ';
        arrow.rotation.x = -Math.PI / 2;
        arrow.rotation.y = (-facingOf(item) * Math.PI) / 180;
        arrow.position.set(x + sideX * reach, 0.02, z + sideZ * reach);
        world.add(arrow);
      }
      if (showNames) {
        const tag = nameTag(item.label);
        tag.position.set(x, new THREE.Box3().setFromObject(model).max.y + 0.22, z);
        world.add(tag);
      }
    }

    scene.add(world);
    renderer.shadowMap.needsUpdate = true;
    // Keep the viewpoint when only the contents changed.
    const room = `${roomW}x${roomD}`;
    if (shownRoom.current === room) current.render();
    else {
      shownRoom.current = room;
      look('angle');
    }

    return () => {
      scene.remove(world);
      current.pickable = [];
      world.traverse((object) => {
        // Machines are shared between redraws and stay on the graphics card.
        if ((object instanceof THREE.Mesh || object instanceof THREE.LineSegments) && !object.userData.shared) {
          object.geometry.dispose();
          if (object.material !== current.floor) object.material.dispose();
        }
        if (object instanceof THREE.Sprite) {
          object.material.map?.dispose();
          object.material.dispose();
        }
      });
    };
  }, [roomW, roomD, outline, items, overlapping, showNames, selectedId, look]);

  if (failed) return <p className="space-warning">{labels.unsupported}</p>;
  return (
    <div className="space3d">
      <div className="space3d-toolbar">
        {(['angle', 'top', 'eye'] as const).map((view) => (
          <button key={view} type="button" onClick={() => look(view)}>{labels[view]}</button>
        ))}
        <label><input type="checkbox" checked={showNames} onChange={(event) => setShowNames(event.target.checked)} />{labels.names}</label>
      </div>
      <div ref={host} className="space3d-view" />
      {selected && (
        <div className="space3d-selected" role="group" aria-label={labels.facing}>
          <strong>{selected.label}</strong>
          <span className="space3d-turn">
            <button type="button" aria-label={labels.left} title={labels.left} onClick={() => onFace(selected.id, turnCounterClockwise(facingOf(selected)))}>⟲</button>
            <button type="button" aria-label={labels.right} title={labels.right} onClick={() => onFace(selected.id, turnClockwise(facingOf(selected)))}>⟳</button>
          </span>
          <span className="space3d-compass">
            {([[0, '↑', labels.north], [90, '→', labels.east], [180, '↓', labels.south], [270, '←', labels.west]] as const).map(([facing, arrow, name]) => (
              <button key={facing} type="button" className={facingOf(selected) === facing ? 'active' : ''} aria-pressed={facingOf(selected) === facing} title={name} onClick={() => onFace(selected.id, facing)}>{arrow}<small>{name}</small></button>
            ))}
          </span>
        </div>
      )}
      <p className="space3d-hint">{labels.hint}</p>
    </div>
  );
}
