import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from './auth';
import { warrantySetInput, type WarrantySet, type WarrantySetInput } from '../shared/warranty';
import { parse } from './quotations';

type Row = { id: string; name: string; items: string; exclusions: string; is_default: number };
const toSet = (row: Row): WarrantySet => ({
  id: row.id,
  name: row.name,
  items: parse<WarrantySet['items']>(row.items, []),
  exclusions: parse<WarrantySet['exclusions']>(row.exclusions, []),
  isDefault: !!row.is_default,
});

export const warrantyRoutes = new Hono<AppEnv>();

warrantyRoutes.get('/', async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM warranty_sets ORDER BY sort_order,created_at,id').all<Row>();
  return c.json(rows.results.map(toSet));
});

/** Creates (id null) or replaces a set; at most one set is the default. */
async function save(database: D1Database, id: string | null, input: WarrantySetInput) {
  const now = new Date().toISOString();
  const setId = id ?? crypto.randomUUID();
  if (id && !(await database.prepare('SELECT 1 AS ok FROM warranty_sets WHERE id=?').bind(id).first()))
    throw new HTTPException(404, { message: 'Warranty set not found.' });
  await database.batch([
    database
      .prepare('UPDATE warranty_sets SET is_default=0 WHERE is_default=1 AND id<>? AND ?=1')
      .bind(setId, input.isDefault ? 1 : 0),
    id
      ? database
          .prepare('UPDATE warranty_sets SET name=?,items=?,exclusions=?,is_default=?,updated_at=? WHERE id=?')
          .bind(input.name, JSON.stringify(input.items), JSON.stringify(input.exclusions), input.isDefault ? 1 : 0, now, setId)
      : database
          .prepare(
            'INSERT INTO warranty_sets(id,name,items,exclusions,is_default,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,(SELECT COALESCE(MAX(sort_order),-1)+1 FROM warranty_sets),?,?)',
          )
          .bind(setId, input.name, JSON.stringify(input.items), JSON.stringify(input.exclusions), input.isDefault ? 1 : 0, now, now),
  ]);
  return toSet((await database.prepare('SELECT * FROM warranty_sets WHERE id=?').bind(setId).first<Row>())!);
}
warrantyRoutes.post('/', async (c) =>
  c.json(await save(c.env.DB, null, warrantySetInput.parse(await c.req.json())), 201),
);
warrantyRoutes.patch('/:id', async (c) =>
  c.json(await save(c.env.DB, c.req.param('id'), warrantySetInput.parse(await c.req.json()))),
);
// Documents keep their own copy, so a set can always be deleted.
warrantyRoutes.delete('/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM warranty_sets WHERE id=?').bind(c.req.param('id')).run();
  return c.json({ ok: true });
});
