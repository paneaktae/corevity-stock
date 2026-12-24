import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from './auth';
import {
  buildSalesReport,
  type OpenInvoiceRow,
  type PaidInvoiceRow,
  type SoldLineRow,
} from '../shared/sales-report';
import { parse, todayBangkok } from './quotations';
import { ensureCommissionNotes } from './commission';

const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

// Paid invoices with the Bangkok date they were marked PAYMENT_COMPLETE, limited to the range.
const PAID_IN_RANGE = `WITH paid AS (
  SELECT i.*, q.quotation_number,
    (SELECT MIN(h.created_at) FROM invoice_status_history h WHERE h.invoice_id=i.id AND h.to_status='PAYMENT_COMPLETE') AS paid_at
  FROM invoices i JOIN quotations q ON q.id=i.quotation_id
  WHERE i.status='PAYMENT_COMPLETE'
), ranged AS (
  SELECT *, date(COALESCE(paid_at, updated_at), '+7 hours') AS paid_date FROM paid
  WHERE date(COALESCE(paid_at, updated_at), '+7 hours') BETWEEN ? AND ?
)`;

export const reportRoutes = new Hono<AppEnv>();

/** Detailed sales summary from paid invoices with product costs. */
reportRoutes.get('/sales', async (c) => {
  const today = todayBangkok();
  const from = c.req.query('from') || `${today.slice(0, 7)}-01`;
  const to = c.req.query('to') || today;
  if (!validDate(from) || !validDate(to) || from > to)
    throw new HTTPException(422, { message: 'Choose a valid date range.' });
  const database = c.env.DB;
  await ensureCommissionNotes(database);
  const commissions = await database
    .prepare(
      `${PAID_IN_RANGE} SELECT c.invoice_id AS invoiceId, c.commission_minor - COALESCE((SELECT SUM(x.amount_minor) FROM commission_note_expenses x WHERE x.note_id=c.id),0) AS commissionMinor FROM commission_notes c JOIN ranged r ON r.id=c.invoice_id`,
    )
    .bind(from, to)
    .all<{ invoiceId: string; commissionMinor: number }>();
  const [invoices, lines, open] = await Promise.all([
    database
      .prepare(
        `${PAID_IN_RANGE} SELECT id, invoice_number, quotation_number, customer_snapshot, currency, COALESCE(paid_at, updated_at) AS paid_at, paid_date, subtotal_minor, discount_minor, delivery_fee_minor + installation_fee_minor + other_charges_minor AS charges_minor, vat_minor, grand_total_minor FROM ranged`,
      )
      .bind(from, to)
      .all<{
        id: string;
        invoice_number: string;
        quotation_number: string;
        customer_snapshot: string;
        currency: string;
        paid_at: string;
        paid_date: string;
        subtotal_minor: number;
        discount_minor: number;
        charges_minor: number;
        vat_minor: number;
        grand_total_minor: number;
      }>(),
    database
      .prepare(
        `${PAID_IN_RANGE} SELECT ii.invoice_id, ii.product_id, ii.sku_snapshot, ii.product_name_snapshot, ii.quantity, ii.line_total_minor,
          COALESCE(p.target_body_part, '') AS specification, COALESCE(p.category, '') AS category,
          COALESCE(s.purchase_cost, p.purchase_cost) AS purchase_cost,
          COALESCE((SELECT SUM(a.allocated_thb_minor) FROM expense_allocations a JOIN expenses e ON e.id=a.expense_id AND e.voided_at IS NULL WHERE a.product_id=ii.product_id), 0) AS allocated_minor
        FROM invoice_items ii
        JOIN ranged r ON r.id=ii.invoice_id
        LEFT JOIN products p ON p.id=ii.product_id
        LEFT JOIN product_sales s ON s.product_id=ii.product_id AND s.invoice_id=ii.invoice_id
        ORDER BY ii.invoice_id, ii.sort_order`,
      )
      .bind(from, to)
      .all<{
        invoice_id: string;
        product_id: string | null;
        sku_snapshot: string;
        product_name_snapshot: string;
        quantity: number;
        line_total_minor: number;
        specification: string;
        category: string;
        purchase_cost: number | null;
        allocated_minor: number;
      }>(),
    database
      .prepare(
        "SELECT status, currency, grand_total_minor AS grandTotalMinor, deposit_minor AS depositMinor, wht_minor AS whtMinor FROM invoices WHERE status IN ('ISSUED','DEPOSIT_COMPLETE')",
      )
      .all<OpenInvoiceRow>(),
  ]);
  const paid: PaidInvoiceRow[] = invoices.results.map((row) => {
    const customer = parse<{ name?: string; companyName?: string }>(row.customer_snapshot, {});
    return {
      id: row.id,
      invoiceNumber: row.invoice_number,
      quotationNumber: row.quotation_number,
      customerName: customer.companyName || customer.name || '',
      currency: row.currency,
      paidAt: row.paid_at,
      paidDate: row.paid_date,
      subtotalMinor: row.subtotal_minor,
      discountMinor: row.discount_minor,
      chargesMinor: row.charges_minor,
      vatMinor: row.vat_minor,
      grandTotalMinor: row.grand_total_minor,
    };
  });
  const sold: SoldLineRow[] = lines.results.map((row) => ({
    invoiceId: row.invoice_id,
    productId: row.product_id,
    sku: row.sku_snapshot,
    name: row.product_name_snapshot,
    specification: row.specification,
    category: row.category,
    quantity: row.quantity,
    lineTotalMinor: row.line_total_minor,
    purchaseCost: row.purchase_cost,
    allocatedMinor: row.allocated_minor,
  }));
  return c.json({
    ...buildSalesReport({ from, to }, paid, sold, open.results),
    commission: {
      count: commissions.results.length,
      total: commissions.results.reduce((sum, row) => sum + row.commissionMinor, 0) / 100,
      byInvoice: Object.fromEntries(
        commissions.results.map((row) => [row.invoiceId, row.commissionMinor / 100]),
      ),
    },
  });
});
