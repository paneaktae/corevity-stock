import { SalespersonSelect } from '../components/SalespersonSelect';
import { salespersonName, type Salesperson } from '../../shared/schemas';
import { t, localized } from '../i18n';
import { useEffect, useState, type FormEvent } from 'react';
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { LayoutGrid, List, Clock, ArrowUpRight, Trash2 } from 'lucide-react';
import { leadSourceLabel, lostReasonLabel } from '../leadLabels';
import {
  leadSources,
  leadStatuses,
  lostReasons,
  type Lead,
  type LeadDetail,
  type LeadInput,
  type Customer,
  type Product,
} from '../../shared/schemas';
import {
  api,
  ApiError,
  useData,
  money,
  date,
  label,
  localDate,
  toISO,
} from '../lib';
import {
  ActivityList,
  AddLink,
  Badge,
  Empty,
  ErrorBox,
  Field,
  Header,
  Loading,
} from '../components/ui';
export function SalesPage() {
  const { data: salespeople } = useData<Salesperson[]>('/salespeople');
  const { data, error } = useData<Lead[]>('/leads');
  const [view, setView] = useState('kanban');
  return (
    <>
      <Header
        title={t('Sales pipeline')}
        subtitle={t('Keep every conversation moving forward.')}
        action={
          <div className="header-actions">
            <AddLink to="/sales/instagram">{t('Lead from Instagram')}</AddLink>
            <AddLink to="/sales/new">{t('Add lead')}</AddLink>
          </div>
        }
      />
      <div className="view-switch">
        <button
          className={view === 'kanban' ? 'selected' : ''}
          onClick={() => setView('kanban')}
        >
          <LayoutGrid size={16} />
          {t('Board')}
        </button>
        <button
          className={view === 'list' ? 'selected' : ''}
          onClick={() => setView('list')}
        >
          <List size={16} />
          {t('List')}
        </button>
      </div>
      <ErrorBox message={error} />
      {!data && !error ? (
        <Loading />
      ) : !data?.length ? (
        <Empty title={t('Your next sale starts here')}>
          <p>{t('Create a lead and connect it to equipment.')}</p>
        </Empty>
      ) : view === 'kanban' ? (
        <div className="kanban">
          {leadStatuses.map((status) => (
            <section className="kanban-column" key={status}>
              <div className="column-title">
                <Badge value={status} />
                <span>{data.filter((l) => l.status === status).length}</span>
              </div>
              {data
                .filter((l) => l.status === status)
                .map((l) => (
                  <Link key={l.id} className="deal-card" to={`/sales/${l.id}`}>
                    <small>{l.customerName}</small>
                    <h3>{l.title}</h3>
                    <small>{ownerName(l.assignedTo, salespeople)}</small>
                    {l.source && <small>{leadSourceLabel(l.source)}</small>}
                    <strong>{money(l.estimatedValue)}</strong>
                    {l.status === 'LOST' && l.lostReason && (
                      <small>{lostReasonLabel(l.lostReason)}</small>
                    )}
                    <p>
                      {l.products?.map((p) => p.model).join(', ') ||
                        t('No equipment linked')}
                    </p>
                    {l.viewingAt && (
                      <small>
                        {localized('Equipment viewing', 'นัดดูสินค้า')}:{' '}
                        {date(l.viewingAt)}
                      </small>
                    )}
                    {l.nextFollowUpAt && (
                      <small className="due-date">
                        <Clock size={13} />
                        {date(l.nextFollowUpAt)}
                      </small>
                    )}
                  </Link>
                ))}
            </section>
          ))}
        </div>
      ) : (
        <section className="panel">
          {data.map((l) => (
            <Link className="list-row" to={`/sales/${l.id}`} key={l.id}>
              <div className="grow">
                <strong>{l.title}</strong>
                <small>{l.customerName}</small>
                <small>{ownerName(l.assignedTo, salespeople)}</small>
              </div>
              <strong>{money(l.estimatedValue)}</strong>
              <Badge value={l.status} />
            </Link>
          ))}
        </section>
      )}
    </>
  );
}
type LeadFormValues = Omit<LeadInput, 'estimatedValue'> & {
  estimatedValue: string | number;
};
const blank: LeadFormValues = {
  customerId: '',
  title: '',
  status: 'NEW',
  assignedTo: '',
  estimatedValue: '',
  lastContactAt: null,
  nextFollowUpAt: null,
  viewingAt: null,
  notes: '',
  source: '',
  lostReason: '',
  lostNote: '',
  productIds: [],
};
export function LeadForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { data: detail, error: loadError } = useData<LeadDetail>(
    id ? `/leads/${id}` : null,
  );
  const { data: customers } = useData<Customer[]>('/customers');
  const { data: products } = useData<Product[]>('/products');
  const { data: salespeople, error: salesError } =
    useData<Salesperson[]>('/salespeople');
  const [form, setForm] = useState<LeadFormValues>({
    ...blank,
    customerId: params.get('customerId') ?? '',
  });
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (id && detail) setForm(detail.lead);
  }, [id, detail]);
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFields({});
    try {
      const l = await api<Lead>(id ? `/leads/${id}` : '/leads', {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify({
          ...form,
          estimatedValue: Number(form.estimatedValue),
        }),
      });
      nav(`/sales/${l.id}`);
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof ApiError) setFields(e.fields);
    } finally {
      setBusy(false);
    }
  }
  if (id && !detail)
    return (
      <>
        <ErrorBox message={loadError} />
        {!loadError && <Loading />}
      </>
    );
  return (
    <>
      <Header
        title={id ? t('Edit lead') : t('Start a new conversation')}
        subtitle={t(
          "Connect a customer with the equipment they're looking for.",
        )}
      />
      <form onSubmit={(e) => void save(e)}>
        <ErrorBox message={error} />
        <section className="panel">
          <div className="form-grid">
            <Field label={t('Customer *')} error={fields.customerId}>
              <select
                required
                disabled={!!id}
                value={form.customerId}
                onChange={(e) =>
                  setForm({ ...form, customerId: e.target.value })
                }
              >
                <option value="">{t('Select a customer')}</option>
                {customers?.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <Link to="/customers/new">{t('Add a customer')}</Link>
            </Field>
            <Field label={t('Lead title *')} error={fields.title}>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </Field>
            <Field
              label={t('Estimated value (THB)')}
              error={fields.estimatedValue}
            >
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={form.estimatedValue}
                onChange={(e) =>
                  setForm({ ...form, estimatedValue: e.target.value })
                }
              />
            </Field>
            <Field label={t('Stage')} error={fields.status}>
              <select
                disabled={form.status === 'WON'}
                value={form.status}
                onChange={(e) =>
                  setForm({
                    ...form,
                    status: e.target.value as LeadInput['status'],
                  })
                }
              >
                {leadStatuses
                  .filter((s) => s !== 'WON' || form.status === 'WON')
                  .map((s) => (
                    <option key={s} value={s}>
                      {label(s)}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label={t('Lead source')} error={fields.source}>
              <select
                value={form.source}
                onChange={(e) =>
                  setForm({
                    ...form,
                    source: e.target.value as LeadInput['source'],
                  })
                }
              >
                <option value="">{t('Source not recorded')}</option>
                {leadSources.map((source) => (
                  <option key={source} value={source}>
                    {leadSourceLabel(source)}
                  </option>
                ))}
              </select>
            </Field>
            {form.status === 'LOST' && (
              <>
                <Field
                  label={t('Why was it lost? *')}
                  error={fields.lostReason}
                >
                  <select
                    required
                    value={form.lostReason}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        lostReason: e.target.value as LeadInput['lostReason'],
                      })
                    }
                  >
                    <option value="">{t('Choose a reason')}</option>
                    {lostReasons.map((reason) => (
                      <option key={reason} value={reason}>
                        {lostReasonLabel(reason)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t('Lost reason details')} error={fields.lostNote}>
                  <input
                    maxLength={1000}
                    value={form.lostNote}
                    onChange={(e) =>
                      setForm({ ...form, lostNote: e.target.value })
                    }
                  />
                </Field>
              </>
            )}
            <Field
              label={t('Responsible salesperson')}
              error={fields.assignedTo}
            >
              <SalespersonSelect
                value={form.assignedTo}
                onChange={(assignedTo) => setForm({ ...form, assignedTo })}
                salespeople={salespeople}
              />
              <ErrorBox message={salesError} />
              <small>
                {t(
                  'Only the assigned salesperson receives a reminder about 24 hours before the appointment.',
                )}
              </small>
            </Field>
            <Field label={t('Last contact')} error={fields.lastContactAt}>
              <input
                type="datetime-local"
                value={localDate(form.lastContactAt)}
                onChange={(e) =>
                  setForm({ ...form, lastContactAt: toISO(e.target.value) })
                }
              />
            </Field>
            <Field label={t('Next follow-up')} error={fields.nextFollowUpAt}>
              <input
                type="datetime-local"
                value={localDate(form.nextFollowUpAt)}
                onChange={(e) =>
                  setForm({ ...form, nextFollowUpAt: toISO(e.target.value) })
                }
              />
            </Field>
          </div>
          <Field label={t('Notes')} error={fields.notes}>
            <textarea
              rows={4}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
        </section>
        <section className="panel">
          <h2>{t('Interested equipment')}</h2>
          <p className="muted">
            {t(
              'Select one or more products. You will choose the actual sold items when winning the deal.',
            )}
          </p>
          <ErrorBox message={fields.productIds?.join(' ') ?? ''} />
          <div className="product-picker">
            {products?.map((p) => (
              <label className="checkbox-row" key={p.id}>
                <input
                  type="checkbox"
                  checked={form.productIds.includes(p.id)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      productIds: e.target.checked
                        ? [...form.productIds, p.id]
                        : form.productIds.filter((v) => v !== p.id),
                    })
                  }
                />
                <div className="grow">
                  <strong>
                    {p.brand} {p.model}
                  </strong>
                  <small>
                    {p.sku} · {money(p.sellingPrice)}
                  </small>
                </div>
                <Badge value={p.status} />
              </label>
            ))}
          </div>
        </section>
        <div className="form-actions">
          <Link className="button" to={id ? `/sales/${id}` : '/sales'}>
            {t('Cancel')}
          </Link>
          <button disabled={busy} className="primary">
            {busy ? t('Saving…') : t('Save lead')}
          </button>
        </div>
      </form>
    </>
  );
}
export function LeadPage() {
  const { data: salespeople, error: salesError } =
    useData<Salesperson[]>('/salespeople');
  const [assignedTo, setAssignedTo] = useState('');
  const { id } = useParams();
  const {
    data: d,
    error: loadError,
    reload,
  } = useData<LeadDetail>(`/leads/${id}`);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [winning, setWinning] = useState(false);
  const [sold, setSold] = useState<string[]>([]);
  const [followup, setFollowup] = useState('');
  const [viewingAt, setViewingAt] = useState('');
  const [losing, setLosing] = useState(false);
  const [lostReason, setLostReason] = useState<LeadInput['lostReason']>('');
  const [lostNote, setLostNote] = useState('');
  const nav = useNavigate();
  useEffect(() => {
    if (d) {
      setFollowup(localDate(d.lead.nextFollowUpAt));
      setViewingAt(localDate(d.lead.viewingAt));
      setAssignedTo(d.lead.assignedTo);
    }
  }, [d]);
  async function action(path: string, body: unknown, method = 'PATCH') {
    setBusy(true);
    setError('');
    try {
      await api(path, { method, body: JSON.stringify(body) });
      reload();
      setWinning(false);
      setLosing(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!d)
    return (
      <>
        <ErrorBox message={loadError} />
        {!loadError && <Loading />}
      </>
    );
  const l = d.lead;
  return (
    <>
      <Header
        title={l.title}
        subtitle={d.customer.name}
        action={
          <div className="header-actions">
            <Link className="button" to={`/sales/${id}/edit`}>
              {t('Edit lead')}
            </Link>
            <button
              className="danger"
              disabled={busy || l.status === 'WON'}
              onClick={async () => {
                if (!confirm(t('Delete this lead? This cannot be undone.')))
                  return;
                setBusy(true);
                setError('');
                try {
                  await api(`/leads/${id}`, { method: 'DELETE' });
                  nav('/sales');
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Trash2 size={16} />
              {t('Delete lead')}
            </button>
          </div>
        }
      />
      <ErrorBox message={error || loadError} />
      {d.messenger && (
        <section className="panel">
          <strong>Facebook Messenger · {d.messenger.displayName}</strong>
          <p>
            <Link
              className="button"
              to={
                '/meta/inbox?conversation=' +
                encodeURIComponent(d.messenger.conversationId)
              }
            >
              {localized('Open original conversation', 'เปิดแชทต้นทาง')}
            </Link>
          </p>
        </section>
      )}
      <section className="panel">
        <div className="section-heading">
          <Badge value={l.status} />
          <strong className="lead-value">{money(l.estimatedValue)}</strong>
        </div>
        <div className="button-row">
          {(['CONTACTED', 'INTERESTED', 'QUOTED'] as const).map((status) => (
            <button
              key={status}
              disabled={busy || l.status === 'WON' || l.status === status}
              onClick={() =>
                void action(`/leads/${id}`, {
                  status,
                  ...(status === 'CONTACTED'
                    ? {
                        lastContactAt: new Date().toISOString(),
                        nextFollowUpAt: null,
                      }
                    : {}),
                })
              }
            >
              {t('Mark')}
              {label(status)}
            </button>
          ))}
          <button
            disabled={busy || l.status === 'WON'}
            className="primary"
            onClick={() => setWinning(!winning)}
          >
            {t('Mark won')}
          </button>
          <button
            disabled={busy || ['WON', 'LOST'].includes(l.status)}
            onClick={() => {
              setWinning(false);
              setLosing(!losing);
            }}
          >
            {t('Mark lost')}
          </button>
        </div>
        {losing && (
          <form
            className="ai-draft lost-reason-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (
                confirm(
                  t(
                    'Mark this lead lost? Any equipment reservations must be released separately.',
                  ),
                )
              )
                void action(`/leads/${id}`, {
                  status: 'LOST',
                  nextFollowUpAt: null,
                  lostReason,
                  lostNote,
                });
            }}
          >
            <h3>{t('Why was it lost? *')}</h3>
            <select
              required
              aria-label={t('Why was it lost? *')}
              value={lostReason}
              onChange={(e) =>
                setLostReason(e.target.value as LeadInput['lostReason'])
              }
            >
              <option value="">{t('Choose a reason')}</option>
              {lostReasons.map((reason) => (
                <option key={reason} value={reason}>
                  {lostReasonLabel(reason)}
                </option>
              ))}
            </select>
            <input
              aria-label={t('Lost reason details')}
              placeholder={t('Details (optional), e.g. competitor price')}
              maxLength={1000}
              value={lostNote}
              onChange={(e) => setLostNote(e.target.value)}
            />
            <div className="button-row">
              <button type="button" onClick={() => setLosing(false)}>
                {t('Cancel')}
              </button>
              <button className="danger" disabled={busy || !lostReason}>
                {t('Confirm lost')}
              </button>
            </div>
          </form>
        )}
        {l.status === 'LOST' && (
          <p className="muted">
            {t('Lost reason')}: <strong>{lostReasonLabel(l.lostReason)}</strong>
            {l.lostNote ? ` · ${l.lostNote}` : ''}
          </p>
        )}
        {winning && (
          <div className="ai-draft">
            <h3>{t('Which equipment was actually sold?')}</h3>
            <p>
              {t(
                'Only checked items will be marked sold. Leave unchecked products unchanged.',
              )}
            </p>
            {d.products
              .filter(
                (p) => p.status === 'AVAILABLE' || p.status === 'RESERVED',
              )
              .map((p) => (
                <label className="checkbox-row" key={p.id}>
                  <input
                    type="checkbox"
                    checked={sold.includes(p.id)}
                    onChange={(e) =>
                      setSold(
                        e.target.checked
                          ? [...sold, p.id]
                          : sold.filter((v) => v !== p.id),
                      )
                    }
                  />
                  <span>
                    {p.brand} {p.model}
                  </span>
                </label>
              ))}
            <button
              className="primary"
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    localized(
                      `Win this lead and mark ${sold.length} selected equipment item(s) sold?`,
                      `ยืนยันปิดการขายและบันทึกสินค้า ${sold.length} รายการว่าขายแล้วหรือไม่?`,
                    ),
                  )
                )
                  void action(`/leads/${id}/win`, { productIds: sold }, 'POST');
              }}
            >
              {t('Confirm won ·')}
              {sold.length} {t('item(s) sold')}
            </button>
          </div>
        )}
      </section>
      <div className="detail-grid">
        <section className="panel">
          <h2>{t('Customer & follow-up')}</h2>
          <p>
            {t('Responsible salesperson')}:{' '}
            {ownerName(l.assignedTo, salespeople)}
          </p>
          <p>
            {t('Lead source')}: {leadSourceLabel(l.source)}
          </p>
          <Link className="text-link" to={`/customers/${d.customer.id}`}>
            {d.customer.name}
            <ArrowUpRight size={15} />
          </Link>
          {d.customer.instagram && (
            <p>
              <a
                className="text-link"
                href={`https://www.instagram.com/${d.customer.instagram}/`}
                target="_blank"
                rel="noreferrer"
              >
                Instagram @{d.customer.instagram}
                <ArrowUpRight size={15} />
              </a>
            </p>
          )}
          {(d.customer.phone ||
            d.customer.email ||
            !d.customer.instagram) && (
            <p>
              {d.customer.phone ||
                d.customer.email ||
                t('No contact details recorded')}
            </p>
          )}
          <p className="muted">
            {t('Last contact:')}
            {date(l.lastContactAt)}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void action(`/leads/${id}`, {
                nextFollowUpAt: toISO(followup) ?? toISO(viewingAt),
                viewingAt: toISO(viewingAt),
                assignedTo,
              });
            }}
          >
            <Field label={t('Responsible salesperson')}>
              <SalespersonSelect
                value={assignedTo}
                onChange={setAssignedTo}
                salespeople={salespeople}
                disabled={busy || ['WON', 'LOST'].includes(l.status)}
              />
              <ErrorBox message={salesError} />
            </Field>
            <Field label={localized('Equipment viewing', 'นัดดูสินค้า')}>
              <input
                type="datetime-local"
                value={viewingAt}
                onChange={(e) => setViewingAt(e.target.value)}
              />
            </Field>
            <Field label={t('Next follow-up')}>
              <input
                type="datetime-local"
                value={followup}
                onChange={(e) => setFollowup(e.target.value)}
              />
            </Field>
            <button disabled={busy || ['WON', 'LOST'].includes(l.status)}>
              {t('Save follow-up')}
            </button>
          </form>
          <h3>{t('Notes')}</h3>
          <p className="preserve">{l.notes || t('No notes yet.')}</p>
        </section>
        <section className="panel">
          <h2>{t('Interested equipment')}</h2>
          {d.products.length ? (
            d.products.map((p) => (
              <div className="linked-product" key={p.id}>
                <Link to={`/inventory/${p.id}`}>
                  <strong>
                    {p.brand} {p.model}
                  </strong>
                  <small>{money(p.sellingPrice)}</small>
                </Link>
                <Badge value={p.status} />
                {p.status === 'AVAILABLE' &&
                  !['WON', 'LOST'].includes(l.status) && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        void action(
                          `/products/${p.id}/reserve`,
                          { customerId: l.customerId, leadId: l.id },
                          'POST',
                        )
                      }
                    >
                      {t('Reserve')}
                    </button>
                  )}
              </div>
            ))
          ) : (
            <Empty title={t('No equipment linked')}>
              <Link to={`/sales/${id}/edit`}>
                {t('Choose interested products')}
              </Link>
            </Empty>
          )}
        </section>
      </div>
      <ActivityList items={d.activities} />
    </>
  );
}
export function FollowupsPage() {
  const { data: salespeople } = useData<Salesperson[]>('/salespeople');
  const {
    data,
    error: loadError,
    reload,
  } = useData<{ overdue: Lead[]; today: Lead[]; upcoming: Lead[] }>(
    '/followups',
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <>
      <Header
        title={t('Keep the conversation going')}
        subtitle={t('Small follow-ups. Stronger customer relationships.')}
      />
      <ErrorBox message={error || loadError} />
      {!data && !loadError ? (
        <Loading />
      ) : (
        data &&
        (['overdue', 'today', 'upcoming'] as const).map((group) => (
          <section className="followup-section" id={group} key={group}>
            <div className="section-heading">
              <h2>
                {label(group)}{' '}
                <span className={`count ${group}`}>{data[group].length}</span>
              </h2>
            </div>
            {data[group].length ? (
              <div className="followup-grid">
                {data[group].map((l) => (
                  <article
                    className={`panel followup-card ${group}`}
                    key={l.id}
                  >
                    <div className="section-heading">
                      <strong>{l.customerName}</strong>
                      <Badge value={l.status} />
                    </div>
                    <h3>
                      <Link to={`/sales/${l.id}`}>{l.title}</Link>
                    </h3>
                    <p>
                      {l.products
                        ?.map((p) => `${p.brand} ${p.model}`)
                        .join(', ') || t('No equipment linked')}
                    </p>
                    <strong>{money(l.estimatedValue)}</strong>
                    <small>
                      {t('Responsible salesperson')}:{' '}
                      {ownerName(l.assignedTo, salespeople)}
                    </small>
                    <small>
                      {t('Last contact:')}
                      {date(l.lastContactAt)}
                    </small>
                    <small className="due-date">
                      <Clock size={14} />
                      {date(l.nextFollowUpAt)}
                    </small>
                    {l.notes && <p className="preserve">{l.notes}</p>}
                    <div className="button-row">
                      <button
                        disabled={busy === l.id}
                        onClick={async () => {
                          setBusy(l.id);
                          setError('');
                          try {
                            await api(`/leads/${l.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({
                                lastContactAt: new Date().toISOString(),
                                nextFollowUpAt: null,
                                ...(l.status === 'NEW'
                                  ? { status: 'CONTACTED' }
                                  : {}),
                              }),
                            });
                            reload();
                          } catch (e) {
                            setError((e as Error).message);
                          } finally {
                            setBusy(null);
                          }
                        }}
                      >
                        {t('Mark contacted')}
                      </button>
                      <Link className="button" to={`/sales/${l.id}`}>
                        {t('Reschedule / open')}
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="quiet-empty">
                {group === 'today'
                  ? t("No follow-ups today. You're all caught up.")
                  : localized(
                      `No ${group} follow-ups.`,
                      `ไม่มีรายการติดตาม${label(group)}`,
                    )}
              </div>
            )}
          </section>
        ))
      )}
    </>
  );
}

function ownerName(email: string, salespeople: Salesperson[] | undefined) {
  const sale = salespeople?.find((s) => s.email === email);
  return sale
    ? salespersonName(sale)
    : email || t('Unassigned — no LINE reminder');
}
