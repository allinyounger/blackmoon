import { isAdmin, isSuperAdmin, requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AdminTabs } from "@/components/AdminTabs";
import { CopyButton } from "@/components/CopyButton";
import {
  addTag,
  adminDeletePost,
  adminHidePost,
  adminShowPost,
  approveTagRequest,
  createInvites,
  deleteTag,
  rejectTagRequest,
  revokeInvite,
  setUserRole,
  toggleTag,
  updateTag,
} from "../actions";

export default async function AdminTagsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const me = await requireAdmin();
  const { error, notice } = await searchParams;
  const isSuper = isSuperAdmin(me);
  const isAnyAdmin = isAdmin(me);

  const [pending, tags, admins, invites] = await Promise.all([
    prisma.tagRequest.findMany({
      where: { status: "PENDING" },
      include: { user: { select: { nickname: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.tag.findMany({
      include: { _count: { select: { posts: true } } },
      orderBy: [{ isActive: "desc" }, { category: "asc" }, { name: "asc" }],
    }),
    prisma.user.findMany({
      where: { role: { in: ["ADMIN", "SUPER_ADMIN"] } },
      select: { nickname: true, role: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.inviteCode.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  // 可用邀请码：未过期且未用完，用于「一键复制全部」
  const availableInviteCodes = invites
    .filter((inv) => {
      const expired = inv.expiresAt && inv.expiresAt.getTime() < Date.now();
      return !expired && inv.usedCount < inv.maxUses;
    })
    .map((inv) => inv.code);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">标签管理</h1>
        <p className="mt-1 text-xs text-slate-500">
          用户发帖必须选择标签。这里可以新增标签、停用标签，并审批用户提交的新标签申请。
        </p>
      </div>

      <AdminTabs current="tags" isSuper={isSuper} />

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

      {/* 邀请码管理 */}
      <section id="invites" className="card space-y-3">
        <h2 className="font-medium">邀请码管理</h2>
        <p className="text-xs text-slate-500">
          邀请码是用户注册的唯一凭证。可以批量生成、设置每个码能被几个人使用、以及过期时间。
        </p>

        <form action={createInvites} className="grid gap-2 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs text-slate-500">数量</label>
            <input
              name="count"
              type="number"
              className="input"
              min={1}
              max={50}
              defaultValue={1}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">每人码可用次数</label>
            <input
              name="uses"
              type="number"
              className="input"
              min={1}
              max={100}
              defaultValue={1}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">有效期（天，留空=永不过期）</label>
            <input
              name="days"
              type="number"
              className="input"
              min={1}
              max={365}
              placeholder="不填=永久"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">备注</label>
            <input name="note" className="input" placeholder="给2023级用" maxLength={30} />
          </div>
          <div className="sm:col-span-4">
            <button type="submit" className="btn">
              生成邀请码
            </button>
          </div>
        </form>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">最近 50 个邀请码</span>
            <div className="flex items-center gap-3">
              <CopyButton
                text={availableInviteCodes.join("\n")}
                label="复制全部可用码"
                copiedLabel="已复制全部"
                disabled={availableInviteCodes.length === 0}
                className="text-xs text-slate-500 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
              />
              <span className="text-xs text-slate-400">共 {invites.length} 个</span>
            </div>
          </div>

          {invites.length === 0 ? (
            <div className="rounded-lg bg-slate-50 px-3 py-4 text-center text-sm text-slate-500">
              还没有邀请码，生成一个发给新同学吧
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">邀请码</th>
                    <th className="px-3 py-2 text-left font-medium">状态</th>
                    <th className="px-3 py-2 text-left font-medium">使用</th>
                    <th className="px-3 py-2 text-left font-medium">备注</th>
                    <th className="px-3 py-2 text-left font-medium">过期</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invites.map((inv) => {
                    const isExpired = inv.expiresAt && inv.expiresAt.getTime() < Date.now();
                    const isUsedUp = inv.usedCount >= inv.maxUses;
                    const status = isExpired
                      ? { label: "已过期", cls: "text-slate-400" }
                      : isUsedUp
                        ? { label: "已用完", cls: "text-slate-400" }
                        : { label: "可用", cls: "text-green-600" };

                    return (
                      <tr key={inv.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono font-medium">{inv.code}</td>
                        <td className={`px-3 py-2 text-xs ${status.cls}`}>{status.label}</td>
                        <td className="px-3 py-2 text-xs text-slate-500">
                          {inv.usedCount}/{inv.maxUses}
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-500">
                          {inv.note || "—"}
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-400">
                          {inv.expiresAt
                            ? inv.expiresAt.toLocaleDateString("zh-CN")
                            : "永不过期"}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-3">
                            <CopyButton
                              text={inv.code}
                              label="复制"
                              copiedLabel="已复制"
                              className="text-xs text-slate-500 hover:text-slate-900"
                            />
                            <form action={revokeInvite}>
                              <input type="hidden" name="code" value={inv.code} />
                              <button
                                type="submit"
                                className="text-xs text-red-500 hover:text-red-600"
                                title="撤销此邀请码"
                              >
                                撤销
                              </button>
                            </form>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 超级管理员：设置管理员 */}
      {isSuper && (
        <section className="card space-y-3">
          <h2 className="font-medium">设置管理员</h2>

          <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            你是超级管理员，可以把任何用户升级为管理员，或取消其他人的管理员身份。
            管理员和超级管理员权限基本一致，唯一差别是管理员不能设置其他管理员。
          </div>

          <div className="space-y-2">
            <div className="text-xs text-slate-500">当前管理员（{admins.length}）</div>
            <div className="flex flex-wrap gap-2">
              {admins.map((a) => (
                <span
                  key={a.nickname}
                  className={`chip ${
                    a.role === "SUPER_ADMIN" ? "!bg-amber-100 !text-amber-700" : ""
                  }`}
                >
                  {a.nickname}
                  {a.role === "SUPER_ADMIN" ? " 超级" : ""}
                </span>
              ))}
            </div>
          </div>

          <form action={setUserRole} className="flex flex-wrap gap-2">
            <input
              name="nickname"
              className="input flex-1"
              placeholder="用户昵称"
              required
            />
            <select name="role" className="input w-32" defaultValue="ADMIN">
              <option value="ADMIN">设为管理员</option>
              <option value="SUPER_ADMIN">设为超级管理员</option>
              <option value="USER">取消管理员</option>
            </select>
            <button type="submit" className="btn">
              保存
            </button>
          </form>
        </section>
      )}

      {/* 管理员帖子操作区 */}
      {isAnyAdmin && (
        <section className="card space-y-3">
          <h2 className="font-medium">帖子管理</h2>
          <p className="text-xs text-slate-500">
            输入帖子 ID 可以对帖子执行强制操作。帖子 ID 就是帖子详情页 URL 里 <code className="rounded bg-slate-100 px-1">/posts/</code> 后面那段。
          </p>

          <div className="grid gap-2 sm:grid-cols-3">
            <form action={adminHidePost} className="flex gap-2">
              <input name="postId" className="input flex-1" placeholder="帖子 ID" required />
              <button type="submit" className="btn-outline shrink-0 text-amber-700 border-amber-300">
                隐藏
              </button>
            </form>
            <form action={adminShowPost} className="flex gap-2">
              <input name="postId" className="input flex-1" placeholder="帖子 ID" required />
              <button type="submit" className="btn-outline shrink-0 text-green-700 border-green-300">
                恢复
              </button>
            </form>
            <form action={adminDeletePost} className="flex gap-2">
              <input name="postId" className="input flex-1" placeholder="帖子 ID" required />
              <button type="submit" className="btn-outline shrink-0 text-red-600 border-red-300">
                删除
              </button>
            </form>
          </div>
        </section>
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
