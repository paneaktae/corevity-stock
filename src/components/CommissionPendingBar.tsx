import { Link } from 'react-router-dom';
import { HandCoins } from 'lucide-react';
import { pendingCommissions, type CommissionListItem } from '../../shared/commission';
import { getLanguage, t } from '../i18n';

/** Alert bar: commissions of delivered, paid orders that have not been received yet. */
export function CommissionPendingBar({ notes }: { notes: CommissionListItem[] }) {
  const { count, total, oldestDays } = pendingCommissions(notes);
  if (!count) return null;
  const amount = new Intl.NumberFormat(getLanguage() === 'th' ? 'th-TH' : 'en-TH', { style: 'currency', currency: 'THB' }).format(total);
  return (
    <Link className="attention attention-danger" to="/commissions?status=PENDING">
      <HandCoins size={21} />
      <span>
        <strong>{t('Commission not received')}: {count} {t('documents')} · {amount}</strong>
        <small>{t('Longest wait')} {oldestDays} {t('days since paid and delivered')}</small>
      </span>
    </Link>
  );
}
