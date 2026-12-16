import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from './auth';
import {
  COMMISSION_RATE_PERCENT,
  calculateCommission,
  commissionData,
  commissionReceivedInput,
  commissionState,
  type CommissionData,
  type CommissionListItem,
  type CommissionNote,
} from '../shared/commission';
import { parse, todayBangkok } from './quotations';

function fail(status: 404 | 422, message: string): never {
  throw new HTTPException(status, { message });
}

/** Bangkok date the invoice was marked PAYMENT_COMPLETE. */
const PAID_DATE = `date(COALESCE((SELECT MIN(h.created_at) FROM invoice_status_history h WHERE h.invoice_id=i.id AND h.to_status='PAYMENT_COMPLETE'), i.updated_at), '+7 hours')`;

type SourceInvoice = {
  id: string;
  paid_date: string;
  discount_minor: number;
  delivery_fee_minor: number;
  installation_fee_minor: number;
  other_charges_minor: number;
  vat_minor: number;
  vat_enabled: number;
  tax_mode: string;
};
type SourceLine = {
  product_name_snapshot: string;
  sku_snapshot: string;
  line_total_minor: number;
  purchase_cost: number | null;
  allocated_minor: number;
};

/** The figures of a paid invoice, as the starting point of its commission note. */
async function figuresFromInvoice(database: D1Database, invoice: SourceInvoice): Promise<CommissionData> {
  const lines = await database
    .prepare(
      `SELECT ii.product_name_snapshot, ii.sku_snapshot, ii.line_total_minor,
        COALESCE(s.purchase_cost, p.purchase_cost) AS purchase_cost,
        COALESCE((SELECT SUM(a.allocated_thb_minor) FROM expense_allocations a JOIN expenses e ON e.id=a.expense_id AND e.voided_at IS NULL WHERE a.product_id=ii.product_id), 0) AS allocated_minor
       FROM invoice_items ii
       LEFT JOIN products p ON p.id=ii.product_id
       LEFT JOIN product_sales s ON s.product_id=ii.product_id AND s.invoice_id=ii.invoice_id
       WHERE ii.invoice_id=? ORDER BY ii.sort_order, ii.rowid`,
    )
    .bind(invoice.id)
    .all<SourceLine>();
  return {
    lines: lines.results.map((line) => ({
      name: line.product_name_snapshot,
      sku: line.sku_snapshot,
      sale: line.line_total_minor / 100,
      cost: line.purchase_cost ?? 0,
    })),
    charges:
      (invoice.delivery_fee_minor + invoice.installation_fee_minor + invoice.other_charges_minor) / 100,
    discount: invoice.discount_minor / 100,
    vatIncluded: invoice.vat_enabled && invoice.tax_mode === 'INCLUSIVE' ? invoice.vat_minor / 100 : 0,
    transportCost: 0,
    repairCost: 0,
    // Expenses already allocated to these products in Expenses.
    otherCost: lines.results.reduce((sum, line) => sum + line.allocated_minor, 0) / 100,
    ratePercent: COMMISSION_RATE_PERCENT,
    profitOverride: null,
    commissionOverride: null,
    notes: '',
  };
}

const SOURCE_COLUMNS = `i.id, ${PAID_DATE} AS paid_date, i.discount_minor, i.delivery_fee_minor, i.installation_fee_minor, i.other_charges_minor, i.vat_minor, i.vat_enabled, i.tax_mode`;

/**
 * Creates the missing notes for paid THB invoices. Runs when an invoice is paid,
 * and again when notes or reports are read, so earlier paid invoices get one too.
 */
export async function ensureCommissionNotes(database: D1Database) {
  const missing = await database
    .prepare(
      `SELECT ${SOURCE_COLUMNS} FROM invoices i WHERE i.status='PAYMENT_COMPLETE' AND i.currency='THB'
       AND NOT EXISTS(SELECT 1 FROM commission_notes c WHERE c.invoice_id=i.id) ORDER BY paid_date, i.invoice_number`,
    )
    .all<SourceInvoice>();
  for (const invoice of missing.results) {
    const data = await figuresFromInvoice(database, invoice);
    const totals = calculateCommission(data);
    const year = invoice.paid_date.slice(0, 4);
    const now = new Date().toISOString();
    await database
      .prepare(
        `INSERT OR IGNORE INTO commission_notes(id,note_number,invoice_id,data,profit_minor,commission_minor,created_at,updated_at)
         VALUES(?, 'COM-' || ? || '-' || printf('%04d', COALESCE((SELECT MAX(CAST(substr(note_number,10) AS INTEGER)) FROM commission_notes WHERE substr(note_number,5,4)=?),0)+1), ?,?,?,?,?,?)`,
      )
      .bind(crypto.randomUUID(), year, year, invoice.id, JSON.stringify(data), totals.profitMinor, totals.commissionMinor, now, now)
      .run();
  }
}

type NoteRow = {
  id: string;
  note_number: string;
  invoice_id: string;
  invoice_number: string;
  customer_snapshot: string;
  paid_date: string;
  data: string;
  profit_minor: number;
  commission_minor: number;
  edited: number;
  updated_at: string;
  updated_by: string;
  received_date: string | null;
  delivered_date: string | null;
};
// Set only when every invoice line is on a delivery note marked DELIVERED.
const DELIVERED_DATE = `CASE WHEN EXISTS(SELECT 1 FROM invoice_items ii WHERE ii.invoice_id=i.id)
  AND NOT EXISTS(SELECT 1 FROM invoice_items ii WHERE ii.invoice_id=i.id AND NOT EXISTS(
    SELECT 1 FROM delivery_note_items di JOIN delivery_notes d ON d.id=di.delivery_note_id
    WHERE di.invoice_item_id=ii.id AND di.active=1 AND d.status='DELIVERED'))
  THEN (SELECT date(MAX(d.delivered_at), '+7 hours') FROM delivery_notes d WHERE d.invoice_id=i.id AND d.status='DELIVERED') END`;
const noteSql = `SELECT c.*, i.invoice_number, i.customer_snapshot, ${PAID_DATE} AS paid_date, ${DELIVERED_DATE} AS delivered_date
  FROM commission_notes c JOIN invoices i ON i.id=c.invoice_id`;
function toListItem(row: NoteRow): CommissionListItem {
  const customer = parse<{ name?: string; companyName?: string }>(row.customer_snapshot, {});
  return {
    id: row.id,
    noteNumber: row.note_number,
    invoiceId: row.invoice_id,
    invoiceNumber: row.invoice_number,
    customerName: customer.companyName || customer.name || '',
    paidDate: row.paid_date,
    sale: calculateCommission(JSON.parse(row.data) as CommissionData).sale,
    profit: row.profit_minor / 100,
    commission: row.commission_minor / 100,
    edited: !!row.edited,
    deliveredDate: row.delivered_date,
    receivedDate: row.received_date,
    ...commissionState(
      { paidDate: row.paid_date, deliveredDate: row.delivered_date, receivedDate: row.received_date, commission: row.commission_minor / 100 },
      todayBangkok(),
    ),
  };
}
async function getNote(database: D1Database, noteId: string): Promise<CommissionNote> {
  const row = await database.prepare(`${noteSql} WHERE c.id=?`).bind(noteId).first<NoteRow>();
  if (!row) fail(404, 'Commission note not found.');
  return {
    ...toListItem(row),
    data: JSON.parse(row.data) as CommissionData,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  };
}
async function save(database: D1Database, noteId: string, data: CommissionData, edited: boolean, email: string) {
  const totals = calculateCommission(data);
  await database
    .prepare('UPDATE commission_notes SET data=?,profit_minor=?,commission_minor=?,edited=?,updated_at=?,updated_by=? WHERE id=?')
    .bind(JSON.stringify(data), totals.profitMinor, totals.commissionMinor, edited ? 1 : 0, new Date().toISOString(), email, noteId)
    .run();
}

export const commissionRoutes = new Hono<AppEnv>();

commissionRoutes.get('/', async (c) => {
  await ensureCommissionNotes(c.env.DB);
  const rows = await c.env.DB.prepare(`${noteSql} ORDER BY paid_date DESC, c.note_number DESC`).all<NoteRow>();
  return c.json(rows.results.map(toListItem));
});
commissionRoutes.get('/:id', async (c) => c.json(await getNote(c.env.DB, c.req.param('id'))));
commissionRoutes.patch('/:id', async (c) => {
  const data = commissionData.parse(await c.req.json());
  const note = await getNote(c.env.DB, c.req.param('id'));
  await save(c.env.DB, note.id, data, true, c.get('email'));
  return c.json(await getNote(c.env.DB, note.id));
});
commissionRoutes.post('/:id/received', async (c) => {
  const { receivedDate } = commissionReceivedInput.parse(await c.req.json());
  const note = await getNote(c.env.DB, c.req.param('id'));
  if (receivedDate && receivedDate > todayBangkok())
    fail(422, 'The received date cannot be in the future.');
  await c.env.DB.prepare('UPDATE commission_notes SET received_date=?,received_by=? WHERE id=?')
    .bind(receivedDate, receivedDate ? c.get('email') : '', note.id)
    .run();
  return c.json(await getNote(c.env.DB, note.id));
});
/** Throws away manual edits and reads the figures from the invoice and Inventory again. */
commissionRoutes.post('/:id/reset', async (c) => {
  const note = await getNote(c.env.DB, c.req.param('id'));
  const invoice = await c.env.DB.prepare(`SELECT ${SOURCE_COLUMNS} FROM invoices i WHERE i.id=?`)
    .bind(note.invoiceId)
    .first<SourceInvoice>();
  if (!invoice) fail(404, 'Invoice not found.');
  await save(c.env.DB, note.id, await figuresFromInvoice(c.env.DB, invoice), false, c.get('email'));
  return c.json(await getNote(c.env.DB, note.id));
});
