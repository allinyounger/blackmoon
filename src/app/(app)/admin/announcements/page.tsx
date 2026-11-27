import { isSuperAdmin, requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AdminTabs } from "@/components/AdminTabs";
import { SubmitButton } from "@/components/SubmitButton";
import {
  createAnnouncement,
  deleteAnnouncement,
  toggleAnnouncement,
  updateAnnouncement,
} from "../actions";

export default async function AdminAnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const me = await requireSuperAdmin();
  const { error, notice } = await searchParams;

  const announcements = await prisma.announcement.findMany({
    orderBy: { createdAt: "asc" },
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">公告管理</h1>
        <p className="mt-1 text-xs text-slate-500">
          公告显示在首页最上方，所有登录用户可见。只有超级管理员可以发布、修改、下线或删除。
        </p>
      </div>

      <AdminTabs current="announcements" isSuper={isSuperAdmin(me)} />

      {error && (
        <div
          role="alert"
          className="animate-fade-in rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="animate-fade-in rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700"
        >
          {notice}
        </div>
      )}

      <form action={createAnnouncement} className="card space-y-2">
        <h2 className="font-medium">发布公告</h2>
        <textarea
          name="content"
          className="input min-h-24"
          maxLength={500}
          placeholder="写点什么，比如论坛使用规则、重要提醒……"
          required
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-400">最多 500 字，回车换行会保留</span>
          <SubmitButton pendingText="发布中…">发布</SubmitButton>
        </div>
      </form>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">全部公告</h2>
          <span className="text-xs text-slate-400">
            上线 {announcements.filter((item) => item.isActive).length} / 共 {announcements.length}
          </span>
        </div>

        {announcements.length === 0 ? (
          <div className="card text-center text-sm text-slate-500">
            还没有公告，先发一条吧。
          </div>
        ) : (
          announcements.map((item) => (
            <article key={item.id} className="card space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {item.isActive ? (
                  <span className="chip !bg-green-100 !text-green-700">已上线</span>
                ) : (
                  <span className="chip">已下线</span>
                )}
                <span className="text-slate-400">
                  更新于 {item.updatedAt.toLocaleString("zh-CN")}
                </span>
                <div className="ml-auto flex items-center gap-3">
                  <form action={toggleAnnouncement}>
                    <input type="hidden" name="id" value={item.id} />
                    <button
                      type="submit"
                      className="tap text-xs text-slate-500 hover:text-slate-900"
                    >
                      {item.isActive ? "下线" : "上线"}
                    </button>
                  </form>
                  <form action={deleteAnnouncement}>
                    <input type="hidden" name="id" value={item.id} />
                    <button
                      type="submit"
                      className="tap text-xs text-red-500 hover:text-red-600"
                    >
                      删除
                    </button>
                  </form>
                </div>
              </div>

              <p className="whitespace-pre-line text-sm leading-6 text-slate-700">
                {item.content}
              </p>

              <details className="rounded-lg border border-slate-200 px-3 py-2">
                <summary className="cursor-pointer text-xs text-slate-500">编辑内容</summary>
                <form action={updateAnnouncement} className="mt-2 space-y-2">
                  <input type="hidden" name="id" value={item.id} />
                  <textarea
                    name="content"
                    className="input min-h-24"
                    maxLength={500}
                    defaultValue={item.content}
                    required
                  />
                  <SubmitButton className="btn-outline" pendingText="保存中…">
                    保存
                  </SubmitButton>
                </form>
              </details>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
