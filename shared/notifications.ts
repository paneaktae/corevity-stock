/** Unread items shown in the header bell. */
export type NotificationItem = {
  id: string;
  type: 'email' | 'team_chat' | 'messenger' | 'invoice';
  title: string;
  body: string;
  at: string;
  link: string;
  mention?: boolean;
  /** Overdue invoices: days past the due date. */
  daysOverdue?: number;
};
export type NotificationsResponse = {
  /** `invoice` counts overdue invoices where this person is the sales contact; they clear when paid or cancelled, not by reading. */
  counts: { email: number; teamChat: number; messenger: number; invoice: number };
  items: NotificationItem[];
};
