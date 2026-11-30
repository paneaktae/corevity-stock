import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from './auth';
import { spaceLayoutInput, spaceLayoutUpdate, type SpaceLayout, type SpaceLayoutInput } from '../shared/space-layouts';

type Row = {
  id: string; name: string; customer_name: string; room_width_cm: number; room_depth_cm: number;
  clearance_cm: number; items: string; version: number; created_by: string; updated_by: string;
  created_at: string; updated_at: string;
};
const toLayout = (row: Row): SpaceLayout => ({
  id: row.id,
  name: row.name,
  customer: row.customer_name,
  roomW: row.room_width_cm,
  roomD: row.room_depth_cm,
  clearance: row.clearance_cm,
  items: JSON.parse(row.items) as SpaceLayout['items'],
  version: row.version,
  createdBy: row.created_by,
  updatedBy: row.updated_by,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Machines keep at most one entry per id, so a client bug cannot store duplicates. */
function uniqueItems(data: SpaceLayoutInput) {
  const ids = new Set(data.items.map((item) => item.id));
  if (ids.size !== data.items.length)
    throw new HTTPException(422, { message: 'Each machine in a layout needs its own id.' });
  return JSON.stringify(data.items);
}

async function findLayout(db: D1Database, id: string) {
  const row = await db.prepare('SELECT * FROM space_layouts WHERE id=?').bind(id).first<Row>();
  if (!row) throw new HTTPException(404, { message: 'Layout not found.' });
  return toLayout(row);
}

export const spaceLayoutRoutes = new Hono<AppEnv>();

spaceLayoutRoutes.get('/', async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM space_layouts ORDER BY updated_at DESC, id').all<Row>();
  return c.json(rows.results.map(toLayout));
});

spaceLayoutRoutes.post('/', async (c) => {
  const data = spaceLayoutInput.parse(await c.req.json());
  const items = uniqueItems(data);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const email = c.get('email');
  await c.env.DB.prepare(
    'INSERT INTO space_layouts(id,name,customer_name,room_width_cm,room_depth_cm,clearance_cm,items,version,created_by,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,1,?,?,?,?)',
  ).bind(id, data.name, data.customer, data.roomW, data.roomD, data.clearance, items, email, email, now, now).run();
  return c.json(await findLayout(c.env.DB, id), 201);
});

spaceLayoutRoutes.put('/:id', async (c) => {
  const id = c.req.param('id');
  const data = spaceLayoutUpdate.parse(await c.req.json());
  const items = uniqueItems(data);
  const result = await c.env.DB.prepare(
    'UPDATE space_layouts SET name=?,customer_name=?,room_width_cm=?,room_depth_cm=?,clearance_cm=?,items=?,version=version+1,updated_by=?,updated_at=? WHERE id=? AND version=?',
  ).bind(data.name, data.customer, data.roomW, data.roomD, data.clearance, items, c.get('email'), new Date().toISOString(), id, data.version).run();
  if (!result.meta.changes) {
    const current = await findLayout(c.env.DB, id);
    return c.json({
      error: { code: 'LAYOUT_CHANGED', message: 'Someone else saved this layout first. Reload to see their changes.' },
      layout: current,
    }, 409);
  }
  return c.json(await findLayout(c.env.DB, id));
});

spaceLayoutRoutes.delete('/:id', async (c) => {
  const result = await c.env.DB.prepare('DELETE FROM space_layouts WHERE id=?').bind(c.req.param('id')).run();
  if (!result.meta.changes) throw new HTTPException(404, { message: 'Layout not found.' });
  return c.json({ ok: true });
});
