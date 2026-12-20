import { describe, expect, it } from 'vitest';
import { quotationPrintHtml, type PrintableDocument } from '../src/quotationPrint';
import { translate } from '../src/i18n';
import { englishTerm } from '../shared/quotations';

const doc = {
  quotationNumber: 'INV-2026-0001',
  issueDate: '2026-11-22',
  validUntil: '2026-11-29',
  currency: 'THB',
  customer: { name: 'Customer', companyName: '', contactName: '', phone: '', email: '', billingAddress: '' },
  company: {
    companyNameTh: 'คอร์วิตี้', companyNameEn: 'Corevity Used Gym Equipment', address: '', phone: '', email: '',
    taxId: '', lineUrl: '', facebookUrl: '', whatsappNumber: '', instagramUrl: '', bankDetails: '', paymentTerms: '', deliveryTerms: '', warrantyTerms: '',
    paymentTermsEn: '', deliveryTermsEn: '', warrantyTermsEn: '', bankDetailsEn: '', bankAccountNumber: '',
    defaultVatRate: 7, logoAvailable: false,
  },
  salesContactName: 'Sales',
  items: [{ id: 'i1', productName: 'Hammer Strength Plate Loaded', specification: 'DY Row', sku: 'SKU-1', description: '', showDescription: true, productStatus: 'RESERVED', quantity: 1, unitPrice: 1000, discount: 0, lineTotal: 1000 }],
  subtotal: 1000, discount: 0, deliveryFee: 0, installationFee: 0, otherCharges: 0,
  vatEnabled: false, vatRate: 7, vatAmount: 0, grandTotal: 1000, beforeTax: 1000, whtEnabled: false, whtRate: 3, whtAmount: 0, netPayable: 1000, warranty: null,
  paymentTerms: '', deliveryTerms: '', warrantyTerms: '', notes: '',
  paymentTermsEn: '', deliveryTermsEn: '', warrantyTermsEn: '',
} satisfies PrintableDocument;

describe('invoice print layout', () => {
  it('prints invoice title, due date, quotation reference, deposit and balance', () => {
    const html = quotationPrintHtml(doc, {}, { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' }, 'en', (v) => v, {
      title: 'Invoice',
      englishTitle: 'INVOICE',
      secondDateLabel: 'Due date',
      reference: ['Quotation reference', 'QT-2026-0003'],
      afterTotal: [['Deposit', 300], ['Balance due', 700]],
      hideStockNotes: true,
    });
    expect(html).toContain('<h2>Invoice</h2>');
    expect(html).toContain('<dt>Due date</dt>');
    expect(html).not.toContain('Valid until');
    expect(html).toContain('<dt>Quotation reference</dt><dd>QT-2026-0003</dd>');
    expect(html).toMatch(/Deposit<\/span><span>THB\s300\.00/);
    expect(html).toMatch(/Balance due<\/span><span>THB\s700\.00/);
    expect(html).toContain('Hammer Strength Plate Loaded DY Row');
    expect(html).not.toContain('This product is reserved.');
  });

  it('keeps the quotation layout by default', () => {
    const html = quotationPrintHtml(doc, {}, { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' }, 'th', (v) => v);
    expect(html).toContain('<h2>Quotation</h2><p>QUOTATION</p>');
    expect(html).toContain('<dt>Valid until</dt>');
    expect(html).not.toContain('Balance due');
  });

  it('prints withholding tax and the net payable only when enabled', () => {
    const fonts = { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' };
    const plain = quotationPrintHtml(doc, {}, fonts, 'en', (v) => translate(v, 'en'));
    expect(plain).not.toContain('Withholding tax');
    const withWht = { ...doc, whtEnabled: true, whtRate: 3, whtAmount: 30, netPayable: 970 };
    const html = quotationPrintHtml(withWht, {}, fonts, 'en', (v) => translate(v, 'en'));
    expect(html).toContain('Withholding tax (3% of delivery and installation)');
    expect(html).toMatch(/-THB\s30\.00/);
    expect(html).toContain('Net payable');
    expect(quotationPrintHtml(withWht, {}, fonts, 'th', (v) => translate(v, 'th'))).toContain('หัก ณ ที่จ่าย (3% ของค่าจัดส่งและติดตั้ง)');
  });

  it('prints the bank account on a quotation only when asked, and labels the discount Special discount', () => {
    const fonts = { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' };
    const withBank = { ...doc, discount: 100, company: { ...doc.company, bankDetails: 'กสิกรไทย บจก. คอร์วิตี้', bankDetailsEn: 'Kasikornbank, Corevity Co., Ltd.', bankAccountNumber: '123-4-56789-0' } };
    const plain = quotationPrintHtml(withBank, {}, fonts, 'en', (v) => translate(v, 'en'));
    expect(plain).not.toContain('123-4-56789-0');
    expect(plain).toContain('Special discount');
    expect(plain).not.toContain('Quotation discount');
    const shown = quotationPrintHtml(withBank, {}, fonts, 'en', (v) => translate(v, 'en'), { title: 'Quotation', englishTitle: 'QUOTATION', secondDateLabel: 'Valid until', showBankAccount: true });
    expect(shown).toContain('<dt>Bank account name</dt><dd>Kasikornbank, Corevity Co., Ltd.</dd>');
    expect(shown).toContain('<div class="payment-number">123-4-56789-0</div>');
    expect(shown).not.toContain('class="payment-bank"');
    const named = quotationPrintHtml({ ...withBank, company: { ...withBank.company, bankName: 'Kasikornbank' } }, {}, fonts, 'en', (v) => translate(v, 'en'), { title: 'Quotation', englishTitle: 'QUOTATION', secondDateLabel: 'Valid until', showBankAccount: true });
    expect(named).toContain('<div class="payment-bank">Kasikornbank</div>');
    const swift = quotationPrintHtml({ ...withBank, company: { ...withBank.company, swiftCode: 'KASITHBK' } }, {}, fonts, 'en', (v) => translate(v, 'en'), { title: 'Quotation', englishTitle: 'QUOTATION', secondDateLabel: 'Valid until', showBankAccount: true });
    expect(swift).toContain('<dt>SWIFT code</dt><dd>KASITHBK</dd>');
    expect(quotationPrintHtml(withBank, {}, fonts, 'th', (v) => translate(v, 'th'))).toContain('ส่วนลดพิเศษ');
  });

  it('prints Thai or English regardless of the CRM language', () => {
    const options = {
      title: 'Invoice',
      englishTitle: 'INVOICE',
      secondDateLabel: 'Due date',
      reference: ['Quotation reference', 'QT-2026-0003'] as [string, string],
      afterTotal: [['Deposit', 300], ['Balance due', 700]] as [string, number][],
    };
    const fonts = { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' };
    const thai = quotationPrintHtml(doc, {}, fonts, 'th', (v) => translate(v, 'th'), options);
    expect(thai).toContain('<h2>ใบแจ้งหนี้</h2><p>INVOICE</p>');
    expect(thai).toContain('<dt>วันครบกำหนดชำระ</dt>');
    expect(thai).toContain('<h1>คอร์วิตี้</h1>');
    const english = quotationPrintHtml(doc, {}, fonts, 'en', (v) => translate(v, 'en'), options);
    expect(english).toContain('<h2>Invoice</h2>');
    expect(english).toContain('<h1>COREVITY</h1>');
    expect(english).not.toContain('วันครบกำหนดชำระ');
  });

  it('prints each term in the document language, falling back to the other one', () => {
    const fonts = { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' };
    const bilingual = {
      ...doc,
      paymentTerms: 'มัดจำ 30%',
      paymentTermsEn: '30% deposit',
      warrantyTerms: 'รับประกัน 6 เดือน',
      warrantyTermsEn: '',
      deliveryTerms: '',
      deliveryTermsEn: 'Delivery in 7 days',
      company: { ...doc.company, bankDetails: 'กสิกรไทย 123', bankDetailsEn: 'KBank 123' },
    };
    const thai = quotationPrintHtml(bilingual, {}, fonts, 'th', (v) => translate(v, 'th'));
    expect(thai).toContain('มัดจำ 30%');
    expect(thai).not.toContain('30% deposit');
    expect(thai).toContain('Delivery in 7 days');
    expect(thai).not.toContain('กสิกรไทย 123');
    const english = quotationPrintHtml(bilingual, {}, fonts, 'en', (v) => v);
    expect(english).toContain('30% deposit');
    expect(english).not.toContain('มัดจำ 30%');
    expect(english).toContain('รับประกัน 6 เดือน');
    expect(english).not.toContain('KBank 123');
    const invoiceLike = quotationPrintHtml({ ...bilingual, deliveryTerms: '', deliveryTermsEn: '' }, {}, fonts, 'en', (v) => v);
    expect(invoiceLike).not.toContain('Delivery terms');
  });

  it('prints the bank account name and number on invoices only', () => {
    const fonts = { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' };
    const withBank = {
      ...doc,
      company: { ...doc.company, bankDetails: 'บริษัท คอร์วิตี้ จำกัด', bankDetailsEn: 'Corevity Co., Ltd.', bankAccountNumber: '123-4-56789-0' },
    };
    const quotation = quotationPrintHtml(withBank, {}, fonts, 'th', (v) => translate(v, 'th'));
    expect(quotation).not.toContain('123-4-56789-0');
    expect(quotation).not.toContain('ชื่อบัญชีธนาคาร');
    const invoiceOptions = { title: 'Invoice', englishTitle: 'INVOICE', secondDateLabel: 'Due date', showBankAccount: true };
    const thai = quotationPrintHtml(withBank, {}, fonts, 'th', (v) => translate(v, 'th'), invoiceOptions);
    expect(thai).toContain('<dt>ชื่อบัญชีธนาคาร</dt><dd>บริษัท คอร์วิตี้ จำกัด</dd>');
    expect(thai).toContain('<div class="payment-number">123-4-56789-0</div>');
    const english = quotationPrintHtml(withBank, {}, fonts, 'en', (v) => v, invoiceOptions);
    expect(english).toContain('<dt>Bank account name</dt><dd>Corevity Co., Ltd.</dd>');
    expect(english).toContain('<div class="payment-number">123-4-56789-0</div>');
  });

  it('puts the payment terms in the payment box, with or without a bank account', () => {
    const fonts = { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' };
    const withTerms = { ...doc, paymentTerms: 'มัดจำ 50%', paymentTermsEn: '50% deposit', company: { ...doc.company, bankDetails: 'บริษัท', bankAccountNumber: '123-4-56789-0' } };
    const plain = quotationPrintHtml(withTerms, {}, fonts, 'en', (v) => v);
    expect(plain).toContain('<div class="payment-terms"><strong>Payment terms</strong><p>50% deposit</p></div>');
    expect(plain).not.toContain('123-4-56789-0');
    expect(plain.match(/50% deposit/g)).toHaveLength(1);
    const invoice = quotationPrintHtml(withTerms, {}, fonts, 'th', (v) => v, { title: 'Invoice', englishTitle: 'INVOICE', secondDateLabel: 'Due date', showBankAccount: true });
    expect(invoice.indexOf('123-4-56789-0')).toBeLessThan(invoice.indexOf('มัดจำ 50%'));
  });

  it('prints warranty items with their periods in the document language', () => {
    const fonts = { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' };
    const covered = { ...doc, warranty: { name: 'ลู่วิ่ง', exclusions: [{ text: 'การใช้งานผิดวิธี', textEn: 'Improper use' }], items: [{ name: 'โครงสร้างหลัก', duration: '1 ปี', nameEn: 'Main frame', durationEn: '1 year' }, { name: 'มอเตอร์', duration: '6 เดือน', nameEn: '', durationEn: '' }] } };
    const english = quotationPrintHtml(covered, {}, fonts, 'en', (v) => v);
    expect(english).toContain('<tr><td>Main frame</td><td>1 year</td></tr>');
    expect(english).toContain('<li>Improper use</li>');
    expect(english).toContain('<h3>Warranty terms</h3>');
    expect(english).toContain('<thead><tr><th>Details</th><th>Period</th></tr></thead>');
    expect(english).not.toContain('ลู่วิ่ง');
    expect(english).toContain('The company is not liable for damage caused by');
    expect(english).toContain('<tr><td>มอเตอร์</td><td>6 เดือน</td></tr>');
    expect(quotationPrintHtml(covered, {}, fonts, 'th', (v) => v)).toContain('<tr><td>โครงสร้างหลัก</td><td>1 ปี</td></tr>');
    expect(quotationPrintHtml(doc, {}, fonts, 'th', (v) => v)).not.toContain('class="warranty-list"');
  });

  it('drops the old free-text warranty once a warranty set is chosen', () => {
    const fonts = { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' };
    const old = { ...doc, warrantyTerms: 'ข้อความรับประกันเดิม' };
    expect(quotationPrintHtml(old, {}, fonts, 'th', (v) => v)).toContain('ข้อความรับประกันเดิม');
    const withSet = { ...old, warranty: { name: 'ชุดใหม่', exclusions: [], items: [{ name: 'มอเตอร์', duration: '6 เดือน', nameEn: '', durationEn: '' }] } };
    expect(quotationPrintHtml(withSet, {}, fonts, 'th', (v) => v)).not.toContain('ข้อความรับประกันเดิม');
  });

  it('uses the Settings English only while the Thai term is still the default', () => {
    expect(englishTerm('มัดจำ 50%', '', 'มัดจำ  50%', '50% deposit')).toBe('50% deposit');
    expect(englishTerm('มัดจำ 30%', '', 'มัดจำ 50%', '50% deposit')).toBe('');
    expect(englishTerm('มัดจำ 50%', 'Half up front', 'มัดจำ 50%', '50% deposit')).toBe('Half up front');
    expect(englishTerm('', '', '', 'x')).toBe('');
  });

  it('prints the two signature boxes only when asked', () => {
    const fonts = { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' };
    expect(quotationPrintHtml(doc, {}, fonts, 'th', (v) => translate(v, 'th'))).not.toContain('class="signatures"');
    const options = { title: 'Invoice', englishTitle: 'INVOICE', secondDateLabel: 'Due date', showSignature: true };
    const thai = quotationPrintHtml(doc, {}, fonts, 'th', (v) => translate(v, 'th'), options);
    expect(thai).toContain('<strong>ผู้สั่งซื้อ</strong>');
    expect(thai).toContain('<strong>ผู้ออกเอกสาร</strong>');
    const english = quotationPrintHtml(doc, {}, fonts, 'en', (v) => v, options);
    expect(english).toContain('<strong>Ordered by</strong>');
    expect(english).toContain('<strong>Issued by</strong>');
  });

  it('puts the creator name and signature in the issuer box only', () => {
    const fonts = { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' };
    const signed = { ...doc, issuer: { name: 'สมชาย ใจดี', signature: 'data:image/png;base64,AAAA' } };
    const options = { title: 'Invoice', englishTitle: 'INVOICE', secondDateLabel: 'Due date', showSignature: true };
    const html = quotationPrintHtml(signed, {}, fonts, 'th', (v) => translate(v, 'th'), options);
    expect(html.match(/data:image\/png;base64,AAAA/g)).toHaveLength(1);
    expect(html).toContain('(<span>สมชาย ใจดี</span>)');
    expect(html.indexOf('ผู้สั่งซื้อ')).toBeLessThan(html.indexOf('data:image/png;base64,AAAA'));
    expect(quotationPrintHtml(signed, {}, fonts, 'th', (v) => translate(v, 'th'))).not.toContain('data:image/png;base64,AAAA');
  });

  it('prints an item description only when it is shown', () => {
    const fonts = { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' };
    const options = { title: 'Invoice', englishTitle: 'INVOICE', secondDateLabel: 'Due date' };
    const html = (showDescription: boolean) =>
      quotationPrintHtml(
        { ...doc, items: [{ ...doc.items[0], description: 'Belt drive, 3 HP motor', showDescription }] },
        {},
        fonts,
        'en',
        (v) => v,
        options,
      );
    expect(html(true)).toContain('Belt drive, 3 HP motor');
    expect(html(false)).not.toContain('Belt drive, 3 HP motor');
  });

  it('prints the discount per unit and the deposit asked for on a quotation', () => {
    const fonts = { latinRegular: '', latinBold: '', thaiRegular: '', thaiBold: '' };
    const quote = {
      ...doc,
      items: [{ ...doc.items[0], quantity: 4, unitPrice: 1000, discount: 200, lineTotal: 3800 }],
      grandTotal: 3800, netPayable: 3800, depositPercent: 30, depositAmount: 1140,
    };
    const html = quotationPrintHtml(quote, {}, fonts, 'en', (v) => v, { title: 'Quotation', englishTitle: 'QUOTATION', secondDateLabel: 'Valid until' });
    expect(html).toContain('Discount / unit');
    expect(html).toContain('50.00'); // 200 over 4 units
    // The deposit amount sits under the totals, highlighted; Payment terms are separate free text.
    const totals = /<section class="totals">[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
    expect(html).not.toContain('class="payment-terms"');
    const due = /<div class="deposit-due">[\s\S]*?<\/div>/.exec(totals)?.[0] ?? '';
    expect(due).toContain('Deposit due (30%)');
    expect(due).toContain('1,140.00');
    // Payment terms print the text typed (or defaulted from Settings), whatever the deposit is.
    const withTerms = quotationPrintHtml({ ...quote, paymentTerms: 'ชำระส่วนที่เหลือก่อนส่งมอบ', paymentTermsEn: 'Balance before delivery' }, {}, fonts, 'en', (v) => v, { title: 'Quotation', englishTitle: 'QUOTATION', secondDateLabel: 'Valid until' });
    const terms = /<div class="payment-terms">[\s\S]*?<\/div>/.exec(withTerms)?.[0] ?? '';
    expect(terms).toContain('Balance before delivery');
    expect(terms).not.toContain('Deposit due');
    const none = quotationPrintHtml({ ...quote, depositPercent: 0, depositAmount: 0 }, {}, fonts, 'en', (v) => v, { title: 'Quotation', englishTitle: 'QUOTATION', secondDateLabel: 'Valid until' });
    expect(none).not.toContain('Deposit due');
  });
});
