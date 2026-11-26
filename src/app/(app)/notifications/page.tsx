import Link from "next/link";
import { markAllRead } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function NotificationsPage() {
  const user = await requireUser();

  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const hasUnread = notifications.some((item) => !item.readAt);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">通知</h1>
        {hasUnread && (
          <form action={markAllRead}>
            <button type="submit" className="text-sm text-slate-500 hover:text-slate-700">
              全部标记已读
            </button>
          </form>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="card text-center text-sm text-slate-500">暂时没有通知</div>
      ) : (
        <div className="space-y-2">
          {notifications.map((item) => {
            const body = (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{item.title}</span>
                  {!item.readAt && <span className="h-2 w-2 rounded-full bg-red-500" />}
                </div>
                <p className="mt-1 text-sm text-slate-600">{item.body}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {item.createdAt.toLocaleString("zh-CN")}
                </p>
              </>
            );

            return item.link ? (
              <Link key={item.id} href={item.link} className="card block hover:border-slate-300">
                {body}
              </Link>
            ) : (
              <div key={item.id} className="card">
                {body}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
