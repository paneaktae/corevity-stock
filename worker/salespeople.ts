import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { isWorkspaceAdmin, type AppEnv, type Bindings } from './auth';
import { salespersonCommissionInput, salespersonInput, type Salesperson } from '../shared/schemas';
import { signatureInput, type DocumentIssuer } from '../shared/signature';
import { workspaceSalesEmails } from './services/line';

export async function listSalespeople(env: Bindings): Promise<Salesperson[]> {
  const emails = await workspaceSalesEmails(env);
  if (!emails.length) return [];
  const rows = await env.DB.prepare(
    'SELECT email,first_name AS firstName,last_name AS lastName,phone,commission_bps/100.0 AS commissionPercent,job_title AS jobTitle FROM salespeople',
  ).all<Omit<Salesperson, 'lineReady' | 'isAdmin'>>();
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
      commissionPercent: 0,
      jobTitle: '',
      ...rows.results.find((r) => r.email === email),
      lineReady: ready.has(email),
      isAdmin: isWorkspaceAdmin(env, email),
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
      'INSERT INTO salespeople(email,first_name,last_name,phone,updated_at,job_title) VALUES(?1,?2,?3,?4,?5,COALESCE(?6,\'\')) ON CONFLICT(email) DO UPDATE SET first_name=excluded.first_name,last_name=excluded.last_name,phone=excluded.phone,updated_at=excluded.updated_at,job_title=COALESCE(?6,job_title)',
    ).bind(email, data.firstName, data.lastName, data.phone, now, data.jobTitle ?? null),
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
// Commission shares are money: only the administrator sets them.
salespeopleRoutes.put('/:email/commission', async (c) => {
  if (!isWorkspaceAdmin(c.env, c.get('email')))
    throw new HTTPException(403, { message: 'Only the workspace administrator can set commission shares.' });
  const email = c.req.param('email').trim().toLowerCase();
  const { percent } = salespersonCommissionInput.parse(await c.req.json());
  const team = (await listSalespeople(c.env)).map((sale) => sale.email);
  if (!team.includes(email))
    throw new HTTPException(422, { message: 'This salesperson does not have workspace access.' });
  const bps = Math.round(percent * 100);
  // The team's total is checked in the same statement that writes it.
  const result = await c.env.DB.prepare(
    `UPDATE salespeople SET commission_bps=?1,updated_at=?2 WHERE email=?3
     AND ?1 + (SELECT COALESCE(SUM(commission_bps),0) FROM salespeople WHERE email<>?3 AND email IN (SELECT value FROM json_each(?4))) <= 10000`,
  ).bind(bps, new Date().toISOString(), email, JSON.stringify(team)).run();
  if (!result.meta.changes)
    throw new HTTPException(422, { message: 'The commission shares of the whole team cannot exceed 100%.' });
  await c.env.DB.prepare(
    'INSERT INTO activities(id,entity_type,entity_id,action,description,user_email,created_at) VALUES(?,?,?,?,?,?,?)',
  ).bind(crypto.randomUUID(), 'salesperson', email, 'updated', `Commission share set to ${percent}%`, c.get('email'), new Date().toISOString()).run();
  return c.json({ ok: true });
});
