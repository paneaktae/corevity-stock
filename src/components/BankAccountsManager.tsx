import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { BankIcon } from './BankIcon';
import { BankNameInput } from './BankNameInput';
import { findThaiBank } from '../../shared/thai-banks';
import { api, useData } from '../lib';
import { t } from '../i18n';
import { ErrorBox, Field, Loading } from './ui';
import { bankAccountLabel } from './BankAccountSelect';
import type { BankAccount, BankAccountInput } from '../../shared/bank-accounts';

const blank: BankAccountInput = {
  bankName: '',
  accountName: '',
  accountNameEn: '',
  accountNumber: '',
  swiftCode: '',
  isDefault: false,
  active: true,
};
const toInput = (account: BankAccount): BankAccountInput => ({
  bankName: account.bankName,
  accountName: account.accountName,
  accountNameEn: account.accountNameEn,
  accountNumber: account.accountNumber,
  swiftCode: account.swiftCode,
  isDefault: account.isDefault,
  active: account.active,
});

/** Settings list of the company's bank accounts, chosen per quotation and invoice. */
export function BankAccountsManager() {
  const { data, error: loadError, reload } = useData<BankAccount[]>('/bank-accounts');
  const [editing, setEditing] = useState<{ id: string | null; form: BankAccountInput } | null>(null);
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
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const ok = await run(() =>
      api(editing.id ? `/bank-accounts/${editing.id}` : '/bank-accounts', {
        method: editing.id ? 'PATCH' : 'POST',
        body: JSON.stringify(editing.form),
      }),
    );
    if (ok) setEditing(null);
  }
  const patch = (account: BankAccount, change: Partial<BankAccountInput>) =>
    run(() =>
      api(`/bank-accounts/${account.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...toInput(account), ...change }),
      }),
    );
  const update = (key: keyof BankAccountInput, value: string) =>
    setEditing((current) => (current ? { ...current, form: { ...current.form, [key]: value } } : current));
  return (
    <section className="panel bank-accounts">
      <h2>{t('Bank accounts')}</h2>
      <p className="muted">
        {t('Choose one account on each invoice. A quotation shows an account only when "Show bank account" is on.')}
      </p>
      {error && !editing && <ErrorBox message={error} />}
      {data.length === 0 && <p className="muted">{t('No bank accounts yet.')}</p>}
      <ul className="bank-account-list">
        {data.map((account) => (
          <li key={account.id} className={account.isDefault ? 'bank-account-default' : account.active ? '' : 'bank-account-off'}>
            <BankIcon name={account.bankName || account.accountName} size={44} />
            <div className="bank-account-info">
              {account.isDefault && (
                <span className="bank-account-badge">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  {t('Default bank account')}
                </span>
              )}
              <strong>{bankAccountLabel(account) || t('Bank account')}</strong>
              {account.accountNameEn && <small>{account.accountNameEn}</small>}
              {account.swiftCode && <small>SWIFT: {account.swiftCode}</small>}
              <small>
                {!account.active && <span className="bank-account-tag">{t('Off')}</span>}
                {account.usageCount > 0 && `${account.usageCount} ${t('documents')}`}
              </small>
            </div>
            <div className="bank-account-actions">
              <button type="button" disabled={busy} onClick={() => { setError(''); const bank = findThaiBank(account.bankName); setEditing({ id: account.id, form: { ...toInput(account), bankName: bank && account.bankName.toUpperCase() === bank.code ? bank.nameTh : account.bankName } }); }}>
                {t('Edit')}
              </button>
              {!account.isDefault && account.active && (
                <button type="button" disabled={busy} onClick={() => void patch(account, { isDefault: true })}>
                  {t('Make default')}
                </button>
              )}
              {!account.isDefault && (
                <button type="button" disabled={busy} onClick={() => void patch(account, { active: !account.active })}>
                  {account.active ? t('Turn off') : t('Turn on')}
                </button>
              )}
              {account.usageCount === 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`${bankAccountLabel(account)}\n\n${t('Delete this bank account? This cannot be undone.')}`))
                      void run(() => api(`/bank-accounts/${account.id}`, { method: 'DELETE' }));
                  }}
                >
                  {t('Delete')}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <button type="button" disabled={busy} onClick={() => { setError(''); setEditing({ id: null, form: blank }); }}>
        {t('Add bank account')}
      </button>
      {editing && (
        <dialog ref={dialog} className="bank-account-dialog" aria-labelledby="bank-account-dialog-title" onCancel={(e) => { e.preventDefault(); if (!busy) setEditing(null); }}>
          <form onSubmit={(e) => void save(e)}>
            <header>
              <h3 id="bank-account-dialog-title">{t(editing.id ? 'Edit bank account' : 'Add bank account')}</h3>
              <button type="button" aria-label={t('Close')} disabled={busy} onClick={() => setEditing(null)}><X size={18} /></button>
            </header>
            {error && <ErrorBox message={error} />}
            <div className="bank-account-field">
              <span>{t('Bank name')}</span>
              <BankNameInput value={editing.form.bankName} onChange={(value) => update('bankName', value)} />
            </div>
            <Field label={t('Bank account number')}>
              <input inputMode="numeric" required placeholder="123-4-56789-0" value={editing.form.accountNumber} onChange={(e) => update('accountNumber', e.target.value)} />
            </Field>
            <Field label={t('SWIFT code')}>
              <input autoCapitalize="characters" maxLength={14} placeholder={t('8 or 11 characters, if any')} value={editing.form.swiftCode} onChange={(e) => update('swiftCode', e.target.value.toUpperCase())} />
            </Field>
            <Field label={`${t('Bank account name')} (ไทย)`}>
              <input required value={editing.form.accountName} onChange={(e) => update('accountName', e.target.value)} />
            </Field>
            <Field label={`${t('Bank account name')} (English)`}>
              <input value={editing.form.accountNameEn} onChange={(e) => update('accountNameEn', e.target.value)} />
            </Field>
            <label className="quotation-check">
              <input
                type="checkbox"
                checked={editing.form.isDefault}
                onChange={(e) => setEditing({ ...editing, form: { ...editing.form, isDefault: e.target.checked, active: e.target.checked ? true : editing.form.active } })}
              />
              {t('Default account')}
            </label>
            <footer>
              <button type="button" disabled={busy} onClick={() => setEditing(null)}>{t('Cancel')}</button>
              <button type="submit" className="primary" disabled={busy}>{busy ? t('Saving…') : t('Save bank account')}</button>
            </footer>
          </form>
        </dialog>
      )}
    </section>
  );
}
