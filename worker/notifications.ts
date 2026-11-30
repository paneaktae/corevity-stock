import { Hono } from 'hono';
import type { AppEnv } from './auth';
import { workspaceSalesEmails } from './services/line';
import { invoiceReminders } from './invoices';
import type { NotificationItem, NotificationsResponse } from '../shared/notifications';

/**
 * Unread items for the header bell, for the signed-in person:
 * - emails they have not opened in the CRM (team members only, not junk),
 * - team chat messages from others after their read cursor (mentions flagged),
 * - Messenger conversations with unread customer messages (shared inbox),
 * - overdue invoices where they are the sales contact (until paid or cancelled).
 * Customer catalog chats are added in the browser, where their read cursors live.
 */
const LIST_LIMIT = 8;
const snippet = (value: string | null | undefined) => (value ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);

export const notificationRoutes = new Hono<AppEnv>();

notificationRoutes.get('/', async (c) => {
  const email = c.get('email').trim().toLowerCase();
  const database = c.env.DB;
  const isMember = (await workspaceSalesEmails(c.env)).includes(email);
  const messengerOn = c.env.META_INTEGRATION_ENABLED === 'true' && c.env.META_MESSENGER_ENABLED === 'true';
  const cursor =
    (
      await database
        .prepare('SELECT last_read_message_id AS id FROM chat_read_cursors WHERE email=?')
        .bind(email)
        .first<{ id: number }>()
    )?.id ?? 0;
  const unreadEmail = 'm.in_spam=0 AND NOT EXISTS (SELECT 1 FROM email_reads r WHERE r.message_id=m.id AND r.email=?)';
  const [emailCount, emails, chatCount, chats, messengerCount, messenger, invoices] = await Promise.all([
    isMember
      ? database.prepare(`SELECT COUNT(*) AS n FROM email_messages m WHERE ${unreadEmail}`).bind(email).first<{ n: number }>()
      : null,
    isMember
      ? database
          .prepare(
            `SELECT m.id, m.from_name AS fromName, m.from_email AS fromEmail, m.subject, m.snippet, m.received_at AS receivedAt FROM email_messages m WHERE ${unreadEmail} ORDER BY m.received_at DESC LIMIT ${LIST_LIMIT}`,
          )
          .bind(email)
          .all<{ id: string; fromName: string | null; fromEmail: string; subject: string; snippet: string; receivedAt: string }>()
      : null,
    database.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE id>? AND lower(sender_email)<>?').bind(cursor, email).first<{ n: number }>(),
    database
      .prepare(
        `SELECT m.id, m.body, m.mentions, m.created_at AS createdAt, m.sender_email AS senderEmail,
          COALESCE(NULLIF(trim(s.first_name || ' ' || s.last_name), ''), m.sender_email) AS senderName
         FROM chat_messages m LEFT JOIN salespeople s ON lower(s.email)=lower(m.sender_email)
         WHERE m.id>? AND lower(m.sender_email)<>? ORDER BY m.id DESC LIMIT ${LIST_LIMIT}`,
      )
      .bind(cursor, email)
      .all<{ id: number; body: string; mentions: string; createdAt: string; senderName: string }>(),
    messengerOn
      ? database
          .prepare("SELECT COUNT(*) AS n FROM meta_conversations WHERE mode='LIVE' AND unread_count>0")
          .first<{ n: number }>()
      : null,
    messengerOn
      ? database
          .prepare(
            `SELECT c.id, c.display_name AS name, c.unread_count AS unread, c.last_message_at AS at,
              (SELECT body FROM meta_messages m WHERE m.conversation_id=c.id AND m.direction='INBOUND' ORDER BY m.created_at DESC LIMIT 1) AS body
             FROM meta_conversations c WHERE c.mode='LIVE' AND c.unread_count>0 ORDER BY c.last_message_at DESC LIMIT ${LIST_LIMIT}`,
          )
          .all<{ id: string; name: string; unread: number; at: string; body: string | null }>()
      : null,
    invoiceReminders(database, { salesEmail: email, limit: 200 }),
  ]);
  const overdueInvoices = invoices.items.filter((row) => row.dueState === 'OVERDUE');
  const items: NotificationItem[] = [
    ...(emails?.results ?? []).map((row) => ({
      id: `email:${row.id}`,
      type: 'email' as const,
      title: row.fromName || row.fromEmail,
      body: snippet(row.subject || row.snippet),
      at: row.receivedAt,
      link: `/inbox?message=${encodeURIComponent(row.id)}`,
    })),
    ...chats.results.map((row) => {
      let mention: boolean;
      try {
        mention = (JSON.parse(row.mentions || '[]') as { email?: string }[]).some(
          (entry) => entry.email?.toLowerCase() === email,
        );
      } catch {
        mention = false;
      }
      return {
        id: `chat:${row.id}`,
        type: 'team_chat' as const,
        title: row.senderName,
        body: snippet(row.body),
        at: row.createdAt,
        link: '/chat',
        mention,
      };
    }),
    ...(messenger?.results ?? []).map((row) => ({
      id: `messenger:${row.id}`,
      type: 'messenger' as const,
      title: row.name,
      body: snippet(row.body) || `${row.unread}`,
      at: row.at,
      link: '/meta/inbox',
    })),
    ...overdueInvoices.slice(0, LIST_LIMIT).map((row) => ({
      id: `invoice:${row.id}`,
      type: 'invoice' as const,
      title: `${row.invoiceNumber} · ${row.customerName}`,
      body: `${row.currency} ${row.balanceDue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      at: `${row.dueDate}T00:00:00+07:00`,
      link: `/invoices/${row.id}`,
      daysOverdue: row.daysOverdue,
    })),
  ];
  const response: NotificationsResponse = {
    counts: {
      email: emailCount?.n ?? 0,
      teamChat: chatCount?.n ?? 0,
      messenger: messengerCount?.n ?? 0,
      invoice: overdueInvoices.length,
    },
    items,
  };
  return c.json(response);
});

/**
 * Marks this person's emails and team chat as read. Messenger is a shared
 * inbox and customer chats are tracked in the browser, so they are left alone.
 */
notificationRoutes.post('/read-all', async (c) => {
  const email = c.get('email').trim().toLowerCase();
  const database = c.env.DB;
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [
    database
      .prepare(
        `INSERT INTO chat_read_cursors(email,last_read_message_id,updated_at)
         SELECT ?, COALESCE(MAX(id),0), ? FROM chat_messages WHERE 1
         ON CONFLICT(email) DO UPDATE SET last_read_message_id=excluded.last_read_message_id, updated_at=excluded.updated_at
         WHERE excluded.last_read_message_id>chat_read_cursors.last_read_message_id`,
      )
      .bind(email, now),
  ];
  if ((await workspaceSalesEmails(c.env)).includes(email))
    statements.push(
      database
        .prepare(
          'INSERT OR IGNORE INTO email_reads(message_id,email,read_at) SELECT id, ?, ? FROM email_messages WHERE in_spam=0',
        )
        .bind(email, now),
    );
  await database.batch(statements);
  const latest = await database.prepare('SELECT COALESCE(MAX(id),0) AS id FROM chat_messages').first<{ id: number }>();
  // The team chat badge keeps its own browser cursor; the client moves it to this id.
  return c.json({ ok: true, userEmail: email, lastChatMessageId: latest?.id ?? 0 });
});
