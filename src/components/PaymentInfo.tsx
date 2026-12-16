import { bankNameFor } from '../../shared/thai-banks';
import type { QuotationCompanySnapshot } from '../../shared/quotations';
import { getLanguage, t } from '../i18n';
import { BankIcon } from './BankIcon';

/** The bank account chosen for a quotation or invoice. */
export function PaymentInfo({ company }: { company: QuotationCompanySnapshot }) {
  const language = getLanguage() === 'en' ? 'en' : 'th';
  const accountName = (language === 'en' && company.bankDetailsEn) || company.bankDetails || company.bankDetailsEn;
  const bankName = bankNameFor(company.bankName ?? '', language);
  if (!accountName && !company.bankAccountNumber)
    return <p className="muted">{t('Add the bank account in Settings.')}</p>;
  return (
    <section className="payment-card" aria-label={t('Payment information')}>
      <h3>{t('Payment information')}</h3>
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
    </section>
  );
}
