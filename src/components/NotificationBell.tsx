import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AtSign, Bell, CheckCheck, Mail, MessageCircle, MessagesSquare, ReceiptText, Store } from 'lucide-react';
import type { NotificationItem, NotificationsResponse } from '../../shared/notifications';
import { api } from '../lib';
import { getLanguage, localized, t } from '../i18n';
import { markCatalogChatRead } from '../catalogChatRead';

/** An unread customer (website / catalog) chat, tracked in this browser. */
export type UnreadCustomerChat = {
  id: string;
  visitorName: string | null;
  catalogTitle: string | null;
  lastMessage: string | null;
  lastMessageAt: string;
  lastMessageId: number;
};
type BellItem = Omit<NotificationItem, 'type'> & { type: NotificationItem['type'] | 'customer_chat' };

const icons = { email: Mail, team_chat: MessageCircle, messenger: MessagesSquare, invoice: ReceiptText, customer_chat: Store } as const;
const typeLabels = { email: 'Email', team_chat: 'Team chat', messenger: 'Messenger', invoice: 'Overdue invoice', customer_chat: 'Customer chat' } as const;
const moreLinks = { email: '/inbox', team_chat: '/chat', messenger: '/meta/inbox', invoice: '/invoices?due=OVERDUE', customer_chat: '/catalog-chats' } as const;

function timeAgo(value: string) {
  const seconds = Math.max(0, (Date.now() - new Date(value).getTime()) / 1000);
  const format = new Intl.RelativeTimeFormat(getLanguage() === 'th' ? 'th' : 'en', { numeric: 'auto' });
  if (seconds < 60) return format.format(0, 'second');
  if (seconds < 3600) return format.format(-Math.floor(seconds / 60), 'minute');
  if (seconds < 86400) return format.format(-Math.floor(seconds / 3600), 'hour');
  return format.format(-Math.floor(seconds / 86400), 'day');
}

/** Header bell: unread emails, team chat, Messenger and customer chats, with a dropdown list. */
export function NotificationBell({ customerChats }: { customerChats: UnreadCustomerChat[] }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [data, setData] = useState<NotificationsResponse | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      setData(await api<NotificationsResponse>('/notifications'));
    } catch {
      // Keep the header usable if notifications are temporarily unavailable.
    }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    const update = () => void refresh();
    window.addEventListener('corevity:email-read', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('corevity:email-read', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [refresh]);
  // Reading happens on the destination page, so re-check after navigating.
  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 1500);
    return () => window.clearTimeout(timer);
  }, [location.pathname, location.search, refresh]);
  useEffect(() => {
    if (!open) return;
    void refresh();
    const close = (event: MouseEvent) => {
      if (wrapper.current && !wrapper.current.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', escape);
    };
  }, [open, refresh]);

  const counts = {
    email: data?.counts.email ?? 0,
    team_chat: data?.counts.teamChat ?? 0,
    messenger: data?.counts.messenger ?? 0,
    invoice: data?.counts.invoice ?? 0,
    customer_chat: customerChats.length,
  };
  const total = counts.email + counts.team_chat + counts.messenger + counts.invoice + counts.customer_chat;
  const unread = counts.email + counts.team_chat + counts.messenger + counts.customer_chat;
  // Overdue invoices stay on top until paid; everything else is newest first.
  const invoiceItems: BellItem[] = (data?.items ?? []).filter((item) => item.type === 'invoice');
  const items: BellItem[] = [
    ...invoiceItems,
    ...[
    ...(data?.items ?? []).filter((item) => item.type !== 'invoice'),
    ...customerChats.map((chat) => ({
      id: `customer:${chat.id}`,
      type: 'customer_chat' as const,
      title: chat.visitorName || t('Website visitor'),
      body: chat.lastMessage || chat.catalogTitle || '',
      at: chat.lastMessageAt,
      link: `/catalog-chats?thread=${encodeURIComponent(chat.id)}`,
    })),
    ].sort((a, b) => b.at.localeCompare(a.at)),
  ];
  const shown = (type: BellItem['type']) => items.filter((item) => item.type === type).length;
  const more = (Object.keys(counts) as BellItem['type'][])
    .map((type) => ({ type, rest: counts[type] - shown(type) }))
    .filter((entry) => entry.rest > 0);

  async function markAllRead() {
    setBusy(true);
    try {
      const result = await api<{ userEmail: string; lastChatMessageId: number }>('/notifications/read-all', { method: 'POST' });
      try {
        localStorage.setItem(`corevity:chat-read:${result.userEmail}`, String(result.lastChatMessageId));
        window.dispatchEvent(new StorageEvent('storage'));
      } catch {
        // Storage may be disabled; the chat badge clears when the chat is opened.
      }
      for (const chat of customerChats) markCatalogChatRead(chat.id, chat.lastMessageId);
      window.dispatchEvent(new Event('corevity:email-read'));
      await refresh();
    } catch {
      // Leave the list as it is; the next refresh shows the real state.
    } finally {
      setBusy(false);
    }
  }
  function openItem(item: BellItem) {
    setOpen(false);
    navigate(item.link);
  }

  return (
    <div className="notification-bell" ref={wrapper}>
      <button
        type="button"
        className={`notification-bell-button${open ? ' open' : ''}`}
        aria-label={total ? `${t('Notifications')}: ${total} ${t('unread')}` : t('Notifications')}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
      >
        <Bell size={18} />
        {total > 0 && <span className="notification-bell-badge" role="status">{total > 99 ? '99+' : total}</span>}
      </button>
      {open && (
        <div className="notification-panel" role="dialog" aria-label={t('Notifications')}>
          <div className="notification-panel-head">
            <strong>{t('Notifications')}</strong>
            <button type="button" className="link-button" disabled={busy || !unread} onClick={() => void markAllRead()}>
              <CheckCheck size={15} />{t('Mark all as read')}
            </button>
          </div>
          {total === 0 ? (
            <p className="notification-empty">{t('You are all caught up. Nothing unread.')}</p>
          ) : (
            <ul className="notification-list">
              {items.map((item) => {
                const Icon = icons[item.type];
                return (
                  <li key={item.id}>
                    <button type="button" onClick={() => openItem(item)}>
                      <span className={`notification-icon ${item.type}`}><Icon size={16} /></span>
                      <span className="notification-text">
                        <span className="notification-title">
                          <strong>{item.title}</strong>
                          {item.mention && <span className="notification-mention"><AtSign size={11} />{t('mentioned you')}</span>}
                        </span>
                        <span className="notification-body">{item.body}</span>
                        <small>
                          {t(typeLabels[item.type])} ·{' '}
                          {item.type === 'invoice'
                            ? localized(`${item.daysOverdue ?? 0} day(s) overdue`, `เลยกำหนด ${item.daysOverdue ?? 0} วัน`)
                            : timeAgo(item.at)}
                        </small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {more.length > 0 && (
            <div className="notification-more">
              {more.map(({ type, rest }) => (
                <button key={type} type="button" className="link-button" onClick={() => openItem({ id: type, type, title: '', body: '', at: '', link: moreLinks[type] })}>
                  +{rest} {t(typeLabels[type])}
                </button>
              ))}
            </div>
          )}
          {counts.invoice > 0 && <p className="notification-note">{t('Overdue invoices stay here until they are paid or cancelled.')}</p>}
          {counts.messenger > 0 && <p className="notification-note">{t('Messenger is a shared inbox; open a conversation there to clear it.')}</p>}
        </div>
      )}
    </div>
  );
}
