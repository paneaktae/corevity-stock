import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Copy, Maximize2, Minimize2, Plus, RotateCw, Trash2 } from 'lucide-react';
import { Header } from '../components/ui';
import { localized, useLanguage } from '../i18n';
import { useData } from '../lib';
import type { Product } from '../../shared/schemas';

/** All lengths are stored in whole centimetres so snapping and overlap checks stay exact. */
type MachineType = { key: string; en: string; th: string; w: number; d: number; tone: number };
type Placed = { id: string; type: string; label: string; x: number; y: number; w: number; d: number };
type Layout = { id: string; name: string; customer: string; roomW: number; roomD: number; clearance: number; items: Placed[] };

// Typical commercial footprints (width × depth). Every placed machine can be resized.
const machineTypes: MachineType[] = [
  { key: 'Treadmills', en: 'Treadmill', th: 'ลู่วิ่ง', w: 90, d: 210, tone: 0 },
  { key: 'Skill Mill', en: 'Skill Mill', th: 'ลู่วิ่งไม่ใช้มอเตอร์', w: 90, d: 190, tone: 0 },
  { key: 'ClimbMill', en: 'ClimbMill', th: 'เครื่องปีนบันได', w: 90, d: 160, tone: 0 },
  { key: 'Elliptical', en: 'Elliptical', th: 'เครื่องเดินวงรี', w: 75, d: 200, tone: 0 },
  { key: 'Recumbent Bike', en: 'Recumbent bike', th: 'จักรยานเอนปั่น', w: 70, d: 170, tone: 1 },
  { key: 'Upright Bike', en: 'Upright bike', th: 'จักรยานนั่งตรง', w: 60, d: 110, tone: 1 },
  { key: 'Spinning Bike', en: 'Spinning bike', th: 'จักรยานสปิน', w: 55, d: 120, tone: 1 },
  { key: 'Air Bike', en: 'Air bike', th: 'จักรยานแรงต้านลม', w: 65, d: 130, tone: 1 },
  { key: 'Arm Bike', en: 'Arm bike', th: 'เครื่องปั่นแขน', w: 70, d: 110, tone: 1 },
  { key: 'Rowwing', en: 'Rower', th: 'เครื่องกรรเชียงบก', w: 60, d: 240, tone: 1 },
  { key: 'Ski', en: 'Ski trainer', th: 'เครื่องจำลองสกี', w: 60, d: 130, tone: 1 },
  { key: 'Stepper', en: 'Stepper', th: 'เครื่องสเต็ป', w: 70, d: 120, tone: 1 },
  { key: 'Machine Pin', en: 'Pin-loaded machine', th: 'เครื่องเวทแบบสลัก', w: 120, d: 160, tone: 2 },
  { key: 'Plate Load', en: 'Plate-loaded machine', th: 'เครื่องเวทใส่แผ่น', w: 140, d: 190, tone: 2 },
  { key: 'Station/Cable/Smith', en: 'Cable / Smith station', th: 'เคเบิล / สมิท', w: 220, d: 150, tone: 2 },
  { key: 'Rack', en: 'Power rack', th: 'แร็ค', w: 220, d: 160, tone: 3 },
  { key: 'Barbell+Rack', en: 'Barbell rack', th: 'ชั้นวางบาร์เบล', w: 150, d: 70, tone: 3 },
  { key: 'Dumbbell+Rack', en: 'Dumbbell rack', th: 'ชั้นวางดัมเบล', w: 200, d: 70, tone: 3 },
  { key: 'Bench', en: 'Bench', th: 'ม้านั่ง', w: 65, d: 140, tone: 3 },
  { key: 'Pilatis', en: 'Pilates reformer', th: 'พิลาทิส รีฟอร์มเมอร์', w: 70, d: 240, tone: 4 },
  { key: 'Other', en: 'Custom item', th: 'อุปกรณ์อื่น', w: 100, d: 100, tone: 4 },
];
const typeByKey = new Map(machineTypes.map((type) => [type.key, type]));
const roomPresets: [number, number][] = [[2, 2], [3, 4], [4, 5], [5, 6], [6, 8], [8, 10], [10, 12], [12, 20]];
const clearanceOptions = [0, 30, 60, 100];
const SNAP = 10;
const MIN_ROOM = 100;
const MAX_ROOM = 6000;
const STORAGE_KEY = 'corevity-space-layouts';

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
const snap = (value: number) => Math.round(value / SNAP) * SNAP;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));
const metres = (cm: number) => (cm / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const toCm = (value: string, min: number, max: number) => clamp(snap(Number(value) * 100) || min, min, max);

function blankLayout(name: string): Layout {
  return { id: newId(), name, customer: '', roomW: 400, roomD: 500, clearance: 60, items: [] };
}
function loadLayouts(): Layout[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Layout[];
    if (Array.isArray(saved) && saved.length) return saved;
  } catch {
    /* Storage unavailable or corrupt: start fresh. */
  }
  return [blankLayout('Layout 1')];
}

type Rect = { x: number; y: number; w: number; d: number };
const intersects = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
const grow = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + by * 2, d: r.d + by * 2 });

/** Area (cm²) of the union of rectangles inside the room, sampled on the snap grid. */
function coveredArea(rects: Rect[], roomW: number, roomD: number) {
  const cols = Math.ceil(roomW / SNAP);
  const rows = Math.ceil(roomD / SNAP);
  const cells = new Uint8Array(cols * rows);
  let count = 0;
  for (const r of rects) {
    const x0 = Math.max(0, Math.floor(r.x / SNAP));
    const x1 = Math.min(cols, Math.ceil((r.x + r.w) / SNAP));
    const y0 = Math.max(0, Math.floor(r.y / SNAP));
    const y1 = Math.min(rows, Math.ceil((r.y + r.d) / SNAP));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * cols + x;
      if (!cells[i]) { cells[i] = 1; count++; }
    }
  }
  return count * SNAP * SNAP;
}

function densityOf(percent: number) {
  if (percent < 55) return { tone: 'spacious', en: 'Spacious', th: 'โล่ง เดินสบาย' };
  if (percent < 75) return { tone: 'comfortable', en: 'Comfortable', th: 'พอดี' };
  if (percent < 90) return { tone: 'tight', en: 'Tight', th: 'ค่อนข้างแน่น' };
  return { tone: 'crowded', en: 'Crowded', th: 'แน่นมาก' };
}

export function SpacePlannerPage() {
  const language = useLanguage();
  const [layouts, setLayouts] = useState<Layout[]>(loadLayouts);
  const [activeId, setActiveId] = useState(() => layouts[0].id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inventoryId, setInventoryId] = useState('');
  const [fullscreen, setFullscreen] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; pointerId: number } | null>(null);
  const { data: products } = useData<Product[]>('/products');

  const layout = layouts.find((entry) => entry.id === activeId) ?? layouts[0];
  const selected = layout.items.find((item) => item.id === selectedId) ?? null;
  const typeName = (key: string) => {
    const type = typeByKey.get(key) ?? typeByKey.get('Other')!;
    return language === 'th' ? type.th : type.en;
  };

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(layouts)); } catch { /* Keep working without storage. */ }
  }, [layouts]);
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const update = (patch: Partial<Layout> | ((current: Layout) => Partial<Layout>)) =>
    setLayouts((all) => all.map((entry) => entry.id === layout.id ? { ...entry, ...(typeof patch === 'function' ? patch(entry) : patch) } : entry));
  const updateItem = (id: string, patch: Partial<Placed>) =>
    update((current) => ({ items: current.items.map((item) => item.id === id ? { ...item, ...patch } : item) }));

  /** Puts a new machine at the first free spot (scanning rows), or the top-left corner if the room is full. */
  const addItem = (type: string, label: string, w: number, d: number) => {
    const id = newId();
    update((current) => {
      let spot = { x: 0, y: 0 };
      search: for (let y = 0; y + d <= current.roomD; y += SNAP) for (let x = 0; x + w <= current.roomW; x += SNAP) {
        if (!current.items.some((item) => intersects({ x, y, w, d }, item))) { spot = { x, y }; break search; }
      }
      return { items: [...current.items, { id, type, label, w, d, ...spot }] };
    });
    setSelectedId(id);
  };
  const addType = (type: MachineType) => addItem(type.key, language === 'th' ? type.th : type.en, type.w, type.d);
  const addInventory = () => {
    const product = products?.find((entry) => entry.id === inventoryId);
    if (!product) return;
    const type = typeByKey.get(product.category) ?? typeByKey.get('Other')!;
    addItem(type.key, `${product.brand} ${product.model}`.trim(), type.w, type.d);
    setInventoryId('');
  };
  const rotate = (item: Placed) => updateItem(item.id, {
    w: item.d, d: item.w,
    x: clamp(item.x, 0, layout.roomW - item.d),
    y: clamp(item.y, 0, layout.roomD - item.w),
  });
  const duplicate = (item: Placed) => addItem(item.type, item.label, item.w, item.d);
  const remove = (item: Placed) => { update({ items: layout.items.filter((entry) => entry.id !== item.id) }); setSelectedId(null); };

  const toSvgPoint = (event: ReactPointerEvent) => {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return { x: 0, y: 0 };
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: point.y };
  };
  const startDrag = (event: ReactPointerEvent, item: Placed) => {
    event.stopPropagation();
    setSelectedId(item.id);
    const point = toSvgPoint(event);
    drag.current = { id: item.id, dx: point.x - item.x, dy: point.y - item.y, pointerId: event.pointerId };
    try { svgRef.current?.setPointerCapture(event.pointerId); } catch { /* Dragging still works without capture. */ }
  };
  const moveDrag = (event: ReactPointerEvent) => {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const item = layout.items.find((entry) => entry.id === active.id);
    if (!item) return;
    const point = toSvgPoint(event);
    const x = clamp(snap(point.x - active.dx), 0, layout.roomW - item.w);
    const y = clamp(snap(point.y - active.dy), 0, layout.roomD - item.d);
    if (x !== item.x || y !== item.y) updateItem(item.id, { x, y });
  };
  const endDrag = (event: ReactPointerEvent) => {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  };

  // Keyboard: arrows move 10 cm (Shift = 50 cm), R rotates, Delete removes.
  useEffect(() => {
    if (!selected) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;
      const step = event.shiftKey ? 50 : SNAP;
      const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (moves[event.key]) {
        event.preventDefault();
        const [mx, my] = moves[event.key];
        updateItem(selected.id, { x: clamp(selected.x + mx, 0, layout.roomW - selected.w), y: clamp(selected.y + my, 0, layout.roomD - selected.d) });
      } else if (event.key === 'r' || event.key === 'R') rotate(selected);
      else if (event.key === 'Delete' || event.key === 'Backspace') remove(selected);
      else if (event.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const analysis = useMemo(() => {
    const { items, roomW, roomD, clearance } = layout;
    const overlapping = new Set<string>();
    const cramped = new Set<string>();
    const outside = new Set<string>();
    items.forEach((a, i) => {
      if (a.x < 0 || a.y < 0 || a.x + a.w > roomW || a.y + a.d > roomD) outside.add(a.id);
      items.forEach((b, j) => {
        if (i === j) return;
        if (j > i && intersects(a, b)) { overlapping.add(a.id); overlapping.add(b.id); }
        if (clearance && intersects(grow(a, clearance), b)) { cramped.add(a.id); cramped.add(b.id); }
      });
    });
    const roomArea = roomW * roomD;
    const footprint = coveredArea(items, roomW, roomD);
    const withClearance = coveredArea(items.map((item) => grow(item, clearance)), roomW, roomD);
    const usedPercent = roomArea ? (withClearance / roomArea) * 100 : 0;
    return {
      overlapping, cramped, outside, roomArea, footprint, withClearance,
      footprintPercent: roomArea ? (footprint / roomArea) * 100 : 0,
      usedPercent,
      freeArea: roomArea - withClearance,
      density: densityOf(usedPercent),
    };
  }, [layout]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    layout.items.forEach((item) => map.set(item.type, (map.get(item.type) ?? 0) + 1));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [layout.items]);

  const { roomW, roomD, clearance } = layout;
  const longest = Math.max(roomW, roomD);
  const font = Math.max(longest / 55, 9);
  const pad = font * 3.2;
  const gridStep = longest > 2000 ? 100 : 50;
  const gridLines: { key: string; x1: number; y1: number; x2: number; y2: number; major: boolean }[] = [];
  for (let x = 0; x <= roomW; x += gridStep) gridLines.push({ key: `v${x}`, x1: x, y1: 0, x2: x, y2: roomD, major: x % 100 === 0 });
  for (let y = 0; y <= roomD; y += gridStep) gridLines.push({ key: `h${y}`, x1: 0, y1: y, x2: roomW, y2: y, major: y % 100 === 0 });
  const labelEvery = longest > 3000 ? 500 : longest > 1500 ? 200 : 100;
  const ticksX = Array.from({ length: Math.floor(roomW / labelEvery) + 1 }, (_, i) => i * labelEvery);
  const ticksY = Array.from({ length: Math.floor(roomD / labelEvery) + 1 }, (_, i) => i * labelEvery);
  const availableProducts = (products ?? []).filter((product) => !product.archivedAt && product.status !== 'SOLD');
  const issues = analysis.overlapping.size + analysis.outside.size;

  return (
    <>
      <Header
        eyebrow={localized('PRODUCTS & INVENTORY', 'สินค้าและคลัง')}
        title={localized('Gym space designer', 'ออกแบบพื้นที่ยิม')}
        subtitle={localized(
          'Set the floor size, place machines and show the customer how full the space will feel.',
          'กำหนดขนาดพื้นที่ วางเครื่อง แล้วให้ลูกค้าเห็นว่าพื้นที่จะแน่นแค่ไหน',
        )}
      />
      <div className="space-planner">
        <aside className="space-sidebar">
          <section className="panel space-card">
            <h2>{localized('Layout', 'แผนผัง')}</h2>
            <div className="space-row">
              <select aria-label={localized('Saved layouts', 'แผนผังที่บันทึกไว้')} value={layout.id} onChange={(event) => { setActiveId(event.target.value); setSelectedId(null); }}>
                {layouts.map((entry) => <option key={entry.id} value={entry.id}>{entry.name || localized('Untitled', 'ไม่มีชื่อ')}</option>)}
              </select>
              <button type="button" title={localized('New layout', 'แผนผังใหม่')} aria-label={localized('New layout', 'แผนผังใหม่')} onClick={() => {
                const next = blankLayout(`Layout ${layouts.length + 1}`);
                setLayouts((all) => [...all, next]); setActiveId(next.id); setSelectedId(null);
              }}><Plus size={16} /></button>
              <button type="button" title={localized('Copy layout', 'คัดลอกแผนผัง')} aria-label={localized('Copy layout', 'คัดลอกแผนผัง')} onClick={() => {
                const next = { ...layout, id: newId(), name: `${layout.name} (copy)`, items: layout.items.map((item) => ({ ...item, id: newId() })) };
                setLayouts((all) => [...all, next]); setActiveId(next.id); setSelectedId(null);
              }}><Copy size={16} /></button>
              <button type="button" className="danger" title={localized('Delete layout', 'ลบแผนผัง')} aria-label={localized('Delete layout', 'ลบแผนผัง')} onClick={() => {
                if (!window.confirm(localized(`Delete "${layout.name}"?`, `ลบ "${layout.name}" ?`))) return;
                const rest = layouts.filter((entry) => entry.id !== layout.id);
                const next = rest.length ? rest : [blankLayout('Layout 1')];
                setLayouts(next); setActiveId(next[0].id); setSelectedId(null);
              }}><Trash2 size={16} /></button>
            </div>
            <label className="field"><span>{localized('Layout name', 'ชื่อแผนผัง')}</span>
              <input value={layout.name} maxLength={80} onChange={(event) => update({ name: event.target.value })} /></label>
            <label className="field"><span>{localized('Customer / project', 'ลูกค้า / โปรเจกต์')}</span>
              <input value={layout.customer} maxLength={120} placeholder={localized('Optional', 'ไม่บังคับ')} onChange={(event) => update({ customer: event.target.value })} /></label>
            <small className="space-muted">{localized('Layouts are saved in this browser.', 'แผนผังบันทึกไว้ในเบราว์เซอร์นี้')}</small>
          </section>

          <section className="panel space-card">
            <h2>{localized('Floor size', 'ขนาดพื้นที่')}</h2>
            <div className="space-presets">
              {roomPresets.map(([w, d]) => (
                <button key={`${w}x${d}`} type="button" className={roomW === w * 100 && roomD === d * 100 ? 'active' : ''}
                  onClick={() => update({ roomW: w * 100, roomD: d * 100 })}>{w}×{d}</button>
              ))}
            </div>
            <div className="space-row">
              <label className="field"><span>{localized('Width (m)', 'กว้าง (ม.)')}</span>
                <input key={`w${layout.id}${roomW}`} type="number" min={1} max={60} step={0.1} defaultValue={roomW / 100}
                  onBlur={(event) => update({ roomW: toCm(event.target.value, MIN_ROOM, MAX_ROOM) })}
                  onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
              <span className="space-times">×</span>
              <label className="field"><span>{localized('Length (m)', 'ยาว (ม.)')}</span>
                <input key={`d${layout.id}${roomD}`} type="number" min={1} max={60} step={0.1} defaultValue={roomD / 100}
                  onBlur={(event) => update({ roomD: toCm(event.target.value, MIN_ROOM, MAX_ROOM) })}
                  onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
            </div>
            <label className="field"><span>{localized('Walking space around each machine', 'ระยะเดินรอบเครื่อง')}</span>
              <select value={clearance} onChange={(event) => update({ clearance: Number(event.target.value) })}>
                {clearanceOptions.map((cm) => <option key={cm} value={cm}>{cm === 0 ? localized('None', 'ไม่เผื่อ') : `${metres(cm)} m${cm === 60 ? localized(' (recommended)', ' (แนะนำ)') : ''}`}</option>)}
              </select></label>
          </section>

          <section className="panel space-card">
            <h2>{localized('Add machines', 'เพิ่มเครื่อง')}</h2>
            <div className="space-library">
              {machineTypes.map((type) => (
                <button key={type.key} type="button" className={`space-library-item tone-${type.tone}`} onClick={() => addType(type)}>
                  <span>{language === 'th' ? type.th : type.en}</span>
                  <small>{metres(type.w)}×{metres(type.d)} m</small>
                </button>
              ))}
            </div>
            <label className="field space-inventory"><span>{localized('From inventory', 'จากคลังสินค้า')}</span>
              <div className="space-row">
                <select value={inventoryId} onChange={(event) => setInventoryId(event.target.value)}>
                  <option value="">{products ? localized('Choose a product…', 'เลือกสินค้า…') : localized('Loading…', 'กำลังโหลด…')}</option>
                  {availableProducts.map((product) => <option key={product.id} value={product.id}>{product.sku} · {product.brand} {product.model}</option>)}
                </select>
                <button type="button" className="primary" disabled={!inventoryId} onClick={addInventory}><Plus size={16} /></button>
              </div>
              <small className="space-muted">{localized('Uses the typical size for its category. Adjust it after placing.', 'ใช้ขนาดมาตรฐานของหมวดหมู่ ปรับขนาดได้หลังวาง')}</small>
            </label>
          </section>
        </aside>

        <div className="space-main">
          <div ref={stageRef} className={`panel space-stage${fullscreen ? ' is-fullscreen' : ''}`}>
            <div className="space-stage-head">
              <div>
                <strong>{layout.customer || layout.name}</strong>
                <span>{metres(roomW)} × {metres(roomD)} m · {metres(analysis.roomArea / 100)} {localized('m²', 'ตร.ม.')}</span>
              </div>
              <div className={`space-density ${analysis.density.tone}`}>
                {language === 'th' ? analysis.density.th : analysis.density.en} · {Math.round(analysis.usedPercent)}%
              </div>
              <button type="button" onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen();
                else void stageRef.current?.requestFullscreen?.();
              }}>{fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}<span>{fullscreen ? localized('Exit', 'ออก') : localized('Present', 'โหมดนำเสนอ')}</span></button>
            </div>
            <div className="space-meter" aria-hidden="true">
              <div className="space-meter-machines" style={{ width: `${Math.min(analysis.footprintPercent, 100)}%` }} />
              <div className="space-meter-walk" style={{ width: `${Math.min(analysis.usedPercent - analysis.footprintPercent, 100)}%` }} />
            </div>
            <div className="space-canvas">
              <svg
                ref={svgRef}
                viewBox={`${-pad} ${-pad} ${roomW + pad * 1.6} ${roomD + pad * 1.6}`}
                role="img"
                aria-label={localized('Floor plan', 'ผังพื้นที่')}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onPointerDown={() => setSelectedId(null)}
              >
                <rect className="space-floor" x={0} y={0} width={roomW} height={roomD} />
                {gridLines.map(({ key, major, ...line }) => <line key={key} className={major ? "space-grid major" : "space-grid"} {...line} />)}
                {ticksX.map((x) => <text key={`tx${x}`} className="space-tick" x={x} y={-font * 0.8} fontSize={font} textAnchor="middle">{metres(x)}</text>)}
                {ticksY.map((y) => <text key={`ty${y}`} className="space-tick" x={-font * 0.6} y={y + font * 0.35} fontSize={font} textAnchor="end">{metres(y)}</text>)}
                <defs><clipPath id="space-room-clip"><rect x={0} y={0} width={roomW} height={roomD} /></clipPath></defs>
                {clearance > 0 && <g clipPath="url(#space-room-clip)">{layout.items.map((item) => (
                  <rect key={`c${item.id}`} className="space-clearance" x={item.x - clearance} y={item.y - clearance}
                    width={item.w + clearance * 2} height={item.d + clearance * 2} rx={clearance / 3} />
                ))}</g>}
                <rect className="space-wall" x={0} y={0} width={roomW} height={roomD} />
                {layout.items.map((item) => {
                  const tone = typeByKey.get(item.type)?.tone ?? 4;
                  const state = analysis.overlapping.has(item.id) || analysis.outside.has(item.id) ? ' overlap' : analysis.cramped.has(item.id) ? ' cramped' : '';
                  const size = Math.min(font, item.w / 5, item.d / 3.2);
                  const maxChars = Math.max(3, Math.floor(item.w / (size * 0.6)));
                  const text = item.label.length > maxChars ? `${item.label.slice(0, maxChars - 1)}…` : item.label;
                  return (
                    <g key={item.id} className={`space-item tone-${tone}${state}${item.id === selectedId ? ' selected' : ''}`}
                      onPointerDown={(event) => startDrag(event, item)}>
                      <rect x={item.x} y={item.y} width={item.w} height={item.d} rx={Math.min(item.w, item.d) / 12} />
                      <text x={item.x + item.w / 2} y={item.y + item.d / 2} fontSize={size} textAnchor="middle">{text}</text>
                      <text className="space-item-size" x={item.x + item.w / 2} y={item.y + item.d / 2 + size * 1.2} fontSize={size * 0.8} textAnchor="middle">{metres(item.w)}×{metres(item.d)}</text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <div className="space-legend">
              <span><i className="legend-machine" />{localized('Machine', 'เครื่อง')}</span>
              {clearance > 0 && <span><i className="legend-walk" />{localized('Walking space', 'ระยะเดิน')} {metres(clearance)} m</span>}
              <span><i className="legend-cramped" />{localized('Too close', 'ชิดเกินไป')}</span>
              <span><i className="legend-overlap" />{localized('Overlapping', 'ทับกัน')}</span>
            </div>
          </div>

          <div className="space-bottom">
            <section className="panel space-card">
              <h2>{localized('Space summary', 'สรุปพื้นที่')}</h2>
              <dl className="space-stats">
                <div><dt>{localized('Machines', 'จำนวนเครื่อง')}</dt><dd>{layout.items.length}</dd></div>
                <div><dt>{localized('Machine footprint', 'พื้นที่ตัวเครื่อง')}</dt><dd>{metres(analysis.footprint / 100)} {localized('m²', 'ตร.ม.')} <small>({Math.round(analysis.footprintPercent)}%)</small></dd></div>
                <div><dt>{localized('Incl. walking space', 'รวมระยะเดิน')}</dt><dd>{metres(analysis.withClearance / 100)} {localized('m²', 'ตร.ม.')} <small>({Math.round(analysis.usedPercent)}%)</small></dd></div>
                <div><dt>{localized('Free floor', 'พื้นที่ว่าง')}</dt><dd>{metres(Math.max(analysis.freeArea, 0) / 100)} {localized('m²', 'ตร.ม.')}</dd></div>
              </dl>
              {issues > 0 && <p className="space-warning overlap">{localized('Some machines overlap or sit outside the floor.', 'มีเครื่องที่ทับกันหรืออยู่นอกพื้นที่')}</p>}
              {!issues && analysis.cramped.size > 0 && <p className="space-warning cramped">{localized(`${analysis.cramped.size} machines have less than ${metres(clearance)} m to walk around them.`, `มี ${analysis.cramped.size} เครื่องที่มีระยะเดินน้อยกว่า ${metres(clearance)} ม.`)}</p>}
              {counts.length > 0 && <ul className="space-counts">{counts.map(([key, count]) => <li key={key}><span>{typeName(key)}</span><strong>{count}</strong></li>)}</ul>}
            </section>

            <section className="panel space-card">
              <h2>{localized('Selected machine', 'เครื่องที่เลือก')}</h2>
              {selected ? (
                <>
                  <label className="field"><span>{localized('Name', 'ชื่อ')}</span>
                    <input value={selected.label} maxLength={80} onChange={(event) => updateItem(selected.id, { label: event.target.value })} /></label>
                  <div className="space-row">
                    <label className="field"><span>{localized('Width (m)', 'กว้าง (ม.)')}</span>
                      <input key={`iw${selected.id}${selected.w}`} type="number" min={0.2} max={20} step={0.1} defaultValue={selected.w / 100}
                        onBlur={(event) => { const w = toCm(event.target.value, 20, roomW); updateItem(selected.id, { w, x: clamp(selected.x, 0, roomW - w) }); }}
                        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
                    <span className="space-times">×</span>
                    <label className="field"><span>{localized('Depth (m)', 'ลึก (ม.)')}</span>
                      <input key={`id${selected.id}${selected.d}`} type="number" min={0.2} max={20} step={0.1} defaultValue={selected.d / 100}
                        onBlur={(event) => { const d = toCm(event.target.value, 20, roomD); updateItem(selected.id, { d, y: clamp(selected.y, 0, roomD - d) }); }}
                        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
                  </div>
                  <div className="space-row">
                    <button type="button" onClick={() => rotate(selected)}><RotateCw size={16} />{localized('Rotate', 'หมุน')}</button>
                    <button type="button" onClick={() => duplicate(selected)}><Copy size={16} />{localized('Duplicate', 'ทำซ้ำ')}</button>
                    <button type="button" className="danger" onClick={() => remove(selected)}><Trash2 size={16} />{localized('Remove', 'ลบ')}</button>
                  </div>
                  <small className="space-muted">{localized('Drag to move. Arrow keys nudge 10 cm (Shift = 50 cm), R rotates.', 'ลากเพื่อย้าย ปุ่มลูกศรเลื่อนทีละ 10 ซม. (Shift = 50 ซม.) กด R เพื่อหมุน')}</small>
                </>
              ) : (
                <p className="space-muted">{localized('Click a machine on the plan to edit, rotate or remove it.', 'คลิกเครื่องบนผังเพื่อแก้ไข หมุน หรือลบ')}</p>
              )}
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
