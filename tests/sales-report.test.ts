import { describe, expect, it } from 'vitest';
import { buildSalesReport, type PaidInvoiceRow, type SoldLineRow } from '../shared/sales-report';

const invoice = (overrides: Partial<PaidInvoiceRow>): PaidInvoiceRow => ({
  id: 'inv-1', invoiceNumber: 'INV-2026-0001', quotationNumber: 'QT-2026-0001', customerName: 'Gym A',
  currency: 'THB', paidAt: '2026-11-10T03:00:00.000Z', paidDate: '2026-11-10',
  subtotalMinor: 3000000, discountMinor: 100000, chargesMinor: 50000, vatMinor: 206500, grandTotalMinor: 3156500,
  ...overrides,
});
const line = (overrides: Partial<SoldLineRow>): SoldLineRow => ({
  invoiceId: 'inv-1', productId: 'p1', sku: 'SKU-1', name: 'Leg press', specification: 'Leg Press', category: 'Plate Load',
  quantity: 1, lineTotalMinor: 2000000, purchaseCost: 12000, allocatedMinor: 50000, ...overrides,
});

describe('sales report', () => {
  it('computes revenue before VAT, product cost with allocations, profit and margin', () => {
    const report = buildSalesReport(
      { from: '2026-11-01', to: '2026-11-30' },
      [invoice({})],
      [line({}), line({ productId: 'p2', sku: 'SKU-2', name: 'Bench', category: 'Bench', lineTotalMinor: 1000000, purchaseCost: 4000, allocatedMinor: 0 })],
      [
        { status: 'ISSUED', currency: 'THB', grandTotalMinor: 500000, depositMinor: 0 },
        { status: 'DEPOSIT_COMPLETE', currency: 'THB', grandTotalMinor: 1000000, depositMinor: 300000 },
      ],
    );
    // Revenue = 31,565 − 2,065 VAT = 29,500; cost = 12,000 + 500 + 4,000 = 16,500.
    expect(report.summary).toMatchObject({
      invoiceCount: 1, itemCount: 2, productSales: 29000, charges: 500, netRevenue: 29500, vat: 2065,
      grossTotal: 31565, purchaseCost: 16000, allocatedCost: 500, totalCost: 16500, grossProfit: 13000,
      marginPercent: 44.1, averageInvoice: 29500, missingCostCount: 0,
    });
    expect(report.invoices[0]).toMatchObject({ customerName: 'Gym A', grossProfit: 13000, itemCount: 2 });
    expect(report.products.map((p) => [p.sku, p.profit])).toEqual([['SKU-1', 7500], ['SKU-2', 6000]]);
    expect(report.categories.map((c) => c.category)).toEqual(['Plate Load', 'Bench']);
    expect(report.monthly).toEqual([{ month: '2026-11', invoiceCount: 1, netRevenue: 29500, totalCost: 16500, grossProfit: 13000, marginPercent: 44.1 }]);
    expect(report.open).toEqual({ issuedCount: 1, issuedTotal: 5000, depositCount: 1, depositTotal: 10000, depositReceived: 3000, balanceDue: 12000 });
  });

  it('flags products without a purchase cost and leaves non-THB invoices out of the totals', () => {
    const report = buildSalesReport(
      { from: '2026-11-01', to: '2026-11-30' },
      [invoice({}), invoice({ id: 'inv-usd', invoiceNumber: 'INV-2026-0002', currency: 'USD', grandTotalMinor: 100000, vatMinor: 0 })],
      [line({ purchaseCost: 0, allocatedMinor: 0 }), line({ invoiceId: 'inv-usd', productId: 'p9' })],
      [],
    );
    expect(report.summary.invoiceCount).toBe(1);
    expect(report.summary.missingCostCount).toBe(1);
    expect(report.products[0].missingCost).toBe(true);
    expect(report.excluded).toEqual([{ id: 'inv-usd', invoiceNumber: 'INV-2026-0002', currency: 'USD', grossTotal: 1000 }]);
  });
});
