import { findThaiBank } from '../../shared/thai-banks';

/** Banks with a logo in public/bank-logos; the others show their short code. */
const logos = new Set([
  'BAAC', 'BAY', 'BBL', 'CIMB', 'CITI', 'GHB', 'GSB', 'HSBC', 'IBANK', 'ICBC',
  'KBANK', 'KKP', 'KTB', 'LHB', 'SCB', 'TCRB', 'TISCO', 'TTB', 'UOB',
]);

/** Round bank logo, or a badge in the bank's colour with its short code. */
export function BankIcon({ name, size = 34 }: { name: string; size?: number }) {
  const bank = findThaiBank(name);
  if (bank && logos.has(bank.code))
    return <img className="bank-icon" src={`/bank-logos/${bank.code}.png`} alt="" width={size} height={size} style={{ width: size, height: size }} />;
  const label = bank ? bank.code.slice(0, 5) : '฿';
  return (
    <span
      className="bank-icon"
      aria-hidden="true"
      style={{ width: size, height: size, background: bank?.color ?? '#8a96a8', fontSize: size * (label.length > 3 ? 0.24 : 0.32) }}
    >
      {label}
    </span>
  );
}
