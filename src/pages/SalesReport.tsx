import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Download } from 'lucide-react';
import type { SalesReport } from '../../shared/sales-report';
import { quotationItemTitle } from '../../shared/quotations';
import { useData } from '../lib';
import { getLanguage, t } from '../i18n';
import { Empty, ErrorBox, Header, Loading } from '../components/ui';

const bangkokToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function shiftMonth(day: string, months: number) {
  const [year, month] = day.split('-').map(Number);
  const value = new Date(Date.UTC(year, month - 1 + months, 1));
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-01`;
}
function lastDayOf(firstDay: string) {
  const [year, month] = firstDay.split('-').map(Number);
  return `${firstDay.slice(0, 8)}${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, '0')}`;
}
type Preset = 'thisMonth' | 'lastMonth' | 'last3' | 'thisYear' | 'all' | 'custom';
function presetRange(preset: Preset): { from: string; to: string } {
  const today = bangkokToday();
  const monthStart = `${today.slice(0, 7)}-01`;
  if (preset === 'lastMonth') {
    const start = shiftMonth(monthStart, -1);
    return { from: start, to: lastDayOf(start) };
  }
  if (preset === 'last3') return { from: shiftMonth(monthStart, -2), to: today };
  if (preset === 'thisYear') return { from: `${today.slice(0, 4)}-01-01`, to: today };
  if (preset === 'all') return { from: '2000-01-01', to: today };
  return { from: monthStart, to: today };
}

const money = (value: number) =>
  new Intl.NumberFormat(getLanguage() === 'th' ? 'th-TH' : 'en-TH', { style: 'currency', currency: 'THB', maximumFractionDigits: 2 }).format(value);
const percent = (value: number | null) => (value === null ? '—' : `${value.toFixed(1)}%`);
const shortDate = (value: string) =>
  new Intl.DateTimeFormat(getLanguage() === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' }).format(new Date(value));
const monthLabel = (month: string) =>
  new Intl.DateTimeFormat(getLanguage() === 'th' ? 'th-TH' : 'en-GB', { month: 'short', year: '2-digit' }).format(new Date(`${month}-15T12:00:00Z`));
const profitClass = (value: number) => (value < 0 ? 'report-loss' : 'report-profit');

/** Downloads rows as a UTF-8 CSV that Excel opens with Thai text intact. */
function downloadCsv(fileName: string, header: string[], rows: (string | number)[][]) {
  const cell = (value: string | number) => {
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = String.fromCharCode(0xfeff) + [header, ...rows].map((row) => row.map(cell).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SalesReportPage() {
  const [preset, setPreset] = useState<Preset>('thisMonth');
  const [range, setRange] = useState(() => presetRange('thisMonth'));
  const { data, error } = useData<SalesReport & { commission: { count: number; total: number; byInvoice: Record<string, number> } }>(`/reports/sales?from=${range.from}&to=${range.to}`);
  const choosePreset = (next: Preset) => {
    setPreset(next);
    if (next !== 'custom') setRange(presetRange(next));
  };
  const monthlyMax = Math.max(1, ...(data?.monthly ?? []).map((m) => Math.max(m.netRevenue, m.totalCost)));
  const suffix = `${range.from}_${range.to}`;
  return <>
    <Header title={t('Sales summary')} subtitle={t('Paid invoices compared with the cost of the products sold.')} />
    <div className="panel finance-period-filter report-filter">
      <label>{t('Period')}<select value={preset} onChange={(e) => choosePreset(e.target.value as Preset)}>
        {([['thisMonth', 'This month'], ['lastMonth', 'Last month'], ['last3', 'Last 3 months'], ['thisYear', 'This year'], ['all', 'All time'], ['custom', 'Custom range']] as const).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
      </select></label>
      <label>{t('From')}<input type="date" value={range.from} max={range.to} onChange={(e) => { setPreset('custom'); setRange({ ...range, from: e.target.value }); }} /></label>
      <label>{t('To')}<input type="date" value={range.to} min={range.from} onChange={(e) => { setPreset('custom'); setRange({ ...range, to: e.target.value }); }} /></label>
    </div>
    <ErrorBox message={error} />
    {!data ? (!error && <Loading />) : <>
      <div className="finance-card-grid report-cards">
        <article className="panel finance-stat"><span>{t('Sales (before VAT)')}</span><strong>{money(data.summary.netRevenue)}</strong><small>{data.summary.invoiceCount} {t('invoices')} · {data.summary.itemCount} {t('items')}</small></article>
        <article className="panel finance-stat"><span>{t('Cost of products sold')}</span><strong>{money(data.summary.totalCost)}</strong><small>{t('Purchase cost')} {money(data.summary.purchaseCost)} · {t('Allocated expenses')} {money(data.summary.allocatedCost)}</small></article>
        <article className="panel finance-stat"><span>{t('Gross profit')}</span><strong className={profitClass(data.summary.grossProfit)}>{money(data.summary.grossProfit)}</strong><small>{t('Margin')} {percent(data.summary.marginPercent)}</small></article>
        <article className="panel finance-stat"><span>{t('Total commission')}</span><strong>{money(data.commission.total)}</strong><small><Link className="text-link" to="/commissions">{data.commission.count} {t('Commission notes')}</Link></small></article>
        <article className="panel finance-stat"><span>{t('Products / charges')}</span><strong>{money(data.summary.productSales)}</strong><small>{t('Delivery, installation and other charges')} {money(data.summary.charges)}</small></article>
        <article className="panel finance-stat"><span>{t('VAT collected')}</span><strong>{money(data.summary.vat)}</strong><small>{t('Total incl. VAT')} {money(data.summary.grossTotal)}</small></article>
        <article className="panel finance-stat"><span>{t('Average per invoice')}</span><strong>{money(data.summary.averageInvoice)}</strong><small>{t('before VAT')}</small></article>
      </div>
      <section className="panel report-open">
        <h2>{t('Awaiting payment')} <small>{t('all dates')}</small></h2>
        <div className="report-open-grid">
          <div><span>{t('Issued, no deposit yet')}</span><strong>{data.open.issuedCount} · {money(data.open.issuedTotal)}</strong></div>
          <div><span>{t('Deposit complete')}</span><strong>{data.open.depositCount} · {money(data.open.depositTotal)}</strong></div>
          <div><span>{t('Deposits received')}</span><strong>{money(data.open.depositReceived)}</strong></div>
          <div><span>{t('Balance still due')}</span><strong>{money(data.open.balanceDue)}</strong></div>
        </div>
      </section>
      {(data.summary.missingCostCount > 0 || data.excluded.length > 0) && <div className="report-warning">
        <AlertTriangle size={17} />
        <div>
          {data.summary.missingCostCount > 0 && <p>{data.summary.missingCostCount} {t('sold products have no purchase cost, so their profit is overstated. Add the cost in Inventory.')}</p>}
          {data.excluded.length > 0 && <p>{t('Not in the totals (not THB):')} {data.excluded.map((row) => `${row.invoiceNumber} (${row.currency} ${row.grossTotal.toLocaleString()})`).join(', ')}</p>}
        </div>
      </div>}
      {!data.summary.invoiceCount ? <Empty title={t('No paid invoices in this period')}><p>{t('Invoices appear here once they are marked payment complete.')}</p></Empty> : <>
        <div className="finance-columns">
          <section className="panel"><h2>{t('By month')}</h2>
            <div className="report-bars">{data.monthly.map((m) => <div key={m.month} title={`${m.month} · ${t('Sales amount')} ${money(m.netRevenue)} · ${t('Cost')} ${money(m.totalCost)} · ${t('Profit')} ${money(m.grossProfit)}`}>
              <div className="report-bar-pair"><i className="revenue" style={{ height: `${Math.max(2, (m.netRevenue / monthlyMax) * 100)}%` }} /><i className="cost" style={{ height: `${Math.max(2, (m.totalCost / monthlyMax) * 100)}%` }} /></div>
              <small>{monthLabel(m.month)}</small>
            </div>)}</div>
            <div className="report-legend"><span><i className="revenue" />{t('Sales amount')}</span><span><i className="cost" />{t('Cost')}</span></div>
            <div className="report-table-wrap"><table className="report-table"><thead><tr><th>{t('Month')}</th><th className="num">{t('Invoices')}</th><th className="num">{t('Sales amount')}</th><th className="num">{t('Cost')}</th><th className="num">{t('Profit')}</th><th className="num">{t('Margin')}</th></tr></thead>
              <tbody>{data.monthly.map((m) => <tr key={m.month}><td>{monthLabel(m.month)}</td><td className="num">{m.invoiceCount}</td><td className="num">{money(m.netRevenue)}</td><td className="num">{money(m.totalCost)}</td><td className={`num ${profitClass(m.grossProfit)}`}>{money(m.grossProfit)}</td><td className="num">{percent(m.marginPercent)}</td></tr>)}</tbody>
            </table></div>
          </section>
          <section className="panel"><h2>{t('By category')}</h2>
            <div className="report-table-wrap"><table className="report-table"><thead><tr><th>{t('Category')}</th><th className="num">{t('Items')}</th><th className="num">{t('Sales amount')}</th><th className="num">{t('Cost')}</th><th className="num">{t('Profit')}</th><th className="num">{t('Margin')}</th></tr></thead>
              <tbody>{data.categories.map((row) => <tr key={row.category}><td>{row.category}</td><td className="num">{row.itemCount}</td><td className="num">{money(row.salePrice)}</td><td className="num">{money(row.totalCost)}</td><td className={`num ${profitClass(row.profit)}`}>{money(row.profit)}</td><td className="num">{percent(row.marginPercent)}</td></tr>)}</tbody>
            </table></div>
            <p className="muted report-note">{t('Category totals use product line prices, before invoice discounts and charges.')}</p>
          </section>
        </div>
        <section className="panel report-section">
          <div className="section-heading"><h2>{t('Paid invoices')}</h2>
            <button type="button" onClick={() => downloadCsv(`sales-invoices_${suffix}.csv`,
              ['Invoice', 'Quotation', 'Customer', 'Paid date', 'Items', 'Product sales', 'Charges', 'Sales before VAT', 'VAT', 'Total incl VAT', 'Purchase cost', 'Allocated expenses', 'Total cost', 'Gross profit', 'Margin %', 'Commission'],
              data.invoices.map((r) => [r.invoiceNumber, r.quotationNumber, r.customerName, r.paidDate, r.itemCount, r.productSales, r.charges, r.netRevenue, r.vat, r.grossTotal, r.purchaseCost, r.allocatedCost, r.totalCost, r.grossProfit, r.marginPercent ?? '', data.commission.byInvoice[r.id] ?? '']))}><Download size={16} />CSV</button>
          </div>
          <div className="report-table-wrap"><table className="report-table"><thead><tr><th>{t('Invoice')}</th><th>{t('Customer')}</th><th>{t('Paid date')}</th><th className="num">{t('Sales (before VAT)')}</th><th className="num">{t('Cost')}</th><th className="num">{t('Profit')}</th><th className="num">{t('Margin')}</th><th className="num">{t('Commission')}</th></tr></thead>
            <tbody>{data.invoices.map((r) => <tr key={r.id}>
              <td><Link className="text-link" to={`/invoices/${r.id}`}><strong>{r.invoiceNumber}</strong></Link><small className="report-sub">{r.quotationNumber}</small></td>
              <td>{r.customerName}</td><td>{shortDate(r.paidAt)}</td>
              <td className="num">{money(r.netRevenue)}{r.charges > 0 && <small className="report-sub">{t('incl. charges')} {money(r.charges)}</small>}</td>
              <td className="num">{money(r.totalCost)}{r.missingCostCount > 0 && <small className="report-sub report-loss">{r.missingCostCount} {t('missing cost')}</small>}</td>
              <td className={`num ${profitClass(r.grossProfit)}`}>{money(r.grossProfit)}</td><td className="num">{percent(r.marginPercent)}</td>
              <td className="num">{r.id in data.commission.byInvoice ? money(data.commission.byInvoice[r.id]) : '—'}</td>
            </tr>)}</tbody>
          </table></div>
        </section>
        <section className="panel report-section">
          <div className="section-heading"><h2>{t('Products sold')}</h2>
            <button type="button" onClick={() => downloadCsv(`sales-products_${suffix}.csv`,
              ['Invoice', 'SKU', 'Product', 'Specification', 'Category', 'Qty', 'Sale price', 'Purchase cost', 'Allocated expenses', 'Total cost', 'Profit', 'Margin %', 'Missing cost'],
              data.products.map((r) => [r.invoiceNumber, r.sku, r.name, r.specification, r.category, r.quantity, r.salePrice, r.purchaseCost, r.allocatedCost, r.totalCost, r.profit, r.marginPercent ?? '', r.missingCost ? 'yes' : '']))}><Download size={16} />CSV</button>
          </div>
          <div className="report-table-wrap"><table className="report-table"><thead><tr><th>{t('Product')}</th><th>{t('Invoice')}</th><th className="num">{t('Sale price')}</th><th className="num">{t('Purchase cost')}</th><th className="num">{t('Allocated expenses')}</th><th className="num">{t('Profit')}</th><th className="num">{t('Margin')}</th></tr></thead>
            <tbody>{data.products.map((r, index) => <tr key={`${r.invoiceId}-${r.productId ?? index}`}>
              <td>{r.productId ? <Link className="text-link" to={`/inventory/${r.productId}`}>{quotationItemTitle(r.name, r.specification)}</Link> : quotationItemTitle(r.name, r.specification)}<small className="report-sub">{r.sku} · {r.category}</small></td>
              <td><Link className="text-link" to={`/invoices/${r.invoiceId}`}>{r.invoiceNumber}</Link></td>
              <td className="num">{money(r.salePrice)}</td>
              <td className="num">{r.missingCost ? <span className="report-loss">{t('missing')}</span> : money(r.purchaseCost)}</td>
              <td className="num">{money(r.allocatedCost)}</td>
              <td className={`num ${profitClass(r.profit)}`}>{money(r.profit)}</td><td className="num">{percent(r.marginPercent)}</td>
            </tr>)}</tbody>
          </table></div>
          <p className="muted report-note">{t('Product profit uses each line price, before invoice discounts and charges. Allocated expenses come from Finance (repairs, transport, etc.).')}</p>
        </section>
      </>}
    </>}
  </>;
}
