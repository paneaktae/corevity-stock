import { useEffect, useMemo, useRef, useState } from 'react';
import { Wand2, X } from 'lucide-react';
import { localized, useLanguage } from '../i18n';
import { autoLayout, layoutStyles, type LayoutStyle, type PlacedItem } from '../../shared/space-autolayout';
import { equipment } from '../../shared/space-equipment';
import type { Point } from '../../shared/space-room';

const names = new Map(equipment.map((entry) => [entry.key, entry]));

/** Chooses a gym style and previews what the automatic plan would place. */
export function AutoLayoutDialog({
  roomW,
  roomD,
  outline,
  clearance,
  clearanceOptions,
  existing,
  onApply,
  onClose,
}: {
  roomW: number;
  roomD: number;
  outline?: Point[];
  clearance: number;
  clearanceOptions: number[];
  /** Items already on the floor, which the plan replaces. */
  existing: number;
  onApply: (items: PlacedItem[], clearance: number) => void;
  onClose: () => void;
}) {
  const language = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const [style, setStyle] = useState<LayoutStyle>('general');
  const [gap, setGap] = useState(clearance || 60);
  const [facility, setFacility] = useState(true);
  const [maxUsed, setMaxUsed] = useState(0.749);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  const items = useMemo(() => autoLayout({ roomW, roomD, outline, style, clearance: gap, includeFacility: facility, maxUsed }), [roomW, roomD, outline, style, gap, facility, maxUsed]);
  const counts = [...items.reduce((map, item) => map.set(item.type, (map.get(item.type) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  const title = localized('Generate a floor plan', 'จัดผังอัตโนมัติ');
  return (
    <dialog ref={dialog} className="bank-account-dialog auto-layout-dialog" aria-label={title} onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <form onSubmit={(event) => { event.preventDefault(); if (items.length) onApply(items, gap); }}>
        <header>
          <h3>{title}</h3>
          <button type="button" aria-label={localized('Close', 'ปิด')} onClick={onClose}><X size={18} /></button>
        </header>
        <p className="space-muted">{localized('Room', 'ห้อง')} {(roomW / 100).toLocaleString()} × {(roomD / 100).toLocaleString()} m</p>
        <label className="field"><span>{localized('Gym style', 'สไตล์ยิม')}</span>
          <select value={style} onChange={(event) => setStyle(event.target.value as LayoutStyle)}>
            {layoutStyles.map((entry) => <option key={entry.key} value={entry.key}>{language === 'th' ? entry.th : entry.en}</option>)}
          </select>
        </label>
        <label className="field"><span>{localized('Walking space', 'ระยะเดินรอบเครื่อง')}</span>
          <select value={gap} onChange={(event) => setGap(Number(event.target.value))}>
            {clearanceOptions.filter((value) => value > 0).map((value) => <option key={value} value={value}>{value} cm</option>)}
          </select>
        </label>
        <label className="field"><span>{localized('Density', 'ความหนาแน่น')}</span>
          <select value={maxUsed} onChange={(event) => setMaxUsed(Number(event.target.value))}>
            <option value={0.749}>{localized('Balanced, easy to walk', 'พอดี เดินสบาย (แนะนำ)')}</option>
            <option value={1}>{localized('Fill the room', 'เต็มพื้นที่ (ได้เครื่องมากสุด)')}</option>
          </select>
        </label>
        <label className="quotation-check">
          <input type="checkbox" checked={facility} onChange={(event) => setFacility(event.target.checked)} />
          {localized('Include reception and amenities', 'รวมเคาน์เตอร์และสิ่งอำนวยความสะดวก')}
        </label>
        <div className="auto-layout-preview">
          {items.length ? (
            <>
              <strong>{items.length} {localized('items', 'ชิ้น')}</strong>
              <ul>{counts.map(([type, count]) => <li key={type}><span>{language === 'th' ? names.get(type)!.th : names.get(type)!.en}</span><em>{count}</em></li>)}</ul>
            </>
          ) : (
            <p className="space-warning cramped">{localized('The room is too small for this style.', 'ห้องเล็กเกินไปสำหรับสไตล์นี้')}</p>
          )}
        </div>
        {existing > 0 && <p className="space-warning cramped">{localized(`Replaces the ${existing} items on this floor. You can undo it.`, `จะแทนที่ของเดิม ${existing} ชิ้นในชั้นนี้ (กดย้อนกลับได้)`)}</p>}
        <footer>
          <button type="button" onClick={onClose}>{localized('Cancel', 'ยกเลิก')}</button>
          <button type="submit" className="primary" disabled={!items.length}><Wand2 size={15} />{localized('Generate', 'สร้างผัง')}</button>
        </footer>
      </form>
    </dialog>
  );
}
