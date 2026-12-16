import { describe, expect, it } from 'vitest';
import { bankNameFor, findThaiBank, thaiBanks } from '../shared/thai-banks';

describe('Thai banks', () => {
  it('has unique codes and names', () => {
    expect(new Set(thaiBanks.map((bank) => bank.code)).size).toBe(thaiBanks.length);
    expect(new Set(thaiBanks.map((bank) => bank.nameTh)).size).toBe(thaiBanks.length);
  });
  it('recognises the bank from free text', () => {
    expect(findThaiBank('KBank')?.code).toBe('KBANK');
    expect(findThaiBank('ธนาคารไทยพาณิชย์')?.code).toBe('SCB');
    expect(findThaiBank('KASIKORNBANK: KBANK')?.code).toBe('KBANK');
    expect(findThaiBank('ธนาคารอะไรสักแห่ง')).toBeUndefined();
    for (const bank of thaiBanks) expect(findThaiBank(bank.nameTh)?.code).toBe(bank.code);
  });
  it('prints a listed bank in the document language and keeps typed names', () => {
    expect(bankNameFor('ธนาคารกสิกรไทย', 'en')).toBe('Kasikornbank');
    expect(bankNameFor('ธนาคารกสิกรไทย', 'th')).toBe('ธนาคารกสิกรไทย');
    expect(bankNameFor('My Bank', 'en')).toBe('My Bank');
  });
});
