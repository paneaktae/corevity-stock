import { equipment, equipmentGroups } from '../shared/space-equipment';
import { facingOf } from '../shared/space-facing';
import { edgeLength, outwardNormals, polygonArea, roomOutline, type Point } from '../shared/space-room';
import type { SpaceFloor, SpaceLayoutItem } from '../shared/space-layouts';

/**
 * A formal top-view plan of one floor as an SVG sheet, drawn in millimetres on the paper:
 * the room walls with a dimension on every wall, each machine numbered, an equipment
 * table, a scale bar and a title block. Used for printing, PDF and image downloads.
 */
export type Paper = 'A4' | 'A3';
export const paperSize: Record<Paper, { w: number; h: number }> = { A4: { w: 297, h: 210 }, A3: { w: 420, h: 297 } };

export type SheetLabels = {
  project: string; customer: string; floor: string; scale: string; date: string; area: string; machines: string; preparedBy: string;
  equipmentList: string; no: string; item: string; size: string; qty: string; total: string; topView: string; unit: string;
  moreItems: (count: number) => string;
};

export type SheetOptions = {
  floor: SpaceFloor;
  designName: string;
  customer: string;
  date: string;
  preparedBy: string;
  paper: Paper;
  showSizes: boolean;
  labels: SheetLabels;
};

const scales = [10, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000];
const toneFill = ['#d9e8fb', '#e1f1e6', '#e4def6', '#fde8c8', '#e7e9ee', '#fbdada', '#d5eff0'];
const toneByType = new Map(equipment.map((entry) => [entry.key, equipmentGroups.find((group) => group.key === entry.group)?.tone ?? 4]));
const FONT = "Sarabun, 'Noto Sans Thai', Thonburi, Tahoma, 'Helvetica Neue', Arial, sans-serif";

const round = (value: number) => Math.round(value * 100) / 100;
export const escapeXml = (text: string) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);
const metres = (cm: number) => (cm / 100).toFixed(2);
const clip = (text: string, mm: number, size: number) => {
  const chars = Math.max(3, Math.floor(mm / (size * 0.5)));
  return text.length > chars ? `${text.slice(0, chars - 1)}…` : text;
};

/** Machines of one kind and size listed together, numbered in order of first appearance. */
export function equipmentTable(items: SpaceLayoutItem[]) {
  const rows: { no: number; label: string; type: string; w: number; d: number; qty: number }[] = [];
  const numberOf = new Map<string, number>();
  const numbers = new Map<string, number>();
  for (const item of items) {
    // Sizes are listed as the machine stands unturned.
    const turned = facingOf(item) % 180 !== 0;
    const w = turned ? item.d : item.w;
    const d = turned ? item.w : item.d;
    const key = `${item.type}|${item.label}|${w}x${d}`;
    const row = rows[numberOf.get(key) ?? -1];
    if (row) row.qty += 1;
    else {
      numberOf.set(key, rows.length);
      rows.push({ no: rows.length + 1, label: item.label, type: item.type, w, d, qty: 1 });
    }
    numbers.set(item.id, (numberOf.get(key) ?? 0) + 1);
  }
  return { rows, numbers };
}

export function planSheet(options: SheetOptions) {
  const { floor, labels, paper } = options;
  const { w: W, h: H } = paperSize[paper];
  const M = 8;
  const titleH = 22;
  const legendW = paper === 'A4' ? 78 : 104;
  const gap = 6;
  const outline = roomOutline(floor);
  const shaped = Boolean(floor.outline);
  const reserve = shaped ? 21 : 14;
  const area = { x: M + 3, y: M + 3, w: W - M * 2 - legendW - gap - 6, h: H - M * 2 - titleH - gap - 6 };
  const denom = scales.find((value) => (floor.roomW * 10) / value <= area.w - reserve * 2 && (floor.roomD * 10) / value <= area.h - reserve * 2) ?? 1000;
  const k = 10 / denom; // millimetres on paper per centimetre in the room
  const ox = area.x + (area.w - floor.roomW * k) / 2;
  const oy = area.y + (area.h - floor.roomD * k) / 2;
  const px = (x: number) => round(ox + x * k);
  const py = (y: number) => round(oy + y * k);
  const pt = (p: Point) => `${px(p.x)},${py(p.y)}`;
  const out: string[] = [];
  const { rows, numbers } = equipmentTable(floor.items);

  // Room: floor tint and walls.
  out.push(`<polygon points="${outline.map(pt).join(' ')}" fill="#f7f8fa" stroke="#1f2933" stroke-width="0.9" stroke-linejoin="miter"/>`);

  /**
   * Every machine gets its size (width × depth in cm, as in the table). It goes under the number
   * when it fits, along the long side when the machine is narrow, and beside the machine when it is tiny.
   */
  const sizeLabel = (item: SpaceLayoutItem, box: { x: number; y: number; w: number; d: number }, numberSize: number) => {
    const turned = facingOf(item) % 180 !== 0;
    const text = `${turned ? item.d : item.w}×${turned ? item.w : item.d}`;
    const wide = text.length * 0.52; // text width per millimetre of font size
    const cx = box.x + box.w / 2;
    const cy = box.y + box.d / 2;
    const across = Math.min(1.9, (box.w - 1) / wide);
    // The line sits under the number and must stay inside the machine.
    if (across >= 1.25 && cy + numberSize * 0.35 + across * 1.5 <= box.y + box.d - 0.5) {
      return `<text x="${round(cx)}" y="${round(cy + numberSize * 0.35 + across * 1.5)}" font-size="${round(across)}" text-anchor="middle" fill="#475467">${text}</text>`;
    }
    const along = Math.min(1.9, (box.d - 1) / wide);
    if (along >= 1.25 && box.w >= numberSize + 2.6) {
      const tx = round(box.x + box.w - 1);
      return `<text transform="translate(${tx} ${round(cy)}) rotate(-90)" y="0.5" font-size="${round(along)}" text-anchor="middle" fill="#475467">${text}</text>`;
    }
    // Too small to hold it: written to the right of the machine on a white halo.
    return `<text x="${round(box.x + box.w + 0.9)}" y="${round(cy + 0.5)}" font-size="1.5" fill="#475467" stroke="#fff" stroke-width="0.5" paint-order="stroke">${text}</text>`;
  };

  // Machines.
  for (const item of floor.items) {
    const x = px(item.x);
    const y = py(item.y);
    const w = round(item.w * k);
    const d = round(item.d * k);
    const fill = toneFill[(toneByType.get(item.type) ?? 4) % toneFill.length];
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${d}" fill="${fill}" stroke="#3b4656" stroke-width="0.22"/>`);
    // Small triangle on the side that faces the user.
    const s = Math.max(0.9, Math.min(w, d) * 0.14);
    const cx = x + w / 2;
    const cy = y + d / 2;
    const triangle = {
      0: `${cx},${y + 0.3} ${cx - s * 0.7},${y + 0.3 + s} ${cx + s * 0.7},${y + 0.3 + s}`,
      90: `${x + w - 0.3},${cy} ${x + w - 0.3 - s},${cy - s * 0.7} ${x + w - 0.3 - s},${cy + s * 0.7}`,
      180: `${cx},${y + d - 0.3} ${cx - s * 0.7},${y + d - 0.3 - s} ${cx + s * 0.7},${y + d - 0.3 - s}`,
      270: `${x + 0.3},${cy} ${x + 0.3 + s},${cy - s * 0.7} ${x + 0.3 + s},${cy + s * 0.7}`,
    }[facingOf(item)];
    out.push(`<polygon points="${triangle}" fill="#fff" stroke="#3b4656" stroke-width="0.12"/>`);
    const fontSize = Math.max(1.4, Math.min(3.2, Math.min(w, d) * 0.45, w * 0.5));
    out.push(`<text x="${round(cx)}" y="${round(cy + fontSize * 0.35)}" font-size="${round(fontSize)}" font-weight="700" text-anchor="middle" fill="#111827">${numbers.get(item.id)}</text>`);
    if (options.showSizes) out.push(sizeLabel(item, { x, y, w, d }, fontSize));
  }

  // Dimension lines, outside the walls. Each has extension lines, 45° ticks and the length in metres.
  const dimension = (a: Point, b: Point, normal: Point, offset: number) => {
    const length = edgeLength(a, b);
    if (length * k < 5) return;
    const tick = 1.1;
    const ux = (b.x - a.x) / length;
    const uy = (b.y - a.y) / length;
    const p1 = { x: px(a.x) + normal.x * offset, y: py(a.y) + normal.y * offset };
    const p2 = { x: px(b.x) + normal.x * offset, y: py(b.y) + normal.y * offset };
    const ext = (from: Point, to: Point) =>
      `<line x1="${round(px(from.x) + normal.x * 1.2)}" y1="${round(py(from.y) + normal.y * 1.2)}" x2="${round(to.x + normal.x * 1.4)}" y2="${round(to.y + normal.y * 1.4)}"/>`;
    const slash = (p: Point) => `<line x1="${round(p.x - (ux + uy) * tick)}" y1="${round(p.y - (uy - ux) * tick)}" x2="${round(p.x + (ux + uy) * tick)}" y2="${round(p.y + (uy - ux) * tick)}" stroke-width="0.35"/>`;
    let angle = (Math.atan2(uy, ux) * 180) / Math.PI;
    if (angle > 90 || angle <= -90) angle += 180;
    const mx = round((p1.x + p2.x) / 2);
    const my = round((p1.y + p2.y) / 2);
    out.push(
      `<g stroke="#667085" stroke-width="0.18" fill="none">${ext(a, p1)}${ext(b, p2)}<line x1="${round(p1.x)}" y1="${round(p1.y)}" x2="${round(p2.x)}" y2="${round(p2.y)}"/>${slash(p1)}${slash(p2)}</g>`,
      `<text transform="translate(${mx} ${my}) rotate(${round(angle)})" y="-0.7" font-size="2.7" text-anchor="middle" fill="#1f2933" stroke="#fff" stroke-width="0.7" paint-order="stroke">${metres(length)}</text>`,
    );
  };
  const normals = outwardNormals(outline);
  outline.forEach((a, index) => dimension(a, outline[(index + 1) % outline.length], normals[index], 6));
  if (shaped) {
    // Overall size of the room box, unless one wall already spans it.
    const spans = (horizontal: boolean) => outline.some((a, i) => {
      const b = outline[(i + 1) % outline.length];
      return horizontal ? a.y === 0 && b.y === 0 && Math.abs(a.x - b.x) === floor.roomW : a.x === 0 && b.x === 0 && Math.abs(a.y - b.y) === floor.roomD;
    });
    if (!spans(true)) dimension({ x: 0, y: 0 }, { x: floor.roomW, y: 0 }, { x: 0, y: -1 }, 13);
    if (!spans(false)) dimension({ x: 0, y: 0 }, { x: 0, y: floor.roomD }, { x: -1, y: 0 }, 13);
  }

  // Scale bar: one metre ticks up to 5 m (or 1 m steps while they fit).
  const barMetres = Math.max(1, Math.min(5, Math.floor((area.w * 0.4) / (100 * k))));
  const bx = area.x + 2;
  const by = area.y + area.h - 2;
  out.push(`<g stroke="#1f2933" stroke-width="0.25">`);
  for (let i = 0; i < barMetres; i++)
    out.push(`<rect x="${round(bx + i * 100 * k)}" y="${by - 1.4}" width="${round(100 * k)}" height="1.4" fill="${i % 2 ? '#fff' : '#1f2933'}"/>`);
  out.push('</g>');
  out.push(`<text x="${bx}" y="${by - 2.4}" font-size="2.2" fill="#1f2933">0</text><text x="${round(bx + barMetres * 100 * k)}" y="${by - 2.4}" font-size="2.2" text-anchor="end" fill="#1f2933">${barMetres} ${labels.unit}</text>`);

  // Equipment table.
  const lx = W - M - legendW;
  const ly = M + 3;
  const lh = H - M * 2 - titleH - gap - 6;
  const rowH = Math.max(2.6, Math.min(5, (lh - 14) / (rows.length + 1)));
  const rowFont = Math.min(2.8, rowH * 0.62);
  const capacity = Math.max(1, Math.floor((lh - 14) / rowH) - 2);
  const shown = rows.length > capacity ? rows.slice(0, capacity - 1) : rows;
  out.push(`<rect x="${lx}" y="${ly}" width="${legendW}" height="${lh}" fill="#fff" stroke="#98a2b3" stroke-width="0.25"/>`);
  out.push(`<text x="${lx + 3}" y="${ly + 6}" font-size="3.4" font-weight="700" fill="#1f2933">${escapeXml(labels.equipmentList)}</text>`);
  const c = { no: lx + 3, item: lx + 11, size: lx + legendW - 15, qty: lx + legendW - 3 };
  const headY = ly + 12;
  out.push(`<rect x="${lx}" y="${headY - rowH * 0.75}" width="${legendW}" height="${round(rowH)}" fill="#eef1f5"/>`);
  out.push(`<g font-size="${round(rowFont)}" font-weight="700" fill="#344054"><text x="${c.no}" y="${headY}">${escapeXml(labels.no)}</text><text x="${c.item}" y="${headY}">${escapeXml(labels.item)}</text><text x="${c.size}" y="${headY}" text-anchor="end">${escapeXml(labels.size)}</text><text x="${c.qty}" y="${headY}" text-anchor="end">${escapeXml(labels.qty)}</text></g>`);
  shown.forEach((row, index) => {
    const y = round(headY + rowH * (index + 1));
    const fill = toneFill[(toneByType.get(row.type) ?? 4) % toneFill.length];
    out.push(
      `<line x1="${lx}" y1="${round(y + rowH * 0.3)}" x2="${lx + legendW}" y2="${round(y + rowH * 0.3)}" stroke="#eaecf0" stroke-width="0.15"/>`,
      `<circle cx="${c.no + 2}" cy="${round(y - rowFont * 0.3)}" r="${round(rowFont * 0.62)}" fill="${fill}" stroke="#3b4656" stroke-width="0.15"/>`,
      `<g font-size="${round(rowFont)}" fill="#1f2933"><text x="${c.no + 2}" y="${y}" text-anchor="middle" font-size="${round(rowFont * 0.8)}" font-weight="700">${row.no}</text>`
        + `<text x="${c.item}" y="${y}">${escapeXml(clip(row.label, c.size - c.item - 14, rowFont))}</text>`
        + `<text x="${c.size}" y="${y}" text-anchor="end">${row.w}×${row.d}</text><text x="${c.qty}" y="${y}" text-anchor="end" font-weight="700">${row.qty}</text></g>`,
    );
  });
  if (shown.length < rows.length) {
    const rest = rows.slice(shown.length);
    out.push(`<text x="${c.item}" y="${round(headY + rowH * (shown.length + 1))}" font-size="${round(rowFont)}" fill="#667085">${escapeXml(labels.moreItems(rest.length))} (${rest.reduce((sum, row) => sum + row.qty, 0)})</text>`);
  }
  out.push(`<line x1="${lx}" y1="${ly + lh - 8}" x2="${lx + legendW}" y2="${ly + lh - 8}" stroke="#98a2b3" stroke-width="0.25"/>`);
  out.push(`<text x="${lx + 3}" y="${ly + lh - 3}" font-size="3" font-weight="700" fill="#1f2933">${escapeXml(labels.total)}</text><text x="${lx + legendW - 3}" y="${ly + lh - 3}" font-size="3" font-weight="700" text-anchor="end" fill="#1f2933">${floor.items.length}</text>`);

  // Title block.
  const ty = H - M - titleH;
  const cells: [string, string, number][] = [
    [labels.project, options.designName, 2.6], [labels.customer, options.customer || '-', 1.5], [labels.floor, floor.name, 1.1],
    [labels.scale, `1 : ${denom}`, 0.9], [labels.area, `${(polygonArea(outline) / 10000).toFixed(1)} ${labels.unit}²`, 1.1], [labels.machines, String(floor.items.length), 0.8],
  ];
  const sum = cells.reduce((total, cell) => total + cell[2], 0);
  const tw = W - M * 2;
  out.push(`<rect x="${M}" y="${ty}" width="${tw}" height="${titleH}" fill="#fff" stroke="#1f2933" stroke-width="0.5"/>`);
  let cursor = M;
  cells.forEach(([label, value, weight], index) => {
    const width = (tw * weight) / sum;
    if (index) out.push(`<line x1="${round(cursor)}" y1="${ty}" x2="${round(cursor)}" y2="${ty + titleH}" stroke="#98a2b3" stroke-width="0.25"/>`);
    out.push(
      `<text x="${round(cursor + 2.5)}" y="${ty + 5.5}" font-size="2.3" fill="#667085">${escapeXml(label)}</text>`,
      `<text x="${round(cursor + 2.5)}" y="${ty + 13}" font-size="${index === 0 ? 5 : 4.2}" font-weight="700" fill="#111827">${escapeXml(clip(value, width - 5, index === 0 ? 5 : 4.2))}</text>`,
    );
    cursor += width;
  });
  out.push(`<line x1="${M}" y1="${ty + 16.5}" x2="${W - M}" y2="${ty + 16.5}" stroke="#d0d5dd" stroke-width="0.2"/>`);
  out.push(`<text x="${M + 2.5}" y="${ty + 20.3}" font-size="2.3" fill="#667085">${escapeXml(labels.topView)} · ${escapeXml(labels.date)} ${escapeXml(options.date)} · ${escapeXml(labels.preparedBy)} ${escapeXml(options.preparedBy)}</text>`);
  out.push(`<text x="${W - M - 2.5}" y="${ty + 20.3}" font-size="2.3" font-weight="700" text-anchor="end" fill="#667085">COREVITY</text>`);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="${FONT}">`
    + `<rect width="${W}" height="${H}" fill="#fff"/><rect x="${M}" y="${M}" width="${W - M * 2}" height="${H - M * 2}" fill="none" stroke="#1f2933" stroke-width="0.6"/>`
    + out.join('') + '</svg>';
  return { svg, scale: denom, width: W, height: H };
}

/** The sheets as one printable page set, one sheet per page. */
export function sheetsHtml(sheets: string[], paper: Paper, title: string) {
  const { w, h } = paperSize[paper];
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeXml(title)}</title><style>`
    + `@page{size:${w}mm ${h}mm;margin:0}*{box-sizing:border-box}html,body{margin:0;background:#e5e7eb}`
    + `.sheet{width:100%;max-width:${w * 3.6}px;margin:12px auto;background:#fff;box-shadow:0 4px 18px #0002}.sheet svg{display:block;width:100%;height:auto}`
    + `@media print{html,body{background:#fff}.sheet{width:${w}mm;height:${h}mm;max-width:none;margin:0;box-shadow:none;break-after:page;page-break-after:always;overflow:hidden}.sheet svg{width:${w}mm;height:${h}mm}.sheet:last-child{break-after:auto;page-break-after:auto}}`
    + `</style></head><body>${sheets.map((svg) => `<div class="sheet">${svg}</div>`).join('')}</body></html>`;
}
