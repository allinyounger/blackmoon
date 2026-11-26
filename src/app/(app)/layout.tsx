import { Nav } from "@/components/Nav";
import { requireUser } from "@/lib/auth";
import { unreadCount } from "@/lib/notify";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const unread = await unreadCount(user.id);

  return (
    <>
      <Nav nickname={user.nickname} unread={unread} isAdmin={user.role === "ADMIN"} />
      <main className="mx-auto w-full max-w-2xl px-4 py-6">{children}</main>
    </>
  );
}
