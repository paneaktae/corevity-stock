import { completed, stages } from '../../shared/gym-project';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Box, Copy, FileDown, Layers, Maximize2, Minimize2, Plus, RotateCw, Search, Shapes, Trash2, Undo2, UploadCloud, Wand2 } from 'lucide-react';
import { ErrorBox, Header, Loading } from '../components/ui';
import { AutoLayoutDialog } from '../components/AutoLayoutDialog';
import { SpaceBudgetPanel } from '../components/SpaceBudgetPanel';
import { SpacePlanExportDialog } from '../components/SpacePlanExportDialog';
import { faceItem, facingOf, facings, turnClockwise, type Facing } from '../../shared/space-facing';
import {
  edgeLength, isSimplePolygon, normalizeOutline, outwardNormals, polygonArea, rectInside, roomArea, roomMask, roomOutline, shapeCorners, shapeKeys, shapeNames, type Point,
} from '../../shared/space-room';
import { localized, useLanguage } from '../i18n';
import { api, ApiError, useData } from '../lib';
import type { Product } from '../../shared/schemas';
import { fitsOf } from '../../shared/space-match';
import { equipment, equipmentGroups, type EquipmentGroup } from '../../shared/space-equipment';
import { spaceLayoutInput, spaceLayoutLimits, type SpaceFloor, type SpaceLayout, type SpaceLayoutInput, type SpaceLayoutItem } from '../../shared/space-layouts';

// The 3D library is only downloaded when someone opens the 3D view.
const Space3D = lazy(() => import('../components/space3d/Space3D'));

/** All lengths are stored in whole centimetres so snapping and overlap checks stay exact. */
type MachineType = { key: string; en: string; th: string; w: number; d: number; tone: number; group: EquipmentGroup };
type Placed = SpaceLayoutItem;
type Floor = SpaceFloor;
type Design = SpaceLayout;

// Every placed machine can be resized; colours follow the equipment group.
const toneByGroup = new Map<string, number>(equipmentGroups.map((group) => [group.key, group.tone]));
const machineTypes: MachineType[] = equipment.map((entry) => ({ ...entry, tone: toneByGroup.get(entry.group) ?? 4 }));
const typeByKey = new Map(machineTypes.map((type) => [type.key, type]));
const roomPresets: [number, number][] = [[2, 2], [3, 4], [4, 5], [5, 6], [6, 8], [8, 10], [10, 12], [12, 20]];
const clearanceOptions = [0, 30, 60, 100];
const SNAP = 10;
const MIN_ROOM = spaceLayoutLimits.minRoom;
const MAX_ROOM = spaceLayoutLimits.maxRoom;
/** Before designs were shared, the planner kept them in this browser key. */
const LEGACY_STORAGE_KEY = 'corevity-space-layouts';
const SAVE_DELAY_MS = 700;

/** A small triangle just inside the side of an item that faces the user. */
function frontMark(item: SpaceLayoutItem) {
  const size = Math.max(6, Math.min(item.w, item.d) * 0.16);
  const cx = item.x + item.w / 2;
  const cy = item.y + item.d / 2;
  const edge = size * 0.4;
  switch (facingOf(item)) {
    case 90: return `${item.x + item.w - edge},${cy} ${item.x + item.w - edge - size},${cy - size * 0.7} ${item.x + item.w - edge - size},${cy + size * 0.7}`;
    case 180: return `${cx},${item.y + item.d - edge} ${cx - size * 0.7},${item.y + item.d - edge - size} ${cx + size * 0.7},${item.y + item.d - edge - size}`;
    case 270: return `${item.x + edge},${cy} ${item.x + edge + size},${cy - size * 0.7} ${item.x + edge + size},${cy + size * 0.7}`;
    default: return `${cx},${item.y + edge} ${cx - size * 0.7},${item.y + edge + size} ${cx + size * 0.7},${item.y + edge + size}`;
  }
}

/** A copied machine is another machine, so it cannot be the same product in stock. */
const withoutProduct = ({ productId: _product, productLocked: _locked, ...item }: SpaceLayoutItem): SpaceLayoutItem => item;
const pointsAttr = (points: Point[]) => points.map((p) => `${p.x},${p.y}`).join(' ');
const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
const snap = (value: number) => Math.round(value / SNAP) * SNAP;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));
const metres = (cm: number) => (cm / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const squareMetres = (cm2: number) => (cm2 / 10000).toLocaleString('en-US', { maximumFractionDigits: 1 });
const toCm = (value: string, min: number, max: number) => clamp(snap(Number(value) * 100) || min, min, max);
const floorName = (number: number) => localized(`Floor ${number}`, `ชั้น ${number}`);
const blankFloor = (number: number, size?: { roomW: number; roomD: number }): Floor =>
  ({ id: newId(), name: floorName(number), roomW: size?.roomW ?? 400, roomD: size?.roomD ?? 500, items: [] });
const blankDesign = (name: string): SpaceLayoutInput => ({ name, customer: '', clearance: 60, floors: [blankFloor(1)] });
const dateTime = (iso: string, language: string) =>
  new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' }).format(new Date(iso));
const pageHeader = (action?: ReactNode) => (
  <Header
    eyebrow={localized('PRODUCTS & INVENTORY', 'สินค้าและคลัง')}
    title={localized('Gym space designer', 'ออกแบบพื้นที่ยิม')}
    subtitle={localized(
      'Set the floor size, place machines and show the customer how full the space will feel.',
      'กำหนดขนาดพื้นที่ วางเครื่อง แล้วให้ลูกค้าเห็นว่าพื้นที่จะแน่นแค่ไหน',
    )}
    action={action}
  />
);

/** Designs left in this browser by the first, browser-only version of the planner (one floor each). */
function legacyDesigns(): SpaceLayoutInput[] {
  try {
    const saved = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) ?? '[]') as unknown;
    if (!Array.isArray(saved)) return [];
    return saved.flatMap((entry: Record<string, unknown>) => {
      const parsed = spaceLayoutInput.safeParse({
        name: entry.name || 'Layout', customer: entry.customer ?? '', clearance: entry.clearance,
        floors: [{ id: 'floor-1', name: 'Floor 1', roomW: entry.roomW, roomD: entry.roomD, items: entry.items }],
      });
      return parsed.success && (parsed.data.floors[0].items.length || parsed.data.customer) ? [parsed.data] : [];
    });
  } catch {
    return [];
  }
}
function keepLegacy(remaining: SpaceLayoutInput[]) {
  try {
    if (remaining.length) localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(remaining.map((design) => ({
      ...design.floors[0], name: design.name, customer: design.customer, clearance: design.clearance,
    }))));
    else localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch { /* Storage unavailable. */ }
}

type Rect = { x: number; y: number; w: number; d: number };
const intersects = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
const grow = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + by * 2, d: r.d + by * 2 });

/** Area (cm²) of the union of rectangles inside the room, sampled on the snap grid. */
function coveredArea(rects: Rect[], roomW: number, roomD: number, mask?: Uint8Array) {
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
      if (!cells[i] && (!mask || mask[i])) { cells[i] = 1; count++; }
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

function analyse(floor: Floor, clearance: number) {
  const { items, roomW, roomD } = floor;
  const overlapping = new Set<string>();
  const cramped = new Set<string>();
  const outside = new Set<string>();
  items.forEach((a, i) => {
    if (floor.outline ? !rectInside(a, floor.outline) : a.x < 0 || a.y < 0 || a.x + a.w > roomW || a.y + a.d > roomD) outside.add(a.id);
    items.forEach((b, j) => {
      if (i === j) return;
      if (j > i && intersects(a, b)) { overlapping.add(a.id); overlapping.add(b.id); }
      if (clearance && intersects(grow(a, clearance), b)) { cramped.add(a.id); cramped.add(b.id); }
    });
  });
  const area = roomArea(floor);
  const mask = floor.outline ? roomMask(floor.outline, Math.ceil(roomW / SNAP), Math.ceil(roomD / SNAP), SNAP) : undefined;
  const footprint = coveredArea(items, roomW, roomD, mask);
  const withClearance = coveredArea(items.map((item) => grow(item, clearance)), roomW, roomD, mask);
  const usedPercent = area ? (withClearance / area) * 100 : 0;
  return {
    overlapping, cramped, outside, roomArea: area, footprint, withClearance,
    footprintPercent: area ? (footprint / area) * 100 : 0,
    usedPercent,
    freeArea: area - withClearance,
    density: densityOf(usedPercent),
  };
}

/** Small read-only drawing of a floor for the design list. */
function FloorThumbnail({ floor }: { floor: Floor }) {
  const pad = Math.max(floor.roomW, floor.roomD) * 0.04;
  const corners = pointsAttr(roomOutline(floor));
  return (
    <svg className="space-thumb" viewBox={`${-pad} ${-pad} ${floor.roomW + pad * 2} ${floor.roomD + pad * 2}`} aria-hidden="true">
      <polygon className="space-floor" points={corners} />
      {floor.items.map((item) => (
        <rect key={item.id} className={`space-thumb-item tone-${typeByKey.get(item.type)?.tone ?? 4}`} x={item.x} y={item.y} width={item.w} height={item.d} rx={Math.min(item.w, item.d) / 10} />
      ))}
      <polygon className="space-wall" points={corners} />
    </svg>
  );
}

/* ------------------------------------------------------------------ list */

export function SpaceDesignsPage() {
  const language = useLanguage();
  const navigate = useNavigate();
  const { data: designs, error: loadError, reload } = useData<Design[]>('/space-layouts');
  const [legacy, setLegacy] = useState(legacyDesigns);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await action(); } catch (reason) { setError((reason as Error).message); }
    setBusy(false);
  };
  const create = () => run(async () => {
    const created = await api<Design>('/space-layouts', { method: 'POST', body: JSON.stringify(blankDesign(localized(`Design ${(designs?.length ?? 0) + 1}`, `แบบที่ ${(designs?.length ?? 0) + 1}`))) });
    navigate(`/space-designer/${created.id}`);
  });
  const importLegacy = () => run(async () => {
    const remaining: SpaceLayoutInput[] = [];
    for (const input of legacy) {
      try { await api('/space-layouts', { method: 'POST', body: JSON.stringify(input) }); } catch { remaining.push(input); }
    }
    keepLegacy(remaining);
    setLegacy(remaining);
    reload();
    if (remaining.length) throw new Error(localized(`${remaining.length} design(s) could not be moved. Try again.`, `ย้ายไม่สำเร็จ ${remaining.length} แบบ กรุณาลองอีกครั้ง`));
  });
  const duplicate = (design: Design) => run(async () => {
    const { name, customer, clearance, budget, floors } = design;
    const created = await api<Design>('/space-layouts', { method: 'POST', body: JSON.stringify({ name: `${name} (copy)`.slice(0, 80), customer, clearance, budget, floors }) });
    navigate(`/space-designer/${created.id}`);
  });
  const remove = (design: Design) => {
    if (!window.confirm(localized(`Delete "${design.name}" for the whole team? Project tracking and all floors are removed and this cannot be undone.`, `ลบ "${design.name}" ออกจากระบบ ข้อมูลติดตามโครงการและทุกชั้นในแบบนี้จะหายไปสำหรับทั้งทีม และกู้คืนไม่ได้`))) return;
    void run(async () => { await api(`/space-layouts/${design.id}`, { method: 'DELETE' }); reload(); });
  };

  const needle = query.trim().toLowerCase();
  const shown = (designs ?? []).filter((design) => !needle || `${design.name} ${design.customer}`.toLowerCase().includes(needle));
  const newButton = <button type="button" className="primary" disabled={busy} onClick={() => void create()}><Plus size={17} />{localized('New design', 'สร้างแบบใหม่')}</button>;

  return (
    <>
      {pageHeader(newButton)}
      {legacy.length > 0 && (
        <div className="space-banner">
          <span>{localized(
            `${legacy.length} design(s) are saved only in this browser. Move them to the shared list so the team can see them.`,
            `มี ${legacy.length} แบบที่บันทึกไว้เฉพาะในเบราว์เซอร์นี้ ย้ายขึ้นระบบเพื่อให้ทีมเห็นด้วย`,
          )}</span>
          <button type="button" className="primary" disabled={busy} onClick={() => void importLegacy()}><UploadCloud size={16} />{localized('Move to shared list', 'ย้ายขึ้นระบบ')}</button>
        </div>
      )}
      <ErrorBox message={error || loadError} />
      {!designs && !loadError && <Loading />}
      {designs && designs.length === 0 && (
        <div className="panel empty">
          <Layers size={30} />
          <h3>{localized('No designs yet', 'ยังไม่มีแบบ')}</h3>
          <p>{localized('Create a design to start placing machines. Everyone on the team will see it.', 'สร้างแบบเพื่อเริ่มวางเครื่อง ทุกคนในทีมจะเห็นแบบนี้')}</p>
          {newButton}
        </div>
      )}
      {designs && designs.length > 0 && (
        <>
          <label className="space-search">
            <Search size={16} aria-hidden="true" />
            <input type="search" value={query} placeholder={localized('Search by design or customer', 'ค้นหาจากชื่อแบบหรือลูกค้า')} aria-label={localized('Search designs', 'ค้นหาแบบ')} onChange={(event) => setQuery(event.target.value)} />
          </label>
          {shown.length === 0 && <p className="space-muted">{localized('No designs match this search.', 'ไม่พบแบบที่ตรงกับคำค้นหา')}</p>}
          <div className="space-design-grid">
            {shown.map((design) => {
              const machines = design.floors.reduce((sum, floor) => sum + floor.items.length, 0);
              const area = design.floors.reduce((sum, floor) => sum + roomArea(floor), 0);
              return (
                <article key={design.id} className="panel space-design-card">
                  <Link to={`/space-designer/${design.id}`} className="space-design-open">
                    <FloorThumbnail floor={design.floors[0]} />
                    <div className="space-design-body">
                      <h3>{design.name}</h3>
                      {design.customer && <p className="space-design-customer">{design.customer}</p>}
                      <p className="space-design-meta">
                        {localized(`${design.floors.length} floor(s)`, `${design.floors.length} ชั้น`)} · {localized(`${machines} machine(s)`, `${machines} เครื่อง`)} · {squareMetres(area)} {localized('m²', 'ตร.ม.')}
                      </p>
                      <ul className="space-design-floors">
                        {design.floors.map((floor) => <li key={floor.id}>{floor.name} <small>{floor.outline ? `${squareMetres(roomArea(floor))} ${localized('m²', 'ตร.ม.')}` : `${metres(floor.roomW)}×${metres(floor.roomD)} m`}</small></li>)}
                      </ul>
                      <small className="space-muted">{localized(`Updated ${dateTime(design.updatedAt, language)} by ${design.updatedBy}`, `แก้ไขล่าสุด ${dateTime(design.updatedAt, language)} โดย ${design.updatedBy}`)}</small>
                    </div>
                  </Link>
                  <Link className="gym-link" to={`/space-designer/${design.id}/project`}>{localized('Project progress','ติดตามโครงการ')} · {completed(design.project)}/{stages.length} →</Link>
                  <div className="space-design-actions">
                    <button type="button" disabled={busy} onClick={() => void duplicate(design)}><Copy size={15} />{localized('Copy', 'คัดลอก')}</button>
                    <button type="button" disabled={busy} className="danger" onClick={() => remove(design)}><Trash2 size={15} />{localized('Delete', 'ลบ')}</button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- editor */

type SaveStatus = 'saved' | 'saving' | 'error' | 'conflict';
const payload = (design: Design) => ({
  name: design.name.trim() || 'Untitled',
  customer: design.customer.trim(),
  clearance: design.clearance,
  budget: design.budget,
  floors: design.floors.map((floor, index) => ({ ...floor, name: floor.name.trim() || `Floor ${index + 1}` })),
  version: design.version,
});

/**
 * One shared design. Edits show at once and are saved shortly after the last change; saves run one
 * at a time so each sends the version the server last returned, and a teammate's newer save is never overwritten.
 */
function useDesign(id: string) {
  const [design, setDesign] = useState<Design | null>(null);
  const [loadError, setLoadError] = useState('');
  const [status, setStatus] = useState<SaveStatus>('saved');
  const [saveError, setSaveError] = useState('');
  const latest = useRef<Design | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const flags = useRef({ inFlight: false, again: false, dirty: false, conflict: false });

  const commit = (next: Design) => { latest.current = next; setDesign(next); };

  const save = async (): Promise<void> => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    const state = flags.current;
    if (state.conflict || !latest.current) return;
    if (state.inFlight) { state.again = true; return; }
    state.inFlight = true;
    state.dirty = false;
    setStatus('saving');
    try {
      const saved = await api<Design>(`/space-layouts/${id}`, { method: 'PUT', body: JSON.stringify(payload(latest.current)) });
      commit({ ...latest.current, version: saved.version, updatedAt: saved.updatedAt, updatedBy: saved.updatedBy });
    } catch (reason) {
      state.dirty = true;
      state.again = false;
      if (reason instanceof ApiError && reason.code === 'LAYOUT_CHANGED') { state.conflict = true; setStatus('conflict'); }
      else { setSaveError((reason as Error).message); setStatus('error'); }
      return;
    } finally {
      state.inFlight = false;
    }
    if (state.again) { state.again = false; return save(); }
    if (timer.current === undefined && !state.dirty) setStatus('saved');
  };

  const load = async () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    flags.current = { inFlight: false, again: false, dirty: false, conflict: false };
    try {
      commit(await api<Design>(`/space-layouts/${id}`));
      setLoadError('');
      setStatus('saved');
    } catch (reason) {
      setLoadError((reason as Error).message);
    }
  };

  useEffect(() => {
    void load();
    const warn = (event: BeforeUnloadEvent) => {
      if (timer.current !== undefined || flags.current.inFlight) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      // Leaving the editor: send an edit that is still waiting for its save.
      if (timer.current !== undefined) void save();
    };
  }, [id]);

  return {
    design, loadError, status, saveError, reload: load,
    /** Applies an edit now and saves it after a short pause. */
    patch(change: (current: Design) => Partial<Design>) {
      if (flags.current.conflict || !latest.current) return;
      commit({ ...latest.current, ...change(latest.current) });
      flags.current.dirty = true;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void save(), SAVE_DELAY_MS);
      setStatus('saving');
    },
    retry() { void save(); },
  };
}
type DesignStore = ReturnType<typeof useDesign>;

export function SpaceDesignPage() {
  const { id = '' } = useParams();
  const store = useDesign(id);
  const back = <Link className="button" to="/space-designer"><ArrowLeft size={16} />{localized('All designs', 'แบบทั้งหมด')}</Link>;
  if (store.loadError) return <>{pageHeader(back)}<ErrorBox message={store.loadError} /></>;
  if (!store.design) return <>{pageHeader(back)}<Loading /></>;
  return <DesignEditor key={store.design.id} store={store} design={store.design} back={back} />;
}

function DesignEditor({ store, design, back }: { store: DesignStore; design: Design; back: ReactNode }) {
  const language = useLanguage();
  const [floorId, setFloorId] = useState(design.floors[0].id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inventoryId, setInventoryId] = useState('');
  const [fullscreen, setFullscreen] = useState(false);
  const [view3d, setView3d] = useState(false);
  const [shapeEdit, setShapeEdit] = useState(false);
  const [draft, setDraft] = useState<Point[] | null>(null);
  const [shapeNote, setShapeNote] = useState('');
  const draftRef = useRef<Point[] | null>(null);
  const vertexDrag = useRef<{ index: number; pointerId: number } | null>(null);
  const [autoOpen, setAutoOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [beforeAuto, setBeforeAuto] = useState<{ floorId: string; items: Placed[] } | null>(null);
  const [group, setGroup] = useState<EquipmentGroup | ''>('cardio');
  const [search, setSearch] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; pointerId: number } | null>(null);
  const { data: products, refresh: refreshProducts } = useData<Product[]>('/products');

  const floor = design.floors.find((entry) => entry.id === floorId) ?? design.floors[0];
  const floorIndex = design.floors.indexOf(floor);
  const { clearance } = design;
  const selected = floor.items.find((item) => item.id === selectedId) ?? null;
  const typeName = (key: string) => {
    const type = typeByKey.get(key) ?? typeByKey.get('Other')!;
    return language === 'th' ? type.th : type.en;
  };

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const patchDesign = (patch: Partial<Design>) => store.patch(() => patch);
  /** Changes the floor being edited (always read from the latest saved state, not this render). */
  const update = (patch: Partial<Floor> | ((current: Floor) => Partial<Floor>)) =>
    store.patch((current) => ({
      floors: current.floors.map((entry) => entry.id === floor.id ? { ...entry, ...(typeof patch === 'function' ? patch(entry) : patch) } : entry),
    }));
  const updateItem = (id: string, patch: Partial<Placed>) =>
    update((current) => ({ items: current.items.map((item) => item.id === id ? { ...item, ...patch } : item) }));
  const showFloor = (id: string) => { setFloorId(id); setSelectedId(null); setShapeEdit(false); setDraft(null); draftRef.current = null; };

  /**
   * Sets the room corners. The room box and every machine move so the room starts at 0,0;
   * a plain rectangle goes back to having no outline. Returns false (and says why) when the walls are not usable.
   */
  const applyOutline = (points: Point[]) => {
    const box = normalizeOutline(points);
    if (box.roomW < MIN_ROOM || box.roomD < MIN_ROOM || box.roomW > MAX_ROOM || box.roomD > MAX_ROOM || !isSimplePolygon(box.points)) {
      setShapeNote(localized('The walls cannot cross each other, and the room must be 1–60 m.', 'ผนังต้องไม่ตัดกัน และห้องต้องกว้างยาว 1–60 ม.'));
      return false;
    }
    setShapeNote('');
    const rectangle = box.points.length === 4 && polygonArea(box.points) === box.roomW * box.roomD;
    update((current) => ({
      outline: rectangle ? undefined : box.points,
      roomW: box.roomW,
      roomD: box.roomD,
      items: box.dx || box.dy ? current.items.map((item) => ({ ...item, x: item.x + box.dx, y: item.y + box.dy })) : current.items,
    }));
    return true;
  };
  /** New room size; a shaped room is stretched with it. */
  const resizeRoom = (width: number, depth: number) => {
    if (!floor.outline) { update({ roomW: width, roomD: depth }); return; }
    applyOutline(floor.outline.map((p) => ({ x: snap((p.x * width) / floor.roomW), y: snap((p.y * depth) / floor.roomD) })));
  };
  const setCorner = (index: number, patch: Partial<Point>) => {
    const points = roomOutline(floor).map((p, i) => i === index ? { ...p, ...patch } : p);
    applyOutline(points);
  };
  const addCorner = (after: number) => {
    const points = roomOutline(floor);
    const a = points[after];
    const b = points[(after + 1) % points.length];
    if (points.length >= spaceLayoutLimits.maxCorners) return;
    applyOutline([...points.slice(0, after + 1), { x: snap((a.x + b.x) / 2), y: snap((a.y + b.y) / 2) }, ...points.slice(after + 1)]);
  };
  const removeCorner = (index: number) => {
    const points = roomOutline(floor);
    if (points.length > 3) applyOutline(points.filter((_, i) => i !== index));
  };
  const startVertex = (event: ReactPointerEvent, index: number) => {
    event.stopPropagation();
    vertexDrag.current = { index, pointerId: event.pointerId };
    draftRef.current = roomOutline(floor);
    setDraft(draftRef.current);
    try { svgRef.current?.setPointerCapture(event.pointerId); } catch { /* Dragging still works without capture. */ }
  };

  const addFloor = (copyOf?: Floor) => {
    if (design.floors.length >= spaceLayoutLimits.maxFloors) return;
    const next: Floor = copyOf
      ? { ...copyOf, id: newId(), name: `${copyOf.name} (copy)`.slice(0, 60), items: copyOf.items.map((item) => ({ ...withoutProduct(item), id: newId() })) }
      : blankFloor(design.floors.length + 1, floor);
    store.patch((current) => ({ floors: [...current.floors, next] }));
    showFloor(next.id);
  };
  const removeFloor = () => {
    if (design.floors.length <= 1) return;
    if (!window.confirm(localized(`Delete "${floor.name}" and its ${floor.items.length} machine(s)?`, `ลบ "${floor.name}" และเครื่อง ${floor.items.length} เครื่องบนชั้นนี้?`))) return;
    const next = design.floors[floorIndex === 0 ? 1 : floorIndex - 1];
    store.patch((current) => ({ floors: current.floors.filter((entry) => entry.id !== floor.id) }));
    showFloor(next.id);
  };
  const moveFloor = (step: -1 | 1) => {
    const target = floorIndex + step;
    if (target < 0 || target >= design.floors.length) return;
    store.patch((current) => {
      const floors = [...current.floors];
      const from = floors.findIndex((entry) => entry.id === floor.id);
      [floors[from], floors[from + step]] = [floors[from + step], floors[from]];
      return { floors };
    });
  };

  /** Puts a new machine at the first free spot (scanning rows), or the top-left corner if the floor is full. */
  const addItem = (type: string, label: string, w: number, d: number, facing?: Facing, productId?: string) => {
    const id = newId();
    update((current) => {
      let spot = { x: 0, y: 0 };
      search: for (let y = 0; y + d <= current.roomD; y += SNAP) for (let x = 0; x + w <= current.roomW; x += SNAP) {
        if (current.outline && !rectInside({ x, y, w, d }, current.outline)) continue;
        if (!current.items.some((item) => intersects({ x, y, w, d }, item))) { spot = { x, y }; break search; }
      }
      return { items: [...current.items, { id, type, label, w, d, ...spot, ...(facing === undefined ? {} : { facing }), ...(productId ? { productId, productLocked: true as const } : {}) }] };
    });
    setSelectedId(id);
  };
  const addType = (type: MachineType) => addItem(type.key, language === 'th' ? type.th : type.en, type.w, type.d);
  const addInventory = () => {
    const product = products?.find((entry) => entry.id === inventoryId);
    if (!product) return;
    // The machine the product really is, or its stock category when that is not clear.
    const fits = [...fitsOf(product)].sort((a, b) => b[1] - a[1]);
    const type = typeByKey.get(fits[0]?.[0]) ?? typeByKey.get(product.category) ?? typeByKey.get('Other')!;
    // One product is one machine: a second copy is placed without it.
    const taken = design.floors.some((entry) => entry.items.some((item) => item.productId === product.id));
    addItem(type.key, `${product.brand} ${product.model}`.trim().slice(0, 80), type.w, type.d, undefined, taken ? undefined : product.id);
    setInventoryId('');
  };
  /** Faces an item a new way: only the facing, and the footprint on a quarter turn, change. */
  const face = (id: string, facing: Facing) =>
    update((current) => ({ items: current.items.map((item) => item.id === id ? faceItem(item, facing, current.roomW, current.roomD) : item) }));
  const rotate = (item: Placed) => face(item.id, turnClockwise(facingOf(item)));
  const duplicate = (item: Placed) => addItem(item.type, item.label, item.w, item.d, item.facing);
  const remove = (item: Placed) => { update((current) => ({ items: current.items.filter((entry) => entry.id !== item.id) })); setSelectedId(null); };

  const toSvgPoint = (event: ReactPointerEvent) => {
    const matrix = svgRef.current?.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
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
    const corner = vertexDrag.current;
    if (corner && corner.pointerId === event.pointerId && draftRef.current) {
      // The room box stays put while a corner is dragged; it settles when the corner is let go.
      const point = toSvgPoint(event);
      const x = clamp(snap(point.x), 0, floor.roomW);
      const y = clamp(snap(point.y), 0, floor.roomD);
      if (draftRef.current[corner.index].x !== x || draftRef.current[corner.index].y !== y) {
        draftRef.current = draftRef.current.map((p, i) => i === corner.index ? { x, y } : p);
        setDraft(draftRef.current);
      }
      return;
    }
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const item = floor.items.find((entry) => entry.id === active.id);
    if (!item) return;
    const point = toSvgPoint(event);
    const x = clamp(snap(point.x - active.dx), 0, floor.roomW - item.w);
    const y = clamp(snap(point.y - active.dy), 0, floor.roomD - item.d);
    if (x !== item.x || y !== item.y) updateItem(item.id, { x, y });
  };
  const endDrag = (event: ReactPointerEvent) => {
    if (vertexDrag.current?.pointerId === event.pointerId) {
      const points = draftRef.current;
      vertexDrag.current = null;
      draftRef.current = null;
      setDraft(null);
      if (points && points.some((p, i) => p.x !== roomOutline(floor)[i].x || p.y !== roomOutline(floor)[i].y)) applyOutline(points);
      return;
    }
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
        updateItem(selected.id, { x: clamp(selected.x + mx, 0, floor.roomW - selected.w), y: clamp(selected.y + my, 0, floor.roomD - selected.d) });
      } else if (event.key === 'r' || event.key === 'R') rotate(selected);
      else if (event.key === 'Delete' || event.key === 'Backspace') remove(selected);
      else if (event.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const analysis = useMemo(() => analyse(floor, clearance), [floor, clearance]);
  const totals = useMemo(() => {
    const all = design.floors.map((entry) => analyse(entry, clearance));
    return {
      machines: design.floors.reduce((sum, entry) => sum + entry.items.length, 0),
      area: all.reduce((sum, entry) => sum + entry.roomArea, 0),
      used: all.reduce((sum, entry) => sum + entry.withClearance, 0),
    };
  }, [design.floors, clearance]);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    floor.items.forEach((item) => map.set(item.type, (map.get(item.type) ?? 0) + 1));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [floor.items]);

  const { roomW, roomD } = floor;
  const corners = draft ?? roomOutline(floor);
  const wallNormals = outwardNormals(corners);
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
  const multiFloor = design.floors.length > 1;

  return (
    <>
      {pageHeader(back)}
      <div className="space-planner">
        <aside className="space-sidebar">
          <section className="panel space-card">
            <h2>{localized('Design', 'แบบ')}</h2>
            <label className="field"><span>{localized('Design name', 'ชื่อแบบ')}</span>
              <input value={design.name} maxLength={80} onChange={(event) => patchDesign({ name: event.target.value })} /></label>
            <label className="field"><span>{localized('Customer / project', 'ลูกค้า / โปรเจกต์')}</span>
              <input value={design.customer} maxLength={120} placeholder={localized('Optional', 'ไม่บังคับ')} onChange={(event) => patchDesign({ customer: event.target.value })} /></label>
            <label className="field"><span>{localized('Walking space around each machine (all floors)', 'ระยะเดินรอบเครื่อง (ทุกชั้น)')}</span>
              <select value={clearance} onChange={(event) => patchDesign({ clearance: Number(event.target.value) })}>
                {clearanceOptions.map((cm) => <option key={cm} value={cm}>{cm === 0 ? localized('None', 'ไม่เผื่อ') : `${metres(cm)} m${cm === 60 ? localized(' (recommended)', ' (แนะนำ)') : ''}`}</option>)}
              </select></label>
            <SaveState store={store} design={design} />
          </section>

          <section className="panel space-card">
            <h2>{localized('This floor', 'ชั้นนี้')}</h2>
            <label className="field"><span>{localized('Floor name', 'ชื่อชั้น')}</span>
              <input value={floor.name} maxLength={60} onChange={(event) => update({ name: event.target.value })} /></label>
            <div className="space-presets">
              {roomPresets.map(([w, d]) => (
                <button key={`${w}x${d}`} type="button" className={!floor.outline && roomW === w * 100 && roomD === d * 100 ? 'active' : ''}
                  onClick={() => { setShapeNote(''); update({ roomW: w * 100, roomD: d * 100, outline: undefined }); }}>{w}×{d}</button>
              ))}
            </div>
            <div className="space-row">
              <label className="field"><span>{localized('Width (m)', 'กว้าง (ม.)')}</span>
                <input key={`w${floor.id}${roomW}`} type="number" min={1} max={60} step={0.1} defaultValue={roomW / 100}
                  onBlur={(event) => resizeRoom(toCm(event.target.value, MIN_ROOM, MAX_ROOM), roomD)}
                  onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
              <span className="space-times">×</span>
              <label className="field"><span>{localized('Length (m)', 'ยาว (ม.)')}</span>
                <input key={`d${floor.id}${roomD}`} type="number" min={1} max={60} step={0.1} defaultValue={roomD / 100}
                  onBlur={(event) => resizeRoom(roomW, toCm(event.target.value, MIN_ROOM, MAX_ROOM))}
                  onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
            </div>
            <div className="space-shape">
              <span className="space-muted">{localized('Room shape (uses the size above)', 'รูปทรงห้อง (ตามขนาดด้านบน)')}</span>
              <div className="space-presets">
                {shapeKeys.map((key) => (
                  <button key={key} type="button" className={key === 'rectangle' && !floor.outline ? 'active' : ''}
                    onClick={() => { if (key === 'rectangle') { setShapeNote(''); update({ outline: undefined }); } else applyOutline(shapeCorners(key, roomW, roomD)); }}>
                    {language === 'th' ? shapeNames[key].th : shapeNames[key].en}
                  </button>
                ))}
              </div>
              <button type="button" className={shapeEdit ? 'primary' : ''} aria-pressed={shapeEdit} onClick={() => { setShapeEdit(!shapeEdit); setShapeNote(''); }}>
                <Shapes size={15} />{shapeEdit ? localized('Done editing corners', 'เสร็จสิ้นการแก้มุมห้อง') : localized('Edit corners', 'แก้มุมห้องเอง')}
              </button>
              {shapeEdit && (
                <div className="space-corners">
                  <p className="space-muted">{localized('Drag a corner on the plan, tap a + on a wall to add a corner, or type exact positions (metres from the top-left).', 'ลากมุมบนผัง แตะ + บนผนังเพื่อเพิ่มมุม หรือพิมพ์ตำแหน่งเป็นเมตร (นับจากมุมบนซ้าย)')}</p>
                  {roomOutline(floor).map((corner, index) => (
                    <div className="space-corner-row" key={index}>
                      <b>{index + 1}</b>
                      <label><span>X</span><input key={`cx${index}${corner.x}`} type="number" step={0.1} defaultValue={corner.x / 100}
                        onBlur={(event) => { const x = snap(Number(event.target.value) * 100); if (x !== corner.x && Number.isFinite(x)) setCorner(index, { x }); }}
                        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
                      <label><span>Y</span><input key={`cy${index}${corner.y}`} type="number" step={0.1} defaultValue={corner.y / 100}
                        onBlur={(event) => { const y = snap(Number(event.target.value) * 100); if (y !== corner.y && Number.isFinite(y)) setCorner(index, { y }); }}
                        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
                      <button type="button" className="danger" aria-label={localized('Remove corner', 'ลบมุม')} disabled={roomOutline(floor).length <= 3} onClick={() => removeCorner(index)}><Trash2 size={14} /></button>
                    </div>
                  ))}
                </div>
              )}
              {shapeNote && <p className="space-warning cramped">{shapeNote}</p>}
            </div>
            <div className="space-row space-floor-actions">
              <button type="button" disabled={design.floors.length >= spaceLayoutLimits.maxFloors} onClick={() => addFloor(floor)}><Copy size={15} />{localized('Copy floor', 'คัดลอกชั้น')}</button>
              <button type="button" className="danger" disabled={!multiFloor} onClick={removeFloor}><Trash2 size={15} />{localized('Delete floor', 'ลบชั้น')}</button>
            </div>
          </section>

          <section className="panel space-card">
            <h2>{localized('Add machines', 'เพิ่มเครื่อง')} <small className="space-muted">→ {floor.name}</small></h2>
            <label className="space-library-search">
              <Search size={15} aria-hidden="true" />
              <input type="search" value={search} aria-label={localized('Search equipment', 'ค้นหาอุปกรณ์')} placeholder={localized('Search equipment', 'ค้นหาอุปกรณ์')} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <div className="space-library-groups" role="group" aria-label={localized('Equipment group', 'หมวดอุปกรณ์')}>
              {[{ key: '' as const, en: 'All', th: 'ทั้งหมด' }, ...equipmentGroups].map((entry) => (
                <button key={entry.key || 'all'} type="button" aria-pressed={!search && group === entry.key} onClick={() => { setSearch(''); setGroup(entry.key); }}>
                  {language === 'th' ? entry.th : entry.en}
                </button>
              ))}
            </div>
            <div className="space-library">
              {machineTypes.filter((type) => {
                const needle = search.trim().toLowerCase();
                // A search looks through every group.
                return needle ? `${type.en} ${type.th} ${type.key}`.toLowerCase().includes(needle) : !group || type.group === group;
              }).map((type) => (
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
          <div className="space-floor-tabs" role="tablist" aria-label={localized('Floors', 'ชั้น')}>
            {design.floors.map((entry) => (
              <button key={entry.id} type="button" role="tab" aria-selected={entry.id === floor.id}
                className={entry.id === floor.id ? 'active' : ''} onClick={() => showFloor(entry.id)}>
                {entry.name || '—'} <small>{entry.items.length}</small>
              </button>
            ))}
            <button type="button" className="space-floor-add" disabled={design.floors.length >= spaceLayoutLimits.maxFloors} onClick={() => addFloor()}>
              <Plus size={15} />{localized('Add floor', 'เพิ่มชั้น')}
            </button>
            {multiFloor && (
              <span className="space-floor-move">
                <button type="button" disabled={floorIndex === 0} aria-label={localized('Move floor left', 'เลื่อนชั้นไปซ้าย')} title={localized('Move floor left', 'เลื่อนชั้นไปซ้าย')} onClick={() => moveFloor(-1)}>‹</button>
                <button type="button" disabled={floorIndex === design.floors.length - 1} aria-label={localized('Move floor right', 'เลื่อนชั้นไปขวา')} title={localized('Move floor right', 'เลื่อนชั้นไปขวา')} onClick={() => moveFloor(1)}>›</button>
              </span>
            )}
          </div>
          <div ref={stageRef} className={`panel space-stage${fullscreen ? ' is-fullscreen' : ''}`}>
            <div className="space-stage-head">
              <div>
                <strong>{design.customer || design.name}{multiFloor ? ` · ${floor.name}` : ''}</strong>
                <span>{metres(roomW)} × {metres(roomD)} m · {squareMetres(analysis.roomArea)} {localized('m²', 'ตร.ม.')}</span>
              </div>
              {fullscreen && multiFloor && (
                <select className="space-present-floor" value={floor.id} aria-label={localized('Floor', 'ชั้น')} onChange={(event) => showFloor(event.target.value)}>
                  {design.floors.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
                </select>
              )}
              <div className={`space-density ${analysis.density.tone}`}>
                {language === 'th' ? analysis.density.th : analysis.density.en} · {Math.round(analysis.usedPercent)}%
              </div>
              <button type="button" onClick={() => setAutoOpen(true)}><Wand2 size={16} /><span>{localized('Auto plan', 'จัดอัตโนมัติ')}</span></button>
              <button type="button" onClick={() => setExportOpen(true)}><FileDown size={16} /><span>{localized('Export plan', 'ส่งออกแปลน')}</span></button>
              {beforeAuto?.floorId === floor.id && (
                <button type="button" onClick={() => { update({ items: beforeAuto.items }); setBeforeAuto(null); setSelectedId(null); }}>
                  <Undo2 size={16} /><span>{localized('Undo auto plan', 'ย้อนกลับ')}</span>
                </button>
              )}
              <button type="button" className={view3d ? 'primary' : ''} aria-pressed={view3d} onClick={() => setView3d((value) => !value)}>
                <Box size={16} /><span>{view3d ? localized('2D plan', 'ผัง 2 มิติ') : localized('3D view', 'ดู 3 มิติ')}</span>
              </button>
              <button type="button" onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen();
                else void stageRef.current?.requestFullscreen?.();
              }}>{fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}<span>{fullscreen ? localized('Exit', 'ออก') : localized('Present', 'โหมดนำเสนอ')}</span></button>
            </div>
            <div className="space-meter" aria-hidden="true">
              <div className="space-meter-machines" style={{ width: `${Math.min(analysis.footprintPercent, 100)}%` }} />
              <div className="space-meter-walk" style={{ width: `${Math.min(analysis.usedPercent - analysis.footprintPercent, 100)}%` }} />
            </div>
            {exportOpen && (
              <SpacePlanExportDialog
                designName={design.name}
                customer={design.customer}
                preparedBy={(design.updatedBy || '').split('@')[0]}
                floors={design.floors}
                currentFloorId={floor.id}
                onClose={() => setExportOpen(false)}
              />
            )}
            {autoOpen && (
              <AutoLayoutDialog
                roomW={roomW}
                roomD={roomD}
                outline={floor.outline}
                clearance={clearance}
                clearanceOptions={clearanceOptions}
                existing={floor.items.length}
                onClose={() => setAutoOpen(false)}
                onApply={(placed, gap) => {
                  setBeforeAuto({ floorId: floor.id, items: floor.items });
                  update({ items: placed.map((item) => ({ ...item, id: newId(), label: typeName(item.type) })) });
                  patchDesign({ clearance: gap });
                  setSelectedId(null);
                  setAutoOpen(false);
                }}
              />
            )}
            {view3d && (
              <Suspense fallback={<Loading />}>
                <Space3D
                  roomW={roomW}
                  roomD={roomD}
                  outline={floor.outline}
                  items={floor.items}
                  overlapping={analysis.overlapping}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  onFace={face}
                  labels={{
                    facing: localized('Facing', 'ทิศที่หันหน้า'),
                    north: localized('Up', 'บน'),
                    east: localized('Right', 'ขวา'),
                    south: localized('Down', 'ล่าง'),
                    west: localized('Left', 'ซ้าย'),
                    left: localized('Turn left', 'หมุนซ้าย'),
                    right: localized('Turn right', 'หมุนขวา'),
                    angle: localized('Angle', 'มุมเฉียง'),
                    top: localized('Top', 'มุมบน'),
                    eye: localized('Eye level', 'ระดับสายตา'),
                    names: localized('Show names', 'แสดงชื่อ'),
                    hint: localized('Tap a machine to turn it. Drag to look around, scroll or pinch to zoom, right-drag or two fingers to move. Arrange positions in the 2D plan.', 'แตะที่เครื่องเพื่อหมุนทิศทาง ลากเพื่อมองรอบห้อง เลื่อนล้อหรือใช้สองนิ้วเพื่อซูม คลิกขวาลากหรือลากสองนิ้วเพื่อเลื่อน ย้ายตำแหน่งในผัง 2 มิติ'),
                    unsupported: localized('This browser cannot show 3D.', 'เบราว์เซอร์นี้แสดงภาพ 3 มิติไม่ได้'),
                  }}
                />
              </Suspense>
            )}
            <div className="space-canvas" hidden={view3d}>
              <svg
                ref={svgRef}
                viewBox={`${-pad} ${-pad} ${roomW + pad * (shapeEdit || floor.outline ? 2 : 1.6)} ${roomD + pad * (shapeEdit || floor.outline ? 2 : 1.6)}`}
                role="img"
                aria-label={localized('Floor plan', 'ผังพื้นที่')}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onPointerDown={() => setSelectedId(null)}
              >
                <polygon className="space-floor" points={pointsAttr(corners)} />
                <g clipPath="url(#space-room-clip)">{gridLines.map(({ key, major, ...line }) => <line key={key} className={major ? 'space-grid major' : 'space-grid'} {...line} />)}</g>
                {ticksX.map((x) => <text key={`tx${x}`} className="space-tick" x={x} y={-font * 0.8} fontSize={font} textAnchor="middle">{metres(x)}</text>)}
                {ticksY.map((y) => <text key={`ty${y}`} className="space-tick" x={-font * 0.6} y={y + font * 0.35} fontSize={font} textAnchor="end">{metres(y)}</text>)}
                <defs><clipPath id="space-room-clip"><polygon points={pointsAttr(corners)} /></clipPath></defs>
                {clearance > 0 && <g clipPath="url(#space-room-clip)">{floor.items.map((item) => (
                  <rect key={`c${item.id}`} className="space-clearance" x={item.x - clearance} y={item.y - clearance}
                    width={item.w + clearance * 2} height={item.d + clearance * 2} rx={clearance / 3} />
                ))}</g>}
                <polygon className="space-wall" points={pointsAttr(corners)} />
                {floor.items.map((item) => {
                  const tone = typeByKey.get(item.type)?.tone ?? 4;
                  const state = analysis.overlapping.has(item.id) || analysis.outside.has(item.id) ? ' overlap' : analysis.cramped.has(item.id) ? ' cramped' : '';
                  const size = Math.min(font, item.w / 5, item.d / 3.2);
                  const maxChars = Math.max(3, Math.floor(item.w / (size * 0.6)));
                  const text = item.label.length > maxChars ? `${item.label.slice(0, maxChars - 1)}…` : item.label;
                  return (
                    <g key={item.id} className={`space-item tone-${tone}${state}${item.id === selectedId ? ' selected' : ''}`}
                      onPointerDown={(event) => startDrag(event, item)}>
                      <rect x={item.x} y={item.y} width={item.w} height={item.d} rx={Math.min(item.w, item.d) / 12} />
                      <polygon className="space-item-front" points={frontMark(item)} />
                      <text x={item.x + item.w / 2} y={item.y + item.d / 2} fontSize={size} textAnchor="middle">{text}</text>
                      <text className="space-item-size" x={item.x + item.w / 2} y={item.y + item.d / 2 + size * 1.2} fontSize={size * 0.8} textAnchor="middle">{metres(item.w)}×{metres(item.d)}</text>
                    </g>
                  );
                })}
                {shapeEdit && corners.map((a, index) => {
                  const b = corners[(index + 1) % corners.length];
                  const length = edgeLength(a, b);
                  const normal = wallNormals[index];
                  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                  return (
                    <g key={`wall${index}`}>
                      {length > font * 4 && <text className="space-wall-length" x={mid.x + normal.x * font * 1.6} y={mid.y + normal.y * font * 1.6 + font * 0.35} fontSize={font * 0.85} textAnchor="middle">{metres(length)} m</text>}
                      {!draft && corners.length < spaceLayoutLimits.maxCorners && length > font * 3 && (
                        <g className="space-vertex-add" onPointerDown={(event) => { event.stopPropagation(); addCorner(index); }}>
                          <circle cx={mid.x} cy={mid.y} r={font * 0.62} />
                          <path d={`M${mid.x - font * 0.3} ${mid.y}h${font * 0.6}M${mid.x} ${mid.y - font * 0.3}v${font * 0.6}`} />
                        </g>
                      )}
                    </g>
                  );
                })}
                {shapeEdit && corners.map((corner, index) => (
                  <g key={`corner${index}`} className="space-vertex" onPointerDown={(event) => startVertex(event, index)}>
                    <circle cx={corner.x} cy={corner.y} r={font * 0.75} />
                    <text x={corner.x} y={corner.y + font * 0.3} fontSize={font * 0.8} textAnchor="middle">{index + 1}</text>
                  </g>
                ))}
              </svg>
            </div>
            <div className="space-legend" hidden={view3d}>
              <span><i className="legend-machine" />{localized('Machine', 'เครื่อง')}</span>
              {clearance > 0 && <span><i className="legend-walk" />{localized('Walking space', 'ระยะเดิน')} {metres(clearance)} m</span>}
              <span><i className="legend-cramped" />{localized('Too close', 'ชิดเกินไป')}</span>
              <span><i className="legend-overlap" />{localized('Overlapping', 'ทับกัน')}</span>
            </div>
          </div>

          <SpaceBudgetPanel
            design={design}
            products={products}
            typeName={typeName}
            selectedId={selectedId}
            onBudget={(budget) => patchDesign({ budget })}
            onItems={(change) => store.patch((current) => ({ floors: current.floors.map((entry) => ({ ...entry, items: entry.items.map((item) => change(item, entry.id)) })) }))}
            onStock={refreshProducts}
            onShow={(targetFloor, itemId) => { showFloor(targetFloor); setSelectedId(itemId); }}
          />
          <div className="space-bottom">
            <section className="panel space-card">
              <h2>{localized('Space summary', 'สรุปพื้นที่')} <small className="space-muted">· {floor.name}</small></h2>
              <dl className="space-stats">
                <div><dt>{localized('Machines', 'จำนวนเครื่อง')}</dt><dd>{floor.items.length}</dd></div>
                <div><dt>{localized('Machine footprint', 'พื้นที่ตัวเครื่อง')}</dt><dd>{squareMetres(analysis.footprint)} {localized('m²', 'ตร.ม.')} <small>({Math.round(analysis.footprintPercent)}%)</small></dd></div>
                <div><dt>{localized('Incl. walking space', 'รวมระยะเดิน')}</dt><dd>{squareMetres(analysis.withClearance)} {localized('m²', 'ตร.ม.')} <small>({Math.round(analysis.usedPercent)}%)</small></dd></div>
                <div><dt>{localized('Free floor', 'พื้นที่ว่าง')}</dt><dd>{squareMetres(Math.max(analysis.freeArea, 0))} {localized('m²', 'ตร.ม.')}</dd></div>
              </dl>
              {multiFloor && (
                <p className="space-total">
                  {localized('All floors', 'รวมทุกชั้น')}: <strong>{totals.machines}</strong> {localized('machines', 'เครื่อง')} · <strong>{squareMetres(totals.area)}</strong> {localized('m²', 'ตร.ม.')} · {localized('used', 'ใช้ไป')} <strong>{totals.area ? Math.round((totals.used / totals.area) * 100) : 0}%</strong>
                </p>
              )}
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
                        onBlur={(event) => { const w = toCm(event.target.value, 20, Math.min(roomW, spaceLayoutLimits.maxItem)); updateItem(selected.id, { w, x: clamp(selected.x, 0, roomW - w) }); }}
                        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
                    <span className="space-times">×</span>
                    <label className="field"><span>{localized('Depth (m)', 'ลึก (ม.)')}</span>
                      <input key={`id${selected.id}${selected.d}`} type="number" min={0.2} max={20} step={0.1} defaultValue={selected.d / 100}
                        onBlur={(event) => { const d = toCm(event.target.value, 20, Math.min(roomD, spaceLayoutLimits.maxItem)); updateItem(selected.id, { d, y: clamp(selected.y, 0, roomD - d) }); }}
                        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
                  </div>
                  <div className="space-row">
                    <button type="button" onClick={() => rotate(selected)}><RotateCw size={16} />{localized('Rotate', 'หมุน')}</button>
                    <span className="space-compass" role="group" aria-label={localized('Facing', 'ทิศที่หันหน้า')}>
                      {facings.map((facing) => (
                        <button key={facing} type="button" className={facingOf(selected) === facing ? 'active' : ''} aria-pressed={facingOf(selected) === facing}
                          title={[localized('Faces up', 'หันขึ้นบน'), localized('Faces right', 'หันขวา'), localized('Faces down', 'หันลงล่าง'), localized('Faces left', 'หันซ้าย')][facing / 90]}
                          onClick={() => face(selected.id, facing)}>{['↑', '→', '↓', '←'][facing / 90]}</button>
                      ))}
                    </span>
                    <button type="button" onClick={() => duplicate(selected)}><Copy size={16} />{localized('Duplicate', 'ทำซ้ำ')}</button>
                    <button type="button" className="danger" onClick={() => remove(selected)}><Trash2 size={16} />{localized('Remove', 'ลบ')}</button>
                  </div>
                  {multiFloor && (
                    <label className="field"><span>{localized('Move to floor', 'ย้ายไปชั้น')}</span>
                      <select value={floor.id} onChange={(event) => {
                        const target = event.target.value;
                        store.patch((current) => ({
                          floors: current.floors.map((entry) => {
                            if (entry.id === floor.id) return { ...entry, items: entry.items.filter((item) => item.id !== selected.id) };
                            if (entry.id !== target) return entry;
                            const moved = { ...selected, id: entry.items.some((item) => item.id === selected.id) ? newId() : selected.id,
                              x: clamp(selected.x, 0, entry.roomW - selected.w), y: clamp(selected.y, 0, entry.roomD - selected.d) };
                            return { ...entry, items: [...entry.items, moved] };
                          }),
                        }));
                        setSelectedId(null);
                      }}>
                        {design.floors.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
                      </select></label>
                  )}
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

function SaveState({ store, design }: { store: DesignStore; design: Design }) {
  const language = useLanguage();
  if (store.status === 'conflict')
    return (
      <div className="space-save conflict" role="alert">
        <span>{localized('A teammate saved this design at the same time. Reload to see the latest version (your last change is not saved).', 'มีคนในทีมบันทึกแบบนี้พร้อมกัน กดโหลดใหม่เพื่อดูเวอร์ชันล่าสุด (การแก้ไขล่าสุดของคุณยังไม่ถูกบันทึก)')}</span>
        <button type="button" onClick={() => void store.reload()}>{localized('Reload', 'โหลดใหม่')}</button>
      </div>
    );
  if (store.status === 'error')
    return (
      <div className="space-save error" role="alert">
        <span>{localized('Could not save.', 'บันทึกไม่สำเร็จ')} {store.saveError}</span>
        <button type="button" onClick={store.retry}>{localized('Retry', 'ลองใหม่')}</button>
      </div>
    );
  return (
    <small className="space-muted space-save" role="status">
      {store.status === 'saving'
        ? localized('Saving…', 'กำลังบันทึก…')
        : localized(`Shared with the team · saved ${dateTime(design.updatedAt, language)} by ${design.updatedBy}`, `ทีมเห็นร่วมกัน · บันทึกล่าสุด ${dateTime(design.updatedAt, language)} โดย ${design.updatedBy}`)}
    </small>
  );
}
