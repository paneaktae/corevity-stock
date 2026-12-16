import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { equipmentModel } from './models';
import { extraModels } from './extra';

type Item = { id: string; type: string; label: string; x: number; y: number; w: number; d: number };
type View = 'angle' | 'top' | 'eye';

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
  items,
  overlapping,
  labels,
}: {
  roomW: number;
  roomD: number;
  items: Item[];
  overlapping: Set<string>;
  labels: { angle: string; top: string; eye: string; names: string; hint: string; unsupported: string };
}) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ look: (view: View) => void } | null>(null);
  const camera = useRef<{ position: THREE.Vector3; target: THREE.Vector3; room: string } | null>(null);
  const [showNames, setShowNames] = useState(false);
  const [failed, setFailed] = useState(false);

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
    const W = roomW / 100;
    const D = roomD / 100;
    const size = Math.max(W, D);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    element.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe9edf3);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x7c8698, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(W * 0.9, size + 4, D * 1.1);
    sun.target.position.set(W / 2, 0, D / 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.1, far: size * 4 + 10 });
    sun.shadow.bias = -0.0005;
    scene.add(sun, sun.target);

    const flat = (w: number, d: number, color: number, x: number, z: number, y: number) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    };
    flat(W, D, 0x6d7480, W / 2, D / 2, 0);
    // One-metre lines help judge distances.
    const points: number[] = [];
    for (let x = 1; x < W; x++) points.push(x, 0.003, 0, x, 0.003, D);
    for (let z = 1; z < D; z++) points.push(0, 0.003, z, W, 0.003, z);
    const grid = new THREE.BufferGeometry();
    grid.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    scene.add(new THREE.LineSegments(grid, new THREE.LineBasicMaterial({ color: 0x848c99 })));
    // Two tall walls at the back and left; low edges on the sides we look through.
    const wall = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.9 });
    const slab = (w: number, h: number, d: number, x: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall);
      mesh.position.set(x, h / 2, z);
      mesh.receiveShadow = true;
      scene.add(mesh);
    };
    slab(W + 0.1, 2.7, 0.1, W / 2 - 0.05, -0.05);
    slab(0.1, 2.7, D, -0.05, D / 2);
    slab(W, 0.12, 0.08, W / 2, D + 0.04);
    slab(0.08, 0.12, D, W + 0.04, D / 2);

    for (const item of items) {
      const x = (item.x + item.w / 2) / 100;
      const z = (item.y + item.d / 2) / 100;
      if (overlapping.has(item.id)) flat(item.w / 100, item.d / 100, 0xd9534f, x, z, 0.006);
      const model = equipmentModel(item.type, item.w / 100, item.d / 100, extraModels);
      model.position.set(x, 0, z);
      scene.add(model);
      if (showNames) {
        const tag = nameTag(item.label);
        tag.position.set(x, new THREE.Box3().setFromObject(model).max.y + 0.22, z);
        scene.add(tag);
      }
    }

    const view = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
    const controls = new OrbitControls(view, renderer.domElement);
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 0.8;
    controls.maxDistance = size * 4 + 6;
    const room = `${roomW}x${roomD}`;
    const render = () => {
      renderer.render(scene, view);
      camera.current = { position: view.position.clone(), target: controls.target.clone(), room };
    };
    const look = (mode: View) => {
      // Pull back far enough for the whole room on narrow (phone) screens.
      const fit = Math.max(1, 1.25 / view.aspect);
      controls.target.set(W / 2, mode === 'eye' ? 1.1 : 0, mode === 'eye' ? D * 0.3 : D / 2);
      if (mode === 'top') view.position.set(W / 2, size * 1.35 * fit + 1.5, D / 2 + 0.01);
      else if (mode === 'eye') view.position.set(W / 2, 1.65, D * 1.02 + 1.2 * fit);
      else view.position.set(W / 2 + size * 0.42 * fit, size * 0.6 * fit + 1.4, D / 2 + size * 0.72 * fit + 0.6);
      controls.update();
      render();
    };
    const resize = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      view.aspect = width / height;
      view.updateProjectionMatrix();
      render();
    };
    controls.addEventListener('change', render);
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    // Keep the viewpoint when only the contents changed.
    const kept = camera.current?.room === room ? camera.current : null;
    resize();
    if (kept) {
      view.position.copy(kept.position);
      controls.target.copy(kept.target);
      controls.update();
      render();
    } else look('angle');
    api.current = { look };

    return () => {
      api.current = null;
      observer.disconnect();
      controls.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) object.geometry.dispose();
        if (object instanceof THREE.Sprite) {
          object.material.map?.dispose();
          object.material.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [roomW, roomD, items, overlapping, showNames]);

  if (failed) return <p className="space-warning">{labels.unsupported}</p>;
  return (
    <div className="space3d">
      <div className="space3d-toolbar">
        {(['angle', 'top', 'eye'] as const).map((view) => (
          <button key={view} type="button" onClick={() => api.current?.look(view)}>{labels[view]}</button>
        ))}
        <label><input type="checkbox" checked={showNames} onChange={(event) => setShowNames(event.target.checked)} />{labels.names}</label>
      </div>
      <div ref={host} className="space3d-view" />
      <p className="space3d-hint">{labels.hint}</p>
    </div>
  );
}
