import { useState, type MouseEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { thaiBanks } from '../../shared/thai-banks';
import { getLanguage, t } from '../i18n';
import { BankIcon } from './BankIcon';

/** Pick a Thai bank from the list, or type any other name. */
export function BankNameInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  // Filter only by what the user has typed since opening, so the arrow shows every bank.
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const matches = thaiBanks.filter(
    (bank) => !needle || [bank.code, bank.nameTh, bank.nameEn, ...(bank.aliases ?? [])].some((name) => name.toLowerCase().includes(needle)),
  );
  // Safari does not focus a button on click: without this the input loses focus
  // first, the list closes, and the click never reaches the bank.
  const keepFocus = (e: MouseEvent) => e.preventDefault();
  return (
    <div className="bank-name-input" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <BankIcon name={value} />
      <input
        role="combobox"
        aria-label={t('Bank name')}
        aria-expanded={open}
        aria-controls="bank-name-options"
        autoComplete="off"
        value={value}
        placeholder={t('Choose or type a bank name')}
        onFocus={() => { setQuery(''); setOpen(true); }}
        onChange={(e) => { onChange(e.target.value); setQuery(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
          if (e.key === 'Enter') { e.preventDefault(); setOpen(false); }
        }}
      />
      <button type="button" tabIndex={-1} aria-label={t('Show all banks')} onMouseDown={keepFocus} onClick={() => { setQuery(''); setOpen((current) => !current); }}>
        <ChevronDown size={16} />
      </button>
      {open && matches.length > 0 && (
        <ul id="bank-name-options" role="listbox" onMouseDown={keepFocus}>
          {matches.map((bank) => {
            const name = bank.nameTh;
            return (
              <li key={bank.code} role="option" aria-selected={value === name}>
                <button type="button" onClick={() => { onChange(name); setOpen(false); }}>
                  <BankIcon name={bank.code} size={28} />
                  <span>
                    {getLanguage() === 'en' ? bank.nameEn : bank.nameTh}
                    <small>{getLanguage() === 'en' ? bank.nameTh : bank.nameEn}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
