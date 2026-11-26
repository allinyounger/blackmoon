import { prisma } from "./db";

export async function notify(
  userId: string,
  type: "MATCH" | "DIRECT" | "SYSTEM",
  title: string,
  body: string,
  link?: string
): Promise<void> {
  await prisma.notification.create({
    data: { userId, type, title, body, link },
  });
}

export async function unreadCount(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, readAt: null } });
}
