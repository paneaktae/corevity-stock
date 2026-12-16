import { bankLogoPath, findThaiBank } from '../../shared/thai-banks';

/** Round bank logo, or a badge in the bank's colour with its short code. */
export function BankIcon({ name, size = 34 }: { name: string; size?: number }) {
  const logo = bankLogoPath(name);
  if (logo)
    return <img className="bank-icon" src={logo} alt="" width={size} height={size} style={{ width: size, height: size }} />;
  const bank = findThaiBank(name);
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
