/** Unread items shown in the header bell. */
export type NotificationItem = {
  id: string;
  type: 'email' | 'team_chat' | 'messenger';
  title: string;
  body: string;
  at: string;
  link: string;
  mention?: boolean;
};
export type NotificationsResponse = {
  counts: { email: number; teamChat: number; messenger: number };
  items: NotificationItem[];
};
