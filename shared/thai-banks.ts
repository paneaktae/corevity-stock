/** Banks operating in Thailand (commercial banks and state specialised banks). */
export type ThaiBank = { code: string; nameTh: string; nameEn: string; color: string; aliases?: string[] };

export const thaiBanks: ThaiBank[] = [
  { code: 'KBANK', nameTh: 'ธนาคารกสิกรไทย', nameEn: 'Kasikornbank', color: '#138f2d', aliases: ['กสิกร', 'kasikorn'] },
  { code: 'SCB', nameTh: 'ธนาคารไทยพาณิชย์', nameEn: 'Siam Commercial Bank', color: '#4e2e7f', aliases: ['ไทยพาณิชย์'] },
  { code: 'BBL', nameTh: 'ธนาคารกรุงเทพ', nameEn: 'Bangkok Bank', color: '#1e4598', aliases: ['กรุงเทพ'] },
  { code: 'KTB', nameTh: 'ธนาคารกรุงไทย', nameEn: 'Krungthai Bank', color: '#1ba5e1', aliases: ['กรุงไทย', 'krung thai'] },
  { code: 'BAY', nameTh: 'ธนาคารกรุงศรีอยุธยา', nameEn: 'Bank of Ayudhya (Krungsri)', color: '#c9a20b', aliases: ['กรุงศรี', 'krungsri', 'ayudhya'] },
  { code: 'TTB', nameTh: 'ธนาคารทหารไทยธนชาต', nameEn: 'TMBThanachart Bank (ttb)', color: '#0050f0', aliases: ['ทหารไทย', 'ธนชาต', 'thanachart', 'tmb'] },
  { code: 'KKP', nameTh: 'ธนาคารเกียรตินาคินภัทร', nameEn: 'Kiatnakin Phatra Bank', color: '#4b4584', aliases: ['เกียรตินาคิน', 'kiatnakin'] },
  { code: 'CIMB', nameTh: 'ธนาคารซีไอเอ็มบี ไทย', nameEn: 'CIMB Thai Bank', color: '#7e2f36', aliases: ['ซีไอเอ็มบี', 'cimb'] },
  { code: 'TISCO', nameTh: 'ธนาคารทิสโก้', nameEn: 'TISCO Bank', color: '#12549f', aliases: ['ทิสโก้'] },
  { code: 'UOB', nameTh: 'ธนาคารยูโอบี', nameEn: 'UOB (Thai)', color: '#0b3979', aliases: ['ยูโอบี'] },
  { code: 'LHB', nameTh: 'ธนาคารแลนด์ แอนด์ เฮ้าส์', nameEn: 'Land and Houses Bank', color: '#6d6e71', aliases: ['แลนด์', 'lh bank', 'land and houses'] },
  { code: 'TCRB', nameTh: 'ธนาคารไทยเครดิต', nameEn: 'Thai Credit Bank', color: '#f47a20', aliases: ['ไทยเครดิต', 'thai credit'] },
  { code: 'ICBC', nameTh: 'ธนาคารไอซีบีซี (ไทย)', nameEn: 'ICBC (Thai)', color: '#c50f1c', aliases: ['ไอซีบีซี'] },
  { code: 'BOC', nameTh: 'ธนาคารแห่งประเทศจีน (ไทย)', nameEn: 'Bank of China (Thai)', color: '#a71e32', aliases: ['แห่งประเทศจีน', 'bank of china'] },
  { code: 'SCBT', nameTh: 'ธนาคารสแตนดาร์ดชาร์เตอร์ด (ไทย)', nameEn: 'Standard Chartered Bank (Thai)', color: '#0f7ea8', aliases: ['สแตนดาร์ด', 'standard chartered'] },
  { code: 'CITI', nameTh: 'ธนาคารซิตี้แบงก์', nameEn: 'Citibank', color: '#1583c7', aliases: ['ซิตี้แบงก์', 'citibank'] },
  { code: 'HSBC', nameTh: 'ธนาคารเอชเอสบีซี', nameEn: 'HSBC', color: '#db0011', aliases: ['เอชเอสบีซี'] },
  { code: 'DB', nameTh: 'ธนาคารดอยซ์แบงก์', nameEn: 'Deutsche Bank', color: '#0018a8', aliases: ['ดอยซ์', 'deutsche'] },
  { code: 'SMBC', nameTh: 'ธนาคารซูมิโตโม มิตซุย', nameEn: 'Sumitomo Mitsui Banking Corporation', color: '#004831', aliases: ['ซูมิโตโม', 'sumitomo'] },
  { code: 'MIZUHO', nameTh: 'ธนาคารมิซูโฮ', nameEn: 'Mizuho Bank', color: '#000e78', aliases: ['มิซูโฮ', 'mizuho'] },
  { code: 'GSB', nameTh: 'ธนาคารออมสิน', nameEn: 'Government Savings Bank', color: '#eb198d', aliases: ['ออมสิน', 'government savings'] },
  { code: 'BAAC', nameTh: 'ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร (ธ.ก.ส.)', nameEn: 'Bank for Agriculture and Agricultural Cooperatives (BAAC)', color: '#4b9b1d', aliases: ['ธ.ก.ส', 'ธกส', 'เกษตร'] },
  { code: 'GHB', nameTh: 'ธนาคารอาคารสงเคราะห์', nameEn: 'Government Housing Bank', color: '#f57d23', aliases: ['อาคารสงเคราะห์', 'ธอส', 'government housing'] },
  { code: 'EXIM', nameTh: 'ธนาคารเพื่อการส่งออกและนำเข้าแห่งประเทศไทย', nameEn: 'Export-Import Bank of Thailand', color: '#1d4b9b', aliases: ['ส่งออกและนำเข้า', 'exim'] },
  { code: 'SME', nameTh: 'ธนาคารพัฒนาวิสาหกิจขนาดกลางและขนาดย่อมแห่งประเทศไทย (SME D Bank)', nameEn: 'SME D Bank', color: '#00529b', aliases: ['วิสาหกิจขนาดกลาง', 'sme d bank'] },
  { code: 'IBANK', nameTh: 'ธนาคารอิสลามแห่งประเทศไทย', nameEn: 'Islamic Bank of Thailand', color: '#184615', aliases: ['อิสลาม', 'islamic', 'ibank'] },
];

/** Finds the bank meant by free text such as "KBank", "กสิกรไทย" or "Kasikornbank". */
export function findThaiBank(text: string): ThaiBank | undefined {
  const value = text.trim().toLowerCase();
  if (!value) return undefined;
  const exact = thaiBanks.find(
    (bank) => [bank.code, bank.nameTh, bank.nameEn].some((name) => name.toLowerCase() === value),
  );
  if (exact) return exact;
  // Longer names first, so "ไทยพาณิชย์" is not read as another "ไทย…" bank.
  return thaiBanks.find((bank) => (bank.aliases ?? []).some((alias) => value.includes(alias.toLowerCase())));
}

/** A listed bank prints in the document's language; anything typed by hand prints as typed. */
export function bankNameFor(name: string, language: 'th' | 'en') {
  const bank = thaiBanks.find((entry) => entry.nameTh === name || entry.nameEn === name);
  return bank ? (language === 'en' ? bank.nameEn : bank.nameTh) : name;
}

/** Banks with a logo in public/bank-logos. */
const logoCodes = new Set([
  'BAAC', 'BAY', 'BBL', 'CIMB', 'CITI', 'GHB', 'GSB', 'HSBC', 'IBANK', 'ICBC',
  'KBANK', 'KKP', 'KTB', 'LHB', 'SCB', 'TCRB', 'TISCO', 'TTB', 'UOB',
]);
export function bankLogoPath(name: string): string | null {
  const bank = findThaiBank(name);
  return bank && logoCodes.has(bank.code) ? `/bank-logos/${bank.code}.png` : null;
}
