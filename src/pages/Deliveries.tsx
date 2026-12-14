import {
  Suspense,
  lazy,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  FileText,
  MapPin,
  Package,
  Pencil,
  Search,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  deliverableInvoiceStatuses,
  deliveryPhotoLimit,
  deliveryPhotoMaxBytes,
  deliveryStatuses,
  deliveryTransitions,
  editableDeliveryStatuses,
  type DeliveryDetailsInput,
  type DeliveryInvoiceSource,
  type DeliveryListItem,
  type DeliveryNote,
  type DeliveryStatus,
} from '../../shared/delivery-notes';
import type { InvoiceListItem } from '../../shared/invoices';
import { quotationItemTitle } from '../../shared/quotations';
import { api, ApiError, date, useData, useDebounce } from '../lib';
import { getLanguage, localized, t } from '../i18n';
import {
  AddLink,
  Badge,
  Empty,
  ErrorBox,
  Field,
  Header,
  Loading,
} from '../components/ui';
import { formatCurrency } from './Quotations';
import { deliveryNotePrintHtml } from '../deliveryNotePrint';

const PdfPreview = lazy(() => import('../components/QuotationPdf'));

/** A YYYY-MM-DD day in the CRM language, without a time. */
export function day(value: string) {
  return new Intl.DateTimeFormat(getLanguage() === 'th' ? 'th-TH' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${value}T12:00:00+07:00`));
}
function todayBangkok() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}
function addDays(value: string, days: number) {
  const next = new Date(`${value}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}
const customerName = (note: Pick<DeliveryListItem, 'customer'>) =>
  note.customer.companyName || note.customer.name;
const isOpen = (status: DeliveryStatus) =>
  status === 'SCHEDULED' || status === 'OUT_FOR_DELIVERY';

const actionLabels: Record<DeliveryStatus, string> = {
  SCHEDULED: 'Back to scheduled',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Mark delivered',
  CANCELLED: 'Cancel delivery',
};
const whenFilters = [
  ['', 'All'],
  ['today', 'Today'],
  ['upcoming', 'Upcoming'],
  ['late', 'Late'],
] as const;

/** Late: still open after its delivery day. */
function LateBadge({
  note,
}: {
  note: Pick<DeliveryListItem, 'status' | 'deliveryDate'>;
}) {
  return isOpen(note.status) && note.deliveryDate < todayBangkok() ? (
    <Badge value="LATE" />
  ) : null;
}

export function DeliveriesPage() {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const when = params.get('when') ?? '';
  const search = useDebounce(query);
  const { data, error } = useData<DeliveryListItem[]>(
    `/deliveries?q=${encodeURIComponent(search)}&status=${status}&when=${when}`,
  );
  const setWhen = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('when', value);
    else next.delete('when');
    setParams(next, { replace: true });
  };
  return (
    <>
      <Header
        title={t('Delivery notes')}
        subtitle={t(
          'Plan deliveries from invoices whose deposit or full payment is complete, and record who received them.',
        )}
        action={
          <AddLink to="/deliveries/new">{t('Create delivery note')}</AddLink>
        }
      />
      <div
        className="view-switch delivery-when"
        role="tablist"
        aria-label={t('Delivery day')}
      >
        {whenFilters.map(([value, caption]) => (
          <button
            key={value}
            role="tab"
            aria-selected={when === value}
            className={when === value ? 'selected' : ''}
            onClick={() => setWhen(value)}
          >
            {t(caption)}
          </button>
        ))}
      </div>
      <div className="panel toolbar quotation-toolbar">
        <label className="search">
          <Search size={18} />
          <input
            aria-label={t('Search delivery notes')}
            placeholder={t(
              'Search delivery number, invoice, customer or address',
            )}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label={t('Filter by status')}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">{t('All delivery statuses')}</option>
          {deliveryStatuses.map((value) => (
            <option key={value} value={value}>
              {t(value)}
            </option>
          ))}
        </select>
      </div>
      <ErrorBox message={error} />
      {!data && !error ? (
        <Loading />
      ) : data?.length ? (
        <div className="panel quotation-list-wrap">
          <table className="quotation-table">
            <thead>
              <tr>
                <th>{t('Delivery number')}</th>
                <th>{t('Customer')}</th>
                <th>{t('Delivery date')}</th>
                <th>{t('Delivery address')}</th>
                <th>{t('Invoice')}</th>
                <th>{t('Status')}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((note) => (
                <tr key={note.id}>
                  <td>
                    <Link className="text-link" to={`/deliveries/${note.id}`}>
                      <strong>{note.deliveryNumber}</strong>
                    </Link>
                    <small className="muted delivery-count">
                      {note.itemCount} {t('item(s)')}
                      {note.installationRequired
                        ? ` · ${t('Installation')}`
                        : ''}
                    </small>
                  </td>
                  <td>
                    <Link className="text-link" to={`/deliveries/${note.id}`}>
                      {customerName(note)}
                    </Link>
                  </td>
                  <td>
                    {day(note.deliveryDate)}
                    {note.timeSlot && (
                      <small className="muted delivery-count">
                        {note.timeSlot}
                      </small>
                    )}
                  </td>
                  <td className="delivery-address-cell">
                    {note.deliveryAddress || '—'}
                  </td>
                  <td>
                    <Link
                      className="text-link"
                      to={`/invoices/${note.invoiceId}`}
                    >
                      {note.invoiceNumber}
                    </Link>
                    {isOpen(note.status) && note.collectOnDelivery > 0 && (
                      <small className="warning delivery-count">
                        {t('Collect')}{' '}
                        {formatCurrency(note.collectOnDelivery, note.currency)}
                      </small>
                    )}
                  </td>
                  <td>
                    <span className="invoice-due">
                      <Badge value={note.status} />
                      <LateBadge note={note} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="quotation-cards">
            {data.map((note) => (
              <Link
                className="quotation-card panel"
                key={note.id}
                to={`/deliveries/${note.id}`}
              >
                <div className="section-heading">
                  <strong>{note.deliveryNumber}</strong>
                  <span className="invoice-due">
                    <Badge value={note.status} />
                    <LateBadge note={note} />
                  </span>
                </div>
                <span>{customerName(note)}</span>
                <small>
                  {day(note.deliveryDate)}
                  {note.timeSlot ? ` · ${note.timeSlot}` : ''} ·{' '}
                  {note.invoiceNumber}
                </small>
                {note.deliveryAddress && <small>{note.deliveryAddress}</small>}
                {isOpen(note.status) && note.collectOnDelivery > 0 && (
                  <small className="warning">
                    {t('Collect')}{' '}
                    {formatCurrency(note.collectOnDelivery, note.currency)}
                  </small>
                )}
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <Empty
          title={
            when || status || search
              ? t('No delivery notes match')
              : t('No delivery notes yet')
          }
        >
          <p>
            {t(
              'Open an invoice with deposit or payment complete and choose Create delivery note.',
            )}
          </p>
        </Empty>
      )}
    </>
  );
}

type DetailsForm = Omit<DeliveryDetailsInput, 'collectOnDelivery'> & {
  collectOnDelivery: string;
};

/** Date, recipient, address, team and amount to collect; shared by create and edit. */
function DeliveryDetailsFields({
  form,
  setForm,
  fields,
  currency,
  balanceDue,
}: {
  form: DetailsForm;
  setForm: (form: DetailsForm) => void;
  fields: Record<string, string[]>;
  currency: string;
  balanceDue: number;
}) {
  const set = <K extends keyof DetailsForm>(key: K, value: DetailsForm[K]) =>
    setForm({ ...form, [key]: value });
  return (
    <section className="panel quotation-section">
      <h2>{t('Delivery details')}</h2>
      <div className="form-grid">
        <Field label="Delivery date *" error={fields.deliveryDate}>
          <input
            type="date"
            required
            value={form.deliveryDate}
            onChange={(e) => set('deliveryDate', e.target.value)}
          />
        </Field>
        <Field label="Time slot" error={fields.timeSlot}>
          <input
            maxLength={60}
            placeholder={t('e.g. 09:00–12:00')}
            value={form.timeSlot}
            onChange={(e) => set('timeSlot', e.target.value)}
          />
        </Field>
        <Field label="Recipient name" error={fields.recipientName}>
          <input
            maxLength={200}
            value={form.recipientName}
            onChange={(e) => set('recipientName', e.target.value)}
          />
        </Field>
        <Field label="Recipient phone" error={fields.recipientPhone}>
          <input
            type="tel"
            maxLength={60}
            value={form.recipientPhone}
            onChange={(e) => set('recipientPhone', e.target.value)}
          />
        </Field>
        <Field label="Delivery team / vehicle" error={fields.deliveryTeam}>
          <input
            maxLength={300}
            placeholder={t('e.g. Team A, 6-wheel truck')}
            value={form.deliveryTeam}
            onChange={(e) => set('deliveryTeam', e.target.value)}
          />
        </Field>
        <Field
          label="Amount to collect on delivery"
          error={fields.collectOnDelivery}
        >
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={form.collectOnDelivery}
            onChange={(e) => set('collectOnDelivery', e.target.value)}
          />
          {balanceDue > 0 && (
            <small className="warning">
              {t('Unpaid balance on the invoice')}:{' '}
              {formatCurrency(balanceDue, currency)}
            </small>
          )}
        </Field>
      </div>
      <Field label="Delivery address" error={fields.deliveryAddress}>
        <textarea
          rows={3}
          maxLength={2000}
          value={form.deliveryAddress}
          onChange={(e) => set('deliveryAddress', e.target.value)}
        />
      </Field>
      <Field label="Google Maps link" error={fields.mapUrl}>
        <input
          type="url"
          maxLength={1000}
          placeholder="https://maps.app.goo.gl/…"
          value={form.mapUrl}
          onChange={(e) => set('mapUrl', e.target.value)}
        />
      </Field>
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={form.installationRequired}
          onChange={(e) => set('installationRequired', e.target.checked)}
        />
        <span>{t('Installation at the site')}</span>
      </label>
      <Field label="Notes for the delivery team" error={fields.notes}>
        <textarea
          rows={3}
          maxLength={4000}
          placeholder={t(
            'e.g. Floor 3, service lift, call 30 minutes before arrival',
          )}
          value={form.notes}
          onChange={(e) => set('notes', e.target.value)}
        />
      </Field>
    </section>
  );
}
const toPayload = (form: DetailsForm): DeliveryDetailsInput => ({
  ...form,
  collectOnDelivery: Number(form.collectOnDelivery || 0),
});

export function DeliveryCreate() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const invoiceId = params.get('invoiceId');
  const [query, setQuery] = useState('');
  const search = useDebounce(query);
  const { data: results } = useData<InvoiceListItem[]>(
    search ? `/invoices?q=${encodeURIComponent(search)}` : null,
  );
  const { data: source, error: sourceError } = useData<DeliveryInvoiceSource>(
    invoiceId ? `/deliveries/source/${invoiceId}` : null,
  );
  const [form, setForm] = useState<DetailsForm | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!source) return;
    setSelected(
      source.lines
        .filter((line) => !line.deliveryId)
        .map((line) => line.invoiceItemId),
    );
    setForm({
      deliveryDate: addDays(todayBangkok(), 1),
      timeSlot: '',
      recipientName: source.customer.contactName || source.customer.name,
      recipientPhone: source.customer.phone,
      deliveryAddress: source.customer.billingAddress,
      mapUrl: '',
      installationRequired: source.installationFee > 0,
      deliveryTeam: '',
      collectOnDelivery: source.balanceDue ? String(source.balanceDue) : '',
      notes: '',
    });
  }, [source]);
  const blocker =
    source && !deliverableInvoiceStatuses.includes(source.invoiceStatus)
      ? t(
          'Delivery notes can only be made from invoices whose deposit or full payment is complete.',
        )
      : source && source.lines.every((line) => line.deliveryId)
        ? t('Every product on this invoice is already on a delivery note.')
        : '';
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!source || !form) return;
    setBusy(true);
    setError('');
    setFields({});
    try {
      const note = await api<DeliveryNote>('/deliveries', {
        method: 'POST',
        body: JSON.stringify({
          ...toPayload(form),
          invoiceId: source.invoiceId,
          invoiceItemIds: selected,
        }),
      });
      navigate(`/deliveries/${note.id}`);
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof ApiError) setFields(err.fields);
      setBusy(false);
    }
  }
  return (
    <>
      <Link className="back" to="/deliveries">
        <ArrowLeft size={16} />
        {t('Delivery notes')}
      </Link>
      <Header
        title={t('Create delivery note')}
        subtitle={t(
          'Choose an invoice with deposit or payment complete, then the products to deliver on this trip.',
        )}
      />
      <ErrorBox message={error} />
      <form onSubmit={(e) => void save(e)}>
        <section className="panel quotation-section">
          <h2>{t('Invoice')}</h2>
          <Field label="Invoice number">
            <input
              autoFocus={!invoiceId}
              value={query}
              placeholder={t('e.g. INV-2026-0003 or customer name')}
              onChange={(e) => setQuery(e.target.value)}
            />
          </Field>
          {search && (
            <div className="quotation-search-results invoice-quote-results">
              {results?.length ? (
                results.map((choice) => {
                  const allowed = deliverableInvoiceStatuses.includes(
                    choice.status,
                  );
                  return (
                    <button
                      type="button"
                      key={choice.id}
                      disabled={!allowed}
                      className={choice.id === invoiceId ? 'selected' : ''}
                      onClick={() => {
                        setParams({ invoiceId: choice.id });
                        setQuery('');
                      }}
                    >
                      <span>
                        <strong>{choice.invoiceNumber}</strong>
                        <small>
                          {choice.customer.companyName || choice.customer.name}{' '}
                          · {date(choice.issueDate)}
                          {allowed
                            ? ''
                            : ` · ${t('Deposit or payment not complete')}`}
                        </small>
                      </span>
                      <Badge value={choice.status} />
                    </button>
                  );
                })
              ) : results ? (
                <div className="quotation-no-items">
                  {t('No invoices match this search.')}
                </div>
              ) : (
                <Loading />
              )}
            </div>
          )}
          {invoiceId && !source && (
            <>
              <ErrorBox message={sourceError} />
              {!sourceError && <Loading />}
            </>
          )}
          {source && (
            <div className="quotation-facts">
              {[
                [t('Invoice'), source.invoiceNumber],
                [
                  t('Customer'),
                  source.customer.companyName || source.customer.name,
                ],
                [t('Status'), t(source.invoiceStatus)],
              ].map(([caption, value]) => (
                <div key={caption}>
                  <span>{caption}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
          )}
          <ErrorBox message={blocker} />
        </section>
        {source && !blocker && form && (
          <>
            <section className="panel quotation-section">
              <h2>{t('Products to deliver')}</h2>
              <p className="muted">
                {t(
                  'Products already on another delivery note cannot be chosen again. Cancel that note first to move them.',
                )}
              </p>
              <ErrorBox message={fields.invoiceItemIds?.join(' ') ?? ''} />
              {source.lines.map((line) => (
                <label className="checkbox-row" key={line.invoiceItemId}>
                  <input
                    type="checkbox"
                    disabled={!!line.deliveryId}
                    checked={selected.includes(line.invoiceItemId)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, line.invoiceItemId]
                          : selected.filter(
                              (value) => value !== line.invoiceItemId,
                            ),
                      )
                    }
                  />
                  <div className="grow">
                    <strong>
                      {quotationItemTitle(line.productName, line.specification)}
                    </strong>
                    <small>
                      {[
                        line.sku,
                        line.serialNumber && `S/N ${line.serialNumber}`,
                        `× ${line.quantity}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </div>
                  {line.deliveryNumber && (
                    <Link
                      className="text-link"
                      to={`/deliveries/${line.deliveryId}`}
                    >
                      {line.deliveryNumber}
                    </Link>
                  )}
                </label>
              ))}
            </section>
            <DeliveryDetailsFields
              form={form}
              setForm={setForm}
              fields={fields}
              currency={source.currency}
              balanceDue={source.balanceDue}
            />
            <div className="form-actions">
              <Link className="button" to="/deliveries">
                {t('Cancel')}
              </Link>
              <button className="primary" disabled={busy || !selected.length}>
                {busy ? t('Saving…') : t('Create delivery note')}
              </button>
            </div>
          </>
        )}
      </form>
    </>
  );
}

export function DeliveryEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: note, error: loadError } = useData<DeliveryNote>(
    `/deliveries/${id}`,
  );
  const { data: source } = useData<DeliveryInvoiceSource>(
    note ? `/deliveries/source/${note.invoiceId}` : null,
  );
  const [form, setForm] = useState<DetailsForm | null>(null);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (note)
      setForm({
        deliveryDate: note.deliveryDate,
        timeSlot: note.timeSlot,
        recipientName: note.recipientName,
        recipientPhone: note.recipientPhone,
        deliveryAddress: note.deliveryAddress,
        mapUrl: note.mapUrl,
        installationRequired: note.installationRequired,
        deliveryTeam: note.deliveryTeam,
        collectOnDelivery: note.collectOnDelivery
          ? String(note.collectOnDelivery)
          : '',
        notes: note.notes,
      });
  }, [note]);
  if (!note || !form)
    return (
      <>
        <ErrorBox message={loadError} />
        {!loadError && <Loading />}
      </>
    );
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFields({});
    try {
      await api(`/deliveries/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(toPayload(form!)),
      });
      navigate(`/deliveries/${id}`);
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof ApiError) setFields(err.fields);
      setBusy(false);
    }
  }
  return (
    <>
      <Link className="back" to={`/deliveries/${id}`}>
        <ArrowLeft size={16} />
        {note.deliveryNumber}
      </Link>
      <Header
        title={`${t('Edit delivery note')} ${note.deliveryNumber}`}
        subtitle={customerName(note)}
      />
      <ErrorBox message={error} />
      {!editableDeliveryStatuses.includes(note.status) ? (
        <ErrorBox
          message={t('Delivered or cancelled delivery notes cannot be edited.')}
        />
      ) : (
        <form onSubmit={(e) => void save(e)}>
          <DeliveryDetailsFields
            form={form}
            setForm={setForm}
            fields={fields}
            currency={note.currency}
            balanceDue={source?.balanceDue ?? 0}
          />
          <div className="form-actions">
            <Link className="button" to={`/deliveries/${id}`}>
              {t('Cancel')}
            </Link>
            <button className="primary" disabled={busy}>
              {busy ? t('Saving…') : t('Save delivery note')}
            </button>
          </div>
        </form>
      )}
    </>
  );
}

const maxPhotoDimension = 1920;
/** Phone photos are large; scale them down before upload. */
async function compressPhoto(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    // The server still validates the original file's bytes.
    return file;
  }
  try {
    const scale = Math.min(1, maxPhotoDimension / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const compressed = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.85),
    );
    if (!compressed || compressed.size >= file.size) return file;
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'delivery-photo';
    return new File([compressed], `${baseName}.jpg`, { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
}

/** Photos taken as proof that the products were delivered. */
function DeliveryPhotos({ note, onChange }: { note: DeliveryNote; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cancelled = note.status === 'CANCELLED';
  const remaining = deliveryPhotoLimit - note.photos.length;
  async function upload(chosen: File[]) {
    if (!chosen.length) return;
    setError('');
    if (chosen.length > remaining) {
      setError(`${t('You can attach up to 10 photos per delivery note. Photos left:')} ${remaining}`);
      return;
    }
    setBusy(true);
    try {
      for (const original of chosen) {
        const file = await compressPhoto(original);
        if (file.size > deliveryPhotoMaxBytes)
          throw new Error(`${original.name}: ${t('Each file must be 10 MB or smaller.')}`);
        const form = new FormData();
        form.append('file', file);
        await api(`/deliveries/${note.id}/photos`, { method: 'POST', body: form });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onChange();
    }
  }
  async function remove(photoId: string, name: string) {
    if (!window.confirm(`${name}\n\n${t('Remove this photo from the delivery note?')}`)) return;
    setBusy(true);
    setError('');
    try {
      await api(`/deliveries/${note.id}/photos/${photoId}`, { method: 'DELETE' });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onChange();
    }
  }
  const disabled = busy || remaining <= 0;
  return (
    <section className="invoice-slips">
      <div className="section-heading">
        <h3>
          <Camera size={16} />
          {t('Proof of delivery')} <small>{note.photos.length}/{deliveryPhotoLimit}</small>
        </h3>
        {!cancelled && (
          <label className={`button${disabled ? ' disabled' : ''}`}>
            <Camera size={16} />
            {busy ? t('Uploading…') : t('Attach photos')}
            <input
              type="file"
              hidden
              multiple
              accept="image/jpeg,image/png,image/webp"
              disabled={disabled}
              onChange={(e) => {
                // Copy first: clearing the input empties its live FileList.
                const chosen = [...(e.target.files ?? [])];
                e.target.value = '';
                void upload(chosen);
              }}
            />
          </label>
        )}
      </div>
      <ErrorBox message={error} />
      {note.photos.length ? (
        <div className="invoice-slip-grid">
          {note.photos.map((photo) => {
            const url = `/api/deliveries/${note.id}/photos/${photo.id}`;
            return (
              <div className="invoice-slip" key={photo.id}>
                <a href={url} target="_blank" rel="noreferrer" className="invoice-slip-preview" title={photo.fileName}>
                  <img src={url} alt={photo.fileName} loading="lazy" />
                </a>
                <div className="invoice-slip-meta">
                  <strong title={photo.fileName}>{photo.fileName}</strong>
                  <small>{date(photo.createdAt)}</small>
                </div>
                <button type="button" className="icon-button danger" aria-label={t('Remove photo')} disabled={busy} onClick={() => void remove(photo.id, photo.fileName)}>
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="muted">
          {t(cancelled ? 'No delivery photos.' : 'No photos yet. Attach photos of the delivered products or the signed delivery note (JPG, PNG or WEBP).')}
        </p>
      )}
    </section>
  );
}

export function DeliveryPage() {
  const { id } = useParams();
  const {
    data: note,
    error,
    reload,
  } = useData<DeliveryNote>(`/deliveries/${id}`);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [receivedBy, setReceivedBy] = useState('');
  const [completionNotes, setCompletionNotes] = useState('');
  const [showPdf, setShowPdf] = useState(false);
  const [logo, setLogo] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!note || !showPdf || !note.company.logoAvailable) return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch(
          `/api/invoices/${note.invoiceId}/company-logo`,
        );
        if (!response.ok) return;
        const blob = await response.blob();
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
        if (active) setLogo({ companyLogo: data });
      } catch {
        /* The printout works without the logo. */
      }
    })();
    return () => {
      active = false;
    };
  }, [note, showPdf]);
  const custom = useMemo(
    () =>
      note && {
        number: note.deliveryNumber,
        customerName: customerName(note),
        build: (
          assets: Record<string, string>,
          fonts: Parameters<typeof deliveryNotePrintHtml>[2],
          language: 'th' | 'en',
          tr: (text: string) => string,
        ) => deliveryNotePrintHtml(note, assets, fonts, language, tr),
      },
    [note],
  );
  if (!note || !custom)
    return (
      <>
        <ErrorBox message={error} />
        {!error && <Loading />}
      </>
    );
  const current = note;
  async function changeStatus(
    next: DeliveryStatus,
    extra: Record<string, string> = {},
  ) {
    if (
      next === 'CANCELLED' &&
      !window.confirm(
        t(
          'Cancel this delivery note? Its products can then be put on a new delivery note.',
        ),
      )
    )
      return;
    setBusy(true);
    setActionError('');
    try {
      await api(`/deliveries/${current.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: next, ...extra }),
      });
      setCompleting(false);
      reload();
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const unpaid = note.invoiceStatus !== 'PAYMENT_COMPLETE';
  const late = isOpen(note.status) && note.deliveryDate < todayBangkok();
  const next = deliveryTransitions[note.status];
  return (
    <>
      <Link className="back" to="/deliveries">
        <ArrowLeft size={16} />
        {t('Delivery notes')}
      </Link>
      <Header
        title={note.deliveryNumber}
        subtitle={`${customerName(note)} · ${day(note.deliveryDate)}${note.timeSlot ? ` · ${note.timeSlot}` : ''}`}
        action={
          <div className="header-actions">
            <Link className="button" to={`/invoices/${note.invoiceId}`}>
              <FileText size={16} />
              {note.invoiceNumber}
            </Link>
            {editableDeliveryStatuses.includes(note.status) && (
              <Link className="button" to={`/deliveries/${note.id}/edit`}>
                <Pencil size={16} />
                {t('Edit')}
              </Link>
            )}
            <button
              className="primary"
              type="button"
              onClick={() => setShowPdf((value) => !value)}
            >
              <FileText size={16} />
              {showPdf ? t('Hide PDF') : t('Print delivery note')}
            </button>
          </div>
        }
      />
      <ErrorBox message={actionError} />
      {late && (
        <div className="attention attention-danger">
          <Truck size={20} />
          <span>
            <strong>{t('This delivery is past its delivery date.')}</strong>
            <small>
              {t('Mark it delivered, or edit the date if it was postponed.')}
            </small>
          </span>
        </div>
      )}
      {unpaid && isOpen(note.status) && (
        <div className="attention">
          <Truck size={20} />
          <span>
            <strong>{t('The invoice is not paid in full yet.')}</strong>
            <small>
              {note.collectOnDelivery > 0
                ? `${t('Collect on delivery')}: ${formatCurrency(note.collectOnDelivery, note.currency)}`
                : t('No amount to collect is set on this delivery note.')}
            </small>
          </span>
        </div>
      )}
      <div className="quotation-detail-layout">
        <div className="panel quotation-detail-card">
          <div className="section-heading">
            <h2>{t('Delivery details')}</h2>
            <span className="invoice-due">
              <Badge value={note.status} />
              {late && <Badge value="LATE" />}
            </span>
          </div>
          <div className="quotation-facts">
            {(
              [
                [t('Customer'), customerName(note)],
                [
                  t('Delivery date'),
                  `${day(note.deliveryDate)}${note.timeSlot ? ` · ${note.timeSlot}` : ''}`,
                ],
                [
                  t('Recipient'),
                  [note.recipientName, note.recipientPhone]
                    .filter(Boolean)
                    .join(' · ') || '—',
                ],
                [t('Delivery team / vehicle'), note.deliveryTeam || '—'],
                [
                  t('Installation'),
                  t(note.installationRequired ? 'Included' : 'Not included'),
                ],
                [
                  t('Amount to collect on delivery'),
                  note.collectOnDelivery > 0
                    ? formatCurrency(note.collectOnDelivery, note.currency)
                    : '—',
                ],
                [t('Invoice status'), t(note.invoiceStatus)],
                ...(note.status === 'DELIVERED'
                  ? [
                      [t('Received by'), note.receivedBy],
                      [t('Delivered at'), date(note.deliveredAt)],
                    ]
                  : []),
              ] as [string, string][]
            ).map(([caption, value]) => (
              <div key={caption}>
                <span>{caption}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <div className="quotation-detail-term">
            <strong>{t('Delivery address')}</strong>
            <p>{note.deliveryAddress || '—'}</p>
            {note.mapUrl && (
              <a
                className="text-link"
                href={note.mapUrl}
                target="_blank"
                rel="noreferrer noopener"
              >
                <MapPin size={15} />
                {t('Open in Google Maps')}
              </a>
            )}
          </div>
          {note.notes && (
            <div className="quotation-detail-term">
              <strong>{t('Notes for the delivery team')}</strong>
              <p>{note.notes}</p>
            </div>
          )}
          {note.completionNotes && (
            <div className="quotation-detail-term">
              <strong>{t('Delivery remarks')}</strong>
              <p>{note.completionNotes}</p>
            </div>
          )}
          <div className="quotation-detail-items">
            <h3>{t('Products')}</h3>
            {note.items.map((item) => (
              <div className="quotation-detail-item" key={item.id}>
                <div className="quotation-image-placeholder">
                  <Package size={18} />
                </div>
                <div className="grow">
                  {item.productId ? (
                    <Link
                      className="text-link"
                      to={`/inventory/${item.productId}`}
                    >
                      <strong>
                        {quotationItemTitle(
                          item.productName,
                          item.specification,
                        )}
                      </strong>
                    </Link>
                  ) : (
                    <strong>
                      {quotationItemTitle(item.productName, item.specification)}
                    </strong>
                  )}
                  <small>
                    {[item.sku, item.serialNumber && `S/N ${item.serialNumber}`]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                  {item.location && (
                    <small>
                      {t('Storage location')}: {item.location}
                    </small>
                  )}
                </div>
                <strong>× {item.quantity}</strong>
              </div>
            ))}
          </div>
          <DeliveryPhotos note={note} onChange={reload} />
          <div className="quotation-status-actions">
            <h3>{t('Change status')}</h3>
            {next.length ? (
              <div>
                {next.map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={
                      status === 'CANCELLED'
                        ? 'danger'
                        : status === 'DELIVERED'
                          ? 'primary'
                          : ''
                    }
                    disabled={busy}
                    onClick={() =>
                      status === 'DELIVERED'
                        ? setCompleting(!completing)
                        : void changeStatus(status)
                    }
                  >
                    {t(actionLabels[status])}
                  </button>
                ))}
              </div>
            ) : (
              <p className="muted">
                {t(
                  note.status === 'DELIVERED'
                    ? 'Delivered. This delivery note is complete.'
                    : 'This delivery note is cancelled.',
                )}
              </p>
            )}
            {completing && (
              <form
                className="ai-draft lost-reason-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void changeStatus('DELIVERED', {
                    receivedBy,
                    completionNotes,
                  });
                }}
              >
                <Field label="Received by (name) *">
                  <input
                    required
                    autoFocus
                    maxLength={200}
                    value={receivedBy}
                    onChange={(e) => setReceivedBy(e.target.value)}
                  />
                </Field>
                <Field label="Delivery remarks">
                  <textarea
                    rows={3}
                    maxLength={4000}
                    placeholder={t(
                      'e.g. Installed and tested, customer signed the paper copy',
                    )}
                    value={completionNotes}
                    onChange={(e) => setCompletionNotes(e.target.value)}
                  />
                </Field>
                {unpaid && (
                  <p className="warning">
                    {localized(
                      'The invoice is not paid in full. Record the payment on the invoice when you receive it.',
                      'ใบแจ้งหนี้ยังชำระไม่ครบ เมื่อได้รับเงินแล้วให้บันทึกที่ใบแจ้งหนี้ด้วย',
                    )}
                  </p>
                )}
                <div className="button-row">
                  <button type="button" onClick={() => setCompleting(false)}>
                    {t('Cancel')}
                  </button>
                  <button
                    className="primary"
                    disabled={busy || !receivedBy.trim()}
                  >
                    {t('Confirm delivered')}
                  </button>
                </div>
              </form>
            )}
          </div>
          <div className="quotation-history">
            <h3>{t('History')}</h3>
            {note.history.map((entry) => (
              <div key={entry.id}>
                <span>{date(entry.createdAt)}</span>
                <strong>{entry.description}</strong>
                <small>{entry.userEmail}</small>
              </div>
            ))}
          </div>
        </div>
        {showPdf && (
          <section className="panel quotation-pdf-panel">
            <div className="section-heading">
              <h2>{t('PDF preview')}</h2>
              <button type="button" onClick={() => setShowPdf(false)}>
                {t('Close')}
              </button>
            </div>
            <Suspense fallback={<Loading />}>
              <PdfPreview
                custom={custom}
                assets={logo}
                downloadLabel="Download HTML delivery note"
              />
            </Suspense>
          </section>
        )}
      </div>
    </>
  );
}

/** Delivery notes for one invoice, shown on the invoice page. */
export function InvoiceDeliveries({
  invoiceId,
  invoiceStatus,
}: {
  invoiceId: string;
  invoiceStatus: string;
}) {
  const { data } = useData<DeliveryListItem[]>(
    `/deliveries?invoiceId=${encodeURIComponent(invoiceId)}`,
  );
  const allowed = (deliverableInvoiceStatuses as readonly string[]).includes(
    invoiceStatus,
  );
  return (
    <section className="invoice-slips">
      <div className="section-heading">
        <h3>{t('Delivery notes')}</h3>
        {allowed && (
          <Link
            className="button"
            to={`/deliveries/new?invoiceId=${encodeURIComponent(invoiceId)}`}
          >
            <Truck size={16} />
            {t('Create delivery note')}
          </Link>
        )}
      </div>
      {data?.length ? (
        data.map((note) => (
          <Link
            className="list-row"
            key={note.id}
            to={`/deliveries/${note.id}`}
          >
            <div className="grow">
              <strong>{note.deliveryNumber}</strong>
              <small>
                {day(note.deliveryDate)} · {note.itemCount} {t('item(s)')}
              </small>
            </div>
            <span className="invoice-due">
              <Badge value={note.status} />
              <LateBadge note={note} />
            </span>
          </Link>
        ))
      ) : (
        <p className="muted">
          {allowed
            ? t('No delivery notes yet.')
            : t(
                'A delivery note can be made once the deposit or full payment is complete.',
              )}
        </p>
      )}
    </section>
  );
}
