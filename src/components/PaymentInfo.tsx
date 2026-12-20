import { bankNameFor } from '../../shared/thai-banks';
import type { QuotationCompanySnapshot } from '../../shared/quotations';
import { getLanguage, t } from '../i18n';
import { BankIcon } from './BankIcon';

/** Payment terms together with the bank account chosen for a quotation or invoice. */
export function PaymentInfo({
  company,
  showBank = true,
  terms,
  depositPercent,
}: {
  company: QuotationCompanySnapshot;
  showBank?: boolean;
  terms: { thai: string; english: string };
  /** Deposit percentage asked for on a quotation (the amount is shown with the totals). */
  depositPercent?: number;
}) {
  const language = getLanguage() === 'en' ? 'en' : 'th';
  const accountName = (language === 'en' && company.bankDetailsEn) || company.bankDetails || company.bankDetailsEn;
  const bankName = bankNameFor(company.bankName ?? '', language);
  const hasBank = !!(accountName || company.bankAccountNumber);
  const hasDeposit = !!depositPercent && depositPercent > 0;
  const hasTerms = !!(terms.thai.trim() || terms.english.trim()) || hasDeposit;
  if (!showBank && !hasTerms) return null;
  return (
    <section className="payment-card" aria-label={t('Payment information')}>
      <h3>{t('Payment information')}</h3>
      {showBank && !hasBank && <p className="payment-card-terms muted">{t('Add the bank account in Settings.')}</p>}
      {showBank && hasBank && (
        <div className="payment-card-body">
          <BankIcon name={company.bankName || accountName || ''} size={40} />
          <div>
            {bankName && <strong>{bankName}</strong>}
            {company.bankAccountNumber && <span className="payment-card-number">{company.bankAccountNumber}</span>}
          </div>
          <dl>
            <dt>{t('Bank account name')}</dt>
            <dd>{accountName}</dd>
            {company.swiftCode && <><dt>{t('SWIFT code')}</dt><dd>{company.swiftCode}</dd></>}
          </dl>
        </div>
      )}
      {hasTerms && (
        <div className="payment-card-terms">
          <strong>{t('Payment terms')}</strong>
          {terms.thai.trim() && <p lang="th">{terms.thai}</p>}
          {terms.english.trim() && <p lang="en">{terms.english}</p>}
          {hasDeposit && <p className="payment-card-deposit">{t('Deposit due')} ({depositPercent}%)</p>}
        </div>
      )}
    </section>
  );
}
