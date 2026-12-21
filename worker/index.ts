import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { drizzle } from 'drizzle-orm/d1';
import {
  and,
  desc,
  eq,
  getTableColumns,
  inArray,
  isNull,
  like,
  or,
  sql,
} from 'drizzle-orm';
import { z, ZodError } from 'zod';
import readXlsxFile from 'read-excel-file/web-worker';
import { importCategory } from './services/import-category';
import productCategories from '../shared/product-categories.json';
import { generateSkus, nextSku } from './services/sku';
import { auth, type AppEnv, type Bindings } from './auth';
import { passwordAuthRoutes } from './password-auth';
import { handleMetaDeauthorization } from './services/meta/deauthorization';
import { metaRoutes } from './meta';
import { metaDomainRoutes } from './meta-domain';
import { handleMetaWebhook } from './services/meta/webhooks';
import { maintainMeta } from './services/meta/maintenance';
export { ChatRoom } from './chat-room';
import { salespeopleRoutes } from './salespeople';
import { chatRoutes } from './chat';
import { lineRoutes } from './line-routes';
import { quotationRoutes, quotationSettingsRoutes } from './quotations';
import { invoiceReminders, invoiceRoutes } from './invoices';
import { bankAccountRoutes } from './bank-accounts';
import { commissionRoutes, handleCommissionSlipLink } from './commission';
import { warrantyRoutes } from './warranty';
import { reportRoutes } from './reports';
import { deliveryRoutes } from './delivery-notes';
import { notificationRoutes } from './notifications';
import { catalogsRoutes, notifyCatalogChat } from './catalogs';
import { financeRoutes } from './finance';
import { newsRoutes } from './news';
import { spaceLayoutRoutes } from './space-layouts';
import { gmailOAuthRoutes, gmailRoutes } from './gmail';
import { maintainGmail } from './services/gmail';
import { eventsRoutes, processCalendarReminders } from './calendar';
import {
  workspaceSalesEmails,
  handleLineWebhook,
  processLineReminders,
  processChatMentionNotifications,
} from './services/line';
import * as s from './db/schema';
import {
  productInput,
  productUpdateInput,
  customerInput,
  instagramLeadInput,
  leadInput,
  generateInput,
  type Lead,
  type Dashboard,
  type Product,
} from '../shared/schemas';
import { createDescriptionProvider } from './services/ai';
import { exchangeRate } from './services/exchange-rate';
const app = new Hono<AppEnv>();
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
function provided<T extends object>(parsed: T, raw: object): T {
  for (const key of Object.keys(parsed) as (keyof T)[]) {
    if (!Object.hasOwn(raw, key)) delete parsed[key];
  }
  return parsed;
}
const fail = (status: 400 | 404 | 409 | 422, message: string): never => {
  throw new HTTPException(status, { message });
};
const db = (c: Parameters<typeof auth>[0]) => drizzle(c.env.DB);
const spreadsheetHeaders: Record<string, string[]> = {
  brand: ['brand', 'แบรนด์', 'ยี่ห้อ'],
  model: ['model', 'รุ่น'],
  targetBodyPart: ['specification', 'spec', 'targetbodypart', 'target body part', 'body part', 'muscle group', 'ส่วนที่เล่น', 'สเปก'],
  sku: ['sku', 'รหัสสินค้า'],
  category: ['category', 'หมวดหมู่'],
  serialNumber: ['serialnumber', 'serial', 'หมายเลขเครื่อง'],
  condition: ['condition', 'สภาพ'],
  purchaseCost: ['purchasecost', 'ต้นทุน', 'ต้นทุนซื้อ'],
  sellingPrice: ['sellingprice', 'ราคาขาย'],
  status: ['status', 'สถานะ'],
  location: ['location', 'สถานที่', 'สถานที่จัดเก็บ'],
  notes: ['notes', 'หมายเหตุ', 'หมายเหตุภายใน'],
};
const normalizeSpreadsheetHeader = (value: unknown) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, '');
const spreadsheetValue = (row: Record<string, unknown>, field: string) => {
  const names = spreadsheetHeaders[field] ?? [field];
  const key = Object.keys(row).find((candidate) =>
    names.some(
      (name) =>
        normalizeSpreadsheetHeader(candidate) ===
        normalizeSpreadsheetHeader(name),
    ),
  );
  return key === undefined ? '' : row[key];
};
const spreadsheetText = (value: unknown) => String(value ?? '').trim();
const spreadsheetMoney = (value: unknown) => {
  const text = spreadsheetText(value).replace(/,/g, '');
  if (!text) return 0;
  const number = Number(text);
  if (!Number.isFinite(number)) throw new Error('must be a valid number');
  return number;
};
const spreadsheetStatus = (value: unknown) => {
  const thai: Record<
    string,
    'AVAILABLE' | 'NOT_AVAILABLE' | 'RESERVED' | 'SOLD'
  > = {
    พร้อมขาย: 'AVAILABLE',
    ไม่พร้อมขาย: 'NOT_AVAILABLE',
    จองแล้ว: 'RESERVED',
    ขายแล้ว: 'SOLD',
  };
  return (
    (thai[spreadsheetText(value)] ??
      spreadsheetText(value).toUpperCase().replace(/\s+/g, '_')) ||
    'AVAILABLE'
  );
};
async function generatedSkus(c: Parameters<typeof auth>[0], count: number) {
  return generateSkus(c.env.DB, count);
}
function parseProductBullets(value: string | null): string[] {
  try {
    const parsed: unknown = JSON.parse(value || '[]');
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}
function parseProductSources(value: string | null) {
  try {
    const parsed: unknown = JSON.parse(value || '[]');
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is { title: string; url: string } =>
            !!item &&
            typeof item === 'object' &&
            typeof (item as { title?: unknown }).title === 'string' &&
            typeof (item as { url?: unknown }).url === 'string',
        )
      : [];
  } catch {
    return [];
  }
}
function parseProductRatingReasons(value: string | null): {
  price: string;
  design: string;
  qualityPerformance: string;
} {
  try {
    const parsed: unknown = JSON.parse(value || '{}');
    if (!parsed || typeof parsed !== 'object')
      return { price: '', design: '', qualityPerformance: '' };
    const item = parsed as Record<string, unknown>;
    return {
      price: typeof item.price === 'string' ? item.price : '',
      design: typeof item.design === 'string' ? item.design : '',
      qualityPerformance:
        typeof item.qualityPerformance === 'string'
          ? item.qualityPerformance
          : '',
    };
  } catch {
    return { price: '', design: '', qualityPerformance: '' };
  }
}
function productResponse<
  T extends {
    features: string;
    strengths: string;
    weaknesses: string;
    analysisSources: string;
    ratingReasons: string;
  },
>(product: T) {
  return {
    ...product,
    features: parseProductBullets(product.features),
    strengths: parseProductBullets(product.strengths),
    weaknesses: parseProductBullets(product.weaknesses),
    analysisSources: parseProductSources(product.analysisSources),
    ratingReasons: parseProductRatingReasons(product.ratingReasons),
  };
}
const activity = (
  c: Parameters<typeof auth>[0],
  entityType: string,
  entityId: string,
  action: string,
  description: string,
) =>
  db(c)
    .insert(s.activities)
    .values({
      id: id(),
      entityType,
      entityId,
      action,
      description,
      userEmail: c.get('email'),
      createdAt: now(),
    });
const getProduct = async (c: Parameters<typeof auth>[0], productId: string) => {
  const [p] = await db(c)
    .select()
    .from(s.products)
    .where(and(eq(s.products.id, productId), isNull(s.products.archivedAt)));
  if (!p) fail(404, 'Equipment not found.');
  return productResponse(p);
};
const getLead = async (c: Parameters<typeof auth>[0], leadId: string) => {
  const [l] = await db(c).select().from(s.leads).where(eq(s.leads.id, leadId));
  if (!l) fail(404, 'Lead not found.');
  return l;
};
const getCustomer = async (
  c: Parameters<typeof auth>[0],
  customerId: string,
) => {
  const [v] = await db(c)
    .select()
    .from(s.customers)
    .where(eq(s.customers.id, customerId));
  if (!v) fail(404, 'Customer not found.');
  return v;
};
const activities = async (
  c: Parameters<typeof auth>[0],
  entityType: string,
  entityId: string,
) =>
  db(c)
    .select()
    .from(s.activities)
    .where(
      and(
        eq(s.activities.entityType, entityType),
        eq(s.activities.entityId, entityId),
      ),
    )
    .orderBy(desc(s.activities.createdAt))
    .limit(50);
app.use('*', secureHeaders());
app.use('*', async (c, next) => {
  await next();
  if (c.req.path !== '/api/news') c.header('Cache-Control', 'private, no-store');
  if (!import.meta.env.DEV)
    c.header(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-src https://www.google.com https://maps.google.com; frame-ancestors 'self'; base-uri 'none'; form-action 'self'",
    );
});
app.use('/api/*', auth);
app.use('/api/*', async (c, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('Origin');
    if (
      (origin && origin !== new URL(c.req.url).origin) ||
      c.req.header('Sec-Fetch-Site') === 'cross-site'
    )
      return c.json(
        {
          error: { code: 'FORBIDDEN', message: 'Cross-site request blocked.' },
        },
        403,
      );
  }
  return next();
});
app.use(
  '/api/*',
  bodyLimit({
    maxSize: 52 * 1024 * 1024,
    onError: (c) =>
      c.json(
        {
          error: { message: 'Upload is too large.', code: 'PAYLOAD_TOO_LARGE' },
        },
        413,
      ),
  }),
);
app.onError((error, c) => {
  if (error instanceof ZodError)
    return c.json(
      {
        error: {
          code: 'VALIDATION',
          message: 'Please check the highlighted fields.',
          fields: error.flatten().fieldErrors,
        },
      },
      422,
    );
  if (error instanceof HTTPException)
    return c.json(
      { error: { code: 'REQUEST_ERROR', message: error.message } },
      error.status,
    );
  if (error instanceof SyntaxError)
    return c.json(
      { error: { code: 'INVALID_JSON', message: 'Invalid JSON body.' } },
      400,
    );
  const message =
    error.cause instanceof Error ? error.cause.message : error.message;
  if (
    /UNIQUE constraint|Product is not available|Reservation does not match|Sold products cannot|Reserve this product|Release the reservation|Lead is already won|Product has an active|Sale does not match|Product is reserved|CHECK constraint|FOREIGN KEY constraint/i.test(
      message,
    )
  )
    return c.json(
      {
        error: {
          code: 'CONFLICT',
          message:
            'This change conflicts with the current data. Refresh and try again; check SKU uniqueness and reservation status.',
        },
      },
      409,
    );
  console.error(
    JSON.stringify({
      event: 'request_error',
      path: c.req.path,
      type: error.name,
      ...(import.meta.env.DEV
        ? { message: error.message, cause: message }
        : {}),
    }),
  );
  return c.json(
    {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'The request could not be completed. Please retry.',
      },
    },
    500,
  );
});
app.route('/api/line', lineRoutes);
app.post('/internal/catalog-chat-notify', (c) => notifyCatalogChat(c.env, c.req.raw));
app.route('/api/auth', passwordAuthRoutes);
app.route('/api/integrations/meta', metaRoutes);
app.route('/api/integrations/gmail', gmailOAuthRoutes);
app.route('/api/email', gmailRoutes);
app.route('/api/meta', metaDomainRoutes);
app.route('/api/chat', chatRoutes);
app.route('/api/salespeople', salespeopleRoutes);
app.route('/api/quotations', quotationRoutes);
app.route('/api/quotation-settings', quotationSettingsRoutes);
app.route('/api/bank-accounts', bankAccountRoutes);
app.route('/api/commissions', commissionRoutes);
app.route('/api/warranty-sets', warrantyRoutes);
app.route('/api/invoices', invoiceRoutes);
app.route('/api/deliveries', deliveryRoutes);
app.route('/api/reports', reportRoutes);
app.route('/api/notifications', notificationRoutes);
app.route('/api/calendar', eventsRoutes);
app.route('/api/space-layouts', spaceLayoutRoutes);
app.route('/api', catalogsRoutes);
app.route('/api', financeRoutes);
app.route('/api', newsRoutes);
app.get('/api/exchange-rate', async (c) =>
  c.json(await exchangeRate(c.env.DB, fetch, new Date(), c.env.BOT_API_KEY)),
);
app.get('/api/settings', async (c) => {
  const [brandSetting] = await db(c)
    .select()
    .from(s.settings)
    .where(eq(s.settings.key, 'brands'));
  const brands = brandSetting
    ? JSON.parse(brandSetting.value)
    : (
        await db(c)
          .selectDistinct({ brand: s.products.brand })
          .from(s.products)
          .where(isNull(s.products.archivedAt))
          .orderBy(s.products.brand)
      )
        .map((row) => row.brand)
        .filter(Boolean);
  const [categorySetting] = await db(c)
    .select()
    .from(s.settings)
    .where(eq(s.settings.key, 'categories'));
  const categories = categorySetting
    ? JSON.parse(categorySetting.value)
    : [
        ...new Set([
          ...productCategories,
          ...(
            await db(c)
              .selectDistinct({ category: s.products.category })
              .from(s.products)
              .where(isNull(s.products.archivedAt))
              .orderBy(s.products.category)
          )
            .map((row) => row.category)
            .filter(Boolean),
        ]),
      ];
  const [row] = await db(c)
    .select()
    .from(s.settings)
    .where(eq(s.settings.key, 'conditions'));
  return c.json({
    brands,
    categories,
    conditions: JSON.parse(row.value),
    userEmail: c.get('email'),
    environment: c.env.ENVIRONMENT,
    aiConfigured: !!(c.env.AI_API_KEY && c.env.AI_MODEL && c.env.AI_BASE_URL),
    maxUploadMB: Number(c.env.MAX_UPLOAD_MB),
    timezone: c.env.BUSINESS_TIMEZONE,
    canManageUsers: c.get('email').toLowerCase() === (c.env.AUTH_ADMIN_EMAIL ?? c.env.ALLOWED_EMAILS.split(',')[0] ?? '').trim().toLowerCase(),
  });
});
app.patch('/api/settings', async (c) => {
  const data = z
    .object({
      conditions: z
        .array(z.string().trim().min(1).max(80))
        .min(1)
        .max(30)
        .refine(
          (v) => new Set(v).size === v.length,
          'Conditions must be unique',
        )
        .optional(),
      brands: z
        .array(z.string().trim().min(1).max(120))
        .max(200)
        .refine(
          (v) =>
            new Set(v.map((brand) => brand.toLowerCase())).size === v.length,
          'Brands must be unique',
        )
        .optional(),
      categories: z
        .array(z.string().trim().min(1).max(120))
        .max(200)
        .refine(
          (v) =>
            new Set(v.map((category) => category.toLowerCase())).size ===
            v.length,
          'Categories must be unique',
        )
        .optional(),
    })
    .refine(
      (data) =>
        data.conditions !== undefined ||
        data.brands !== undefined ||
        data.categories !== undefined,
      'Choose a setting to update',
    )
    .parse(await c.req.json());
  const operations = (['conditions', 'brands', 'categories'] as const).flatMap(
    (key) =>
      data[key] === undefined
        ? []
        : [
            db(c)
              .insert(s.settings)
              .values({ key, value: JSON.stringify(data[key]) })
              .onConflictDoUpdate({
                target: s.settings.key,
                set: { value: JSON.stringify(data[key]) },
              }),
            activity(c, 'settings', key, 'updated', `Equipment ${key} updated`),
          ],
  );
  await db(c).batch(
    operations as [(typeof operations)[number], ...typeof operations],
  );
  return c.json(data);
});
async function productList(c: Parameters<typeof auth>[0]) {
  const q = c.req.query('q')?.slice(0, 200);
  const clauses = [isNull(s.products.archivedAt)];
  if (q)
    clauses.push(
      or(
        ...[
          s.products.sku,
          s.products.brand,
          s.products.model,
          s.products.targetBodyPart,
          s.products.category,
          s.products.serialNumber,
        ].map((col) => like(col, `%${q}%`)),
      )!,
    );
  for (const key of ['brand', 'category', 'status', 'condition', 'targetBodyPart'] as const) {
    const v = c.req.query(key);
    if (v) clauses.push(eq(s.products[key], v));
  }
  const sort = c.req.query('sort');
  const order =
    sort === 'price-asc'
      ? s.products.sellingPrice
      : sort === 'price-desc'
        ? desc(s.products.sellingPrice)
        : sort === 'brand'
          ? s.products.brand
          : desc(s.products.createdAt);
  return db(c)
    .select({
      ...getTableColumns(s.products),
      primaryImageId: sql<
        string | null
      >`(SELECT id FROM product_images WHERE product_id=products.id ORDER BY is_primary DESC,sort_order LIMIT 1)`,
      reservedCustomerName: sql<
        string | null
      >`(SELECT customers.name FROM reservations JOIN customers ON customers.id=reservations.customer_id WHERE reservations.product_id=products.id)`,
    })
    .from(s.products)
    .where(and(...clauses))
    .orderBy(order)
    .limit(1000)
    .then((rows) => rows.map(productResponse));
}
app.get('/api/products', async (c) => c.json(await productList(c)));
app.get('/api/products/next-sku', async (c) =>
  c.json({ sku: await nextSku(c.env.DB) }),
);
app.post('/api/products', async (c) => {
  const raw = await c.req.json();
  const data = productInput.parse(raw);
  const analysis = productUpdateInput.parse(raw);
  if (data.status === 'RESERVED')
    fail(422, 'Save the equipment first, then reserve it for a customer.');
  const productId = id(),
    time = now();
  const [generatedSku] = await generatedSkus(c, data.sku ? 0 : 1);
  const sku = data.sku || generatedSku;
  await db(c).batch([
    db(c)
      .insert(s.products)
      .values({
        ...data,
        isPublished: true,
        showPrice: false,
        publicSlug: `product-${sku.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}-${productId.slice(0, 8)}`,
        publicDescriptionTh: data.descriptionTh,
        publicDescriptionEn: data.descriptionEn,
        publishedAt: time,
        priceRating: analysis.priceRating ?? null,
        designRating: analysis.designRating ?? null,
        qualityPerformanceRating: analysis.qualityPerformanceRating ?? null,
        features: JSON.stringify(analysis.features ?? []),
        strengths: JSON.stringify(analysis.strengths ?? []),
        weaknesses: JSON.stringify(analysis.weaknesses ?? []),
        analysisSources: JSON.stringify(analysis.analysisSources ?? []),
        ratingReasons: JSON.stringify(
          analysis.ratingReasons ?? {
            price: '',
            design: '',
            qualityPerformance: '',
          },
        ),
        sku,
        id: productId,
        createdAt: time,
        updatedAt: time,
        soldAt: data.status === 'SOLD' ? time : null,
      }),
    activity(
      c,
      'product',
      productId,
      'created',
      `${data.brand} ${data.model} added`,
    ),
  ]);
  return c.json(await getProduct(c, productId), 201);
});
app.post('/api/products/import', async (c) => {
  const form = await c.req.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string')
    fail(422, 'Choose an Excel (.xlsx) file.');
  const upload = file as File;
  if (!upload.name.toLowerCase().endsWith('.xlsx'))
    fail(422, 'Choose an Excel (.xlsx) file.');
  if (upload.size > 5 * 1024 * 1024)
    fail(422, 'Excel file must be 5 MB or smaller.');
  let rows: { rowNumber: number; values: Record<string, unknown> }[] = [];
  try {
    const [headers = [], ...dataRows] = await readXlsxFile(
      await upload.arrayBuffer(),
    );
    rows = dataRows
      .map((row, index) => ({ row, rowNumber: index + 2 }))
      .filter(({ row }) =>
        row.some((cell) => cell !== null && String(cell).trim() !== ''),
      )
      .map(({ row, rowNumber }) => ({
        rowNumber,
        values: Object.fromEntries(
          headers.map((header, index) => [
            String(header ?? ''),
            row[index] ?? '',
          ]),
        ),
      }));
  } catch {
    fail(422, 'The Excel file could not be read.');
  }
  if (!rows.length) fail(422, 'The Excel file has no product rows.');
  if (rows.length > 200)
    fail(422, 'Excel import supports up to 200 products at a time.');
  const issues: string[] = [];
  const [categorySetting] = await db(c)
    .select()
    .from(s.settings)
    .where(eq(s.settings.key, 'categories'));
  const allowedCategories: string[] = categorySetting
    ? JSON.parse(categorySetting.value)
    : productCategories;
  const parsed = rows.flatMap(({ values: row, rowNumber }) => {
    try {
      const status = spreadsheetStatus(spreadsheetValue(row, 'status'));
      if (status === 'RESERVED')
        throw new Error(
          'reserved status requires a customer and cannot be imported',
        );
      return [
        productInput.parse({
          brand: spreadsheetText(spreadsheetValue(row, 'brand')),
          model: spreadsheetText(spreadsheetValue(row, 'model')),
          targetBodyPart: spreadsheetText(spreadsheetValue(row, 'targetBodyPart')),
          sku: spreadsheetText(spreadsheetValue(row, 'sku')) || undefined,
          category: importCategory(
            spreadsheetValue(row, 'category'),
            allowedCategories,
          ),
          serialNumber: spreadsheetText(spreadsheetValue(row, 'serialNumber')),
          condition: spreadsheetText(spreadsheetValue(row, 'condition')),
          purchaseCost: spreadsheetMoney(spreadsheetValue(row, 'purchaseCost')),
          sellingPrice: spreadsheetMoney(spreadsheetValue(row, 'sellingPrice')),
          status,
          location: spreadsheetText(spreadsheetValue(row, 'location')),
          notes: spreadsheetText(spreadsheetValue(row, 'notes')),
        }),
      ];
    } catch (error) {
      const message =
        error instanceof ZodError
          ? error.issues.map((issue) => issue.message).join(', ')
          : error instanceof Error
            ? error.message
            : 'is invalid';
      issues.push(`Row ${rowNumber}: ${message}`);
      return [];
    }
  });
  const suppliedSkus = parsed.flatMap((product) =>
    product.sku ? [product.sku] : [],
  );
  if (new Set(suppliedSkus).size !== suppliedSkus.length)
    issues.push('SKU values must be unique within the Excel file.');
  if (issues.length)
    fail(
      422,
      `Fix the Excel file before importing. ${issues.slice(0, 8).join(' ')}`,
    );
  if (suppliedSkus.length) {
    const existing = await db(c)
      .select({ sku: s.products.sku })
      .from(s.products)
      .where(inArray(s.products.sku, suppliedSkus));
    if (existing.length)
      fail(
        409,
        `SKU already exists: ${existing.map((product) => product.sku).join(', ')}`,
      );
  }
  const generated = await generatedSkus(
    c,
    parsed.filter((product) => !product.sku).length,
  );
  let generatedIndex = 0;
  const time = now();
  const products = parsed.map((data) => {
    const productId = id();
    const sku = data.sku || generated[generatedIndex++];
    return {
      ...data,
      sku,
      id: productId,
      createdAt: time,
      updatedAt: time,
      isPublished: true,
      showPrice: false,
      publicSlug: `product-${sku.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}-${productId.slice(0, 8)}`,
      publicDescriptionTh: data.descriptionTh,
      publicDescriptionEn: data.descriptionEn,
      publishedAt: time,
      soldAt: data.status === 'SOLD' ? time : null,
    };
  });
  const operations = products.flatMap((product) => [
    db(c).insert(s.products).values(product),
    activity(
      c,
      'product',
      product.id,
      'created',
      `${product.brand} ${product.model} imported from Excel`,
    ),
  ]);
  await db(c).batch(
    operations as [(typeof operations)[number], ...typeof operations],
  );
  return c.json({ created: products.length }, 201);
});
app.get('/api/products/:id', async (c) => {
  const product = await getProduct(c, c.req.param('id'));
  const images = await db(c)
    .select()
    .from(s.images)
    .where(eq(s.images.productId, product.id))
    .orderBy(s.images.sortOrder);
  const [reservation] = await db(c)
    .select({
      ...getTableColumns(s.reservations),
      customerName: s.customers.name,
    })
    .from(s.reservations)
    .innerJoin(s.customers, eq(s.reservations.customerId, s.customers.id))
    .where(eq(s.reservations.productId, product.id));
  return c.json({
    product,
    images,
    reservation: reservation ?? null,
    activities: await activities(c, 'product', product.id),
  });
});
// Authenticated users can also update manual catalog copy independently.
app.patch('/api/products/:id/catalog-detail', async (c) => {
  const product = await getProduct(c, c.req.param('id'));
  const { catalogDetail } = z.object({
    catalogDetail: z.string().trim().max(10000),
  }).strict().parse(await c.req.json());
  await db(c).batch([
    db(c).update(s.products).set({ catalogDetail, updatedAt: now() })
      .where(eq(s.products.id, product.id)),
    activity(c, 'product', product.id, 'catalog_detail_updated', 'Catalog Detail updated manually'),
  ]);
  return c.json(await getProduct(c, product.id));
});
app.patch('/api/products/:id', async (c) => {
  const p = await getProduct(c, c.req.param('id'));
  const raw = await c.req.json();
  const data = provided(productUpdateInput.parse(raw), raw);
  const {
    features,
    strengths,
    weaknesses,
    analysisSources,
    ratingReasons,
    ...fields
  } = data;
  const dbData = {
    ...fields,
    ...(features === undefined ? {} : { features: JSON.stringify(features) }),
    ...(strengths === undefined
      ? {}
      : { strengths: JSON.stringify(strengths) }),
    ...(weaknesses === undefined
      ? {}
      : { weaknesses: JSON.stringify(weaknesses) }),
    ...(analysisSources === undefined
      ? {}
      : { analysisSources: JSON.stringify(analysisSources) }),
    ...(ratingReasons === undefined
      ? {}
      : { ratingReasons: JSON.stringify(ratingReasons) }),
  };
  if (
    data.status &&
    data.status !== p.status &&
    !(
      ['AVAILABLE', 'NOT_AVAILABLE'].includes(p.status) &&
      ['AVAILABLE', 'NOT_AVAILABLE'].includes(data.status)
    )
  )
    fail(
      422,
      'Use Reserve, Release reservation, or Mark sold to change status.',
    );
  // The selling price of sold equipment stays as sale history; the purchase
  // cost can still be corrected (and is copied to the sale record below).
  if (
    p.status === 'SOLD' &&
    data.sellingPrice !== undefined &&
    data.sellingPrice !== p.sellingPrice
  )
    fail(422, 'Prices on sold equipment are retained as sale history.');
  if (data.sku === '') fail(422, 'SKU cannot be empty.');
  const soldCostChanged =
    p.status === 'SOLD' &&
    data.purchaseCost !== undefined &&
    data.purchaseCost !== p.purchaseCost;
  await db(c).batch([
    db(c)
      .update(s.products)
      .set({ ...dbData, updatedAt: now() })
      .where(eq(s.products.id, p.id)),
    ...(soldCostChanged
      ? [
          // Sales and profit reports read the cost saved on the sale record.
          db(c)
            .update(s.productSales)
            .set({ purchaseCost: data.purchaseCost })
            .where(eq(s.productSales.productId, p.id)),
          activity(
            c,
            'product',
            p.id,
            'sold_cost_updated',
            `Purchase cost of sold equipment changed from ${p.purchaseCost} to ${data.purchaseCost}`,
          ),
        ]
      : []),
    activity(c, 'product', p.id, 'updated', 'Equipment details updated'),
  ]);
  return c.json(await getProduct(c, p.id));
});
app.delete('/api/products/:id', async (c) => {
  const p = await getProduct(c, c.req.param('id'));
  if (p.status === 'RESERVED')
    fail(409, 'Release the reservation before archiving.');
  const linked = await db(c)
    .select()
    .from(s.leadProducts)
    .innerJoin(s.leads, eq(s.leads.id, s.leadProducts.leadId))
    .where(
      and(
        eq(s.leadProducts.productId, p.id),
        inArray(s.leads.status, ['NEW', 'CONTACTED', 'INTERESTED', 'QUOTED']),
      ),
    );
  if (linked.length)
    fail(409, 'Remove this equipment from active leads before archiving.');
  await db(c).batch([
    db(c)
      .update(s.products)
      .set({ archivedAt: now(), updatedAt: now() })
      .where(eq(s.products.id, p.id)),
    activity(
      c,
      'product',
      p.id,
      'archived',
      'Equipment archived; historical record retained',
    ),
  ]);
  return c.json({ ok: true });
});
app.post('/api/products/:id/reserve', async (c) => {
  const p = await getProduct(c, c.req.param('id'));
  const data = z
    .object({
      customerId: z.string().min(1),
      leadId: z.string().nullable().optional(),
      expiresAt: z.string().datetime().nullable().optional(),
      notes: z.string().max(10000).default(''),
    })
    .parse(await c.req.json());
  if (data.expiresAt && data.expiresAt <= now())
    fail(422, 'Reservation expiry must be in the future.');
  await getCustomer(c, data.customerId);
  await db(c).batch([
    db(c)
      .insert(s.reservations)
      .values({ ...data, id: id(), productId: p.id, reservedAt: now() }),
    activity(c, 'product', p.id, 'reserved', 'Equipment reserved for customer'),
  ]);
  return c.json(await getProduct(c, p.id));
});
app.post('/api/products/:id/release-reservation', async (c) => {
  const p = await getProduct(c, c.req.param('id'));
  if (p.status !== 'RESERVED') fail(409, 'Equipment is not reserved.');
  await db(c).batch([
    db(c).delete(s.reservations).where(eq(s.reservations.productId, p.id)),
    activity(c, 'product', p.id, 'released', 'Reservation released'),
  ]);
  return c.json(await getProduct(c, p.id));
});
app.post('/api/products/:id/mark-sold', async (c) => {
  const p = await getProduct(c, c.req.param('id'));
  if (p.status === 'SOLD') return c.json(p);
  if (p.status === 'NOT_AVAILABLE')
    fail(409, 'Make the equipment available before selling it.');
  await db(c).batch([
    db(c).insert(s.productSales).values({
      productId: p.id,
      soldAt: now(),
      sellingPrice: p.sellingPrice,
      purchaseCost: p.purchaseCost,
    }),
    activity(c, 'product', p.id, 'sold', 'Equipment marked sold'),
  ]);
  return c.json(await getProduct(c, p.id));
});
app.get('/api/customers', async (c) => {
  const q = c.req.query('q')?.slice(0, 200);
  return c.json(
    await db(c)
      .select()
      .from(s.customers)
      .where(
        q
          ? or(
              like(s.customers.name, `%${q}%`),
              like(s.customers.companyName, `%${q}%`),
              like(s.customers.phone, `%${q}%`),
              like(s.customers.instagram, `%${q.replace(/^@/, '')}%`),
            )
          : undefined,
      )
      .orderBy(s.customers.name)
      .limit(1000),
  );
});
app.post('/api/customers', async (c) => {
  const data = customerInput.parse(await c.req.json());
  const customerId = id();
  await db(c).batch([
    db(c)
      .insert(s.customers)
      .values({ ...data, id: customerId, createdAt: now(), updatedAt: now() }),
    activity(c, 'customer', customerId, 'created', `${data.name} added`),
  ]);
  return c.json(await getCustomer(c, customerId), 201);
});
app.patch('/api/customers/:id', async (c) => {
  const customer = await getCustomer(c, c.req.param('id'));
  const raw = await c.req.json();
  const data = provided(customerInput.partial().parse(raw), raw);
  await db(c).batch([
    db(c)
      .update(s.customers)
      .set({ ...data, updatedAt: now() })
      .where(eq(s.customers.id, customer.id)),
    activity(c, 'customer', customer.id, 'updated', 'Customer details updated'),
  ]);
  return c.json(await getCustomer(c, customer.id));
});
app.delete('/api/customers/:id', async (c) => {
  const customer = await getCustomer(c, c.req.param('id'));
  const [lead, reservation, sale, quotation] = await Promise.all([
    db(c)
      .select({ id: s.leads.id })
      .from(s.leads)
      .where(eq(s.leads.customerId, customer.id))
      .limit(1),
    db(c)
      .select({ id: s.reservations.id })
      .from(s.reservations)
      .where(eq(s.reservations.customerId, customer.id))
      .limit(1),
    db(c)
      .select({ productId: s.productSales.productId })
      .from(s.productSales)
      .where(eq(s.productSales.customerId, customer.id))
      .limit(1),
    c.env.DB.prepare('SELECT id FROM quotations WHERE customer_id=? LIMIT 1')
      .bind(customer.id)
      .first<{ id: string }>(),
  ]);
  if (lead.length || reservation.length || sale.length || quotation)
    fail(
      409,
      'Cannot delete a customer with sales, reservations, or deal history.',
    );
  await db(c).batch([
    db(c)
      .delete(s.activities)
      .where(
        and(
          eq(s.activities.entityType, 'customer'),
          eq(s.activities.entityId, customer.id),
        ),
      ),
    db(c).delete(s.customers).where(eq(s.customers.id, customer.id)),
  ]);
  return c.body(null, 204);
});
async function leadList(c: Parameters<typeof auth>[0]): Promise<Lead[]> {
  const rows = await db(c)
    .select({ ...getTableColumns(s.leads), customerName: s.customers.name })
    .from(s.leads)
    .innerJoin(s.customers, eq(s.customers.id, s.leads.customerId))
    .orderBy(desc(s.leads.updatedAt));
  const links = await db(c)
    .select({ leadId: s.leadProducts.leadId, product: s.products })
    .from(s.leadProducts)
    .innerJoin(s.products, eq(s.products.id, s.leadProducts.productId));
  return rows.map((l) => ({
    ...l,
    productIds: links.filter((p) => p.leadId === l.id).map((p) => p.product.id),
    products: links
      .filter((p) => p.leadId === l.id)
      .map((p) => productResponse(p.product)),
  }));
}
app.get('/api/customers/:id', async (c) => {
  const customer = await getCustomer(c, c.req.param('id'));
  const quotations = await c.env.DB.prepare(
    'SELECT id,quotation_number AS quotationNumber,status,issue_date AS issueDate,valid_until AS validUntil,currency,grand_total_minor AS grandTotalMinor FROM quotations WHERE customer_id=? ORDER BY created_at DESC LIMIT 100',
  )
    .bind(customer.id)
    .all();
  return c.json({
    customer,
    leads: (await leadList(c)).filter((l) => l.customerId === customer.id),
    activities: await activities(c, 'customer', customer.id),
    quotations: quotations.results.map((quote) => ({
      ...quote,
      grandTotal: Number(quote.grandTotalMinor) / 100,
      grandTotalMinor: undefined,
    })),
  });
});
app.get('/api/leads', async (c) => c.json(await leadList(c)));
async function validateProducts(c: Parameters<typeof auth>[0], ids: string[]) {
  if (new Set(ids).size !== ids.length)
    fail(422, 'Choose each product only once.');
  for (const productId of ids) await getProduct(c, productId);
}
app.post('/api/leads', async (c) => {
  const { productIds, ...data } = leadInput.parse(await c.req.json());
  if (data.status === 'WON')
    fail(422, 'Create the lead first, then choose the items sold.');
  if (data.status === 'LOST' && !data.lostReason)
    fail(422, 'Choose why this lead was lost.');
  if (data.status !== 'LOST') {
    data.lostReason = '';
    data.lostNote = '';
  }
  if (data.assignedTo && !(await workspaceSalesEmails(c.env)).includes(data.assignedTo))
    fail(422, 'Choose an authorized salesperson.');
  await getCustomer(c, data.customerId);
  await validateProducts(c, productIds);
  const leadId = id();
  const d = db(c);
  await d.batch([
    d
      .insert(s.leads)
      .values({ ...data, id: leadId, createdAt: now(), updatedAt: now() }),
    ...productIds.map((productId) =>
      d.insert(s.leadProducts).values({ leadId, productId }),
    ),
    activity(c, 'lead', leadId, 'created', data.title),
  ]);
  return c.json({ ...(await getLead(c, leadId)), productIds }, 201);
});
/**
 * One-step capture of an Instagram enquiry: reuses the customer with the same
 * username (or creates one) and opens a lead. A customer who already has an open
 * lead is returned as `existing` and nothing is written.
 */
app.post('/api/leads/instagram', async (c) => {
  const data = instagramLeadInput.parse(await c.req.json());
  await validateProducts(c, data.productIds);
  const d = db(c);
  const [known] = await d
    .select()
    .from(s.customers)
    .where(eq(s.customers.instagram, data.instagram))
    .orderBy(s.customers.createdAt)
    .limit(1);
  if (known) {
    const [open] = await d
      .select({ id: s.leads.id })
      .from(s.leads)
      .where(
        and(
          eq(s.leads.customerId, known.id),
          inArray(s.leads.status, ['NEW', 'CONTACTED', 'INTERESTED', 'QUOTED']),
        ),
      )
      .orderBy(desc(s.leads.updatedAt))
      .limit(1);
    if (open) return c.json({ leadId: open.id, existing: true });
  }
  const email = c.get('email');
  const customerId = known?.id ?? id();
  const leadId = id();
  const timestamp = now();
  const name = data.name || `@${data.instagram}`;
  const title = `IG @${data.instagram}`;
  const lead = d.insert(s.leads).values({
    id: leadId,
    customerId,
    title,
    status: 'NEW',
    assignedTo: (await workspaceSalesEmails(c.env)).includes(email) ? email : '',
    estimatedValue: 0,
    lastContactAt: timestamp,
    nextFollowUpAt: data.nextFollowUpAt,
    notes: data.notes,
    source: 'INSTAGRAM',
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  const rest = [
    ...data.productIds.map((productId) =>
      d.insert(s.leadProducts).values({ leadId, productId }),
    ),
    activity(c, 'lead', leadId, 'created', title),
  ];
  if (known) await d.batch([lead, ...rest]);
  else
    await d.batch([
      d.insert(s.customers).values({
        ...customerInput.parse({ name, instagram: data.instagram }),
        id: customerId,
        createdAt: timestamp,
        updatedAt: timestamp,
      }),
      lead,
      activity(c, 'customer', customerId, 'created', `${name} added`),
      ...rest,
    ]);
  return c.json({ leadId, existing: false }, 201);
});
app.get('/api/leads/:id', async (c) => {
  const lead = await getLead(c, c.req.param('id'));
  const linked = await db(c)
    .select({ product: s.products })
    .from(s.leadProducts)
    .innerJoin(s.products, eq(s.products.id, s.leadProducts.productId))
    .where(eq(s.leadProducts.leadId, lead.id));
  return c.json({
    lead: { ...lead, productIds: linked.map((p) => p.product.id) },
    customer: await getCustomer(c, lead.customerId),
    products: linked.map((p) => productResponse(p.product)),
    activities: await activities(c, 'lead', lead.id),
    messenger: await c.env.DB.prepare("SELECT ml.conversation_id AS conversationId, ml.source, mc.display_name AS displayName FROM meta_lead_links ml JOIN meta_conversations mc ON mc.id=ml.conversation_id WHERE ml.lead_id=? AND mc.mode='LIVE'").bind(lead.id).first(),
  });
});
app.patch('/api/leads/:id', async (c) => {
  const lead = await getLead(c, c.req.param('id'));
  const raw = await c.req.json();
  const { productIds, ...data } = provided(leadInput.partial().parse(raw), raw);
  if (data.assignedTo && !(await workspaceSalesEmails(c.env)).includes(data.assignedTo))
    fail(422, 'Choose an authorized salesperson.');
  if (data.status === 'WON' && lead.status !== 'WON')
    fail(422, 'Use the win action to select sold equipment.');
  if (lead.status === 'WON' && data.status && data.status !== 'WON')
    fail(409, 'Won deals cannot be reopened; inventory has already been sold.');
  if (data.status === lead.status) delete data.status;
  const finalStatus = data.status ?? lead.status;
  if (finalStatus === 'LOST' && !(data.lostReason ?? lead.lostReason))
    fail(422, 'Choose why this lead was lost.');
  if (finalStatus !== 'LOST' && (data.lostReason !== undefined || lead.lostReason)) {
    data.lostReason = '';
    data.lostNote = '';
  }
  if (data.customerId && data.customerId !== lead.customerId)
    fail(422, 'Create a new lead to change the customer.');
  if (productIds) {
    await validateProducts(c, productIds);
    const reserved = await db(c)
      .select()
      .from(s.reservations)
      .where(eq(s.reservations.leadId, lead.id));
    if (reserved.some((r) => !productIds.includes(r.productId)))
      fail(409, 'Release reservations before removing their equipment.');
  }
  const d = db(c);
  await d.batch([
    d
      .update(s.leads)
      .set({ ...data, updatedAt: now() })
      .where(eq(s.leads.id, lead.id)),
    ...(productIds
      ? [
          d.delete(s.leadProducts).where(eq(s.leadProducts.leadId, lead.id)),
          ...productIds.map((productId) =>
            d.insert(s.leadProducts).values({ leadId: lead.id, productId }),
          ),
        ]
      : []),
    activity(
      c,
      'lead',
      lead.id,
      data.nextFollowUpAt !== undefined
        ? 'followup_changed'
        : data.status
          ? 'status_changed'
          : 'updated',
      data.status
        ? `Lead moved to ${data.status}${data.status === 'LOST' ? ` (${data.lostReason ?? lead.lostReason})` : ''}`
        : 'Lead details updated',
    ),
  ]);
  return c.json(await getLead(c, lead.id));
});
app.delete('/api/leads/:id', async (c) => {
  const lead = await getLead(c, c.req.param('id'));
  if (lead.status === 'WON')
    fail(409, 'Won deals cannot be deleted; sales history must be retained.');
  const [reservation, sale] = await Promise.all([
    c.env.DB.prepare('SELECT id FROM reservations WHERE lead_id=? LIMIT 1')
      .bind(lead.id)
      .first(),
    c.env.DB.prepare(
      'SELECT product_id FROM product_sales WHERE lead_id=? LIMIT 1',
    )
      .bind(lead.id)
      .first(),
  ]);
  if (reservation)
    fail(409, 'Release this lead’s equipment reservations before deleting it.');
  if (sale) fail(409, 'Deals linked to a recorded sale cannot be deleted.');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM line_reminders WHERE lead_id=?').bind(
      lead.id,
    ),
    c.env.DB.prepare('DELETE FROM lead_products WHERE lead_id=?').bind(lead.id),
    c.env.DB.prepare(
      "DELETE FROM activities WHERE entity_type='lead' AND entity_id=?",
    ).bind(lead.id),
    c.env.DB.prepare('DELETE FROM leads WHERE id=?').bind(lead.id),
  ]);
  return c.body(null, 204);
});
app.post('/api/leads/:id/win', async (c) => {
  const lead = await getLead(c, c.req.param('id'));
  if (lead.status === 'WON') fail(409, 'This lead is already won.');
  const { productIds } = z
    .object({ productIds: z.array(z.string()).max(100) })
    .parse(await c.req.json());
  await validateProducts(c, productIds);
  const linked = await db(c)
    .select()
    .from(s.leadProducts)
    .where(eq(s.leadProducts.leadId, lead.id));
  if (productIds.some((v) => !linked.some((p) => p.productId === v)))
    fail(422, 'Only select products attached to this lead.');
  const d = db(c);
  const selected = await Promise.all(
    productIds.map((productId) => getProduct(c, productId)),
  );
  await d.batch([
    activity(
      c,
      'lead',
      lead.id,
      'win_started',
      'Selected equipment sale recorded',
    ),
    ...selected.map((p) =>
      d.insert(s.productSales).values({
        productId: p.id,
        leadId: lead.id,
        customerId: lead.customerId,
        soldAt: now(),
        sellingPrice: p.sellingPrice,
        purchaseCost: p.purchaseCost,
      }),
    ),
    d
      .update(s.leads)
      .set({ status: 'WON', nextFollowUpAt: null, updatedAt: now() })
      .where(eq(s.leads.id, lead.id)),
    ...productIds.map((productId) =>
      activity(c, 'product', productId, 'sold', `Sold through ${lead.title}`),
    ),
    activity(
      c,
      'lead',
      lead.id,
      'status_changed',
      `Lead won; ${productIds.length} selected product(s) sold`,
    ),
  ]);
  return c.json(await getLead(c, lead.id));
});
const day = (value: string, tz: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(value));
app.get('/api/followups', async (c) => {
  const today = day(now(), c.env.BUSINESS_TIMEZONE);
  const rows = (await leadList(c))
    .filter((l) => l.nextFollowUpAt && !['WON', 'LOST'].includes(l.status))
    .sort((a, b) => a.nextFollowUpAt!.localeCompare(b.nextFollowUpAt!));
  return c.json({
    overdue: rows.filter(
      (l) => day(l.nextFollowUpAt!, c.env.BUSINESS_TIMEZONE) < today,
    ),
    today: rows.filter(
      (l) => day(l.nextFollowUpAt!, c.env.BUSINESS_TIMEZONE) === today,
    ),
    upcoming: rows.filter(
      (l) => day(l.nextFollowUpAt!, c.env.BUSINESS_TIMEZONE) > today,
    ),
  });
});
/**
 * Leads created in the last 90 days, by source: how many came in, how many
 * were won and lost, and the won value. Lost reasons cover the same leads.
 */
function leadSourceSummary(leads: Lead[], today: string, timezone: string): Dashboard['leadSources'] {
  const start = new Date(`${today}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 89);
  const since = start.toISOString().slice(0, 10);
  const recent = leads.filter((l) => day(l.createdAt, timezone) >= since);
  const bySource = new Map<string, Dashboard['leadSources']['sources'][number]>();
  const reasons = new Map<string, number>();
  for (const l of recent) {
    const row = bySource.get(l.source) ?? { source: l.source, leads: 0, won: 0, lost: 0, wonValue: 0 };
    row.leads += 1;
    if (l.status === 'WON') {
      row.won += 1;
      row.wonValue = Math.round((row.wonValue + l.estimatedValue) * 100) / 100;
    }
    if (l.status === 'LOST') {
      row.lost += 1;
      reasons.set(l.lostReason, (reasons.get(l.lostReason) ?? 0) + 1);
    }
    bySource.set(l.source, row);
  }
  return {
    since,
    sources: [...bySource.values()].sort((a, b) => b.leads - a.leads),
    lostReasons: [...reasons]
      .map(([reason, count]) => ({ reason: reason as Lead['lostReason'], count }))
      .sort((a, b) => b.count - a.count),
  };
}
app.get('/api/dashboard', async (c) => {
  const all = await db(c)
    .select({
      ...getTableColumns(s.products),
      primaryImageId: sql<
        string | null
      >`(SELECT id FROM product_images WHERE product_id=products.id ORDER BY is_primary DESC,sort_order LIMIT 1)`,
    })
    .from(s.products);
  const products = all.filter((p) => !p.archivedAt).map(productResponse);
  const allProducts = all.map(productResponse);
  const leads = await leadList(c);
  const active = leads.filter((l) => !['WON', 'LOST'].includes(l.status));
  const today = day(now(), c.env.BUSINESS_TIMEZONE);
  const sales = allProducts.filter((p) => p.status === 'SOLD' && p.soldAt);
  const followups = active
    .filter((l) => l.nextFollowUpAt)
    .sort((a, b) => a.nextFollowUpAt!.localeCompare(b.nextFollowUpAt!));
  return c.json({
    available: products.filter((p) => p.status === 'AVAILABLE').length,
    reserved: products.filter((p) => p.status === 'RESERVED').length,
    soldThisMonth: sales.filter(
      (p) =>
        day(p.soldAt!, c.env.BUSINESS_TIMEZONE).slice(0, 7) ===
        today.slice(0, 7),
    ).length,
    inventoryCostValue:
      Math.round(
        products
          .filter((p) => p.status === 'AVAILABLE' || p.status === 'RESERVED')
          .reduce((sum, p) => sum + p.purchaseCost, 0) * 100,
      ) / 100,
    activeLeads: active.length,
    dueToday: followups.filter(
      (l) => day(l.nextFollowUpAt!, c.env.BUSINESS_TIMEZONE) === today,
    ).length,
    overdue: followups.filter(
      (l) => day(l.nextFollowUpAt!, c.env.BUSINESS_TIMEZONE) < today,
    ).length,
    recentProducts: products
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5),
    followups: followups.slice(0, 6),
    recentSales: sales
      .sort((a, b) => b.soldAt!.localeCompare(a.soldAt!))
      .slice(0, 5),
    invoices: await invoiceReminders(c.env.DB, { limit: 6 }),
    leadSources: leadSourceSummary(leads, today, c.env.BUSINESS_TIMEZONE),
  });
});
app.post('/api/products/:id/generate-description', async (c) => {
  const product = await getProduct(c, c.req.param('id'));
  const { target } = generateInput.parse(await c.req.json());
  try {
    const output = await createDescriptionProvider(c.env).generate(
      product as Product,
    );
    await activity(
      c,
      'product',
      product.id,
      'ai_generated',
      'AI draft generated for review; not saved',
    );
    return c.json(
      target === 'all'
        ? output
        : {
            [target]: output[target],
            priceRating: output.priceRating,
            designRating: output.designRating,
            qualityPerformanceRating: output.qualityPerformanceRating,
            features: output.features,
            strengths: output.strengths,
            weaknesses: output.weaknesses,
            analysisSources: output.analysisSources,
            ratingReasons: output.ratingReasons,
          },
    );
  } catch (error) {
    const unconfigured =
      error instanceof Error && error.message === 'AI_NOT_CONFIGURED';
    return c.json(
      {
        error: {
          code: unconfigured ? 'AI_NOT_CONFIGURED' : 'AI_FAILED',
          message: unconfigured
            ? 'Configure AI_API_KEY, AI_MODEL and AI_BASE_URL on the Worker.'
            : 'AI could not produce valid text. Please retry; existing descriptions are unchanged.',
        },
      },
      unconfigured ? 503 : 502,
    );
  }
});
function imageMime(bytes: Uint8Array) {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return 'image/jpeg';
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v))
    return 'image/png';
  if (
    new TextDecoder().decode(bytes.slice(0, 4)) === 'RIFF' &&
    new TextDecoder().decode(bytes.slice(8, 12)) === 'WEBP'
  )
    return 'image/webp';
  return null;
}
app.post('/api/products/:id/images', async (c) => {
  const p = await getProduct(c, c.req.param('id'));
  const form = await c.req.formData();
  const files = form.getAll('files');
  if (!files.length || files.length > 5)
    fail(422, 'Upload between one and five images at a time.');
  const validated: { file: File; bytes: ArrayBuffer; mimeType: string }[] = [];
  for (const f of files) {
    if (typeof f === 'string') fail(422, 'Choose image files.');
    const file = f as File;
    if (
      file.size === 0 ||
      file.size > Number(c.env.MAX_UPLOAD_MB) * 1024 * 1024
    )
      fail(422, `Each photo must be under ${c.env.MAX_UPLOAD_MB} MB.`);
    const bytes = await file.arrayBuffer();
    // Browsers and operating systems do not always report the same MIME type
    // for a valid image (for example, image/jpg or application/octet-stream).
    // Trust the file signature and use its canonical MIME type when storing it.
    const mimeType =
      imageMime(new Uint8Array(bytes)) ??
      fail(422, 'Only valid JPEG, PNG, and WEBP images are supported.');
    validated.push({ file, bytes, mimeType });
  }
  const old = await db(c)
    .select()
    .from(s.images)
    .where(eq(s.images.productId, p.id));
  if (old.length + files.length > 30)
    fail(422, 'Maximum 30 photos per product.');
  const uploaded: string[] = [];
  try {
    const records = [];
    for (const [i, { file, bytes, mimeType }] of validated.entries()) {
      const imageId = id(),
        key = `products/${p.id}/${imageId}`;
      await c.env.PRODUCT_IMAGES.put(key, bytes, {
        httpMetadata: { contentType: mimeType },
      });
      uploaded.push(key);
      records.push({
        id: imageId,
        productId: p.id,
        r2Key: key,
        fileName: file.name.slice(0, 250),
        mimeType,
        fileSize: file.size,
        sortOrder: Math.max(-1, ...old.map((v) => v.sortOrder)) + 1 + i,
        isPrimary: old.length === 0 && i === 0,
        createdAt: now(),
      });
    }
    await db(c).batch([
      db(c).insert(s.images).values(records),
      activity(
        c,
        'product',
        p.id,
        'images_uploaded',
        `${records.length} photo(s) uploaded`,
      ),
    ]);
    return c.json(records, 201);
  } catch (e) {
    await Promise.all(uploaded.map((key) => c.env.PRODUCT_IMAGES.delete(key)));
    throw e;
  }
});
app.get('/api/images/:id', async (c) => {
  const [img] = await db(c)
    .select()
    .from(s.images)
    .where(eq(s.images.id, c.req.param('id')));
  if (!img) fail(404, 'Photo not found.');
  const object = await c.env.PRODUCT_IMAGES.get(img.r2Key);
  if (!object) fail(404, 'Photo not found in storage.');
  c.header('Content-Type', img.mimeType);
  c.header('Content-Disposition', 'inline');
  return c.body(object!.body);
});
app.patch('/api/products/:id/images', async (c) => {
  const p = await getProduct(c, c.req.param('id'));
  const { imageIds, primaryId } = z
    .object({ imageIds: z.array(z.string()).max(30), primaryId: z.string() })
    .parse(await c.req.json());
  const old = await db(c)
    .select()
    .from(s.images)
    .where(eq(s.images.productId, p.id));
  if (
    imageIds.length !== old.length ||
    new Set(imageIds).size !== old.length ||
    !imageIds.includes(primaryId) ||
    imageIds.some((v) => !old.some((i) => i.id === v))
  )
    fail(422, 'Provide each product photo exactly once.');
  await db(c).batch([
    db(c)
      .update(s.images)
      .set({ isPrimary: false })
      .where(eq(s.images.productId, p.id)),
    ...imageIds.map((imageId, i) =>
      db(c)
        .update(s.images)
        .set({ sortOrder: i, isPrimary: imageId === primaryId })
        .where(and(eq(s.images.id, imageId), eq(s.images.productId, p.id))),
    ),
  ]);
  return c.json({ ok: true });
});
app.delete('/api/products/:id/images/:imageId', async (c) => {
  const p = await getProduct(c, c.req.param('id'));
  const rows = await db(c)
    .select()
    .from(s.images)
    .where(eq(s.images.productId, p.id))
    .orderBy(s.images.sortOrder);
  const img = rows.find((v) => v.id === c.req.param('imageId'));
  if (!img) fail(404, 'Photo not found.');
  const next = rows.find((v) => v.id !== img!.id);
  await db(c).batch([
    db(c).delete(s.images).where(eq(s.images.id, img!.id)),
    ...(img!.isPrimary && next
      ? [
          db(c)
            .update(s.images)
            .set({ isPrimary: true })
            .where(eq(s.images.id, next.id)),
        ]
      : []),
    activity(c, 'product', p.id, 'image_deleted', 'Photo deleted'),
  ]);
  await c.env.PRODUCT_IMAGES.delete(img!.r2Key);
  return c.json({ ok: true });
});
app.all('/api/*', (c) =>
  c.json(
    { error: { code: 'NOT_FOUND', message: 'API endpoint not found.' } },
    404,
  ),
);
app.get('*', async (c) => {
  const response = await c.env.ASSETS.fetch(c.req.raw);
  return new Response(response.body, response);
});
export default {
  fetch(request: Request, env: Bindings, ctx: ExecutionContext) {
    if (new URL(request.url).pathname === '/api/integrations/meta/deauthorize') {
      return handleMetaDeauthorization(request,env).catch(()=>new Response('Callback processing failed',{status:503}));
    }
    if (new URL(request.url).pathname === '/api/webhooks/meta') {
      return handleMetaWebhook(request,env,ctx).catch(()=>new Response('Webhook processing failed',{status:503}));
    }
    if (new URL(request.url).pathname === '/api/line/webhook') {
      return handleLineWebhook(request, env).catch(
        () => new Response('Webhook processing failed', { status: 500 }),
      );
    }
    if (new URL(request.url).pathname.startsWith('/api/commission-slip/')) {
      return handleCommissionSlipLink(request, env).then((response) => response ?? app.fetch(request, env, ctx));
    }
    return app.fetch(request, env, ctx);
  },
  async scheduled(_event: ScheduledController, env: Bindings) {
    // allSettled + log: one failing job must neither hide behind the others nor go unrecorded.
    const jobs = {
      lineReminders: processLineReminders(env),
      chatMentions: processChatMentionNotifications(env),
      calendarReminders: processCalendarReminders(env),
      exchangeRate: exchangeRate(env.DB, fetch, new Date(), env.BOT_API_KEY),
      meta: maintainMeta(env),
      gmail: maintainGmail(env),
    };
    const settled = await Promise.allSettled(Object.values(jobs));
    Object.keys(jobs).forEach((name, index) => {
      const outcome = settled[index];
      if (outcome.status === 'rejected')
        console.error(
          JSON.stringify({
            event: 'cron_job_failed',
            job: name,
            error: outcome.reason instanceof Error ? `${outcome.reason.name}: ${outcome.reason.message}`.slice(0, 160) : 'unknown',
          }),
        );
    });
  },
};
