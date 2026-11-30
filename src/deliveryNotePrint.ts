import type { DeliveryNote } from '../shared/delivery-notes';
import {
  quotationCompanyNames,
  quotationItemTitle,
} from '../shared/quotations';
import {
  escapeHtml as escape,
  printCss,
  printFontFaces,
  printHeader,
  type QuotationFonts,
} from './quotationPrint';

/** Extra rules for the delivery note: no prices, signature boxes. */
const deliveryCss =
  '.serial{font-variant-numeric:tabular-nums}.check-col{text-align:center}.check-box{display:inline-block;width:13px;height:13px;border:1px solid #8b8f87;border-radius:2px}.collect{margin-top:14px;padding:10px 12px;border:1.5px solid #b42318;border-radius:6px;color:#b42318;font-weight:700;display:flex;justify-content:space-between;gap:12px;break-inside:avoid}.received-note{margin-top:16px;font-size:8.5pt;color:#4e534a;break-inside:avoid}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:34px;break-inside:avoid}.signature{text-align:center;font-size:8.5pt;color:#4e534a}.signature-line{border-bottom:1px solid #8b8f87;height:46px;margin-bottom:6px}.signature small{display:block;margin-top:10px;color:#7b8075}.facts-wide{white-space:pre-line}@media screen and (max-width:760px){.signatures{grid-template-columns:1fr}}';

/** Printable delivery note in Thai or English. Prices are never printed; only an amount to collect, if set. */
export function deliveryNotePrintHtml(
  note: DeliveryNote,
  assets: Record<string, string>,
  fonts: QuotationFonts,
  language: 'th' | 'en',
  t: (value: string) => string,
) {
  const { title: companyName } = quotationCompanyNames(note.company, language);
  const date = (value: string) =>
    new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(`${value.slice(0, 10)}T12:00:00+07:00`));
  const amount = (value: number) =>
    new Intl.NumberFormat(language === 'th' ? 'th-TH' : 'en-GB', {
      style: 'currency',
      currency: note.currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  const customer = note.customer;
  const facts: [string, string][] = [
    [
      'Delivery date',
      `${date(note.deliveryDate)}${note.timeSlot ? ` · ${note.timeSlot}` : ''}`,
    ],
    ['Invoice reference', note.invoiceNumber],
    [
      'Installation',
      t(note.installationRequired ? 'Included' : 'Not included'),
    ],
    ...(note.deliveryTeam
      ? ([['Delivery team', note.deliveryTeam]] as [string, string][])
      : []),
  ];
  const recipient = [
    note.recipientName || customer.contactName,
    note.recipientPhone || customer.phone,
  ]
    .filter(Boolean)
    .join(' · ');
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(note.deliveryNumber)}</title><style>
${printFontFaces(fonts)}
${printCss}${deliveryCss}
</style></head><body><main class="paper">${printHeader(note.company, note.deliveryNumber, assets, language, t)}
<section class="document-title"><h2>${escape(t('Delivery note'))}</h2>${language === 'th' ? '<p>DELIVERY NOTE</p>' : ''}</section>
<section class="facts"><div><div class="field-label">${escape(t('Customer'))}</div><div class="customer-name">${escape(customer.companyName || customer.name)}</div><div class="customer-details">${[recipient ? `${t('Recipient')}: ${recipient}` : '', note.deliveryAddress || customer.billingAddress].filter(Boolean).map(escape).join('<br>')}</div></div><dl class="document-facts">${facts.map(([label, value]) => `<dt>${escape(t(label))}</dt><dd>${escape(value)}</dd>`).join('')}</dl></section>
<h3 class="section-title">${escape(t('Products'))}</h3><table><colgroup><col style="width:7%"><col style="width:45%"><col style="width:16%"><col style="width:18%"><col style="width:7%"><col style="width:7%"></colgroup><thead><tr><th>#</th><th>${escape(t('Description'))}</th><th>${escape(t('SKU'))}</th><th>${escape(t('Serial number'))}</th><th class="num">${escape(t('Qty'))}</th><th class="check-col">${escape(t('Received'))}</th></tr></thead><tbody>${note.items
    .map(
      (item, index) =>
        `<tr><td class="num" data-label="#">${index + 1}</td><td class="item"><div class="product">${escape(quotationItemTitle(item.productName, item.specification))}</div></td><td data-label="${escape(t('SKU'))}">${escape(item.sku)}</td><td class="serial" data-label="${escape(t('Serial number'))}">${escape(item.serialNumber || '-')}</td><td class="num" data-label="${escape(t('Qty'))}">${escape(item.quantity)}</td><td class="check-col" data-label="${escape(t('Received'))}"><span class="check-box"></span></td></tr>`,
    )
    .join('')}</tbody></table>
${note.collectOnDelivery > 0 ? `<div class="collect"><span>${escape(t('Amount to collect on delivery'))}</span><span>${escape(amount(note.collectOnDelivery))}</span></div>` : ''}
${note.notes ? `<section class="terms"><h3 class="terms-title">${escape(t('Notes'))}</h3><p class="facts-wide">${escape(note.notes)}</p></section>` : ''}
<p class="received-note">${escape(t('The customer has received the products listed above, complete and in good condition.'))}</p>
<section class="signatures"><div class="signature"><div class="signature-line"></div>${escape(t('Delivered by'))}<small>${escape(t('Date'))} ____/____/________</small></div><div class="signature"><div class="signature-line"></div>${escape(t('Received by'))}<small>${escape(t('Date'))} ____/____/________</small></div></section>
<footer class="document-footer"><span>${escape(companyName)}</span><span>${escape(note.deliveryNumber)}</span></footer></main></body></html>`;
}
