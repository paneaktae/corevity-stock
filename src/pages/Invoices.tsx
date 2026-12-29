import { Suspense, lazy, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileText, Paperclip, Pencil, Plus, Search, Trash2, Truck, Upload } from 'lucide-react';
import { deliverableInvoiceStatuses } from '../../shared/delivery-notes';
import {
  REMAINING_BALANCE_NOTE,
  invoiceAttachmentLimit,
  invoiceAttachmentMaxBytes,
  invoiceStatuses,
  invoiceTransitions,
  type Invoice,
  type InvoiceListItem,
  type InvoiceStatus,
  type InvoiceUpdateInput,
} from '../../shared/invoices';
import { quotationItemTitle, type Quotation } from '../../shared/quotations';
import { calculateQuotationTotals, fromMinor, lineDiscountFromUnit, toMinor, unitDiscountOf } from '../../shared/quotation-money';
import type { PrintableDocument, PrintOptions } from '../quotationPrint';
import { BankAccountSelect } from '../components/BankAccountSelect';
import { PaymentInfo } from '../components/PaymentInfo';
import { WarrantyInfo, WarrantyPicker } from '../components/Warranty';
import { bankLogoPath } from '../../shared/thai-banks';
import { PreviewDialog } from '../components/PreviewDialog';
import { DepositDialog, type DepositInput } from '../components/DepositDialog';
import { api, date, useData, useDebounce } from '../lib';
import { t } from '../i18n';
import { AddLink, Badge, Empty, ErrorBox, Field, Header, Loading } from '../components/ui';
import { BilingualTermField } from '../components/BilingualTerms';
import { formatCurrency } from './Quotations';
import { InvoiceDeliveries } from './Deliveries';

type DraftItem = {
  id: string;
  productId: string | null;
  sku: string;
  imageAvailable: boolean;
  displayName: string;
  description: string;
  showDescription: boolean;
  quantity: number;
  unitPrice: string;
  discount: string;
};
type DraftForm = Omit<InvoiceUpdateInput, 'items'> & { items: DraftItem[] };

const customerName = (invoice: Pick<Invoice, 'customer'>) =>
  invoice.customer.companyName || invoice.customer.name;

const actionLabels: Record<InvoiceStatus, string> = {
  DRAFT: 'Back to draft',
  ISSUED: 'Issue invoice',
  DEPOSIT_COMPLETE: 'Mark deposit complete',
  PAYMENT_COMPLETE: 'Mark payment complete',
  CANCELLED: 'Cancel invoice',
};

/** Still to collect; a paid invoice owes nothing, whatever its deposits add up to. */
const balanceOf = (invoice: Invoice) =>
  invoice.status === 'PAYMENT_COMPLETE' ? 0 : fromMinor(Math.max(0, toMinor(invoice.netPayable) - toMinor(invoice.depositAmount)));
const receivedOf = (invoice: Invoice): [label: string, value: number] =>
  invoice.status === 'PAYMENT_COMPLETE' ? ['Paid', invoice.netPayable] : ['Deposit', invoice.depositAmount];

/** Status changes that move stock ask for confirmation first. */
function confirmMessage(invoice: Invoice, next: InvoiceStatus) {
  const products = invoice.items
    .filter((item) => item.productId)
    .map((item) => `• ${item.sku} ${quotationItemTitle(item.productName, item.specification)}`)
    .join('\n');
  if (next === 'PAYMENT_COMPLETE')
    return [
      `${t('Mark the payment as complete? These products will be marked sold to')} ${customerName(invoice)}:`,
      products,
      invoice.status === 'DEPOSIT_COMPLETE' && balanceOf(invoice) > 0
        ? `${t('The remaining balance will be recorded as received today:')} ${formatCurrency(balanceOf(invoice), invoice.currency)}`
        : '',
      t('This cannot be undone.'),
    ].filter(Boolean).join('\n\n');
  if (next === 'CANCELLED' && invoice.status === 'DEPOSIT_COMPLETE')
    return `${t('Cancel this invoice? The reservations for these products will be released:')}\n\n${products}`;
  if (next === 'CANCELLED') return t('Cancel this invoice?');
  return '';
}

/** Server stock errors list SKUs after a fixed prefix; translate the fixed parts. */
function localizeStockError(message: string) {
  const match = /^(These products cannot be (?:reserved|sold)): (.*)\.$/.exec(message);
  if (!match) return message;
  const list = match[2].replace(
    /\((archived|already sold|not available|reserved for another customer)\)/g,
    (_, reason: string) => `(${t(reason)})`,
  );
  return `${t(match[1])}: ${list}`;
}

export function invoicePrintOptions(invoice: Invoice): PrintOptions {
  return {
    title: 'Invoice',
    englishTitle: 'INVOICE',
    secondDateLabel: 'Due date',
    reference: ['Quotation reference', invoice.quotationNumber],
    afterTotal:
      invoice.depositAmount > 0
        ? [
            receivedOf(invoice),
            ['Balance due', balanceOf(invoice)],
          ]
        : [],
    hideStockNotes: true,
    showBankAccount: true,
  };
}
function printable(invoice: Invoice): PrintableDocument {
  // Invoices print no delivery terms.
  return { ...invoice, quotationNumber: invoice.invoiceNumber, validUntil: invoice.dueDate, deliveryTerms: '', deliveryTermsEn: '' };
}

/** Overdue / due-soon badge with the balance still to collect. */
function DueBadge({ invoice }: { invoice: InvoiceListItem }) {
  if (!invoice.dueState) return null;
  return <span className="invoice-due"><Badge value={invoice.dueState} /><small>{t('Balance due')} {formatCurrency(invoice.balanceDue, invoice.currency)}</small></span>;
}

export function InvoicesPage() {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('newest');
  const due = params.get('due') === 'OVERDUE' || params.get('due') === 'DUE_SOON' ? params.get('due')! : '';
  const search = useDebounce(query);
  const { data, error } = useData<InvoiceListItem[]>(
    `/invoices?q=${encodeURIComponent(search)}&status=${status}&sort=${sort}&due=${due}`,
  );
  const setDue = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('due', value);
    else next.delete('due');
    setParams(next, { replace: true });
  };
  return <>
    <Header title={t('Invoices')} subtitle={t('Invoices issued from quotations. Deposit and payment update stock.')} action={<AddLink to="/invoices/new">{t('Create invoice')}</AddLink>} />
    <div className="panel toolbar quotation-toolbar">
      <label className="search"><Search size={18} /><input aria-label={t('Search invoices')} placeholder={t('Search invoice number, quotation number or customer')} value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <select aria-label={t('Filter by status')} value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">{t('All invoice statuses')}</option>
        {invoiceStatuses.map((v) => <option key={v} value={v}>{t(v)}</option>)}
      </select>
      <select aria-label={t('Filter by due date')} value={due} onChange={(e) => setDue(e.target.value)}>
        <option value="">{t('Any due date')}</option>
        <option value="OVERDUE">{t('Overdue')}</option>
        <option value="DUE_SOON">{t('Due soon')}</option>
      </select>
      <select aria-label={t('Sort by date')} value={sort} onChange={(e) => setSort(e.target.value)}>
        <option value="newest">{t('Newest first')}</option><option value="oldest">{t('Oldest first')}</option>
      </select>
    </div>
    <ErrorBox message={error} />
    {!data && !error ? <Loading /> : data?.length ? <div className="panel quotation-list-wrap">
      <table className="quotation-table"><thead><tr><th>{t('Invoice number')}</th><th>{t('Customer')}</th><th>{t('Quotation reference')}</th><th>{t('Issue date')}</th><th>{t('Due date')}</th><th>{t('Total')}</th><th>{t('Status')}</th></tr></thead>
        <tbody>{data.map((invoice) => <tr key={invoice.id}>
          <td><Link className="text-link" to={`/invoices/${invoice.id}`}><strong>{invoice.invoiceNumber}</strong></Link></td>
          <td><Link className="text-link" to={`/invoices/${invoice.id}`}>{customerName(invoice)}</Link></td>
          <td><Link className="text-link" to={`/quotations/${invoice.quotationId}`}>{invoice.quotationNumber}</Link></td>
          <td>{date(invoice.issueDate)}</td><td>{date(invoice.dueDate)}<DueBadge invoice={invoice} /></td>
          <td className="quotation-money">{formatCurrency(invoice.total, invoice.currency)}</td><td><Badge value={invoice.status} /></td>
        </tr>)}</tbody>
      </table>
      <div className="quotation-cards">{data.map((invoice) => <Link className="quotation-card panel" key={invoice.id} to={`/invoices/${invoice.id}`}>
        <div className="section-heading"><strong>{invoice.invoiceNumber}</strong><Badge value={invoice.status} /></div><span>{customerName(invoice)}</span><small>{invoice.quotationNumber} · {t('Due date')} {date(invoice.dueDate)}</small><DueBadge invoice={invoice} /><strong>{formatCurrency(invoice.total, invoice.currency)}</strong>
      </Link>)}</div>
    </div> : due ? <Empty title={due === 'OVERDUE' ? t('No overdue invoices') : t('No invoices due soon')}><p>{t('Every open invoice is within its due date.')}</p></Empty> : <Empty title={t('No invoices yet')}><p>{t('Open a quotation and choose Create invoice.')}</p></Empty>}
  </>;
}

type QuoteChoice = Pick<Quotation, 'id' | 'quotationNumber' | 'customer' | 'issueDate' | 'currency' | 'status'> & { total: number };

/** Whether a quotation can get a new invoice, and why not. */
function invoiceBlocker(quote: Quotation) {
  if (quote.status === 'CANCELLED' || quote.status === 'REJECTED')
    return t('Cancelled or rejected quotations cannot be invoiced.');
  if (quote.invoice && quote.invoice.status !== 'CANCELLED')
    return t('This quotation already has an invoice. Cancel it before issuing a new one.');
  return '';
}

/** Create an invoice by finding the quotation it comes from. */
export function InvoiceCreate() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('quotationId');
  const [query, setQuery] = useState('');
  const search = useDebounce(query);
  const { data: results } = useData<QuoteChoice[]>(search ? `/quotations?q=${encodeURIComponent(search)}` : null);
  const { data: quote, error: quoteError } = useData<Quotation>(selectedId ? `/quotations/${selectedId}` : null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const blocker = quote ? invoiceBlocker(quote) : '';
  async function create() {
    if (!quote) return;
    setBusy(true); setError('');
    try {
      const invoice = await api<Invoice>('/invoices', { method: 'POST', body: JSON.stringify({ quotationId: quote.id }) });
      navigate(`/invoices/${invoice.id}/edit`);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return <>
    <Link className="back" to="/invoices"><ArrowLeft size={16} />{t('Invoices')}</Link>
    <Header title={t('Create invoice')} subtitle={t('Find the quotation by its number. Customer, products and prices are copied from it.')} />
    <ErrorBox message={error} />
    <div className="quotation-editor-layout">
      <div className="quotation-editor-main">
        <section className="panel quotation-section"><h2>{t('Quotation')}</h2>
          <Field label={t('Quotation number')}><input autoFocus value={query} placeholder={t('e.g. QT-2026-0003 or customer name')} onChange={(e) => setQuery(e.target.value)} /></Field>
          {search && <div className="quotation-search-results invoice-quote-results">
            {results?.length ? results.map((choice) => <button type="button" key={choice.id} className={choice.id === selectedId ? 'selected' : ''} onClick={() => { setParams({ quotationId: choice.id }); setQuery(''); }}>
              <span><strong>{choice.quotationNumber}</strong><small>{choice.customer.companyName || choice.customer.name} · {date(choice.issueDate)} · {formatCurrency(choice.total, choice.currency)}</small></span>
              <Badge value={choice.status} />
            </button>) : results ? <div className="quotation-no-items">{t('No quotations match this search.')}</div> : <Loading />}
          </div>}
        </section>
        {selectedId && !quote && <><ErrorBox message={quoteError} />{!quoteError && <Loading />}</>}
        {quote && <section className="panel quotation-section">
          <div className="section-heading"><h2>{quote.quotationNumber}</h2><Badge value={quote.status} /></div>
          <div className="quotation-facts">{[[t('Customer'), quote.customer.companyName || quote.customer.name], [t('Issue date'), date(quote.issueDate)], [t('Sales contact'), quote.salesContactName]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
          <div className="quotation-detail-items"><h3>{t('Products')}</h3>{quote.items.map((item) => <div className="quotation-detail-item" key={item.id}>
            {item.imageAvailable ? <img src={`/api/quotations/${quote.id}/items/${item.id}/image`} alt="" /> : <div className="quotation-image-placeholder"><FileText size={18} /></div>}
            <div className="grow"><strong>{quotationItemTitle(item.productName, item.specification)}</strong><small>{item.sku}</small><small>{item.quantity} × {formatCurrency(item.unitPrice, quote.currency)}</small>{item.productStatus && item.productStatus !== 'AVAILABLE' ? <span className="invoice-stock"><Badge value={item.productStatus} /></span> : null}</div>
            <strong>{formatCurrency(item.lineTotal, quote.currency)}</strong>
          </div>)}</div>
          {quote.invoice && <p className="muted">{t('Linked invoice')}: <Link className="text-link" to={`/invoices/${quote.invoice.id}`}>{quote.invoice.invoiceNumber}</Link> · {t(quote.invoice.status)}</p>}
        </section>}
      </div>
      <aside className="panel quotation-summary"><h2>{t('Summary')}</h2>
        {quote ? <>
          {[[t('Subtotal'), quote.subtotal], ...(quote.vatEnabled ? [[`${t('VAT')} (${quote.vatRate}%)`, quote.vatAmount] as [string, number]] : [])].map(([label, value]) => <div className="quotation-summary-line" key={String(label)}><span>{label}</span><strong>{formatCurrency(Number(value), quote.currency)}</strong></div>)}
          <div className="quotation-grand-total"><span>{t('Grand total')}</span><strong>{formatCurrency(quote.grandTotal, quote.currency)}</strong></div>
          {blocker ? <div className="warning">{blocker}</div> : null}
          <div className="quotation-summary-actions"><button type="button" className="primary" disabled={busy || !!blocker} onClick={() => void create()}>{busy ? t('Saving…') : t('Create invoice')}</button><Link className="button" to="/invoices">{t('Cancel')}</Link></div>
          <small>{t('The invoice starts as a draft, so you can set the deposit and due date next.')}</small>
        </> : <p className="muted">{t('Search for a quotation to see its products and total.')}</p>}
      </aside>
    </div>
  </>;
}

function fileSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Payment slips attached to an invoice as evidence (max 5). */
function InvoiceSlips({ invoice, onChange }: { invoice: Invoice; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remaining = invoiceAttachmentLimit - invoice.attachments.length;
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError('');
    const chosen = [...files];
    if (chosen.length > remaining) {
      setError(`${t('You can attach up to 5 files per invoice. Files left:')} ${remaining}`);
      return;
    }
    const tooBig = chosen.find((file) => file.size > invoiceAttachmentMaxBytes);
    if (tooBig) {
      setError(`${tooBig.name}: ${t('Each file must be 10 MB or smaller.')}`);
      return;
    }
    setBusy(true);
    try {
      for (const file of chosen) {
        const form = new FormData();
        form.append('file', file);
        await api(`/invoices/${invoice.id}/attachments`, { method: 'POST', body: form });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onChange();
    }
  }
  async function remove(attachmentId: string, name: string) {
    if (!window.confirm(`${name}\n\n${t('Remove this slip from the invoice?')}`)) return;
    setBusy(true);
    setError('');
    try {
      await api(`/invoices/${invoice.id}/attachments/${attachmentId}`, { method: 'DELETE' });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onChange();
    }
  }
  return <section className="invoice-slips">
    <div className="section-heading"><h3><Paperclip size={16} />{t('Payment slips')} <small>{invoice.attachments.length}/{invoiceAttachmentLimit}</small></h3>
      <label className={`button${busy || remaining <= 0 ? ' disabled' : ''}`}>
        <Upload size={16} />{busy ? t('Uploading…') : t('Attach slip')}
        <input type="file" hidden multiple accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy || remaining <= 0} onChange={(e) => { void upload(e.target.files); e.target.value = ''; }} />
      </label>
    </div>
    <ErrorBox message={error} />
    {invoice.attachments.length ? <div className="invoice-slip-grid">{invoice.attachments.map((attachment) => {
      const url = `/api/invoices/${invoice.id}/attachments/${attachment.id}`;
      return <div className="invoice-slip" key={attachment.id}>
        <a href={url} target="_blank" rel="noreferrer" className="invoice-slip-preview" title={attachment.fileName}>
          {attachment.mimeType.startsWith('image/') ? <img src={url} alt={attachment.fileName} loading="lazy" /> : <span><FileText size={28} />PDF</span>}
        </a>
        <div className="invoice-slip-meta"><strong title={attachment.fileName}>{attachment.fileName}</strong><small>{fileSize(attachment.fileSize)} · {date(attachment.createdAt)}</small></div>
        <button type="button" className="icon-button danger" aria-label={t('Remove slip')} disabled={busy} onClick={() => void remove(attachment.id, attachment.fileName)}><Trash2 size={15} /></button>
      </div>;
    })}</div> : <p className="muted">{t('No slips yet. Attach transfer slips or receipts (JPG, PNG, WEBP or PDF, up to 10 MB each).')}</p>}
  </section>;
}

const PdfPreview = lazy(() => import('../components/QuotationPdf'));
export function InvoicePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: invoice, error, reload } = useData<Invoice>(`/invoices/${id}`);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [askDeposit, setAskDeposit] = useState(false);
  const [editDeposit, setEditDeposit] = useState<Invoice['deposits'][number] | null>(null);
  const [showPdf, setShowPdf] = useState(false);
  const [pdfAssets, setPdfAssets] = useState<Record<string, string>>({});
  const [assetsBusy, setAssetsBusy] = useState(false);
  useEffect(() => {
    if (!invoice || !showPdf) return;
    let active = true;
    setAssetsBusy(true);
    const load = async () => {
      const result: Record<string, string> = {};
      const urls = [
        ...invoice.items.filter((item) => item.imageAvailable).map((item) => [`/api/invoices/${invoice.id}/items/${item.id}/image`, item.id] as const),
        ...(invoice.company.logoAvailable ? [[`/api/invoices/${invoice.id}/company-logo`, 'companyLogo'] as const] : []),
        ...(bankLogoPath(invoice.company.bankName ?? '') ? [[bankLogoPath(invoice.company.bankName ?? '')!, 'bankLogo'] as const] : []),
      ];
      await Promise.all(urls.map(async ([url, key]) => {
        try {
          const response = await fetch(url);
          if (!response.ok) return;
          const blob = await response.blob();
          result[key] = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          });
        } catch { /* Missing optional images are left out of the printout. */ }
      }));
      if (active) { setPdfAssets(result); setAssetsBusy(false); }
    };
    void load();
    return () => { active = false; };
  }, [invoice, showPdf]);
  if (!invoice) return <><ErrorBox message={error} />{!error && <Loading />}</>;
  const current = invoice;
  async function changeStatus(next: InvoiceStatus) {
    // A deposit is confirmed in its own popup, which also records the amount.
    if (next === 'DEPOSIT_COMPLETE') { setActionError(''); setAskDeposit(true); return; }
    const message = confirmMessage(current, next);
    if (message && !window.confirm(message)) return;
    setBusy(true); setActionError('');
    try { await api(`/invoices/${current.id}/status`, { method: 'POST', body: JSON.stringify({ status: next }) }); reload(); }
    catch (e) { setActionError(localizeStockError((e as Error).message)); }
    finally { setBusy(false); }
  }
  async function recordDeposit({ amount, receivedDate, note }: DepositInput) {
    try {
      // The first deposit moves the invoice to deposit complete; later ones are added as installments.
      if (editDeposit) await api(`/invoices/${current.id}/deposits/${editDeposit.id}`, { method: 'PATCH', body: JSON.stringify({ amount, receivedDate, note }) });
      else if (current.status === 'DEPOSIT_COMPLETE') await api(`/invoices/${current.id}/deposits`, { method: 'POST', body: JSON.stringify({ amount, receivedDate, note }) });
      else await api(`/invoices/${current.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'DEPOSIT_COMPLETE', depositAmount: amount }) });
    } catch (e) {
      throw new Error(localizeStockError((e as Error).message), { cause: e });
    }
    setAskDeposit(false);
    setEditDeposit(null);
    reload();
  }
  async function removeDeposit(deposit: Invoice['deposits'][number]) {
    if (!window.confirm(`${t('Remove this deposit?')}\n\n${date(deposit.receivedDate)} · ${formatCurrency(deposit.amount, current.currency)}`)) return;
    setBusy(true); setActionError('');
    try { await api(`/invoices/${current.id}/deposits/${deposit.id}`, { method: 'DELETE' }); reload(); }
    catch (e) { setActionError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function remove() {
    const message = current.status === 'DEPOSIT_COMPLETE'
      ? `${t('Delete this invoice? The reservations for these products will be released:')}\n\n${current.items.filter((item) => item.productId).map((item) => `• ${item.sku} ${quotationItemTitle(item.productName, item.specification)}`).join('\n')}`
      : t('Delete this invoice? This cannot be undone.');
    if (!window.confirm(`${current.invoiceNumber}\n\n${message}`)) return;
    setBusy(true); setActionError('');
    try { await api(`/invoices/${current.id}`, { method: 'DELETE' }); navigate('/invoices'); }
    catch (e) { setActionError((e as Error).message); setBusy(false); }
  }
  const balance = balanceOf(invoice);
  const [receivedLabel, received] = receivedOf(invoice);
  const nextStatuses = invoiceTransitions[invoice.status];
  const Pdf = PdfPreview;
  return <>
    <Link className="back" to="/invoices"><ArrowLeft size={16} />{t('Invoices')}</Link>
    <Header title={invoice.invoiceNumber} subtitle={`${customerName(invoice)} · ${date(invoice.issueDate)}`} action={<div className="header-actions">
      <Link className="button" to={`/quotations/${invoice.quotationId}`}><FileText size={16} />{invoice.quotationNumber}</Link>
      {invoice.status === 'DRAFT' && <Link className="button" to={`/invoices/${invoice.id}/edit`}>{t('Edit draft')}</Link>}
      {deliverableInvoiceStatuses.includes(invoice.status) && <Link className="button" to={`/deliveries/new?invoiceId=${encodeURIComponent(invoice.id)}`}><Truck size={16} />{t('Create delivery note')}</Link>}
      {invoice.status !== 'PAYMENT_COMPLETE' && <button type="button" className="danger" disabled={busy} onClick={() => void remove()}><Trash2 size={16} />{t('Delete invoice')}</button>}
      <button className="primary" type="button" onClick={() => setShowPdf((v) => !v)}><FileText size={16} />{showPdf ? t('Hide PDF') : t('Preview / download PDF')}</button>
    </div>} />
    <ErrorBox message={actionError} />
    <div className="quotation-detail-layout"><div className="panel quotation-detail-card">
      <div className="section-heading"><h2>{t('Invoice details')}</h2><Badge value={invoice.status} /></div>
      <div className="quotation-facts">{[[t('Customer'), customerName(invoice)], [t('Issue date'), date(invoice.issueDate)], [t('Due date'), date(invoice.dueDate)], [t('Quotation reference'), invoice.quotationNumber], [t('Sales contact'), invoice.salesContactName], [t('Status'), t(invoice.status)]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
      <div className="quotation-detail-items"><h3>{t('Products')}</h3>{invoice.items.map((item) => <div className="quotation-detail-item" key={item.id}>
        {item.imageAvailable ? <img src={`/api/invoices/${invoice.id}/items/${item.id}/image`} alt="" /> : <div className="quotation-image-placeholder"><FileText size={18} /></div>}
        <div className="grow"><strong>{quotationItemTitle(item.productName, item.specification)}</strong><small>{item.sku}</small><small>{item.quantity} × {formatCurrency(item.unitPrice, invoice.currency)}</small>
          {item.productStatus ? <span className="invoice-stock"><Badge value={item.productStatus} />{item.productStatus === 'RESERVED' && item.reservedForCustomerId && item.reservedForCustomerId !== invoice.customerId ? <span className="warning">{t('Reserved for another customer')}</span> : null}</span> : <span className="warning">{t('Not linked to a stock product')}</span>}
        </div>
        <strong>{formatCurrency(item.lineTotal, invoice.currency)}</strong>
      </div>)}</div>
      <div className="quotation-detail-totals">
        {[[t('Subtotal'), invoice.subtotal], [t('Special discount'), -invoice.discount], [t('Delivery fee'), invoice.deliveryFee], [t('Installation fee'), invoice.installationFee], [t('Other charges'), invoice.otherCharges], ...(invoice.vatEnabled ? [[t('Before tax'), invoice.beforeTax] as [string, number], [`${t('VAT')} (${invoice.vatRate}%)`, invoice.vatAmount] as [string, number]] : [])].map(([label, value]) => <div key={String(label)}><span>{label}</span><strong>{formatCurrency(Number(value), invoice.currency)}</strong></div>)}
        <div className="quotation-grand-total"><span>{t('Grand total')}</span><strong>{formatCurrency(invoice.grandTotal, invoice.currency)}</strong></div>
        {invoice.whtEnabled && <><div><span>{t('Withholding tax')} ({invoice.whtRate}%)</span><strong>-{formatCurrency(invoice.whtAmount, invoice.currency)}</strong></div><div className="quotation-grand-total"><span>{t('Net payable')}</span><strong>{formatCurrency(invoice.netPayable, invoice.currency)}</strong></div></>}
        {invoice.depositAmount > 0 && <><div><span>{t(receivedLabel)}</span><strong>{formatCurrency(received, invoice.currency)}</strong></div><div><span>{t('Balance due')}</span><strong>{formatCurrency(balance, invoice.currency)}</strong></div></>}
      </div>
      {(invoice.deposits.length > 0 || invoice.status === 'DEPOSIT_COMPLETE') && <div className="invoice-deposits">
        <div className="section-heading"><h3>{t('Deposits received')}</h3>
          {invoice.status === 'DEPOSIT_COMPLETE' && balance > 0 && <button type="button" disabled={busy} onClick={() => { setActionError(''); setAskDeposit(true); }}><Plus size={16} />{t('Add a deposit')}</button>}
        </div>
        {invoice.deposits.map((deposit) => <div key={deposit.id}><span>{date(deposit.receivedDate)}</span><strong>{formatCurrency(deposit.amount, invoice.currency)}</strong><small>{[deposit.note === REMAINING_BALANCE_NOTE ? t(REMAINING_BALANCE_NOTE) : deposit.note, deposit.createdBy].filter(Boolean).join(' · ')}</small>
          {invoice.status === 'DEPOSIT_COMPLETE' && <span className="deposit-row-actions">
            <button type="button" aria-label={t('Edit deposit')} title={t('Edit deposit')} disabled={busy} onClick={() => { setActionError(''); setEditDeposit(deposit); }}><Pencil size={14} /></button>
            {invoice.deposits.length > 1 && <button type="button" className="danger" aria-label={t('Remove this deposit?')} title={t('Remove this deposit?')} disabled={busy} onClick={() => void removeDeposit(deposit)}><Trash2 size={14} /></button>}
          </span>}</div>)}
        <div className="invoice-deposits-total"><span>{t(invoice.status === 'PAYMENT_COMPLETE' ? 'Total received' : 'Total deposits')}</span><strong>{formatCurrency(invoice.depositAmount, invoice.currency)}</strong></div>
      </div>}
      <PaymentInfo company={invoice.company} terms={{ thai: invoice.paymentTerms, english: invoice.paymentTermsEn }} />
      <WarrantyInfo warranty={invoice.warranty} terms={{ thai: invoice.warrantyTerms, english: invoice.warrantyTermsEn }} />
      {invoice.notes && <div className="quotation-detail-term"><strong>{t('Additional notes')}</strong><p>{invoice.notes}</p></div>}
      <InvoiceSlips invoice={invoice} onChange={reload} />
      <InvoiceDeliveries invoiceId={invoice.id} invoiceStatus={invoice.status} />
      <div className="quotation-status-actions"><h3>{t('Change status')}</h3>
        {nextStatuses.length ? <div>{nextStatuses.map((next) => <button key={next} type="button" className={next === 'CANCELLED' ? 'danger' : next === 'ISSUED' ? '' : 'primary'} disabled={busy} onClick={() => void changeStatus(next)}>{t(actionLabels[next])}</button>)}</div> : <p className="muted">{t(invoice.status === 'PAYMENT_COMPLETE' ? 'Paid in full. The products are marked sold.' : 'This invoice is cancelled.')}</p>}
        <small>{t('Deposit complete reserves the products for this customer. Payment complete marks them sold.')}</small>
      </div>
      <div className="quotation-history"><h3>{t('Status history')}</h3>{invoice.history.map((entry) => <div key={entry.id}><span>{date(entry.createdAt)}</span><strong>{entry.fromStatus ? t(entry.fromStatus) : t('Created')} → {t(entry.toStatus)}</strong><small>{entry.changedBy}</small></div>)}</div>
    </div>
    {(askDeposit || editDeposit) && <DepositDialog
      currency={invoice.currency}
      netPayable={invoice.netPayable}
      initialAmount={invoice.depositAmount}
      received={invoice.status === 'DEPOSIT_COMPLETE' ? invoice.depositAmount - (editDeposit?.amount ?? 0) : 0}
      edit={editDeposit ?? undefined}
      today={new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })}
      customer={customerName(invoice)}
      products={invoice.items.filter((item) => item.productId).map((item) => `${item.sku} ${quotationItemTitle(item.productName, item.specification)}`)}
      onConfirm={recordDeposit}
      onClose={() => { setAskDeposit(false); setEditDeposit(null); }}
    />}
    {showPdf && <PreviewDialog onClose={()=>setShowPdf(false)}>{assetsBusy ? <Loading /> : <Suspense fallback={<Loading />}><Pdf quote={printable(invoice)} assets={pdfAssets} options={invoicePrintOptions(invoice)} downloadLabel="Download HTML invoice" /></Suspense>}</PreviewDialog>}
    </div>
  </>;
}

function draftFromInvoice(invoice: Invoice): DraftForm {
  return {
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    items: invoice.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      sku: item.sku,
      imageAvailable: item.imageAvailable,
      displayName: item.productName,
      description: item.description,
      showDescription: item.showDescription,
      quantity: item.quantity,
      unitPrice: String(item.unitPrice),
      discount: String(unitDiscountOf(item.discount, item.quantity) || ''),
    })),
    discount: invoice.discount,
    deliveryFee: invoice.deliveryFee,
    installationFee: invoice.installationFee,
    otherCharges: invoice.otherCharges,
    vatEnabled: invoice.vatEnabled,
    vatRate: invoice.vatRate,
    taxMode: invoice.taxMode,
    depositAmount: invoice.depositAmount,
    whtEnabled: invoice.whtEnabled,
    warranty: invoice.warranty,
    bankAccountId: invoice.bankAccountId,
    paymentTerms: invoice.paymentTerms,
    paymentTermsEn: invoice.paymentTermsEn,
    // Warranty now comes from a warranty set; saving a draft drops the old free text.
    warrantyTerms: '',
    warrantyTermsEn: '',
    notes: invoice.notes,
  };
}

export function InvoiceForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: invoice, error: loadError } = useData<Invoice>(`/invoices/${id}`);
  const [form, setForm] = useState<DraftForm>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (invoice && !form) setForm(draftFromInvoice(invoice)); }, [invoice, form]);
  if (!invoice || !form) return <><ErrorBox message={loadError} />{!loadError && <Loading />}</>;
  if (invoice.status !== 'DRAFT') return <><ErrorBox message={t('Only draft invoices can be edited.')} /><Link className="button" to={`/invoices/${invoice.id}`}>{t('Back to invoice')}</Link></>;
  const draft = form;
  let summary = { subtotal: 0, beforeTax: 0, vat: 0, total: 0, wht: 0, net: 0 };
  try {
    const totals = calculateQuotationTotals({
      lines: draft.items.map((item) => ({ quantity: item.quantity, unitPriceMinor: toMinor(Number(item.unitPrice || 0)), discountMinor: toMinor(lineDiscountFromUnit(Number(item.discount || 0), item.quantity)) })),
      discountMinor: toMinor(Number(draft.discount || 0)),
      deliveryFeeMinor: toMinor(Number(draft.deliveryFee || 0)),
      installationFeeMinor: toMinor(Number(draft.installationFee || 0)),
      otherChargesMinor: toMinor(Number(draft.otherCharges || 0)),
      vatEnabled: draft.vatEnabled,
      vatRateBps: Math.round(Number(draft.vatRate || 0) * 100),
      taxMode: draft.taxMode,
      whtEnabled: draft.whtEnabled,
    });
    summary = { subtotal: fromMinor(totals.subtotalMinor), beforeTax: fromMinor(totals.beforeTaxMinor), vat: fromMinor(totals.vatMinor), total: fromMinor(totals.grandTotalMinor), wht: fromMinor(totals.whtMinor), net: fromMinor(totals.netPayableMinor) };
  } catch { /* Invalid numbers show zero until corrected. */ }
  const updateItem = (index: number, next: DraftItem) => setForm({ ...draft, items: draft.items.map((item, i) => (i === index ? next : item)) });
  async function submit(e: FormEvent) {
    e.preventDefault(); setError('');
    if (!draft.items.length) { setError(t('Keep at least one product.')); return; }
    setBusy(true);
    try {
      const payload: InvoiceUpdateInput = {
        ...draft,
        discount: Number(draft.discount || 0),
        deliveryFee: Number(draft.deliveryFee || 0),
        installationFee: Number(draft.installationFee || 0),
        otherCharges: Number(draft.otherCharges || 0),
        depositAmount: Number(draft.depositAmount || 0),
        items: draft.items.map((item) => ({ id: item.id, displayName: item.displayName, description: item.description, showDescription: item.showDescription, quantity: item.quantity, unitPrice: Number(item.unitPrice || 0), discount: lineDiscountFromUnit(Number(item.discount || 0), item.quantity) })),
      };
      await api<Invoice>(`/invoices/${invoice!.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      navigate(`/invoices/${invoice!.id}`);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  return <>
    <Link className="back" to={`/invoices/${invoice.id}`}><ArrowLeft size={16} />{invoice.invoiceNumber}</Link>
    <Header title={t('Edit draft invoice')} subtitle={`${customerName(invoice)} · ${t('Quotation reference')} ${invoice.quotationNumber}`} />
    <ErrorBox message={error} />
    <form className="quotation-editor-layout" onSubmit={(e) => void submit(e)}>
      <div className="quotation-editor-main">
        <section className="panel quotation-section"><h2>{t('Invoice details')}</h2><div className="form-grid">
          <Field label={t('Issue date')}><input className="quotation-date-input" type="date" required value={draft.issueDate} onChange={(e) => setForm({ ...draft, issueDate: e.target.value })} /></Field>
          <Field label={t('Due date')}><input className="quotation-date-input" type="date" required value={draft.dueDate} onChange={(e) => setForm({ ...draft, dueDate: e.target.value })} /></Field>
          <Field label={`${t('Deposit')} (${invoice.currency})`}><input type="number" min="0" step="0.01" inputMode="decimal" value={draft.depositAmount || ''} onChange={(e) => setForm({ ...draft, depositAmount: Number(e.target.value || 0) })} /></Field>
        </div></section>
        <section className="panel quotation-section"><h2>{t('Products')}</h2><p className="muted">{t('Products come from the quotation. You can change prices or remove a product, but not add new ones.')}</p>
          <div className="quotation-items">{draft.items.map((item, index) => {
            const total = Math.max(0, Math.round(item.quantity * (Number(item.unitPrice || 0) - Number(item.discount || 0)) * 100)) / 100;
            return <article className="quotation-item-editor panel" key={item.id}>
              <div className="quotation-item-top">
                {item.imageAvailable ? <img src={`/api/invoices/${invoice.id}/items/${item.id}/image`} alt="" /> : <div className="quotation-image-placeholder"><FileText size={20} /></div>}
                <div className="grow"><strong>{item.displayName}</strong><small>{item.sku}</small></div>
                <div className="quotation-item-order"><button type="button" className="icon-button danger" aria-label={t('Remove item')} disabled={draft.items.length === 1} onClick={() => setForm({ ...draft, items: draft.items.filter((_, i) => i !== index) })}><Trash2 size={16} /></button></div>
              </div>
              <div className="form-grid quotation-item-fields">
                <Field label={t('Display name')}><input value={item.displayName} onChange={(e) => updateItem(index, { ...item, displayName: e.target.value })} /></Field>
                <Field label={t('Quantity')}><input type="number" min="1" max="10000" step="1" value={item.quantity} onChange={(e) => updateItem(index, { ...item, quantity: Math.max(1, Number(e.target.value) || 1) })} /></Field>
                <Field label={`${t('Unit price')} (${invoice.currency})`}><input type="number" min="0" step="0.01" inputMode="decimal" value={item.unitPrice} onChange={(e) => updateItem(index, { ...item, unitPrice: e.target.value })} /></Field>
                <Field label={`${t('Discount per unit')} (${invoice.currency})`}><input type="number" min="0" step="any" inputMode="decimal" value={item.discount} onChange={(e) => updateItem(index, { ...item, discount: e.target.value })} /></Field>
              </div>
              <Field label={t('Description')}><textarea rows={3} value={item.description} onChange={(e) => updateItem(index, { ...item, description: e.target.value })} /></Field>
              <label className="checkbox-row"><input type="checkbox" checked={item.showDescription} onChange={(e) => updateItem(index, { ...item, showDescription: e.target.checked })} />{t('Show the description on the document')}</label>
              <div className="quotation-item-total"><span>{t('Line total')}</span><strong>{formatCurrency(total, invoice.currency)}</strong></div>
            </article>;
          })}</div>
        </section>
        <section className="panel quotation-section"><h2>{t('Additional charges and tax')}</h2><div className="form-grid">
          {([['discount', 'Special discount'], ['deliveryFee', 'Delivery fee'], ['installationFee', 'Installation fee'], ['otherCharges', 'Other charges']] as const).map(([key, label]) => <Field key={key} label={`${t(label)} (${invoice.currency})`}><input type="number" min="0" step="0.01" inputMode="decimal" value={draft[key] || ''} onChange={(e) => setForm({ ...draft, [key]: Number(e.target.value || 0) })} /></Field>)}
          <Field label={t('VAT rate (%)')}><input type="number" min="0" max="100" step="0.01" inputMode="decimal" value={draft.vatRate} onChange={(e) => setForm({ ...draft, vatRate: Number(e.target.value || 0) })} /></Field>
          <Field label={t('Tax calculation')}><select value={draft.taxMode} onChange={(e) => setForm({ ...draft, taxMode: e.target.value as 'EXCLUSIVE' | 'INCLUSIVE' })}><option value="EXCLUSIVE">{t('Tax exclusive')}</option><option value="INCLUSIVE">{t('Tax inclusive')}</option></select></Field>
        </div><label className="quotation-check"><input type="checkbox" checked={draft.vatEnabled} onChange={(e) => setForm({ ...draft, vatEnabled: e.target.checked })} />{t('Apply VAT')}</label><label className="quotation-check"><input type="checkbox" checked={draft.whtEnabled} onChange={(e) => setForm({ ...draft, whtEnabled: e.target.checked })} />{t('Withholding tax 3% (delivery and installation only)')}</label></section>
        <section className="panel quotation-section"><h2>{t('Terms and notes')}</h2><p className="muted">{t('Write each term in Thai and English. Thai documents print the Thai text, English documents the English text.')}</p>
          {([['paymentTerms', 'paymentTermsEn', 'Payment terms']] as const).map(([thKey, enKey, label]) => <BilingualTermField key={thKey} label={label} thai={draft[thKey]} english={draft[enKey]} onThai={(value) => setForm({ ...draft, [thKey]: value })} onEnglish={(value) => setForm({ ...draft, [enKey]: value })} />)}
        <WarrantyPicker value={draft.warranty} onChange={(warranty) => setForm({ ...draft, warranty })} />
        <BankAccountSelect value={draft.bankAccountId} onChange={(accountId) => setForm({ ...draft, bankAccountId: accountId })} />
        <Field label={t('Additional notes')}><textarea rows={3} value={draft.notes} onChange={(e) => setForm({ ...draft, notes: e.target.value })} /></Field></section>
      </div>
      <aside className="panel quotation-summary"><h2>{t('Summary')}</h2>
        {[[t('Subtotal'), summary.subtotal], [t('Special discount'), -Number(draft.discount || 0)], [t('Delivery fee'), Number(draft.deliveryFee || 0)], [t('Installation fee'), Number(draft.installationFee || 0)], [t('Other charges'), Number(draft.otherCharges || 0)], ...(draft.vatEnabled ? [[t('Before tax'), summary.beforeTax], [t('VAT'), summary.vat]] as [string, number][] : [])].map(([label, value]) => <div className="quotation-summary-line" key={String(label)}><span>{label}</span><strong>{formatCurrency(Number(value), invoice.currency)}</strong></div>)}
        <div className="quotation-grand-total"><span>{t('Grand total')}</span><strong>{formatCurrency(summary.total, invoice.currency)}</strong></div>
        {draft.whtEnabled && <><div className="quotation-summary-line"><span>{t('Withholding tax')} (3%)</span><strong>-{formatCurrency(summary.wht, invoice.currency)}</strong></div><div className="quotation-grand-total"><span>{t('Net payable')}</span><strong>{formatCurrency(summary.net, invoice.currency)}</strong></div></>}
        {Number(draft.depositAmount || 0) > 0 && <><div className="quotation-summary-line"><span>{t('Deposit')}</span><strong>{formatCurrency(Number(draft.depositAmount), invoice.currency)}</strong></div><div className="quotation-summary-line"><span>{t('Balance due')}</span><strong>{formatCurrency(Math.max(0, summary.total - Number(draft.depositAmount)), invoice.currency)}</strong></div></>}
        <div className="quotation-summary-actions"><button className="primary" disabled={busy}>{busy ? t('Saving…') : t('Save draft')}</button><Link className="button" to={`/invoices/${invoice.id}`}>{t('Cancel')}</Link></div>
      </aside>
    </form>
  </>;
}
