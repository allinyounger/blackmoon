import Link from "next/link";
import { bindStudentNo, changePassword, deletePost } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function MePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { error, notice } = await searchParams;
  const user = await requireUser();

  const posts = await prisma.post.findMany({
    where: { authorId: user.id, deletedAt: null },
    include: { tags: { include: { tag: true } } },
    orderBy: { createdAt: "desc" },
  });

  const needBind = user.authLevel === "INVITE" && !user.studentNo;

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">我的</h1>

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

      <section className="card space-y-1 text-sm">
        <div className="text-base font-medium">
          {user.nickname}
          {user.role === "SUPER_ADMIN" && (
            <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700">
              超级管理员
            </span>
          )}
          {user.role === "ADMIN" && (
            <span className="ml-2 rounded bg-blue-100 px-1.5 py-0.5 text-xs text-blue-700">
              管理员
            </span>
          )}
        </div>
        <div className="text-slate-500">
          {user.authLevel === "STUDENT" ? (
            <>
              {user.studentNo}
              {user.enrollYear ? ` · ${user.enrollYear}级` : ""}
              {user.collegeName ? ` · ${user.collegeName}` : ""}
              {user.majorName ? ` · ${user.majorName}` : ""}
              {user.classNo !== null ? ` · ${user.classNo}班` : ""}
            </>
          ) : (
            <span className="text-amber-600">邀请码账号</span>
          )}
        </div>
      </section>

      {needBind && (
        <section className="card space-y-3">
          <div>
            <h2 className="font-medium">绑定学号</h2>
            <p className="mt-1 text-xs text-slate-500">
              发帖子前需要先绑定你的学号。绑定后身份就与你的学校绑定。
            </p>
          </div>
          <form action={bindStudentNo} className="space-y-3">
            <div>
              <input
                name="studentNo"
                className="input"
                inputMode="numeric"
                placeholder="12 位数字学号"
                required
              />
              <p className="mt-1 text-xs text-slate-400">
                共 12 位：年份 4 位 + 学院 2 位 + 专业 2 位 + 班级 2 位 + 学号 2 位
              </p>
            </div>
            <button type="submit" className="btn">
              绑定学号
            </button>
          </form>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="font-medium">修改密码</h2>
        <form action={changePassword} className="space-y-3">
          <input
            name="oldPassword"
            type="password"
            className="input"
            placeholder="原密码"
            autoComplete="current-password"
            required
          />
          <input
            name="newPassword"
            type="password"
            className="input"
            placeholder="新密码（至少 8 位）"
            autoComplete="new-password"
            minLength={8}
            required
          />
          <button type="submit" className="btn">
            保存
          </button>
        </form>
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">我发布的帖子</h2>
          <Link href="/posts/new" className="btn-outline">
            发帖
          </Link>
        </div>

        {posts.length === 0 ? (
          <div className="card text-center text-sm text-slate-500">还没有发过帖子</div>
        ) : (
          posts.map((post) => (
            <div key={post.id} className="card space-y-2">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/posts/${post.id}`} className="font-medium hover:underline">
                  {post.title}
                </Link>
                <span className="shrink-0 text-xs text-slate-400">
                  {post.hiddenByAdmin ? (
                    <span className="text-amber-600">已被管理员隐藏</span>
                  ) : post.activeUntil.getTime() <= Date.now() ? (
                    "已过期"
                  ) : (
                    `有效至 ${post.activeUntil.toLocaleDateString("zh-CN")}`
                  )}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {post.tags.map(({ tag }) => (
                  <span key={tag.id} className="chip">
                    {tag.name}
                  </span>
                ))}
                {post.visibleToId && <span className="chip">仅指定人可见</span>}
                {post.hiddenByAdmin && <span className="chip">仅自己可见</span>}
              </div>
              <form action={deletePost}>
                <input type="hidden" name="postId" value={post.id} />
                <button type="submit" className="text-xs text-red-500 hover:text-red-600">
                  删除
                </button>
              </form>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
