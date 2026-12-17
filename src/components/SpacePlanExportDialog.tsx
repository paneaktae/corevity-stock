import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { localized } from '../i18n';
import { paperSize, planSheet, sheetsHtml, type Paper, type SheetLabels } from '../spacePlanExport';
import type { SpaceFloor } from '../../shared/space-layouts';

const labels = (): SheetLabels => ({
  project: localized('Project', 'โปรเจกต์'),
  customer: localized('Customer', 'ลูกค้า'),
  floor: localized('Floor', 'ชั้น'),
  scale: localized('Scale', 'มาตราส่วน'),
  date: localized('Date', 'วันที่'),
  area: localized('Floor area', 'พื้นที่ใช้สอย'),
  machines: localized('Machines', 'จำนวนเครื่อง'),
  preparedBy: localized('Prepared by', 'จัดทำโดย'),
  equipmentList: localized('Equipment list', 'รายการอุปกรณ์'),
  no: localized('No.', 'ลำดับ'),
  item: localized('Item', 'รายการ'),
  size: localized('Size W×D (cm)', 'ขนาด ก×ล (ซม.)'),
  qty: localized('Qty', 'จำนวน'),
  total: localized('Total machines', 'รวมทั้งหมด'),
  topView: localized('Top-view floor plan · dimensions in metres', 'แปลนมุมสูง · ขนาดเป็นเมตร'),
  unit: localized('m', 'ม.'),
  moreItems: (count) => localized(`+ ${count} more kinds`, `และอีก ${count} รายการ`),
});

const fileName = (...parts: string[]) => parts.join('-').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'floor-plan';
function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Preview, print / save as PDF, or download the formal top-view plan of a floor. */
export function SpacePlanExportDialog({
  designName,
  customer,
  preparedBy,
  floors,
  currentFloorId,
  onClose,
}: {
  designName: string;
  customer: string;
  preparedBy: string;
  floors: SpaceFloor[];
  currentFloorId: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [paper, setPaper] = useState<Paper>('A4');
  const [scope, setScope] = useState(currentFloorId);
  const [showSizes, setShowSizes] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, []);
  const chosen = useMemo(() => (scope === 'all' ? floors : floors.filter((floor) => floor.id === scope)), [floors, scope]);
  const sheets = useMemo(() => {
    const date = new Date().toISOString().slice(0, 10);
    return chosen.map((floor) => planSheet({ floor, designName, customer, date, preparedBy, paper, showSizes, labels: labels() }));
  }, [chosen, designName, customer, preparedBy, paper, showSizes]);
  const html = useMemo(() => sheetsHtml(sheets.map((sheet) => sheet.svg), paper, `${designName} · ${localized('Floor plan', 'แปลน')}`), [sheets, paper, designName]);
  const single = sheets.length === 1;

  const print = () => { frame.current?.contentWindow?.focus(); frame.current?.contentWindow?.print(); };
  const downloadSvg = () => save(new Blob([sheets[0].svg], { type: 'image/svg+xml' }), `${fileName(designName, chosen[0].name)}.svg`);
  const downloadPng = async () => {
    setBusy(true);
    try {
      const { svg, width, height } = sheets[0];
      const scale = 200 / 25.4; // pixels per millimetre (200 dpi)
      const image = new Image();
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const pen = canvas.getContext('2d')!;
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob) save(blob, `${fileName(designName, chosen[0].name)}.png`);
    } finally {
      setBusy(false);
    }
  };
  const title = localized('Export floor plan', 'ส่งออกแปลน');
  return (
    <dialog ref={dialog} className="preview-dialog" aria-label={title} onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}>
      <div className="preview-dialog-content">
        <header>
          <h2>{title}</h2>
          <button type="button" aria-label={localized('Close', 'ปิด')} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="space-export-options">
          <label className="field"><span>{localized('Paper', 'ขนาดกระดาษ')}</span>
            <select value={paper} onChange={(event) => setPaper(event.target.value as Paper)}>
              {(Object.keys(paperSize) as Paper[]).map((key) => <option key={key} value={key}>{key} · {localized('landscape', 'แนวนอน')}</option>)}
            </select></label>
          {floors.length > 1 && (
            <label className="field"><span>{localized('Floor', 'ชั้น')}</span>
              <select value={scope} onChange={(event) => setScope(event.target.value)}>
                {floors.map((floor) => <option key={floor.id} value={floor.id}>{floor.name}</option>)}
                <option value="all">{localized('All floors (print)', 'ทุกชั้น (พิมพ์)')}</option>
              </select></label>
          )}
          <label className="quotation-check"><input type="checkbox" checked={showSizes} onChange={(event) => setShowSizes(event.target.checked)} />{localized('Show machine sizes on the plan', 'แสดงขนาดเครื่องบนแปลน')}</label>
        </div>
        <div className="space-export-actions">
          <button type="button" className="primary" onClick={print}><Printer size={16} />{localized('Print / save as PDF', 'พิมพ์ / บันทึกเป็น PDF')}</button>
          <button type="button" disabled={!single} onClick={downloadSvg}><Download size={16} />SVG</button>
          <button type="button" disabled={!single || busy} onClick={() => void downloadPng()}><Download size={16} />PNG</button>
          {!single && <small className="space-muted">{localized('SVG and PNG are one floor at a time.', 'SVG และ PNG ดาวน์โหลดได้ทีละชั้น')}</small>}
        </div>
        <iframe ref={frame} className="space-export-preview" title={title} srcDoc={html} />
      </div>
    </dialog>
  );
}
