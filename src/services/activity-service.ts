import type { ActivityKind, ActivityLog, AppNotification } from "@/lib/types";
import { uid } from "@/lib/utils";
import { repos } from "./repositories";

export const activityService = {
  list: (userId: string) => repos.activity.list(userId),
  log(userId: string, kind: ActivityKind, message: string, extra: Partial<ActivityLog> = {}) {
    return repos.activity.create({
      id: uid("act"),
      userId,
      kind,
      message,
      createdAt: new Date().toISOString(),
      ...extra,
    });
  },
};

export const notificationService = {
  list: (userId: string) => repos.notifications.list(userId),
  push(userId: string, title: string, body: string, orderId?: string) {
    const n: AppNotification = {
      id: uid("ntf"),
      userId,
      title,
      body,
      read: false,
      orderId: orderId ?? null,
      createdAt: new Date().toISOString(),
    };
    return repos.notifications.create(n);
  },
  markRead: (id: string) => repos.notifications.update(id, { read: true }),
  async markAllRead(userId: string) {
    const all = await repos.notifications.list(userId);
    await Promise.all(all.filter((n) => !n.read).map((n) => repos.notifications.update(n.id, { read: true })));
  },
};
