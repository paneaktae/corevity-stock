import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Product } from '../../shared/schemas';
import { t } from '../i18n';
import { api, ApiError, useData, money, localDate, toISO } from '../lib';
import { Badge, ErrorBox, Field, Header } from '../components/ui';

/** Tomorrow at 10:00 local time, the default follow-up for a new enquiry. */
function tomorrowMorning() {
  const value = new Date();
  value.setDate(value.getDate() + 1);
  value.setHours(10, 0, 0, 0);
  return value.toISOString();
}

export function InstagramLeadForm() {
  const nav = useNavigate();
  const { data: products, error: productError } =
    useData<Product[]>('/products');
  const [instagram, setInstagram] = useState('');
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [nextFollowUpAt, setNextFollowUpAt] = useState<string | null>(
    tomorrowMorning,
  );
  const [productIds, setProductIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [existingLead, setExistingLead] = useState('');
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const term = search.trim().toLowerCase();
  // Selected items stay listed so a new search never hides a choice.
  const shown = (products ?? [])
    .filter(
      (p) =>
        productIds.includes(p.id) ||
        (p.status !== 'SOLD' &&
          `${p.sku} ${p.brand} ${p.model} ${p.category}`
            .toLowerCase()
            .includes(term)),
    )
    .slice(0, 30);
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFields({});
    setExistingLead('');
    try {
      const result = await api<{ leadId: string; existing: boolean }>(
        '/leads/instagram',
        {
          method: 'POST',
          body: JSON.stringify({
            instagram,
            name,
            notes,
            nextFollowUpAt,
            productIds,
          }),
        },
      );
      if (result.existing) setExistingLead(result.leadId);
      else nav(`/sales/${result.leadId}`);
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof ApiError) setFields(e.fields);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Header
        title={t('Lead from Instagram')}
        subtitle={t('Only the username is required.')}
      />
      <form onSubmit={(e) => void save(e)}>
        <ErrorBox message={error} />
        <section className="panel">
          <div className="form-grid">
            <Field label={t('Instagram username *')} error={fields.instagram}>
              <input
                required
                autoFocus
                autoCapitalize="none"
                autoCorrect="off"
                placeholder={t('@username or profile link')}
                value={instagram}
                onChange={(e) => {
                  setInstagram(e.target.value);
                  setExistingLead('');
                }}
              />
            </Field>
            <Field label={t('Customer name (optional)')} error={fields.name}>
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label={t('Next follow-up')} error={fields.nextFollowUpAt}>
              <input
                type="datetime-local"
                value={localDate(nextFollowUpAt)}
                onChange={(e) => setNextFollowUpAt(toISO(e.target.value))}
              />
            </Field>
          </div>
          <Field label={t('Notes')} error={fields.notes}>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </section>
        <section className="panel">
          <h2>{t('Interested equipment')}</h2>
          <ErrorBox
            message={productError || (fields.productIds?.join(' ') ?? '')}
          />
          <Field label={t('Search equipment')}>
            <input value={search} onChange={(e) => setSearch(e.target.value)} />
          </Field>
          <div className="product-picker">
            {shown.map((p) => (
              <label className="checkbox-row" key={p.id}>
                <input
                  type="checkbox"
                  checked={productIds.includes(p.id)}
                  onChange={(e) =>
                    setProductIds(
                      e.target.checked
                        ? [...productIds, p.id]
                        : productIds.filter((v) => v !== p.id),
                    )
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
        {existingLead && (
          <section className="panel" role="status">
            <p>
              {t('This customer already has an open lead. Nothing was saved.')}
            </p>
            <Link className="button" to={`/sales/${existingLead}`}>
              {t('Open the lead')}
            </Link>
          </section>
        )}
        <div className="form-actions">
          <Link className="button" to="/sales">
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
