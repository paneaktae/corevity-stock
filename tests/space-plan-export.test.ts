import { describe, expect, it } from 'vitest';
import { equipmentTable, paperSize, planSheet, sheetsHtml, type SheetLabels } from '../src/spacePlanExport';
import { shapeCorners } from '../shared/space-room';
import type { SpaceFloor } from '../shared/space-layouts';

const labels: SheetLabels = {
  project: 'Project', customer: 'Customer', floor: 'Floor', scale: 'Scale', date: 'Date', area: 'Area', machines: 'Machines', preparedBy: 'Prepared by',
  equipmentList: 'Equipment list', no: 'No.', item: 'Item', size: 'Size (cm)', qty: 'Qty', total: 'Total', topView: 'Top view', unit: 'm',
  moreItems: (count) => `+${count} more`,
};
const item = (id: string, type: string, x: number, y: number, w: number, d: number, facing?: 0 | 90 | 180 | 270) => ({ id, type, label: type, x, y, w, d, ...(facing === undefined ? {} : { facing }) });
const rect: SpaceFloor = { id: 'f', name: 'Floor 1', roomW: 800, roomD: 600, items: [item('a', 'Treadmills', 50, 50, 90, 210), item('b', 'Treadmills', 200, 50, 90, 210), item('c', 'Rack', 400, 300, 200, 170, 180), item('d', 'Treadmills', 600, 50, 210, 90, 90)] };
const options = (floor: SpaceFloor, paper: 'A4' | 'A3' = 'A4') => ({ floor, designName: 'Test <gym> & co', customer: '', date: '2026-12-17', preparedBy: 'Demo', paper, showSizes: true, labels });

describe('plan export', () => {
  it('lists machines of one kind and size together and numbers them', () => {
    const { rows, numbers } = equipmentTable(rect.items);
    expect(rows.map((row) => [row.no, row.type, row.w, row.d, row.qty])).toEqual([[1, 'Treadmills', 90, 210, 3], [2, 'Rack', 200, 170, 1]]);
    expect([numbers.get('a'), numbers.get('b'), numbers.get('c'), numbers.get('d')]).toEqual([1, 1, 2, 1]);
  });
  it('draws a sheet with the room, every machine, dimensions and the title block', () => {
    const { svg, scale, width, height } = planSheet(options(rect));
    expect([width, height]).toEqual([paperSize.A4.w, paperSize.A4.h]);
    expect(scale).toBe(50);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.match(/<rect [^>]*fill="#(?:d9e8fb|e1f1e6|e4def6|fde8c8|e7e9ee|fbdada|d5eff0)"/g)?.length).toBe(4);
    for (const text of ['8.00', '6.00', '1 : 50', 'Equipment list', 'Test &lt;gym&gt; &amp; co']) expect(svg, text).toContain(text);
    expect(svg).not.toContain('Test <gym>');
    expect(svg).toContain('90×210');
  });
  it('dimensions every wall of an L-shaped room and its overall size', () => {
    const floor: SpaceFloor = { ...rect, roomW: 1200, roomD: 900, outline: shapeCorners('l', 1200, 900), items: [] };
    const { svg } = planSheet(options(floor, 'A3'));
    const lengths = svg.match(/stroke="#fff" stroke-width="0.7" paint-order="stroke">[\d.]+</g) ?? [];
    // Six walls, plus the overall width because no single wall spans it (the 9 m wall already spans the depth).
    expect(lengths.length).toBe(7);
    expect(svg).toContain('>12.00<');
    expect(svg).toContain('>9.00<');
  });
  it('picks a scale that fits and keeps a very big room on the sheet', () => {
    expect(planSheet(options({ ...rect, roomW: 6000, roomD: 6000, items: [] })).scale).toBeLessThanOrEqual(1000);
    expect(planSheet(options({ ...rect, roomW: 300, roomD: 300, items: [] })).scale).toBeLessThanOrEqual(25);
  });
  it('lists many kinds of machine without running off the sheet', () => {
    const many: SpaceFloor = { ...rect, items: Array.from({ length: 120 }, (_, i) => item(`i${i}`, 'Bench', (i % 12) * 60, Math.floor(i / 12) * 50, 50, 40)).map((entry, i) => ({ ...entry, label: `Bench ${i}` })) };
    const { svg } = planSheet(options(many));
    expect(svg).toContain('more');
  });
  it('wraps sheets for printing at the paper size', () => {
    const html = sheetsHtml(['<svg/>', '<svg/>'], 'A3', 'Plan');
    expect(html).toContain('size:420mm 297mm');
    expect(html.match(/class="sheet"/g)?.length).toBe(2);
  });
  it('writes the size of every machine, however small', () => {
    const tiny: SpaceFloor = { ...rect, items: [item('a', 'Treadmills', 50, 50, 90, 210), item('b', 'Bench', 200, 50, 65, 140), item('c', 'Water Cooler', 400, 50, 40, 40), item('d', 'Plant', 500, 50, 30, 30), item('e', 'Rack', 400, 300, 200, 170, 90)] };
    const { svg } = planSheet(options(tiny));
    for (const text of ['90×210', '65×140', '40×40', '30×30', '170×200']) expect(svg, text).toContain(`>${text}<`);
    // Machine labels on the plan use their own grey; the table does not.
    const labelled = (markup: string) => markup.match(/fill="#475467"/g)?.length ?? 0;
    expect(labelled(svg)).toBe(5);
    expect(labelled(planSheet({ ...options(tiny), showSizes: false }).svg)).toBe(0);
  });
});
