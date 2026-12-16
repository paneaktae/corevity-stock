import { useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CommissionPendingBar } from '../components/CommissionPendingBar';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import {
  calculateCommission,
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
      <div className="panel finance-period-filter">
        <label>{t('Month')}<select value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="">{t('All time')}</option>
          {months.map((value) => <option key={value} value={value}>{value}</option>)}
        </select></label>
        <label>{t('Status')}<select value={status} onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}>
          <option value="">{t('All')}</option>
          {commissionStatuses.map((value) => <option key={value} value={value}>{t(commissionStatusLabels[value])}</option>)}
        </select></label>
      </div>
      <div className="finance-card-grid">
        <article className="panel finance-stat"><span>{t('Total commission')}</span><strong>{money(total((n) => n.commission))}</strong><small>{rows.length} {t('documents')}</small></article>
        <article className="panel finance-stat"><span>{t('Sales (before VAT)')}</span><strong>{money(total((n) => n.sale))}</strong></article>
        <article className="panel finance-stat"><span>{t('Total profit')}</span><strong>{money(total((n) => n.profit))}</strong></article>
      </div>
      <section className="panel report-section">
        <div className="report-table-wrap commission-wrap"><table className="report-table commission-table">
          <thead><tr><th>{t('Commission note')}</th><th>{t('Status')}</th><th className="num">{t('Sales (before VAT)')}</th><th className="num">{t('Profit')}</th><th className="num">{t('Commission')}</th></tr></thead>
          <tbody>{rows.map((note) => <tr key={note.id}>
            <td className="commission-main">
              <Link className="text-link" to={`/commissions/${note.id}`}><strong>{note.noteNumber}</strong></Link>
              <span className="commission-customer">{note.customerName}</span>
              <small className="report-sub">{note.invoiceNumber}{note.edited ? ` · ${t('Edited')}` : ''}</small>
            </td>
            <td className="commission-status" data-label={t('Status')}><CommissionState note={note} /><small className="report-sub">{t('Paid date')} {day(note.paidDate)}</small></td>
            <td className="num" data-label={t('Sales (before VAT)')}>{money(note.sale)}</td>
            <td className="num" data-label={t('Profit')}>{money(note.profit)}</td>
            <td className="num commission-amount" data-label={t('Commission')}>{money(note.commission)}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
    </>}
  </>;
}

/** Number inputs keep their text while typing; this is the value used for totals. */
function Amount({ value, onChange, label, allowNegative = false }: { value: number; onChange: (value: number) => void; label: string; allowNegative?: boolean }) {
  const [text, setText] = useState(String(value));
  const shown = Number(text || 0) === value ? text : String(value);
  return <input aria-label={label} type="number" inputMode="decimal" step="0.01" min={allowNegative ? undefined : 0} value={shown}
    onChange={(e) => { setText(e.target.value); onChange(Number(e.target.value || 0)); }} />;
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
    <Header title={note.noteNumber} subtitle={`${note.customerName} · ${day(note.paidDate)}`} action={<div className="header-actions">
      <Link className="button" to={`/invoices/${note.invoiceId}`}>{note.invoiceNumber}</Link>
    </div>} />
    <ErrorBox message={actionError} />
    {saved && <p className="success-note">{t('Saved.')}</p>}
    <section className="panel commission-receive-panel">
      <div>
        <CommissionState note={note} />
        <small>{t('Paid date')}: {day(note.paidDate)} · {t('Delivered')}: {note.deliveredDate ? day(note.deliveredDate) : t('not yet')}</small>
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
        <section className="panel quotation-section"><h2>{t('Sales amount')}</h2><div className="form-grid">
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
      </div>
      <aside className="panel quotation-summary"><h2>{t('Summary')}</h2>
        {([['Sales (before VAT)', totals.sale], ['Total cost', totals.cost], ['Profit', totals.profit], ['Owner share', totals.ownerShare]] as const).map(([label, value]) =>
          <div className="quotation-summary-line" key={label}><span>{t(label)}</span><strong>{money(value)}</strong></div>)}
        <div className="quotation-grand-total"><span>{t('Commission')}</span><strong>{money(totals.commission)}</strong></div>
        <div className="quotation-summary-actions">
          <button className="primary" disabled={busy}>{busy ? t('Saving…') : t('Save')}</button>
          <button type="button" disabled={busy} onClick={reset}>{t('Recalculate from invoice')}</button>
        </div>
        {note.updatedBy && <small>{t('Last edited by')} {note.updatedBy}</small>}
      </aside>
    </form>
  </>;
}
