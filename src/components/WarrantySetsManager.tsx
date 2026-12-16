import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import { api, useData } from '../lib';
import { t } from '../i18n';
import { ErrorBox, Field, Loading } from './ui';
import { warrantyExclusionHeading, type WarrantyExclusion, type WarrantyItem, type WarrantySet, type WarrantySetInput } from '../../shared/warranty';

const emptyItem: WarrantyItem = { name: '', duration: '', nameEn: '', durationEn: '' };
const emptyExclusion: WarrantyExclusion = { text: '', textEn: '' };

/** Settings tab: reusable warranty sets. */
export function WarrantySetsManager() {
  const { data, error: loadError, reload } = useData<WarrantySet[]>('/warranty-sets');
  const [editing, setEditing] = useState<{ id: string | null; form: WarrantySetInput } | null>(null);
  const [english, setEnglish] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const open = editing !== null;
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);
  if (loadError) return <ErrorBox message={loadError} />;
  if (!data) return <Loading />;
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await action();
      reload();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const start = (set: WarrantySet | null) => {
    setError('');
    setEnglish(!!set?.items.some((item) => item.nameEn || item.durationEn) || !!set?.exclusions.some((item) => item.textEn));
    setEditing(
      set
        ? { id: set.id, form: { name: set.name, items: set.items, exclusions: set.exclusions, isDefault: set.isDefault } }
        : { id: null, form: { name: '', items: [emptyItem], exclusions: [], isDefault: !data.length } },
    );
  };
  const change = (patch: Partial<WarrantySetInput>) =>
    setEditing((current) => (current ? { ...current, form: { ...current.form, ...patch } } : current));
  const changeItem = (index: number, patch: Partial<WarrantyItem>) =>
    change({ items: editing!.form.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) });
  const changeExclusion = (index: number, patch: Partial<WarrantyExclusion>) =>
    change({ exclusions: editing!.form.exclusions.map((item, i) => (i === index ? { ...item, ...patch } : item)) });
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const ok = await run(() =>
      api(editing.id ? `/warranty-sets/${editing.id}` : '/warranty-sets', {
        method: editing.id ? 'PATCH' : 'POST',
        body: JSON.stringify(editing.form),
      }),
    );
    if (ok) setEditing(null);
  }
  return (
    <>
      <section className="panel warranty-sets">
        <h2>{t('Warranty sets')}</h2>
        <p className="muted">{t('Choose one set on a quotation or invoice. Documents keep their own copy.')}</p>
        {error && !editing && <ErrorBox message={error} />}
        {!data.length && <p className="muted">{t('No warranty sets yet.')}</p>}
        <div className="warranty-set-grid">
          {data.map((set) => (
            <article key={set.id} className={set.isDefault ? 'warranty-set is-default' : 'warranty-set'}>
              {set.isDefault && (
                <span className="bank-account-badge"><CheckCircle2 size={15} aria-hidden="true" />{t('Default set')}</span>
              )}
              <h3>{set.name}</h3>
              <table>
                <tbody>
                  {set.items.map((item, index) => (
                    <tr key={index}><td>{item.name}</td><td>{item.duration}</td></tr>
                  ))}
                </tbody>
              </table>
              {set.exclusions.length > 0 && (
                <>
                  <h4>{t(warrantyExclusionHeading)}</h4>
                  <ul>{set.exclusions.map((item, index) => <li key={index}>{item.text}</li>)}</ul>
                </>
              )}
              <div className="bank-account-actions">
                <button type="button" disabled={busy} onClick={() => start(set)}>{t('Edit')}</button>
                {!set.isDefault && (
                  <button type="button" disabled={busy} onClick={() => void run(() => api(`/warranty-sets/${set.id}`, { method: 'PATCH', body: JSON.stringify({ name: set.name, items: set.items, exclusions: set.exclusions, isDefault: true }) }))}>
                    {t('Make default')}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`${set.name}\n\n${t('Delete this warranty set? Existing documents keep their copy.')}`))
                      void run(() => api(`/warranty-sets/${set.id}`, { method: 'DELETE' }));
                  }}
                >
                  {t('Delete')}
                </button>
              </div>
            </article>
          ))}
        </div>
        <button type="button" disabled={busy} onClick={() => start(null)}><Plus size={16} />{t('Add warranty set')}</button>
        {editing && (
          <dialog ref={dialog} className="bank-account-dialog warranty-dialog" aria-labelledby="warranty-dialog-title" onCancel={(e) => { e.preventDefault(); if (!busy) setEditing(null); }}>
            <form onSubmit={(e) => void save(e)}>
              <header>
                <h3 id="warranty-dialog-title">{t(editing.id ? 'Edit warranty set' : 'Add warranty set')}</h3>
                <button type="button" aria-label={t('Close')} disabled={busy} onClick={() => setEditing(null)}><X size={18} /></button>
              </header>
              {error && <ErrorBox message={error} />}
              <Field label={t('Set name')}>
                <input required maxLength={200} placeholder={t('e.g. Treadmill warranty')} value={editing.form.name} onChange={(e) => change({ name: e.target.value })} />
              </Field>
              <label className="quotation-check">
                <input type="checkbox" checked={english} onChange={(e) => setEnglish(e.target.checked)} />
                {t('Add English wording')}
              </label>
              <div className="warranty-rows">
                <div className="warranty-row warranty-row-head"><span>{t('Covered part')}</span><span>{t('Warranty period')}</span></div>
                {editing.form.items.map((item, index) => (
                  <div className="warranty-row" key={index}>
                    <input required aria-label={t('Covered part')} placeholder="โครงสร้างหลัก" value={item.name} onChange={(e) => changeItem(index, { name: e.target.value })} />
                    <input required aria-label={t('Warranty period')} placeholder="1 ปี" value={item.duration} onChange={(e) => changeItem(index, { duration: e.target.value })} />
                    <button type="button" aria-label={t('Remove')} disabled={editing.form.items.length === 1} onClick={() => change({ items: editing.form.items.filter((_, i) => i !== index) })}><Trash2 size={15} /></button>
                    {english && (
                      <>
                        <input aria-label={`${t('Covered part')} (English)`} placeholder="Main frame" value={item.nameEn} onChange={(e) => changeItem(index, { nameEn: e.target.value })} />
                        <input aria-label={`${t('Warranty period')} (English)`} placeholder="1 year" value={item.durationEn} onChange={(e) => changeItem(index, { durationEn: e.target.value })} />
                      </>
                    )}
                  </div>
                ))}
              </div>
              <button type="button" disabled={editing.form.items.length >= 30} onClick={() => change({ items: [...editing.form.items, emptyItem] })}><Plus size={15} />{t('Add line')}</button>
              <div className="warranty-rows">
                <div className="warranty-subhead">{t(warrantyExclusionHeading)}</div>
                {editing.form.exclusions.map((item, index) => (
                  <div className="warranty-exclusion-row" key={index}>
                    <input required aria-label={t('Cause not covered')} placeholder="การใช้งานผิดวิธี" value={item.text} onChange={(e) => changeExclusion(index, { text: e.target.value })} />
                    <button type="button" aria-label={t('Remove')} onClick={() => change({ exclusions: editing.form.exclusions.filter((_, i) => i !== index) })}><Trash2 size={15} /></button>
                    {english && <input aria-label={`${t('Cause not covered')} (English)`} placeholder="Improper use" value={item.textEn} onChange={(e) => changeExclusion(index, { textEn: e.target.value })} />}
                  </div>
                ))}
              </div>
              <button type="button" disabled={editing.form.exclusions.length >= 30} onClick={() => change({ exclusions: [...editing.form.exclusions, emptyExclusion] })}><Plus size={15} />{t('Add exclusion')}</button>
              <label className="quotation-check">
                <input type="checkbox" checked={editing.form.isDefault} onChange={(e) => change({ isDefault: e.target.checked })} />
                {t('Use this set on new quotations')}
              </label>
              <footer>
                <button type="button" disabled={busy} onClick={() => setEditing(null)}>{t('Cancel')}</button>
                <button type="submit" className="primary" disabled={busy}>{busy ? t('Saving…') : t('Save warranty set')}</button>
              </footer>
            </form>
          </dialog>
        )}
      </section>
    </>
  );
}
