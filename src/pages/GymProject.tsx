import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { localized as l, useLanguage } from '../i18n';
import { api, ApiError, useData } from '../lib';
import { Loading, ErrorBox } from '../components/ui';
import { completed, stages, type Stage } from '../../shared/gym-project';
import type { SpaceLayout } from '../../shared/space-layouts';
import './gym-project.css';

export function GymProject() {
  const { id } = useParams();
  return <Tracker key={id} path={'/space-layouts/' + id} />;
}
function Tracker({ path }: { path: string }) {
  useLanguage();
  const { data, error } = useData<SpaceLayout>(path);
  const [saved, setSaved] = useState<SpaceLayout>();
  const [edit, setEdit] = useState<Stage>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const design = saved ?? data;
  if (!design) return error ? <ErrorBox message={error} /> : <Loading />;
  const labels: Record<Stage, string> = {
    survey: l('Site survey', 'สำรวจพื้นที่'),
    layout: l('Layout design', 'ออกแบบ Layout'),
    equipment: l('Equipment selection', 'เลือกเครื่องออกกำลังกาย'),
    quote: l('Quotation', 'เสนอราคา'),
    deposit: l('Deposit received', 'รับมัดจำ'),
    preparation: l('Equipment preparation', 'เตรียมสินค้า'),
    shipping: l('Delivery', 'ขนส่ง'),
    installation: l('Installation', 'ติดตั้ง'),
    acceptance: l('Customer acceptance', 'ตรวจรับงาน'),
    balance: l('Final payment', 'เก็บเงินส่วนที่เหลือ'),
    warranty: l('Warranty activation', 'เริ่มรับประกัน'),
  };
  const statuses = {
    pending: l('Pending', 'รอดำเนินการ'),
    active: l('In progress', 'กำลังดำเนินการ'),
    blocked: l('Blocked', 'ติดปัญหา'),
    done: l('Complete', 'เสร็จแล้ว'),
  };
  const count = completed(design.project);
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Bangkok',
  }).format(new Date());
  const next = stages.find((k) => design.project[k]?.status !== 'done');
  return (
    <section className="gym">
      <nav>
        <Link to="/space-designer">← {l('All designs', 'แบบทั้งหมด')}</Link>
        <Link to={'/space-designer/' + design.id}>
          {l('Open layout', 'เปิดแบบ')}
        </Link>
        <button disabled={!!edit} onClick={() => window.print()}>
          {l('Print customer summary', 'พิมพ์สรุปให้ลูกค้า')}
        </button>
      </nav>
      <header className="panel">
        <small>COREVITY · {l('Gym project', 'โครงการเปิดฟิตเนส')}</small>
        <h1>{design.name}</h1>
        <p>
          {design.customer ||
            l('Add customer name in the layout', 'เพิ่มชื่อลูกค้าในหน้าออกแบบ')}
        </p>
        <strong>
          {Math.round((count / stages.length) * 100)}% · {count}/{stages.length}{' '}
          {l('complete', 'ขั้นตอนเสร็จแล้ว')}
        </strong>
        <progress value={count} max={stages.length} />
        {next
          ? l('Next outstanding step', 'ขั้นตอนแรกที่ยังไม่เสร็จ') +
            ' · ' +
            labels[next]
          : l('All steps complete', 'เสร็จครบทุกขั้นตอน')}
      </header>
      <p className="internal">
        {l(
          'Update manually. Changes here do not issue documents, record payments or activate warranties.',
          'อัปเดตสถานะด้วยตนเอง การเปลี่ยนสถานะที่นี่ไม่มีผลต่อเอกสาร ยอดรับเงิน หรือการเปิดประกันจริง',
        )}
      </p>
      {stages.map((key, i) => {
        const task = design.project[key];
        const status = task?.status ?? 'pending';
        const late = task?.due && task.due < today && status !== 'done';
        return (
          <article key={key} className="panel">
            <div className="gym-row">
              <b>{String(i + 1).padStart(2, '0')}</b>
              <div>
                <strong>{labels[key]}</strong>
                {task?.due && (
                  <small className={late ? 'late' : ''}>
                    {late ? l('Overdue', 'เกินกำหนด') : l('Due', 'กำหนด')} ·{' '}
                    {task.due}
                  </small>
                )}
                {task?.owner && (
                  <small className="internal">{task.owner}</small>
                )}
              </div>
              <span className={status}>{statuses[status]}</span>
              <button
                disabled={!!edit}
                onClick={() => {
                  setFailure('');
                  setEdit(key);
                }}
              >
                {l('Update', 'อัปเดต')}
              </button>
            </div>
            {task && (
              <small className="internal">
                {task.note && <p>{task.note}</p>}
                {task.updatedBy} ·{' '}
                {new Date(task.updatedAt).toLocaleString(undefined, {
                  timeZone: 'Asia/Bangkok',
                })}{' '}
                (Bangkok)
              </small>
            )}
            {edit === key && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fields = Object.fromEntries(
                    new FormData(e.currentTarget),
                  );
                  setBusy(true);
                  setFailure('');
                  try {
                    setSaved(
                      await api<SpaceLayout>(path + '/project', {
                        method: 'PUT',
                        body: JSON.stringify({
                          ...fields,
                          stage: key,
                          version: design.projectVersion,
                        }),
                      }),
                    );
                    setEdit(undefined);
                  } catch (err) {
                    setFailure(
                      err instanceof ApiError && err.code === 'PROJECT_CHANGED'
                        ? l(
                            'Another user updated this project. Reload before editing.',
                            'มีคนแก้โครงการนี้แล้ว กรุณาโหลดหน้าใหม่ก่อนแก้ไข',
                          )
                        : (err as Error).message,
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <fieldset disabled={busy}>
                  <label>
                    {l('Status', 'สถานะ')}
                    <select name="status" defaultValue={status}>
                      {Object.entries(statuses).map(([v, title]) => (
                        <option key={v} value={v}>
                          {title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {l('Owner', 'ผู้รับผิดชอบ')}
                    <input
                      name="owner"
                      maxLength={100}
                      defaultValue={task?.owner}
                    />
                  </label>
                  <label>
                    {l('Due date', 'กำหนดเสร็จ')}
                    <input name="due" type="date" defaultValue={task?.due} />
                  </label>
                  <label>
                    {l('Internal notes', 'บันทึกภายใน')}
                    <textarea
                      name="note"
                      maxLength={1000}
                      defaultValue={task?.note}
                    />
                  </label>
                  <ErrorBox message={failure} />
                  <button className="primary">
                    {l('Save', 'บันทึก')}
                  </button>{' '}
                  <button type="button" onClick={() => setEdit(undefined)}>
                    {l('Cancel', 'ยกเลิก')}
                  </button>
                </fieldset>
              </form>
            )}
          </article>
        );
      })}
    </section>
  );
}
