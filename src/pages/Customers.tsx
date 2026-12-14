import { t } from '../i18n';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Search,
  ArrowUpRight,
  ExternalLink,
  Users,
  Trash2,
} from 'lucide-react';
import type {
  Customer,
  CustomerDetail,
  CustomerInput,
  Settings,
} from '../../shared/schemas';
import { api, ApiError, useData, useDebounce, money, date } from '../lib';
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
export function CustomersPage() {
  const [search, setSearch] = useState('');
  const q = useDebounce(search);
  const { data, error } = useData<Customer[]>(
    `/customers?q=${encodeURIComponent(q)}`,
  );
  return (
    <>
      <Header
        title={t('Your customers')}
        subtitle={t('The people behind your next sale.')}
        action={<AddLink to="/customers/new">{t('Add customer')}</AddLink>}
      />
      <div className="panel toolbar">
        <label className="search">
          <Search size={18} />
          <input
            aria-label={t('Search customers')}
            placeholder={t('Search name, company, phone, or Instagram…')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      <ErrorBox message={error} />
      {!data && !error ? (
        <Loading />
      ) : data?.length ? (
        <div className="customer-grid">
          {data.map((c) => (
            <Link
              className="panel customer-card"
              key={c.id}
              to={`/customers/${c.id}`}
            >
              <div className="section-heading">
                <span className="avatar">
                  {c.name.slice(0, 2).toUpperCase()}
                </span>
                <ArrowUpRight size={18} />
              </div>
              <h2>{c.name}</h2>
              <p>{c.companyName || t('Individual customer')}</p>
              <small>{c.phone ||
                  (c.instagram && `@${c.instagram}`) ||
                  c.email ||
                  t('No contact details yet')}</small>
              <div className="card-footer">
                <Users size={15} />
                {c.interestedIn || t('Interests not set')}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <Empty title={t('No customers found')}>
          <p>{t('Add a customer to start a conversation.')}</p>
        </Empty>
      )}
    </>
  );
}
type CustomerFormValues = Omit<CustomerInput, 'budget'> & {
  budget: string | number;
};
const blank: CustomerFormValues = {
  name: '',
  companyName: '',
  contactName: '',
  phone: '',
  lineId: '',
  instagram: '',
  email: '',
  billingAddress: '',
  budget: '',
  interestedIn: '',
  notes: '',
};
export function CustomerForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data, error: loadError } = useData<CustomerDetail>(
    id ? `/customers/${id}` : null,
  );
  const { data: settings } = useData<Settings>('/settings');
  const [prefill] = useSearchParams();
  // "Add as customer" from the email inbox passes the sender's name and address.
  const [form, setForm] = useState<CustomerFormValues>(() =>
    id
      ? blank
      : {
          ...blank,
          name: (prefill.get('name') ?? '').slice(0, 200),
          email: (prefill.get('email') ?? '').slice(0, 200),
        },
  );
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (id && data) setForm(data.customer);
  }, [id, data]);
  async function save(e: FormEvent) {
    e.preventDefault();
    setError('');
    setFields({});
    setBusy(true);
    try {
      const c = await api<Customer>(id ? `/customers/${id}` : '/customers', {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify({ ...form, budget: Number(form.budget) }),
      });
      nav(`/customers/${c.id}`);
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof ApiError) setFields(e.fields);
    } finally {
      setBusy(false);
    }
  }
  if (id && !data)
    return (
      <>
        <ErrorBox message={loadError} />
        {!loadError && <Loading />}
      </>
    );
  return (
    <>
      <Header
        title={id ? t('Edit customer') : t('Add a customer')}
        subtitle={t('A name is all you need to get started.')}
      />
      <form onSubmit={(e) => void save(e)}>
        <ErrorBox message={error} />
        <section className="panel">
          <div className="form-grid">
            {(
              [
                ['name', t('Name *')],
                ['companyName', t('Company')],
                ['contactName', t('Contact person')],
                ['phone', t('Phone')],
                ['lineId', t('LINE ID')],
                ['instagram', t('Instagram username')],
                ['email', t('Email')],
                ['budget', t('Budget (THB)')],
              ] as const
            ).map(([key, title]) => (
              <Field key={key} label={title} error={fields[key]}>
                <input
                  required={key === 'name'}
                  type={
                    key === 'budget'
                      ? 'number'
                      : key === 'email'
                        ? 'email'
                        : key === 'phone'
                          ? 'tel'
                          : 'text'
                  }
                  inputMode={key === 'budget' ? 'decimal' : undefined}
                  min={key === 'budget' ? 0 : undefined}
                  step={key === 'budget' ? '0.01' : undefined}
                  value={form[key]}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      [key]: e.target.value,
                    })
                  }
                />
              </Field>
            ))}
          </div>
          <Field label={t('Interested in')}>
            <div className="interest-category-list">
              {(settings?.categories ?? []).map((category) => {
                const selected = form.interestedIn
                  .split(',')
                  .map((value) => value.trim())
                  .filter(Boolean);
                const checked = selected.includes(category);
                return (
                  <label className="interest-category" key={category}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const knownCategories = settings?.categories ?? [];
                        const preserved = selected.filter(
                          (value) => !knownCategories.includes(value),
                        );
                        const next = checked
                          ? selected.filter((value) => value !== category)
                          : [...selected, category];
                        setForm({
                          ...form,
                          interestedIn: [
                            ...preserved,
                            ...next.filter((value) =>
                              knownCategories.includes(value),
                            ),
                          ].join(', '),
                        });
                      }}
                    />
                    <span>{category}</span>
                  </label>
                );
              })}
              {!settings?.categories.length && (
                <span className="muted">{t('Loading categories…')}</span>
              )}
            </div>
          </Field>
          <Field label={t('Billing address')} error={fields.billingAddress}>
            <textarea
              rows={3}
              value={form.billingAddress}
              onChange={(e) =>
                setForm({ ...form, billingAddress: e.target.value })
              }
            />
          </Field>
          <Field label={t('Notes')} error={fields.notes}>
            <textarea
              rows={5}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
        </section>
        <div className="form-actions">
          <Link className="button" to={id ? `/customers/${id}` : '/customers'}>
            {t('Cancel')}
          </Link>
          <button className="primary" disabled={busy}>
            {busy ? t('Saving…') : t('Save customer')}
          </button>
        </div>
      </form>
    </>
  );
}
export function CustomerPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data: d, error } = useData<CustomerDetail>(`/customers/${id}`);
  const { data: sharedCatalogData } = useData<{
    catalogs: Array<{
      id: string;
      title: string;
      description: string;
      slug: string;
      status: 'ACTIVE' | 'ARCHIVED';
      expiresAt: string | null;
      pageViews: number;
    }>;
    publicBaseUrl: string;
  }>(`/customers/${id}/catalogs`);
  const [actionError, setActionError] = useState('');
  const [deleting, setDeleting] = useState(false);
  if (!d)
    return (
      <>
        <ErrorBox message={error} />
        {!error && <Loading />}
      </>
    );
  const c = d.customer;
  const active = d.leads.filter((l) => !['WON', 'LOST'].includes(l.status));
  const next = active
    .filter((l) => l.nextFollowUpAt)
    .sort((a, b) => a.nextFollowUpAt!.localeCompare(b.nextFollowUpAt!))[0];
  return (
    <>
      <Header
        title={c.name}
        subtitle={c.companyName || t('Individual customer')}
        action={
          <div className="header-actions">
            <Link className="button" to={`/quotations/new?customerId=${id}`}>
              {t('Create quotation')}
            </Link>
            <Link className="button" to={`/customers/${id}/edit`}>
              {t('Edit customer')}
            </Link>
            <button
              className="danger"
              disabled={deleting}
              onClick={async () => {
                if (!confirm(t('Delete this customer? This cannot be undone.')))
                  return;
                setActionError('');
                setDeleting(true);
                try {
                  await api(`/customers/${id}`, { method: 'DELETE' });
                  nav('/customers');
                } catch (error) {
                  setActionError((error as Error).message);
                } finally {
                  setDeleting(false);
                }
              }}
            >
              <Trash2 size={17} />
              {t('Delete customer')}
            </button>
          </div>
        }
      />
      <ErrorBox message={actionError} />
      <div className="detail-grid">
        <section className="panel">
          <h2>{t('Contact & interests')}</h2>
          <div className="facts">
            {[
              [t('Contact person'), c.contactName],
              [t('Phone'), c.phone],
              ['LINE', c.lineId],
              ['Instagram', c.instagram && `@${c.instagram}`],
              [t('Email'), c.email],
              [t('Billing address'), c.billingAddress],
              [t('Budget'), money(c.budget)],
              [t('Interested in'), c.interestedIn],
              [t('Next follow-up'), date(next?.nextFollowUpAt)],
            ].map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <strong>{v || t('Not set')}</strong>
              </div>
            ))}
          </div>
          <h3>{t('Notes')}</h3>
          <p className="preserve">{c.notes || t('No notes yet.')}</p>
        </section>
        <section className="panel">
          <div className="section-heading">
            <h2>{t('Leads & conversations')}</h2>
            <AddLink to={`/sales/new?customerId=${id}`}>
              {t('Add lead')}
            </AddLink>
          </div>
          {d.leads.length ? (
            d.leads.map((l) => (
              <Link className="list-row" key={l.id} to={`/sales/${l.id}`}>
                <div className="grow">
                  <strong>{l.title}</strong>
                  <small>
                    {l.products
                      ?.map((p) => `${p.brand} ${p.model}`)
                      .join(', ') || t('No equipment linked')}
                  </small>
                  <small>{date(l.nextFollowUpAt)}</small>
                </div>
                <Badge value={l.status} />
              </Link>
            ))
          ) : (
            <Empty title={t('Start a conversation')}>
              <p>{t("Add a lead and the equipment they're interested in.")}</p>
            </Empty>
          )}
        </section>
      </div>
      {d.quotations?.length ? (
        <section className="panel customer-quotation-history">
          <div className="section-heading">
            <h2>{t('Quotations')}</h2>
            <Link className="button" to={`/quotations/new?customerId=${id}`}>
              {t('Create quotation')}
            </Link>
          </div>
          {d.quotations.map((quote) => (
            <Link
              className="list-row"
              key={quote.id}
              to={`/quotations/${quote.id}`}
            >
              <div className="grow">
                <strong>{quote.quotationNumber}</strong>
                <small>
                  {date(quote.issueDate)} · {t('Valid until')}{' '}
                  {date(quote.validUntil)}
                </small>
              </div>
              <strong>
                {formatCustomerCurrency(quote.grandTotal, quote.currency)}
              </strong>
              <Badge value={quote.status} />
            </Link>
          ))}
        </section>
      ) : null}
      {sharedCatalogData?.catalogs.length ? (
        <section className="panel customer-quotation-history">
          <div className="section-heading">
            <h2>{t('Shared catalogs')}</h2>
            <Link className="button" to="/catalogs">
              {t('Manage catalogs')}
            </Link>
          </div>
          {sharedCatalogData.catalogs.map((catalog) => {
            const expired =
              catalog.expiresAt != null &&
              Date.parse(catalog.expiresAt) < Date.now();
            const shareable =
              catalog.status === 'ACTIVE' &&
              !expired &&
              sharedCatalogData.publicBaseUrl;
            return (
              <div className="list-row" key={catalog.id}>
                <div className="grow">
                  <strong>{catalog.title}</strong>
                  <small>{catalog.description || t('No description')}</small>
                  <small>
                    {catalog.pageViews} {t('Page views')}
                    {catalog.expiresAt
                      ? ` · ${t('Expires:')} ${date(catalog.expiresAt)}`
                      : ''}
                  </small>
                </div>
                {shareable ? (
                  <a
                    className="button"
                    href={`${sharedCatalogData.publicBaseUrl.replace(/\/$/, '')}/s/${catalog.slug}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={15} /> {t('Open share link')}
                  </a>
                ) : (
                  <Badge
                    value={
                      catalog.status === 'ARCHIVED' ? 'ARCHIVED' : 'EXPIRED'
                    }
                  />
                )}
              </div>
            );
          })}
        </section>
      ) : null}
      <ActivityList items={d.activities} />
    </>
  );
}
function formatCustomerCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat('th-TH', { style: 'currency', currency }).format(
    amount,
  );
}
