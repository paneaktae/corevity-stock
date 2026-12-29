import { isWorkspaceAdmin } from '../worker/auth';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { Miniflare, convertV4MiniflareOptions, FormData } from 'miniflare';
import { build } from 'esbuild';
import { readFileSync, readdirSync } from 'node:fs';
import { parseDescriptions } from '../worker/services/ai';
import { exchangeRate } from '../worker/services/exchange-rate';
import { generateSkus, nextSku } from '../worker/services/sku';
import { digest } from '../worker/auth';
import type { ChatMessage } from '../shared/schemas';
import type { Quotation } from '../shared/quotations';
import { REMAINING_BALANCE_NOTE, type Invoice } from '../shared/invoices';
import { calculateCommission, commissionShareAmount, commissionState, pendingCommissions, redistributeShares, salesCommissionSummary, type CommissionExpense, type CommissionListItem, type CommissionNote } from '../shared/commission';
let mf: Miniflare;
let publicCatalogWorker: {
  fetch: (
    request: Request,
    env: unknown,
    ctx: unknown,
  ) => Promise<{
    status: number;
    headers: Headers;
    text: () => Promise<string>;
    json: () => Promise<unknown>;
    arrayBuffer: () => Promise<ArrayBuffer>;
  }>;
};
beforeAll(async () => {
  const result = await build({
    entryPoints: ['worker/index.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    external: ['cloudflare:workers'],
    define: { 'import.meta.env.DEV': 'true' },
  });
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: result.outputFiles[0].text,
      compatibilityDate: '2026-10-09',
      compatibilityFlags: ['nodejs_compat'],
      d1Databases: { DB: 'test-db' },
      durableObjects: {
        CHAT_ROOM: { className: 'ChatRoom', useSQLite: true },
      },
      r2Buckets: ['PRODUCT_IMAGES'],
      serviceBindings: {
        ASSETS: async () =>
          new Response('<html>App</html>', {
            headers: { 'Content-Type': 'text/html' },
          }),
      },
      bindings: {
        ENVIRONMENT: 'development',
        LOCAL_MOCK_EMAIL: 'tester@example.test',
        ALLOWED_EMAILS: 'tester@example.test,second@example.test',
        AI_MODEL: '',
        AI_BASE_URL: '',
        MAX_UPLOAD_MB: '10',
        BUSINESS_TIMEZONE: 'Asia/Bangkok',
      },
    }),
  );
  const db = await mf.getD1Database('DB');
  const migration = readdirSync('drizzle/migrations')
    .sort()
    .map((file) => readFileSync(`drizzle/migrations/${file}`, 'utf8'))
    .join('\n');
  await db.exec(migration.replace(/^--.*$/gm, '').replace(/\n/g, ' '));
  const publicBuild = await build({
    entryPoints: ['worker/public-catalog.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
  });
  const publicModule = (await import(
    `data:text/javascript;base64,${Buffer.from(publicBuild.outputFiles[0].text).toString('base64')}`
  )) as { default: typeof publicCatalogWorker };
  publicCatalogWorker =
    publicModule.default as unknown as typeof publicCatalogWorker;
});
afterAll(async () => {
  await mf?.dispose();
});
async function request(
  path: string,
  method = 'GET',
  body?: unknown,
  headers: Record<string, string> = {},
) {
  return mf.dispatchFetch(`http://localhost/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
async function json<T>(response: Awaited<ReturnType<typeof request>>) {
  return (await response.json()) as T;
}
describe('password sign-in migration', () => {
  it('rejects a still-valid session once the account is no longer allowed', async () => {
    const db = await mf.getD1Database('DB');
    const token = 'removed-account-session';
    await db
      .prepare("INSERT INTO auth_users(email,password_salt,password_hash,password_iterations,created_at,updated_at) VALUES(?,'test-only-salt','test-only-hash',100000,'','')")
      .bind('removed@example.test')
      .run();
    await db
      .prepare('INSERT INTO auth_sessions(token_hash,email,created_at,expires_at,last_seen_at) VALUES(?,?,?,?,?)')
      .bind(await digest(token), 'removed@example.test', new Date().toISOString(), '2099-01-01T00:00:00Z', new Date().toISOString())
      .run();
    for (const path of ['/products', '/customers', '/dashboard'])
      expect((await request(path, 'GET', undefined, { Cookie: `corevity_session=${token}` })).status).toBe(403);
    const session = await request('/auth/session', 'GET', undefined, { Cookie: `corevity_session=${token}` });
    expect(await json(session)).toMatchObject({ authenticated: false });
  });

  it('lets an existing authorized user set a password and sign in with a session cookie', async () => {
    const enrolled = await request('/auth/password', 'POST', {
      password: 'aB3!xy',
    });
    expect(enrolled.status).toBe(200);
    const cookie = enrolled.headers.get('Set-Cookie')?.split(';', 1)[0];
    expect(cookie).toMatch(/^corevity_session=/);

    const session = await request('/auth/session', 'GET', undefined, {
      Cookie: cookie!,
    });
    expect(session.status).toBe(200);
    expect(await json(session)).toMatchObject({
      authenticated: true,
      email: 'tester@example.test',
      method: 'password',
      hasPassword: true,
    });

    const login = await request('/auth/login', 'POST', {
      username: 'tester@example.test',
      password: 'aB3!xy',
    });
    expect(login.status).toBe(200);
    const loginCookie = login.headers.get('Set-Cookie')?.split(';', 1)[0];
    expect(loginCookie).toMatch(/^corevity_session=/);

    const logout = await request('/auth/logout', 'POST', undefined, {
      Cookie: loginCookie!,
    });
    expect(logout.status).toBe(200);
    expect(logout.headers.get('Set-Cookie')).toContain('Max-Age=0');
    const db = await mf.getD1Database('DB');
    const sessions = await db.prepare('SELECT COUNT(*) AS count FROM auth_sessions WHERE token_hash=?')
      .bind(await digest(loginCookie!.slice('corevity_session='.length)))
      .first<{ count: number }>();
    expect(sessions?.count).toBe(0);
  });

  it('lets only the workspace administrator create a salesperson login with a temporary password', async () => {
    const created = await request('/auth/users', 'POST', {
      email: 'new.sales@example.test',
      firstName: 'New',
      lastName: 'Sales',
      phone: '0812345678',
    });
    expect(created.status).toBe(201);
    const account = await json<{ email: string; temporaryPassword: string }>(created);
    expect(account.email).toBe('new.sales@example.test');
    expect(account.temporaryPassword.length).toBeGreaterThanOrEqual(6);
    const salespeople = await json<{ email: string; firstName: string }[]>(
      await request('/salespeople'),
    );
    expect(salespeople).toContainEqual(expect.objectContaining({
      email: account.email,
      firstName: 'New',
    }));
    const login = await request('/auth/login', 'POST', {
      username: account.email,
      password: account.temporaryPassword,
    });
    expect(login.status).toBe(200);
    const memberCookie = login.headers.get('Set-Cookie')?.split(';', 1)[0];
    const denied = await request('/auth/users', 'POST', {
      email: 'second.new@example.test',
      firstName: 'Second',
      lastName: 'User',
    }, { Cookie: memberCookie! });
    expect(denied.status).toBe(403);
  });
});
async function product(brand = 'Matrix') {
  const r = await request('/products', 'POST', {
    brand,
    model: 'Test model',
    targetBodyPart: 'Bicep',
    category: 'Other',
    purchaseCost: 100,
    sellingPrice: 150,
  });
  expect(r.status).toBe(201);
  return json<{ id: string; sku: string; status: string }>(r);
}
async function customer() {
  const r = await request('/customers', 'POST', { name: 'Test customer' });
  expect(r.status).toBe(201);
  return json<{ id: string }>(r);
}
describe('D1-backed inventory and sales', () => {
  it('lets signed-in users enter manual Catalog Detail and uses it in new catalog snapshots', async () => {
    const manual = 'Admin catalog detail\nDimensions: 120 × 80 cm';
    const createdProduct = await request('/products', 'POST', {
      brand: 'Manual catalog copy', model: 'Test model', category: 'Other', catalogDetail: manual,
    });
    expect(createdProduct.status).toBe(201);
    const p = await json<{ id: string; catalogDetail: string }>(createdProduct);
    expect(p.catalogDetail).toBe(manual);
    const save = await request(`/products/${p.id}/catalog-detail`, 'PATCH', { catalogDetail: manual });
    expect(save.status).toBe(200);
    expect(await json<{ catalogDetail: string }>(save)).toMatchObject({ catalogDetail: manual });

    const database = await mf.getD1Database('DB');
    const account = await json<{ email: string; temporaryPassword: string }>(await request('/auth/users', 'POST', {
      email: 'catalog.member@example.test', firstName: 'Catalog', lastName: 'Member',
    }));
    const login = await request('/auth/login', 'POST', { username: account.email, password: account.temporaryPassword });
    const memberCookie = login.headers.get('Set-Cookie')!.split(';', 1)[0];
    const memberSave = await request(`/products/${p.id}/catalog-detail`, 'PATCH', { catalogDetail: manual }, { Cookie: memberCookie });
    expect(memberSave.status).toBe(200);
    expect((await request(`/products/${p.id}/catalog-detail`, 'PATCH', { catalogDetail: 'x'.repeat(10001) })).status).toBe(422);
    const memberCreated = await request('/products', 'POST', {
      brand: 'Member product', model: 'Test', category: 'Other', catalogDetail: manual,
    }, { Cookie: memberCookie });
    expect(memberCreated.status).toBe(201);
    expect(await json<{ catalogDetail: string }>(memberCreated)).toMatchObject({ catalogDetail: manual });
    expect((await request(`/products/${p.id}`, 'PATCH', {
      catalogDetail: manual,
    }, { Cookie: memberCookie })).status).toBe(200);
    expect((await request(`/products/${p.id}`, 'PATCH', {
      catalogDetail: manual + ' edited',
    })).status).toBe(200);
    await request(`/products/${p.id}`, 'PATCH', { catalogDetail: manual });
    // Saving AI descriptions has no Catalog Detail field and preserves manual copy.
    expect((await request(`/products/${p.id}`, 'PATCH', {
      descriptionEn: 'AI draft saved after review',
    })).status).toBe(200);
    const invalidTarget = await request(`/products/${p.id}/generate-description`, 'POST', { target: 'catalogDetail' });
    expect(invalidTarget.status).toBe(422);
    await request(`/products/${p.id}/generate-description`, 'POST', { target: 'all' });
    const detail = await json<{ product: { catalogDetail: string } }>(await request(`/products/${p.id}`));
    expect(detail.product.catalogDetail).toBe(manual);
    const published = await database.prepare('SELECT public_slug AS slug FROM products WHERE id=?')
      .bind(p.id).first<{ slug: string }>();
    const publicPage = await publicCatalogWorker.fetch(
      new Request(`http://catalog.test/catalog/products/${published!.slug}?lang=en`),
      { DB: database, PRODUCT_IMAGES: await mf.getR2Bucket('PRODUCT_IMAGES') },
      { waitUntil: (promise: Promise<unknown>) => void promise },
    );
    expect(publicPage.status).toBe(200);
    expect(await publicPage.text()).toContain(manual);

    const created = await request('/catalogs', 'POST', { title: 'Manual catalog', items: [{ productId: p.id }] });
    expect(created.status).toBe(201);
    const catalog = await json<{ id: string }>(created);
    const snapshot = await database.prepare('SELECT description_snapshot AS description FROM catalog_items WHERE catalog_id=?')
      .bind(catalog.id).first<{ description: string }>();
    expect(snapshot?.description).toBe(manual);
    await request(`/products/${p.id}/catalog-detail`, 'PATCH', { catalogDetail: 'Changed manually' });
    const preserved = await database.prepare('SELECT description_snapshot AS description FROM catalog_items WHERE catalog_id=?')
      .bind(catalog.id).first<{ description: string }>();
    expect(preserved?.description).toBe(manual);
    expect((await request(`/products/${p.id}/catalog-detail`, 'PATCH', { catalogDetail: '' })).status).toBe(200);
  });

  it('allows an empty specification and filters products that have one', async () => {
    const created = await request('/products', 'POST', {
      brand: 'Matrix',
      model: 'Chest Press',
      targetBodyPart: 'Chest',
      category: 'Other',
      purchaseCost: 100,
      sellingPrice: 150,
    });
    expect(created.status).toBe(201);
    const product = await json<{ id: string; targetBodyPart: string }>(created);
    expect(product.targetBodyPart).toBe('Chest');

    const search = await json<{ id: string; targetBodyPart: string }[]>(
      await request('/products?targetBodyPart=Chest'),
    );
    expect(search).toContainEqual(expect.objectContaining({ id: product.id, targetBodyPart: 'Chest' }));

    const missing = await request('/products', 'POST', {
        brand: 'Matrix', model: 'Legacy product', category: 'Other', purchaseCost: 0, sellingPrice: 0,
      });
    expect(missing.status).toBe(201);
    const legacy = await json<{ targetBodyPart: string }>(missing);
    expect(legacy.targetBodyPart).toBe('');
  });

  it('requires a category when creating a product', async () => {
    const response = await request('/products', 'POST', {
      brand: 'Matrix',
      model: 'Uncategorized press',
      category: '   ',
    });
    expect(response.status).toBe(422);
    expect(await json<{ error: { fields: { category: string[] } } }>(response)).toMatchObject({
      error: { fields: { category: ['Category is required'] } },
    });
  });

  it('saves a selected category from Settings at the configured maximum length', async () => {
    const category = `Custom ${'strength '.repeat(12)}`.trim();
    expect(category.length).toBeLessThanOrEqual(120);
    const initial = await json<{ categories: string[] }>(await request('/settings'));
    const settings = await request('/settings', 'PATCH', {
      categories: [...initial.categories, category],
    });
    expect(settings.status).toBe(200);
    try {
      const created = await request('/products', 'POST', {
        brand: 'Matrix',
        model: 'Category save regression',
        category,
        purchaseCost: 100,
        sellingPrice: 150,
      });
      expect(created.status).toBe(201);
      expect(await json<{ category: string }>(created)).toMatchObject({ category });
    } finally {
      await request('/settings', 'PATCH', { categories: initial.categories });
    }
  });

  it('skips short OpenStreetMap searches and rejects oversized search terms', async () => {
    const shortQuery = await request('/calendar/locations?q=ab');
    expect(shortQuery.status).toBe(200);
    expect(await json(shortQuery)).toEqual({ suggestions: [], configured: true });
    const longQuery = await request(`/calendar/locations?q=${'a'.repeat(121)}`);
    expect(longQuery.status).toBe(422);
  });

  it('shares team calendar events, validates invited teammates, and removes deleted events', async () => {
    const startsAt = new Date(Date.now() + 2 * 86400000).toISOString();
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date(startsAt));
    const created = await request('/calendar', 'POST', {
      title: 'Team planning', details: 'Plan next month', location: 'Meeting room',
      locationPlaceId: 'ChIJ-test-place-id',
      locationMapUrl: '<iframe src="https://www.google.com/maps/embed?pb=test-map&amp;entry=ttu" width="600" height="450" style="border:0" allowfullscreen="" loading="lazy"></iframe>',
      startsAt, endsAt: new Date(new Date(startsAt).getTime() + 3600000).toISOString(),
      reminderMinutes: 1440, attendeeEmails: ['second@example.test'],
    });
    expect(created.status).toBe(201);
    const { id } = await json<{ id: string }>(created);
    const sentAt = new Date(Date.now() - 3600000).toISOString();
    await (await mf.getD1Database('DB')).prepare(
      "INSERT INTO calendar_reminders(id,event_id,email,line_user_id,starts_at,reminder_minutes,remind_at,status,attempts,created_at,next_attempt_at,sent_at) VALUES(?,?,?,?,?,?,?,'sent',1,?,?,?)",
    ).bind('test-calendar-reminder', id, 'second@example.test', 'U' + '1'.repeat(32), startsAt, 1440, startsAt, sentAt, sentAt, sentAt).run();
    const list = await request(`/calendar?from=${day}&to=${day}`);
    expect(list.status).toBe(200);
    expect(await json<Array<{ id: string; locationPlaceId: string; locationMapUrl: string; reminderDelivery: { sentCount: number; sentAt: string }; attendees: { email: string }[] }>>(list)).toEqual([
      expect.objectContaining({ id, locationPlaceId: 'ChIJ-test-place-id', locationMapUrl: 'https://www.google.com/maps/embed?pb=test-map&entry=ttu', reminderDelivery: { sentCount: 1, sentAt }, attendees: expect.arrayContaining([
        expect.objectContaining({ email: 'tester@example.test' }),
        expect.objectContaining({ email: 'second@example.test' }),
      ]) }),
    ]);
    const updated = await request(`/calendar/${id}`, 'PUT', {
      title: 'Team planning updated', details: 'Agenda finalized', location: 'Meeting room',
      locationMapUrl: '',
      startsAt, endsAt: null, reminderMinutes: 30, attendeeEmails: [],
    });
    expect(updated.status).toBe(200);
    const afterUpdate = await json<Array<{ id: string; title: string; attendees: { email: string }[] }>>(
      await request(`/calendar?from=${day}&to=${day}`),
    );
    expect(afterUpdate[0]).toMatchObject({
      id, title: 'Team planning updated',
      attendees: [expect.objectContaining({ email: 'tester@example.test' })],
    });
    const conflict = await request('/calendar', 'POST', {
      title: 'Overlapping event', startsAt,
      endsAt: new Date(new Date(startsAt).getTime() + 30 * 60000).toISOString(),
      attendeeEmails: [],
    });
    expect(conflict.status).toBe(409);
    expect(await json<{ error: { code: string; conflicts: { attendeeEmail: string; title: string }[] } }>(conflict)).toMatchObject({
      error: { code: 'EVENT_CONFLICT', conflicts: [expect.objectContaining({ attendeeEmail: 'tester@example.test', title: 'Team planning updated' })] },
    });
    const invalidInvite = await request('/calendar', 'POST', {
      title: 'Invalid invite', startsAt, attendeeEmails: ['outsider@example.test'],
    });
    expect(invalidInvite.status).toBe(422);
    const invalidMapLink = await request('/calendar', 'POST', {
      title: 'Unsafe map link', startsAt, locationMapUrl: 'https://maps.example.test/embed',
    });
    expect(invalidMapLink.status).toBe(422);
    const deleted = await request(`/calendar/${id}`, 'DELETE');
    expect(deleted.status).toBe(200);
    expect(await request(`/calendar?from=${day}&to=${day}`).then((response) => response.json())).toEqual([]);
  });
  it('adds finance records without changing inventory and prevents overpayment or voiding paid expenses', async () => {
    const db = await mf.getD1Database('DB');
    const before = await db.prepare('SELECT COUNT(*) AS count FROM products').first<{ count: number }>();
    const categories = await request('/expense-categories');
    expect(categories.status).toBe(200);
    const categoryList = await json<Array<{ id: string }>>(categories);
    expect(categoryList.some((item) => item.id === 'software-subscription')).toBe(true);
    const idempotencyKey = crypto.randomUUID();
    const created = await request('/expenses', 'POST', {
      expenseDate: '2026-10-12', description: 'Finance test subscription',
      categoryId: 'software-subscription', amount: 100, currency: 'THB',
      exchangeRate: 1, vendor: 'Test vendor', dueDate: '2026-10-15',
      idempotencyKey,
    });
    expect(created.status).toBe(201);
    const expense = await json<{ id: string; expenseNumber: string; status: string; outstanding: number }>(created);
    expect(expense).toMatchObject({ expenseNumber: expect.stringMatching(/^EXP-2026-\d{4}$/), status: 'UNPAID', outstanding: 100 });
    const replay = await request('/expenses', 'POST', {
      expenseDate: '2026-10-12', description: 'Finance test subscription',
      categoryId: 'software-subscription', amount: 100, currency: 'THB',
      exchangeRate: 1, vendor: 'Test vendor', dueDate: '2026-10-15',
      idempotencyKey,
    });
    expect((await json<{ id: string }>(replay)).id).toBe(expense.id);
    const paymentKey = crypto.randomUUID();
    const paidPart = await request(`/expenses/${expense.id}/payments`, 'POST', {
      amount: 40, paymentDate: '2026-10-12', paymentMethod: 'BANK_TRANSFER',
      idempotencyKey: paymentKey,
    });
    expect((await json<{ status: string; outstanding: number }>(paidPart)).status).toBe('PARTIALLY_PAID');
    const overpayment = await request(`/expenses/${expense.id}/payments`, 'POST', {
      amount: 61, paymentDate: '2026-10-12', paymentMethod: 'BANK_TRANSFER',
      idempotencyKey: crypto.randomUUID(),
    });
    expect(overpayment.status).toBe(422);
    const voidPaid = await request(`/expenses/${expense.id}/void`, 'POST', { reason: 'Paid record' });
    expect(voidPaid.status).toBe(409);
    const after = await db.prepare('SELECT COUNT(*) AS count FROM products').first<{ count: number }>();
    expect(after?.count).toBe(before?.count);
    const overview = await request('/finance/overview?from=2026-10-01&to=2026-10-31');
    expect(overview.status).toBe(200);
    expect((await json<{ expenseRecognition: { operatingExpenses: number }; cashPaid: number }>(overview)).expenseRecognition.operatingExpenses).toBeGreaterThanOrEqual(100);
  });

  it('converts foreign currency using the saved rate and allocates product costs with exact deterministic rounding', async () => {
    const items = await Promise.all([product('Cost allocation A'), product('Cost allocation B'), product('Cost allocation C')]);
    const expenseResponse = await request('/expenses', 'POST', {
      expenseDate: '2026-10-12', description: 'Imported freight', categoryId: 'international-shipping',
      expenseType: 'PRODUCT_COST', amount: 10.01, currency: 'USD', exchangeRate: 35.5,
      exchangeRateDate: '2026-10-10', idempotencyKey: crypto.randomUUID(),
    });
    expect(expenseResponse.status).toBe(201);
    const expense = await json<{ id: string; convertedThb: number }>(expenseResponse);
    expect(expense.convertedThb).toBe(355.36);
    const allocationResponse = await request(`/expenses/${expense.id}/allocations`, 'POST', {
      method: 'EQUAL', allocations: items.map((item) => ({ productId: item.id })),
    });
    expect(allocationResponse.status).toBe(200);
    const allocations = await json<{ allocations: { amountThb: number }[]; totalThb: number }>(allocationResponse);
    expect(allocations.totalThb).toBe(355.36);
    expect(allocations.allocations.map((item) => item.amountThb)).toEqual([118.46,118.45,118.45]);
    expect(allocations.allocations.reduce((sum,item)=>sum+item.amountThb,0)).toBe(355.36);
    const costs = await json<{ allocatedProductCosts: number; totalCost: number; estimatedGrossMargin: number }>(await request(`/finance/products/${items[0].id}/cost`));
    expect(costs.allocatedProductCosts).toBe(118.46);
    expect(costs.totalCost).toBe(218.46);
    expect(Number.isFinite(costs.estimatedGrossMargin)).toBe(true);
  });

  it('keeps unpublished products private and exposes only approved public fields', async () => {
    const item = await product('Public boundary');
    const database = await mf.getD1Database('DB');
    await database
      .prepare("UPDATE products SET is_published=0,public_slug=NULL,notes='confidential test note',description_en='Saved English description',description_th='คำบรรยายภาษาไทย' WHERE id=?")
      .bind(item.id)
      .run();
    const bucket = await mf.getR2Bucket('PRODUCT_IMAGES');
    const ctx = {
      waitUntil: (promise: Promise<unknown>) => void promise,
    } as ExecutionContext;
    const url = `http://catalog.test/catalog/products/${item.sku}`;
    const privateResponse = await publicCatalogWorker.fetch(
      new Request(url),
      { DB: database, PRODUCT_IMAGES: bucket },
      ctx,
    );
    expect(privateResponse.status).toBe(404);
    expect(await privateResponse.text()).toContain('Product unavailable');

    const publish = await request(`/products/${item.id}/publish`, 'POST', {
      showPrice: false,
    });
    expect(publish.status).toBe(200);
    const imageId = crypto.randomUUID();
    const imageKey = `test-public-catalog/${imageId}.jpg`;
    await bucket.put(imageKey, new Uint8Array([255, 216, 255, 217]), {
      httpMetadata: { contentType: 'image/jpeg' },
    });
    await database
      .prepare(
        'INSERT INTO product_images(id,product_id,r2_key,file_name,mime_type,file_size,sort_order,is_primary,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
      )
      .bind(imageId, item.id, imageKey, 'sample.jpg', 'image/jpeg', 4, 0, 1, new Date().toISOString())
      .run();
    const storedPublicProduct = await database
      .prepare('SELECT public_slug,is_published FROM products WHERE id=?')
      .bind(item.id)
      .first<{ public_slug: string; is_published: number }>();
    expect(storedPublicProduct?.is_published).toBe(1);
    const { product: productRow } = await json<{
      product: { publicSlug: string };
    }>(await request(`/products/${item.id}`));
    const publicResponse = await publicCatalogWorker.fetch(
      new Request(
        `http://catalog.test/api/public/products/${productRow.publicSlug}`,
      ),
      { DB: database, PRODUCT_IMAGES: bucket },
      ctx,
    );
    const payload = (await publicResponse.json()) as {
      product: Record<string, unknown>;
    };
    expect(payload).toMatchObject({ product: { slug: expect.any(String) } });
    expect(publicResponse.status).toBe(200);
    expect(payload.product).toMatchObject({
      slug: productRow.publicSlug,
      showPrice: false,
      description: 'Saved English description',
    });
    expect(payload.product).not.toHaveProperty('price');
    expect(payload.product).not.toHaveProperty('purchaseCost');
    expect(payload.product).not.toHaveProperty('notes');
    const publicList = await publicCatalogWorker.fetch(
      new Request('http://catalog.test/api/public/catalog'),
      { DB: database, PRODUCT_IMAGES: bucket },
      ctx,
    );
    const listPayload = (await publicList.json()) as {
      products: Array<{ slug: string; price?: number }>;
    };
    expect(listPayload.products.map((product) => product.slug)).toContain(
      productRow.publicSlug,
    );
    expect(
      listPayload.products.find(
        (product) => product.slug === productRow.publicSlug,
      ),
    ).not.toHaveProperty('price');
    const skuSearch = await publicCatalogWorker.fetch(
      new Request(`http://catalog.test/catalog?q=${encodeURIComponent(item.sku)}`),
      { DB: database, PRODUCT_IMAGES: bucket },
      ctx,
    );
    const skuSearchHtml = await skuSearch.text();
    expect(skuSearchHtml).toContain('1 products');
    expect(skuSearchHtml).toContain('Public boundary Test model');
    expect(skuSearchHtml).toContain(
      `/media/products/${productRow.publicSlug}/image/${imageId}`,
    );
    const publicImage = await publicCatalogWorker.fetch(
      new Request(`http://catalog.test/media/products/${productRow.publicSlug}/image/${imageId}`),
      { DB: database, PRODUCT_IMAGES: bucket },
      ctx,
    );
    expect(publicImage.status).toBe(200);
    expect(new Uint8Array(await publicImage.arrayBuffer())).toEqual(
      new Uint8Array([255, 216, 255, 217]),
    );
    expect(skuSearchHtml).toContain("addEventListener('input',updateCatalog)");

    const unpublish = await request(`/products/${item.id}/unpublish`, 'POST');
    expect(unpublish.status).toBe(200);
    const listAfterUnpublish = await publicCatalogWorker.fetch(
      new Request('http://catalog.test/api/public/catalog'),
      { DB: database, PRODUCT_IMAGES: bucket },
      ctx,
    );
    const hiddenList = (await listAfterUnpublish.json()) as {
      products: Array<{ slug: string }>;
    };
    expect(hiddenList.products.map((product) => product.slug)).not.toContain(
      productRow.publicSlug,
    );
    const hiddenAgain = await publicCatalogWorker.fetch(
      new Request(
        `http://catalog.test/api/public/products/${productRow.publicSlug}`,
      ),
      { DB: database, PRODUCT_IMAGES: bucket },
      ctx,
    );
    expect(hiddenAgain.status).toBe(404);
    const bulkPublish = await request('/products/publish-all', 'POST');
    expect(bulkPublish.status).toBe(200);
    const bulkResult = await json<{ published: number; showPrices: boolean }>(
      bulkPublish,
    );
    expect(bulkResult.published).toBeGreaterThan(0);
    expect(bulkResult.showPrices).toBe(false);
    const republished = await database
      .prepare('SELECT is_published,show_price,public_slug FROM products WHERE id=?')
      .bind(item.id)
      .first<{ is_published: number; show_price: number; public_slug: string }>();
    expect(republished).toMatchObject({ is_published: 1, show_price: 0 });
    expect(republished?.public_slug).toBeTruthy();
  });
  it('publishes multiple customer catalogs to the website and removes archived or expired ones', async () => {
    const item = await product('Website collection');
    const customerRecord = await customer();
    expect((await request(`/products/${item.id}/publish`, 'POST', {showPrice: false})).status).toBe(200);
    const createCatalog = async (title: string) => json<{id: string; slug: string}>(await request('/catalogs','POST',{
      title, description: 'Website description', customerId: customerRecord.id,
      assignedSalespersonEmail: 'tester@example.test', showSold: false,
      expiresAt: '2099-12-31T23:59:59.999Z', items: [{productId: item.id}],
    }));
    const first = await createCatalog('Website first');
    const second = await createCatalog('Website second');
    const database = await mf.getD1Database('DB');
    const bucket = await mf.getR2Bucket('PRODUCT_IMAGES');
    const ctx = {waitUntil: (promise: Promise<unknown>) => void promise} as ExecutionContext;
    const fetchPublic = (path: string) => publicCatalogWorker.fetch(
      new Request(`http://catalog.test${path}`), {DB: database, PRODUCT_IMAGES: bucket}, ctx,
    );
    const list = async () => (await (await fetchPublic('/api/public/storefront/catalogs')).json()) as {catalogs: Array<{slug: string}>};
    expect((await list()).catalogs).not.toEqual(expect.arrayContaining([{slug: first.slug}]));
    expect((await fetchPublic(`/api/public/storefront/catalogs/${first.slug}`)).status).toBe(404);
    expect((await request(`/catalogs/${first.id}/publish-to-web`,'POST')).status).toBe(200);
    expect((await request(`/catalogs/${second.id}/publish-to-web`,'POST')).status).toBe(200);
    await database.prepare('UPDATE catalogs SET published_to_web_at=? WHERE id=?').bind('2020-01-01T00:00:00.000Z',first.id).run();
    expect((await list()).catalogs.map((value) => value.slug).slice(0,2)).toEqual([second.slug,first.slug]);
    const latest = await fetchPublic('/api/public/storefront');
    expect(((await latest.json()) as {slug: string}).slug).toBe(second.slug);
    const duplicate = await json<{id: string; slug: string}>(await request(`/catalogs/${first.id}/duplicate`,'POST'));
    expect((await list()).catalogs.some((value) => value.slug === duplicate.slug)).toBe(false);
    const detail = await fetchPublic(`/api/public/storefront/catalogs/${first.slug}`);
    const payload = await detail.json() as { products: Array<{productSlug: string}> };
    expect(detail.status).toBe(200);
    expect(payload.products[0].productSlug).toBeTruthy();
    expect(JSON.stringify(payload)).not.toContain(customerRecord.id);
    expect(JSON.stringify(payload)).not.toContain('customerId');
    expect(JSON.stringify(payload)).not.toContain('purchaseCost');
    expect((await fetchPublic(`/s/${first.slug}`)).status).toBe(200);
    expect((await request(`/catalogs/${first.id}/unpublish-from-web`,'POST')).status).toBe(200);
    expect((await fetchPublic(`/api/public/storefront/catalogs/${first.slug}`)).status).toBe(404);
    expect((await fetchPublic(`/s/${first.slug}`)).status).toBe(200);
    expect((await request(`/catalogs/${second.id}/archive`,'POST')).status).toBe(200);
    expect((await list()).catalogs.some((value) => value.slug === second.slug)).toBe(false);
    const expired = await createCatalog('Website expired');
    await database.prepare('UPDATE catalogs SET expires_at=? WHERE id=?').bind('2020-01-01T00:00:00.000Z',expired.id).run();
    expect((await request(`/catalogs/${expired.id}/publish-to-web`,'POST')).status).toBe(409);
  });

  it('controls where Catalog prices are shown (private link, website, both, none)', async () => {
    const item = await product('Price visibility');
    expect((await request(`/products/${item.id}/publish`, 'POST', {showPrice: false})).status).toBe(200);
    const database = await mf.getD1Database('DB');
    const bucket = await mf.getR2Bucket('PRODUCT_IMAGES');
    const ctx = {waitUntil: (promise: Promise<unknown>) => void promise} as ExecutionContext;
    const fetchPublic = (path: string) => publicCatalogWorker.fetch(
      new Request(`http://catalog.test${path}`), {DB: database, PRODUCT_IMAGES: bucket}, ctx,
    );
    const make = async (flags: {showPricePrivate?: boolean; showPriceWeb?: boolean}) => {
      const created = await json<{id: string; slug: string}>(await request('/catalogs', 'POST', {
        title: 'Price flags', assignedSalespersonEmail: 'tester@example.test',
        items: [{productId: item.id, displayPrice: 98765}], ...flags,
      }));
      expect((await request(`/catalogs/${created.id}/publish-to-web`, 'POST')).status).toBe(200);
      return created;
    };
    const seen = async (catalog: {slug: string}) => {
      const page = await (await fetchPublic(`/s/${catalog.slug}`)).text();
      const web = await (await fetchPublic(`/api/public/storefront/catalogs/${catalog.slug}`)).json() as {
        catalog: {showPrices: boolean}; products: Array<{price: number | null}>;
      };
      return {privatePrice: page.includes('98,765'), webPrice: web.products[0].price, webFlag: web.catalog.showPrices};
    };
    expect(await seen(await make({}))).toEqual({privatePrice: true, webPrice: null, webFlag: false});
    expect(await seen(await make({showPricePrivate: false}))).toEqual({privatePrice: false, webPrice: null, webFlag: false});
    expect(await seen(await make({showPriceWeb: true}))).toEqual({privatePrice: true, webPrice: 98765, webFlag: true});
    expect(await seen(await make({showPricePrivate: false, showPriceWeb: true}))).toEqual({privatePrice: false, webPrice: 98765, webFlag: true});
    // A price of 0 means "not set": ask the customer to enquire instead of showing 0.
    const unpriced = await make({showPriceWeb: true});
    await database.prepare('UPDATE catalog_items SET display_price=0 WHERE catalog_id=?').bind(unpriced.id).run();
    const unpricedPage = await (await fetchPublic(`/s/${unpriced.slug}`)).text();
    expect(unpricedPage).toContain('<p class="editorial-price-request">');
    expect(unpricedPage).not.toContain('<div class="editorial-price">');
    expect((await seen(unpriced)).webPrice).toBeNull();
    const both = await make({showPriceWeb: true});
    const detail = await json<{catalog: {showPricePrivate: number; showPriceWeb: number}}>(await request(`/catalogs/${both.id}`));
    expect([detail.catalog.showPricePrivate, detail.catalog.showPriceWeb]).toEqual([1, 1]);
    const duplicate = await json<{id: string}>(await request(`/catalogs/${both.id}/duplicate`, 'POST'));
    const copy = await json<{catalog: {showPricePrivate: number; showPriceWeb: number}}>(await request(`/catalogs/${duplicate.id}`));
    expect([copy.catalog.showPricePrivate, copy.catalog.showPriceWeb]).toEqual([1, 1]);
  });

  it('orders website Catalogs manually and deletes Catalogs permanently', async () => {
    const item = await product('Website ordering');
    expect((await request(`/products/${item.id}/publish`, 'POST', {showPrice: false})).status).toBe(200);
    const createCatalog = async (title: string) => json<{id: string; slug: string}>(await request('/catalogs','POST',{
      title, assignedSalespersonEmail: 'tester@example.test', items: [{productId: item.id}],
    }));
    const database = await mf.getD1Database('DB');
    await database.prepare('UPDATE catalogs SET publish_to_web=0,web_sort_order=NULL').run();
    const a = await createCatalog('Order A');
    const b = await createCatalog('Order B');
    const c = await createCatalog('Order C');
    for (const catalog of [a, b, c]) expect((await request(`/catalogs/${catalog.id}/publish-to-web`,'POST')).status).toBe(200);
    const bucket = await mf.getR2Bucket('PRODUCT_IMAGES');
    const ctx = {waitUntil: (promise: Promise<unknown>) => void promise} as ExecutionContext;
    const fetchPublic = (path: string) => publicCatalogWorker.fetch(
      new Request(`http://catalog.test${path}`), {DB: database, PRODUCT_IMAGES: bucket}, ctx,
    );
    const order = async () => ((await (await fetchPublic('/api/public/storefront/catalogs')).json()) as {catalogs: Array<{slug: string}>}).catalogs.map((value) => value.slug);
    expect(await order()).toEqual([c.slug, b.slug, a.slug]);
    expect((await request('/catalogs/web-order','PUT',{ids: [a.id, c.id]})).status).toBe(409);
    expect((await request('/catalogs/web-order','PUT',{ids: [a.id, c.id, b.id]})).status).toBe(200);
    expect(await order()).toEqual([a.slug, c.slug, b.slug]);
    expect(((await (await fetchPublic('/api/public/storefront')).json()) as {slug: string}).slug).toBe(a.slug);
    const listed = await json<{catalogs: Array<{id: string; webSortOrder: number | null}>}>(await request('/catalogs'));
    expect(listed.catalogs.find((value) => value.id === c.id)?.webSortOrder).toBe(1);
    expect((await request(`/catalogs/${c.id}`,'DELETE')).status).toBe(200);
    expect((await request(`/catalogs/${c.id}`)).status).toBe(404);
    expect((await request(`/catalogs/${c.id}`,'DELETE')).status).toBe(404);
    expect(await order()).toEqual([a.slug, b.slug]);
    expect((await fetchPublic(`/s/${c.slug}`)).status).toBe(404);
    expect(await database.prepare('SELECT COUNT(*) AS n FROM catalog_items WHERE catalog_id=?').bind(c.id).first('n')).toBe(0);
    expect((await request(`/catalogs/${b.id}/archive`,'POST')).status).toBe(200);
    expect((await request(`/catalogs/${b.id}`,'DELETE')).status).toBe(200);
    expect(await order()).toEqual([a.slug]);
  });
  it('uploads a Catalog cover, serves it publicly as the website cover and removes it', async () => {
    const item = await product('Cover collection');
    expect((await request(`/products/${item.id}/publish`, 'POST', {showPrice: false})).status).toBe(200);
    const catalog = await json<{id: string; slug: string}>(await request('/catalogs','POST',{
      title: 'Cover catalog', assignedSalespersonEmail: 'tester@example.test', items: [{productId: item.id}],
    }));
    expect((await request(`/catalogs/${catalog.id}/publish-to-web`,'POST')).status).toBe(200);
    const upload = (bytes: Uint8Array<ArrayBuffer>, type: string) => {
      const form = new FormData();
      form.append('file', new Blob([bytes], {type}), 'cover');
      return mf.dispatchFetch(`http://localhost/api/catalogs/${catalog.id}/cover`, {method: 'POST', body: form});
    };
    expect((await upload(new Uint8Array([1, 2, 3, 4]), 'image/png')).status).toBe(422);
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
    const first = await upload(png, 'image/png');
    expect(first.status).toBe(200);
    const {coverImageId} = (await first.json()) as {coverImageId: string};
    const detail = await json<{catalog: {coverImageId: string}}>(await request(`/catalogs/${catalog.id}`));
    expect(detail.catalog.coverImageId).toBe(coverImageId);
    expect((await request(`/catalogs/${catalog.id}/cover`)).headers.get('Content-Type')).toBe('image/png');
    const database = await mf.getD1Database('DB');
    const bucket = await mf.getR2Bucket('PRODUCT_IMAGES');
    const ctx = {waitUntil: (promise: Promise<unknown>) => void promise} as ExecutionContext;
    const fetchPublic = (path: string) => publicCatalogWorker.fetch(
      new Request(`http://catalog.test${path}`), {DB: database, PRODUCT_IMAGES: bucket}, ctx,
    );
    const listed = (await (await fetchPublic('/api/public/storefront/catalogs')).json()) as {catalogs: Array<{slug: string; coverImageUrl: string}>};
    expect(listed.catalogs.find((value) => value.slug === catalog.slug)?.coverImageUrl).toBe(`/media/catalogs/${catalog.slug}/cover?v=${coverImageId}`);
    const served = await fetchPublic(`/media/catalogs/${catalog.slug}/cover`);
    expect(served.status).toBe(200);
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(png);
    expect(await (await fetchPublic(`/s/${catalog.slug}`)).text()).toContain(`/media/catalogs/${catalog.slug}/cover?v=${coverImageId}`);
    const replaced = await upload(png, 'image/png');
    const replacedId = ((await replaced.json()) as {coverImageId: string}).coverImageId;
    expect(replacedId).not.toBe(coverImageId);
    expect(await bucket.get(`catalog-covers/${coverImageId}`)).toBeNull();
    expect((await request(`/catalogs/${catalog.id}/cover`,'DELETE')).status).toBe(200);
    expect(await bucket.get(`catalog-covers/${replacedId}`)).toBeNull();
    expect((await fetchPublic(`/media/catalogs/${catalog.slug}/cover`)).status).toBe(404);
    const after = (await (await fetchPublic('/api/public/storefront/catalogs')).json()) as {catalogs: Array<{slug: string; coverImageUrl: string | null}>};
    expect(after.catalogs.find((value) => value.slug === catalog.slug)?.coverImageUrl ?? '').not.toContain('/cover');
    await upload(png, 'image/png');
    const lastKey = (await database.prepare('SELECT cover_image_key FROM catalogs WHERE id=?').bind(catalog.id).first<string>('cover_image_key'))!;
    expect((await request(`/catalogs/${catalog.id}`,'DELETE')).status).toBe(200);
    expect(await bucket.get(lastKey)).toBeNull();
  });
  it('serves the customer-only email inbox to members and lets them remove messages', async () => {
    const status = await json<{ configured: boolean; connected: boolean; isAdmin: boolean; missing: string[] }>(await request('/email/status'));
    expect(status).toMatchObject({ configured: false, connected: false, isAdmin: true });
    expect(status.missing).toContain('GOOGLE_CLIENT_ID');
    const connect = await mf.dispatchFetch('http://localhost/api/integrations/gmail/connect', { redirect: 'manual' });
    expect(connect.status).toBe(303);
    expect(connect.headers.get('Location')).toBe('/settings?tab=integrations&gmail=not-configured');
    const database = await mf.getD1Database('DB');
    await database.prepare(
      `INSERT INTO email_messages(id,thread_id,from_name,from_email,subject,snippet,body_text,received_at,classification,reason,created_at) VALUES
       ('e1','t1','Buyer','buyer@example.org','Need treadmills','Price for 4 units','Price for 4 units please','2026-11-10T02:00:00Z','CUSTOMER','Personal','2026-11-10T02:00:00Z'),
       ('e2','t2','','lead@shop.example','Weekly delivery','Sale','Sale','2026-11-10T01:00:00Z','CUSTOMER','Personal','2026-11-10T01:00:00Z')`,
    ).run();
    await database.prepare(
      "INSERT INTO email_messages(id,thread_id,from_email,subject,received_at,classification,in_spam,body_html,created_at) VALUES('e3','t3','x@y.example','Spammy','2026-11-09T01:00:00Z','CUSTOMER',1,'','2026-11-09T01:00:00Z')",
    ).run();
    const inbox = await json<{ messages: { id: string }[]; total: number; inbox: number; junk: number }>(await request('/email/messages'));
    expect(inbox.messages.map((m) => m.id)).toEqual(['e1', 'e2']);
    expect(inbox).toMatchObject({ total: 3, inbox: 2, junk: 1 });
    // The old "Ads & alerts" view no longer exists: unknown views fall back to the inbox.
    const legacy = await json<{ messages: { id: string }[] }>(await request('/email/messages?view=other'));
    expect(legacy.messages.map((m) => m.id)).toEqual(['e1', 'e2']);
    const junk = await json<{ messages: { id: string; inSpam: number }[] }>(await request('/email/messages?view=junk'));
    expect(junk.messages).toEqual([expect.objectContaining({ id: 'e3', inSpam: 1 })]);
    const found = await json<{ messages: { id: string }[] }>(await request('/email/messages?q=weekly'));
    expect(found.messages.map((m) => m.id)).toEqual(['e2']);
    const wildcard = await json<{ messages: unknown[] }>(await request('/email/messages?q=%25'));
    expect(wildcard.messages).toHaveLength(0);
    expect((await json<{ bodyText: string }>(await request('/email/messages/e1'))).bodyText).toBe('Price for 4 units please');
    expect((await request('/email/messages/e2', 'DELETE')).status).toBe(200);
    expect((await request('/email/messages/e2', 'DELETE')).status).toBe(404);
    expect((await json<{ inbox: number }>(await request('/email/messages'))).inbox).toBe(1);
    expect(await database.prepare("SELECT COUNT(*) AS n FROM email_skipped WHERE id='e2'").first('n')).toBe(1);
    expect((await json<{ bodyHtml: string | null }>(await request('/email/messages/e3'))).bodyHtml).toBe('');
    expect((await request('/email/messages/missing')).status).toBe(404);
    expect((await request('/email/threads/unknown-thread')).status).toBe(404);
    expect((await request('/email/threads/t1')).status).toBe(502);
    expect((await request('/email/settings', 'PATCH', { aiClassify: true })).status).toBe(409);
    await database.prepare('DELETE FROM email_messages').run();
    await database.prepare('DELETE FROM email_skipped').run();
  });
  it('allows website chat preflight only from the approved origin', async () => {
    const database = await mf.getD1Database('DB');
    const bucket = await mf.getR2Bucket('PRODUCT_IMAGES');
    const ctx = {waitUntil: (promise: Promise<unknown>) => void promise} as ExecutionContext;
    const invoke = (origin: string) => publicCatalogWorker.fetch(
      new Request('http://catalog.test/api/public/chat', {method: 'OPTIONS', headers: {Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,authorization'}}),
      {DB: database, PRODUCT_IMAGES: bucket}, ctx,
    );
    const allowed = await invoke('https://corevityusedgym.com');
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe('https://corevityusedgym.com');
    expect(allowed.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
    const refused = await invoke('https://other.example');
    expect(refused.status).toBe(403);
    expect(refused.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('creates and duplicates CRM-linked catalogs without public prices, with live availability and share metadata', async () => {
    const item = await product('Catalog snapshot');
    const customerRecord = await customer();
    const database = await mf.getD1Database('DB');
    await database
      .prepare("UPDATE products SET description_en='Saved catalog description' WHERE id=?")
      .bind(item.id)
      .run();
    expect(
      (
        await request(`/products/${item.id}/publish`, 'POST', {
          showPrice: true,
        })
      ).status,
    ).toBe(200);
    const { product: published } = await json<{
      product: { publicSlug: string };
    }>(await request(`/products/${item.id}`));
    const bucket = await mf.getR2Bucket('PRODUCT_IMAGES');
    const imageKey = `test-catalog/${item.id}.jpg`;
    await bucket.put(imageKey, new Uint8Array([255, 216, 255, 217]), {
      httpMetadata: { contentType: 'image/jpeg' },
    });
    await database
      .prepare(
        'INSERT INTO product_images(id,product_id,r2_key,file_name,mime_type,file_size,sort_order,is_primary,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
      )
      .bind(
        crypto.randomUUID(),
        item.id,
        imageKey,
        'sample.jpg',
        'image/jpeg',
        4,
        0,
        1,
        new Date().toISOString(),
      )
      .run();
    const created = await request('/catalogs', 'POST', {
      title: 'Snapshot collection',
      description: 'Selected products for a customer',
      customerId: customerRecord.id,
      assignedSalespersonEmail: 'tester@example.test',
      showPricePrivate: true,
      showSold: false,
      expiresAt: '2099-12-31T23:59:59.999Z',
      items: [
        {
          productId: item.id,
          displayPrice: 12345,
          description: 'Catalog-specific snapshot copy',
        },
      ],
    });
    expect(created.status).toBe(201);
    const catalog = await json<{ id: string; slug: string }>(created);
    const catalogDetail = await json<{ catalog: { assignedSalespersonEmail: string } }>(await request(`/catalogs/${catalog.id}`));
    expect(catalogDetail.catalog.assignedSalespersonEmail).toBe('tester@example.test');
    const sharedCatalogs = await json<{
      catalogs: Array<{ id: string; slug: string }>;
      publicBaseUrl: string;
    }>(await request(`/customers/${customerRecord.id}/catalogs`));
    expect(sharedCatalogs.catalogs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: catalog.id, slug: catalog.slug }),
      ]),
    );
    await database
      .prepare(
        "UPDATE products SET brand='Renamed brand',model='Renamed model' WHERE id=?",
      )
      .bind(item.id)
      .run();
    const editedCatalog = await request(`/catalogs/${catalog.id}`, 'PATCH', {
      title: 'Snapshot collection revised',
      description: 'Selected products for a customer',
      customerId: customerRecord.id,
      showPricePrivate: true,
      showSold: false,
      expiresAt: '2099-12-31T23:59:59.999Z',
      items: [{ productId: item.id, description: '' }],
    });
    expect(editedCatalog.status).toBe(200);
    const ctx = {
      waitUntil: (promise: Promise<unknown>) => void promise,
    } as ExecutionContext;
    const fetchPublic = (path: string, options: RequestInit = {}) =>
      publicCatalogWorker.fetch(
        new Request(`http://catalog.test${path}`, options),
        {
          DB: database,
          PRODUCT_IMAGES: bucket,
          PUBLIC_CATALOG_BASE_URL: 'https://catalog.corevityusedgym.com',
        },
        ctx,
      );
    const publicApi = await fetchPublic(`/api/public/catalogs/${catalog.slug}`);
    const publicData = (await publicApi.json()) as {
      products: Array<Record<string, unknown>>;
    };
    expect(publicApi.status).toBe(200);
    expect(publicData.products[0]).toMatchObject({
      slug: published.publicSlug,
      brand: 'Catalog snapshot',
      model: 'Test model',
      description: 'Catalog-specific snapshot copy',
      availability: 'AVAILABLE',
    });
    expect(publicData.products[0]).not.toHaveProperty('price');
    expect(publicData.products[0]).not.toHaveProperty('productId');
    expect(publicData.products[0]).not.toHaveProperty('purchaseCost');

    const publicCatalogHtml = await fetchPublic('/catalog?lang=en');
    const publicCatalogText = await publicCatalogHtml.text();
    expect(publicCatalogText).toContain('class="catalog-product-photo"');
    expect(publicCatalogText).toContain('object-fit:contain');
    expect(publicCatalogText).toContain('<dt>Brand</dt>');
    expect(publicCatalogText).not.toContain('<dt>Model</dt>');
    expect(publicCatalogText).not.toContain('<dt>Specification</dt>');
    expect(publicCatalogText).toContain('<dt>Status</dt>');
    expect(publicCatalogText).not.toContain('<dt>Category</dt>');
    expect(publicCatalogText).not.toContain('<dt>Quality</dt>');
    expect(publicCatalogText).toContain('<dd>Renamed brand · Renamed model · Bicep</dd>');
    expect(publicCatalogText).not.toContain('class="catalog-chat-fab"');

    const genericProductHtml = await fetchPublic(`/catalog/products/${published.publicSlug}`);
    expect(await genericProductHtml.text()).not.toContain('class="catalog-chat-fab"');

    const html = await fetchPublic(`/s/${catalog.slug}`);
    const htmlText = await html.text();
    expect(htmlText).toContain('property="og:title"');
    expect(htmlText).toContain('property="og:description"');
    expect(htmlText).toContain('property="og:image"');
    expect(htmlText).toContain(
      `property="og:url" content="https://catalog.corevityusedgym.com/s/${catalog.slug}"`,
    );
    expect(htmlText).toContain(`href="/s/${catalog.slug}?lang=th"`);
    expect(htmlText).toContain(`href="/s/${catalog.slug}?lang=en"`);
    expect(htmlText).not.toContain('>Equipment catalog</a>');
    expect(htmlText).toContain(`/media/catalogs/${catalog.slug}/item/`);
    expect(htmlText).toContain('class="catalog-chat-fab"');
    expect(htmlText).toContain('class="catalog-chat-badge"');
    expect(htmlText).toContain('function updateBadge(messages)');
    expect(htmlText).toContain('data-catalog-slug="' + catalog.slug + '"');
    expect(htmlText).toContain('class="private-catalog"');
    expect(htmlText).toContain('class="editorial-products"');
    expect(htmlText).toContain('class="ebook-toolbar"');
    expect(htmlText).toContain('data-book-contents');
    expect(htmlText).toContain('data-book-next');
    expect(htmlText).toContain('class="editorial-photo"');
    expect(htmlText).toContain('class="editorial-brand">Catalog snapshot');
    expect(htmlText).toContain('class="editorial-availability">AVAILABLE<');
    expect(htmlText).toContain('Catalog-specific snapshot copy');
    expect(htmlText).toContain('<strong>12,345</strong>');
    expect(htmlText).not.toContain('purchaseCost');
    expect(publicCatalogText).not.toContain('class="private-catalog"');
    const catalogItem = await database
      .prepare('SELECT i.id,p.public_slug AS product_slug FROM catalog_items i JOIN products p ON p.id=i.product_id WHERE i.catalog_id=? AND i.product_id=?')
      .bind(catalog.id, item.id)
      .first<{ id: string; product_slug: string }>();
    expect(catalogItem?.id).toBeTruthy();
    const detailHtml = await fetchPublic(
      `/s/${catalog.slug}/p/${catalogItem!.product_slug}?lang=en`,
    );
    const detailText = await detailHtml.text();
    expect(detailText).toContain(
      `href="/s/${catalog.slug}/p/${catalogItem!.product_slug}?lang=th"`,
    );
    expect(detailText).toContain(
      `href="/s/${catalog.slug}/p/${catalogItem!.product_slug}?lang=en"`,
    );
    expect(detailText).toContain('<h1>Test model</h1>');
    expect(detailText).toContain('class="private-catalog"');
    expect(detailText).toContain('class="editorial-brand">Catalog snapshot');
    expect(detailText).toContain('class="editorial-specification">Bicep');
    expect(detailText).toContain('class="editorial-availability">AVAILABLE<');
    expect(detailText).toContain('<strong>12,345</strong>');
    expect(detailText).not.toContain('Contact details are being updated.');
    expect(detailText).toContain('Catalog-specific snapshot copy');
    await database
      .prepare("UPDATE catalog_items SET description_snapshot='' WHERE catalog_id=? AND product_id=?")
      .bind(catalog.id, item.id)
      .run();
    const detailWithLegacyDescription = await fetchPublic(
      `/s/${catalog.slug}/p/${catalogItem!.product_slug}?lang=en`,
    );
    expect(await detailWithLegacyDescription.text()).toContain(
      'Saved catalog description',
    );
    const catalogImage = await fetchPublic(
      `/media/catalogs/${catalog.slug}/item/${catalogItem!.id}`,
    );
    expect(catalogImage.status).toBe(200);
    expect(catalogImage.headers.get('Content-Type')).toBe('image/jpeg');
    expect(new Uint8Array(await catalogImage.arrayBuffer())).toEqual(
      new Uint8Array([255, 216, 255, 217]),
    );

    // Catalog snapshots survive image replacement, then recover using only this
    // product's current photo if their original object has been removed.
    const replacementKey = `test-catalog/${item.id}-replacement.png`;
    const replacementPhoto = new Uint8Array([137, 80, 78, 71]);
    await bucket.put(replacementKey, replacementPhoto, { httpMetadata: { contentType: 'image/png' } });
    await database.prepare('UPDATE product_images SET r2_key=?,mime_type=? WHERE product_id=?')
      .bind(replacementKey, 'image/png', item.id).run();
    const preserved = await fetchPublic(`/media/catalogs/${catalog.slug}/item/${catalogItem!.id}`);
    expect(preserved.headers.get('Content-Type')).toBe('image/jpeg');
    await bucket.delete(imageKey);
    const recovered = await fetchPublic(`/media/catalogs/${catalog.slug}/item/${catalogItem!.id}`);
    expect(recovered.status).toBe(200);
    expect(recovered.headers.get('Content-Type')).toBe('image/png');
    expect(recovered.headers.get('Cache-Control')).toBe('public, max-age=60, s-maxage=60');
    expect(new Uint8Array(await recovered.arrayBuffer())).toEqual(replacementPhoto);
    const positional = await fetchPublic(`/media/catalogs/${catalog.slug}/0`);
    expect(positional.status).toBe(200);
    expect(positional.headers.get('Cache-Control')).toBe('no-store');
    await database.prepare("UPDATE catalog_items SET image_key_snapshot='',image_mime_snapshot='' WHERE id=?")
      .bind(catalogItem!.id).run();
    expect((await fetchPublic(`/s/${catalog.slug}`)).status).toBe(200);
    expect(await (await fetchPublic(`/s/${catalog.slug}`)).text()).toContain(`/media/catalogs/${catalog.slug}/item/${catalogItem!.id}`);
    expect((await fetchPublic(`/media/catalogs/${catalog.slug}/item/${catalogItem!.id}`)).status).toBe(200);

    // WhatsApp and Instagram buttons follow the numbers saved in Settings.
    await database.prepare("UPDATE quotation_settings SET whatsapp_number='66812345678', instagram_url='https://www.instagram.com/corevity.test/' WHERE id='default'").run();
    const contactPage = await (await fetchPublic(`/s/${catalog.slug}`)).text();
    expect(contactPage).toContain(`/contact/catalog/${catalog.slug}/whatsapp`);
    expect(contactPage).toContain(`/contact/catalog/${catalog.slug}/instagram`);
    const whatsapp = await fetchPublic(`/contact/catalog/${catalog.slug}/whatsapp?product=${catalogItem!.product_slug}`);
    expect(whatsapp.status).toBe(302);
    const whatsappTarget = new URL(whatsapp.headers.get('Location')!);
    expect(whatsappTarget.origin + whatsappTarget.pathname).toBe('https://wa.me/66812345678');
    expect(whatsappTarget.searchParams.get('text')).toContain(catalogItem!.product_slug);
    expect((await fetchPublic(`/contact/catalog/${catalog.slug}/instagram`)).headers.get('Location')).toBe('https://ig.me/m/corevity.test');
    await database.prepare("UPDATE quotation_settings SET whatsapp_number='', instagram_url='' WHERE id='default'").run();
    expect(await (await fetchPublic(`/s/${catalog.slug}`)).text()).not.toContain(`/contact/catalog/${catalog.slug}/whatsapp`);

    await database.prepare('UPDATE catalogs SET publish_to_web=1 WHERE id=?').bind(catalog.id).run();
    const photoRecord = await database.prepare('SELECT id FROM product_images WHERE product_id=?').bind(item.id).first<{id: string}>();
    const storefrontImages = await (await fetchPublic(`/api/public/storefront/catalogs/${catalog.slug}`)).json() as {products: {imageUrl: string}[]};
    expect(storefrontImages.products[0].imageUrl).toContain(`?v=${photoRecord!.id}`);
    const covers = await (await fetchPublic('/api/public/storefront/catalogs')).json() as {catalogs: {slug: string; coverImageUrl: string}[]};
    expect(covers.catalogs.find(c => c.slug === catalog.slug)?.coverImageUrl).toBe(storefrontImages.products[0].imageUrl);
    await database.prepare('UPDATE catalogs SET publish_to_web=0 WHERE id=?').bind(catalog.id).run();
    await database.prepare('UPDATE catalog_items SET image_key_snapshot=?,image_mime_snapshot=? WHERE id=?')
      .bind(imageKey, 'image/jpeg', catalogItem!.id).run();
    // The fallback must not expose a photo after the product becomes private.
    await database.prepare('UPDATE products SET is_published=0 WHERE id=?').bind(item.id).run();
    expect((await fetchPublic(`/media/catalogs/${catalog.slug}/item/${catalogItem!.id}`)).status).toBe(404);
    await database.prepare('UPDATE products SET is_published=1 WHERE id=?').bind(item.id).run();

    const chatProducts = await fetchPublic(`/api/public/chat/products?catalog=${catalog.slug}`);
    expect(chatProducts.status).toBe(200);
    expect((await chatProducts.json() as { products: Array<{ slug: string }> }).products).toContainEqual(expect.objectContaining({ slug: catalogItem!.product_slug }));
    const unboundChat = await fetchPublic('/api/public/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorName: 'Catalog customer', body: 'A message without a catalog' }),
    });
    expect(unboundChat.status).toBe(400);
    const missingContact = await fetchPublic('/api/public/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ catalogSlug: catalog.slug, body: 'A message without contact details' }),
    });
    expect(missingContact.status).toBe(400);
    const firstChatMessage = await fetchPublic('/api/public/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ catalogSlug: catalog.slug, visitorName: 'Catalog customer', visitorPhone: '+66812345678', body: 'Is this machine available?', productSlugs: [catalogItem!.product_slug] }),
    });
    expect(firstChatMessage.status).toBe(201);
    const chatSession = await firstChatMessage.json() as { session: { id: string; token: string } };
    const inbox = await request('/catalog-chats');
    expect(inbox.status).toBe(200);
    expect((await json<{ threads: Array<{ id: string; visitorName: string; visitorPhone: string }> }>(inbox)).threads).toContainEqual(expect.objectContaining({ id: chatSession.session.id, visitorName: 'Catalog customer', visitorPhone: '+66812345678' }));
    const staffReply = await request(`/catalog-chats/${chatSession.session.id}/messages`, 'POST', { body: 'Yes, it is available.' });
    expect(staffReply.status).toBe(201);
    const customerChat = await fetchPublic(`/api/public/chat/${chatSession.session.id}`, { headers: { Authorization: `Bearer ${chatSession.session.token}` } });
    const customerMessages = await customerChat.json() as { messages: Array<{ body: string; senderType: string }> };
    expect(customerMessages.messages.at(-1)).toMatchObject({ body: 'Yes, it is available.', senderType: 'SALESPERSON' });

    const missingWebsiteEmail = await fetchPublic('/api/public/chat/website', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorName: 'Website visitor', visitorPhone: '+66812345678', body: 'Hello from the website' }),
    });
    expect(missingWebsiteEmail.status).toBe(400);
    const websiteChat = await fetchPublic('/api/public/chat/website', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorName: 'Website visitor', visitorPhone: '+66812345678', visitorEmail: 'visitor@example.test', body: 'Hello from the website' }),
    });
    expect(websiteChat.status).toBe(201);
    const websiteSession = await websiteChat.json() as { session: { id: string; token: string } };
    const websiteInbox = await json<{ threads: Array<{ id: string; source: string; visitorEmail: string }> }>(await request('/catalog-chats'));
    expect(websiteInbox.threads).toContainEqual(expect.objectContaining({ id: websiteSession.session.id, source: 'WEBSITE', visitorEmail: 'visitor@example.test' }));
    const websiteReply = await request(`/catalog-chats/${websiteSession.session.id}/messages`, 'POST', { body: 'Thanks for contacting us.' });
    expect(websiteReply.status).toBe(201);
    const websiteConversation = await fetchPublic(`/api/public/chat/${websiteSession.session.id}`, { headers: { Authorization: `Bearer ${websiteSession.session.token}` } });
    expect((await websiteConversation.json() as { messages: Array<{ body: string }> }).messages.at(-1)?.body).toBe('Thanks for contacting us.');

    const duplicated = await request(
      `/catalogs/${catalog.id}/duplicate`,
      'POST',
    );
    expect(duplicated.status).toBe(201);
    const duplicate = await json<{ slug: string }>(duplicated);
    const duplicatedApi = await fetchPublic(
      `/api/public/catalogs/${duplicate.slug}`,
    );
    const duplicatedData = (await duplicatedApi.json()) as {
      products: Array<Record<string, unknown>>;
    };
    expect(duplicatedData.products[0]).not.toHaveProperty('price');

    await database
      .prepare("UPDATE products SET status='NOT_AVAILABLE' WHERE id=?")
      .bind(item.id)
      .run();
    const updatedAvailability = await fetchPublic(
      `/api/public/catalogs/${catalog.slug}`,
    );
    const updatedData = (await updatedAvailability.json()) as {
      products: Array<Record<string, unknown>>;
    };
    expect(updatedData.products[0].availability).toBe('NOT_AVAILABLE');

    await database
      .prepare("UPDATE products SET status='SOLD' WHERE id=?")
      .bind(item.id)
      .run();
    const soldProduct = await fetchPublic(
      `/api/public/products/${published.publicSlug}`,
    );
    expect(soldProduct.status).toBe(200);
    const soldPayload = (await soldProduct.json()) as {
      product: { availability: string };
    };
    expect(soldPayload.product.availability).toBe('SOLD');
    const hiddenSold = await fetchPublic(
      `/api/public/catalogs/${catalog.slug}`,
    );
    const hiddenSoldData = (await hiddenSold.json()) as {
      products: Array<Record<string, unknown>>;
    };
    expect(hiddenSoldData.products).toHaveLength(0);

    await database
      .prepare(
        "UPDATE catalogs SET expires_at='2000-01-01T00:00:00.000Z' WHERE id=?",
      )
      .bind(catalog.id)
      .run();
    const expired = await fetchPublic(`/s/${catalog.slug}`);
    expect(expired.status).toBe(404);
  });
  it('refreshes BOT FX after publication and retains valid rates on source failure', async () => {
    const db = await mf.getD1Database('DB');
    let calls = 0;
    const fetcher: typeof fetch = async (url, options) => {
      expect(String(url)).toContain(
        'gateway.api.bot.or.th/Stat-ReferenceRate/v2/DAILY_REF_RATE/',
      );
      expect(new Headers(options?.headers).get('Authorization')).toBe(
        'test-key',
      );
      calls++;
      return new Response(
        JSON.stringify({
          result: {
            data: {
              data_detail: [
                { period: '2026-10-09', rate: '34.9' },
                { period: '2026-10-10', rate: '35.0000' },
              ],
            },
          },
        }),
      );
    };
    const first = await exchangeRate(
      db,
      fetcher,
      new Date('2026-10-10T16:00:00Z'),
      'test-key',
    );
    expect(first.rate).toBe(35);
    expect(3500 / first.rate!).toBe(100);
    expect(first.source).toBe('BOT');
    await exchangeRate(
      db,
      fetcher,
      new Date('2026-10-11T11:14:00Z'),
      'test-key',
    );
    expect(calls).toBe(1);
    const failed: typeof fetch = async () => {
      calls++;
      return new Response('{}', { status: 503 });
    };
    const fallback = await exchangeRate(
      db,
      failed,
      new Date('2026-10-11T11:15:00Z'),
      'test-key',
    );
    expect(fallback).toMatchObject({
      rate: 35,
      stale: true,
      date: '2026-10-10',
    });
    await exchangeRate(
      db,
      failed,
      new Date('2026-10-11T11:16:00Z'),
      'test-key',
    );
    expect(calls).toBe(2);
    const invalid: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          result: {
            data: { data_detail: [{ period: '2026-10-11', rate: '0' }] },
          },
        }),
      );
    expect(
      (
        await exchangeRate(
          db,
          invalid,
          new Date('2026-10-11T12:00:00Z'),
          'test-key',
        )
      ).rate,
    ).toBe(35);
  });
  it('keeps the old source label until BOT succeeds and accepts the latest published holiday rate', async () => {
    const db = await mf.getD1Database('DB');
    await db
      .prepare(
        "DELETE FROM settings WHERE key IN ('fx_usd_thb','fx_refresh_lock')",
      )
      .run();
    await db
      .prepare("INSERT INTO settings(key,value) VALUES('fx_usd_thb',?)")
      .bind(
        JSON.stringify({
          base: 'USD',
          quote: 'THB',
          rate: 33.589,
          date: '2026-10-10',
          checkedAt: '2026-10-11T03:00:00Z',
        }),
      )
      .run();
    const unused: typeof fetch = async () => {
      throw new Error('Must not fetch without a key');
    };
    expect(
      await exchangeRate(db, unused, new Date('2026-10-11T04:00:00Z')),
    ).toMatchObject({ source: 'Frankfurter', rate: 33.589, stale: true });
    const empty: typeof fetch = async () =>
      new Response(JSON.stringify({ result: { data: { data_detail: [] } } }));
    expect(
      await exchangeRate(
        db,
        empty,
        new Date('2026-10-11T04:00:00Z'),
        'test-key',
      ),
    ).toMatchObject({ source: 'Frankfurter', rate: 33.589, stale: true });
    const published: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          result: {
            data: { data_detail: [{ period: '2026-10-09', rate: '33.1' }] },
          },
        }),
      );
    expect(
      await exchangeRate(
        db,
        published,
        new Date('2026-10-11T04:31:00Z'),
        'test-key',
      ),
    ).toMatchObject({
      source: 'BOT',
      rate: 33.1,
      date: '2026-10-09',
      stale: false,
    });
  });
  it('serves bound static assets with security headers', async () => {
    const response = await mf.dispatchFetch('http://localhost/');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('<html>App</html>');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });
  it('creates, reads, searches, updates and archives equipment', async () => {
    const p = await product('Cybex');
    expect(p.sku).toMatch(/^\d{6}\d{3,}$/);
    expect((await request(`/products/${p.id}`)).status).toBe(200);
    const found = await json<{ id: string }[]>(
      await request('/products?q=Cybex'),
    );
    expect(found.some((v) => v.id === p.id)).toBe(true);
    expect(
      (await request(`/products/${p.id}`, 'PATCH', { sellingPrice: 180 }))
        .status,
    ).toBe(200);
    expect((await request(`/products/${p.id}`, 'DELETE')).status).toBe(200);
    expect((await request(`/products/${p.id}`)).status).toBe(404);
  });
  it('creates a duplicate with generated SKU, blank serial and copied analysis', async () => {
    const response = await request('/products', 'POST', {
      brand: 'Duplicate Brand',
      model: 'Duplicate Model',
      targetBodyPart: 'Bicep',
      category: 'Other',
      purchaseCost: 100,
      sellingPrice: 200,
      serialNumber: '',
      status: 'AVAILABLE',
      descriptionTh: 'คำอธิบายภาษาไทย',
      shortDescription: 'Short copy',
      priceRating: 8,
      features: ['Verified feature'],
      ratingReasons: {
        price: 'Price evidence',
        design: '',
        qualityPerformance: '',
      },
    });
    expect(response.status).toBe(201);
    const created = await json<{
      sku: string;
      serialNumber: string;
      notes: string;
      descriptionTh: string;
      shortDescription: string;
      priceRating: number | null;
      features: string[];
      ratingReasons: { price: string };
    }>(response);
    expect(created).toMatchObject({
      sku: expect.stringMatching(/^\d{9,}$/),
      serialNumber: '',
      notes: '',
      descriptionTh: 'คำอธิบายภาษาไทย',
      shortDescription: 'Short copy',
      priceRating: 8,
      features: ['Verified feature'],
      ratingReasons: { price: 'Price evidence' },
    });
  });
  it('manages brand and category choices independently of conditions', async () => {
    const p = await product('Legacy Brand');
    const initial = await json<{
      brands: string[];
      categories: string[];
      conditions: string[];
    }>(await request('/settings'));
    expect(initial.brands).toContain('Legacy Brand');
    expect(initial.categories).toContain('Treadmills');
    expect(
      (
        await request('/settings', 'PATCH', {
          brands: [' Brand A ', 'Brand B'],
        })
      ).status,
    ).toBe(200);
    const updated = await json<{ brands: string[]; conditions: string[] }>(
      await request('/settings'),
    );
    expect(updated.brands).toEqual(['Brand A', 'Brand B']);
    expect(updated.conditions).toEqual(initial.conditions);
    expect(
      (
        await request('/settings', 'PATCH', {
          categories: ['Custom Category', 'Accessories'],
        })
      ).status,
    ).toBe(200);
    const withCategories = await json<{ categories: string[] }>(
      await request('/settings'),
    );
    expect(withCategories.categories).toEqual([
      'Custom Category',
      'Accessories',
    ]);
    expect(
      (
        await request('/settings', 'PATCH', {
          categories: ['Custom Category', 'custom category'],
        })
      ).status,
    ).toBe(422);
    expect(
      (await request('/settings', 'PATCH', { brands: ['Brand A', 'brand a'] }))
        .status,
    ).toBe(422);
    expect(
      (await request('/settings', 'PATCH', { conditions: initial.conditions }))
        .status,
    ).toBe(200);
    expect(
      (await json<{ brands: string[] }>(await request('/settings'))).brands,
    ).toEqual(updated.brands);
    expect(
      (
        await json<{ product: { brand: string } }>(
          await request(`/products/${p.id}`),
        )
      ).product.brand,
    ).toBe('Legacy Brand');
    expect((await request('/settings', 'PATCH', { brands: [] })).status).toBe(
      200,
    );
    expect(
      (await json<{ brands: string[] }>(await request('/settings'))).brands,
    ).toEqual([]);
    expect(
      (
        await request('/settings', 'PATCH', {
          categories: initial.categories,
        })
      ).status,
    ).toBe(200);
  });
  it('allocates annual SKU sequences atomically with Bangkok month and year boundaries', async () => {
    const db = await mf.getD1Database('DB');
    const january = new Date('2090-01-01T00:00:00Z');
    expect(await nextSku(db, january)).toBe('209001001');
    expect(await nextSku(db, january)).toBe('209001001');
    const batches = await Promise.all([
      generateSkus(db, 2, january),
      generateSkus(db, 2, january),
    ]);
    expect(batches.flat().sort()).toEqual([
      '209001001',
      '209001002',
      '209001003',
      '209001004',
    ]);
    expect(await generateSkus(db, 1, new Date('2090-01-31T17:00:00Z'))).toEqual(
      ['209002005'],
    );
    expect(await generateSkus(db, 1, new Date('2090-12-31T16:59:59Z'))).toEqual(
      ['209012006'],
    );
    expect(await generateSkus(db, 1, new Date('2090-12-31T17:00:00Z'))).toEqual(
      ['209101001'],
    );
    await db
      .prepare('UPDATE sku_sequences SET value=999 WHERE year=2091')
      .run();
    expect(await generateSkus(db, 1, new Date('2091-02-01T00:00:00Z'))).toEqual(
      ['2091021000'],
    );
    const before = await db
      .prepare('SELECT value FROM sku_sequences WHERE year=2091')
      .first();
    expect(await generateSkus(db, 0, new Date('2091-02-01T00:00:00Z'))).toEqual(
      [],
    );
    expect(
      await db
        .prepare('SELECT value FROM sku_sequences WHERE year=2091')
        .first(),
    ).toEqual(before);
  });
  it('uses the latest stored product SKU when previewing and allocating a new one', async () => {
    const db = await mf.getD1Database('DB');
    const clock = new Date('2092-03-15T00:00:00Z');
    await db
      .prepare(
        "INSERT INTO products(id,sku,brand,model,created_at,updated_at) VALUES('legacy-sku-2092','209202087','Legacy','Imported',?,?)",
      )
      .bind(clock.toISOString(), clock.toISOString())
      .run();
    expect(await nextSku(db, clock)).toBe('209203088');
    expect(await generateSkus(db, 1, clock)).toEqual(['209203088']);
    expect(await nextSku(db, clock)).toBe('209203089');
  });
  it('rejects invalid Excel imports before changing inventory', async () => {
    const form = new FormData();
    form.append(
      'file',
      new Blob(['not an Excel workbook'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      'products.xlsx',
    );
    const response = await mf.dispatchFetch(
      'http://localhost/api/products/import',
      { method: 'POST', body: form },
    );
    expect(response.status).toBe(422);
  });
  it('imports the downloadable template and rejects invalid categories atomically with Excel row numbers', async () => {
    const db = await mf.getD1Database('DB');
    const count = () =>
      db.prepare('SELECT COUNT(*) AS n FROM products').first<{ n: number }>();
    const upload = async (path: string) => {
      const form = new FormData();
      form.append('file', new Blob([readFileSync(path)]), 'products.xlsx');
      return mf.dispatchFetch('http://localhost/api/products/import', {
        method: 'POST',
        body: form,
      });
    };
    const before = (await count())!.n;
    const invalid = await upload('tests/fixtures/invalid-category.xlsx');
    expect(invalid.status).toBe(422);
    expect(await invalid.text()).toContain('Row 5: Category');
    expect((await count())!.n).toBe(before);
    const valid = await upload(
      'public/downloads/Corevity-Product-Import-Example.xlsx',
    );
    expect(valid.status).toBe(201);
    expect(await valid.json()).toMatchObject({ created: 3 });
    expect((await count())!.n).toBe(before + 3);
    const saved = await db
      .prepare(
        "SELECT category FROM products WHERE brand='Example Brand' ORDER BY model",
      )
      .all<{ category: string }>();
    expect(saved.results.map((row) => row.category)).toEqual([
      'Upright Bike',
      'Rowwing',
      'Treadmills',
    ]);
  });
  it('deletes customers without history and protects customer history', async () => {
    const removable = await customer();
    expect((await request(`/customers/${removable.id}`, 'DELETE')).status).toBe(
      204,
    );
    expect((await request(`/customers/${removable.id}`)).status).toBe(404);
    const retained = await customer();
    const lead = await json<{ id: string }>(
      await request('/leads', 'POST', {
        customerId: retained.id,
        title: 'Remove this lead first',
      }),
    );
    expect((await request(`/customers/${retained.id}`, 'DELETE')).status).toBe(
      409,
    );
    expect((await request(`/leads/${lead.id}`, 'DELETE')).status).toBe(204);
    expect((await request(`/customers/${retained.id}`, 'DELETE')).status).toBe(
      204,
    );
  });
  it('deletes leads safely and protects reservations and closed sale history', async () => {
    const customerWithReservation = await customer();
    const reservedProduct = await product();
    const reservedLead = await json<{ id: string }>(
      await request('/leads', 'POST', {
        customerId: customerWithReservation.id,
        title: 'Reserved lead',
        productIds: [reservedProduct.id],
      }),
    );
    await request(`/products/${reservedProduct.id}/reserve`, 'POST', {
      customerId: customerWithReservation.id,
      leadId: reservedLead.id,
    });
    expect((await request(`/leads/${reservedLead.id}`, 'DELETE')).status).toBe(
      409,
    );
    await request(
      `/products/${reservedProduct.id}/release-reservation`,
      'POST',
    );
    expect((await request(`/leads/${reservedLead.id}`, 'DELETE')).status).toBe(
      204,
    );
    expect(
      (await request(`/customers/${customerWithReservation.id}`, 'DELETE'))
        .status,
    ).toBe(204);

    const soldProduct = await product();
    const soldCustomer = await customer();
    const soldLead = await json<{ id: string }>(
      await request('/leads', 'POST', {
        customerId: soldCustomer.id,
        title: 'Closed lead',
        productIds: [soldProduct.id],
      }),
    );
    expect(
      (
        await request(`/leads/${soldLead.id}/win`, 'POST', {
          productIds: [soldProduct.id],
        })
      ).status,
    ).toBe(200);
    expect((await request(`/leads/${soldLead.id}`, 'DELETE')).status).toBe(409);
  });
  it('partial updates preserve omitted fields and linked products', async () => {
    const p = await product(),
      c = await customer();
    await request(`/products/${p.id}`, 'PATCH', { notes: 'Changed' });
    const detail = await json<{
      product: { purchaseCost: number; sellingPrice: number };
    }>(await request(`/products/${p.id}`));
    expect(detail.product.purchaseCost).toBe(100);
    expect(detail.product.sellingPrice).toBe(150);
    const l = await json<{ id: string }>(
      await request('/leads', 'POST', {
        customerId: c.id,
        title: 'Keep linked items',
        status: 'QUOTED',
        productIds: [p.id],
        estimatedValue: 150,
      }),
    );
    await request(`/leads/${l.id}`, 'PATCH', { notes: 'Updated' });
    const updated = await json<{
      lead: { status: string; estimatedValue: number; productIds: string[] };
    }>(await request(`/leads/${l.id}`));
    expect(updated.lead.status).toBe('QUOTED');
    expect(updated.lead.estimatedValue).toBe(150);
    expect(updated.lead.productIds).toEqual([p.id]);
  });
  it('stores only valid AI ratings from zero to ten', async () => {
    const p = await product();
    const initial = await json<{
      product: { priceRating: number | null };
    }>(await request(`/products/${p.id}`));
    expect(initial.product.priceRating).toBeNull();
    const saved = await json<{
      priceRating: number;
      designRating: number;
      qualityPerformanceRating: number;
      strengths: string[];
      weaknesses: string[];
    }>(
      await request(`/products/${p.id}`, 'PATCH', {
        priceRating: 8.5,
        designRating: 7,
        qualityPerformanceRating: 9.25,
        strengths: ['แบรนด์เป็นที่รู้จัก'],
        weaknesses: ['ยังไม่มีข้อมูลการรับประกัน'],
      }),
    );
    expect(saved).toMatchObject({
      priceRating: 8.5,
      designRating: 7,
      qualityPerformanceRating: 9.25,
      strengths: ['แบรนด์เป็นที่รู้จัก'],
      weaknesses: ['ยังไม่มีข้อมูลการรับประกัน'],
    });
    expect(
      (await request(`/products/${p.id}`, 'PATCH', { priceRating: 10.1 }))
        .status,
    ).toBe(422);
  });
  it('rejects a sale reserved for another customer and rolls the whole win back', async () => {
    const a = await product(),
      b = await product(),
      c = await customer(),
      other = await customer();
    await request(`/products/${b.id}/reserve`, 'POST', {
      customerId: other.id,
    });
    const l = await json<{ id: string }>(
      await request('/leads', 'POST', {
        customerId: c.id,
        title: 'Conflicting sale',
        productIds: [a.id, b.id],
      }),
    );
    expect(
      (
        await request(`/leads/${l.id}/win`, 'POST', {
          productIds: [a.id, b.id],
        })
      ).status,
    ).toBe(409);
    const detail = await json<{ product: { status: string } }>(
      await request(`/products/${a.id}`),
    );
    expect(detail.product.status).toBe('AVAILABLE');
    const lead = await json<{ lead: { status: string } }>(
      await request(`/leads/${l.id}`),
    );
    expect(lead.lead.status).toBe('NEW');
  });
  it('prevents two leads from selling the same equipment', async () => {
    const p = await product(),
      c = await customer();
    const make = () =>
      request('/leads', 'POST', {
        customerId: c.id,
        title: 'Exclusive sale',
        productIds: [p.id],
      });
    const a = await json<{ id: string }>(await make()),
      b = await json<{ id: string }>(await make());
    const results = await Promise.all([
      request(`/leads/${a.id}/win`, 'POST', { productIds: [p.id] }),
      request(`/leads/${b.id}/win`, 'POST', { productIds: [p.id] }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });
  it('rejects invalid prices, status and customer email', async () => {
    expect(
      (
        await request('/products', 'POST', {
          brand: 'A',
          model: 'B',
          purchaseCost: -1,
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await request('/products', 'POST', {
          brand: 'A',
          model: 'B',
          status: 'BROKEN',
        })
      ).status,
    ).toBe(422);
    expect(
      (await request('/customers', 'POST', { name: 'A', email: 'bad' })).status,
    ).toBe(422);
  });
  it('reserves once, rejects conflicting reservations and releases atomically', async () => {
    const p = await product(),
      c = await customer();
    const results = await Promise.all([
      request(`/products/${p.id}/reserve`, 'POST', { customerId: c.id }),
      request(`/products/${p.id}/reserve`, 'POST', { customerId: c.id }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const detail = await json<{
      product: { status: string };
      reservation: { customerId: string };
    }>(await request(`/products/${p.id}`));
    expect(detail.product.status).toBe('RESERVED');
    expect(detail.reservation.customerId).toBe(c.id);
    expect(
      (await request(`/products/${p.id}`, 'PATCH', { status: 'AVAILABLE' }))
        .status,
    ).toBe(422);
    expect(
      (await request(`/products/${p.id}/release-reservation`, 'POST')).status,
    ).toBe(200);
    const released = await json<{
      product: { status: string };
      reservation: null;
    }>(await request(`/products/${p.id}`));
    expect(released.product.status).toBe('AVAILABLE');
    expect(released.reservation).toBeNull();
  });
  it('marks only selected attached products sold when winning a lead', async () => {
    const a = await product(),
      b = await product(),
      c = await customer();
    const l = await json<{ id: string }>(
      await request('/leads', 'POST', {
        customerId: c.id,
        title: 'Two machines',
        productIds: [a.id, b.id],
      }),
    );
    expect(
      (await request(`/leads/${l.id}`, 'PATCH', { status: 'QUOTED' })).status,
    ).toBe(200);
    expect(
      (await request(`/leads/${l.id}`, 'PATCH', { status: 'WON' })).status,
    ).toBe(422);
    expect(
      (
        await request(`/products/${a.id}/reserve`, 'POST', {
          customerId: c.id,
          leadId: l.id,
        })
      ).status,
    ).toBe(200);
    expect(
      (await request(`/leads/${l.id}/win`, 'POST', { productIds: [a.id] }))
        .status,
    ).toBe(200);
    const sold = await json<{ product: { status: string }; reservation: null }>(
      await request(`/products/${a.id}`),
    );
    expect(sold.product.status).toBe('SOLD');
    expect(sold.reservation).toBeNull();
    const unsold = await json<{ product: { status: string } }>(
      await request(`/products/${b.id}`),
    );
    expect(unsold.product.status).toBe('AVAILABLE');
    expect(
      (await request(`/leads/${l.id}/win`, 'POST', { productIds: [b.id] }))
        .status,
    ).toBe(409);
  });
  it('cannot sell an unrelated product through a lead', async () => {
    const p = await product(),
      c = await customer();
    const l = await json<{ id: string }>(
      await request('/leads', 'POST', {
        customerId: c.id,
        title: 'Empty lead',
      }),
    );
    expect(
      (await request(`/leads/${l.id}/win`, 'POST', { productIds: [p.id] }))
        .status,
    ).toBe(422);
  });
  it('sold equipment retains its sale timestamp and cannot be reserved', async () => {
    const p = await product(),
      c = await customer();
    expect((await request(`/products/${p.id}/mark-sold`, 'POST')).status).toBe(
      200,
    );
    const first = await json<{ soldAt: string }>(
      await request(`/products/${p.id}/mark-sold`, 'POST'),
    );
    const second = await json<{ soldAt: string }>(
      await request(`/products/${p.id}/mark-sold`, 'POST'),
    );
    expect(first.soldAt).toBe(second.soldAt);
    expect(
      (await request(`/products/${p.id}/reserve`, 'POST', { customerId: c.id }))
        .status,
    ).toBe(409);
  });
  it('lets the purchase cost of sold equipment be corrected but keeps its selling price', async () => {
    const p = await product();
    expect((await request(`/products/${p.id}/mark-sold`, 'POST')).status).toBe(200);
    const db = await mf.getD1Database('DB');
    const sale = () =>
      db
        .prepare('SELECT purchase_cost AS cost, selling_price AS price FROM product_sales WHERE product_id=?')
        .bind(p.id)
        .first<{ cost: number; price: number }>();
    const before = await sale();
    const fixed = await request(`/products/${p.id}`, 'PATCH', { purchaseCost: 12345.5 });
    expect(fixed.status).toBe(200);
    expect((await json<{ purchaseCost: number; status: string }>(fixed)).purchaseCost).toBe(12345.5);
    const after = await sale();
    expect(after?.cost).toBe(12345.5);
    expect(after?.price).toBe(before?.price);
    expect(
      (await request(`/products/${p.id}`, 'PATCH', { sellingPrice: (before?.price ?? 0) + 1 })).status,
    ).toBe(422);
    // Sending the unchanged selling price along with a cost fix is fine.
    expect(
      (await request(`/products/${p.id}`, 'PATCH', { purchaseCost: 100, sellingPrice: before?.price })).status,
    ).toBe(200);
    expect((await sale())?.cost).toBe(100);
  });
  it('excludes unavailable stock, permits availability edits and protects reserved and sold statuses', async () => {
    const p = await product(),
      c = await customer();
    const dashboard = async () =>
      json<{ inventoryCostValue: number }>(await request('/dashboard'));
    const before = await dashboard();
    expect(
      (await request(`/products/${p.id}`, 'PATCH', { status: 'NOT_AVAILABLE' }))
        .status,
    ).toBe(200);
    expect((await dashboard()).inventoryCostValue).toBe(
      before.inventoryCostValue - 100,
    );
    const list = await json<{ status: string }[]>(
      await request('/products?status=NOT_AVAILABLE'),
    );
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((item) => item.status === 'NOT_AVAILABLE')).toBe(true);
    expect(
      (await request(`/products/${p.id}/reserve`, 'POST', { customerId: c.id }))
        .status,
    ).toBe(409);
    expect((await request(`/products/${p.id}/mark-sold`, 'POST')).status).toBe(
      409,
    );
    expect(
      (await request(`/products/${p.id}`, 'PATCH', { status: 'AVAILABLE' }))
        .status,
    ).toBe(200);
    expect((await dashboard()).inventoryCostValue).toBe(
      before.inventoryCostValue,
    );
    expect(
      (await request(`/products/${p.id}/reserve`, 'POST', { customerId: c.id }))
        .status,
    ).toBe(200);
    expect(
      (await request(`/products/${p.id}`, 'PATCH', { status: 'NOT_AVAILABLE' }))
        .status,
    ).toBe(422);
    await request(`/products/${p.id}/mark-sold`, 'POST');
    expect(
      (await request(`/products/${p.id}`, 'PATCH', { status: 'AVAILABLE' }))
        .status,
    ).toBe(422);
    expect(
      (await request(`/products/${p.id}`, 'PATCH', { status: 'NOT_AVAILABLE' }))
        .status,
    ).toBe(422);
    expect((await dashboard()).inventoryCostValue).toBe(
      before.inventoryCostValue - 100,
    );
    const created = await request('/products', 'POST', {
      brand: 'Test',
      model: 'Unavailable',
      targetBodyPart: 'Legs',
      category: 'Other',
      status: 'NOT_AVAILABLE',
      purchaseCost: 500,
      sellingPrice: 700,
    });
    expect(created.status).toBe(201);
    expect((await dashboard()).inventoryCostValue).toBe(
      before.inventoryCostValue - 100,
    );
  });
  it('dashboard computes current inventory costs excluding sold and archived items', async () => {
    const before = await json<{
      inventoryCostValue: number;
      available: number;
      soldThisMonth: number;
    }>(await request('/dashboard'));
    const p = await product();
    const after = await json<typeof before>(await request('/dashboard'));
    expect(after.inventoryCostValue).toBe(before.inventoryCostValue + 100);
    expect(after.available).toBe(before.available + 1);
    await request(`/products/${p.id}/mark-sold`, 'POST');
    const sold = await json<typeof before>(await request('/dashboard'));
    expect(sold.inventoryCostValue).toBe(before.inventoryCostValue);
    expect(sold.soldThisMonth).toBe(before.soldThisMonth + 1);
  });
  it('includes the primary photo id for recent products on the dashboard', async () => {
    const item = await product('Dashboard photo');
    const db = await mf.getD1Database('DB');
    const imageId = crypto.randomUUID();
    await db
      .prepare(
        'INSERT INTO product_images(id,product_id,r2_key,file_name,mime_type,file_size,sort_order,is_primary,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
      )
      .bind(
        imageId,
        item.id,
        `products/${item.id}/thumb.jpg`,
        'thumb.jpg',
        'image/jpeg',
        128,
        0,
        1,
        new Date().toISOString(),
      )
      .run();
    const dashboard = await json<{
      recentProducts: { id: string; primaryImageId: string | null }[];
    }>(await request('/dashboard'));
    expect(
      dashboard.recentProducts.find((recent) => recent.id === item.id)
        ?.primaryImageId,
    ).toBe(imageId);
  });
  it('groups due follow-ups and clears contacted tasks without downgrading a quoted lead', async () => {
    const c = await customer();
    const l = await json<{ id: string }>(
      await request('/leads', 'POST', {
        customerId: c.id,
        title: 'Call',
        status: 'QUOTED',
        nextFollowUpAt: new Date(Date.now() - 86400000).toISOString(),
      }),
    );
    const due = await json<{ overdue: { id: string }[] }>(
      await request('/followups'),
    );
    expect(due.overdue.some((v) => v.id === l.id)).toBe(true);
    await request(`/leads/${l.id}`, 'PATCH', {
      lastContactAt: new Date().toISOString(),
      nextFollowUpAt: null,
    });
    const updated = await json<{
      lead: { status: string; nextFollowUpAt: null };
    }>(await request(`/leads/${l.id}`));
    expect(updated.lead.status).toBe('QUOTED');
    expect(updated.lead.nextFollowUpAt).toBeNull();
  });
  it('rejects cross-origin writes and identity headers outside localhost', async () => {
    expect(
      (
        await request(
          '/products',
          'POST',
          { brand: 'A', model: 'B' },
          { Origin: 'https://evil.example' },
        )
      ).status,
    ).toBe(403);
    const denied = await mf.dispatchFetch(
      'https://production.example/api/products',
      {
        headers: {
          'Cf-Access-Authenticated-User-Email': 'tester@example.test',
        },
      },
    );
    expect(denied.status).toBe(401);
  });
  it('returns a safe AI configuration error without changing descriptions', async () => {
    const p = await product();
    const r = await request(`/products/${p.id}/generate-description`, 'POST', {
      target: 'all',
    });
    expect(r.status).toBe(503);
    const detail = await json<{ product: { descriptionEn: string } }>(
      await request(`/products/${p.id}`),
    );
    expect(detail.product.descriptionEn).toBe('');
  });
  it('accepts valid image bytes despite a nonstandard MIME and stores the canonical type', async () => {
    const p = await product();
    const form = new FormData();
    form.append(
      'files',
      new Blob(
        [
          Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
            'base64',
          ),
        ],
        { type: 'application/octet-stream' },
      ),
      'photo.png',
    );
    const result = await mf.dispatchFetch(
      `http://localhost/api/products/${p.id}/images`,
      { method: 'POST', body: form },
    );
    expect(result.status).toBe(201);
    const images = await json<{ id: string; r2Key: string }[]>(result);
    const object = await (
      await mf.getR2Bucket('PRODUCT_IMAGES')
    ).get(images[0].r2Key);
    expect(object).not.toBeNull();
    expect(object?.httpMetadata?.contentType).toBe('image/png');
    const served = await request(`/images/${images[0].id}`);
    expect(served.status).toBe(200);
    expect(served.headers.get('Content-Type')).toBe('image/png');
    expect(
      (await request(`/products/${p.id}/images/${images[0].id}`, 'DELETE'))
        .status,
    ).toBe(200);
    expect(
      await (await mf.getR2Bucket('PRODUCT_IMAGES')).get(images[0].r2Key),
    ).toBeNull();
  });
  it('rejects files whose bytes do not match their declared type', async () => {
    const p = await product();
    const form = new FormData();
    form.append(
      'files',
      new Blob(['not an image'], { type: 'image/png' }),
      'bad.png',
    );
    const r = await mf.dispatchFetch(
      `http://localhost/api/products/${p.id}/images`,
      { method: 'POST', body: form },
    );
    expect(r.status).toBe(422);
  });
});

describe('quotation workflow', () => {
  it('protects quotation endpoints until a password session is present', async () => {
    expect(
      (await mf.dispatchFetch('https://example.test/api/quotations')).status,
    ).toBe(401);
    expect(
      (await mf.dispatchFetch('https://example.test/api/quotation-settings'))
        .status,
    ).toBe(401);
  });

  async function makeQuotation(customerId: string, productId: string) {
    const response = await request('/quotations', 'POST', {
      customerId,
      issueDate: '2026-10-12',
      validUntil: '2026-11-11',
      currency: 'THB',
      items: [
        {
          productId,
          imageId: null,
          displayName: 'Saved product name',
          description: 'A snapshot description',
          quantity: 2,
          unitPrice: 1000,
          discount: 100,
        },
      ],
      discount: 50,
      deliveryFee: 100,
      installationFee: 10,
      otherCharges: 0,
      vatEnabled: true,
      vatRate: 7,
      taxMode: 'EXCLUSIVE',
      paymentTerms: '50% deposit',
      deliveryTerms: '',
      warrantyTerms: '',
      notes: '',
    });
    return response;
  }

  it('creates a numbered quote with correct totals and immutable customer/product snapshots', async () => {
    const customerRecord = await customer();
    const equipment = await product('Snapshot Brand');
    const response = await makeQuotation(customerRecord.id, equipment.id);
    expect(response.status).toBe(201);
    const quote = await json<Quotation>(response);
    expect(quote.quotationNumber).toMatch(/^QT-2026-\d{4}$/);
    expect(quote.status).toBe('DRAFT');
    expect(quote.subtotal).toBe(1900);
    expect(quote.beforeTax).toBe(1960);
    expect(quote.vatAmount).toBe(137.2);
    expect(quote.grandTotal).toBe(2097.2);
    expect(quote.items[0].productName).toBe('Saved product name');
    expect(quote.items[0].brand).toBe('Snapshot Brand');

    const db = await mf.getD1Database('DB');
    await db
      .prepare('UPDATE customers SET name=? WHERE id=?')
      .bind('Changed customer', customerRecord.id)
      .run();
    await db
      .prepare('UPDATE products SET brand=?,model=? WHERE id=?')
      .bind('Changed brand', 'Changed model', equipment.id)
      .run();
    const saved = await json<Quotation>(
      await request(`/quotations/${quote.id}`),
    );
    expect(saved.customer.name).toBe('Test customer');
    expect(saved.items[0].brand).toBe('Snapshot Brand');
    expect(saved.history.map((entry) => entry.toStatus)).toEqual(['DRAFT']);
  });

  it('locks sent quotes, records status history and duplicates into a new draft number', async () => {
    const customerRecord = await customer();
    const equipment = await product('Status Brand');
    const quote = await json<Quotation>(
      await makeQuotation(customerRecord.id, equipment.id),
    );
    expect(
      (
        await request(`/quotations/${quote.id}/status`, 'POST', {
          status: 'SENT',
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(`/quotations/${quote.id}`, 'PATCH', {
          customerId: customerRecord.id,
          issueDate: '2026-10-12',
          validUntil: '2026-11-11',
          currency: 'THB',
          items: [
            {
              productId: equipment.id,
              imageId: null,
              displayName: 'No edit',
              description: '',
              quantity: 1,
              unitPrice: 1,
              discount: 0,
            },
          ],
          discount: 0,
          deliveryFee: 0,
          installationFee: 0,
          otherCharges: 0,
          vatEnabled: false,
          vatRate: 7,
          taxMode: 'EXCLUSIVE',
          paymentTerms: '',
          deliveryTerms: '',
          warrantyTerms: '',
          notes: '',
        })
      ).status,
    ).toBe(409);
    const copyResponse = await request(
      `/quotations/${quote.id}/duplicate`,
      'POST',
    );
    expect(copyResponse.status).toBe(201);
    const copy = await json<Quotation>(copyResponse);
    expect(copy.id).not.toBe(quote.id);
    expect(copy.quotationNumber).not.toBe(quote.quotationNumber);
    expect(copy.status).toBe('DRAFT');
    expect(copy.grandTotal).toBe(quote.grandTotal);
    expect(copy.history.map((entry) => entry.toStatus)).toEqual(['DRAFT']);
  });

  it('shows the current company settings on existing quotations', async () => {
    const customerRecord = await customer();
    const equipment = await product('Settings Brand');
    const settings = {
      companyNameTh: 'บริษัทเดิม',
      companyNameEn: 'Old Co',
      address: '1 Old Road, Bangkok',
      phone: '02-111-1111',
      email: '',
      taxId: '0105555555555',
      lineUrl: '',
      facebookUrl: '',
      bankDetails: 'Old bank',
      paymentTerms: '',
      deliveryTerms: '',
      warrantyTerms: '',
      defaultVatRate: 7,
    };
    expect(
      (await request('/quotation-settings', 'PATCH', settings)).status,
    ).toBe(200);
    const quote = await json<Quotation>(
      await makeQuotation(customerRecord.id, equipment.id),
    );
    expect(quote.company.address).toBe('1 Old Road, Bangkok');
    await request(`/quotations/${quote.id}/status`, 'POST', { status: 'SENT' });
    expect(
      (
        await request('/quotation-settings', 'PATCH', {
          ...settings,
          companyNameEn: 'New Co',
          address: '',
          bankDetails: '',
        })
      ).status,
    ).toBe(200);
    const saved = await json<Quotation>(
      await request(`/quotations/${quote.id}`),
    );
    expect(saved.company.companyNameEn).toBe('New Co');
    expect(saved.company.address).toBe('');
    expect(saved.company.bankDetails).toBe('');
    expect(saved.company.taxId).toBe('0105555555555');
  });

  it('shows product specification on quotation items and finds products by specification', async () => {
    const customerRecord = await customer();
    const equipment = await product('Spec Brand');
    const db = await mf.getD1Database('DB');
    await db
      .prepare('UPDATE products SET target_body_part=? WHERE id=?')
      .bind('Seated Leg Press; Purple', equipment.id)
      .run();
    const found = await json<{ id: string; targetBodyPart: string }[]>(
      await request(`/quotations/products?q=${encodeURIComponent('Leg Press; Purple')}`),
    );
    expect(found.map((p) => p.id)).toContain(equipment.id);
    expect(found.find((p) => p.id === equipment.id)?.targetBodyPart).toBe(
      'Seated Leg Press; Purple',
    );
    const quote = await json<Quotation>(
      await makeQuotation(customerRecord.id, equipment.id),
    );
    expect(quote.items[0].specification).toBe('Seated Leg Press; Purple');
    await db
      .prepare('UPDATE products SET target_body_part=? WHERE id=?')
      .bind('Seated Leg Press', equipment.id)
      .run();
    const saved = await json<Quotation>(await request(`/quotations/${quote.id}`));
    expect(saved.items[0].specification).toBe('Seated Leg Press');
  });

  it('saves English default terms in quotation settings', async () => {
    const current = await json<Record<string, unknown>>(await request('/quotation-settings'));
    const { hasLogo: _hasLogo, ...values } = current;
    const saved = await request('/quotation-settings', 'PATCH', {
      ...values,
      paymentTermsEn: 'Default 50% deposit',
      bankDetailsEn: 'KBank account 123',
      bankAccountNumber: '123-4-56789-0',
    });
    expect(saved.status).toBe(200);
    const reread = await json<Record<string, string>>(await request('/quotation-settings'));
    expect(reread.paymentTermsEn).toBe('Default 50% deposit');
    expect(reread.bankDetailsEn).toBe('KBank account 123');
    expect(reread.bankAccountNumber).toBe('123-4-56789-0');
  });

  it('refuses automatic translation when AI is not configured', async () => {
    const response = await request('/quotation-settings/translate', 'POST', {
      texts: { paymentTerms: 'มัดจำ 30%' },
    });
    expect(response.status).toBe(503);
    expect(
      (await request('/quotation-settings/translate', 'POST', { texts: { 'bad key!': 'x' } })).status,
    ).toBe(422);
  });

  it('reserves unique sequential numbers when quotes are created concurrently', async () => {
    const customerRecord = await customer();
    const equipment = await product('Concurrent Brand');
    const [first, second] = await Promise.all([
      makeQuotation(customerRecord.id, equipment.id),
      makeQuotation(customerRecord.id, equipment.id),
    ]);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const [a, b] = await Promise.all([
      json<Quotation>(first),
      json<Quotation>(second),
    ]);
    expect(a.quotationNumber).not.toBe(b.quotationNumber);
  });
});
describe('invoice workflow', () => {
  async function quoteFor(customerId: string, productIds: string[]) {
    const response = await request('/quotations', 'POST', {
      customerId,
      issueDate: '2026-11-22',
      validUntil: '2026-12-22',
      currency: 'THB',
      items: productIds.map((productId, index) => ({
        productId,
        imageId: null,
        displayName: `Invoice product ${index + 1}`,
        description: '',
        quantity: 1,
        unitPrice: 1000 + index,
        discount: 0,
      })),
      discount: 0,
      deliveryFee: 0,
      installationFee: 0,
      otherCharges: 0,
      vatEnabled: false,
      vatRate: 7,
      taxMode: 'EXCLUSIVE',
      paymentTerms: '',
      deliveryTerms: '',
      warrantyTerms: '',
      notes: '',
    });
    expect(response.status).toBe(201);
    return json<Quotation>(response);
  }
  async function invoiceFor(quotationId: string) {
    const response = await request('/invoices', 'POST', { quotationId });
    expect(response.status).toBe(201);
    return json<Invoice>(response);
  }
  const setStatus = (invoiceId: string, status: string) =>
    request(`/invoices/${invoiceId}/status`, 'POST', { status });
  async function stock(productId: string) {
    const db = await mf.getD1Database('DB');
    return db
      .prepare(
        'SELECT p.status, r.customer_id AS reservedFor, r.invoice_id AS reservationInvoice, s.invoice_id AS saleInvoice, s.selling_price AS soldFor FROM products p LEFT JOIN reservations r ON r.product_id=p.id LEFT JOIN product_sales s ON s.product_id=p.id WHERE p.id=?',
      )
      .bind(productId)
      .first<{ status: string; reservedFor: string | null; reservationInvoice: string | null; saleInvoice: string | null; soldFor: number | null }>();
  }

  it('creates a linked draft invoice and marks the quotation accepted', async () => {
    const buyer = await customer();
    const item = await product('Invoice Link');
    const quote = await quoteFor(buyer.id, [item.id]);
    const invoice = await invoiceFor(quote.id);
    expect(invoice.invoiceNumber).toMatch(/^INV-\d{4}-\d{4}$/);
    expect(invoice.status).toBe('DRAFT');
    expect(invoice.quotationId).toBe(quote.id);
    expect(invoice.quotationNumber).toBe(quote.quotationNumber);
    expect(invoice.items).toHaveLength(1);
    expect(invoice.grandTotal).toBe(quote.grandTotal);
    const linked = await json<Quotation>(await request(`/quotations/${quote.id}`));
    expect(linked.status).toBe('ACCEPTED');
    expect(linked.invoice).toEqual({ id: invoice.id, invoiceNumber: invoice.invoiceNumber, status: 'DRAFT' });
    expect((await request('/invoices', 'POST', { quotationId: quote.id })).status).toBe(409);
    expect((await stock(item.id))?.status).toBe('AVAILABLE');
  });

  it('reserves products on deposit complete and sells them on payment complete', async () => {
    const buyer = await customer();
    const first = await product('Invoice Deposit A');
    const second = await product('Invoice Deposit B');
    const invoice = await invoiceFor((await quoteFor(buyer.id, [first.id, second.id])).id);
    expect((await setStatus(invoice.id, 'DEPOSIT_COMPLETE')).status).toBe(409);
    expect((await setStatus(invoice.id, 'ISSUED')).status).toBe(200);
    expect((await setStatus(invoice.id, 'DEPOSIT_COMPLETE')).status).toBe(200);
    for (const item of [first, second]) {
      const row = await stock(item.id);
      expect(row?.status).toBe('RESERVED');
      expect(row?.reservedFor).toBe(buyer.id);
      expect(row?.reservationInvoice).toBe(invoice.id);
    }
    const paid = await setStatus(invoice.id, 'PAYMENT_COMPLETE');
    expect(paid.status).toBe(200);
    expect((await json<Invoice>(paid)).status).toBe('PAYMENT_COMPLETE');
    for (const item of [first, second]) {
      const row = await stock(item.id);
      expect(row?.status).toBe('SOLD');
      expect(row?.reservedFor).toBeNull();
      expect(row?.saleInvoice).toBe(invoice.id);
    }
    expect((await stock(second.id))?.soldFor).toBe(1001);
    expect((await setStatus(invoice.id, 'CANCELLED')).status).toBe(409);
  });

  it('sells straight from issued when paid in full', async () => {
    const buyer = await customer();
    const item = await product('Invoice Full Payment');
    const invoice = await invoiceFor((await quoteFor(buyer.id, [item.id])).id);
    await setStatus(invoice.id, 'ISSUED');
    expect((await setStatus(invoice.id, 'PAYMENT_COMPLETE')).status).toBe(200);
    expect((await stock(item.id))?.status).toBe('SOLD');
  });

  it('changes no stock when one product is sold or reserved for someone else', async () => {
    const buyer = await customer();
    const other = await customer();
    const free = await product('Invoice Conflict Free');
    const taken = await product('Invoice Conflict Taken');
    const invoice = await invoiceFor((await quoteFor(buyer.id, [free.id, taken.id])).id);
    await setStatus(invoice.id, 'ISSUED');
    expect(
      (await request(`/products/${taken.id}/reserve`, 'POST', { customerId: other.id })).status,
    ).toBe(200);
    const blocked = await setStatus(invoice.id, 'DEPOSIT_COMPLETE');
    expect(blocked.status).toBe(409);
    expect((await json<{ error: { message: string } }>(blocked)).error.message).toContain(
      taken.sku,
    );
    expect((await stock(free.id))?.status).toBe('AVAILABLE');
    expect((await json<Invoice>(await request(`/invoices/${invoice.id}`))).status).toBe('ISSUED');

    await request(`/products/${taken.id}/release-reservation`, 'POST');
    expect((await request(`/products/${taken.id}/mark-sold`, 'POST')).status).toBe(200);
    expect((await setStatus(invoice.id, 'PAYMENT_COMPLETE')).status).toBe(409);
    expect((await stock(free.id))?.status).toBe('AVAILABLE');
  });

  it('keeps an existing reservation for the same customer and releases it on cancel', async () => {
    const buyer = await customer();
    const item = await product('Invoice Same Customer');
    expect(
      (await request(`/products/${item.id}/reserve`, 'POST', { customerId: buyer.id })).status,
    ).toBe(200);
    const invoice = await invoiceFor((await quoteFor(buyer.id, [item.id])).id);
    await setStatus(invoice.id, 'ISSUED');
    expect((await setStatus(invoice.id, 'DEPOSIT_COMPLETE')).status).toBe(200);
    expect((await stock(item.id))?.reservationInvoice).toBe(invoice.id);
    expect((await setStatus(invoice.id, 'CANCELLED')).status).toBe(200);
    const row = await stock(item.id);
    expect(row?.status).toBe('AVAILABLE');
    expect(row?.reservedFor).toBeNull();
    const quote = await json<Quotation>(await request(`/quotations/${invoice.quotationId}`));
    expect(quote.invoice?.status).toBe('CANCELLED');
    const again = await invoiceFor(invoice.quotationId);
    expect(again.id).not.toBe(invoice.id);
  });

  it('applies a status change only once when two requests race', async () => {
    const buyer = await customer();
    const item = await product('Invoice Race');
    const invoice = await invoiceFor((await quoteFor(buyer.id, [item.id])).id);
    await setStatus(invoice.id, 'ISSUED');
    const results = await Promise.all([
      setStatus(invoice.id, 'DEPOSIT_COMPLETE'),
      setStatus(invoice.id, 'DEPOSIT_COMPLETE'),
    ]);
    // The loser either sees the status already changed (200) or a conflict (409).
    for (const r of results) expect([200, 409]).toContain(r.status);
    expect(results.some((r) => r.status === 200)).toBe(true);
    const saved = await json<Invoice>(await request(`/invoices/${invoice.id}`));
    expect(saved.history.filter((h) => h.toStatus === 'DEPOSIT_COMPLETE')).toHaveLength(1);
    expect((await stock(item.id))?.status).toBe('RESERVED');
  });

  it('asks for a deposit as a percentage of the net payable', async () => {
    const buyer = await customer();
    const item = await product('Quote Deposit');
    const body = (depositPercent: number, extra: object = {}) => ({
      customerId: buyer.id, issueDate: '2026-11-22', validUntil: '2026-12-22', currency: 'THB',
      items: [{ productId: item.id, displayName: 'Deposit item', description: '', quantity: 10, unitPrice: 1000, discount: 0 }],
      discount: 0, deliveryFee: 10000, installationFee: 0, otherCharges: 0, vatEnabled: false, depositPercent, ...extra,
    });
    const none = await json<Quotation>(await request('/quotations', 'POST', { ...body(0) }));
    expect(none.depositPercent).toBe(0);
    expect(none.depositAmount).toBe(0);
    const made = await json<Quotation>(await request('/quotations', 'POST', body(30)));
    expect(made.grandTotal).toBe(20000);
    expect([made.depositPercent, made.depositAmount]).toEqual([30, 6000]);
    // With withholding tax the deposit is a share of what the customer actually pays.
    const wht = await json<Quotation>(await request('/quotations', 'POST', body(50, { whtEnabled: true })));
    expect([wht.netPayable, wht.depositAmount]).toEqual([19700, 9850]);
    const edited = await json<Quotation>(await request(`/quotations/${made.id}`, 'PATCH', body(12.5)));
    expect([edited.depositPercent, edited.depositAmount]).toEqual([12.5, 2500]);
    const copy = await json<Quotation>(await request(`/quotations/${edited.id}/duplicate`, 'POST'));
    expect([copy.depositPercent, copy.depositAmount]).toEqual([12.5, 2500]);
    expect((await request('/quotations', 'POST', body(101))).status).toBe(422);
    expect((await request('/quotations', 'POST', body(-1))).status).toBe(422);
  });

  it('lets each item hide its description and carries the choice to the invoice', async () => {
    const buyer = await customer();
    const [first, second] = [await product('Describe A'), await product('Describe B')];
    const created = await json<Quotation>(
      await request('/quotations', 'POST', {
        customerId: buyer.id, issueDate: '2026-11-22', validUntil: '2026-12-22', currency: 'THB',
        items: [
          { productId: first.id, displayName: 'A', description: 'Shown text', quantity: 2, unitPrice: 500, discount: 100 },
          { productId: second.id, displayName: 'B', description: 'Hidden text', showDescription: false, quantity: 1, unitPrice: 700, discount: 0 },
        ],
        discount: 0, deliveryFee: 0, installationFee: 0, otherCharges: 0, vatEnabled: false,
      }),
    );
    expect(created.items.map((i) => [i.description, i.showDescription])).toEqual([['Shown text', true], ['Hidden text', false]]);
    // The line discount is taken off the line (2 × 500 − 100).
    expect(created.items[0].lineTotal).toBe(900);
    // Editing the draft keeps and changes the choice.
    const edited = await json<Quotation>(
      await request(`/quotations/${created.id}`, 'PATCH', {
        customerId: buyer.id, issueDate: '2026-11-22', validUntil: '2026-12-22', currency: 'THB',
        items: created.items.map((i) => ({ productId: i.productId, displayName: i.productName, description: i.description, showDescription: !i.showDescription, quantity: i.quantity, unitPrice: i.unitPrice, discount: i.discount })),
        discount: 0, deliveryFee: 0, installationFee: 0, otherCharges: 0, vatEnabled: false,
      }),
    );
    expect(edited.items.map((i) => i.showDescription)).toEqual([false, true]);
    const invoice = await invoiceFor(created.id);
    expect(invoice.items.map((i) => i.showDescription)).toEqual([false, true]);
    const saved = await json<Invoice>(
      await request(`/invoices/${invoice.id}`, 'PATCH', {
        issueDate: invoice.issueDate, dueDate: invoice.dueDate, discount: 0, deliveryFee: 0, installationFee: 0, otherCharges: 0,
        vatEnabled: false, vatRate: 7, taxMode: 'EXCLUSIVE', whtEnabled: false, depositAmount: 0,
        bankAccountId: null, warranty: null, paymentTerms: '', paymentTermsEn: '', warrantyTerms: '', warrantyTermsEn: '', notes: '',
        items: invoice.items.map((i) => ({ id: i.id, displayName: i.productName, description: i.description, showDescription: true, quantity: i.quantity, unitPrice: i.unitPrice, discount: i.discount })),
      }),
    );
    expect(saved.items.map((i) => i.showDescription)).toEqual([true, true]);
  });

  it('records deposits in installments and never past the net payable', async () => {
    const buyer = await customer();
    const item = await product('Invoice Installments');
    const invoice = await invoiceFor((await quoteFor(buyer.id, [item.id])).id);
    const addDeposit = (body: object) => request(`/invoices/${invoice.id}/deposits`, 'POST', body);
    expect((await addDeposit({ amount: 100 })).status).toBe(409); // not deposit complete yet
    await setStatus(invoice.id, 'ISSUED');
    expect((await addDeposit({ amount: 100 })).status).toBe(409);
    const first = await request(`/invoices/${invoice.id}/status`, 'POST', { status: 'DEPOSIT_COMPLETE', depositAmount: 100 });
    expect((await json<Invoice>(first)).deposits.map((d) => d.amount)).toEqual([100]);
    const second = await json<Invoice>(await addDeposit({ amount: 250.5, receivedDate: '2026-12-20', note: 'installment 2' }));
    expect(second.depositAmount).toBe(350.5);
    expect(second.deposits.map((d) => [d.amount, d.receivedDate, d.note])).toEqual(
      expect.arrayContaining([[100, expect.any(String), ''], [250.5, '2026-12-20', 'installment 2']]),
    );
    expect(second.status).toBe('DEPOSIT_COMPLETE');
    expect((await addDeposit({ amount: 0 })).status).toBe(422);
    expect((await addDeposit({ amount: second.netPayable })).status).toBe(422);
    // Two racing deposits that together overshoot: only one fits.
    const room = second.netPayable - second.depositAmount;
    const racing = await Promise.all([addDeposit({ amount: room }), addDeposit({ amount: room })]);
    expect(racing.filter((r) => r.status === 200)).toHaveLength(1);
    const saved = await json<Invoice>(await request(`/invoices/${invoice.id}`));
    expect(saved.depositAmount).toBe(saved.netPayable);
    expect(saved.deposits.reduce((sum, d) => sum + Math.round(d.amount * 100), 0)).toBe(Math.round(saved.netPayable * 100));
    expect((await setStatus(invoice.id, 'PAYMENT_COMPLETE')).status).toBe(200);
    expect((await addDeposit({ amount: 1 })).status).toBe(409);
  });

  it('records the rest as received today when a deposit invoice is marked paid', async () => {
    const buyer = await customer();
    const paid = async (deposit?: number) => {
      const item = await product('Invoice Rest');
      const invoice = await invoiceFor((await quoteFor(buyer.id, [item.id])).id);
      await setStatus(invoice.id, 'ISSUED');
      if (deposit) await request(`/invoices/${invoice.id}/status`, 'POST', { status: 'DEPOSIT_COMPLETE', depositAmount: deposit });
      return json<Invoice>(await setStatus(invoice.id, 'PAYMENT_COMPLETE'));
    };
    const saved = await paid(100);
    const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
    expect(saved.depositAmount).toBe(saved.netPayable);
    expect(saved.deposits).toHaveLength(2);
    expect(saved.deposits.find((d) => d.note === REMAINING_BALANCE_NOTE)).toMatchObject({ amount: saved.netPayable - 100, receivedDate: today });
    // Paid in one go, or already in full by deposits: nothing to add.
    expect((await paid()).deposits).toEqual([]);
    expect((await paid(saved.netPayable)).deposits).toHaveLength(1);

    // Invoices paid before this existed are completed by the migration, once.
    const db = await mf.getD1Database('DB');
    await db.batch([
      db.prepare('DELETE FROM invoice_deposits WHERE invoice_id=? AND note=?').bind(saved.id, REMAINING_BALANCE_NOTE),
      db.prepare('UPDATE invoices SET deposit_minor=10000 WHERE id=?').bind(saved.id),
      db.prepare("UPDATE invoice_status_history SET created_at='2026-12-21T18:00:00.000Z' WHERE invoice_id=? AND to_status='PAYMENT_COMPLETE'").bind(saved.id),
    ]);
    const migration = readFileSync('drizzle/migrations/0075_paid_invoice_remaining_balance.sql', 'utf8').replace(/^--.*$/gm, '').replace(/\n/g, ' ');
    for (const sql of migration.split(';').filter((part) => part.trim())) await db.prepare(sql).run();
    const fixed = await json<Invoice>(await request(`/invoices/${saved.id}`));
    expect(fixed.depositAmount).toBe(saved.netPayable);
    expect(fixed.deposits.find((d) => d.note === REMAINING_BALANCE_NOTE)).toMatchObject({ amount: saved.netPayable - 100, receivedDate: '2026-12-22' });
  });

  it('corrects and removes deposits while keeping the total in step', async () => {
    const buyer = await customer();
    const item = await product('Invoice Deposit Edit');
    const invoice = await invoiceFor((await quoteFor(buyer.id, [item.id])).id);
    await setStatus(invoice.id, 'ISSUED');
    const first = await json<Invoice>(
      await request(`/invoices/${invoice.id}/status`, 'POST', { status: 'DEPOSIT_COMPLETE', depositAmount: 100 }),
    );
    const added = await json<Invoice>(await request(`/invoices/${invoice.id}/deposits`, 'POST', { amount: 250 }));
    const [one, two] = [first.deposits[0], added.deposits.find((d) => d.id !== first.deposits[0].id)!];
    const url = (deposit: { id: string }) => `/invoices/${invoice.id}/deposits/${deposit.id}`;
    const total = async () => (await json<Invoice>(await request(`/invoices/${invoice.id}`))).depositAmount;
    expect(await total()).toBe(350);

    const edited = await json<Invoice>(await request(url(two), 'PATCH', { amount: 300, note: 'fixed' }));
    expect(edited.depositAmount).toBe(400);
    expect(edited.deposits.find((d) => d.id === two.id)).toMatchObject({ amount: 300, note: 'fixed' });
    // A date or note change leaves the total alone.
    expect((await json<Invoice>(await request(url(two), 'PATCH', { receivedDate: '2026-12-01' }))).depositAmount).toBe(400);
    expect((await request(url(two), 'PATCH', { amount: edited.netPayable })).status).toBe(422);
    expect((await request(url(two), 'PATCH', { amount: 0 })).status).toBe(422);
    expect((await request(`/invoices/${invoice.id}/deposits/missing`, 'PATCH', { amount: 5 })).status).toBe(404);
    // Two identical edits racing change the total once (the loser is a no-op or a conflict).
    const racing = await Promise.all([request(url(one), 'PATCH', { amount: 120 }), request(url(one), 'PATCH', { amount: 120 })]);
    for (const r of racing) expect([200, 409]).toContain(r.status);
    expect(await total()).toBe(420);

    expect((await json<Invoice>(await request(url(one), 'DELETE'))).depositAmount).toBe(300);
    expect((await request(url(two), 'DELETE')).status).toBe(409); // the last one stays
    const saved = await json<Invoice>(await request(`/invoices/${invoice.id}`));
    expect(saved.deposits.map((d) => d.amount)).toEqual([300]);
    expect((await setStatus(invoice.id, 'PAYMENT_COMPLETE')).status).toBe(200);
    expect((await request(url(two), 'PATCH', { amount: 10 })).status).toBe(409);
  });

  it('edits a draft invoice but never adds products and caps the deposit', async () => {
    const buyer = await customer();
    const first = await product('Invoice Edit A');
    const second = await product('Invoice Edit B');
    const invoice = await invoiceFor((await quoteFor(buyer.id, [first.id, second.id])).id);
    const base = {
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      discount: 0,
      deliveryFee: 0,
      installationFee: 0,
      otherCharges: 0,
      vatEnabled: false,
      vatRate: 7,
      taxMode: 'EXCLUSIVE',
      paymentTerms: '',
      warrantyTerms: '',
      notes: '',
    };
    const keep = invoice.items[0];
    const edited = await request(`/invoices/${invoice.id}`, 'PATCH', {
      ...base,
      depositAmount: 300,
      items: [{ id: keep.id, displayName: 'Renamed', description: '', quantity: 1, unitPrice: 900, discount: 0 }],
    });
    expect(edited.status).toBe(200);
    const saved = await json<Invoice>(edited);
    expect(saved.items.map((i) => i.productName)).toEqual(['Renamed']);
    expect(saved.grandTotal).toBe(900);
    expect(saved.depositAmount).toBe(300);
    expect(
      (
        await request(`/invoices/${invoice.id}`, 'PATCH', {
          ...base,
          depositAmount: 0,
          items: [{ id: 'not-from-quote', displayName: 'X', description: '', quantity: 1, unitPrice: 1, discount: 0 }],
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await request(`/invoices/${invoice.id}`, 'PATCH', {
          ...base,
          depositAmount: 5000,
          items: [{ id: keep.id, displayName: 'Renamed', description: '', quantity: 1, unitPrice: 900, discount: 0 }],
        })
      ).status,
    ).toBe(422);
    await setStatus(invoice.id, 'ISSUED');
    expect(
      (
        await request(`/invoices/${invoice.id}`, 'PATCH', {
          ...base,
          depositAmount: 0,
          items: [{ id: keep.id, displayName: 'Late', description: '', quantity: 1, unitPrice: 900, discount: 0 }],
        })
      ).status,
    ).toBe(409);
    const quote = await json<Invoice>(await request(`/invoices/${invoice.id}`));
    expect(quote.items).toHaveLength(1);
    expect((await stock(second.id))?.status).toBe('AVAILABLE');
  });

  it('deletes invoices, releasing deposit reservations, but never paid ones', async () => {
    const buyer = await customer();
    const item = await product('Invoice Delete');
    const invoice = await invoiceFor((await quoteFor(buyer.id, [item.id])).id);
    await setStatus(invoice.id, 'ISSUED');
    expect((await setStatus(invoice.id, 'DEPOSIT_COMPLETE')).status).toBe(200);
    expect((await stock(item.id))?.status).toBe('RESERVED');
    expect((await request(`/invoices/${invoice.id}`, 'DELETE')).status).toBe(200);
    expect((await request(`/invoices/${invoice.id}`)).status).toBe(404);
    expect((await stock(item.id))?.status).toBe('AVAILABLE');
    const quote = await json<Quotation>(await request(`/quotations/${invoice.quotationId}`));
    expect(quote.invoice).toBeNull();

    const reissued = await invoiceFor(invoice.quotationId);
    await setStatus(reissued.id, 'ISSUED');
    expect((await setStatus(reissued.id, 'PAYMENT_COMPLETE')).status).toBe(200);
    expect((await request(`/invoices/${reissued.id}`, 'DELETE')).status).toBe(409);
    expect((await stock(item.id))?.status).toBe('SOLD');
  });

  it('deletes a draft invoice without touching a reservation made by hand', async () => {
    const buyer = await customer();
    const item = await product('Invoice Delete Draft');
    await request(`/products/${item.id}/reserve`, 'POST', { customerId: buyer.id });
    const invoice = await invoiceFor((await quoteFor(buyer.id, [item.id])).id);
    expect((await request(`/invoices/${invoice.id}`, 'DELETE')).status).toBe(200);
    expect((await stock(item.id))?.status).toBe('RESERVED');
  });

  it('keeps Thai and English terms on quotations and copies payment and warranty terms to invoices', async () => {
    const buyer = await customer();
    const item = await product('Invoice Terms');
    const response = await request('/quotations', 'POST', {
      customerId: buyer.id,
      issueDate: '2026-11-22',
      validUntil: '2026-12-22',
      currency: 'THB',
      items: [{ productId: item.id, imageId: null, displayName: 'Terms item', description: '', quantity: 1, unitPrice: 100, discount: 0 }],
      discount: 0, deliveryFee: 0, installationFee: 0, otherCharges: 0,
      vatEnabled: false, vatRate: 7, taxMode: 'EXCLUSIVE',
      paymentTerms: 'มัดจำ 30%', paymentTermsEn: '30% deposit',
      deliveryTerms: 'ส่งภายใน 7 วัน', deliveryTermsEn: 'Delivery in 7 days',
      warrantyTerms: 'รับประกัน 6 เดือน', warrantyTermsEn: '6-month warranty',
      notes: '',
    });
    expect(response.status).toBe(201);
    const quote = await json<Quotation>(response);
    expect([quote.paymentTermsEn, quote.deliveryTermsEn, quote.warrantyTermsEn]).toEqual(['30% deposit', 'Delivery in 7 days', '6-month warranty']);
    const copy = await json<Quotation>(await request(`/quotations/${quote.id}/duplicate`, 'POST'));
    expect(copy.paymentTermsEn).toBe('30% deposit');
    const invoice = await invoiceFor(quote.id);
    expect([invoice.paymentTerms, invoice.paymentTermsEn, invoice.warrantyTerms, invoice.warrantyTermsEn]).toEqual(['มัดจำ 30%', '30% deposit', 'รับประกัน 6 เดือน', '6-month warranty']);
    expect(invoice).not.toHaveProperty('deliveryTerms');
  });

  it('deletes a quotation only when no invoice points at it', async () => {
    const buyer = await customer();
    const item = await product('Quotation Delete');
    const plain = await quoteFor(buyer.id, [item.id]);
    expect((await request(`/quotations/${plain.id}`, 'DELETE')).status).toBe(200);
    expect((await request(`/quotations/${plain.id}`)).status).toBe(404);
    expect((await request(`/quotations/${plain.id}`, 'DELETE')).status).toBe(404);

    const quote = await quoteFor(buyer.id, [item.id]);
    const invoice = await invoiceFor(quote.id);
    await setStatus(invoice.id, 'CANCELLED');
    const blocked = await request(`/quotations/${quote.id}`, 'DELETE');
    expect(blocked.status).toBe(409);
    expect((await json<{ error: { message: string } }>(blocked)).error.message).toContain('Delete the invoice first');
    expect((await request(`/invoices/${invoice.id}`, 'DELETE')).status).toBe(200);
    expect((await request(`/quotations/${quote.id}`, 'DELETE')).status).toBe(200);
    expect((await stock(item.id))?.status).toBe('AVAILABLE');
  });

  it('attaches up to 5 slips to an invoice and removes them with the invoice', async () => {
    const buyer = await customer();
    const item = await product('Invoice Slips');
    const invoice = await invoiceFor((await quoteFor(buyer.id, [item.id])).id);
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
    const pdf = new TextEncoder().encode('%PDF-1.4 slip') as Uint8Array<ArrayBuffer>;
    const upload = (bytes: Uint8Array<ArrayBuffer>, name: string, type = 'application/octet-stream') => {
      const form = new FormData();
      form.append('file', new Blob([bytes], { type }), name);
      return mf.dispatchFetch(`http://localhost/api/invoices/${invoice.id}/attachments`, { method: 'POST', body: form });
    };
    expect((await upload(new TextEncoder().encode('<html>') as Uint8Array<ArrayBuffer>, 'fake.png', 'image/png')).status).toBe(422);
    const first = await upload(png, 'สลิปโอน 1.png');
    expect(first.status).toBe(201);
    const slip = (await first.json()) as { id: string; mimeType: string; fileName: string };
    expect(slip.mimeType).toBe('image/png');
    expect(slip.fileName).toBe('สลิปโอน 1.png');
    for (let i = 2; i <= 5; i += 1) expect((await upload(i % 2 ? png : pdf, `slip-${i}`)).status).toBe(201);
    const sixth = await upload(png, 'slip-6.png');
    expect(sixth.status).toBe(409);
    const saved = await json<Invoice>(await request(`/invoices/${invoice.id}`));
    expect(saved.attachments).toHaveLength(5);
    expect(saved.attachments[1].mimeType).toBe('application/pdf');

    const view = await mf.dispatchFetch(`http://localhost/api/invoices/${invoice.id}/attachments/${slip.id}`);
    expect(view.status).toBe(200);
    expect(view.headers.get('Content-Type')).toBe('image/png');
    expect(new Uint8Array(await view.arrayBuffer())).toEqual(png);
    expect((await request(`/invoices/${invoice.id}/attachments/${slip.id}`, 'DELETE')).status).toBe(200);
    expect((await mf.dispatchFetch(`http://localhost/api/invoices/${invoice.id}/attachments/${slip.id}`)).status).toBe(404);
    expect((await upload(png, 'replacement.png')).status).toBe(201);

    const remaining = (await json<Invoice>(await request(`/invoices/${invoice.id}`))).attachments;
    expect((await request(`/invoices/${invoice.id}`, 'DELETE')).status).toBe(200);
    const db = await mf.getD1Database('DB');
    expect((await db.prepare('SELECT COUNT(*) AS n FROM invoice_attachments WHERE invoice_id=?').bind(invoice.id).first<{ n: number }>())?.n).toBe(0);
    const bucket = await mf.getR2Bucket('PRODUCT_IMAGES');
    for (const attachment of remaining)
      expect(await bucket.head(`invoices/${invoice.id}/attachments/${attachment.id}`)).toBeNull();
  });

  it('reports paid invoices with product cost and profit', async () => {
    const buyer = await customer();
    const item = await product('Report Item');
    const invoice = await invoiceFor((await quoteFor(buyer.id, [item.id])).id);
    await setStatus(invoice.id, 'ISSUED');
    const before = await json<{ open: { issuedCount: number } ; invoices: { id: string }[] }>(await request('/reports/sales?from=2000-01-01&to=2100-12-31'));
    expect(before.invoices.map((row) => row.id)).not.toContain(invoice.id);
    expect(before.open.issuedCount).toBeGreaterThan(0);
    expect((await setStatus(invoice.id, 'PAYMENT_COMPLETE')).status).toBe(200);
    const report = await json<{
      invoices: { id: string; netRevenue: number; totalCost: number; grossProfit: number }[];
      products: { invoiceId: string; sku: string; salePrice: number; purchaseCost: number }[];
    }>(await request('/reports/sales?from=2000-01-01&to=2100-12-31'));
    const row = report.invoices.find((entry) => entry.id === invoice.id);
    // product() costs 100; the quotation sells it for 1000 without VAT.
    expect(row).toMatchObject({ netRevenue: 1000, totalCost: 100, grossProfit: 900 });
    expect(report.products.find((entry) => entry.invoiceId === invoice.id)).toMatchObject({ sku: item.sku, salePrice: 1000, purchaseCost: 100 });
    expect((await request('/reports/sales?from=2026-12-01&to=2026-11-01')).status).toBe(422);
  });

  it('flags open invoices that are overdue or due soon, with the balance still owed', async () => {
    const db = await mf.getD1Database('DB');
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const shift = (days: number) => {
      const value = new Date(`${today}T00:00:00Z`);
      value.setUTCDate(value.getUTCDate() + days);
      return value.toISOString().slice(0, 10);
    };
    const buyer = await customer();
    const make = async (brand: string) => invoiceFor((await quoteFor(buyer.id, [(await product(brand)).id])).id);
    const overdue = await make('Due Overdue');
    const deposit = await make('Due Deposit');
    const soon = await make('Due Soon');
    const paid = await make('Due Paid');
    const draft = await make('Due Draft');
    const someoneElse = await make('Due Other Seller');
    for (const invoice of [overdue, deposit, soon, paid, someoneElse]) await setStatus(invoice.id, 'ISSUED');
    await db.prepare('UPDATE invoices SET deposit_minor=40000 WHERE id=?').bind(deposit.id).run();
    expect((await setStatus(deposit.id, 'DEPOSIT_COMPLETE')).status).toBe(200);
    expect((await setStatus(paid.id, 'PAYMENT_COMPLETE')).status).toBe(200);
    const due = (invoiceId: string, day: string, seller = 'tester@example.test') =>
      db.prepare('UPDATE invoices SET due_date=?, sales_contact_email=? WHERE id=?').bind(day, seller, invoiceId);
    await db.batch([
      due(overdue.id, shift(-5)),
      due(deposit.id, shift(-1)),
      due(soon.id, shift(2)),
      due(paid.id, shift(-10)),
      due(draft.id, shift(-10)),
      due(someoneElse.id, shift(-3), 'second@example.test'),
    ]);
    type Listed = { id: string; dueState: string | null; balanceDue: number; total: number };
    const overdueList = await json<Listed[]>(await request('/invoices?due=OVERDUE'));
    const overdueIds = overdueList.map((row) => row.id);
    expect(overdueIds).toEqual(expect.arrayContaining([overdue.id, deposit.id, someoneElse.id]));
    expect(overdueIds).not.toContain(soon.id);
    expect(overdueIds).not.toContain(paid.id);
    expect(overdueIds).not.toContain(draft.id);
    expect(overdueList.find((row) => row.id === overdue.id)).toMatchObject({ dueState: 'OVERDUE', balanceDue: overdue.grandTotal });
    expect(overdueList.find((row) => row.id === deposit.id)?.balanceDue).toBe(deposit.grandTotal - 400);
    const soonList = await json<Listed[]>(await request('/invoices?due=DUE_SOON'));
    expect(soonList.map((row) => row.id)).toContain(soon.id);
    expect(soonList.map((row) => row.id)).not.toContain(overdue.id);
    const all = await json<Listed[]>(await request('/invoices'));
    expect(all.find((row) => row.id === paid.id)?.dueState).toBeNull();
    expect(all.find((row) => row.id === paid.id)?.balanceDue).toBe(0);

    type Summary = { overdueCount: number; dueSoonCount: number; items: { id: string; dueState: string; daysOverdue: number }[] };
    const dashboard = await json<{ invoices: Summary }>(await request('/dashboard'));
    expect(dashboard.invoices.overdueCount).toBeGreaterThanOrEqual(3);
    expect(dashboard.invoices.dueSoonCount).toBeGreaterThanOrEqual(1);
    expect(dashboard.invoices.items.find((row) => row.id === overdue.id)).toMatchObject({ dueState: 'OVERDUE', daysOverdue: 5 });

    const bell = await json<{ counts: { invoice: number }; items: { id: string; type: string; link: string }[] }>(await request('/notifications'));
    const bellIds = bell.items.filter((item) => item.type === 'invoice').map((item) => item.id);
    expect(bellIds).toEqual(expect.arrayContaining([`invoice:${overdue.id}`, `invoice:${deposit.id}`]));
    expect(bellIds).not.toContain(`invoice:${someoneElse.id}`);
    expect(bellIds).not.toContain(`invoice:${soon.id}`);
    expect(bell.items.find((item) => item.id === `invoice:${overdue.id}`)?.link).toBe(`/invoices/${overdue.id}`);
    // Reading the bell does not clear an unpaid invoice; paying it does.
    await request('/notifications/read-all', 'POST');
    const before = (await json<{ counts: { invoice: number } }>(await request('/notifications'))).counts.invoice;
    expect(before).toBe(bell.counts.invoice);
    expect((await setStatus(overdue.id, 'PAYMENT_COMPLETE')).status).toBe(200);
    expect((await json<{ counts: { invoice: number } }>(await request('/notifications'))).counts.invoice).toBe(before - 1);
  });

  describe('delivery notes', () => {
    type Note = { id: string; deliveryNumber: string; status: string; items: { invoiceItemId: string; serialNumber: string }[]; collectOnDelivery: number; receivedBy: string; deliveredAt: string | null; invoiceStatus: string };
    const details = { deliveryDate: '2026-12-05', timeSlot: '09:00-12:00', recipientName: 'Khun A', recipientPhone: '0800000000', deliveryAddress: 'Bangkok', installationRequired: true, collectOnDelivery: 0 };
    async function deliverable(brands: string[], status: 'DEPOSIT_COMPLETE' | 'PAYMENT_COMPLETE') {
      const buyer = await customer();
      const items = [];
      for (const brand of brands) items.push(await product(brand));
      const invoice = await invoiceFor((await quoteFor(buyer.id, items.map((item) => item.id))).id);
      await setStatus(invoice.id, 'ISSUED');
      expect((await setStatus(invoice.id, status)).status).toBe(200);
      return invoice;
    }

    it('only creates delivery notes from invoices with deposit or payment complete', async () => {
      const buyer = await customer();
      const draft = await invoiceFor((await quoteFor(buyer.id, [(await product('Delivery Draft')).id])).id);
      const body = (invoice: Invoice) => ({ ...details, invoiceId: invoice.id, invoiceItemIds: invoice.items.map((item) => item.id) });
      expect((await request('/deliveries', 'POST', body(draft))).status).toBe(409);
      await setStatus(draft.id, 'ISSUED');
      expect((await request('/deliveries', 'POST', body(draft))).status).toBe(409);
      const paid = await deliverable(['Delivery Paid'], 'PAYMENT_COMPLETE');
      const created = await request('/deliveries', 'POST', body(paid));
      expect(created.status).toBe(201);
      const note = await json<Note>(created);
      expect(note.deliveryNumber).toMatch(/^DN-\d{4}-\d{4}$/);
      expect(note.status).toBe('SCHEDULED');
      expect(note.items).toHaveLength(1);
    });

    it('splits an invoice across trips but never puts a line on two open delivery notes', async () => {
      const invoice = await deliverable(['Delivery Split A', 'Delivery Split B'], 'DEPOSIT_COMPLETE');
      const [first, second] = invoice.items;
      const source = await json<{ balanceDue: number; lines: { deliveryId: string | null }[] }>(await request(`/deliveries/source/${invoice.id}`));
      expect(source.balanceDue).toBe(invoice.grandTotal);
      const trip1 = await json<Note>(await request('/deliveries', 'POST', { ...details, invoiceId: invoice.id, invoiceItemIds: [first.id], collectOnDelivery: 500 }));
      expect(trip1.collectOnDelivery).toBe(500);
      expect((await request('/deliveries', 'POST', { ...details, invoiceId: invoice.id, invoiceItemIds: [first.id, second.id] })).status).toBe(409);
      const other = await deliverable(['Delivery Other Invoice'], 'PAYMENT_COMPLETE');
      expect((await request('/deliveries', 'POST', { ...details, invoiceId: invoice.id, invoiceItemIds: [other.items[0].id] })).status).toBe(422);
      expect((await request('/deliveries', 'POST', { ...details, invoiceId: invoice.id, invoiceItemIds: [second.id] })).status).toBe(201);
      // Cancelling frees the line for a new note.
      expect((await request(`/deliveries/${trip1.id}/status`, 'POST', { status: 'CANCELLED' })).status).toBe(200);
      expect((await request(`/deliveries/${trip1.id}`, 'PATCH', details)).status).toBe(409);
      expect((await request('/deliveries', 'POST', { ...details, invoiceId: invoice.id, invoiceItemIds: [first.id] })).status).toBe(201);
      const listed = await json<{ id: string; status: string }[]>(await request(`/deliveries?invoiceId=${invoice.id}`));
      expect(listed).toHaveLength(3);
      expect(listed.filter((row) => row.status === 'CANCELLED')).toHaveLength(1);
    });

    it('records who received the delivery and blocks cancelling or deleting its invoice', async () => {
      const invoice = await deliverable(['Delivery Done'], 'DEPOSIT_COMPLETE');
      const note = await json<Note>(await request('/deliveries', 'POST', { ...details, invoiceId: invoice.id, invoiceItemIds: [invoice.items[0].id] }));
      expect((await setStatus(invoice.id, 'CANCELLED')).status).toBe(409);
      expect((await request(`/invoices/${invoice.id}`, 'DELETE')).status).toBe(409);
      const edited = await request(`/deliveries/${note.id}`, 'PATCH', { ...details, deliveryDate: '2026-12-06', mapUrl: 'javascript:alert(1)' });
      expect(edited.status).toBeGreaterThanOrEqual(400);
      expect((await request(`/deliveries/${note.id}`, 'PATCH', { ...details, deliveryDate: '2026-12-06' })).status).toBe(200);
      expect((await request(`/deliveries/${note.id}/status`, 'POST', { status: 'OUT_FOR_DELIVERY' })).status).toBe(200);
      expect((await request(`/deliveries/${note.id}/status`, 'POST', { status: 'DELIVERED' })).status).toBe(422);
      const done = await json<Note>(await request(`/deliveries/${note.id}/status`, 'POST', { status: 'DELIVERED', receivedBy: 'Khun B', completionNotes: 'Installed' }));
      expect(done).toMatchObject({ status: 'DELIVERED', receivedBy: 'Khun B', invoiceStatus: 'DEPOSIT_COMPLETE' });
      expect(done.deliveredAt).toBeTruthy();
      expect((await request(`/deliveries/${note.id}/status`, 'POST', { status: 'CANCELLED' })).status).toBe(409);
      const productDetail = await json<{ activities: { action: string }[] }>(await request(`/products/${invoice.items[0].productId}`));
      expect(productDetail.activities.map((a) => a.action)).toContain('delivered');
      // Payment can still be recorded after delivery.
      expect((await setStatus(invoice.id, 'PAYMENT_COMPLETE')).status).toBe(200);
    });

    it('keeps proof-of-delivery photos on a delivery note and removes their files with it', async () => {
      const invoice = await deliverable(['Delivery Photos'], 'DEPOSIT_COMPLETE');
      const note = await json<Note>(await request('/deliveries', 'POST', { ...details, invoiceId: invoice.id, invoiceItemIds: [invoice.items[0].id] }));
      const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
      const upload = (bytes: Uint8Array<ArrayBuffer>, name: string, type: string) => {
        const form = new FormData();
        form.append('file', new Blob([bytes], { type }), name);
        return mf.dispatchFetch(`http://localhost/api/deliveries/${note.id}/photos`, { method: 'POST', body: form });
      };
      // The bytes decide, not the declared type; PDFs are not photos.
      expect((await upload(new TextEncoder().encode('%PDF-1.7 test'), 'a.jpg', 'image/jpeg')).status).toBe(422);
      const photos: { id: string }[] = [];
      for (let index = 0; index < 10; index++) {
        const response = await upload(jpeg, `proof-${index}.jpg`, 'image/jpeg');
        expect(response.status).toBe(201);
        photos.push((await response.json()) as { id: string });
      }
      expect((await upload(jpeg, 'eleventh.jpg', 'image/jpeg')).status).toBe(409);
      const view = await mf.dispatchFetch(`http://localhost/api/deliveries/${note.id}/photos/${photos[0].id}`);
      expect(view.headers.get('content-type')).toBe('image/jpeg');
      expect(new Uint8Array(await view.arrayBuffer())).toEqual(jpeg);
      const bucket = await mf.getR2Bucket('PRODUCT_IMAGES');
      const key = (photoId: string) => `deliveries/${note.id}/photos/${photoId}`;
      expect((await request(`/deliveries/${note.id}/photos/${photos[0].id}`, 'DELETE')).status).toBe(200);
      expect(await bucket.head(key(photos[0].id))).toBeNull();
      expect((await json<{ photos: unknown[] }>(await request(`/deliveries/${note.id}`))).photos).toHaveLength(9);
      await request(`/deliveries/${note.id}/status`, 'POST', { status: 'CANCELLED' });
      expect((await upload(jpeg, 'late.jpg', 'image/jpeg')).status).toBe(409);
      expect((await request(`/invoices/${invoice.id}`, 'DELETE')).status).toBe(200);
      expect(await bucket.head(key(photos[1].id))).toBeNull();
    });

    it('deletes an invoice whose only delivery note was cancelled', async () => {
      const invoice = await deliverable(['Delivery Cancelled Then Delete'], 'DEPOSIT_COMPLETE');
      const note = await json<Note>(await request('/deliveries', 'POST', { ...details, invoiceId: invoice.id, invoiceItemIds: [invoice.items[0].id] }));
      await request(`/deliveries/${note.id}/status`, 'POST', { status: 'CANCELLED' });
      expect((await request(`/invoices/${invoice.id}`, 'DELETE')).status).toBe(200);
      expect((await request(`/deliveries/${note.id}`)).status).toBe(404);
    });
  });

  it('does not invoice cancelled quotations', async () => {
    const buyer = await customer();
    const item = await product('Invoice Cancelled Quote');
    const quote = await quoteFor(buyer.id, [item.id]);
    await request(`/quotations/${quote.id}/status`, 'POST', { status: 'CANCELLED' });
    expect((await request('/invoices', 'POST', { quotationId: quote.id })).status).toBe(409);
  });
});
describe('header notifications', () => {
  it('lists unread team chat for the signed-in person, flags mentions, and marks all read', async () => {
    const db = await mf.getD1Database('DB');
    await request('/notifications/read-all', 'POST');
    const empty = await json<{ counts: { teamChat: number }; items: unknown[] }>(await request('/notifications'));
    expect(empty.counts.teamChat).toBe(0);
    const now = new Date().toISOString();
    await db.batch([
      db.prepare("INSERT INTO chat_messages(request_id,sender_email,body,mentions,created_at) VALUES('n1','second@example.test','Stock check please','[]',?)").bind(now),
      db.prepare("INSERT INTO chat_messages(request_id,sender_email,body,mentions,created_at) VALUES('n2','second@example.test','@tester can you call the buyer?',?,?)").bind(JSON.stringify([{ email: 'tester@example.test', token: '@tester' }]), now),
      db.prepare("INSERT INTO chat_messages(request_id,sender_email,body,mentions,created_at) VALUES('n3','tester@example.test','My own message','[]',?)").bind(now),
    ]);
    const unread = await json<{ counts: { teamChat: number }; items: { type: string; body: string; mention?: boolean; link: string }[] }>(await request('/notifications'));
    expect(unread.counts.teamChat).toBe(2);
    const chat = unread.items.filter((item) => item.type === 'team_chat');
    expect(chat.map((item) => item.body)).toEqual(['@tester can you call the buyer?', 'Stock check please']);
    expect(chat[0].mention).toBe(true);
    expect(chat[1].mention).toBe(false);
    expect(chat[0].link).toBe('/chat');
    expect((await request('/notifications/read-all', 'POST')).status).toBe(200);
    const after = await json<{ counts: { teamChat: number; email: number } }>(await request('/notifications'));
    expect(after.counts.teamChat).toBe(0);
    expect(after.counts.email).toBe(0);
  });
});
describe('AI response validation', () => {
  const valid = {
    descriptionTh: 'อุปกรณ์ฟิตเนส',
    descriptionEn: 'Fitness equipment',
    shortDescription: 'Used equipment',
    facebookCaption: 'อุปกรณ์พร้อมขาย',
    priceRating: 8.5,
    designRating: 7,
    qualityPerformanceRating: 9,
    features: ['ปรับระดับแรงต้านได้'],
    strengths: ['แบรนด์เป็นที่รู้จัก'],
    weaknesses: ['ยังไม่มีข้อมูลการรับประกัน'],
    analysisSources: [
      { title: 'Manufacturer manual', url: 'https://example.com/manual' },
    ],
    ratingReasons: {
      price: 'มีราคาอ้างอิงจากแหล่งข้อมูล',
      design: 'มีข้อมูลการออกแบบจากคู่มือ',
      qualityPerformance: 'มีข้อมูลสมรรถนะจากคู่มือ',
    },
  };
  it('accepts valid structured JSON and fenced JSON', () => {
    expect(parseDescriptions(JSON.stringify(valid))).toEqual(valid);
    expect(
      parseDescriptions('```json\n' + JSON.stringify(valid) + '\n```'),
    ).toEqual(valid);
  });
  it('rejects incomplete, malformed and extra-field responses', () => {
    expect(() => parseDescriptions('{bad')).toThrow();
    expect(() =>
      parseDescriptions('{"descriptionEn":"Only English"}'),
    ).toThrow();
    expect(() =>
      parseDescriptions(JSON.stringify({ ...valid, secret: 'unwanted' })),
    ).toThrow();
    expect(() =>
      parseDescriptions(JSON.stringify({ ...valid, priceRating: 11 })),
    ).toThrow();
  });
});

describe('Salesperson profiles', () => {
  it('persists Thai profiles, retains email identity and LINE mapping, and records the editor', async () => {
    const before = await json<{ email: string; firstName: string }[]>(
      await request('/salespeople'),
    );
    expect(before.map((s) => s.email)).toContain('second@example.test');
    const db = await mf.getD1Database('DB');
    await db
      .prepare(
        'INSERT INTO line_accounts(email,line_user_id,enabled,linked_at) VALUES(?,?,1,?)',
      )
      .bind(
        'second@example.test',
        'U' + 'a'.repeat(32),
        new Date().toISOString(),
      )
      .run();
    const c = await customer();
    const created = await request('/leads', 'POST', {
      customerId: c.id,
      title: 'Assigned lead',
      assignedTo: 'second@example.test',
    });
    expect(created.status).toBe(201);
    const lead = await json<{ id: string }>(created);
    const r = await request('/salespeople/second%40example.test', 'PUT', {
      firstName: '  วรดา  ',
      lastName: 'ทดสอบ',
      phone: '0812345678',
    });
    expect(r.status).toBe(200);
    const after = await json<
      {
        email: string;
        firstName: string;
        lastName: string;
        phone: string;
        lineReady: boolean;
      }[]
    >(await request('/salespeople'));
    expect(after.find((s) => s.email === 'second@example.test')).toMatchObject({
      firstName: 'วรดา',
      lastName: 'ทดสอบ',
      phone: '0812345678',
      lineReady: true,
    });
    expect(
      await db
        .prepare('SELECT assigned_to FROM leads WHERE id=?')
        .bind(lead.id)
        .first('assigned_to'),
    ).toBe('second@example.test');
    expect(
      await db
        .prepare(
          "SELECT user_email FROM activities WHERE entity_type='salesperson' AND entity_id='second@example.test'",
        )
        .first('user_email'),
    ).toBe('tester@example.test');
    const legacy = await json<{ email: string; firstName: string }[]>(
      await request('/line/salespeople'),
    );
    expect(
      legacy.find((s) => s.email === 'second@example.test')?.firstName,
    ).toBe('วรดา');
  });
  it('rejects blank or excessive names, unknown fields and accounts without access', async () => {
    for (const body of [
      { firstName: ' ', lastName: 'Valid' },
      { firstName: 'x'.repeat(101), lastName: 'Valid' },
      { firstName: 'Valid', lastName: 'Name', email: 'new@example.test' },
    ]) {
      expect(
        (await request('/salespeople/tester%40example.test', 'PUT', body))
          .status,
      ).toBe(422);
    }
    expect(
      (
        await request('/salespeople/outsider%40example.test', 'PUT', {
          firstName: 'Not',
          lastName: 'Allowed',
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await request(
          '/salespeople/tester%40example.test',
          'PUT',
          { firstName: 'Valid', lastName: 'Name' },
          { Origin: 'https://other.test' },
        )
      ).status,
    ).toBe(403);
    const db = await mf.getD1Database('DB');
    expect(
      await db
        .prepare(
          "SELECT email FROM salespeople WHERE email='outsider@example.test'",
        )
        .first(),
    ).toBeNull();
  });
});

describe('Private shared team chat', () => {
  it('keeps AI inventory search history private to the authenticated user', async () => {
    const db = await mf.getD1Database('DB');
    const p = await product('Private assistant equipment');
    await db.batch([
      db
        .prepare(
          "INSERT INTO assistant_messages(user_email,role,body,product_ids,created_at) VALUES(?,'assistant',?,?,?)",
        )
        .bind(
          'tester@example.test',
          'Your private result',
          JSON.stringify([p.id]),
          new Date().toISOString(),
        ),
      db
        .prepare(
          "INSERT INTO assistant_messages(user_email,role,body,product_ids,created_at) VALUES(?,'assistant',?,?,?)",
        )
        .bind(
          'second@example.test',
          'Another user private result',
          JSON.stringify([p.id]),
          new Date().toISOString(),
        ),
    ]);
    const history = await json<{
      messages: { body: string; products: { id: string }[] }[];
    }>(await request('/chat/assistant'));
    expect(history.messages).toHaveLength(1);
    expect(history.messages[0]).toMatchObject({
      body: 'Your private result',
      products: [{ id: p.id }],
    });
  });
  it('broadcasts persisted messages over an authenticated WebSocket', async () => {
    expect((await request('/chat/socket')).status).toBe(426);
    const response = await request('/chat/socket', 'GET', undefined, {
      Upgrade: 'websocket',
    });
    expect(response.status).toBe(101);
    const socket = response.webSocket;
    expect(socket).not.toBeNull();
    socket!.accept();
    const receivedPresence = new Promise<{
      type: string;
      users: { email: string; name: string }[];
    }>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error('Timed out waiting for chat presence')),
        2_000,
      );
      socket!.addEventListener('message', (event) => {
        const data = JSON.parse(String(event.data));
        if (data.type === 'chat.presence') {
          clearTimeout(timeout);
          resolve(data);
        }
      });
    });
    const received = new Promise<{ type: string; message: ChatMessage }>(
      (resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error('Timed out waiting for chat broadcast')),
          2_000,
        );
        socket!.addEventListener('message', (event) => {
          const data = JSON.parse(String(event.data));
          if (data.type === 'chat.message') {
            clearTimeout(timeout);
            resolve(data);
          }
        });
      },
    );
    const receivedRead = new Promise<{
      type: string;
      readerEmail: string;
      lastReadMessageId: number;
    }>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error('Timed out waiting for chat read receipt')),
        2_000,
      );
      socket!.addEventListener('message', (event) => {
        const data = JSON.parse(String(event.data));
        if (data.type === 'chat.read') {
          clearTimeout(timeout);
          resolve(data);
        }
      });
    });
    const receivedReaction = new Promise<{
      type: string;
      messageId: number;
      reactions: { emoji: string; count: number; reactedByMe: boolean }[];
    }>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error('Timed out waiting for chat reaction update')),
        2_000,
      );
      socket!.addEventListener('message', (event) => {
        const data = JSON.parse(String(event.data));
        if (data.type === 'chat.reaction') {
          clearTimeout(timeout);
          resolve(data);
        }
      });
    });
    await expect(receivedPresence).resolves.toMatchObject({
      type: 'chat.presence',
      users: [{ email: 'tester@example.test', name: 'tester@example.test' }],
    });
    const sent = await json<ChatMessage>(
      await request('/chat', 'POST', {
        requestId: crypto.randomUUID(),
        body: 'Real-time message',
      }),
    );
    const event = await received;
    expect(event).toMatchObject({
      type: 'chat.message',
      message: { id: sent.id, body: 'Real-time message' },
    });
    await request('/chat/read', 'POST', { messageId: sent.id });
    await expect(receivedRead).resolves.toMatchObject({
      type: 'chat.read',
      readerEmail: 'tester@example.test',
      lastReadMessageId: sent.id,
    });
    const reaction = await json<{ reactions: { emoji: string; count: number; reactedByMe: boolean }[] }>(
      await request(`/chat/${sent.id}/reactions`, 'POST', { emoji: '🎉' }),
    );
    expect(reaction.reactions).toEqual([{ emoji: '🎉', count: 1, reactedByMe: true }]);
    await expect(receivedReaction).resolves.toMatchObject({
      type: 'chat.reaction',
      messageId: sent.id,
      reactions: [{ emoji: '🎉', count: 1, reactedByMe: true }],
    });
    socket!.close(1000, 'Test complete');
  });
  it('tracks chat read receipts monotonically and returns per-message reader counts', async () => {
    const older = await json<{ id: number }>(
      await request('/chat', 'POST', {
        requestId: crypto.randomUUID(),
        body: 'Older read receipt test message',
      }),
    );
    const sent = await json<{ id: number; senderEmail: string }>(
      await request('/chat', 'POST', {
        requestId: crypto.randomUUID(),
        body: 'Read receipt test message',
      }),
    );
    const db = await mf.getD1Database('DB');
    await db.prepare(
      'INSERT INTO chat_read_cursors(email,last_read_message_id,updated_at) VALUES(?,?,?)',
    ).bind('second@example.test', sent.id, new Date().toISOString()).run();

    const page = await json<{
      messages: { id: number; readCount: number }[];
      readCursors: { email: string; lastReadMessageId: number }[];
    }>(await request('/chat'));
    expect(page.messages.find((message) => message.id === sent.id)?.readCount).toBe(1);

    const marked = await request('/chat/read', 'POST', { messageId: sent.id });
    expect(marked.status).toBe(200);
    const cursor = await db.prepare(
      'SELECT last_read_message_id AS lastReadMessageId FROM chat_read_cursors WHERE email=?',
    ).bind('tester@example.test').first<{ lastReadMessageId: number }>();
    expect(cursor?.lastReadMessageId).toBe(sent.id);

    await request('/chat/read', 'POST', { messageId: older.id });
    const unchanged = await db.prepare(
      'SELECT last_read_message_id AS lastReadMessageId FROM chat_read_cursors WHERE email=?',
    ).bind('tester@example.test').first<{ lastReadMessageId: number }>();
    expect(unchanged?.lastReadMessageId).toBe(sent.id);
    expect((await request('/chat/read', 'POST', { messageId: 999999 })).status).toBe(404);
  });
  it('toggles persistent reactions and returns counts for the current user', async () => {
    const message = await json<{ id: number }>(
      await request('/chat', 'POST', {
        requestId: crypto.randomUUID(),
        body: 'Reaction test message',
      }),
    );
    const added = await json<{ reactions: { emoji: string; count: number; reactedByMe: boolean }[] }>(
      await request(`/chat/${message.id}/reactions`, 'POST', { emoji: '👍' }),
    );
    expect(added.reactions).toEqual([{ emoji: '👍', count: 1, reactedByMe: true }]);

    const db = await mf.getD1Database('DB');
    await db.prepare(
      'INSERT INTO chat_reactions(message_id,email,emoji,created_at) VALUES(?,?,?,?)',
    ).bind(message.id, 'second@example.test', '👍', new Date().toISOString()).run();
    const feed = await json<{ messages: { id: number; reactions: { emoji: string; count: number; reactedByMe: boolean }[] }[] }>(
      await request('/chat'),
    );
    expect(feed.messages.find((item) => item.id === message.id)?.reactions).toEqual([
      { emoji: '👍', count: 2, reactedByMe: true },
    ]);

    const removed = await json<{ reactions: { emoji: string; count: number; reactedByMe: boolean }[] }>(
      await request(`/chat/${message.id}/reactions`, 'POST', { emoji: '👍' }),
    );
    expect(removed.reactions).toEqual([{ emoji: '👍', count: 1, reactedByMe: false }]);
    expect((await request(`/chat/${message.id}/reactions`, 'POST', { emoji: '🚀' })).status).toBe(422);
    expect((await request('/chat/999999/reactions', 'POST', { emoji: '❤️' })).status).toBe(404);
  });
  it('stores authenticated messages and attached products, including attachment-only messages', async () => {
    const p = await product('Chat equipment');
    const sent = await request('/chat', 'POST', {
      requestId: crypto.randomUUID(),
      body: 'Hello team <script>alert(1)</script>',
      productIds: [p.id],
    });
    expect(sent.status).toBe(201);
    const m = await json<{
      id: number;
      senderEmail: string;
      body: string;
      products: { id: string; sku: string; purchaseCost?: number }[];
    }>(sent);
    expect(m.senderEmail).toBe('tester@example.test');
    expect(m.products[0].id).toBe(p.id);
    expect(m.products[0].purchaseCost).toBeUndefined();
    const feed = await json<{ messages: (typeof m)[] }>(await request('/chat'));
    expect(feed.messages.find((item) => item.id === m.id)?.body).toBe(m.body);
    expect(
      (
        await request('/chat', 'POST', {
          requestId: crypto.randomUUID(),
          productIds: [p.id],
        })
      ).status,
    ).toBe(201);
    const db = await mf.getD1Database('DB');
    await db
      .prepare('UPDATE products SET archived_at=? WHERE id=?')
      .bind(new Date().toISOString(), p.id)
      .run();
    const history = await json<{
      messages: { id: number; products: { archivedAt: string }[] }[];
    }>(await request('/chat'));
    expect(
      history.messages.find((item) => item.id === m.id)?.products[0].archivedAt,
    ).toBeTruthy();
    expect(
      (
        await request('/chat', 'POST', {
          requestId: crypto.randomUUID(),
          productIds: [p.id],
        })
      ).status,
    ).toBe(422);
  });
  it('deduplicates concurrent retries and rejects changed content for the same request', async () => {
    const payload = { requestId: crypto.randomUUID(), body: 'Send only once' };
    const replies = await Promise.all([
      request('/chat', 'POST', payload),
      request('/chat', 'POST', payload),
    ]);
    const a = await json<{ id: number }>(replies[0]),
      b = await json<{ id: number }>(replies[1]);
    expect(a.id).toBe(b.id);
    expect(
      (await request('/chat', 'POST', { ...payload, body: 'Different' }))
        .status,
    ).toBe(409);
    const db = await mf.getD1Database('DB');
    expect(
      await db
        .prepare(
          'SELECT count(*) AS count FROM chat_messages WHERE request_id=?',
        )
        .bind(payload.requestId)
        .first('count'),
    ).toBe(1);
  });
  it('rejects spoofed senders, invalid attachments, empty or excessive messages and cross-site writes', async () => {
    for (const payload of [
      { body: ' ' },
      { body: 'x'.repeat(2001) },
      { body: 'Hello', senderEmail: 'second@example.test' },
      { productIds: ['missing'] },
      { productIds: ['a', 'a'] },
      { productIds: ['a', 'b', 'c', 'd'] },
    ]) {
      expect(
        (
          await request('/chat', 'POST', {
            requestId: crypto.randomUUID(),
            ...payload,
          })
        ).status,
      ).toBe(422);
    }
    expect(
      (
        await request(
          '/chat',
          'POST',
          { requestId: crypto.randomUUID(), body: 'Blocked' },
          { Origin: 'https://other.test' },
        )
      ).status,
    ).toBe(403);
    const unauth = await mf.dispatchFetch('https://example.test/api/chat');
    expect(unauth.status).toBe(401);
  });
  it('paginates a shared conversation without missing or duplicating teammate messages', async () => {
    const db = await mf.getD1Database('DB');
    await db.batch(
      Array.from({ length: 55 }, (_, i) =>
        db
          .prepare(
            'INSERT INTO chat_messages(request_id,sender_email,body,created_at) VALUES(?,?,?,?)',
          )
          .bind(
            crypto.randomUUID(),
            'second@example.test',
            `Team message ${i}`,
            new Date().toISOString(),
          ),
      ),
    );
    type Page = {
      messages: { id: number; senderEmail: string; senderName: string }[];
      hasMore: boolean;
    };
    const latest = await json<Page>(await request('/chat'));
    expect(latest.messages).toHaveLength(50);
    expect(latest.hasMore).toBe(true);
    expect(latest.messages.at(-1)?.senderEmail).toBe('second@example.test');
    expect(latest.messages.at(-1)?.senderName).toBe('วรดา ทดสอบ');
    const older = await json<Page>(
      await request(`/chat?before=${latest.messages[0].id}`),
    );
    expect(older.messages.every((m) => m.id < latest.messages[0].id)).toBe(
      true,
    );
    const after = await json<Page>(
      await request(`/chat?after=${latest.messages[0].id}`),
    );
    expect(after.messages.map((m) => m.id)).toEqual(
      latest.messages.slice(1).map((m) => m.id),
    );
    expect((await request('/chat?after=-1')).status).toBe(422);
    expect((await request('/chat?after=0&before=1')).status).toBe(422);
  });
  it('stores validated mentions and loads a focused message window for notification links', async () => {
    const db = await mf.getD1Database('DB');
    await db.batch([
      db.prepare("INSERT INTO salespeople(email,first_name,last_name,updated_at) VALUES('second@example.test','Second','Teammate',?) ON CONFLICT(email) DO UPDATE SET first_name=excluded.first_name,last_name=excluded.last_name,updated_at=excluded.updated_at")
        .bind(new Date().toISOString()),
      db.prepare("INSERT INTO line_accounts(email,line_user_id,enabled,linked_at) VALUES('second@example.test','U' || ?,1,?) ON CONFLICT(email) DO UPDATE SET line_user_id=excluded.line_user_id,enabled=1,linked_at=excluded.linked_at")
        .bind('2'.repeat(32), new Date().toISOString()),
    ]);
    const body = 'Can you review this? @Second Teammate';
    const sent = await request('/chat', 'POST', {
      requestId: crypto.randomUUID(),
      body,
      mentions: [{ email: 'second@example.test', token: '@Second Teammate' }],
    });
    expect(sent.status).toBe(201);
    const message = await json<ChatMessage>(sent);
    expect(message.mentions).toEqual([
      { email: 'second@example.test', token: '@Second Teammate' },
    ]);
    const queue = await db.prepare(
      'SELECT email,status FROM chat_mention_notifications WHERE message_id=?',
    ).bind(message.id).first<{ email: string; status: string }>();
    expect(queue).toBeNull();
    const focused = await json<{ messages: ChatMessage[]; hasMore: boolean }>(
      await request(`/chat?around=${message.id}`),
    );
    expect(focused.messages.some((item) => item.id === message.id)).toBe(true);
    expect(focused.messages.find((item) => item.id === message.id)?.mentions).toEqual(message.mentions);
    expect(focused.hasMore).toBe(true);
    expect((await request(`/chat?around=${message.id}&before=${message.id}`)).status).toBe(422);
  });
  it('does not allow mentioning an email outside the workspace', async () => {
    const response = await request('/chat', 'POST', {
      requestId: crypto.randomUUID(),
      body: 'Hello @outsider',
      mentions: [{ email: 'outsider@example.test', token: '@outsider' }],
    });
    expect(response.status).toBe(422);
  });
});

describe('lead source and lost reason', () => {
  type LeadRow = { id: string; status: string; source: string; lostReason: string; lostNote: string };
  it('records where a lead came from and requires a reason when it is lost', async () => {
    const buyer = await customer();
    const base = { customerId: buyer.id, title: 'Source test', estimatedValue: 50000 };
    expect((await request('/leads', 'POST', { ...base, source: 'CARRIER_PIGEON' })).status).toBeGreaterThanOrEqual(400);
    const created = await request('/leads', 'POST', { ...base, source: 'LINE' });
    expect(created.status).toBe(201);
    const lead = await json<LeadRow>(created);
    expect(lead.source).toBe('LINE');
    expect(lead.lostReason).toBe('');

    expect((await request('/leads', 'POST', { ...base, status: 'LOST' })).status).toBe(422);
    const lostOnCreate = await json<LeadRow>(await request('/leads', 'POST', { ...base, status: 'LOST', lostReason: 'NO_BUDGET' }));
    expect(lostOnCreate.lostReason).toBe('NO_BUDGET');
    // A reason sent for an open lead is not kept.
    const open = await json<LeadRow>(await request('/leads', 'POST', { ...base, lostReason: 'PRICE', lostNote: 'x' }));
    expect(open.lostReason).toBe('');
    expect(open.lostNote).toBe('');

    expect((await request(`/leads/${lead.id}`, 'PATCH', { status: 'LOST' })).status).toBe(422);
    const lost = await request(`/leads/${lead.id}`, 'PATCH', { status: 'LOST', lostReason: 'COMPETITOR', lostNote: 'Cheaper elsewhere' });
    expect(lost.status).toBe(200);
    expect(await json<LeadRow>(lost)).toMatchObject({ status: 'LOST', lostReason: 'COMPETITOR', lostNote: 'Cheaper elsewhere', source: 'LINE' });
    const detail = await json<{ activities: { description: string }[] }>(await request(`/leads/${lead.id}`));
    expect(detail.activities.map((a) => a.description)).toContain('Lead moved to LOST (COMPETITOR)');
    // Editing other fields of a lost lead keeps its reason.
    expect(await json<LeadRow>(await request(`/leads/${lead.id}`, 'PATCH', { notes: 'later' }))).toMatchObject({ lostReason: 'COMPETITOR' });
    expect((await request(`/leads/${lead.id}`, 'PATCH', { lostReason: '' })).status).toBe(422);

    const dashboard = await json<{ leadSources: { sources: { source: string; leads: number; lost: number }[]; lostReasons: { reason: string; count: number }[] } }>(await request('/dashboard'));
    const line = dashboard.leadSources.sources.find((row) => row.source === 'LINE');
    expect(line?.leads).toBeGreaterThanOrEqual(1);
    expect(line?.lost).toBeGreaterThanOrEqual(1);
    expect(dashboard.leadSources.lostReasons.find((row) => row.reason === 'COMPETITOR')?.count).toBeGreaterThanOrEqual(1);

    const reopened = await json<LeadRow>(await request(`/leads/${lead.id}`, 'PATCH', { status: 'CONTACTED' }));
    expect(reopened).toMatchObject({ status: 'CONTACTED', lostReason: '', lostNote: '' });
  });
});

describe('Instagram leads', () => {
  type Captured = { leadId: string; existing: boolean };
  it('creates the customer and lead from a username and does not duplicate an open lead', async () => {
    const created = await request('/leads/instagram', 'POST', { instagram: 'https://www.instagram.com/Gym.Owner_1/?hl=th' });
    expect(created.status).toBe(201);
    const first = await json<Captured>(created);
    const detail = await json<{ lead: { source: string; title: string; status: string }; customer: { id: string; name: string; instagram: string } }>(await request(`/leads/${first.leadId}`));
    expect(detail.lead).toMatchObject({ source: 'INSTAGRAM', title: 'IG @gym.owner_1', status: 'NEW' });
    expect(detail.customer).toMatchObject({ name: '@gym.owner_1', instagram: 'gym.owner_1' });

    const again = await json<Captured>(await request('/leads/instagram', 'POST', { instagram: '@GYM.OWNER_1' }));
    expect(again).toEqual({ leadId: first.leadId, existing: true });

    // Once that lead is closed, a new enquiry reuses the same customer.
    await request(`/leads/${first.leadId}`, 'PATCH', { status: 'LOST', lostReason: 'TIMING' });
    const next = await json<Captured>(await request('/leads/instagram', 'POST', { instagram: 'gym.owner_1' }));
    expect(next.existing).toBe(false);
    const nextDetail = await json<{ customer: { id: string } }>(await request(`/leads/${next.leadId}`));
    expect(nextDetail.customer.id).toBe(detail.customer.id);
  });
  it('rejects an invalid username and keeps the handle on customer edits', async () => {
    expect((await request('/leads/instagram', 'POST', { instagram: '@' })).status).toBe(422);
    expect((await request('/leads/instagram', 'POST', { instagram: 'two words' })).status).toBe(422);
    const buyer = await customer();
    await request(`/customers/${buyer.id}`, 'PATCH', { instagram: '@Buyer.Gym' });
    const edited = await json<{ instagram: string }>(await request(`/customers/${buyer.id}`, 'PATCH', { notes: 'later' }));
    expect(edited.instagram).toBe('buyer.gym');
  });
});

describe('gym space designer layouts', () => {
  type Floor = { id: string; name: string; roomW: number; roomD: number; items: { id: string; x: number }[] };
  type Layout = { id: string; name: string; customer: string; clearance: number; floors: Floor[]; version: number; createdBy: string; updatedBy: string };
  const treadmill = { id: 'm1', type: 'Treadmills', label: 'Treadmill', x: 0, y: 0, w: 90, d: 210 };
  const ground = { id: 'f1', name: 'Ground', roomW: 400, roomD: 500, items: [treadmill] };
  it('shares multi-floor designs with the team and blocks saves made from an old version', async () => {
    const created = await request('/space-layouts', 'POST', { name: ' Gym A ', customer: 'Fit Co', clearance: 60, floors: [ground, { id: 'f2', name: 'Mezzanine', roomW: 300, roomD: 300, items: [treadmill] }] });
    expect(created.status).toBe(201);
    const layout = await json<Layout>(created);
    expect(layout).toMatchObject({ name: 'Gym A', customer: 'Fit Co', version: 1, createdBy: 'tester@example.test' });
    expect(layout.floors.map((floor) => floor.name)).toEqual(['Ground', 'Mezzanine']);
    expect((await json<Layout[]>(await request('/space-layouts'))).some((entry) => entry.id === layout.id)).toBe(true);
    expect(await json<Layout>(await request(`/space-layouts/${layout.id}`))).toMatchObject({ id: layout.id, floors: [{ id: 'f1' }, { id: 'f2' }] });
    const projectPath = `/space-layouts/${layout.id}/project`;
    const step = { stage: "survey", version: 0, status: "done", owner: "Team", due: "2026-12-01", note: "OK" };
    expect((await request(projectPath, "PUT", { ...step, stage: "other" })).status).toBe(422);
    expect(await json(await request(projectPath, "PUT", step))).toMatchObject({ version: 1, projectVersion: 1, project: { survey: { status: "done" } } });
    expect((await request(projectPath, "PUT", step)).status).toBe(409);

    const base = { name: 'Gym A', customer: 'Fit Co', clearance: 30 };
    const saved = await request(`/space-layouts/${layout.id}`, 'PUT', { ...base, floors: [{ ...ground, roomW: 600, items: [{ ...treadmill, x: 120 }] }], version: 1 });
    expect(saved.status).toBe(200);
    expect(await json<Layout>(saved)).toMatchObject({ clearance: 30, version: 2, floors: [{ roomW: 600, items: [{ id: 'm1', x: 120 }] }] });

    // A teammate still on version 1 cannot overwrite version 2.
    const stale = await request(`/space-layouts/${layout.id}`, 'PUT', { ...base, floors: [ground], version: 1 });
    expect(stale.status).toBe(409);
    const conflict = await json<{ error: { code: string }; layout: Layout }>(stale);
    expect(conflict.error.code).toBe('LAYOUT_CHANGED');
    expect(conflict.layout).toMatchObject({ version: 2, floors: [{ items: [{ x: 120 }] }] });

    // The budget and chosen products are saved; a save without a budget (an older open page) keeps it.
    const priced = { ...base, floors: [{ ...ground, items: [{ ...treadmill, productId: 'p1', productLocked: true }] }] };
    expect(await json(await request(`/space-layouts/${layout.id}`, 'PUT', { ...priced, budget: 1500000.5, version: 2 }))).toMatchObject({ budget: 1500000.5, floors: [{ items: [{ productId: 'p1', productLocked: true }] }] });
    expect(await json(await request(`/space-layouts/${layout.id}`, 'PUT', { ...priced, version: 3 }))).toMatchObject({ budget: 1500000.5 });
    expect(await json(await request(`/space-layouts/${layout.id}`, 'PUT', { ...priced, budget: null, version: 4 }))).toMatchObject({ budget: null });

    expect((await request(`/space-layouts/${layout.id}`, 'DELETE')).status).toBe(200);
    expect((await request(`/space-layouts/${layout.id}`, 'DELETE')).status).toBe(404);
    expect((await request(`/space-layouts/${layout.id}`)).status).toBe(404);
    expect((await request(`/space-layouts/${layout.id}`, 'PUT', { ...base, floors: [ground], version: 2 })).status).toBe(404);
  });

  it('rejects floors, rooms, machines and fields outside the limits', async () => {
    const valid = { name: 'Limits', clearance: 60, floors: [{ ...ground, items: [] }] };
    const floor = (patch: Record<string, unknown>) => ({ ...valid, floors: [{ ...ground, ...patch }] });
    for (const body of [
      { ...valid, name: '  ' },
      { ...valid, floors: [] },
      { ...valid, budget: -1 },
      { ...valid, budget: 10.005 },
      { ...valid, floors: Array.from({ length: 21 }, (_, i) => ({ ...ground, id: `f${i}` })) },
      { ...valid, floors: [ground, ground] },
      { ...valid, clearance: 500 },
      floor({ name: ' ' }),
      floor({ roomW: 50 }),
      floor({ roomD: 6100 }),
      floor({ roomW: 400.5 }),
      floor({ items: [{ ...treadmill, w: 5 }] }),
      floor({ items: [{ ...treadmill, x: -10 }] }),
      floor({ items: [{ ...treadmill, extra: true }] }),
      floor({ items: [treadmill, treadmill] }),
      { ...valid, owner: 'someone' },
      { name: 'Old shape', roomW: 400, roomD: 500, clearance: 60, items: [] },
    ])
      expect((await request('/space-layouts', 'POST', body)).status).toBe(422);
  });

  it('migration 0052 turns a single-floor layout into "Floor 1"', async () => {
    const legacy = await new Miniflare(convertV4MiniflareOptions({ modules: true, script: 'export default { fetch() { return new Response(); } }', compatibilityDate: '2026-10-09', d1Databases: { DB: 'legacy-floors' } }));
    try {
      const db = await legacy.getD1Database('DB');
      const run = (file: string) => db.exec(readFileSync(`drizzle/migrations/${file}`, 'utf8').replace(/^--.*$/gm, '').replace(/\n/g, ' '));
      await run('0051_space_layouts.sql');
      await db.prepare("INSERT INTO space_layouts(id,name,customer_name,room_width_cm,room_depth_cm,clearance_cm,items,version,created_by,updated_by,created_at,updated_at) VALUES('L1','Old','Cust',600,800,30,?,4,'a@x.test','b@x.test','2026-12-01T00:00:00Z','2026-12-01T01:00:00Z')")
        .bind(JSON.stringify([treadmill])).run();
      await run('0052_space_layout_floors.sql');
      const row = await db.prepare('SELECT * FROM space_layouts').first<Record<string, unknown>>();
      expect(row).toMatchObject({ id: 'L1', name: 'Old', customer_name: 'Cust', clearance_cm: 30, version: 4, updated_by: 'b@x.test' });
      expect(JSON.parse(row!.floors as string)).toEqual([{ id: 'floor-1', name: 'Floor 1', roomW: 600, roomD: 800, items: [treadmill] }]);
    } finally {
      await legacy.dispose();
    }
  });
});

describe('bank accounts', () => {
  type Account = {
    id: string;
    bankName: string;
    accountName: string;
    accountNumber: string;
    isDefault: boolean;
    active: boolean;
    usageCount: number;
  };
  const accountBody = (name: string, extra: Record<string, unknown> = {}) => ({
    bankName: 'KBank',
    accountName: name,
    accountNameEn: `${name} EN`,
    accountNumber: '123-4-56789-0',
    ...extra,
  });
  const createAccount = async (name: string, extra: Record<string, unknown> = {}) => {
    const response = await request('/bank-accounts', 'POST', accountBody(name, extra));
    expect(response.status).toBe(201);
    return json<Account>(response);
  };
  async function quote(customerId: string, productId: string, extra: Record<string, unknown> = {}) {
    const response = await request('/quotations', 'POST', {
      customerId,
      issueDate: '2026-12-16',
      validUntil: '2027-01-16',
      currency: 'THB',
      items: [
        { productId, imageId: null, displayName: 'Bank item', description: '', quantity: 1, unitPrice: 1000, discount: 0 },
      ],
      discount: 0,
      deliveryFee: 0,
      installationFee: 0,
      otherCharges: 0,
      vatEnabled: false,
      vatRate: 7,
      taxMode: 'EXCLUSIVE',
      paymentTerms: '',
      deliveryTerms: '',
      warrantyTerms: '',
      notes: '',
      ...extra,
    });
    expect(response.status).toBe(201);
    return json<Quotation>(response);
  }

  it('keeps one default account and protects accounts that documents use', async () => {
    const db = await mf.getD1Database('DB');
    await db.prepare('UPDATE invoices SET bank_account_id=NULL').run();
    await db.prepare('UPDATE quotations SET bank_account_id=NULL').run();
    await db.prepare('DELETE FROM bank_accounts').run();
    const first = await createAccount('First');
    expect(first.isDefault).toBe(true);
    const second = await createAccount('Second');
    expect(second.isDefault).toBe(false);
    const third = await createAccount('Third', { isDefault: true });
    expect(third.isDefault).toBe(true);
    let list = await json<Account[]>(await request('/bank-accounts'));
    expect(list.filter((account) => account.isDefault).map((account) => account.id)).toEqual([third.id]);
    // The default account cannot be turned off, un-defaulted or deleted.
    const body = accountBody('Third');
    expect((await request(`/bank-accounts/${third.id}`, 'PATCH', { ...body, isDefault: true, active: false })).status).toBe(422);
    expect((await request(`/bank-accounts/${third.id}`, 'PATCH', { ...body, isDefault: false })).status).toBe(409);
    expect((await request(`/bank-accounts/${third.id}`, 'DELETE')).status).toBe(409);
    // Another account can be turned off and deleted while unused.
    expect((await request(`/bank-accounts/${second.id}`, 'PATCH', accountBody('Second', { active: false }))).status).toBe(200);
    expect((await request(`/bank-accounts/${second.id}`, 'DELETE')).status).toBe(200);
    list = await json<Account[]>(await request('/bank-accounts'));
    expect(list.map((account) => account.id)).not.toContain(second.id);
  });

  it('prints the chosen account on a quotation and locks it to the document', async () => {
    const db = await mf.getD1Database('DB');
    await db.prepare('UPDATE invoices SET bank_account_id=NULL').run();
    await db.prepare('UPDATE quotations SET bank_account_id=NULL').run();
    await db.prepare('DELETE FROM bank_accounts').run();
    const main = await createAccount('Main');
    const other = await createAccount('Other', { bankName: 'SCB', accountNumber: '999-9-99999-9' });
    const buyer = await customer();
    const item = await product('Bank Quote');
    const chosen = await quote(buyer.id, item.id, { showBankAccount: true, bankAccountId: other.id });
    expect(chosen.bankAccountId).toBe(other.id);
    expect(chosen.company.bankName).toBe('SCB');
    expect(chosen.company.bankDetails).toBe('Other');
    expect(chosen.company.bankAccountNumber).toBe('999-9-99999-9');
    // No choice stores the current default, so later default changes do not alter it.
    const defaulted = await quote(buyer.id, item.id, { showBankAccount: true });
    expect(defaulted.bankAccountId).toBe(main.id);
    const hidden = await quote(buyer.id, item.id, { showBankAccount: false, bankAccountId: other.id });
    expect(hidden.bankAccountId).toBeNull();
    expect((await request(`/bank-accounts/${other.id}`, 'PATCH', accountBody('Other', { isDefault: true }))).status).toBe(200);
    const reread = await json<Quotation>(await request(`/quotations/${defaulted.id}`));
    expect(reread.company.bankDetails).toBe('Main');
    // Unknown and turned-off accounts cannot be newly chosen; used ones cannot be deleted.
    const bad = await request('/quotations', 'POST', { ...chosen, showBankAccount: true, bankAccountId: 'missing', items: [{ productId: item.id, imageId: null, displayName: 'x', description: '', quantity: 1, unitPrice: 1, discount: 0 }] });
    expect(bad.status).toBe(422);
    expect((await request(`/bank-accounts/${main.id}`, 'PATCH', accountBody('Main', { active: false }))).status).toBe(200);
    expect((await request(`/bank-accounts/${main.id}`, 'DELETE')).status).toBe(409);
    const list = await json<Account[]>(await request('/bank-accounts'));
    expect(list.find((account) => account.id === main.id)?.usageCount).toBeGreaterThan(0);
    // A turned-off account still prints on documents that already use it.
    const old = await json<Quotation>(await request(`/quotations/${defaulted.id}`));
    expect(old.company.bankDetails).toBe('Main');
  });

  it('carries withholding tax from a quotation to its invoice and reduces the balance due', async () => {
    const buyer = await customer();
    const item = await product('Wht Quote');
    const withTax = await quote(buyer.id, item.id, { vatEnabled: true, vatRate: 7, whtEnabled: true, deliveryFee: 600, installationFee: 400 });
    expect(withTax.grandTotal).toBe(2140);
    expect(withTax.whtEnabled).toBe(true);
    expect(withTax.whtRate).toBe(3);
    expect(withTax.whtAmount).toBe(30);
    expect(withTax.netPayable).toBe(2110);
    const plain = await quote(buyer.id, item.id, { vatEnabled: true, vatRate: 7, deliveryFee: 600, installationFee: 400 });
    expect(plain.whtEnabled).toBe(false);
    expect(plain.whtAmount).toBe(0);
    expect(plain.netPayable).toBe(2140);
    const invoice = await json<Invoice>(await request('/invoices', 'POST', { quotationId: withTax.id }));
    expect(invoice.whtAmount).toBe(30);
    expect(invoice.netPayable).toBe(2110);
    expect((await request(`/invoices/${invoice.id}/status`, 'POST', { status: 'ISSUED' })).status).toBe(200);
    const listed = await json<{ id: string; total: number; balanceDue: number }[]>(await request('/invoices'));
    const row = listed.find((entry) => entry.id === invoice.id);
    expect(row?.total).toBe(2140);
    expect(row?.balanceDue).toBe(2110);
  });

  it('lets a draft invoice turn withholding tax on and off', async () => {
    const buyer = await customer();
    const item = await product('Wht Invoice');
    const created = await quote(buyer.id, item.id);
    const invoice = await json<Invoice>(await request('/invoices', 'POST', { quotationId: created.id }));
    expect(invoice.whtEnabled).toBe(false);
    const payload = (whtEnabled: boolean) => ({
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      items: invoice.items.map((line) => ({ id: line.id, displayName: line.productName, description: line.description, quantity: line.quantity, unitPrice: line.unitPrice, discount: line.discount })),
      discount: 0, deliveryFee: 1000, installationFee: 0, otherCharges: 0,
      vatEnabled: false, vatRate: 7, taxMode: 'EXCLUSIVE', depositAmount: 0,
      paymentTerms: '', paymentTermsEn: '', warrantyTerms: '', warrantyTermsEn: '', notes: '',
      whtEnabled,
    });
    const on = await json<Invoice>(await request(`/invoices/${invoice.id}`, 'PATCH', payload(true)));
    expect(on.whtAmount).toBe(30);
    expect(on.netPayable).toBe(1970);
    const off = await json<Invoice>(await request(`/invoices/${invoice.id}`, 'PATCH', payload(false)));
    expect(off.whtEnabled).toBe(false);
    expect(off.whtAmount).toBe(0);
    expect(off.netPayable).toBe(2000);
  });

  it('stores a SWIFT code in capitals and shows it on documents', async () => {
    const created = await createAccount('Swift', { swiftCode: ' kasi th bk ' });
    const list = await json<{ id: string; swiftCode: string }[]>(await request('/bank-accounts'));
    expect(list.find((account) => account.id === created.id)?.swiftCode).toBe('KASITHBK');
    expect((await request('/bank-accounts', 'POST', accountBody('Bad', { swiftCode: 'ABC' }))).status).toBe(422);
    const buyer = await customer();
    const item = await product('Swift Quote');
    const quoted = await quote(buyer.id, item.id, { showBankAccount: true, bankAccountId: created.id });
    expect(quoted.company.swiftCode).toBe('KASITHBK');
  });

  it('gives invoices the quotation account and lets a draft change it', async () => {
    const db = await mf.getD1Database('DB');
    await db.prepare('UPDATE invoices SET bank_account_id=NULL').run();
    await db.prepare('UPDATE quotations SET bank_account_id=NULL').run();
    await db.prepare('DELETE FROM bank_accounts').run();
    const main = await createAccount('Main');
    const other = await createAccount('Other');
    const buyer = await customer();
    const item = await product('Bank Invoice');
    const fromChoice = await quote(buyer.id, item.id, { showBankAccount: true, bankAccountId: other.id });
    const invoiceA = await json<Invoice>(await request('/invoices', 'POST', { quotationId: fromChoice.id }));
    expect(invoiceA.bankAccountId).toBe(other.id);
    expect(invoiceA.company.bankDetails).toBe('Other');
    const item2 = await product('Bank Invoice 2');
    const noBank = await quote(buyer.id, item2.id);
    const invoiceB = await json<Invoice>(await request('/invoices', 'POST', { quotationId: noBank.id }));
    expect(invoiceB.bankAccountId).toBe(main.id);
    const payload = {
      issueDate: invoiceB.issueDate,
      dueDate: invoiceB.dueDate,
      items: invoiceB.items.map((line) => ({ id: line.id, displayName: line.productName, description: line.description, quantity: line.quantity, unitPrice: line.unitPrice, discount: line.discount })),
      discount: 0,
      deliveryFee: 0,
      installationFee: 0,
      otherCharges: 0,
      vatEnabled: false,
      vatRate: 7,
      taxMode: 'EXCLUSIVE',
      depositAmount: 0,
      paymentTerms: '',
      paymentTermsEn: '',
      warrantyTerms: '',
      warrantyTermsEn: '',
      notes: '',
    };
    const edited = await request(`/invoices/${invoiceB.id}`, 'PATCH', { ...payload, bankAccountId: other.id });
    expect(edited.status).toBe(200);
    expect((await json<Invoice>(await request(`/invoices/${invoiceB.id}`))).company.bankDetails).toBe('Other');
    expect((await request(`/invoices/${invoiceB.id}`, 'PATCH', { ...payload, bankAccountId: 'missing' })).status).toBe(422);
  });
});

describe('commission notes', () => {
  type Note = {
    id: string;
    noteNumber: string;
    invoiceId: string;
    sale: number;
    profit: number;
    commission: number;
    edited: boolean;
    data: Record<string, unknown> & { lines: { sale: number; cost: number }[] };
  };
  async function paidInvoice(extra: Record<string, unknown> = {}) {
    const buyer = await customer();
    const item = await product('Commission Item');
    const quoted = await request('/quotations', 'POST', {
      customerId: buyer.id,
      issueDate: '2026-12-16',
      validUntil: '2027-01-16',
      currency: 'THB',
      items: [{ productId: item.id, imageId: null, displayName: 'Commission item', description: '', quantity: 1, unitPrice: 1000, discount: 0 }],
      discount: 50,
      deliveryFee: 200,
      installationFee: 0,
      otherCharges: 0,
      vatEnabled: true,
      vatRate: 7,
      taxMode: 'EXCLUSIVE',
      paymentTerms: '',
      deliveryTerms: '',
      warrantyTerms: '',
      notes: '',
      ...extra,
    });
    const quote = await json<Quotation>(quoted);
    const invoice = await json<Invoice>(await request('/invoices', 'POST', { quotationId: quote.id }));
    const status = (value: string) => request(`/invoices/${invoice.id}/status`, 'POST', { status: value });
    expect((await status('ISSUED')).status).toBe(200);
    const before = await json<Note[]>(await request('/commissions'));
    expect(before.some((note) => note.invoiceId === invoice.id)).toBe(false);
    expect((await status('PAYMENT_COMPLETE')).status).toBe(200);
    return invoice;
  }

  it('attaches up to 5 images to a commission note and rejects other files', async () => {
    const invoice = await paidInvoice();
    const notes = await json<{ id: string; invoiceId: string }[]>(await request('/commissions'));
    const noteId = notes.find((note) => note.invoiceId === invoice.id)!.id;
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
    const pdf = new TextEncoder().encode('%PDF-1.4 x') as Uint8Array<ArrayBuffer>;
    const upload = (bytes: Uint8Array<ArrayBuffer>, name: string) => {
      const form = new FormData();
      form.append('file', new Blob([bytes], { type: 'image/png' }), name);
      return mf.dispatchFetch(`http://localhost/api/commissions/${noteId}/images`, { method: 'POST', body: form });
    };
    expect((await upload(pdf, 'doc.png')).status).toBe(422);
    const first = await upload(png as Uint8Array<ArrayBuffer>, 'รูป 1.png');
    expect(first.status).toBe(201);
    const image = (await first.json()) as { id: string; mimeType: string };
    expect(image.mimeType).toBe('image/png');
    for (let i = 2; i <= 5; i += 1) expect((await upload(png as Uint8Array<ArrayBuffer>, `${i}.png`)).status).toBe(201);
    expect((await upload(png as Uint8Array<ArrayBuffer>, '6.png')).status).toBe(409);
    const note = await json<{ images: { id: string }[] }>(await request(`/commissions/${noteId}`));
    expect(note.images).toHaveLength(5);
    const view = await mf.dispatchFetch(`http://localhost/api/commissions/${noteId}/images/${image.id}`);
    expect(view.headers.get('Content-Type')).toBe('image/png');
    expect((await request(`/commissions/${noteId}/images/${image.id}`, 'DELETE')).status).toBe(200);
    expect((await mf.dispatchFetch(`http://localhost/api/commissions/${noteId}/images/${image.id}`)).status).toBe(404);
    expect((await upload(png as Uint8Array<ArrayBuffer>, 'again.png')).status).toBe(201);
    const bucket = await mf.getR2Bucket('PRODUCT_IMAGES');
    expect(await bucket.head(`commissions/${noteId}/images/${image.id}`)).toBeNull();
  });

  it('splits each note between salespeople by their share and freezes it once received', async () => {
    const invoice = await paidInvoice();
    type Shared = { id: string; invoiceId: string; commission: number; shares: { email: string; percent: number }[] };
    const team = await json<{ email: string }[]>(await request('/salespeople'));
    const email = team[0].email;
    const path = `/salespeople/${encodeURIComponent(email)}/commission`;
    expect((await request(path, 'PUT', { percent: 100.5 })).status).toBe(422);
    expect((await request(path, 'PUT', { percent: 10 })).status).toBe(200);
    if (team[1]) expect((await request(`/salespeople/${encodeURIComponent(team[1].email)}/commission`, 'PUT', { percent: 91 })).status).toBe(422);
    const mine = async () => (await json<Shared[]>(await request('/commissions'))).find((note) => note.invoiceId === invoice.id)!;
    const percentOf = (note: Shared) => note.shares.find((share) => share.email === email)?.percent;
    expect(percentOf(await mine())).toBe(10);
    expect((await request(`/commissions/${(await mine()).id}/received`, 'POST', { receivedDate: '2026-01-05' })).status).toBe(200);
    expect((await request(path, 'PUT', { percent: 20 })).status).toBe(200);
    expect(percentOf(await mine())).toBe(10);
    expect((await request(`/commissions/${(await mine()).id}/received`, 'POST', { receivedDate: null })).status).toBe(200);
    expect(percentOf(await mine())).toBe(20);
    expect((await request(path, 'PUT', { percent: 0 })).status).toBe(200);
  });

  it('pays a salesperson only from received commission and locks the paid note', async () => {
    const invoice = await paidInvoice();
    type Paid = CommissionListItem;
    const email = (await json<{ email: string }[]>(await request('/salespeople')))[0].email;
    const share = `/salespeople/${encodeURIComponent(email)}/commission`;
    expect((await request(share, 'PUT', { percent: 10 })).status).toBe(200);
    const mine = async () => (await json<Paid[]>(await request('/commissions'))).find((note) => note.invoiceId === invoice.id)!;
    const id = (await mine()).id;
    const pay = (expectedTotal: number) => request('/commissions/payouts', 'POST', { email, noteIds: [id], paidDate: '2026-01-06', expectedTotal });
    expect((await pay(15.75)).status).toBe(409);
    expect((await request(`/commissions/${id}/received`, 'POST', { receivedDate: '2026-01-05' })).status).toBe(200);
    expect((await pay(99)).status).toBe(409);
    const results = await Promise.all([pay(15.75), pay(15.75)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const person = salesCommissionSummary([await mine()]).people.find((p) => p.email === email)!;
    expect(person).toMatchObject({ paid: 15.75, ready: 0, waiting: 0, total: 15.75, paidInvoices: 1 });
    expect((await request(`/commissions/${id}/received`, 'POST', { receivedDate: null })).status).toBe(409);
    expect((await request(`/commissions/${id}/reset`, 'POST')).status).toBe(409);
    expect((await request(`/commissions/${id}/payouts/${encodeURIComponent(email)}`, 'DELETE')).status).toBe(200);
    expect(salesCommissionSummary([await mine()]).ready).toBe(15.75);
    expect((await request(`/commissions/${id}/received`, 'POST', { receivedDate: null })).status).toBe(200);
    expect((await request(share, 'PUT', { percent: 0 })).status).toBe(200);
  });

  it('splits the share of anyone left out equally between the others', async () => {
    const team = [['a', 10], ['b', 15], ['c', 5], ['d', 0]].map(([email, percent]) => ({ email: String(email), name: String(email), percent: Number(percent) }));
    expect(redistributeShares(team, []).map((s) => s.percent)).toEqual([10, 15, 5, 0]);
    expect(redistributeShares(team, ['c']).map((s) => s.percent)).toEqual([12.5, 17.5, 0, 0]);
    const uneven = redistributeShares([...team, { email: 'e', name: 'e', percent: 5 }], ['e']);
    // 5% over three people: never more than the 35% that was shared before.
    expect(uneven.reduce((sum, s) => sum + commissionShareAmount(1000, s.percent), 0)).toBeCloseTo(349.98, 2);

    const invoice = await paidInvoice();
    type Item = CommissionListItem;
    const email = (await json<{ email: string }[]>(await request('/salespeople')))[0].email;
    const share = `/salespeople/${encodeURIComponent(email)}/commission`;
    expect((await request(share, 'PUT', { percent: 10 })).status).toBe(200);
    const id = (await json<Item[]>(await request('/commissions'))).find((note) => note.invoiceId === invoice.id)!.id;
    const put = (excluded: string[]) => request(`/commissions/${id}/recipients`, 'PUT', { excluded });
    expect((await put([email])).status).toBe(422);
    expect((await json<Item>(await put(['nobody@example.test']))).excluded).toEqual([]);
    expect((await request(`/commissions/${id}/received`, 'POST', { receivedDate: '2026-01-05' })).status).toBe(200);
    expect((await put([])).status).toBe(409);
    expect((await request(share, 'PUT', { percent: 0 })).status).toBe(200);
  });

  it('keeps a payment slip behind an expiring link that dies with the payment', async () => {
    const invoice = await paidInvoice();
    const email = (await json<{ email: string }[]>(await request('/salespeople')))[0].email;
    const share = `/salespeople/${encodeURIComponent(email)}/commission`;
    expect((await request(share, 'PUT', { percent: 10 })).status).toBe(200);
    const id = (await json<CommissionListItem[]>(await request('/commissions'))).find((note) => note.invoiceId === invoice.id)!.id;
    expect((await request(`/commissions/${id}/received`, 'POST', { receivedDate: '2026-01-05' })).status).toBe(200);
    const jpeg = new Uint8Array([255, 216, 255, 224, 0, 0, 0, 0]);
    const pay = (bytes: Uint8Array<ArrayBuffer>) => {
      const form = new FormData();
      form.append('data', JSON.stringify({ email, noteIds: [id], paidDate: '2026-01-06', expectedTotal: 15.75 }));
      form.append('slip', new Blob([bytes]), 'slip.jpg');
      form.append('preview', new Blob([bytes]), 'preview.jpg');
      return mf.dispatchFetch('http://localhost/api/commissions/payouts', { method: 'POST', body: form });
    };
    expect((await pay(new TextEncoder().encode('<svg>') as Uint8Array<ArrayBuffer>)).status).toBe(422);
    expect((await pay(jpeg as Uint8Array<ArrayBuffer>)).status).toBe(201);
    const db = await mf.getD1Database('DB');
    const slip = (await db.prepare('SELECT id,token FROM commission_slips WHERE email=?').bind(email).first<{ id: string; token: string }>())!;
    expect(slip.token).toMatch(/^[0-9a-f]{64}$/);
    const open = (path: string) => mf.dispatchFetch(`http://localhost${path}`);
    const image = await open(`/api/commission-slip/${slip.token}.jpg`);
    expect(image.status).toBe(200);
    expect(image.headers.get('Content-Type')).toBe('image/jpeg');
    expect((await open(`/api/commission-slip/${slip.token}-preview.jpg`)).status).toBe(200);
    expect((await open(`/api/commission-slip/${'0'.repeat(64)}.jpg`)).status).toBe(404);
    expect((await open(`/api/commissions/slips/${slip.id}`)).status).toBe(200);
    await db.prepare("UPDATE commission_slips SET expires_at='2000-01-01T00:00:00.000Z' WHERE id=?").bind(slip.id).run();
    expect((await open(`/api/commission-slip/${slip.token}.jpg`)).status).toBe(404);
    expect((await request(`/commissions/${id}/payouts/${encodeURIComponent(email)}`, 'DELETE')).status).toBe(200);
    expect((await open(`/api/commissions/slips/${slip.id}`)).status).toBe(404);
    expect(await (await mf.getR2Bucket('PRODUCT_IMAGES')).head(`commissions/slips/${slip.id}/full`)).toBeNull();
    expect((await request(`/commissions/${id}/received`, 'POST', { receivedDate: null })).status).toBe(200);
    expect((await request(share, 'PUT', { percent: 0 })).status).toBe(200);
  });

  it('creates one note per paid invoice with 15% of the profit, and reports the total', async () => {
    const invoice = await paidInvoice();
    const listed = await json<Note[]>(await request('/commissions'));
    const mine = listed.filter((note) => note.invoiceId === invoice.id);
    expect(mine).toHaveLength(1);
    // Sale 1000 + 200 delivery - 50 discount = 1150 before VAT; cost 100.
    expect(mine[0].sale).toBe(1150);
    expect(mine[0].profit).toBe(1050);
    expect(mine[0].commission).toBe(157.5);
    expect(mine[0].noteNumber).toMatch(/^COM-\d{4}-\d{4}$/);
    const again = await json<Note[]>(await request('/commissions'));
    expect(again.length).toBe(listed.length);
    const report = await json<{ commission: { total: number; byInvoice: Record<string, number> } }>(
      await request('/reports/sales?from=2000-01-01&to=2100-01-01'),
    );
    expect(report.commission.byInvoice[invoice.id]).toBe(157.5);
    expect(report.commission.total).toBeGreaterThanOrEqual(157.5);
  });

  it('lets every figure be edited and recalculated from the invoice', async () => {
    const invoice = await paidInvoice();
    const id = (await json<Note[]>(await request('/commissions'))).find((note) => note.invoiceId === invoice.id)!.id;
    const note = await json<Note>(await request(`/commissions/${id}`));
    const edited = { ...note.data, lines: note.data.lines.map((line) => ({ ...line, cost: 500 })), transportCost: 100, repairCost: 50 };
    const saved = await json<Note>(await request(`/commissions/${id}`, 'PATCH', edited));
    expect(saved.profit).toBe(500);
    expect(saved.commission).toBe(75);
    expect(saved.edited).toBe(true);
    const typed = await json<Note>(await request(`/commissions/${id}`, 'PATCH', { ...edited, profitOverride: 2000, commissionOverride: 123.45 }));
    expect(typed.profit).toBe(2000);
    expect(typed.commission).toBe(123.45);
    const loss = await json<Note>(await request(`/commissions/${id}`, 'PATCH', { ...edited, transportCost: 5000 }));
    expect(loss.profit).toBeLessThan(0);
    expect(loss.commission).toBe(0);
    expect((await request(`/commissions/${id}`, 'PATCH', { ...edited, repairCost: -1 })).status).toBe(422);
    const reset = await json<Note>(await request(`/commissions/${id}/reset`, 'POST'));
    expect(reset.profit).toBe(1050);
    expect(reset.edited).toBe(false);
  });

  it('takes fees and withholding tax from the invoice, taking the tax off the sale and adding it to the cost', async () => {
    // 3% of the 200 delivery fee.
    const invoice = await paidInvoice({ whtEnabled: true });
    const id = (await json<Note[]>(await request('/commissions'))).find((note) => note.invoiceId === invoice.id)!.id;
    const note = await json<Note>(await request(`/commissions/${id}`));
    expect(note.data.withholdingTax).toBe(6);
    expect(note).toMatchObject({ sale: 1144, profit: 1038, commission: 155.7 });
    expect((note as unknown as CommissionNote).invoice).toEqual({ grandTotal: 1230.5, vat: 80.5 });
    expect(calculateCommission(note.data as unknown as CommissionNote['data'])).toMatchObject({ sale: 1144, cost: 106 });
    // VAT-inclusive prices match the invoice as well.
    const inclusive = await noteOf((await paidInvoice({ whtEnabled: true, taxMode: 'INCLUSIVE' })).id);
    expect(calculateCommission(inclusive.data).sale + 6 + inclusive.invoice.vat).toBeCloseTo(inclusive.invoice.grandTotal, 2);
    // The invoice wins over figures sent for the fees and the tax.
    expect(await json<Note>(await request(`/commissions/${id}`, 'PATCH', { ...note.data, charges: 0, withholdingTax: 0, transportCost: 100 }))).toMatchObject({ sale: 1144, profit: 938 });
    // A note saved before the field existed, with its fees removed, is corrected when the notes are opened.
    const { withholdingTax: _tax, ...older } = note.data;
    await (await mf.getD1Database('DB')).prepare('UPDATE commission_notes SET data=?,profit_minor=85000,commission_minor=12750 WHERE id=?').bind(JSON.stringify({ ...older, charges: 0 }), id).run();
    expect(await json<Note>(await request(`/commissions/${id}`))).toMatchObject({ sale: 950, profit: 850, commission: 127.5 });
    expect((await json<Note[]>(await request('/commissions'))).find((item) => item.id === id)).toMatchObject({ sale: 1144, profit: 1038, commission: 155.7 });
    // A received note keeps what was agreed.
    expect((await request(`/commissions/${id}/received`, 'POST', { receivedDate: '2026-01-05' })).status).toBe(200);
    await (await mf.getD1Database('DB')).prepare('UPDATE commission_notes SET data=?,profit_minor=85000,commission_minor=12750 WHERE id=?').bind(JSON.stringify({ ...older, charges: 0 }), id).run();
    expect((await json<Note[]>(await request('/commissions'))).find((item) => item.id === id)).toMatchObject({ profit: 850, commission: 127.5 });
    expect((await request(`/commissions/${id}/received`, 'POST', { receivedDate: null })).status).toBe(200);
    expect(await json<Note>(await request(`/commissions/${id}/reset`, 'POST'))).toMatchObject({ profit: 1038, commission: 155.7 });
    // Off the sale and in the cost: 109,700 - 62,300.
    expect(calculateCommission({
      lines: [{ name: '', sku: '', sale: 100000, cost: 60000 }], charges: 10000, discount: 0, vatIncluded: 0, withholdingTax: 300,
      transportCost: 2000, repairCost: 0, otherCost: 0, ratePercent: 15, profitOverride: null, commissionOverride: null, notes: '',
    })).toMatchObject({ sale: 109700, cost: 62300, profit: 47400, commission: 7110 });
  });

  type ExpenseView = { id: string; expenseNumber: string; status: string; outstanding: number; commissionNote: { id: string; noteNumber: string } | null };
  type ExpenseFull = { expense: ExpenseView; payments: { id: string; amount: number; paymentDate: string; paymentMethod: string; referenceNumber: string }[]; history: { action: string; details: Record<string, unknown> }[] };
  async function unpaidExpense(amount: number, extra: Record<string, unknown> = {}) {
    const response = await request('/expenses', 'POST', { expenseDate: '2026-12-20', description: `ค่าใช้จ่าย ${amount}`, categoryId: 'travel', amount, idempotencyKey: crypto.randomUUID(), ...extra });
    expect(response.status).toBe(201);
    return json<ExpenseView>(response);
  }
  const expenseDetail = async (id: string) => json<ExpenseFull>(await request(`/expenses/${id}`));
  async function noteOf(invoiceId: string) {
    const id = (await json<CommissionListItem[]>(await request('/commissions'))).find((note) => note.invoiceId === invoiceId)!.id;
    return json<CommissionNote>(await request(`/commissions/${id}`));
  }

  it('takes selected unpaid expenses off the commission before it is shared', async () => {
    const invoice = await paidInvoice();
    const start = await noteOf(invoice.id);
    expect(start).toMatchObject({ commission: 157.5, deducted: 0, expenses: [] });
    const [first, second, tooBig, partly, foreign] = [
      await unpaidExpense(20.1), await unpaidExpense(7.35), await unpaidExpense(157.51), await unpaidExpense(10),
      await unpaidExpense(1.01, { currency: 'USD', exchangeRate: 35.5, exchangeRateDate: '2026-12-20' }),
    ];
    const pay = (id: string, amount: number) => request(`/expenses/${id}/payments`, 'POST', { amount, paymentDate: '2026-12-21', paymentMethod: 'CASH', idempotencyKey: crypto.randomUUID() });
    expect((await pay(partly.id, 4)).status).toBe(201);
    const choices = async () => (await json<CommissionExpense[]>(await request(`/commissions/${start.id}/expenses`))).map((expense) => expense.id);
    expect(await choices()).toEqual(expect.arrayContaining([first.id, second.id, tooBig.id, foreign.id]));
    expect(await choices()).not.toContain(partly.id);

    const select = (id: string, method = 'PUT') => request(`/commissions/${start.id}/expenses/${id}`, method);
    expect((await select(tooBig.id)).status).toBe(422);
    expect((await select(partly.id)).status).toBe(409);
    expect((await select('missing')).status).toBe(404);
    expect((await select(first.id)).status).toBe(200);
    expect((await select(first.id)).status).toBe(200);
    expect(await json<CommissionNote>(await select(second.id))).toMatchObject({ profit: 1050, commission: 130.05, deducted: 27.45 });
    // 1.01 USD at 35.5 is 35.86 THB.
    expect(await json<CommissionNote>(await select(foreign.id))).toMatchObject({ commission: 94.19, deducted: 63.31 });
    expect(await json<CommissionNote>(await select(foreign.id, 'DELETE'))).toMatchObject({ commission: 130.05, deducted: 27.45 });
    expect(await choices()).not.toContain(first.id);

    // The same figure in the list, the sales report and the shares; the pending alert shows what is still to come in.
    const listed = await noteOf(invoice.id);
    const report = await json<{ commission: { byInvoice: Record<string, number> } }>(await request('/reports/sales?from=2000-01-01&to=2100-01-01'));
    expect(report.commission.byInvoice[invoice.id]).toBe(130.05);
    expect(pendingCommissions([{ ...listed, status: 'PENDING', daysWaiting: 1 }]).total).toBe(157.5);

    // One expense is never deducted twice, and stays as it is while selected.
    const other = await noteOf((await paidInvoice()).id);
    expect((await request(`/commissions/${other.id}/expenses/${first.id}`, 'PUT')).status).toBe(409);
    expect((await pay(first.id, 5)).status).toBe(409);
    expect((await request(`/expenses/${first.id}`, 'PATCH', { amount: 1 })).status).toBe(409);
    expect((await request(`/expenses/${first.id}/void`, 'POST', { reason: 'x' })).status).toBe(409);
    expect((await expenseDetail(first.id)).expense).toMatchObject({ status: 'UNPAID', commissionNote: { id: start.id, noteNumber: start.noteNumber } });
    // The figures cannot drop below the selected expenses.
    expect((await request(`/commissions/${start.id}`, 'PATCH', { ...start.data, commissionOverride: 27.44 })).status).toBe(422);
    expect(await json<CommissionNote>(await request(`/commissions/${start.id}`, 'PATCH', { ...start.data, commissionOverride: 27.45 }))).toMatchObject({ commission: 0, deducted: 27.45, status: 'WAITING_DELIVERY' });
    expect(await json<CommissionNote>(await request(`/commissions/${start.id}/reset`, 'POST'))).toMatchObject({ commission: 130.05, deducted: 27.45 });
  });

  it('marks the selected expenses paid by the note when its commission is received, and undoes it', async () => {
    const invoice = await paidInvoice();
    const note = await noteOf(invoice.id);
    const home = await unpaidExpense(27.5);
    const foreign = await unpaidExpense(1, { currency: 'USD', exchangeRate: 30, exchangeRateDate: '2026-12-20' });
    const untouched = await unpaidExpense(5);
    for (const expense of [home, foreign]) expect((await request(`/commissions/${note.id}/expenses/${expense.id}`, 'PUT')).status).toBe(200);
    const email = (await json<{ email: string }[]>(await request('/salespeople')))[0].email;
    const share = `/salespeople/${encodeURIComponent(email)}/commission`;
    expect((await request(share, 'PUT', { percent: 10 })).status).toBe(200);
    const receive = (receivedDate: string | null) => request(`/commissions/${note.id}/received`, 'POST', { receivedDate });
    expect((await receive('2026-01-05')).status).toBe(200);
    for (const [expense, amount] of [[home, 27.5], [foreign, 1]] as const) {
      const detail = await expenseDetail(expense.id);
      expect(detail.expense).toMatchObject({ status: 'PAID', outstanding: 0, commissionNote: { noteNumber: note.noteNumber } });
      expect(detail.payments).toMatchObject([{ amount, paymentDate: '2026-01-05', paymentMethod: 'COMMISSION', referenceNumber: note.noteNumber }]);
      expect(detail.history.find((item) => item.action === 'PAID_BY_COMMISSION')?.details).toMatchObject({ commissionNote: note.noteNumber });
    }
    expect((await expenseDetail(untouched.id)).expense).toMatchObject({ status: 'UNPAID', commissionNote: null });
    // A corrected date moves the payment instead of adding one.
    expect((await receive('2026-01-04')).status).toBe(200);
    expect((await expenseDetail(home.id)).payments.map((payment) => payment.paymentDate)).toEqual(['2026-01-04']);
    expect((await request(`/commissions/${note.id}/expenses/${home.id}`, 'DELETE')).status).toBe(409);
    expect((await request(`/commissions/${note.id}/expenses/${untouched.id}`, 'PUT')).status).toBe(409);

    // 157.50 - 57.50 = 100: the salesperson gets 10% of what is left.
    expect(salesCommissionSummary([await noteOf(invoice.id)])).toMatchObject({ ready: 10, company: 90 });
    const pay = (expectedTotal: number) => request('/commissions/payouts', 'POST', { email, noteIds: [note.id], paidDate: '2026-01-06', expectedTotal });
    expect((await pay(15.75)).status).toBe(409);
    expect((await pay(10)).status).toBe(201);
    expect((await receive(null)).status).toBe(409);
    expect((await expenseDetail(home.id)).expense.status).toBe('PAID');
    expect((await request(`/commissions/${note.id}/payouts/${encodeURIComponent(email)}`, 'DELETE')).status).toBe(200);

    // A slip filed against the payment does not block the undo and is kept.
    const db = await mf.getD1Database('DB');
    const [payment] = (await expenseDetail(home.id)).payments;
    await db.prepare("INSERT INTO expense_attachments(id,expense_id,payment_id,r2_key,file_name,mime_type,file_size,attachment_type,created_by,created_at) VALUES('att-commission',?,?,'k-commission','a.png','image/png',1,'RECEIPT','t','t')").bind(home.id, payment.id).run();
    expect((await receive(null)).status).toBe(200);
    expect(await expenseDetail(home.id)).toMatchObject({ expense: { status: 'UNPAID', outstanding: 27.5, commissionNote: { id: note.id } }, payments: [], attachments: [{ id: 'att-commission', paymentId: null }] });
    expect(await noteOf(invoice.id)).toMatchObject({ commission: 100, deducted: 57.5, receivedDate: null });
    expect((await request(share, 'PUT', { percent: 0 })).status).toBe(200);
  });

  it('tracks whether the commission was received and counts days after payment and delivery', async () => {
    const invoice = await paidInvoice();
    type Row = { id: string; invoiceId: string; status: string; daysWaiting: number | null; deliveredDate: string | null; receivedDate: string | null };
    const find = async () =>
      (await json<Row[]>(await request('/commissions'))).find((note) => note.invoiceId === invoice.id)!;
    expect((await find()).status).toBe('WAITING_DELIVERY');
    const db = await mf.getD1Database('DB');
    const buyer = await db.prepare('SELECT customer_id AS id FROM invoices WHERE id=?').bind(invoice.id).first<{ id: string }>();
    await db
      .prepare(
        "INSERT INTO delivery_notes(id,delivery_number,invoice_id,customer_id,status,delivery_date,customer_snapshot,received_by,delivered_at,created_by,created_at,updated_at) VALUES(?,?,?,?,'DELIVERED','2026-01-02','{}','Somchai','2026-01-02T03:00:00.000Z','t','2026-01-01T00:00:00Z','2026-01-02T03:00:00Z')",
      )
      .bind('dn-commission', 'DN-TEST-COMMISSION', invoice.id, buyer!.id)
      .run();
    await db
      .prepare(
        "INSERT INTO delivery_note_items(id,delivery_note_id,invoice_item_id,product_name_snapshot,quantity) SELECT 'dni-' || id,'dn-commission',id,product_name_snapshot,quantity FROM invoice_items WHERE invoice_id=?",
      )
      .bind(invoice.id)
      .run();
    const pending = await find();
    expect(pending.status).toBe('PENDING');
    expect(pending.deliveredDate).toBe('2026-01-02');
    // The goods arrived before the payment in this case, so the wait starts at payment (today).
    expect(pending.daysWaiting).toBe(0);
    const received = await request(`/commissions/${pending.id}/received`, 'POST', { receivedDate: '2026-01-05' });
    expect(received.status).toBe(200);
    expect(await find()).toMatchObject({ status: 'RECEIVED', receivedDate: '2026-01-05', daysWaiting: null });
    expect((await request(`/commissions/${pending.id}/received`, 'POST', { receivedDate: '2999-01-01' })).status).toBe(422);
    expect((await request(`/commissions/${pending.id}/received`, 'POST', { receivedDate: null })).status).toBe(200);
    expect((await find()).status).toBe('PENDING');
  });
});

describe('commission waiting days', () => {
  const note = { paidDate: '2026-12-01', deliveredDate: '2026-12-10', receivedDate: null, commission: 100 };
  it('counts from the later of payment and delivery', () => {
    expect(commissionState(note, '2026-12-16')).toEqual({ status: 'PENDING', daysWaiting: 6 });
    expect(commissionState({ ...note, deliveredDate: '2026-11-20' }, '2026-12-16').daysWaiting).toBe(15);
    expect(commissionState({ ...note, deliveredDate: null }, '2026-12-16').status).toBe('WAITING_DELIVERY');
    expect(commissionState({ ...note, commission: 0 }, '2026-12-16').status).toBe('NONE');
  });
});

describe('warranty sets', () => {
  const items = [{ name: 'โครงสร้างหลัก', duration: '1 ปี' }, { name: 'มอเตอร์', duration: '6 เดือน' }];
  type Set = { id: string; name: string; isDefault: boolean; items: { name: string; duration: string }[] };

  it('keeps one default set, and documents keep their own copy', async () => {
    const first = await json<Set>(await request('/warranty-sets', 'POST', { name: 'ลู่วิ่ง', items, isDefault: true }));
    const second = await json<Set>(await request('/warranty-sets', 'POST', { name: 'ทั่วไป', items: [items[0]], isDefault: true }));
    let list = await json<Set[]>(await request('/warranty-sets'));
    expect(list.filter((set) => set.isDefault).map((set) => set.id)).toEqual([second.id]);
    expect(list.find((set) => set.id === first.id)?.items.map((item) => item.duration)).toEqual(['1 ปี', '6 เดือน']);
    expect((await request('/warranty-sets', 'POST', { name: 'Empty', items: [] })).status).toBe(422);
    expect((await request('/warranty-sets', 'POST', { name: 'Blank', items: [{ name: 'x', duration: '' }] })).status).toBe(422);
    expect((await request('/warranty-sets/missing', 'PATCH', { name: 'x', items })).status).toBe(404);

    const buyer = await customer();
    const item = await product('Warranty Quote');
    const response = await request('/quotations', 'POST', {
      customerId: buyer.id, issueDate: '2026-12-16', validUntil: '2027-01-16', currency: 'THB',
      items: [{ productId: item.id, imageId: null, displayName: 'W', description: '', quantity: 1, unitPrice: 10, discount: 0 }],
      discount: 0, deliveryFee: 0, installationFee: 0, otherCharges: 0, vatEnabled: false, vatRate: 7, taxMode: 'EXCLUSIVE',
      paymentTerms: '', deliveryTerms: '', warrantyTerms: '', notes: '', warranty: { name: first.name, items, exclusions: [{ text: 'การใช้งานผิดวิธี' }] },
    });
    expect(response.status).toBe(201);
    const quote = await json<Quotation>(response);
    expect(quote.warranty?.items).toHaveLength(2);
    expect(quote.warranty?.exclusions).toEqual([{ text: 'การใช้งานผิดวิธี', textEn: '' }]);
    // Deleting the set leaves the quotation and its invoice unchanged.
    expect((await request(`/warranty-sets/${first.id}`, 'DELETE')).status).toBe(200);
    const invoice = await json<Invoice>(await request('/invoices', 'POST', { quotationId: quote.id }));
    expect(invoice.warranty).toEqual(quote.warranty);
    list = await json<Set[]>(await request('/warranty-sets'));
    expect(list.map((set) => set.id)).not.toContain(first.id);
  });
});

describe('my signature', () => {
  it('saves only PNG signatures and prints the creator on their quotations', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    expect((await request('/salespeople/me/signature', 'PUT', { signature: 'data:text/html;base64,AAAA' })).status).toBe(422);
    expect((await request('/salespeople/me/signature', 'PUT', { signature: png })).status).toBe(200);
    expect(await json<{ signature: string }>(await request('/salespeople/me/signature'))).toEqual({ signature: png });
    const buyer = await customer();
    const item = await product('Signed Quote');
    const created = await json<Quotation>(await request('/quotations', 'POST', {
      customerId: buyer.id, issueDate: '2026-12-16', validUntil: '2027-01-16', currency: 'THB',
      items: [{ productId: item.id, imageId: null, displayName: 'S', description: '', quantity: 1, unitPrice: 10, discount: 0 }],
      discount: 0, deliveryFee: 0, installationFee: 0, otherCharges: 0, vatEnabled: false, vatRate: 7, taxMode: 'EXCLUSIVE',
      paymentTerms: '', deliveryTerms: '', warrantyTerms: '', notes: '',
    }));
    const quoted = await json<Quotation>(await request(`/quotations/${created.id}`));
    expect(quoted.issuer?.signature).toBe(png);
    const invoice = await json<Invoice>(await request('/invoices', 'POST', { quotationId: created.id }));
    expect((await json<Invoice>(await request(`/invoices/${invoice.id}`))).issuer?.signature).toBe(png);
    expect((await request('/salespeople/me/signature', 'PUT', { signature: '' })).status).toBe(200);
    expect((await json<Quotation>(await request(`/quotations/${created.id}`))).issuer?.signature).toBe('');
  });
});

describe('deposit amount', () => {
  it('records the received deposit when the deposit is marked complete', async () => {
    const buyer = await customer();
    const item = await product('Deposit Amount');
    const quote = await json<Quotation>(await request('/quotations', 'POST', {
      customerId: buyer.id, issueDate: '2026-12-16', validUntil: '2027-01-16', currency: 'THB',
      items: [{ productId: item.id, imageId: null, displayName: 'D', description: '', quantity: 1, unitPrice: 1000, discount: 0 }],
      discount: 0, deliveryFee: 0, installationFee: 0, otherCharges: 0, vatEnabled: false, vatRate: 7, taxMode: 'EXCLUSIVE',
      paymentTerms: '', deliveryTerms: '', warrantyTerms: '', notes: '',
    }));
    const invoice = await json<Invoice>(await request('/invoices', 'POST', { quotationId: quote.id }));
    const status = (body: Record<string, unknown>) => request(`/invoices/${invoice.id}/status`, 'POST', body);
    expect((await status({ status: 'ISSUED' })).status).toBe(200);
    expect((await status({ status: 'DEPOSIT_COMPLETE', depositAmount: 1001 })).status).toBe(422);
    expect((await status({ status: 'DEPOSIT_COMPLETE', depositAmount: 0 })).status).toBe(422);
    const saved = await json<Invoice>(await status({ status: 'DEPOSIT_COMPLETE', depositAmount: 300 }));
    expect(saved.status).toBe('DEPOSIT_COMPLETE');
    expect(saved.depositAmount).toBe(300);
    const listed = await json<{ id: string; balanceDue: number }[]>(await request('/invoices'));
    expect(listed.find((entry) => entry.id === invoice.id)?.balanceDue).toBe(700);
  });
});

describe('workspace administrators', () => {
  it('accepts several comma separated administrators and nobody else', () => {
    const env = { AUTH_ADMIN_EMAIL: 'A@example.test, b@example.test', ALLOWED_EMAILS: 'c@example.test' };
    expect(isWorkspaceAdmin(env, 'a@example.test')).toBe(true);
    expect(isWorkspaceAdmin(env, 'B@example.test ')).toBe(true);
    expect(isWorkspaceAdmin(env, 'c@example.test')).toBe(false);
    expect(isWorkspaceAdmin({ ...env, AUTH_ADMIN_EMAIL: '' }, '')).toBe(false);
    expect(isWorkspaceAdmin({ ...env, AUTH_ADMIN_EMAIL: '' }, 'c@example.test')).toBe(false);
    expect(isWorkspaceAdmin({ ALLOWED_EMAILS: 'c@example.test,d@example.test' }, 'c@example.test')).toBe(true);
    expect(isWorkspaceAdmin({ ALLOWED_EMAILS: 'c@example.test,d@example.test' }, 'd@example.test')).toBe(false);
  });
});
