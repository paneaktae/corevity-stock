import { warrantyExclusionHeading, warrantyText } from '../shared/warranty';
import { bankNameFor } from '../shared/thai-banks';
import { unitDiscountOf } from '../shared/quotation-money';
import {
  quotationCompanyNames,
  quotationItemTitle,
  termFor,
  type Quotation,
  type QuotationItem,
} from '../shared/quotations';

export type QuotationFonts = {
  latinRegular: string;
  latinBold: string;
  thaiRegular: string;
  thaiBold: string;
};
const escape = (value: unknown) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ]!,
  );
const image = (value: string | undefined, className: string) =>
  value && /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(value)
    ? `<img class="${className}" src="${escape(value)}" alt="">`
    : '';

/** Font faces for the shared print layout. */
export function printFontFaces(fonts: QuotationFonts) {
  const fontFace = (url: string, weight: number, thai: boolean) =>
    `@font-face{font-family:CorevityQuote;src:url(${JSON.stringify(url)}) format('woff');font-weight:${weight};font-style:normal;${thai ? 'unicode-range:U+0E00-0E7F;' : 'unicode-range:U+0000-024F,U+2000-206F,U+20A0-20CF;'}}`;
  return `${fontFace(fonts.latinRegular, 400, false)}${fontFace(fonts.latinBold, 700, false)}${fontFace(fonts.thaiRegular, 400, true)}${fontFace(fonts.thaiBold, 700, true)}`;
}
/** A4 layout shared by quotations, invoices and delivery notes. */
export const printCss = `@page{size:A4;margin:14mm 14mm 15mm}*{box-sizing:border-box}html{color-scheme:light}body{margin:0;background:#f1f1ef;color:#292a28;font-family:CorevityQuote,sans-serif;font-size:10pt;line-height:1.55;-webkit-print-color-adjust:exact;print-color-adjust:exact}.paper{width:210mm;min-height:297mm;margin:24px auto;padding:14mm;background:#fff;box-shadow:0 12px 36px #1e1e1c14}p,h1,h2,h3{margin:0}header{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;padding-bottom:12px;border-bottom:1.5px solid #165db7}.company{display:flex;gap:13px;align-items:flex-start;min-width:0;max-width:70%}.company-copy{min-width:0}.logo{width:60px;height:60px;object-fit:contain;flex-shrink:0}.company h1{font-size:14pt;line-height:1.4;font-weight:700;color:#1e1e1c;margin-bottom:3px}.company-meta{font-size:8pt;color:#696c68;line-height:1.65;overflow-wrap:anywhere}.company-english{font-size:8.5pt;letter-spacing:.04em;margin-bottom:3px}.document-code{text-align:right;flex-shrink:0;padding-top:2px}.eyebrow{font-size:7.5pt;letter-spacing:.12em;color:#747772;font-weight:400}.document-code strong{display:block;font-size:12pt;color:#1e1e1c;letter-spacing:.015em;margin-top:4px}.document-title{margin:14px 0 12px}.document-title h2{font-size:23pt;line-height:1.35;font-weight:700;color:#1e1e1c;letter-spacing:-.02em}.document-title p{font-size:8pt;letter-spacing:.16em;color:#797c76;margin-top:3px}.facts{display:grid;grid-template-columns:1.3fr 1fr;gap:25px;padding:12px 0 14px;border-top:1px solid #dedfd9;border-bottom:1px solid #dedfd9;margin-bottom:16px;break-inside:avoid}.field-label{font-size:8pt;color:#696c66;font-weight:400;margin-bottom:4px}.customer-name{font-size:12pt;font-weight:700;margin-bottom:5px}.customer-details{font-size:9pt;line-height:1.75;overflow-wrap:anywhere;white-space:pre-line}.document-facts{margin:0;display:grid;grid-template-columns:auto minmax(0,1fr);align-content:start;column-gap:14px;row-gap:7px;font-size:8.5pt}.document-facts dt{color:#696c66}.document-facts dd{margin:0;font-weight:400;overflow-wrap:anywhere}.section-title{font-size:10pt;font-weight:700;color:#1e1e1c;margin:16px 0 9px}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:8.5pt}thead{display:table-header-group}th{padding:9px 6px;background:#f3f4f1;color:#353633;font-weight:700;font-size:7.5pt;text-align:left;border-top:1px solid #d3d5ce;border-bottom:1px solid #d3d5ce}td{padding:13px 6px;border-bottom:1px solid #e2e3dd;vertical-align:top;overflow-wrap:anywhere}tr{break-inside:avoid}.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.product{font-size:9pt;font-weight:700;line-height:1.5;margin-bottom:4px}.product-meta{font-size:7.5pt;color:#777a73}.description{font-size:8pt;line-height:1.6;color:#565a53;white-space:pre-line;margin-top:4px}.product-image{display:block;width:49px;height:56px;object-fit:contain}.line-total{font-weight:700}.totals{width:55%;margin:15px 0 0 auto;break-inside:avoid}.total-line{display:flex;justify-content:space-between;gap:12px;padding:4px 0;color:#656a61;font-size:8.5pt}.total-line span:last-child{color:#292c27;font-variant-numeric:tabular-nums;white-space:nowrap}.total-line.before-tax{border-top:1px solid #e2e3dd;margin-top:5px;padding-top:9px}.grand{display:flex;align-items:center;justify-content:space-between;gap:12px;border-top:1.5px solid #165db7;border-bottom:1px solid #cfd3da;padding:12px 0 10px;margin-top:8px;color:#165db7}.grand span{font-size:10pt;font-weight:700}.total-line.after-total{font-weight:700;color:#292c27}.grand strong{font-size:16pt;font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}.payment-info{margin-top:16px;border:1px solid #dedfd9;border-radius:8px;overflow:hidden;break-inside:avoid}.payment-info h3{padding:7px 14px;background:#f3f4f1;border-bottom:1px solid #dedfd9;color:#353633;font-size:8.5pt;font-weight:700}.payment-body{display:flex;flex-wrap:wrap;align-items:center;gap:14px 20px;padding:11px 14px}.payment-logo{width:38px;height:38px;border-radius:50%;flex-shrink:0}.payment-main{min-width:180px}.payment-bank{font-size:11pt;font-weight:700;color:#1e1e1c}.payment-label{font-size:7.5pt;color:#696c66;margin-top:4px}.payment-number{font-size:13pt;font-weight:700;line-height:1.35;color:#1e1e1c;letter-spacing:.03em;font-variant-numeric:tabular-nums;white-space:nowrap}.payment-details{flex:1;min-width:220px;margin:0;padding-left:18px;border-left:1px solid #e2e3dd;display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:12px;row-gap:5px;font-size:9pt}.payment-details dt{color:#696c66}.payment-details dd{margin:0;font-weight:700;white-space:pre-line;overflow-wrap:anywhere}.warranty-info h3{background:#ffe3c7;border-bottom-color:#f3cfa8;color:#8a4a10}.warranty-list{width:100%;font-size:8pt;line-height:1.45}.warranty-list td{padding:2.5px 14px;border:0;width:auto}.warranty-list tr:first-child td{padding-top:7px}.warranty-list tr:last-child td{padding-bottom:7px}.warranty-list td:first-child::before{content:'\\2022';margin-right:7px;color:#c9782c}.warranty-list td:last-child{text-align:right;width:30%}.warranty-exclusions{font-size:8pt;line-height:1.45;break-inside:avoid}.warranty-exclusions strong{display:block;padding:6px 14px;background:#ffe3c7;border-top:1px solid #f3cfa8;border-bottom:1px solid #f3cfa8;font-size:8.5pt;font-weight:700;color:#8a4a10}.warranty-exclusions ul{margin:0;padding:6px 14px 7px 27px}.warranty-exclusions li{padding:1px 0;overflow-wrap:anywhere}.warranty-exclusions li::marker{color:#c9782c}.warranty-list th{padding:5px 14px;background:none;border:0;border-bottom:1px solid #eeefea;font-size:7.5pt;font-weight:700;color:#8a4a10}.warranty-list th:last-child{text-align:right}@media screen and (max-width:760px){.warranty-list thead{display:table-header-group}.warranty-list th{display:table-cell}}.warranty-list+.payment-terms,.warranty-exclusions+.payment-terms{border-top:1px solid #e2e3dd}.warranty-info .payment-terms{padding:7px 14px}.warranty-info .payment-terms p{font-size:8pt;line-height:1.45}@media screen and (max-width:760px){table.warranty-list{display:table}.warranty-list tbody{display:table-row-group;width:auto}.warranty-list tr{display:table-row;padding:0;border:0}.warranty-list td{display:table-cell;border:0;padding:2.5px 14px}}.payment-terms{padding:10px 14px}.payment-body+.payment-terms{border-top:1px solid #e2e3dd}.payment-terms strong{display:block;font-size:8pt;font-weight:700;color:#4e534a;margin-bottom:3px}.payment-terms p{font-size:9pt;color:#292c27;line-height:1.7;white-space:pre-line;overflow-wrap:anywhere}@media screen and (max-width:600px){.payment-details{padding-left:0;border-left:0}}.terms{margin-top:16px;border-top:1px solid #dedfd9;padding-top:12px}.terms-title{font-size:10pt;color:#1e1e1c;font-weight:700;margin-bottom:10px}.terms-grid{display:grid;grid-template-columns:1fr 1fr;column-gap:28px;row-gap:13px}.term{break-inside:avoid}.term strong{display:block;font-size:8pt;font-weight:700;color:#4e534a;margin-bottom:3px}.term p{font-size:8.5pt;color:#666c60;line-height:1.7;white-space:pre-line;overflow-wrap:anywhere}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:48px;margin-top:22px;break-inside:avoid;text-align:center;font-size:8.5pt}.signature-line{display:flex;align-items:flex-end;justify-content:center;height:52px;border-bottom:1px solid #8a8d86;margin:0 14px 5px}.signature-line img{max-width:80%;max-height:50px;object-fit:contain}.signature-name{display:flex;justify-content:center;color:#696c66}.signature-name span{display:inline-block;width:62%;color:#292c27}.signature strong{display:block;margin-top:2px;color:#292c27}.signature-date{display:flex;align-items:flex-end;justify-content:center;gap:6px;margin-top:8px;color:#696c66}.signature-date span{display:inline-block;width:45%;border-bottom:1px dotted #8a8d86}@media screen and (max-width:600px){.signatures{gap:16px}.signature-line{margin:0}}.document-footer{margin-top:14px;padding-top:10px;border-top:1px solid #dedfd9;display:flex;justify-content:space-between;gap:15px;color:#7b8075;font-size:7pt;break-inside:avoid;overflow-wrap:anywhere}@media screen and (max-width:800px){.paper{width:100%;margin:0;min-height:100vh;padding:22px}.company{max-width:68%}.logo{width:48px;height:48px}}@media screen and (max-width:760px){.paper{padding:18px 16px}header{flex-wrap:wrap;gap:10px}.company{max-width:100%}.document-code{text-align:left}.document-title h2{font-size:19pt}.facts{grid-template-columns:1fr;gap:14px}table,tbody,tr,td{display:block;width:100%}colgroup,thead{display:none}tr{display:grid;grid-template-columns:auto minmax(0,1fr);padding:12px 0;border-bottom:1px solid #e2e3dd}td{grid-column:2;padding:0;border:0}td.photo{grid-column:1;grid-row:1/span 5;margin-right:12px}td.photo:empty{display:none;margin:0}td.item{margin-bottom:8px}td.num{display:flex;justify-content:space-between;gap:12px;padding:3px 0;font-size:9pt}td.num::before{content:attr(data-label);color:#696c66;font-weight:400}td.line-total{border-top:1px solid #eeefea;margin-top:4px;padding-top:7px}.totals{width:100%}.grand strong{font-size:14pt}.terms-grid{grid-template-columns:1fr}.document-footer{flex-direction:column;gap:4px}}@media print{body{background:white}.paper{width:auto;min-height:0;padding:0;margin:0;box-shadow:none}.facts{grid-template-columns:1.3fr 1fr}.company{max-width:70%}header{break-inside:avoid}h2,h3{break-after:avoid}}.deposit-terms{margin-top:6px}.deposit-line{display:flex;justify-content:space-between;gap:16px;padding:2px 0}.deposit-due{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:8px;padding:8px 10px;border-radius:4px;background:#eef3fb;color:#165db7}.deposit-due span{font-size:9.5pt;font-weight:700}.deposit-due strong{font-size:12pt;font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}`;
/** Company block and document number at the top of every printed document. */
export function printHeader(
  company: PrintableDocument['company'],
  documentNumber: string,
  assets: Record<string, string>,
  language: 'th' | 'en',
  t: (value: string) => string,
) {
  const { title: companyName, subtitle: companySubtitle } = quotationCompanyNames(company, language);
  return `<header><div class="company">${image(assets.companyLogo, 'logo')}<div class="company-copy"><h1>${escape(companyName)}</h1>${companySubtitle ? `<div class="company-meta company-english">${escape(companySubtitle)}</div>` : ''}${company.address ? `<div class="company-meta">${escape(company.address)}</div>` : ''}<div class="company-meta">${escape([company.phone, company.email].filter(Boolean).join(' · '))}</div>${company.taxId ? `<div class="company-meta">${escape(t('Tax ID'))}: ${escape(company.taxId)}</div>` : ''}</div></div><div class="document-code"><div class="eyebrow">${language === 'th' ? 'เลขที่เอกสาร' : 'DOCUMENT NO.'}</div><strong>${escape(documentNumber)}</strong></div></header>`;
}
export { escape as escapeHtml, image as printImage };

/** Fields the print layout reads; quotations and invoices both provide them. */
export type PrintableDocument = Pick<
  Quotation,
  | 'quotationNumber'
  | 'issueDate'
  | 'validUntil'
  | 'currency'
  | 'customer'
  | 'company'
  | 'salesContactName'
  | 'subtotal'
  | 'discount'
  | 'deliveryFee'
  | 'installationFee'
  | 'otherCharges'
  | 'vatEnabled'
  | 'vatRate'
  | 'vatAmount'
  | 'grandTotal'
  | 'beforeTax'
  | 'whtEnabled'
  | 'whtRate'
  | 'whtAmount'
  | 'netPayable'
  | 'warranty'
  | 'issuer'
  | 'paymentTerms'
  | 'deliveryTerms'
  | 'warrantyTerms'
  | 'paymentTermsEn'
  | 'deliveryTermsEn'
  | 'warrantyTermsEn'
  | 'notes'
> & {
  /** Deposit asked for on a quotation (percent of the net payable, and the amount). */
  depositPercent?: number;
  depositAmount?: number;
  items: Pick<
    QuotationItem,
    | 'id'
    | 'productName'
    | 'specification'
    | 'sku'
    | 'description'
    | 'showDescription'
    | 'productStatus'
    | 'quantity'
    | 'unitPrice'
    | 'discount'
    | 'lineTotal'
  >[];
};
/** What differs between a printed quotation and a printed invoice. */
export type PrintOptions = {
  /** English UI key for the document title, translated with `t`. */
  title: string;
  /** Upper-case English title shown under the Thai title. */
  englishTitle: string;
  /** English UI key for the second date (valid until / due date). */
  secondDateLabel: string;
  /** Extra fact row, e.g. the quotation an invoice came from. */
  reference?: [label: string, value: string];
  /** Rows printed after the grand total, e.g. deposit and balance. */
  afterTotal?: [label: string, value: number][];
  /** Hide the "this product is sold/reserved" notes (expected on invoices). */
  hideStockNotes?: boolean;
  /** Print the bank account name and number (always on invoices, optional on quotations). */
  showBankAccount?: boolean;
  /** Print the two signature boxes (customer and issuer) at the end. */
  showSignature?: boolean;
};
export const quotationPrintOptions: PrintOptions = {
  title: 'Quotation',
  englishTitle: 'QUOTATION',
  secondDateLabel: 'Valid until',
};

/** Shared, self-contained print layout. All commercial values come from the saved snapshot. */
export function quotationPrintHtml(
  quote: PrintableDocument,
  assets: Record<string, string>,
  fonts: QuotationFonts,
  language: 'th' | 'en',
  t: (value: string) => string,
  options: PrintOptions = quotationPrintOptions,
) {
  const company = quote.company;
  const { title: companyName } = quotationCompanyNames(company, language);
  const amount = (value: number) =>
    new Intl.NumberFormat(language === 'th' ? 'th-TH' : 'en-GB', {
      style: 'currency',
      currency: quote.currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  const date = (value: string) =>
    new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(`${value.slice(0, 10)}T12:00:00+07:00`));
  // Deposit the customer is asked for (quotations only; an invoice prints what it received).
  const depositLabel = (quote.depositAmount ?? 0) > 0 ? `${t('Deposit due')} (${quote.depositPercent}%)` : '';
  const totalRows: [string, number][] = [
    ['Subtotal', quote.subtotal],
    ['Special discount', -quote.discount],
    ['Delivery fee', quote.deliveryFee],
    ['Installation fee', quote.installationFee],
    ['Other charges', quote.otherCharges],
  ];
  if (quote.vatEnabled)
    totalRows.push(
      ['Before tax', quote.beforeTax],
      [`${t('VAT')} (${quote.vatRate}%)`, quote.vatAmount],
    );
  const accountName = termFor(company.bankDetails, company.bankDetailsEn ?? '', language);
  const accountNumber = company.bankAccountNumber ?? '';
  const bankName = bankNameFor(company.bankName ?? '', language);
  const paymentRows: [string, string][] = [
    ['Bank account name', accountName],
    ['SWIFT code', company.swiftCode ?? ''],
  ];
  const bankBlock =
    options.showBankAccount && (accountName.trim() || accountNumber.trim())
      ? `<div class="payment-body">${image(assets.bankLogo, 'payment-logo')}<div class="payment-main">${bankName ? `<div class="payment-bank">${escape(bankName)}</div>` : ''}${accountNumber ? `<div class="payment-label">${escape(t('Bank account number'))}</div><div class="payment-number">${escape(accountNumber)}</div>` : ''}</div><dl class="payment-details">${paymentRows.filter(([, value]) => value.trim()).map(([label, value]) => `<dt>${escape(t(label))}</dt><dd>${escape(value)}</dd>`).join('')}</dl></div>`
      : '';
  const paymentTerms = termFor(quote.paymentTerms, quote.paymentTermsEn, language);
  // The deposit asked for is the payment term of a quotation (older documents may still carry free text).
  // Payment terms say only the percentage; the amount is under the totals.
  const depositBlock = depositLabel ? `<div class="deposit-terms"><div class="deposit-line"><span>${escape(depositLabel)}</span></div></div>` : '';
  const payment =
    bankBlock || paymentTerms.trim() || depositBlock
      ? `<section class="payment-info"><h3>${escape(t('Payment information'))}</h3>${bankBlock}${paymentTerms.trim() || depositBlock ? `<div class="payment-terms"><strong>${escape(t('Payment terms'))}</strong>${paymentTerms.trim() ? `<p>${escape(paymentTerms)}</p>` : ''}${depositBlock}</div>` : ''}</section>`
      : '';
  // Old free-text warranty shows only on documents issued before warranty sets.
  const warrantyNote = quote.warranty ? '' : termFor(quote.warrantyTerms, quote.warrantyTermsEn, language);
  const warrantyRows = (quote.warranty?.items ?? [])
    .map((item) => {
      const text = warrantyText(item, language);
      return `<tr><td>${escape(text.name)}</td><td>${escape(text.duration)}</td></tr>`;
    })
    .join('');
  const exclusionItems = (quote.warranty?.exclusions ?? [])
    .map((item) => `<li>${escape((language === 'en' && item.textEn) || item.text)}</li>`)
    .join('');
  const exclusions = exclusionItems
    ? `<div class="warranty-exclusions"><strong>${escape(t(warrantyExclusionHeading))}</strong><ul>${exclusionItems}</ul></div>`
    : '';
  const warranty =
    warrantyRows || warrantyNote.trim()
      ? `<section class="payment-info warranty-info"><h3>${escape(t('Warranty terms'))}</h3>${warrantyRows ? `<table class="warranty-list"><thead><tr><th>${escape(t('Details'))}</th><th>${escape(language === 'en' ? 'Period' : t('Duration'))}</th></tr></thead><tbody>${warrantyRows}</tbody></table>` : ''}${exclusions}${warrantyNote.trim() ? `<div class="payment-terms"><p>${escape(warrantyNote)}</p></div>` : ''}</section>`
      : '';
  const terms = [
    ['Delivery terms', termFor(quote.deliveryTerms, quote.deliveryTermsEn, language)],
    ['Additional notes', quote.notes],
  ].filter(([, value]) => value.trim());
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(quote.quotationNumber)}</title><style>
${printFontFaces(fonts)}
${printCss}
</style></head><body><main class="paper">${printHeader(company, quote.quotationNumber, assets, language, t)}
<section class="document-title"><h2>${escape(t(options.title))}</h2>${language === 'th' ? `<p>${escape(options.englishTitle)}</p>` : ''}</section>
<section class="facts"><div><div class="field-label">${escape(t('Customer'))}</div><div class="customer-name">${escape(quote.customer.companyName || quote.customer.name)}</div><div class="customer-details">${[quote.customer.contactName, quote.customer.billingAddress, [quote.customer.phone, quote.customer.email].filter(Boolean).join(' · ')].filter(Boolean).map(escape).join('<br>')}</div></div><dl class="document-facts"><dt>${escape(t('Issue date'))}</dt><dd>${escape(date(quote.issueDate))}</dd><dt>${escape(t(options.secondDateLabel))}</dt><dd>${escape(date(quote.validUntil))}</dd>${options.reference ? `<dt>${escape(t(options.reference[0]))}</dt><dd>${escape(options.reference[1])}</dd>` : ''}<dt>${escape(t('Sales contact'))}</dt><dd>${escape(quote.salesContactName)}</dd></dl></section>
<h3 class="section-title">${escape(t('Products'))}</h3><table><colgroup><col style="width:12%"><col style="width:32%"><col style="width:7%"><col style="width:17%"><col style="width:13%"><col style="width:19%"></colgroup><thead><tr><th>${escape(t('Photo'))}</th><th>${escape(t('Description'))}</th><th class="num">${escape(t('Qty'))}</th><th class="num">${escape(t('Unit price'))}</th><th class="num">${escape(t('Discount / unit'))}</th><th class="num">${escape(t('Line total'))}</th></tr></thead><tbody>${quote.items.map((item) => `<tr><td class="photo">${image(assets[item.id], 'product-image')}</td><td class="item"><div class="product">${escape(quotationItemTitle(item.productName, item.specification))}</div><div class="product-meta">${escape(item.sku)}</div>${item.description && item.showDescription !== false ? `<div class="description">${escape(item.description)}</div>` : ''}${!options.hideStockNotes && (item.productStatus === 'SOLD' || item.productStatus === 'RESERVED') ? `<div class="description">${escape(t(item.productStatus === 'SOLD' ? 'This product is sold.' : 'This product is reserved.'))}</div>` : ''}</td><td class="num" data-label="${escape(t('Qty'))}">${escape(item.quantity)}</td><td class="num" data-label="${escape(t('Unit price'))}">${escape(amount(item.unitPrice))}</td><td class="num" data-label="${escape(t('Discount / unit'))}">${escape(amount(unitDiscountOf(item.discount, item.quantity)))}</td><td class="num line-total" data-label="${escape(t('Line total'))}">${escape(amount(item.lineTotal))}</td></tr>`).join('')}</tbody></table>
<section class="totals">${totalRows.map(([label, value]) => `<div class="total-line${label === 'Before tax' ? ' before-tax' : ''}"><span>${escape(t(label))}</span><span>${escape(amount(value))}</span></div>`).join('')}<div class="grand"><span>${escape(t('Grand total'))}</span><strong>${escape(amount(quote.grandTotal))}</strong></div>${quote.whtEnabled && quote.whtAmount > 0 ? `<div class="total-line after-total"><span>${escape(`${t('Withholding tax')} (${quote.whtRate}% ${t('of delivery and installation')})`)}</span><span>${escape(`-${amount(quote.whtAmount)}`)}</span></div><div class="total-line after-total net-payable"><span>${escape(t('Net payable'))}</span><span>${escape(amount(quote.netPayable))}</span></div>` : ''}${depositLabel ? `<div class="deposit-due"><span>${escape(depositLabel)}</span><strong>${escape(amount(quote.depositAmount ?? 0))}</strong></div>` : ''}${(options.afterTotal ?? []).map(([label, value]) => `<div class="total-line after-total"><span>${escape(t(label))}</span><span>${escape(amount(value))}</span></div>`).join('')}</section>
${payment}
${warranty}
${terms.length ? `<section class="terms"><h3 class="terms-title">${escape(t('Terms'))}</h3><div class="terms-grid">${terms.map(([label, value]) => `<div class="term"><strong>${escape(t(label))}</strong><p>${escape(value)}</p></div>`).join('')}</div></section>` : ''}
${options.showSignature ? `<section class="signatures">${['Ordered by', 'Issued by'].map((label) => `<div class="signature"><div class="signature-line">${label === 'Issued by' && quote.issuer?.signature ? `<img alt="" src="${escape(quote.issuer.signature)}">` : ''}</div><div class="signature-name">(<span>${label === 'Issued by' ? escape(quote.issuer?.name ?? '') : ''}</span>)</div><strong>${escape(t(label))}</strong><div class="signature-date">${escape(t('Date'))}<span></span></div></div>`).join('')}</section>` : ''}
<footer class="document-footer"><span>${escape(companyName)}</span><span>${escape(quote.quotationNumber)}</span></footer></main></body></html>`;
}
