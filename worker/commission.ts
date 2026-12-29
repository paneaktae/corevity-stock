import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { isWorkspaceAdmin, type AppEnv, type Bindings } from './auth';
import { listSalespeople } from './salespeople';
import { lineConfigured, lineRequest } from './services/line';
import { salespersonName } from '../shared/schemas';
import {
  COMMISSION_RATE_PERCENT,
  calculateCommission,
  commissionData,
  commissionReceivedInput,
  commissionState,
  commissionImageLimit,
  commissionImageMaxBytes,
  commissionPayoutInput,
  commissionRecipientsInput,
  redistributeShares,
  commissionShareAmount,
  commissionSlipLinkDays,
  commissionSlipMaxBytes,
  commissionSlipPreviewMaxBytes,
  type CommissionPayout,
  type PayoutNotice,
  type CommissionData,
  type CommissionExpense,
  type CommissionImage,
  type CommissionInvoice,
  type CommissionListItem,
  type CommissionNote,
  type CommissionShare,
} from '../shared/commission';
import { parse, todayBangkok } from './quotations';
import { attachmentMime } from './finance';

function fail(status: 403 | 404 | 409 | 422, message: string): never {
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
  wht_enabled: number;
  wht_minor: number;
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

/** Always the invoice's own figures; they cannot be typed in on the note. */
const invoiceFees = (invoice: SourceInvoice) => ({
  charges: (invoice.delivery_fee_minor + invoice.installation_fee_minor + invoice.other_charges_minor) / 100,
  vatIncluded: invoice.vat_enabled && invoice.tax_mode === 'INCLUSIVE' ? invoice.vat_minor / 100 : 0,
  withholdingTax: invoice.wht_enabled ? invoice.wht_minor / 100 : 0,
});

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
    ...invoiceFees(invoice),
    discount: invoice.discount_minor / 100,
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

const SOURCE_COLUMNS = `i.id, ${PAID_DATE} AS paid_date, i.discount_minor, i.delivery_fee_minor, i.installation_fee_minor, i.other_charges_minor, i.vat_minor, i.vat_enabled, i.tax_mode, i.wht_enabled, i.wht_minor`;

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
  await syncInvoiceFees(database);
}

/** Brings the fees and taxes of notes whose commission is not received yet in line with their invoice. */
async function syncInvoiceFees(database: D1Database) {
  const open = await database
    .prepare(
      `SELECT ${SOURCE_COLUMNS}, c.id AS note_id, c.note_number, c.data FROM commission_notes c JOIN invoices i ON i.id=c.invoice_id
       WHERE c.received_date IS NULL AND (
         ROUND(json_extract(c.data,'$.charges')*100) <> i.delivery_fee_minor+i.installation_fee_minor+i.other_charges_minor
         OR ROUND(json_extract(c.data,'$.vatIncluded')*100) <> CASE WHEN i.vat_enabled=1 AND i.tax_mode='INCLUSIVE' THEN i.vat_minor ELSE 0 END
         OR ROUND(COALESCE(json_extract(c.data,'$.withholdingTax'),0)*100) <> CASE WHEN i.wht_enabled=1 THEN i.wht_minor ELSE 0 END)`,
    )
    .all<SourceInvoice & { note_id: string; note_number: string; data: string }>();
  for (const row of open.results) {
    const data = { ...(JSON.parse(row.data) as CommissionData), ...invoiceFees(row) };
    const totals = calculateCommission(data);
    const now = new Date().toISOString();
    try {
      // The old figures in the condition keep an edit saved in the meantime.
      await database.batch([
        database
          .prepare('INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) SELECT ?,?,id,?,?,?,? FROM commission_notes WHERE id=? AND received_date IS NULL AND data=?')
          .bind(crypto.randomUUID(), 'commission_note', 'updated', `${row.note_number}: fees and taxes taken from the invoice`, 'system', now, row.note_id, row.data),
        database
          .prepare('UPDATE commission_notes SET data=?,profit_minor=?,commission_minor=?,updated_at=? WHERE id=? AND received_date IS NULL AND data=?')
          .bind(JSON.stringify(data), totals.profitMinor, totals.commissionMinor, now, row.note_id, row.data),
      ]);
    } catch (error) {
      // Selected expenses need the present commission: the note stays as it is and shows the difference.
      if (!String(error).includes('Expenses exceed the commission')) throw error;
    }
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
  deducted_minor: number;
  edited: number;
  updated_at: string;
  updated_by: string;
  received_date: string | null;
  delivered_date: string | null;
  shares: string | null;
  payouts: string;
  excluded_sales: string;
};
// Set only when every invoice line is on a delivery note marked DELIVERED.
const DELIVERED_DATE = `CASE WHEN EXISTS(SELECT 1 FROM invoice_items ii WHERE ii.invoice_id=i.id)
  AND NOT EXISTS(SELECT 1 FROM invoice_items ii WHERE ii.invoice_id=i.id AND NOT EXISTS(
    SELECT 1 FROM delivery_note_items di JOIN delivery_notes d ON d.id=di.delivery_note_id
    WHERE di.invoice_item_id=ii.id AND di.active=1 AND d.status='DELIVERED'))
  THEN (SELECT date(MAX(d.delivered_at), '+7 hours') FROM delivery_notes d WHERE d.invoice_id=i.id AND d.status='DELIVERED') END`;
const noteSql = `SELECT c.*,
  COALESCE((SELECT SUM(x.amount_minor) FROM commission_note_expenses x WHERE x.note_id=c.id),0) AS deducted_minor,
  (SELECT json_group_array(json_object('email', p.email, 'amount', p.amount_minor / 100.0, 'paidDate', p.paid_date, 'slipId', p.slip_id)) FROM commission_payouts p WHERE p.note_id=c.id) AS payouts, i.invoice_number, i.customer_snapshot, ${PAID_DATE} AS paid_date, ${DELIVERED_DATE} AS delivered_date
  FROM commission_notes c JOIN invoices i ON i.id=c.invoice_id`;
async function currentShares(env: Bindings): Promise<CommissionShare[]> {
  return (await listSalespeople(env)).map((sale) => ({ email: sale.email, name: salespersonName(sale), percent: sale.commissionPercent }));
}
function toListItem(row: NoteRow, current: CommissionShare[]): CommissionListItem {
  const customer = parse<{ name?: string; companyName?: string }>(row.customer_snapshot, {});
  const excluded = JSON.parse(row.excluded_sales) as string[];
  return {
    id: row.id,
    noteNumber: row.note_number,
    invoiceId: row.invoice_id,
    invoiceNumber: row.invoice_number,
    customerName: customer.companyName || customer.name || '',
    paidDate: row.paid_date,
    sale: calculateCommission(JSON.parse(row.data) as CommissionData).sale,
    profit: row.profit_minor / 100,
    commission: (row.commission_minor - row.deducted_minor) / 100,
    deducted: row.deducted_minor / 100,
    edited: !!row.edited,
    deliveredDate: row.delivered_date,
    receivedDate: row.received_date,
    shares: row.received_date && row.shares ? (JSON.parse(row.shares) as CommissionShare[]) : redistributeShares(current, excluded),
    excluded,
    payouts: JSON.parse(row.payouts) as CommissionPayout[],
    ...commissionState(
      // The whole commission is still to be received, even when expenses use all of it.
      { paidDate: row.paid_date, deliveredDate: row.delivered_date, receivedDate: row.received_date, commission: row.commission_minor / 100 },
      todayBangkok(),
    ),
  };
}
type ExpenseChoiceRow = {
  id: string; expense_number: string; expense_date: string; description: string; vendor: string;
  category_name: string; due_date: string | null; amount_minor: number; in_cost: number;
};
/** Expenses on the note, or the unpaid ones that are on no note yet. */
async function noteExpenses(database: D1Database, noteId: string, selected: boolean): Promise<CommissionExpense[]> {
  const rows = await database
    .prepare(
      `SELECT e.id,e.expense_number,e.expense_date,e.description,e.vendor,k.name AS category_name,e.due_date,
        COALESCE(x.amount_minor,e.converted_thb_minor) AS amount_minor,
        EXISTS(SELECT 1 FROM expense_allocations a JOIN invoice_items ii ON ii.product_id=a.product_id JOIN commission_notes c ON c.invoice_id=ii.invoice_id WHERE a.expense_id=e.id AND c.id=?1) AS in_cost
       FROM expenses e JOIN expense_categories k ON k.id=e.category_id LEFT JOIN commission_note_expenses x ON x.expense_id=e.id
       WHERE ${selected ? 'x.note_id=?1' : 'x.note_id IS NULL AND e.voided_at IS NULL AND NOT EXISTS(SELECT 1 FROM expense_payments p WHERE p.expense_id=e.id)'}
       ORDER BY e.expense_date DESC,e.expense_number DESC`,
    )
    .bind(noteId)
    .all<ExpenseChoiceRow>();
  return rows.results.map((row) => ({
    id: row.id, expenseNumber: row.expense_number, expenseDate: row.expense_date, description: row.description, vendor: row.vendor,
    categoryName: row.category_name, dueDate: row.due_date, amount: row.amount_minor / 100, inCost: !!row.in_cost,
  }));
}
async function invoicePayment(database: D1Database, invoiceId: string): Promise<CommissionInvoice> {
  const row = (await database
    .prepare('SELECT grand_total_minor AS total, CASE WHEN vat_enabled=1 THEN vat_minor ELSE 0 END AS vat FROM invoices WHERE id=?')
    .bind(invoiceId)
    .first<{ total: number; vat: number }>())!;
  return { grandTotal: row.total / 100, vat: row.vat / 100 };
}
async function getNote(env: Bindings, noteId: string): Promise<CommissionNote> {
  const database = env.DB;
  const row = await database.prepare(`${noteSql} WHERE c.id=?`).bind(noteId).first<NoteRow>();
  if (!row) fail(404, 'Commission note not found.');
  const images = await database
    .prepare('SELECT id,file_name,mime_type,file_size,created_by,created_at FROM commission_note_images WHERE note_id=? ORDER BY created_at, id')
    .bind(noteId)
    .all<{ id: string; file_name: string; mime_type: string; file_size: number; created_by: string; created_at: string }>();
  return {
    ...toListItem(row, await currentShares(env)),
    data: JSON.parse(row.data) as CommissionData,
    invoice: await invoicePayment(database, row.invoice_id),
    expenses: row.deducted_minor ? await noteExpenses(database, noteId, true) : [],
    images: images.results.map((image): CommissionImage => ({
      id: image.id, fileName: image.file_name, mimeType: image.mime_type, fileSize: image.file_size, createdBy: image.created_by, createdAt: image.created_at,
    })),
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  };
}
/** Turns the messages of the database guards into answers for the user. */
function expenseConflict(error: unknown): never {
  const message = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ''}` : '';
  if (/Expenses exceed the commission/.test(message)) fail(422, 'The selected expenses cannot be more than the commission.');
  if (/Commission already received/.test(message)) fail(409, 'Mark the commission as not received before changing its expenses.');
  if (/Expense is not unpaid|UNIQUE/.test(message)) fail(409, 'This expense was paid, voided or selected on another note. Refresh and try again.');
  throw error;
}
const PAID_NOTE = 'Remove the salesperson payments of this note first.';
async function save(database: D1Database, noteId: string, data: CommissionData, edited: boolean, email: string) {
  const totals = calculateCommission(data);
  await database
    .prepare('UPDATE commission_notes SET data=?,profit_minor=?,commission_minor=?,edited=?,updated_at=?,updated_by=? WHERE id=?')
    .bind(JSON.stringify(data), totals.profitMinor, totals.commissionMinor, edited ? 1 : 0, new Date().toISOString(), email, noteId)
    .run()
    .catch(expenseConflict);
}

export const commissionRoutes = new Hono<AppEnv>();

commissionRoutes.get('/', async (c) => {
  await ensureCommissionNotes(c.env.DB);
  const rows = await c.env.DB.prepare(`${noteSql} ORDER BY paid_date DESC, c.note_number DESC`).all<NoteRow>();
  const current = await currentShares(c.env);
  return c.json(rows.results.map((row) => toListItem(row, current)));
});
/** A slip inside the app: for the administrator and the salesperson it paid. */
commissionRoutes.get('/slips/:slipId', async (c) => {
  const slip = await c.env.DB.prepare('SELECT email,r2_key FROM commission_slips WHERE id=?')
    .bind(c.req.param('slipId'))
    .first<{ email: string; r2_key: string }>();
  if (!slip) fail(404, 'Slip not found.');
  if (!isWorkspaceAdmin(c.env, c.get('email')) && slip.email !== c.get('email').toLowerCase()) fail(403, 'Only the administrator and the paid salesperson can open this slip.');
  const object = await c.env.PRODUCT_IMAGES.get(slip.r2_key);
  if (!object) fail(404, 'Slip not found.');
  return new Response(object.body, {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
});
commissionRoutes.get('/:id', async (c) => c.json(await getNote(c.env, c.req.param('id'))));
commissionRoutes.patch('/:id', async (c) => {
  const data = commissionData.parse(await c.req.json());
  const note = await getNote(c.env, c.req.param('id'));
  if (note.payouts.length) fail(409, PAID_NOTE);
  const invoice = (await c.env.DB.prepare(`SELECT ${SOURCE_COLUMNS} FROM invoices i WHERE i.id=?`).bind(note.invoiceId).first<SourceInvoice>())!;
  await save(c.env.DB, note.id, { ...data, ...invoiceFees(invoice) }, true, c.get('email'));
  return c.json(await getNote(c.env, note.id));
});
/**
 * Pays the selected expenses in full out of the commission. Each statement reads the note's
 * receipt again, so nothing is paid when the update before it did not go through.
 */
function payExpenses(database: D1Database, note: CommissionNote, email: string) {
  const now = new Date().toISOString();
  const due = `FROM commission_note_expenses x JOIN expenses e ON e.id=x.expense_id JOIN commission_notes c ON c.id=x.note_id
    WHERE x.note_id=?1 AND c.received_date IS NOT NULL AND NOT EXISTS(SELECT 1 FROM expense_payments p WHERE p.expense_id=x.expense_id)`;
  return [
    // Correcting the received date moves the payments with it.
    database.prepare('UPDATE expense_payments SET payment_date=(SELECT received_date FROM commission_notes WHERE id=?1) WHERE commission_note_id=?1 AND EXISTS(SELECT 1 FROM commission_notes WHERE id=?1 AND received_date IS NOT NULL)').bind(note.id),
    database.prepare(`INSERT INTO expense_audit_logs(id,expense_id,action,details,actor_email,created_at)
      SELECT lower(hex(randomblob(16))),x.expense_id,'PAID_BY_COMMISSION',json_object('commissionNote',c.note_number,'paymentDate',c.received_date),?2,?3 ${due}`).bind(note.id, email, now),
    database.prepare(`INSERT INTO expense_payments(id,expense_id,amount_minor,payment_date,payment_method,reference_number,idempotency_key,created_by,created_at,commission_note_id)
      SELECT lower(hex(randomblob(16))),x.expense_id,e.amount_minor,c.received_date,'COMMISSION',c.note_number,lower(hex(randomblob(16))),?2,?3,c.id ${due}`).bind(note.id, email, now),
  ];
}
/** The commission was not received after all: its expenses are unpaid again and stay selected. */
function unpayExpenses(database: D1Database, note: CommissionNote, email: string) {
  const paid = `commission_note_id=?1 AND EXISTS(SELECT 1 FROM commission_notes WHERE id=?1 AND received_date IS NULL)`;
  return [
    database.prepare(`INSERT INTO expense_audit_logs(id,expense_id,action,details,actor_email,created_at)
      SELECT lower(hex(randomblob(16))),expense_id,'COMMISSION_PAYMENT_REMOVED',json_object('commissionNote',reference_number),?2,?3 FROM expense_payments WHERE ${paid}`).bind(note.id, email, new Date().toISOString()),
    // Files linked to the payment stay on the expense.
    database.prepare(`UPDATE expense_attachments SET payment_id=NULL WHERE payment_id IN (SELECT id FROM expense_payments WHERE ${paid})`).bind(note.id),
    database.prepare(`DELETE FROM expense_payments WHERE ${paid}`).bind(note.id),
  ];
}
commissionRoutes.post('/:id/received', async (c) => {
  const { receivedDate } = commissionReceivedInput.parse(await c.req.json());
  const note = await getNote(c.env, c.req.param('id'));
  if (receivedDate && receivedDate > todayBangkok())
    fail(422, 'The received date cannot be in the future.');
  if (!receivedDate && note.payouts.length) fail(409, PAID_NOTE);
  // Receiving freezes the shares; correcting the date keeps them.
  const shares = receivedDate ? JSON.stringify(note.shares) : null;
  // Guarded by the selection the shares were worked out from.
  const [updated] = await c.env.DB.batch([
    c.env.DB.prepare('UPDATE commission_notes SET received_date=?,received_by=?,shares=? WHERE id=? AND excluded_sales=?')
      .bind(receivedDate, receivedDate ? c.get('email') : '', shares, note.id, JSON.stringify(note.excluded)),
    ...(receivedDate ? payExpenses : unpayExpenses)(c.env.DB, note, c.get('email')),
  ]);
  if (!updated.meta.changes) fail(409, 'The amounts changed. Refresh and try again.');
  return c.json(await getNote(c.env, note.id));
});
/** Chooses who shares this note; locked once the commission is received. */
commissionRoutes.put('/:id/recipients', async (c) => {
  if (!isWorkspaceAdmin(c.env, c.get('email'))) fail(403, 'Only the workspace administrator can choose who shares a note.');
  const input = commissionRecipientsInput.parse(await c.req.json());
  const note = await getNote(c.env, c.req.param('id'));
  const team = (await currentShares(c.env)).filter((share) => share.percent > 0);
  const excluded = [...new Set(input.excluded)].filter((email) => team.some((share) => share.email === email)).sort();
  if (team.length && excluded.length >= team.length) fail(422, 'Keep at least one salesperson on the note.');
  const updated = await c.env.DB.prepare('UPDATE commission_notes SET excluded_sales=? WHERE id=? AND received_date IS NULL')
    .bind(JSON.stringify(excluded), note.id)
    .run();
  if (!updated.meta.changes) fail(409, 'Mark the commission as not received before changing who shares it.');
  await c.env.DB.prepare('INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) VALUES(?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(), 'commission_note', note.id, 'updated', `Salespeople left out: ${excluded.join(', ') || 'none'}`, c.get('email'), new Date().toISOString())
    .run();
  return c.json(await getNote(c.env, note.id));
});
/** Unpaid expenses that can still be taken off this note's commission. */
commissionRoutes.get('/:id/expenses', async (c) => c.json(await noteExpenses(c.env.DB, c.req.param('id'), false)));
commissionRoutes.put('/:id/expenses/:expenseId', async (c) => {
  const note = await getNote(c.env, c.req.param('id'));
  const expenseId = c.req.param('expenseId');
  if (note.expenses.some((expense) => expense.id === expenseId)) return c.json(note);
  const now = new Date().toISOString();
  const [added] = await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO commission_note_expenses(expense_id,note_id,amount_minor,created_by,created_at) SELECT id,?,converted_thb_minor,?,? FROM expenses WHERE id=?')
      .bind(note.id, c.get('email'), now, expenseId),
    c.env.DB.prepare("INSERT INTO expense_audit_logs(id,expense_id,action,details,actor_email,created_at) SELECT ?,id,'COMMISSION_SELECTED',?,?,? FROM expenses WHERE id=?")
      .bind(crypto.randomUUID(), JSON.stringify({ commissionNote: note.noteNumber }), c.get('email'), now, expenseId),
  ]).catch(expenseConflict);
  if (!added.meta.changes) fail(404, 'Expense not found.');
  return c.json(await getNote(c.env, note.id));
});
commissionRoutes.delete('/:id/expenses/:expenseId', async (c) => {
  const note = await getNote(c.env, c.req.param('id'));
  const expenseId = c.req.param('expenseId');
  if (!note.expenses.some((expense) => expense.id === expenseId)) return c.json(note);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM commission_note_expenses WHERE note_id=? AND expense_id=?').bind(note.id, expenseId),
    c.env.DB.prepare("INSERT INTO expense_audit_logs(id,expense_id,action,details,actor_email,created_at) VALUES(?,?,'COMMISSION_REMOVED',?,?,?)")
      .bind(crypto.randomUUID(), expenseId, JSON.stringify({ commissionNote: note.noteNumber }), c.get('email'), new Date().toISOString()),
  ]).catch(expenseConflict);
  return c.json(await getNote(c.env, note.id));
});
/** Throws away manual edits and reads the figures from the invoice and Inventory again. */
commissionRoutes.post('/:id/reset', async (c) => {
  const note = await getNote(c.env, c.req.param('id'));
  if (note.payouts.length) fail(409, PAID_NOTE);
  const invoice = await c.env.DB.prepare(`SELECT ${SOURCE_COLUMNS} FROM invoices i WHERE i.id=?`)
    .bind(note.invoiceId)
    .first<SourceInvoice>();
  if (!invoice) fail(404, 'Invoice not found.');
  await save(c.env.DB, note.id, await figuresFromInvoice(c.env.DB, invoice), false, c.get('email'));
  return c.json(await getNote(c.env, note.id));
});

/** Attaches a photo (JPEG/PNG/WEBP, max 10 MB, max 5 per note). */
commissionRoutes.post('/:id/images', async (c) => {
  const note = await getNote(c.env, c.req.param('id'));
  const value = (await c.req.formData()).get('file');
  if (!value || typeof value === 'string') fail(422, 'Choose an image to attach.');
  const file = value as File;
  if (!file.size || file.size > commissionImageMaxBytes) fail(422, 'Each image must be 10 MB or smaller.');
  const bytes = await file.arrayBuffer();
  const mime = attachmentMime(new Uint8Array(bytes));
  if (mime !== 'image/jpeg' && mime !== 'image/png' && mime !== 'image/webp') fail(422, 'Only JPEG, PNG and WEBP images can be attached.');
  if (note.images.length >= commissionImageLimit) fail(409, 'A commission note can have at most 5 images. Remove one first.');
  const imageId = crypto.randomUUID();
  const key = `commissions/${note.id}/images/${imageId}`;
  const fileName = [...file.name].filter((char) => char.charCodeAt(0) >= 32).join('').slice(0, 250) || 'image';
  const email = c.get('email');
  const now = new Date().toISOString();
  await c.env.PRODUCT_IMAGES.put(key, bytes, { httpMetadata: { contentType: mime } });
  try {
    await c.env.DB.prepare(
      'INSERT INTO commission_note_images(id,note_id,r2_key,file_name,mime_type,file_size,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)',
    ).bind(imageId, note.id, key, fileName, mime, file.size, email, now).run();
  } catch (error) {
    await c.env.PRODUCT_IMAGES.delete(key);
    const message = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ''}` : '';
    if (/image limit/i.test(message)) fail(409, 'A commission note can have at most 5 images. Remove one first.');
    throw error;
  }
  const image: CommissionImage = { id: imageId, fileName, mimeType: mime, fileSize: file.size, createdBy: email, createdAt: now };
  return c.json(image, 201);
});
commissionRoutes.get('/:id/images/:imageId', async (c) => {
  const image = await c.env.DB.prepare('SELECT r2_key,mime_type,file_name FROM commission_note_images WHERE id=? AND note_id=?')
    .bind(c.req.param('imageId'), c.req.param('id'))
    .first<{ r2_key: string; mime_type: string; file_name: string }>();
  if (!image) fail(404, 'Image not found.');
  const object = await c.env.PRODUCT_IMAGES.get(image.r2_key);
  if (!object) fail(404, 'Image file is missing.');
  return new Response(object.body, {
    headers: {
      'Content-Type': image.mime_type,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(image.file_name)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
commissionRoutes.delete('/:id/images/:imageId', async (c) => {
  const image = await c.env.DB.prepare('SELECT id,r2_key FROM commission_note_images WHERE id=? AND note_id=?')
    .bind(c.req.param('imageId'), c.req.param('id'))
    .first<{ id: string; r2_key: string }>();
  if (!image) fail(404, 'Image not found.');
  await c.env.DB.prepare('DELETE FROM commission_note_images WHERE id=?').bind(image.id).run();
  await c.env.PRODUCT_IMAGES.delete(image.r2_key);
  return c.json({ ok: true });
});

function requireAdmin(env: Bindings, email: string) {
  if (!isWorkspaceAdmin(env, email)) fail(403, 'Only the workspace administrator can record salesperson payments.');
}
const baht = (satang: number) => new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB' }).format(satang / 100);
/** Tells the salesperson over LINE what was paid. Never throws: the payment stays recorded. */
export async function notifyCommissionPayment(
  env: Bindings,
  email: string,
  paidDate: string,
  lines: { invoiceNumber: string; satang: number }[],
  slip?: { originalUrl: string; previewUrl: string },
): Promise<PayoutNotice> {
  try {
    if (!lineConfigured(env)) return 'NOT_CONFIGURED';
    const account = await env.DB.prepare('SELECT line_user_id FROM line_accounts WHERE email=? AND enabled=1')
      .bind(email)
      .first<{ line_user_id: string }>();
    if (!account) return 'NOT_LINKED';
    const day = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' }).format(new Date(`${paidDate}T12:00:00+07:00`));
    const shown = lines.slice(0, 10).map((line) => `• ${line.invoiceNumber}: ${baht(line.satang)}`);
    if (lines.length > shown.length) shown.push(`และอีก ${lines.length - shown.length} รายการ`);
    const url = env.APP_URL ? `\nดูรายละเอียด: ${new URL('/sales-commission', env.APP_URL).toString()}` : '';
    const text = `Corevity แจ้งจ่ายค่าคอมมิชชั่น\nยอดรวม: ${baht(lines.reduce((sum, line) => sum + line.satang, 0))}\nวันที่จ่าย: ${day}\nจาก invoice ${lines.length} ใบ\n${shown.join('\n')}${url}`;
    const response = await lineRequest(env, 'message/push', {
      method: 'POST',
      headers: { 'X-Line-Retry-Key': crypto.randomUUID() },
      body: JSON.stringify({ to: account.line_user_id, messages: [
        { type: 'text', text },
        ...(slip ? [{ type: 'image', originalContentUrl: slip.originalUrl, previewImageUrl: slip.previewUrl }] : []),
      ] }),
    });
    return response.ok ? 'SENT' : 'FAILED';
  } catch {
    return 'FAILED';
  }
}
type SlipUpload = { full: ArrayBuffer; preview: ArrayBuffer };
/** The browser sends the slip already converted to JPEG, with a small preview. */
async function readSlip(form: FormData): Promise<SlipUpload | null> {
  const full = form.get('slip');
  if (!full) return null;
  const preview = form.get('preview');
  if (typeof full === 'string' || !preview || typeof preview === 'string') fail(422, 'Choose an image of the slip.');
  const files = [full as File, preview as File];
  if (files[0].size > commissionSlipMaxBytes || files[1].size > commissionSlipPreviewMaxBytes) fail(422, 'The slip image is too large.');
  const [fullBytes, previewBytes] = await Promise.all(files.map((file) => file.arrayBuffer()));
  if ([fullBytes, previewBytes].some((bytes) => attachmentMime(new Uint8Array(bytes)) !== 'image/jpeg')) fail(422, 'Choose an image of the slip.');
  return { full: fullBytes, preview: previewBytes };
}
const SLIP_PATH = '/api/commission-slip/';
/**
 * The only way to a slip without signing in: LINE loads the picture from here.
 * The token is 256 random bits, expires, and dies when the payment is undone.
 */
export async function handleCommissionSlipLink(request: Request, env: Bindings): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(SLIP_PATH)) return null;
  const match = /^([0-9a-f]{64})(-preview)?\.jpg$/.exec(url.pathname.slice(SLIP_PATH.length));
  const slip =
    match && (request.method === 'GET' || request.method === 'HEAD')
      ? await env.DB.prepare('SELECT r2_key,preview_key FROM commission_slips WHERE token=? AND expires_at>?')
          .bind(match[1], new Date().toISOString())
          .first<{ r2_key: string; preview_key: string }>()
      : null;
  const object = slip ? await env.PRODUCT_IMAGES.get(match![2] ? slip.preview_key : slip.r2_key) : null;
  if (!object) return new Response('Not found', { status: 404 });
  return new Response(request.method === 'HEAD' ? null : object.body, {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' },
  });
}
/** Records one salesperson's shares of several received notes as paid, all or nothing. */
commissionRoutes.post('/payouts', async (c) => {
  requireAdmin(c.env, c.get('email'));
  const form = c.req.header('Content-Type')?.startsWith('multipart/form-data') ? await c.req.formData() : null;
  const input = commissionPayoutInput.parse(form ? JSON.parse(String(form.get('data'))) : await c.req.json());
  const upload = form ? await readSlip(form) : null;
  const slipId = upload ? crypto.randomUUID() : null;
  if (input.paidDate > todayBangkok()) fail(422, 'The payment date cannot be in the future.');
  const noteIds = [...new Set(input.noteIds)];
  const rows = await c.env.DB.prepare(`${noteSql} WHERE c.id IN (SELECT value FROM json_each(?))`)
    .bind(JSON.stringify(noteIds))
    .all<NoteRow>();
  if (rows.results.length !== noteIds.length) fail(404, 'Commission note not found.');
  const current = await currentShares(c.env);
  const now = new Date().toISOString();
  const changed = 'The amounts changed. Refresh and try again.';
  let total = 0;
  const paid: { invoiceNumber: string; satang: number }[] = [];
  const statements = rows.results.flatMap((row) => {
    const note = toListItem(row, current);
    const share = note.shares.find((item) => item.email === input.email);
    const amount = share ? Math.round(commissionShareAmount(note.commission, share.percent) * 100) : 0;
    if (!note.receivedDate || !amount || note.payouts.some((item) => item.email === input.email)) fail(409, changed);
    total += amount;
    paid.push({ invoiceNumber: note.invoiceNumber, satang: amount });
    return [
      c.env.DB.prepare('UPDATE commission_notes SET shares=COALESCE(shares,?) WHERE id=?').bind(JSON.stringify(note.shares), note.id),
      c.env.DB.prepare('INSERT INTO commission_payouts(note_id,email,amount_minor,paid_date,created_by,created_at,slip_id) VALUES(?,?,?,?,?,?,?)')
        .bind(note.id, input.email, amount, input.paidDate, c.get('email'), now, slipId),
    ];
  });
  if (total !== Math.round(input.expectedTotal * 100)) fail(409, changed);
  statements.push(
    c.env.DB.prepare('INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) VALUES(?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(), 'salesperson', input.email, 'updated', `Commission paid: ${total / 100} THB for ${noteIds.length} notes`, c.get('email'), now),
  );
  const token = [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const keys = slipId ? [`commissions/slips/${slipId}/full`, `commissions/slips/${slipId}/preview`] : [];
  if (upload) {
    const jpeg = { httpMetadata: { contentType: 'image/jpeg' } };
    await c.env.PRODUCT_IMAGES.put(keys[0], upload.full, jpeg);
    await c.env.PRODUCT_IMAGES.put(keys[1], upload.preview, jpeg);
    // The slip row has to exist before the payments that point at it.
    statements.unshift(
      c.env.DB.prepare('INSERT INTO commission_slips(id,email,r2_key,preview_key,token,expires_at,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)')
        .bind(slipId, input.email, keys[0], keys[1], token, new Date(Date.now() + commissionSlipLinkDays * 86400000).toISOString(), c.get('email'), now),
    );
  }
  try {
    await c.env.DB.batch(statements);
  } catch (error) {
    await Promise.all(keys.map((key) => c.env.PRODUCT_IMAGES.delete(key)));
    const message = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ''}` : '';
    if (/UNIQUE|not received/i.test(message)) fail(409, changed);
    throw error;
  }
  const link = (suffix: string) => new URL(`${SLIP_PATH}${token}${suffix}.jpg`, c.env.APP_URL).toString();
  const slip = upload && c.env.APP_URL ? { originalUrl: link(''), previewUrl: link('-preview') } : undefined;
  const notice = await notifyCommissionPayment(c.env, input.email, input.paidDate, paid, slip);
  return c.json({ ok: true, notice }, 201);
});
commissionRoutes.delete('/:id/payouts/:email', async (c) => {
  requireAdmin(c.env, c.get('email'));
  const email = c.req.param('email').trim().toLowerCase();
  const removed = await c.env.DB.prepare('DELETE FROM commission_payouts WHERE note_id=? AND email=? RETURNING slip_id')
    .bind(c.req.param('id'), email)
    .first<{ slip_id: string | null }>();
  if (!removed) fail(404, 'Payment record not found.');
  if (removed.slip_id) {
    // A slip covers every note paid with it; it goes with the last of them.
    const slip = await c.env.DB.prepare(
      'DELETE FROM commission_slips WHERE id=?1 AND NOT EXISTS(SELECT 1 FROM commission_payouts WHERE slip_id=?1) RETURNING r2_key,preview_key',
    ).bind(removed.slip_id).first<{ r2_key: string; preview_key: string }>();
    if (slip) await Promise.all([slip.r2_key, slip.preview_key].map((key) => c.env.PRODUCT_IMAGES.delete(key)));
  }
  await c.env.DB.prepare('INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) VALUES(?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(), 'salesperson', email, 'updated', 'Commission payment record removed', c.get('email'), new Date().toISOString())
    .run();
  return c.json({ ok: true });
});
