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
  type CommissionPayout,
  type PayoutNotice,
  type CommissionData,
  type CommissionImage,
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
  (SELECT json_group_array(json_object('email', p.email, 'amount', p.amount_minor / 100.0, 'paidDate', p.paid_date)) FROM commission_payouts p WHERE p.note_id=c.id) AS payouts, i.invoice_number, i.customer_snapshot, ${PAID_DATE} AS paid_date, ${DELIVERED_DATE} AS delivered_date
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
    commission: row.commission_minor / 100,
    edited: !!row.edited,
    deliveredDate: row.delivered_date,
    receivedDate: row.received_date,
    shares: row.received_date && row.shares ? (JSON.parse(row.shares) as CommissionShare[]) : redistributeShares(current, excluded),
    excluded,
    payouts: JSON.parse(row.payouts) as CommissionPayout[],
    ...commissionState(
      { paidDate: row.paid_date, deliveredDate: row.delivered_date, receivedDate: row.received_date, commission: row.commission_minor / 100 },
      todayBangkok(),
    ),
  };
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
    images: images.results.map((image): CommissionImage => ({
      id: image.id, fileName: image.file_name, mimeType: image.mime_type, fileSize: image.file_size, createdBy: image.created_by, createdAt: image.created_at,
    })),
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  };
}
const PAID_NOTE = 'Remove the salesperson payments of this note first.';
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
  const current = await currentShares(c.env);
  return c.json(rows.results.map((row) => toListItem(row, current)));
});
commissionRoutes.get('/:id', async (c) => c.json(await getNote(c.env, c.req.param('id'))));
commissionRoutes.patch('/:id', async (c) => {
  const data = commissionData.parse(await c.req.json());
  const note = await getNote(c.env, c.req.param('id'));
  if (note.payouts.length) fail(409, PAID_NOTE);
  await save(c.env.DB, note.id, data, true, c.get('email'));
  return c.json(await getNote(c.env, note.id));
});
commissionRoutes.post('/:id/received', async (c) => {
  const { receivedDate } = commissionReceivedInput.parse(await c.req.json());
  const note = await getNote(c.env, c.req.param('id'));
  if (receivedDate && receivedDate > todayBangkok())
    fail(422, 'The received date cannot be in the future.');
  if (!receivedDate && note.payouts.length) fail(409, PAID_NOTE);
  // Receiving freezes the shares; correcting the date keeps them.
  const shares = receivedDate ? JSON.stringify(note.shares) : null;
  // Guarded by the selection the shares were worked out from.
  const updated = await c.env.DB.prepare('UPDATE commission_notes SET received_date=?,received_by=?,shares=? WHERE id=? AND excluded_sales=?')
    .bind(receivedDate, receivedDate ? c.get('email') : '', shares, note.id, JSON.stringify(note.excluded))
    .run();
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
      body: JSON.stringify({ to: account.line_user_id, messages: [{ type: 'text', text }] }),
    });
    return response.ok ? 'SENT' : 'FAILED';
  } catch {
    return 'FAILED';
  }
}
/** Records one salesperson's shares of several received notes as paid, all or nothing. */
commissionRoutes.post('/payouts', async (c) => {
  requireAdmin(c.env, c.get('email'));
  const input = commissionPayoutInput.parse(await c.req.json());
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
      c.env.DB.prepare('INSERT INTO commission_payouts(note_id,email,amount_minor,paid_date,created_by,created_at) VALUES(?,?,?,?,?,?)')
        .bind(note.id, input.email, amount, input.paidDate, c.get('email'), now),
    ];
  });
  if (total !== Math.round(input.expectedTotal * 100)) fail(409, changed);
  statements.push(
    c.env.DB.prepare('INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) VALUES(?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(), 'salesperson', input.email, 'updated', `Commission paid: ${total / 100} THB for ${noteIds.length} notes`, c.get('email'), now),
  );
  try {
    await c.env.DB.batch(statements);
  } catch (error) {
    const message = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ''}` : '';
    if (/UNIQUE|not received/i.test(message)) fail(409, changed);
    throw error;
  }
  const notice = await notifyCommissionPayment(c.env, input.email, input.paidDate, paid);
  return c.json({ ok: true, notice }, 201);
});
commissionRoutes.delete('/:id/payouts/:email', async (c) => {
  requireAdmin(c.env, c.get('email'));
  const email = c.req.param('email').trim().toLowerCase();
  const result = await c.env.DB.prepare('DELETE FROM commission_payouts WHERE note_id=? AND email=?').bind(c.req.param('id'), email).run();
  if (!result.meta.changes) fail(404, 'Payment record not found.');
  await c.env.DB.prepare('INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) VALUES(?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(), 'salesperson', email, 'updated', 'Commission payment record removed', c.get('email'), new Date().toISOString())
    .run();
  return c.json({ ok: true });
});
