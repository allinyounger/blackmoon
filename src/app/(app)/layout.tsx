import { Nav } from "@/components/Nav";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { unreadCount } from "@/lib/notify";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    // 这里 requireUser 在每个子页面里处理，layout 保持轻量
    return <main className="mx-auto w-full max-w-2xl px-4 py-6">{children}</main>;
  }
  const unread = await unreadCount(user.id);

  return (
    <>
      <Nav nickname={user.nickname} unread={unread} isAdmin={isAdmin(user)} />
      <main className="mx-auto w-full max-w-2xl px-4 py-6">{children}</main>
    </>
  );
}
