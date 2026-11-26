import Link from "next/link";
import { notFound } from "next/navigation";
import { createComment, deleteComment, deletePost } from "@/app/actions";
import { isAdmin, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function PostDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { id } = await params;
  const { error, notice } = await searchParams;
  const user = await requireUser();
  const isAdminUser = isAdmin(user);

  const post = await prisma.post.findUnique({
    where: { id },
    include: {
      tags: { include: { tag: true } },
      author: {
        select: {
          id: true,
          nickname: true,
          enrollYear: true,
          collegeName: true,
          majorName: true,
        },
      },
      members: { select: { groupId: true } },
    },
  });

  if (!post || post.deletedAt) notFound();

  const isAuthor = post.authorId === user.id;
  const isRecipient = post.visibleToId === user.id;

  // 可见性检查
  // 1. visibleToId 指定了 → 仅作者+指定人能看
  // 2. hiddenByAdmin → 仅作者+管理员能看
  if (post.visibleToId && !isAuthor && !isRecipient) notFound();
  if (post.hiddenByAdmin && !isAuthor && !isAdminUser) notFound();

  let sharesGroup = false;
  if (post.members.length > 0) {
    const shared = await prisma.matchGroupMember.findFirst({
      where: {
        userId: user.id,
        groupId: { in: post.members.map((m) => m.groupId) },
      },
      select: { id: true },
    });
    sharesGroup = Boolean(shared);
  }

  const canSeeContact = isAuthor || isRecipient || sharesGroup;
  const expired = post.activeUntil.getTime() <= Date.now();

  // 读取回复
  const allComments = await prisma.comment.findMany({
    where: { postId: id, deletedAt: null },
    include: {
      author: { select: { id: true, nickname: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  // 回复可见性：
  // - onlyAuthorVisible=false → 所有人可见（包括浏览帖子的人）
  // - onlyAuthorVisible=true → 仅楼主(post author) + 回复者自己 + 管理员可见
  const postAuthorId = post.authorId;
  const visibleComments = allComments.filter((c) => {
    if (!c.onlyAuthorVisible) return true;
    if (isAdminUser) return true;
    if (c.authorId === user.id) return true;
    if (postAuthorId === user.id) return true;
    return false;
  });

  return (
    <div className="space-y-4">
      <Link href="/" className="text-sm text-slate-500 hover:text-slate-700">
        ← 返回
      </Link>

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

      <article className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold">{post.title}</h1>
          {post.visibleToId && <span className="chip">仅指定人可见</span>}
          {post.hiddenByAdmin && <span className="chip bg-amber-100 text-amber-700">已被管理员隐藏</span>}
          {expired && <span className="chip">已过期</span>}
        </div>

        <div className="text-xs text-slate-400">
          {post.author.nickname}
          {post.author.enrollYear ? ` · ${post.author.enrollYear}级` : ""}
          {post.author.collegeName ? ` · ${post.author.collegeName}` : ""}
          {post.author.majorName ? ` · ${post.author.majorName}` : ""}
          {" · "}
          {post.createdAt.toLocaleString("zh-CN")}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {post.tags.map(({ tag }) => (
            <Link key={tag.id} href={`/?tag=${encodeURIComponent(tag.slug)}`} className="chip">
              #{tag.name}
            </Link>
          ))}
        </div>

        <p className="whitespace-pre-line text-sm leading-7 text-slate-700">{post.content}</p>

        {post.contact && (
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
            {canSeeContact ? (
              <>
                <span className="text-slate-500">联系方式：</span>
                <span className="font-medium">{post.contact}</span>
              </>
            ) : (
              <span className="text-slate-400">匹配成功后可见联系方式</span>
            )}
          </div>
        )}

        {(isAuthor || isAdminUser) && (
          <form action={deletePost}>
            <input type="hidden" name="postId" value={post.id} />
            <button type="submit" className="text-xs text-red-500 hover:text-red-600">
              {isAuthor ? "删除我的帖子" : "管理员删除此帖"}
            </button>
          </form>
        )}
      </article>

      {/* 回复区 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">回复 {visibleComments.length > 0 ? `(${visibleComments.length})` : ""}</h2>
        </div>

        {/* 回复表单 */}
        <form action={createComment} className="card space-y-2">
          <input type="hidden" name="postId" value={post.id} />
          <textarea
            name="content"
            className="input min-h-[80px]"
            placeholder="写个回复..."
            maxLength={500}
            required
          />
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              <input type="checkbox" name="onlyAuthorVisible" className="h-3.5 w-3.5" />
              仅楼主可见（私密回复）
            </label>
            <button type="submit" className="btn">
              回复
            </button>
          </div>
        </form>

        {/* 回复列表 */}
        {visibleComments.length === 0 ? (
          <div className="card text-center text-sm text-slate-500">还没有回复，抢沙发吧</div>
        ) : (
          <div className="space-y-2">
            {visibleComments.map((c) => (
              <div
                key={c.id}
                className={`card space-y-1.5 ${
                  c.onlyAuthorVisible ? "border-amber-200 bg-amber-50" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-500">
                    <span className="font-medium text-slate-700">{c.author.nickname}</span>
                    {c.authorId === postAuthorId && <span className="chip">楼主</span>}
                    {c.onlyAuthorVisible && <span className="chip bg-amber-100 text-amber-700">私密</span>}
                    <span>{c.createdAt.toLocaleString("zh-CN")}</span>
                  </div>
                  {(c.authorId === user.id || isAdminUser) && (
                    <form action={deleteComment}>
                      <input type="hidden" name="commentId" value={c.id} />
                      <button type="submit" className="text-xs text-red-500 hover:text-red-600">
                        删除
                      </button>
                    </form>
                  )}
                </div>
                <p className="whitespace-pre-line text-sm leading-6 text-slate-700">{c.content}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
