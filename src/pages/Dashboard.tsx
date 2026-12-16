import { t, localized } from '../i18n';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Package,
  Clock,
  CheckCheck,
  Wallet,
  Users,
  CalendarClock,
  ReceiptText,
} from 'lucide-react';
import { leadSourceLabel, lostReasonLabel } from '../leadLabels';
import { formatCurrency } from './Quotations';
import type { Dashboard } from '../../shared/schemas';
import { useData, money, date } from '../lib';
import { CommissionPendingBar } from '../components/CommissionPendingBar';
import type { CommissionListItem } from '../../shared/commission';
import {
  AddLink,
  Badge,
  Empty,
  ErrorBox,
  Header,
  Loading,
  SectionLink,
} from '../components/ui';
export function DashboardPage() {
  const { data: d, error } = useData<Dashboard>('/dashboard');
  const { data: commissions } = useData<CommissionListItem[]>('/commissions');
  if (!d)
    return (
      <>
        <ErrorBox message={error} />
        {!error && <Loading />}
      </>
    );
  const metrics = [
    [
      t('Available equipment'),
      d.available,
      Package,
      t('Ready for a new home'),
      '/inventory?status=AVAILABLE',
    ],
    [
      t('Reserved equipment'),
      d.reserved,
      Clock,
      t('Held for your customers'),
      '/inventory?status=RESERVED',
    ],
    [
      t('Sold this month'),
      d.soldThisMonth,
      CheckCheck,
      t('Equipment put to work'),
      '/inventory?status=SOLD',
    ],
    [
      t('Inventory cost value'),
      money(d.inventoryCostValue),
      Wallet,
      t('Available + reserved'),
      '/inventory',
    ],
    [
      t('Active leads'),
      d.activeLeads,
      Users,
      t('Conversations in progress'),
      '/sales',
    ],
    [
      t('Follow-ups today'),
      d.dueToday,
      CalendarClock,
      localized(`${d.overdue} overdue`, `เลยกำหนด ${d.overdue} รายการ`),
      '/followups#today',
    ],
  ] as const;
  return (
    <>
      <Header
        title={t('Your business at a glance')}
        subtitle={t(
          'A clear view of your equipment, customers, and next steps.',
        )}
        action={<AddLink to="/inventory/new">{t('Add equipment')}</AddLink>}
      />
      <ErrorBox message={error} />
      <CommissionPendingBar notes={commissions ?? []} />
      {d.invoices.overdueCount > 0 && (
        <Link className="attention attention-danger" to="/invoices?due=OVERDUE">
          <ReceiptText size={21} />
          <span>
            <strong>
              {localized(
                `${d.invoices.overdueCount} invoice(s) are past their due date`,
                `มีใบแจ้งหนี้เลยกำหนดชำระ ${d.invoices.overdueCount} ใบ`,
              )}
            </strong>
            <small>
              {t('Outstanding')}:{' '}
              {d.invoices.overdueTotals
                .map((total) => formatCurrency(total.amount, total.currency))
                .join(' + ')}
            </small>
          </span>
          <ArrowUpRight size={20} />
        </Link>
      )}
      {d.overdue > 0 && (
        <Link className="attention" to="/followups">
          <CalendarClock size={21} />
          <span>
            <strong>
              {localized(
                `${d.overdue} follow-ups need your attention`,
                `มี ${d.overdue} รายการที่ต้องติดตาม`,
              )}
            </strong>
            <small>{t('A quick check-in can move a deal forward.')}</small>
          </span>
          <ArrowUpRight size={20} />
        </Link>
      )}
      <div className="metrics">
        {metrics.map(([name, value, Icon, note, href]) => (
          <Link
            className="metric"
            to={href}
            key={name}
            aria-label={`${name}: ${value}`}
          >
            <div className="metric-top">
              <span>{name}</span>
              <Icon size={19} />
            </div>
            <strong
              className={
                name === t('Inventory cost value')
                  ? 'metric-value-money'
                  : undefined
              }
            >
              {value}
            </strong>
            <small>{note}</small>
          </Link>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="section-heading">
            <h2>{t('Recent equipment')}</h2>
            <SectionLink to="/inventory">{t('View inventory')}</SectionLink>
          </div>
          {d.recentProducts.length ? (
            d.recentProducts.map((p) => (
              <Link
                className="list-row recent-equipment-row"
                to={`/inventory/${p.id}`}
                key={p.id}
              >
                <div className="recent-equipment-thumb">
                  {p.primaryImageId ? (
                    <img
                      src={`/api/images/${p.primaryImageId}`}
                      alt={`${p.brand} ${p.model}`}
                      loading="lazy"
                    />
                  ) : (
                    <Package size={23} />
                  )}
                </div>
                <div className="grow">
                  <strong>
                    {p.brand} {p.model}
                  </strong>
                  <small>
                    {p.sku} · {p.category || t('Uncategorized')}
                  </small>
                </div>
                <div className="recent-equipment-meta">
                  <strong>{money(p.sellingPrice)}</strong>
                  <Badge value={p.status} />
                </div>
              </Link>
            ))
          ) : (
            <Empty title={t('No products yet')}>
              <Link to="/inventory/new">
                {t('Add your first equipment item.')}
              </Link>
            </Empty>
          )}
        </section>
        <section className="panel">
          <div className="section-heading">
            <h2>{t('Next conversations')}</h2>
            <SectionLink to="/followups">{t('View all')}</SectionLink>
          </div>
          {d.followups.length ? (
            d.followups.map((l) => (
              <Link className="list-row" key={l.id} to={`/sales/${l.id}`}>
                <div className="grow">
                  <strong>{l.customerName}</strong>
                  <small>{l.title}</small>
                  <small className="due-date">
                    <Clock size={12} />
                    {date(l.nextFollowUpAt)}
                  </small>
                </div>
                <ArrowUpRight size={18} />
              </Link>
            ))
          ) : (
            <Empty title={t("You're all caught up")}>
              <p>{t('No follow-ups scheduled.')}</p>
            </Empty>
          )}
        </section>
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="section-heading">
            <h2>{t('Invoices to collect')}</h2>
            <SectionLink to="/invoices?due=OVERDUE">
              {t('View all')}
            </SectionLink>
          </div>
          {d.invoices.items.length ? (
            d.invoices.items.map((invoice) => (
              <Link
                className="list-row"
                key={invoice.id}
                to={`/invoices/${invoice.id}`}
              >
                <div className="grow">
                  <strong>{invoice.customerName}</strong>
                  <small>
                    {invoice.invoiceNumber}
                    {invoice.salesContactName
                      ? ` · ${invoice.salesContactName}`
                      : ''}
                  </small>
                  <small className="due-date">
                    <Clock size={12} />
                    {invoice.dueState === 'OVERDUE'
                      ? localized(
                          `${invoice.daysOverdue} day(s) overdue`,
                          `เลยกำหนด ${invoice.daysOverdue} วัน`,
                        )
                      : invoice.daysOverdue === 0
                        ? t('Due today')
                        : localized(
                            `Due in ${-invoice.daysOverdue} day(s)`,
                            `ครบกำหนดในอีก ${-invoice.daysOverdue} วัน`,
                          )}
                  </small>
                </div>
                <div className="recent-equipment-meta">
                  <strong>
                    {formatCurrency(invoice.balanceDue, invoice.currency)}
                  </strong>
                  <Badge value={invoice.dueState} />
                </div>
              </Link>
            ))
          ) : (
            <Empty title={t('No payments waiting')}>
              <p>
                {t('No open invoices are overdue or due in the next 3 days.')}
              </p>
            </Empty>
          )}
          {d.invoices.dueSoonCount > 0 && (
            <SectionLink to="/invoices?due=DUE_SOON">
              {localized(
                `${d.invoices.dueSoonCount} due in the next 3 days`,
                `ครบกำหนดใน 3 วันนี้ ${d.invoices.dueSoonCount} ใบ`,
              )}
            </SectionLink>
          )}
        </section>
        <section className="panel">
          <div className="section-heading">
            <h2>{t('Where leads come from')}</h2>
            <small className="muted">{t('Last 90 days')}</small>
          </div>
          {d.leadSources.sources.length ? (
            <table className="lead-source-table">
              <thead>
                <tr>
                  <th>{t('Source')}</th>
                  <th>{t('Leads')}</th>
                  <th>{t('Won')}</th>
                  <th>{t('Lost')}</th>
                  <th>{t('Won value')}</th>
                </tr>
              </thead>
              <tbody>
                {d.leadSources.sources.map((row) => (
                  <tr key={row.source || 'none'}>
                    <td>{leadSourceLabel(row.source)}</td>
                    <td>{row.leads}</td>
                    <td>{row.won}</td>
                    <td>{row.lost}</td>
                    <td>{money(row.wonValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted">{t('No new leads in the last 90 days.')}</p>
          )}
          {d.leadSources.lostReasons.length > 0 && (
            <>
              <h3>{t('Why leads were lost')}</h3>
              <ul className="lost-reason-list">
                {d.leadSources.lostReasons.map((row) => (
                  <li key={row.reason || 'none'}>
                    <span>{lostReasonLabel(row.reason)}</span>
                    <strong>{row.count}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
      <section className="panel">
        <div className="section-heading">
          <h2>{t('Recent sales')}</h2>
          <SectionLink to="/inventory?status=SOLD">
            {t('View sold equipment')}
          </SectionLink>
        </div>
        {d.recentSales.length ? (
          d.recentSales.map((p) => (
            <Link className="list-row" key={p.id} to={`/inventory/${p.id}`}>
              <div className="mini-icon sold-icon">
                <CheckCheck size={21} />
              </div>
              <div className="grow">
                <strong>
                  {p.brand} {p.model}
                </strong>
                <small>{date(p.soldAt)}</small>
              </div>
              <strong>{money(p.sellingPrice)}</strong>
              <Badge value="SOLD" />
            </Link>
          ))
        ) : (
          <p className="muted">{t('Your completed sales will appear here.')}</p>
        )}
      </section>
    </>
  );
}
