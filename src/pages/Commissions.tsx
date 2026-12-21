import { useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CommissionPendingBar } from '../components/CommissionPendingBar';
import { ArrowLeft, ImagePlus, Plus, Trash2 } from 'lucide-react';
import {
  calculateCommission,
  commissionImageLimit,
  commissionImageMaxBytes,
  commissionShareAmount,
  commissionStatusLabels,
  commissionStatuses,
  type CommissionData,
  type CommissionListItem,
  type CommissionNote,
} from '../../shared/commission';
import { api, useData } from '../lib';
import { getLanguage, t } from '../i18n';
import { Empty, ErrorBox, Field, Header, Loading } from '../components/ui';

const money = (value: number) =>
  new Intl.NumberFormat(getLanguage() === 'th' ? 'th-TH' : 'en-TH', { style: 'currency', currency: 'THB' }).format(value);

const day = (value: string) =>
  new Intl.DateTimeFormat(getLanguage() === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' }).format(new Date(`${value}T12:00:00+07:00`));

/** Status of a note with the number of days it has been waiting. */
function CommissionState({ note }: { note: CommissionListItem }) {
  return <span className={`commission-state commission-${note.status.toLowerCase()}`}>
    {t(commissionStatusLabels[note.status])}
    {note.status === 'PENDING' && <strong> · {note.daysWaiting} {t('days')}</strong>}
    {note.status === 'RECEIVED' && note.receivedDate && <> · {day(note.receivedDate)}</>}
  </span>;
}

const monthName = (value: string) =>
  new Intl.DateTimeFormat(getLanguage() === 'th' ? 'th-TH' : 'en-GB', { month: 'long', year: 'numeric' }).format(new Date(`${value}-15T12:00:00Z`));

export function CommissionsPage() {
  const { data, error } = useData<CommissionListItem[]>('/commissions');
  const [month, setMonth] = useState('');
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const months = [...new Set((data ?? []).map((note) => note.paidDate.slice(0, 7)))];
  const rows = (data ?? []).filter((note) => (!month || note.paidDate.startsWith(month)) && (!status || note.status === status));
  const total = (pick: (note: CommissionListItem) => number) =>
    rows.reduce((sum, note) => sum + Math.round(pick(note) * 100), 0) / 100;
  return <>
    <Header title={t('Commission notes')} subtitle={t('Created for every paid invoice: 15% of the profit.')} />
    <ErrorBox message={error} />
    {!data ? (!error && <Loading />) : !data.length ? (
      <Empty title={t('No commission notes yet')}><p>{t('A note is created when an invoice is marked payment complete.')}</p></Empty>
    ) : <>
      <CommissionPendingBar notes={data} />
      <section className="commission-overview" aria-label={t('Summary')}>
        <article className="commission-hero"><span>{t('Total commission')}</span><strong>{money(total((n) => n.commission))}</strong><small>{rows.length} {t('documents')}</small></article>
        <article><span>{t('Sales (before VAT)')}</span><strong>{money(total((n) => n.sale))}</strong></article>
        <article><span>{t('Total profit')}</span><strong>{money(total((n) => n.profit))}</strong></article>
      </section>
      <div className="commission-filters">
        <div className="commission-tabs" role="group" aria-label={t('Status')}>
          {(['', ...commissionStatuses] as const).map((value) => {
            const count = value ? data.filter((note) => note.status === value).length : data.length;
            return <button type="button" key={value || 'all'} className={value ? `commission-tab-${value.toLowerCase()}` : undefined} aria-pressed={status === value} onClick={() => setParams(value ? { status: value } : {})}>
              {t(value ? commissionStatusLabels[value] : 'All')}<em>{count}</em>
            </button>;
          })}
        </div>
        <select aria-label={t('Month')} value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="">{t('All months')}</option>
          {months.map((value) => <option key={value} value={value}>{monthName(value)}</option>)}
        </select>
      </div>
      {rows.length > 0 && <CommissionTeamSummary notes={rows} />}
      {!rows.length ? <Empty title={t('No commission notes match')}><p>{t('Try another status or month.')}</p></Empty> : <ul className="commission-list">
        {rows.map((note) => <li key={note.id}>
          <Link to={`/commissions/${note.id}`}>
            <div className="commission-who">
              <strong>{note.customerName}</strong>
              <small>{note.noteNumber} · {note.invoiceNumber}{note.edited ? ` · ${t('Edited')}` : ''}</small>
              <div><CommissionState note={note} /><small>{t('Customer paid on')} {day(note.paidDate)}</small></div>
            </div>
            <div className="commission-money">
              <span>{t('Commission')}</span>
              <strong>{money(note.commission)}</strong>
              <small>{t('Sales (before VAT)')} {money(note.sale)}</small>
              <small>{t('Profit')} {money(note.profit)}</small>
            </div>
          </Link>
        </li>)}
      </ul>}
    </>}
  </>;
}

/** Each salesperson's share across the listed notes, and what stays with the company. */
function CommissionTeamSummary({ notes }: { notes: CommissionListItem[] }) {
  const team = new Map<string, { name: string; percents: Set<number>; amount: number; received: number }>();
  let commission = 0;
  let shared = 0;
  for (const note of notes) {
    commission += Math.round(note.commission * 100);
    for (const share of note.shares) {
      const person = team.get(share.email) ?? { name: share.name, percents: new Set<number>(), amount: 0, received: 0 };
      const amount = Math.round(commissionShareAmount(note.commission, share.percent) * 100);
      person.percents.add(share.percent);
      person.amount += amount;
      if (note.receivedDate) person.received += amount;
      shared += amount;
      team.set(share.email, person);
    }
  }
  return <section className="panel commission-team">
    <h2>{t('Share per salesperson')}</h2>
    <ul>
      {[...team].map(([email, person]) => <li key={email}>
        <span><strong>{person.name}</strong><small>{[...person.percents].map((p) => `${p}%`).join(' / ')}</small></span>
        <span className="commission-team-money"><strong>{money(person.amount / 100)}</strong><small>{t('Of which received')} {money(person.received / 100)}</small></span>
      </li>)}
      <li className="commission-team-company">
        <span><strong>{t('Remaining with the company')}</strong></span>
        <span className="commission-team-money"><strong>{money((commission - shared) / 100)}</strong></span>
      </li>
    </ul>
    {[...team.values()].every((person) => person.amount === 0) && <p className="muted">{t('Set each salesperson’s percentage in Settings.')} <Link className="text-link" to="/settings">{t('Settings')}</Link></p>}
  </section>;
}

/** Number inputs keep their text while typing; this is the value used for totals. */
function Amount({ value, onChange, label, allowNegative = false }: { value: number; onChange: (value: number) => void; label: string; allowNegative?: boolean }) {
  const [text, setText] = useState(String(value));
  const shown = Number(text || 0) === value ? text : String(value);
  return <input aria-label={label} type="number" inputMode="decimal" step="0.01" min={allowNegative ? undefined : 0} value={shown}
    onChange={(e) => { setText(e.target.value); onChange(Number(e.target.value || 0)); }} />;
}

/** Photos attached to a commission note (max 5). Saved immediately, independent of the figures form. */
function CommissionImages({ note, onChange }: { note: CommissionNote; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remaining = commissionImageLimit - note.images.length;
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError('');
    const chosen = [...files];
    if (chosen.length > remaining) { setError(`${t('You can attach up to 5 images per note. Images left:')} ${remaining}`); return; }
    const tooBig = chosen.find((file) => file.size > commissionImageMaxBytes);
    if (tooBig) { setError(`${tooBig.name}: ${t('Each image must be 10 MB or smaller.')}`); return; }
    setBusy(true);
    try {
      for (const file of chosen) {
        const form = new FormData();
        form.append('file', file);
        await api(`/commissions/${note.id}/images`, { method: 'POST', body: form });
      }
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); onChange(); }
  }
  async function remove(imageId: string, name: string) {
    if (!window.confirm(`${name}\n\n${t('Remove this image from the note?')}`)) return;
    setBusy(true); setError('');
    try { await api(`/commissions/${note.id}/images/${imageId}`, { method: 'DELETE' }); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); onChange(); }
  }
  return <section className="panel quotation-section invoice-slips">
    <div className="section-heading"><h2>{t('Images')} <small>{note.images.length}/{commissionImageLimit}</small></h2>
      <label className={`button${busy || remaining <= 0 ? ' disabled' : ''}`}>
        <ImagePlus size={16} />{busy ? t('Uploading…') : t('Attach images')}
        <input type="file" hidden multiple accept="image/jpeg,image/png,image/webp" disabled={busy || remaining <= 0} onChange={(e) => { void upload(e.target.files); e.target.value = ''; }} />
      </label>
    </div>
    <ErrorBox message={error} />
    {note.images.length ? <div className="invoice-slip-grid">{note.images.map((image) => {
      const url = `/api/commissions/${note.id}/images/${image.id}`;
      return <div className="invoice-slip" key={image.id}>
        <a href={url} target="_blank" rel="noreferrer" className="invoice-slip-preview" title={image.fileName}><img src={url} alt={image.fileName} loading="lazy" /></a>
        <div className="invoice-slip-meta"><strong title={image.fileName}>{image.fileName}</strong></div>
        <button type="button" className="icon-button danger" aria-label={t('Remove image')} disabled={busy} onClick={() => void remove(image.id, image.fileName)}><Trash2 size={15} /></button>
      </div>;
    })}</div> : <p className="muted">{t('No images yet. Attach up to 5 images (JPG, PNG or WEBP, up to 10 MB each).')}</p>}
  </section>;
}

export function CommissionPage() {
  const { id } = useParams();
  const { data: note, error, reload } = useData<CommissionNote>(`/commissions/${id}`);
  const [form, setForm] = useState<CommissionData | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [saved, setSaved] = useState(false);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
  const [receivedOn, setReceivedOn] = useState(today);
  if (!note) return error ? <ErrorBox message={error} /> : <Loading />;
  const draft = form ?? note.data;
  const totals = calculateCommission(draft);
  const change = (patch: Partial<CommissionData>) => { setSaved(false); setForm({ ...draft, ...patch }); };
  const changeLine = (index: number, patch: Partial<CommissionData['lines'][number]>) =>
    change({ lines: draft.lines.map((line, i) => (i === index ? { ...line, ...patch } : line)) });
  async function run(action: () => Promise<unknown>) {
    setBusy(true); setActionError(''); setSaved(false);
    try { await action(); setForm(null); setSaved(true); reload(); }
    catch (err) { setActionError((err as Error).message); }
    finally { setBusy(false); }
  }
  const setReceived = (receivedDate: string | null) =>
    void (async () => {
      setBusy(true); setActionError('');
      // Keeps unsaved edits of the figures in the form.
      try { await api(`/commissions/${note.id}/received`, { method: 'POST', body: JSON.stringify({ receivedDate }) }); reload(); }
      catch (err) { setActionError((err as Error).message); }
      finally { setBusy(false); }
    })();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => api(`/commissions/${note.id}`, { method: 'PATCH', body: JSON.stringify(draft) }));
  };
  const reset = () => {
    if (window.confirm(t('Replace your edits with the figures from the invoice and Inventory?')))
      void run(() => api(`/commissions/${note.id}/reset`, { method: 'POST' }));
  };
  const figure = (label: string, key: 'charges' | 'discount' | 'vatIncluded' | 'transportCost' | 'repairCost' | 'otherCost' | 'ratePercent') =>
    <Field label={t(label)}><Amount label={t(label)} value={draft[key]} onChange={(value) => change({ [key]: value })} /></Field>;
  const override = (label: string, key: 'profitOverride' | 'commissionOverride', calculated: number) => <div>
    <label className="quotation-check"><input type="checkbox" checked={draft[key] !== null} onChange={(e) => change({ [key]: e.target.checked ? calculated : null })} />{t(label)}</label>
    {draft[key] !== null && <Amount label={t(label)} allowNegative={key === 'profitOverride'} value={draft[key]} onChange={(value) => change({ [key]: value })} />}
  </div>;
  return <>
    <Link className="back" to="/commissions"><ArrowLeft size={16} />{t('Commission notes')}</Link>
    <Header title={note.noteNumber} subtitle={`${note.customerName} · ${t('Customer paid on')} ${day(note.paidDate)}`} action={<div className="header-actions">
      <Link className="button" to={`/invoices/${note.invoiceId}`}>{note.invoiceNumber}</Link>
    </div>} />
    <ErrorBox message={actionError} />
    {saved && <p className="success-note">{t('Saved.')}</p>}
    <section className="panel commission-receive-panel">
      <div>
        <CommissionState note={note} />
        <small>{t('Customer paid on')}: {day(note.paidDate)} · {t('Delivered')}: {note.deliveredDate ? day(note.deliveredDate) : t('not yet')}</small>
      </div>
      {note.receivedDate ? (
        <button type="button" disabled={busy} onClick={() => setReceived(null)}>{t('Mark as not received')}</button>
      ) : (
        <div className="commission-receive">
          <label>{t('Received date')}<input type="date" value={receivedOn} max={today} onChange={(e) => setReceivedOn(e.target.value)} /></label>
          <button type="button" className="primary" disabled={busy || !receivedOn} onClick={() => setReceived(receivedOn)}>{t('Mark as received')}</button>
        </div>
      )}
    </section>
    <form onSubmit={submit} className="quotation-detail-layout">
      <div>
        <section className="panel quotation-section"><h2>{t('Products')}</h2>
          <div className="commission-lines">
            {draft.lines.map((line, index) => <div className="commission-line" key={index}>
              <Field label={t('Product')}><input value={line.name} onChange={(e) => changeLine(index, { name: e.target.value })} /></Field>
              <Field label={t('Sale price')}><Amount label={t('Sale price')} value={line.sale} onChange={(value) => changeLine(index, { sale: value })} /></Field>
              <Field label={t('Purchase cost')}><Amount label={t('Purchase cost')} value={line.cost} onChange={(value) => changeLine(index, { cost: value })} /></Field>
              <button type="button" className="danger" aria-label={t('Remove')} onClick={() => change({ lines: draft.lines.filter((_, i) => i !== index) })}><Trash2 size={16} /></button>
            </div>)}
          </div>
          <button type="button" onClick={() => change({ lines: [...draft.lines, { name: '', sku: '', sale: 0, cost: 0 }] })}><Plus size={16} />{t('Add line')}</button>
        </section>
        <section className="panel quotation-section"><h2>{t('Sales adjustments (add / deduct)')}</h2><div className="form-grid">
          {figure('Delivery, installation and other charges', 'charges')}
          {figure('Special discount', 'discount')}
          {figure('VAT included in prices', 'vatIncluded')}
        </div></section>
        <section className="panel quotation-section"><h2>{t('Cost')}</h2><div className="form-grid">
          {figure('Transport cost', 'transportCost')}
          {figure('Repair cost', 'repairCost')}
          {figure('Other expenses', 'otherCost')}
        </div></section>
        <section className="panel quotation-section"><h2>{t('Commission')}</h2>
          <div className="form-grid">{figure('Commission rate (%)', 'ratePercent')}</div>
          {override('Enter the profit myself', 'profitOverride', totals.profit)}
          {override('Enter the commission myself', 'commissionOverride', totals.commission)}
          <Field label={t('Additional notes')}><textarea rows={3} value={draft.notes} onChange={(e) => change({ notes: e.target.value })} /></Field>
        </section>
        <CommissionImages note={note} onChange={reload} />
      </div>
      <aside className="panel quotation-summary"><h2>{t('Summary')}</h2>
        {([['Sales (before VAT)', totals.sale], ['Total cost', totals.cost], ['Profit', totals.profit], ['Owner share', totals.ownerShare]] as const).map(([label, value]) =>
          <div className="quotation-summary-line" key={label}><span>{t(label)}</span><strong>{money(value)}</strong></div>)}
        <div className="quotation-grand-total"><span>{t('Commission')}</span><strong>{money(totals.commission)}</strong></div>
        <div className="commission-shares">
          <h3>{t('Share per salesperson')}</h3>
          {note.shares.map((share) => <div className="quotation-summary-line" key={share.email}><span>{share.name} ({share.percent}%)</span><strong>{money(commissionShareAmount(totals.commission, share.percent))}</strong></div>)}
          <div className="quotation-summary-line"><span>{t('Remaining with the company')}</span><strong>{money((Math.round(totals.commission * 100) - note.shares.reduce((sum, share) => sum + Math.round(commissionShareAmount(totals.commission, share.percent) * 100), 0)) / 100)}</strong></div>
        </div>
        <div className="quotation-summary-actions">
          <button className="primary" disabled={busy}>{busy ? t('Saving…') : t('Save')}</button>
          <button type="button" disabled={busy} onClick={reset}>{t('Recalculate from invoice')}</button>
        </div>
        {note.updatedBy && <small>{t('Last edited by')} {note.updatedBy}</small>}
      </aside>
    </form>
  </>;
}
