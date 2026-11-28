import { deleteNotification, markAllRead, markNotificationRead } from "@/app/actions";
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

            // 点击即视为已读：标记该条通知后再跳转到目标页
            return (
              <article key={item.id} className="card">
                <div className="flex items-start gap-3">
                  <form action={markNotificationRead} className="min-w-0 flex-1">
                    <input type="hidden" name="notificationId" value={item.id} />
                    <button type="submit" className="block w-full cursor-pointer text-left">
                      {body}
                    </button>
                  </form>
                  <form action={deleteNotification} className="shrink-0">
                    <input type="hidden" name="notificationId" value={item.id} />
                    <button type="submit" className="tap text-xs text-slate-400 hover:text-red-500">
                      删除
                    </button>
                  </form>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
