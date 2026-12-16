import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from './auth';
import {
  deliverableInvoiceStatuses,
  deliveryCreateInput,
  deliveryDetailsInput,
  deliveryPhotoLimit,
  deliveryPhotoMaxBytes,
  deliveryStatuses,
  deliveryStatusInput,
  deliveryTransitions,
  editableDeliveryStatuses,
  type DeliverableLine,
  type DeliveryInvoiceSource,
  type DeliveryListItem,
  type DeliveryNote,
  type DeliveryPhoto,
  type DeliveryStatus,
} from '../shared/delivery-notes';
import { invoiceBalanceMinor, type InvoiceStatus } from '../shared/invoices';
import type { QuotationCustomerSnapshot } from '../shared/quotations';
import { fromMinor, toMinor } from '../shared/quotation-money';
import { attachmentMime } from './finance';
import { companyInput, companyRow, parse, todayBangkok } from './quotations';

function fail(status: 404 | 409 | 422, message: string): never {
  throw new HTTPException(status, { message });
}
const id = () => crypto.randomUUID();
const timestamp = () => new Date().toISOString();
const emptyCustomer: QuotationCustomerSnapshot = {
  name: '',
  companyName: '',
  contactName: '',
  phone: '',
  email: '',
  billingAddress: '',
};

type NoteRow = {
  id: string;
  delivery_number: string;
  invoice_id: string;
  invoice_number: string;
  invoice_status: InvoiceStatus;
  customer_id: string;
  status: DeliveryStatus;
  delivery_date: string;
  time_slot: string;
  customer_snapshot: string;
  recipient_name: string;
  recipient_phone: string;
  delivery_address: string;
  map_url: string;
  installation_required: number;
  delivery_team: string;
  currency: 'THB' | 'USD';
  collect_on_delivery_minor: number;
  notes: string;
  received_by: string;
  completion_notes: string;
  delivered_at: string | null;
  cancelled_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  item_count?: number;
};
type NoteItemRow = {
  id: string;
  invoice_item_id: string;
  product_id: string | null;
  product_name_snapshot: string;
  specification_snapshot: string;
  sku_snapshot: string;
  serial_number_snapshot: string;
  quantity: number;
  location: string | null;
};
type InvoiceSourceRow = {
  id: string;
  invoice_number: string;
  customer_id: string;
  status: InvoiceStatus;
  currency: 'THB' | 'USD';
  customer_snapshot: string;
  grand_total_minor: number;
  deposit_minor: number;
  wht_minor?: number;
  installation_fee_minor: number;
};
type LineRow = {
  id: string;
  product_id: string | null;
  product_name_snapshot: string;
  sku_snapshot: string;
  quantity: number;
  specification: string | null;
  serial_number: string | null;
  delivery_id: string | null;
  delivery_number: string | null;
};

const noteSelect =
  'SELECT d.*,i.invoice_number,i.status AS invoice_status FROM delivery_notes d JOIN invoices i ON i.id=d.invoice_id';

function details(row: NoteRow) {
  return {
    deliveryDate: row.delivery_date,
    timeSlot: row.time_slot,
    recipientName: row.recipient_name,
    recipientPhone: row.recipient_phone,
    deliveryAddress: row.delivery_address,
    mapUrl: row.map_url,
    installationRequired: !!row.installation_required,
    deliveryTeam: row.delivery_team,
    collectOnDelivery: fromMinor(row.collect_on_delivery_minor),
    notes: row.notes,
  };
}
function toListItem(row: NoteRow): DeliveryListItem {
  return {
    id: row.id,
    deliveryNumber: row.delivery_number,
    invoiceId: row.invoice_id,
    invoiceNumber: row.invoice_number,
    customerId: row.customer_id,
    customer: parse(row.customer_snapshot, emptyCustomer),
    status: row.status,
    deliveryDate: row.delivery_date,
    timeSlot: row.time_slot,
    deliveryAddress: row.delivery_address,
    installationRequired: !!row.installation_required,
    deliveryTeam: row.delivery_team,
    collectOnDelivery: fromMinor(row.collect_on_delivery_minor),
    currency: row.currency,
    deliveredAt: row.delivered_at,
    itemCount: row.item_count ?? 0,
  };
}

async function getNote(
  database: D1Database,
  noteId: string,
): Promise<{ row: NoteRow; note: DeliveryNote }> {
  const row = await database
    .prepare(`${noteSelect} WHERE d.id=?`)
    .bind(noteId)
    .first<NoteRow>();
  if (!row) fail(404, 'Delivery note not found.');
  const [items, photos, history, profile] = await Promise.all([
    database
      .prepare(
        'SELECT di.*,p.location FROM delivery_note_items di LEFT JOIN products p ON p.id=di.product_id WHERE di.delivery_note_id=? ORDER BY di.sort_order,di.rowid',
      )
      .bind(noteId)
      .all<NoteItemRow>(),
    database
      .prepare(
        'SELECT id,file_name AS fileName,mime_type AS mimeType,file_size AS fileSize,created_by AS createdBy,created_at AS createdAt FROM delivery_note_photos WHERE delivery_note_id=? ORDER BY created_at,rowid',
      )
      .bind(noteId)
      .all<DeliveryPhoto>(),
    database
      .prepare(
        "SELECT id,description,user_email AS userEmail,created_at AS createdAt FROM activities WHERE entity_type='delivery_note' AND entity_id=? ORDER BY created_at,rowid",
      )
      .bind(noteId)
      .all<DeliveryNote['history'][number]>(),
    companyRow(database),
  ]);
  return {
    row,
    note: {
      ...toListItem(row),
      ...details(row),
      invoiceStatus: row.invoice_status,
      company: { ...companyInput(profile), logoAvailable: !!profile?.logo_key },
      items: items.results.map((item) => ({
        id: item.id,
        invoiceItemId: item.invoice_item_id,
        productId: item.product_id,
        productName: item.product_name_snapshot,
        specification: item.specification_snapshot,
        sku: item.sku_snapshot,
        serialNumber: item.serial_number_snapshot,
        quantity: item.quantity,
        location: item.location ?? '',
      })),
      photos: photos.results,
      receivedBy: row.received_by,
      completionNotes: row.completion_notes,
      cancelledAt: row.cancelled_at,
      createdBy: row.created_by,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      history: history.results,
    },
  };
}

/** The invoice and each of its lines, with the delivery note a line is already on. */
async function invoiceSource(
  database: D1Database,
  invoiceId: string,
): Promise<DeliveryInvoiceSource> {
  const invoice = await database
    .prepare(
      'SELECT id,invoice_number,customer_id,status,currency,customer_snapshot,grand_total_minor,deposit_minor,wht_minor,installation_fee_minor FROM invoices WHERE id=?',
    )
    .bind(invoiceId)
    .first<InvoiceSourceRow>();
  if (!invoice) fail(404, 'Invoice not found.');
  const lines = await database
    .prepare(
      `SELECT ii.id,ii.product_id,ii.product_name_snapshot,ii.sku_snapshot,ii.quantity,
        p.target_body_part AS specification,p.serial_number,
        d.id AS delivery_id,d.delivery_number
       FROM invoice_items ii
       LEFT JOIN products p ON p.id=ii.product_id
       LEFT JOIN delivery_note_items di ON di.invoice_item_id=ii.id AND di.active=1
       LEFT JOIN delivery_notes d ON d.id=di.delivery_note_id
       WHERE ii.invoice_id=? ORDER BY ii.sort_order,ii.rowid`,
    )
    .bind(invoiceId)
    .all<LineRow>();
  return {
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoice_number,
    invoiceStatus: invoice.status,
    currency: invoice.currency,
    customer: parse(invoice.customer_snapshot, emptyCustomer),
    balanceDue:
      invoice.status === 'DEPOSIT_COMPLETE'
        ? fromMinor(
            invoiceBalanceMinor(
              invoice.status,
              invoice.grand_total_minor,
              invoice.deposit_minor,
              invoice.wht_minor ?? 0,
            ),
          )
        : 0,
    installationFee: fromMinor(invoice.installation_fee_minor),
    lines: lines.results.map((line): DeliverableLine => ({
      invoiceItemId: line.id,
      productName: line.product_name_snapshot,
      specification: line.specification ?? '',
      sku: line.sku_snapshot,
      serialNumber: line.serial_number ?? '',
      quantity: line.quantity,
      deliveryId: line.delivery_id,
      deliveryNumber: line.delivery_number,
    })),
  };
}

async function reserveDeliveryNumber(database: D1Database, year: number) {
  const row = await database
    .prepare(
      'INSERT INTO delivery_note_sequences(year,last_number) VALUES(?,1) ON CONFLICT(year) DO UPDATE SET last_number=last_number+1 RETURNING last_number',
    )
    .bind(year)
    .first<{ last_number: number }>();
  if (!row) throw new Error('Could not reserve a delivery note number.');
  return `DN-${year}-${String(row.last_number).padStart(4, '0')}`;
}
function activity(
  database: D1Database,
  entityType: string,
  entityId: string,
  action: string,
  description: string,
  email: string,
  at: string,
) {
  return database
    .prepare(
      'INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) VALUES(?,?,?,?,?,?,?)',
    )
    .bind(id(), entityType, entityId, action, description, email, at);
}
const constraintMessage = (error: unknown) =>
  error instanceof Error
    ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ''}`
    : '';

export const deliveryRoutes = new Hono<AppEnv>();

deliveryRoutes.get('/', async (c) => {
  const q = c.req.query('q')?.trim().slice(0, 150);
  const status = c.req.query('status');
  const when = c.req.query('when');
  const invoiceId = c.req.query('invoiceId');
  const where: string[] = [];
  const params: string[] = [];
  if (q) {
    where.push(
      '(d.delivery_number LIKE ? OR i.invoice_number LIKE ? OR d.customer_snapshot LIKE ? OR d.delivery_address LIKE ? OR d.recipient_name LIKE ?)',
    );
    params.push(...Array<string>(5).fill(`%${q}%`));
  }
  if (status && deliveryStatuses.includes(status as DeliveryStatus)) {
    where.push('d.status=?');
    params.push(status);
  }
  if (invoiceId) {
    where.push('d.invoice_id=?');
    params.push(invoiceId);
  }
  const today = todayBangkok();
  const open = "d.status IN ('SCHEDULED','OUT_FOR_DELIVERY')";
  if (when === 'today') {
    where.push(open, 'd.delivery_date=?');
    params.push(today);
  } else if (when === 'upcoming') {
    where.push(open, 'd.delivery_date>=?');
    params.push(today);
  } else if (when === 'late') {
    where.push(open, 'd.delivery_date<?');
    params.push(today);
  }
  // Open deliveries soonest first; finished ones most recent first.
  const order =
    when === 'today' || when === 'upcoming' || when === 'late'
      ? 'd.delivery_date ASC,d.time_slot ASC'
      : `CASE WHEN ${open} THEN 0 ELSE 1 END, CASE WHEN ${open} THEN d.delivery_date END ASC, d.delivery_date DESC, d.created_at DESC`;
  const rows = await c.env.DB.prepare(
    `SELECT d.*,i.invoice_number,i.status AS invoice_status,(SELECT COUNT(*) FROM delivery_note_items di WHERE di.delivery_note_id=d.id) AS item_count
     FROM delivery_notes d JOIN invoices i ON i.id=d.invoice_id${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order} LIMIT 500`,
  )
    .bind(...params)
    .all<NoteRow>();
  return c.json(rows.results.map(toListItem));
});

/** Invoice facts and lines for the create form. */
deliveryRoutes.get('/source/:invoiceId', async (c) =>
  c.json(await invoiceSource(c.env.DB, c.req.param('invoiceId'))),
);

deliveryRoutes.post('/', async (c) => {
  const input = deliveryCreateInput.parse(await c.req.json());
  const database = c.env.DB;
  const source = await invoiceSource(database, input.invoiceId);
  if (!deliverableInvoiceStatuses.includes(source.invoiceStatus))
    fail(
      409,
      'Delivery notes can only be made from invoices whose deposit or full payment is complete.',
    );
  if (new Set(input.invoiceItemIds).size !== input.invoiceItemIds.length)
    fail(422, 'Choose each product only once.');
  const chosen = input.invoiceItemIds.map((itemId) => {
    const line = source.lines.find((entry) => entry.invoiceItemId === itemId);
    if (!line) fail(422, 'Choose products from this invoice.');
    if (line.deliveryId)
      fail(
        409,
        `${line.sku || line.productName} is already on delivery note ${line.deliveryNumber}.`,
      );
    return line;
  });
  const invoice = await database
    .prepare('SELECT customer_id,customer_snapshot FROM invoices WHERE id=?')
    .bind(source.invoiceId)
    .first<{ customer_id: string; customer_snapshot: string }>();
  const productIds = new Map(
    (
      await database
        .prepare('SELECT id,product_id FROM invoice_items WHERE invoice_id=?')
        .bind(source.invoiceId)
        .all<{ id: string; product_id: string | null }>()
    ).results.map((row) => [row.id, row.product_id]),
  );
  const email = c.get('email');
  const now = timestamp();
  const noteId = id();
  const number = await reserveDeliveryNumber(
    database,
    Number(todayBangkok().slice(0, 4)),
  );
  const guard = `EXISTS(SELECT 1 FROM invoices WHERE id=? AND status IN ('DEPOSIT_COMPLETE','PAYMENT_COMPLETE'))`;
  const statements: D1PreparedStatement[] = [
    database
      .prepare(
        `INSERT INTO delivery_notes(id,delivery_number,invoice_id,customer_id,status,delivery_date,time_slot,customer_snapshot,recipient_name,recipient_phone,delivery_address,map_url,installation_required,delivery_team,currency,collect_on_delivery_minor,notes,created_by,created_at,updated_at)
         SELECT ?,?,?,?,'SCHEDULED',?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${guard}`,
      )
      .bind(
        noteId,
        number,
        source.invoiceId,
        invoice!.customer_id,
        input.deliveryDate,
        input.timeSlot,
        invoice!.customer_snapshot,
        input.recipientName,
        input.recipientPhone,
        input.deliveryAddress,
        input.mapUrl,
        input.installationRequired ? 1 : 0,
        input.deliveryTeam,
        source.currency,
        toMinor(input.collectOnDelivery),
        input.notes,
        email,
        now,
        now,
        source.invoiceId,
      ),
    ...chosen.map((line, index) =>
      database
        .prepare(
          'INSERT INTO delivery_note_items(id,delivery_note_id,invoice_item_id,product_id,product_name_snapshot,specification_snapshot,sku_snapshot,serial_number_snapshot,quantity,sort_order,active) SELECT ?,?,?,?,?,?,?,?,?,?,1 WHERE EXISTS(SELECT 1 FROM delivery_notes WHERE id=?)',
        )
        .bind(
          id(),
          noteId,
          line.invoiceItemId,
          productIds.get(line.invoiceItemId) ?? null,
          line.productName,
          line.specification,
          line.sku,
          line.serialNumber,
          line.quantity,
          index,
          noteId,
        ),
    ),
    database
      .prepare(
        `INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) SELECT ?,'delivery_note',?,'created',?,?,? WHERE EXISTS(SELECT 1 FROM delivery_notes WHERE id=?)`,
      )
      .bind(
        id(),
        noteId,
        `Delivery note ${number} created for ${input.deliveryDate}`,
        email,
        now,
        noteId,
      ),
    database
      .prepare(
        `INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) SELECT ?,'invoice',?,'delivery_created',?,?,? WHERE EXISTS(SELECT 1 FROM delivery_notes WHERE id=?)`,
      )
      .bind(
        id(),
        source.invoiceId,
        `Delivery note ${number} created`,
        email,
        now,
        noteId,
      ),
  ];
  let results: D1Result[];
  try {
    results = await database.batch(statements);
  } catch (error) {
    if (/UNIQUE constraint/i.test(constraintMessage(error)))
      fail(
        409,
        'One of these products was just put on another delivery note. Refresh and try again.',
      );
    throw error;
  }
  if (!results[0]?.meta.changes)
    fail(
      409,
      'Delivery notes can only be made from invoices whose deposit or full payment is complete.',
    );
  return c.json((await getNote(database, noteId)).note, 201);
});

deliveryRoutes.get('/:id', async (c) =>
  c.json((await getNote(c.env.DB, c.req.param('id'))).note),
);

deliveryRoutes.patch('/:id', async (c) => {
  const input = deliveryDetailsInput.parse(await c.req.json());
  const database = c.env.DB;
  const { row } = await getNote(database, c.req.param('id'));
  if (!editableDeliveryStatuses.includes(row.status))
    fail(409, 'Delivered or cancelled delivery notes cannot be edited.');
  const now = timestamp();
  const results = await database.batch([
    database
      .prepare(
        `UPDATE delivery_notes SET delivery_date=?,time_slot=?,recipient_name=?,recipient_phone=?,delivery_address=?,map_url=?,installation_required=?,delivery_team=?,collect_on_delivery_minor=?,notes=?,updated_at=? WHERE id=? AND status IN ('SCHEDULED','OUT_FOR_DELIVERY')`,
      )
      .bind(
        input.deliveryDate,
        input.timeSlot,
        input.recipientName,
        input.recipientPhone,
        input.deliveryAddress,
        input.mapUrl,
        input.installationRequired ? 1 : 0,
        input.deliveryTeam,
        toMinor(input.collectOnDelivery),
        input.notes,
        now,
        row.id,
      ),
    activity(
      database,
      'delivery_note',
      row.id,
      'updated',
      row.delivery_date === input.deliveryDate
        ? 'Delivery details updated'
        : `Delivery date changed ${row.delivery_date} → ${input.deliveryDate}`,
      c.get('email'),
      now,
    ),
  ]);
  if (!results[0]?.meta.changes)
    fail(409, 'The delivery note changed. Refresh and try again.');
  return c.json((await getNote(database, row.id)).note);
});

deliveryRoutes.post('/:id/status', async (c) => {
  const parsed = deliveryStatusInput.safeParse(await c.req.json());
  if (!parsed.success) fail(422, 'Choose a valid delivery status.');
  const { status: next, receivedBy = '', completionNotes = '' } = parsed.data;
  const database = c.env.DB;
  const { row } = await getNote(database, c.req.param('id'));
  if (row.status === next)
    return c.json((await getNote(database, row.id)).note);
  if (!deliveryTransitions[row.status].includes(next))
    fail(409, `A delivery note cannot move from ${row.status} to ${next}.`);
  if (next === 'DELIVERED' && !receivedBy)
    fail(422, 'Enter the name of the person who received the products.');
  const email = c.get('email');
  const now = timestamp();
  const guard =
    'EXISTS(SELECT 1 FROM delivery_notes WHERE id=? AND status=? AND updated_at=?)';
  const statements: D1PreparedStatement[] = [
    next === 'DELIVERED'
      ? database
          .prepare(
            'UPDATE delivery_notes SET status=?,received_by=?,completion_notes=?,delivered_at=?,updated_at=? WHERE id=? AND status=?',
          )
          .bind(next, receivedBy, completionNotes, now, now, row.id, row.status)
      : next === 'CANCELLED'
        ? database
            .prepare(
              'UPDATE delivery_notes SET status=?,cancelled_at=?,updated_at=? WHERE id=? AND status=?',
            )
            .bind(next, now, now, row.id, row.status)
        : database
            .prepare(
              'UPDATE delivery_notes SET status=?,updated_at=? WHERE id=? AND status=?',
            )
            .bind(next, now, row.id, row.status),
    database
      .prepare(
        `INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) SELECT ?,'delivery_note',?,'status_changed',?,?,? WHERE ${guard}`,
      )
      .bind(
        id(),
        row.id,
        `${row.status} → ${next}${next === 'DELIVERED' ? ` · received by ${receivedBy}` : ''}`,
        email,
        now,
        row.id,
        next,
        now,
      ),
  ];
  if (next === 'CANCELLED')
    statements.push(
      database
        .prepare(
          `UPDATE delivery_note_items SET active=0 WHERE delivery_note_id=? AND ${guard}`,
        )
        .bind(row.id, row.id, next, now),
    );
  if (next === 'DELIVERED')
    statements.push(
      database
        .prepare(
          `INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at)
           SELECT lower(hex(randomblob(16))),'product',di.product_id,'delivered',?,?,? FROM delivery_note_items di WHERE di.delivery_note_id=? AND di.product_id IS NOT NULL AND ${guard}`,
        )
        .bind(
          `Delivered on ${row.delivery_number}, received by ${receivedBy}`,
          email,
          now,
          row.id,
          row.id,
          next,
          now,
        ),
    );
  const results = await database.batch(statements);
  if (!results[0]?.meta.changes)
    fail(409, 'The delivery note changed. Refresh and try again.');
  return c.json((await getNote(database, row.id)).note);
});

/**
 * Proof-of-delivery photos (JPEG/PNG/WEBP). They can be added before or after
 * the note is marked delivered, but not to a cancelled one.
 */
deliveryRoutes.post('/:id/photos', async (c) => {
  const database = c.env.DB;
  const { row } = await getNote(database, c.req.param('id'));
  const cancelled = 'Photos cannot be added to a cancelled delivery note.';
  const full = `A delivery note can have at most ${deliveryPhotoLimit} photos. Remove one first.`;
  if (row.status === 'CANCELLED') fail(409, cancelled);
  const value = (await c.req.formData()).get('file');
  if (!value || typeof value === 'string') fail(422, 'Choose a photo to attach.');
  const file = value as File;
  if (!file.size || file.size > deliveryPhotoMaxBytes)
    fail(422, 'Each file must be 10 MB or smaller.');
  const bytes = await file.arrayBuffer();
  const mime = attachmentMime(new Uint8Array(bytes));
  if (!mime || !mime.startsWith('image/'))
    fail(422, 'Only JPEG, PNG and WEBP photos can be attached.');
  const photoId = id();
  const key = `deliveries/${row.id}/photos/${photoId}`;
  // Drop control characters from the browser-supplied name.
  const fileName =
    [...file.name].filter((char) => char.charCodeAt(0) >= 32).join('').slice(0, 250) || 'photo';
  const email = c.get('email');
  const now = timestamp();
  await c.env.PRODUCT_IMAGES.put(key, bytes, { httpMetadata: { contentType: mime } });
  let results: D1Result[];
  try {
    results = await database.batch([
      database
        .prepare(
          "INSERT INTO delivery_note_photos(id,delivery_note_id,r2_key,file_name,mime_type,file_size,created_by,created_at) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM delivery_notes WHERE id=? AND status<>'CANCELLED')",
        )
        .bind(photoId, row.id, key, fileName, mime, file.size, email, now, row.id),
      database
        .prepare(
          "INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) SELECT ?,'delivery_note',?,'photo_added',?,?,? WHERE EXISTS(SELECT 1 FROM delivery_note_photos WHERE id=?)",
        )
        .bind(id(), row.id, `Delivery photo attached: ${fileName}`, email, now, photoId),
    ]);
  } catch (error) {
    await c.env.PRODUCT_IMAGES.delete(key);
    if (/photo limit/i.test(constraintMessage(error))) fail(409, full);
    throw error;
  }
  if (!results[0]?.meta.changes) {
    await c.env.PRODUCT_IMAGES.delete(key);
    fail(409, cancelled);
  }
  const photo: DeliveryPhoto = { id: photoId, fileName, mimeType: mime, fileSize: file.size, createdBy: email, createdAt: now };
  return c.json(photo, 201);
});

async function getPhoto(database: D1Database, noteId: string, photoId: string) {
  const photo = await database
    .prepare('SELECT id,r2_key,file_name,mime_type FROM delivery_note_photos WHERE id=? AND delivery_note_id=?')
    .bind(photoId, noteId)
    .first<{ id: string; r2_key: string; file_name: string; mime_type: string }>();
  if (!photo) fail(404, 'Photo not found.');
  return photo;
}

deliveryRoutes.get('/:id/photos/:photoId', async (c) => {
  const photo = await getPhoto(c.env.DB, c.req.param('id'), c.req.param('photoId'));
  const object = await c.env.PRODUCT_IMAGES.get(photo.r2_key);
  if (!object) fail(404, 'Photo file is missing.');
  return new Response(object.body, {
    headers: {
      'Content-Type': photo.mime_type,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(photo.file_name)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});

deliveryRoutes.delete('/:id/photos/:photoId', async (c) => {
  const database = c.env.DB;
  const noteId = c.req.param('id');
  const photo = await getPhoto(database, noteId, c.req.param('photoId'));
  await database.batch([
    database.prepare('DELETE FROM delivery_note_photos WHERE id=?').bind(photo.id),
    activity(database, 'delivery_note', noteId, 'photo_removed', `Delivery photo removed: ${photo.file_name}`, c.get('email'), timestamp()),
  ]);
  await c.env.PRODUCT_IMAGES.delete(photo.r2_key);
  return c.json({ ok: true });
});

/** R2 keys of the photos that go with an invoice's cancelled delivery notes when it is deleted. */
export async function cancelledDeliveryPhotoKeys(database: D1Database, invoiceId: string) {
  return (
    await database
      .prepare(
        "SELECT p.r2_key FROM delivery_note_photos p JOIN delivery_notes d ON d.id=p.delivery_note_id WHERE d.invoice_id=? AND d.status='CANCELLED'",
      )
      .bind(invoiceId)
      .all<{ r2_key: string }>()
  ).results.map((row) => row.r2_key);
}

/** Delivery notes that are not cancelled block cancelling or deleting their invoice. */
export async function activeDeliveryNumbers(
  database: D1Database,
  invoiceId: string,
) {
  return (
    await database
      .prepare(
        "SELECT delivery_number FROM delivery_notes WHERE invoice_id=? AND status<>'CANCELLED' ORDER BY delivery_number",
      )
      .bind(invoiceId)
      .all<{ delivery_number: string }>()
  ).results.map((row) => row.delivery_number);
}
