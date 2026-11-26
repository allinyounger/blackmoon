import Link from "next/link";
import { logout } from "@/app/actions";

export function Nav({
  nickname,
  unread,
  isAdmin,
}: {
  nickname: string;
  unread: number;
  isAdmin: boolean;
}) {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-3">
        <Link href="/" className="text-base font-semibold">
          校内论坛
        </Link>
        <nav className="ml-auto flex items-center gap-3 text-sm text-slate-600">
          <Link href="/matches" className="hover:text-slate-900">
            匹配
          </Link>
          {isAdmin && (
            <Link href="/admin/ids" className="hover:text-slate-900">
              管理
            </Link>
          )}
          <Link href="/notifications" className="relative hover:text-slate-900">
            通知
            {unread > 0 && (
              <span className="absolute -right-3 -top-2 inline-flex min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-medium leading-4 text-white">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>
          <Link href="/me" className="max-w-20 truncate hover:text-slate-900">
            {nickname}
          </Link>
          <form action={logout}>
            <button type="submit" className="text-slate-400 hover:text-slate-600">
              退出
            </button>
          </form>
        </nav>
      </div>
    </header>
  );
}
