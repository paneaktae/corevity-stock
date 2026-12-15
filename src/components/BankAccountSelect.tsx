import { useData } from '../lib';
import { t } from '../i18n';
import { Field } from './ui';
import type { BankAccount } from '../../shared/bank-accounts';

export const bankAccountLabel = (account: Pick<BankAccount, 'bankName' | 'accountName' | 'accountNumber'>) =>
  [account.bankName, account.accountName, account.accountNumber].filter(Boolean).join(' · ');

/** Picks one saved bank account; nothing chosen means the default account. */
export function BankAccountSelect({
  value,
  onChange,
  label = 'Bank account',
}: {
  value: string | null;
  onChange: (accountId: string) => void;
  label?: string;
}) {
  const { data } = useData<BankAccount[]>('/bank-accounts');
  if (!data) return null;
  const defaultId = data.find((account) => account.isDefault)?.id ?? '';
  const selected = value ?? defaultId;
  // A turned-off account stays listed only while a document still uses it.
  const choices = data.filter((account) => account.active || account.id === selected);
  if (!choices.length)
    return <p className="muted">{t('Add the bank account in Settings.')}</p>;
  return (
    <Field label={t(label)}>
      <select value={selected} onChange={(e) => onChange(e.target.value)}>
        {choices.map((account) => (
          <option key={account.id} value={account.id}>
            {bankAccountLabel(account)}
            {account.isDefault ? ` (${t('Default')})` : ''}
            {account.active ? '' : ` (${t('Off')})`}
          </option>
        ))}
      </select>
    </Field>
  );
}
