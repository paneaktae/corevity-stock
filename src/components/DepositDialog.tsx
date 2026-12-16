import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { t } from '../i18n';
import { ErrorBox, Field } from './ui';
import { fromMinor, toMinor } from '../../shared/quotation-money';

/** Asks how much was received before an invoice is marked "deposit complete". */
export function DepositDialog({
  currency,
  netPayable,
  initialAmount,
  customer,
  products,
  onConfirm,
  onClose,
}: {
  currency: string;
  netPayable: number;
  initialAmount: number;
  customer: string;
  products: string[];
  onConfirm: (amount: number) => Promise<void>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(initialAmount > 0 ? String(initialAmount) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  const amount = Number(text);
  const valid = Number.isFinite(amount) && amount > 0 && amount <= netPayable;
  const remaining = fromMinor(Math.max(0, toMinor(netPayable) - (valid ? toMinor(amount) : 0)));
  const money = (value: number) => new Intl.NumberFormat('th-TH', { style: 'currency', currency }).format(value);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError('');
    try {
      await onConfirm(amount);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <dialog ref={dialog} className="bank-account-dialog deposit-dialog" aria-labelledby="deposit-dialog-title" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}>
      <form onSubmit={(e) => void submit(e)}>
        <header>
          <h3 id="deposit-dialog-title">{t('Record the deposit')}</h3>
          <button type="button" aria-label={t('Close')} disabled={busy} onClick={onClose}><X size={18} /></button>
        </header>
        {error && <ErrorBox message={error} />}
        <div className="deposit-line"><span>{t('Net payable')}</span><strong>{money(netPayable)}</strong></div>
        <Field label={`${t('Deposit received')} (${currency})`}>
          <input autoFocus required type="number" inputMode="decimal" min="0.01" step="0.01" max={netPayable} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        {text !== '' && !valid && <p className="warning">{t('Enter an amount above zero and not more than the net payable.')}</p>}
        <div className="deposit-line deposit-remaining"><span>{t('Balance due')}</span><strong>{money(remaining)}</strong></div>
        {products.length > 0 && (
          <div className="deposit-products">
            <p>{t('These products will be reserved for')} {customer}</p>
            <ul>{products.map((product) => <li key={product}>{product}</li>)}</ul>
          </div>
        )}
        <footer>
          <button type="button" disabled={busy} onClick={onClose}>{t('Cancel')}</button>
          <button type="submit" className="primary" disabled={busy || !valid}>{busy ? t('Saving…') : t('Confirm deposit')}</button>
        </footer>
      </form>
    </dialog>
  );
}
