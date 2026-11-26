import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  addTag,
  approveTagRequest,
  deleteTag,
  rejectTagRequest,
  toggleTag,
  updateTag,
} from "../actions";

export default async function AdminTagsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  await requireAdmin();
  const { error, notice } = await searchParams;

  const [pending, tags] = await Promise.all([
    prisma.tagRequest.findMany({
      where: { status: "PENDING" },
      include: { user: { select: { nickname: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.tag.findMany({
      include: { _count: { select: { posts: true } } },
      orderBy: [{ isActive: "desc" }, { category: "asc" }, { name: "asc" }],
    }),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">标签管理</h1>
        <p className="mt-1 text-xs text-slate-500">
          用户发帖必须选择标签。这里可以新增标签、停用标签，并审批用户提交的新标签申请。
        </p>
      </div>

      <div className="flex gap-4 text-sm">
        <Link href="/admin/ids" className="text-slate-500 hover:text-slate-700">
          学号代码
        </Link>
        <span className="font-medium text-slate-900">标签</span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
          {notice}
        </div>
      )}

      <form action={addTag} className="card space-y-2">
        <h2 className="font-medium">添加标签</h2>
        <div className="flex gap-2">
          <input name="name" className="input" maxLength={12} placeholder="标签名称" required />
          <input
            name="category"
            className="input w-32"
            maxLength={10}
            placeholder="分类（选填）"
          />
          <button type="submit" className="btn shrink-0">
            添加
          </button>
        </div>
      </form>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">待审批申请</h2>
          <span className="text-xs text-slate-400">{pending.length} 条</span>
        </div>

        {pending.length === 0 ? (
          <div className="card text-center text-sm text-slate-500">没有待审批的申请</div>
        ) : (
          pending.map((request) => (
            <div key={request.id} className="card space-y-2">
              <div className="flex items-center gap-2">
                <span className="chip">{request.category ?? "未分类"}</span>
                <span className="font-medium">{request.name}</span>
                <span className="text-xs text-slate-400">
                  {request.user.nickname} · {request.createdAt.toLocaleString("zh-CN")}
                </span>
              </div>
              {request.reason && (
                <p className="text-sm text-slate-600">理由：{request.reason}</p>
              )}
              <div className="flex gap-2">
                <form action={approveTagRequest}>
                  <input type="hidden" name="requestId" value={request.id} />
                  <button type="submit" className="btn">
                    通过并创建
                  </button>
                </form>
                <form action={rejectTagRequest}>
                  <input type="hidden" name="requestId" value={request.id} />
                  <button type="submit" className="btn-outline">
                    拒绝
                  </button>
                </form>
              </div>
            </div>
          ))
        )}
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">全部标签</h2>
          <span className="text-xs text-slate-400">
            启用 {tags.filter((tag) => tag.isActive).length} / 共 {tags.length}
          </span>
        </div>

        {tags.length === 0 ? (
          <div className="card text-center text-sm text-slate-500">还没有标签</div>
        ) : (
          <div className="card divide-y divide-slate-100">
            {tags.map((tag) => (
              <div key={tag.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className={`font-medium ${tag.isActive ? "" : "text-slate-400"}`}>
                      {tag.name}
                    </span>
                    <span className="text-xs text-slate-400">
                      {tag.category ?? "未分类"} · {tag._count.posts} 篇帖子
                    </span>
                    {tag.isActive ? (
                      <span className="text-xs text-green-600">启用</span>
                    ) : (
                      <span className="text-xs text-slate-400">已停用</span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <form action={toggleTag}>
                      <input type="hidden" name="tagId" value={tag.id} />
                      <button
                        type="submit"
                        className="text-xs text-slate-500 hover:text-slate-900"
                      >
                        {tag.isActive ? "停用" : "启用"}
                      </button>
                    </form>
                    <form action={deleteTag}>
                      <input type="hidden" name="tagId" value={tag.id} />
                      <button type="submit" className="text-xs text-red-500 hover:text-red-600">
                        删除
                      </button>
                    </form>
                  </div>
                </div>

                <details className="rounded-lg border border-slate-200 px-3 py-2">
                  <summary className="cursor-pointer text-xs text-slate-500">
                    编辑名称 / 分类
                  </summary>
                  <form action={updateTag} className="mt-2 flex gap-2">
                    <input type="hidden" name="tagId" value={tag.id} />
                    <input
                      name="name"
                      className="input"
                      maxLength={12}
                      defaultValue={tag.name}
                      required
                    />
                    <input
                      name="category"
                      className="input w-32"
                      maxLength={10}
                      defaultValue={tag.category ?? ""}
                      placeholder="分类（选填）"
                    />
                    <button type="submit" className="btn-outline shrink-0">
                      保存
                    </button>
                  </form>
                  <p className="mt-1 text-xs text-slate-400">
                    改名不影响已发布帖子的标签归属；链接标识（slug）保持不变。
                  </p>
                </details>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
