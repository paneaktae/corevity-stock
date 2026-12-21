import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import {
  formatPercent,
  salesCommissionSummary,
  type PayoutNotice,
  type CommissionListItem,
  type SalesCommissionPerson,
  type SalesCommissionState,
} from '../../shared/commission';
import type { Settings } from '../../shared/schemas';
import { api, useData } from '../lib';
import { getLanguage, t } from '../i18n';
import { downloadCsv } from '../csv';
import { Empty, ErrorBox, Header, Loading } from '../components/ui';

const money = (value: number) =>
  new Intl.NumberFormat(getLanguage() === 'th' ? 'th-TH' : 'en-TH', { style: 'currency', currency: 'THB' }).format(value);
const day = (value: string) =>
  new Intl.DateTimeFormat(getLanguage() === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' }).format(new Date(`${value}T12:00:00+07:00`));
const monthName = (value: string) =>
  new Intl.DateTimeFormat(getLanguage() === 'th' ? 'th-TH' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' }).format(new Date(`${value}-15T12:00:00+07:00`));

const noticeLabels: Record<PayoutNotice, string> = {
  SENT: 'Payment recorded and a LINE message was sent.',
  NOT_LINKED: 'Payment recorded. No LINE message: this salesperson has not connected LINE.',
  NOT_CONFIGURED: 'Payment recorded. No LINE message: LINE is not set up.',
  FAILED: 'Payment recorded, but the LINE message could not be sent. Please tell the salesperson yourself.',
};
const stateLabels: Record<SalesCommissionState, string> = {
  PAID: 'Paid to salesperson',
  READY: 'Ready to pay',
  WAITING: 'Waiting for the company to receive',
};
const stateClass: Record<SalesCommissionState, string> = { PAID: 'commission-received', READY: 'commission-pending', WAITING: 'commission-waiting_delivery' };

/** Redraws any picture the browser can read as a JPEG no wider or taller than maxSide. */
async function toJpeg(file: File, maxSide: number) {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('Choose an image of the slip.');
  });
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Choose an image of the slip.'))), 'image/jpeg', 0.85));
}

/** One salesperson: totals, the invoices behind them and, for the administrator, payments. */
function PersonCard({ person, canPay, ownEmail, onChange }: { person: SalesCommissionPerson; canPay: boolean; ownEmail: string; onChange: () => void }) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
  const [paidDate, setPaidDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<PayoutNotice | null>(null);
  const [slip, setSlip] = useState<File | null>(null);
  // Changing the key empties the file input after a payment.
  const [slipInput, setSlipInput] = useState(0);
  const ready = person.lines.filter((line) => line.state === 'READY');
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    setNotice(null);
    try {
      await action();
    } catch (e) {
      setError(t((e as Error).message));
    } finally {
      setBusy(false);
      onChange();
    }
  }
  function pay() {
    if (!window.confirm(`${person.name}\n${t('Record this payment and notify by LINE?')} ${money(person.ready)} · ${ready.length} ${t('invoices')}`)) return;
    void run(async () => {
      const data = JSON.stringify({ email: person.email, noteIds: ready.map((line) => line.note.id), paidDate, expectedTotal: person.ready });
      let body: string | FormData = data;
      if (slip) {
        body = new FormData();
        body.append('data', data);
        body.append('slip', await toJpeg(slip, 2048), 'slip.jpg');
        body.append('preview', await toJpeg(slip, 480), 'preview.jpg');
      }
      const result = await api<{ notice: PayoutNotice }>('/commissions/payouts', { method: 'POST', body });
      setSlip(null);
      setSlipInput((value) => value + 1);
      setNotice(result.notice);
    });
  }
  function undo(noteId: string, invoiceNumber: string) {
    if (!window.confirm(`${person.name} · ${invoiceNumber}\n${t('Remove this payment record?')}`)) return;
    void run(() => api(`/commissions/${noteId}/payouts/${encodeURIComponent(person.email)}`, { method: 'DELETE' }));
  }
  return <section className="panel sales-commission-person">
    <header>
      <div><h2>{person.name}</h2><small>{t('Commission share (%)')}: {[...new Set(person.percents.map(formatPercent))].join(' / ') || '0%'}</small></div>
      <div className="sales-commission-received"><span>{t('Salesperson has received')}</span><strong>{money(person.paid)}</strong><small>{t('Received from')} {person.paidInvoices} {t('invoices')}</small></div>
    </header>
    <dl>
      <div><dt>{t('Total share')}</dt><dd>{money(person.total)}</dd><small>{person.lines.length} {t('invoices')}</small></div>
      <div><dt>{t('Ready to pay')}</dt><dd>{money(person.ready)}</dd><small>{ready.length} {t('invoices')}</small></div>
      <div><dt>{t('Waiting for the company to receive')}</dt><dd>{money(person.waiting)}</dd><small>{person.lines.filter((line) => line.state === 'WAITING').length} {t('invoices')}</small></div>
    </dl>
    <ErrorBox message={error} />
    {notice && <p className={notice === 'SENT' ? 'success-note' : 'muted'} role="status">{t(noticeLabels[notice])}</p>}
    {canPay && ready.length > 0 && <div className="commission-receive">
      <label>{t('Payment date')}<input type="date" value={paidDate} max={today} onChange={(e) => setPaidDate(e.target.value)} /></label>
      <label>{t('Transfer slip (optional)')}<input key={slipInput} type="file" accept="image/*" disabled={busy} onChange={(e) => setSlip(e.target.files?.[0] ?? null)} /></label>
      <button type="button" className="primary" disabled={busy || !paidDate} onClick={pay}>{t('Mark as paid')} {money(person.ready)}</button>
    </div>}
    {person.lines.length > 0 && <details>
      <summary>{t('Invoice details')} ({person.lines.length})</summary>
      <ul>
        {person.lines.map((line) => <li key={line.note.id}>
          <div>
            <strong>{line.note.customerName}</strong>
            <small><Link className="text-link" to={`/invoices/${line.note.invoiceId}`}>{line.note.invoiceNumber}</Link> · <Link className="text-link" to={`/commissions/${line.note.id}`}>{line.note.noteNumber}</Link> · {t('Customer paid on')} {day(line.note.paidDate)}</small>
            <span className={`commission-state ${stateClass[line.state]}`}>{t(stateLabels[line.state])}{line.paidDate && <> · {day(line.paidDate)}</>}</span>
          </div>
          <div className="sales-commission-amount">
            <strong>{money(line.amount)}</strong>
            <small>{formatPercent(line.percent)} {t('of')} {money(line.note.commission)}</small>
            {line.slipId && (canPay || person.email === ownEmail) && <a className="text-link" href={`/api/commissions/slips/${line.slipId}`} target="_blank" rel="noreferrer">{t('View slip')}</a>}
            {canPay && line.state === 'PAID' && <button type="button" disabled={busy} onClick={() => undo(line.note.id, line.note.invoiceNumber)}>{t('Undo payment')}</button>}
          </div>
        </li>)}
      </ul>
    </details>}
  </section>;
}

export function SalesCommissionPage() {
  // refresh keeps the cards on screen, so the result of a payment stays visible.
  const { data, error, refresh } = useData<CommissionListItem[]>('/commissions');
  const settings = useData<Settings>('/settings').data;
  const [month, setMonth] = useState('');
  const months = [...new Set((data ?? []).map((note) => note.paidDate.slice(0, 7)))];
  const summary = salesCommissionSummary((data ?? []).filter((note) => !month || note.paidDate.startsWith(month)));
  const exportCsv = () => downloadCsv(`sales-commission_${month || 'all'}.csv`,
    ['Salesperson', 'Email', 'Invoice', 'Commission note', 'Customer', 'Customer paid', 'Note commission', 'Share %', 'Share amount', 'Status', 'Paid to salesperson'],
    summary.people.flatMap((person) => person.lines.map((line) => [person.name, person.email, line.note.invoiceNumber, line.note.noteNumber, line.note.customerName, line.note.paidDate, line.note.commission, Math.round(line.percent * 100) / 100, line.amount, line.state, line.paidDate ?? ''])));
  return <>
    <Header title={t('Sales commission summary')} subtitle={t('Each salesperson’s share of the commission notes.')} />
    <ErrorBox message={error} />
    {!data ? !error && <Loading /> : !data.length ? <Empty title={t('No commission notes yet')}><p>{t('A note is created when an invoice is marked payment complete.')}</p></Empty> : <>
      <div className="commission-filters">
        <select aria-label={t('Month')} value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="">{t('All months')}</option>
          {months.map((value) => <option key={value} value={value}>{monthName(value)}</option>)}
        </select>
        <button type="button" onClick={exportCsv}><Download size={16} />CSV</button>
      </div>
      <section className="commission-overview sales-commission-overview" aria-label={t('Summary')}>
        <article className="commission-hero"><span>{t('Paid to salespeople')}</span><strong>{money(summary.paid)}</strong><small>{t('Received from')} {summary.paidInvoices} {t('invoices')}</small></article>
        <article><span>{t('Ready to pay')}</span><strong>{money(summary.ready)}</strong></article>
        <article><span>{t('Waiting for the company to receive')}</span><strong>{money(summary.waiting)}</strong></article>
        <article><span>{t('Remaining with the company')}</span><strong>{money(summary.company)}</strong></article>
      </section>
      {summary.people.every((person) => !person.lines.length) && <p className="muted">{t('Set each salesperson’s percentage in Settings.')} <Link className="text-link" to="/settings">{t('Settings')}</Link></p>}
      {summary.people.map((person) => <PersonCard key={person.email} person={person} canPay={!!settings?.canManageUsers} ownEmail={settings?.userEmail.toLowerCase() ?? ''} onChange={refresh} />)}
    </>}
  </>;
}
