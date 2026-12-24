import { stageUpdate } from '../shared/gym-project';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from './auth';
import { spaceLayoutInput, spaceLayoutUpdate, type SpaceLayout, type SpaceLayoutInput } from '../shared/space-layouts';

type Row = {
  project:string; project_version:number; id: string; name: string; customer_name: string; clearance_cm: number; budget: number | null; floors: string;
  version: number; created_by: string; updated_by: string; created_at: string; updated_at: string;
};
const toLayout = (row: Row): SpaceLayout => ({
  project: JSON.parse(row.project), projectVersion:row.project_version,
  id: row.id,
  name: row.name,
  customer: row.customer_name,
  clearance: row.clearance_cm,
  budget: row.budget,
  floors: JSON.parse(row.floors) as SpaceLayout['floors'],
  version: row.version,
  createdBy: row.created_by,
  updatedBy: row.updated_by,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Floor ids are unique in a design and machine ids are unique on a floor, so edits always hit one entry. */
function floorsJson(data: SpaceLayoutInput) {
  if (new Set(data.floors.map((floor) => floor.id)).size !== data.floors.length)
    throw new HTTPException(422, { message: 'Each floor in a design needs its own id.' });
  for (const floor of data.floors)
    if (new Set(floor.items.map((item) => item.id)).size !== floor.items.length)
      throw new HTTPException(422, { message: 'Each machine on a floor needs its own id.' });
  return JSON.stringify(data.floors);
}

async function findLayout(db: D1Database, id: string) {
  const row = await db.prepare('SELECT * FROM space_layouts WHERE id=?').bind(id).first<Row>();
  if (!row) throw new HTTPException(404, { message: 'Design not found.' });
  return toLayout(row);
}

export const spaceLayoutRoutes = new Hono<AppEnv>();

spaceLayoutRoutes.get('/', async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM space_layouts ORDER BY updated_at DESC, id').all<Row>();
  return c.json(rows.results.map(toLayout));
});

spaceLayoutRoutes.get('/:id', async (c) => c.json(await findLayout(c.env.DB, c.req.param('id'))));

spaceLayoutRoutes.post('/', async (c) => {
  const data = spaceLayoutInput.parse(await c.req.json());
  const floors = floorsJson(data);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const email = c.get('email');
  await c.env.DB.prepare(
    'INSERT INTO space_layouts(id,name,customer_name,clearance_cm,budget,floors,version,created_by,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,1,?,?,?,?)',
  ).bind(id, data.name, data.customer, data.clearance, data.budget ?? null, floors, email, email, now, now).run();
  return c.json(await findLayout(c.env.DB, id), 201);
});

spaceLayoutRoutes.put('/:id', async (c) => {
  const id = c.req.param('id');
  const data = spaceLayoutUpdate.parse(await c.req.json());
  const floors = floorsJson(data);
  const result = await c.env.DB.prepare(
    'UPDATE space_layouts SET name=?,customer_name=?,clearance_cm=?,budget=CASE WHEN ? THEN ? ELSE budget END,floors=?,version=version+1,updated_by=?,updated_at=? WHERE id=? AND version=?',
  ).bind(data.name, data.customer, data.clearance, data.budget === undefined ? 0 : 1, data.budget ?? null, floors, c.get('email'), new Date().toISOString(), id, data.version).run();
  if (!result.meta.changes) {
    const current = await findLayout(c.env.DB, id);
    return c.json({
      error: { code: 'LAYOUT_CHANGED', message: 'Someone else saved this design first. Reload to see their changes.' },
      layout: current,
    }, 409);
  }
  return c.json(await findLayout(c.env.DB, id));
});

spaceLayoutRoutes.delete('/:id', async (c) => {
  const result = await c.env.DB.prepare('DELETE FROM space_layouts WHERE id=?').bind(c.req.param('id')).run();
  if (!result.meta.changes) throw new HTTPException(404, { message: 'Design not found.' });
  return c.json({ ok: true });
});

spaceLayoutRoutes.put('/:id/project', async c=>{
 const id=c.req.param('id');
 const {stage,version,...fields}=stageUpdate.parse(await c.req.json());
 const task={...fields,updatedAt:new Date().toISOString(),updatedBy:c.get('email')};
 const result=await c.env.DB.prepare(
   'UPDATE space_layouts SET project=json_set(project,?,json(?)),project_version=project_version+1 WHERE id=? AND project_version=?'
 ).bind('$.'+stage,JSON.stringify(task),id,version).run();
 if(!result.meta.changes){
   await findLayout(c.env.DB,id);
   return c.json({error:{code:'PROJECT_CHANGED',message:'Project changed. Reload before saving.'}},409);
 }
 return c.json(await findLayout(c.env.DB,id));
});
