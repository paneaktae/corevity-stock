import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv, Bindings } from './auth';
import { salespersonInput, type Salesperson } from '../shared/schemas';
import { signatureInput, type DocumentIssuer } from '../shared/signature';
import { workspaceSalesEmails } from './services/line';

export async function listSalespeople(env: Bindings): Promise<Salesperson[]> {
  const emails = await workspaceSalesEmails(env);
  if (!emails.length) return [];
  const rows = await env.DB.prepare(
    'SELECT email,first_name AS firstName,last_name AS lastName,phone FROM salespeople',
  ).all<Omit<Salesperson, 'lineReady'>>();
  const existing = new Set(rows.results.map((r) => r.email));
  const missing = emails.filter((email) => !existing.has(email));
  if (missing.length) {
    const now = new Date().toISOString();
    await env.DB.batch(
      missing.map((email) =>
        env.DB.prepare(
          'INSERT INTO salespeople(email,updated_at) VALUES(?,?) ON CONFLICT(email) DO NOTHING',
        ).bind(email, now),
      ),
    );
  }
  const linked = await env.DB.prepare(
    'SELECT email FROM line_accounts WHERE enabled=1',
  ).all<{ email: string }>();
  const ready = new Set(linked.results.map((r) => r.email));
  return emails
    .map((email) => ({
      email,
      firstName: '',
      lastName: '',
      phone: '',
      ...rows.results.find((r) => r.email === email),
      lineReady: ready.has(email),
    }))
    .sort((a, b) =>
      (a.firstName || a.email).localeCompare(b.firstName || b.email, 'th'),
    );
}

/** Name and signature of a document's creator; blank parts print as empty lines. */
export async function documentIssuer(database: D1Database, email: string): Promise<DocumentIssuer> {
  const row = await database
    .prepare("SELECT trim(first_name || ' ' || last_name) AS name,signature FROM salespeople WHERE email=?")
    .bind(email)
    .first<DocumentIssuer>();
  return { name: row?.name ?? '', signature: row?.signature ?? '' };
}

export const salespeopleRoutes = new Hono<AppEnv>();
// Only the signed-in person can see or change their own signature.
salespeopleRoutes.get('/me/signature', async (c) =>
  c.json({ signature: (await documentIssuer(c.env.DB, c.get('email'))).signature }),
);
salespeopleRoutes.put('/me/signature', async (c) => {
  const { signature } = signatureInput.parse(await c.req.json());
  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT INTO salespeople(email,signature,updated_at) VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET signature=excluded.signature,updated_at=excluded.updated_at',
    ).bind(c.get('email'), signature, now),
    c.env.DB.prepare(
      'INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) VALUES(?,?,?,?,?,?,?)',
    ).bind(crypto.randomUUID(), 'salesperson', c.get('email'), 'updated', signature ? 'Signature saved' : 'Signature removed', c.get('email'), now),
  ]);
  return c.json({ ok: true });
});
salespeopleRoutes.get('/', async (c) => c.json(await listSalespeople(c.env)));
salespeopleRoutes.put('/:email', async (c) => {
  const email = c.req.param('email').trim().toLowerCase();
  if (!(await workspaceSalesEmails(c.env)).includes(email))
    throw new HTTPException(422, {
      message: 'This salesperson does not have workspace access.',
    });
  const data = salespersonInput.parse(await c.req.json());
  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT INTO salespeople(email,first_name,last_name,phone,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET first_name=excluded.first_name,last_name=excluded.last_name,phone=excluded.phone,updated_at=excluded.updated_at',
    ).bind(email, data.firstName, data.lastName, data.phone, now),
    c.env.DB.prepare(
      'INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) VALUES(?,?,?,?,?,?,?)',
    ).bind(
      crypto.randomUUID(),
      'salesperson',
      email,
      'updated',
      'Salesperson profile updated',
      c.get('email'),
      now,
    ),
  ]);
  return c.json({ ok: true });
});
