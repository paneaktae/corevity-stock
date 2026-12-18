import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { t } from '../i18n';
import { ErrorBox, Field } from './ui';
import { fromMinor, toMinor } from '../../shared/quotation-money';

export type DepositInput = { amount: number; receivedDate: string; note: string };

/**
 * Asks how much was received. The first deposit marks the invoice "deposit complete";
 * when `received` is above zero it adds a further installment, with its date and a note.
 */
export function DepositDialog({
  currency,
  netPayable,
  initialAmount,
  received = 0,
  edit,
  today = '',
  customer,
  products,
  onConfirm,
  onClose,
}: {
  currency: string;
  netPayable: number;
  initialAmount: number;
  /** Deposits already recorded; makes this an additional installment. */
  received?: number;
  /** Correcting a recorded deposit; `received` then counts only the other deposits. */
  edit?: { amount: number; receivedDate: string; note: string };
  /** Default date received (YYYY-MM-DD). */
  today?: string;
  customer: string;
  products: string[];
  onConfirm: (input: DepositInput) => Promise<void>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const additional = received > 0 || !!edit;
  const [text, setText] = useState(edit ? String(edit.amount) : !additional && initialAmount > 0 ? String(initialAmount) : '');
  const [receivedDate, setReceivedDate] = useState(edit?.receivedDate ?? today);
  const [note, setNote] = useState(edit?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  const amount = Number(text);
  const outstanding = fromMinor(Math.max(0, toMinor(netPayable) - toMinor(received)));
  const valid = Number.isFinite(amount) && amount > 0 && toMinor(amount) <= toMinor(outstanding) && (!additional || !!receivedDate);
  const remaining = fromMinor(Math.max(0, toMinor(outstanding) - (valid ? toMinor(amount) : 0)));
  const money = (value: number) => new Intl.NumberFormat('th-TH', { style: 'currency', currency }).format(value);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError('');
    try {
      await onConfirm({ amount, receivedDate, note: note.trim() });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <dialog ref={dialog} className="bank-account-dialog deposit-dialog" aria-labelledby="deposit-dialog-title" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}>
      <form onSubmit={(e) => void submit(e)}>
        <header>
          <h3 id="deposit-dialog-title">{edit ? t('Edit deposit') : additional ? t('Add a deposit') : t('Record the deposit')}</h3>
          <button type="button" aria-label={t('Close')} disabled={busy} onClick={onClose}><X size={18} /></button>
        </header>
        {error && <ErrorBox message={error} />}
        <div className="deposit-line"><span>{t('Net payable')}</span><strong>{money(netPayable)}</strong></div>
        {received > 0 && <div className="deposit-line"><span>{edit ? t('Other deposits') : t('Deposits received so far')}</span><strong>{money(received)}</strong></div>}
        <Field label={`${t('Deposit received')} (${currency})`}>
          <input autoFocus required type="number" inputMode="decimal" min="0.01" step="0.01" max={outstanding} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        {additional && <>
          <Field label={t('Date received')}><input required type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} /></Field>
          <Field label={t('Note')}><input maxLength={500} placeholder={t('e.g. installment 2, bank transfer')} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </>}
        {text !== '' && !valid && <p className="warning">{additional ? t('Enter an amount above zero and not more than the balance due.') : t('Enter an amount above zero and not more than the net payable.')}</p>}
        <div className="deposit-line deposit-remaining"><span>{t('Balance due')}</span><strong>{money(remaining)}</strong></div>
        {products.length > 0 && (
          <div className="deposit-products">
            <p>{t('These products will be reserved for')} {customer}</p>
            <ul>{products.map((product) => <li key={product}>{product}</li>)}</ul>
          </div>
        )}
        <footer>
          <button type="button" disabled={busy} onClick={onClose}>{t('Cancel')}</button>
          <button type="submit" className="primary" disabled={busy || !valid}>{busy ? t('Saving…') : (additional ? t('Save deposit') : t('Confirm deposit'))}</button>
        </footer>
      </form>
    </dialog>
  );
}
