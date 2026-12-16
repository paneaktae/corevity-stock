import { useEffect } from 'react';
import { useData } from '../lib';
import { getLanguage, t } from '../i18n';
import { Field } from './ui';
import { warrantyExclusionHeading, warrantyText, type DocumentWarranty, type WarrantySet } from '../../shared/warranty';

function WarrantyTable({ warranty }: { warranty: DocumentWarranty }) {
  const language = getLanguage() === 'en' ? 'en' : 'th';
  return (
    <>
      <table className="warranty-table">
        <thead>
          <tr><th>{t('Details')}</th><th>{getLanguage() === 'en' ? 'Period' : t('Duration')}</th></tr>
        </thead>
        <tbody>
          {warranty.items.map((item, index) => {
            const text = warrantyText(item, language);
            return <tr key={index}><td>{text.name}</td><td>{text.duration}</td></tr>;
          })}
        </tbody>
      </table>
      {(warranty.exclusions?.length ?? 0) > 0 && (
        <div className="warranty-exclusions">
          <h4>{t(warrantyExclusionHeading)}</h4>
          <ul>
            {warranty.exclusions.map((item, index) => <li key={index}>{(language === 'en' && item.textEn) || item.text}</li>)}
          </ul>
        </div>
      )}
    </>
  );
}

/** Chooses which set is copied onto the document being edited. */
export function WarrantyPicker({
  value,
  onChange,
  useDefault = false,
}: {
  value: DocumentWarranty | null;
  onChange: (warranty: DocumentWarranty | null) => void;
  /** New documents start with the default set. */
  useDefault?: boolean;
}) {
  const { data } = useData<WarrantySet[]>('/warranty-sets');
  useEffect(() => {
    const preset = data?.find((set) => set.isDefault);
    if (useDefault && !value && preset) onChange({ name: preset.name, items: preset.items, exclusions: preset.exclusions });
    // Only when the sets arrive: choosing "no warranty" afterwards must stick.
  }, [data]);
  if (!data) return null;
  const same = (set: WarrantySet) =>
    JSON.stringify([set.name, set.items, set.exclusions]) === JSON.stringify(value && [value.name, value.items, value.exclusions]);
  const current = value ? (data.find(same)?.id ?? 'saved') : '';
  return (
    <div className="warranty-picker">
      <Field label={t('Warranty set')}>
        <select
          value={current}
          onChange={(e) => {
            if (e.target.value === 'saved') return;
            const set = data.find((entry) => entry.id === e.target.value);
            onChange(set ? { name: set.name, items: set.items, exclusions: set.exclusions } : null);
          }}
        >
          <option value="">{t('No warranty set')}</option>
          {current === 'saved' && <option value="saved">{value!.name} ({t('saved on this document')})</option>}
          {data.map((set) => <option key={set.id} value={set.id}>{set.name}</option>)}
        </select>
      </Field>
      {value && <WarrantyTable warranty={value} />}
      {!data.length && <p className="muted">{t('Create warranty sets in Settings.')}</p>}
    </div>
  );
}

/** Warranty card on quotation and invoice pages. */
export function WarrantyInfo({ warranty, terms }: { warranty: DocumentWarranty | null; terms: { thai: string; english: string } }) {
  // Old free-text warranty shows only on documents issued before warranty sets.
  const hasTerms = !warranty && !!(terms.thai.trim() || terms.english.trim());
  if (!warranty && !hasTerms) return null;
  return (
    <section className="payment-card warranty-card" aria-label={t('Warranty terms')}>
      <h3>{t('Warranty terms')}</h3>
      {warranty && <WarrantyTable warranty={warranty} />}
      {hasTerms && (
        <div className="payment-card-terms">
          {terms.thai.trim() && <p lang="th">{terms.thai}</p>}
          {terms.english.trim() && <p lang="en">{terms.english}</p>}
        </div>
      )}
    </section>
  );
}
