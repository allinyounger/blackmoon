import Link from "next/link";

export type AdminTabKey = "ids" | "tags" | "announcements" | "users";

const TABS: { key: AdminTabKey; href: string; label: string; superOnly?: boolean }[] = [
  { key: "ids", href: "/admin/ids", label: "学号代码" },
  { key: "tags", href: "/admin/tags", label: "标签与管理员" },
  { key: "announcements", href: "/admin/announcements", label: "公告", superOnly: true },
  { key: "users", href: "/admin/users", label: "用户", superOnly: true },
];

export function AdminTabs({ current, isSuper }: { current: AdminTabKey; isSuper: boolean }) {
  return (
    <nav className="flex gap-4 text-sm" aria-label="后台导航">
      {TABS.filter((tab) => !tab.superOnly || isSuper).map((tab) => {
        const active = tab.key === current;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`nav-link ${active ? "font-medium text-slate-900" : "text-slate-500"}`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
