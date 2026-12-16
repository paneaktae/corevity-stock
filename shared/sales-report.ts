/**
 * Sales report built from paid invoices (PAYMENT_COMPLETE).
 *
 * Revenue  = invoice grand total minus VAT (product lines after the invoice
 *            discount, plus delivery/installation/other charges).
 * Cost     = purchase cost recorded on each sale + expenses allocated to the
 *            product in Finance (same basis as the Finance overview COGS).
 * Profit   = revenue − cost. Only THB invoices are totalled; other currencies
 *            are listed as excluded because costs are in THB.
 * All arithmetic is in minor units (satang) and converted at the end.
 */

export type PaidInvoiceRow = {
  id: string;
  invoiceNumber: string;
  quotationNumber: string;
  customerName: string;
  currency: string;
  paidAt: string;
  /** Bangkok calendar date of payment, YYYY-MM-DD. */
  paidDate: string;
  subtotalMinor: number;
  discountMinor: number;
  chargesMinor: number;
  vatMinor: number;
  grandTotalMinor: number;
};
export type SoldLineRow = {
  invoiceId: string;
  productId: string | null;
  sku: string;
  name: string;
  specification: string;
  category: string;
  quantity: number;
  lineTotalMinor: number;
  /** Purchase cost in THB (from the sale record, else the product). Null when unknown. */
  purchaseCost: number | null;
  allocatedMinor: number;
};
export type OpenInvoiceRow = {
  status: 'ISSUED' | 'DEPOSIT_COMPLETE';
  currency: string;
  grandTotalMinor: number;
  depositMinor: number;
  /** Withholding tax the customer will not pay. */
  whtMinor?: number;
};

const toMinor = (value: number) => Math.round(value * 100);
const money = (minor: number) => Math.round(minor) / 100;
const margin = (profitMinor: number, revenueMinor: number) =>
  revenueMinor > 0 ? Math.round((profitMinor / revenueMinor) * 1000) / 10 : null;

export type SalesReport = ReturnType<typeof buildSalesReport>;

export function buildSalesReport(
  range: { from: string; to: string },
  invoices: PaidInvoiceRow[],
  lines: SoldLineRow[],
  open: OpenInvoiceRow[],
) {
  const thb = invoices.filter((invoice) => invoice.currency === 'THB');
  const excluded = invoices.filter((invoice) => invoice.currency !== 'THB');
  const thbIds = new Set(thb.map((invoice) => invoice.id));
  const soldLines = lines.filter((line) => thbIds.has(line.invoiceId));
  const invoiceNumber = new Map(invoices.map((invoice) => [invoice.id, invoice.invoiceNumber]));

  const lineCost = (line: SoldLineRow) => ({
    purchaseMinor: line.purchaseCost === null ? 0 : toMinor(line.purchaseCost),
    allocatedMinor: line.allocatedMinor,
  });
  const costByInvoice = new Map<string, { purchase: number; allocated: number; items: number; missing: number }>();
  for (const line of soldLines) {
    const cost = lineCost(line);
    const entry = costByInvoice.get(line.invoiceId) ?? { purchase: 0, allocated: 0, items: 0, missing: 0 };
    entry.purchase += cost.purchaseMinor;
    entry.allocated += cost.allocatedMinor;
    entry.items += 1;
    if (!line.purchaseCost) entry.missing += 1;
    costByInvoice.set(line.invoiceId, entry);
  }

  const invoiceRows = thb
    .map((invoice) => {
      const cost = costByInvoice.get(invoice.id) ?? { purchase: 0, allocated: 0, items: 0, missing: 0 };
      const revenue = invoice.grandTotalMinor - invoice.vatMinor;
      const totalCost = cost.purchase + cost.allocated;
      return {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        quotationNumber: invoice.quotationNumber,
        customerName: invoice.customerName,
        paidAt: invoice.paidAt,
        paidDate: invoice.paidDate,
        itemCount: cost.items,
        missingCostCount: cost.missing,
        productSales: money(invoice.subtotalMinor - invoice.discountMinor),
        charges: money(invoice.chargesMinor),
        netRevenue: money(revenue),
        vat: money(invoice.vatMinor),
        grossTotal: money(invoice.grandTotalMinor),
        purchaseCost: money(cost.purchase),
        allocatedCost: money(cost.allocated),
        totalCost: money(totalCost),
        grossProfit: money(revenue - totalCost),
        marginPercent: margin(revenue - totalCost, revenue),
      };
    })
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));

  const productRows = soldLines
    .map((line) => {
      const cost = lineCost(line);
      const totalCost = cost.purchaseMinor + cost.allocatedMinor;
      return {
        invoiceId: line.invoiceId,
        invoiceNumber: invoiceNumber.get(line.invoiceId) ?? '',
        productId: line.productId,
        sku: line.sku,
        name: line.name,
        specification: line.specification,
        category: line.category || '—',
        quantity: line.quantity,
        salePrice: money(line.lineTotalMinor),
        purchaseCost: money(cost.purchaseMinor),
        allocatedCost: money(cost.allocatedMinor),
        totalCost: money(totalCost),
        profit: money(line.lineTotalMinor - totalCost),
        marginPercent: margin(line.lineTotalMinor - totalCost, line.lineTotalMinor),
        missingCost: !line.purchaseCost,
      };
    })
    .sort((a, b) => b.profit - a.profit);

  const categories = new Map<string, { itemCount: number; sale: number; cost: number }>();
  for (const line of soldLines) {
    const key = line.category || '—';
    const cost = lineCost(line);
    const entry = categories.get(key) ?? { itemCount: 0, sale: 0, cost: 0 };
    entry.itemCount += 1;
    entry.sale += line.lineTotalMinor;
    entry.cost += cost.purchaseMinor + cost.allocatedMinor;
    categories.set(key, entry);
  }

  const months = new Map<string, { invoiceCount: number; revenue: number; cost: number }>();
  for (const invoice of thb) {
    const key = invoice.paidDate.slice(0, 7);
    const cost = costByInvoice.get(invoice.id);
    const entry = months.get(key) ?? { invoiceCount: 0, revenue: 0, cost: 0 };
    entry.invoiceCount += 1;
    entry.revenue += invoice.grandTotalMinor - invoice.vatMinor;
    entry.cost += (cost?.purchase ?? 0) + (cost?.allocated ?? 0);
    months.set(key, entry);
  }

  const sum = (pick: (invoice: PaidInvoiceRow) => number) => thb.reduce((total, invoice) => total + pick(invoice), 0);
  const revenue = sum((invoice) => invoice.grandTotalMinor - invoice.vatMinor);
  const purchase = [...costByInvoice.values()].reduce((total, entry) => total + entry.purchase, 0);
  const allocated = [...costByInvoice.values()].reduce((total, entry) => total + entry.allocated, 0);
  const openThb = open.filter((invoice) => invoice.currency === 'THB');
  const issued = openThb.filter((invoice) => invoice.status === 'ISSUED');
  const deposit = openThb.filter((invoice) => invoice.status === 'DEPOSIT_COMPLETE');
  const total = (rows: OpenInvoiceRow[], pick: (row: OpenInvoiceRow) => number) => rows.reduce((acc, row) => acc + pick(row), 0);

  return {
    from: range.from,
    to: range.to,
    currency: 'THB' as const,
    summary: {
      invoiceCount: thb.length,
      itemCount: soldLines.length,
      productSales: money(sum((invoice) => invoice.subtotalMinor - invoice.discountMinor)),
      charges: money(sum((invoice) => invoice.chargesMinor)),
      netRevenue: money(revenue),
      vat: money(sum((invoice) => invoice.vatMinor)),
      grossTotal: money(sum((invoice) => invoice.grandTotalMinor)),
      purchaseCost: money(purchase),
      allocatedCost: money(allocated),
      totalCost: money(purchase + allocated),
      grossProfit: money(revenue - purchase - allocated),
      marginPercent: margin(revenue - purchase - allocated, revenue),
      averageInvoice: thb.length ? money(revenue / thb.length) : 0,
      missingCostCount: productRows.filter((row) => row.missingCost).length,
    },
    open: {
      issuedCount: issued.length,
      issuedTotal: money(total(issued, (row) => row.grandTotalMinor)),
      depositCount: deposit.length,
      depositTotal: money(total(deposit, (row) => row.grandTotalMinor)),
      depositReceived: money(total(deposit, (row) => row.depositMinor)),
      balanceDue: money(
        total(issued, (row) => row.grandTotalMinor - (row.whtMinor ?? 0)) +
          total(deposit, (row) => Math.max(0, row.grandTotalMinor - (row.whtMinor ?? 0) - row.depositMinor)),
      ),
    },
    excluded: excluded.map((invoice) => ({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      currency: invoice.currency,
      grossTotal: money(invoice.grandTotalMinor),
    })),
    monthly: [...months.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, entry]) => ({
        month,
        invoiceCount: entry.invoiceCount,
        netRevenue: money(entry.revenue),
        totalCost: money(entry.cost),
        grossProfit: money(entry.revenue - entry.cost),
        marginPercent: margin(entry.revenue - entry.cost, entry.revenue),
      })),
    categories: [...categories.entries()]
      .map(([category, entry]) => ({
        category,
        itemCount: entry.itemCount,
        salePrice: money(entry.sale),
        totalCost: money(entry.cost),
        profit: money(entry.sale - entry.cost),
        marginPercent: margin(entry.sale - entry.cost, entry.sale),
      }))
      .sort((a, b) => b.salePrice - a.salePrice),
    invoices: invoiceRows,
    products: productRows,
  };
}
