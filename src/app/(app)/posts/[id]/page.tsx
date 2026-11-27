import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteComment, deletePost } from "@/app/actions";
import { ClearPostDraft } from "@/components/ClearPostDraft";
import { ReplyBox } from "@/components/ReplyBox";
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

  // 两人 20 轮上限：当前用户与楼主之间的未删除回复数（楼主本人不受限）
  const pairCommentCount = isAuthor
    ? 0
    : allComments.filter((c) => c.authorId === user.id || c.authorId === postAuthorId).length;
  const replyCapReached = !isAuthor && pairCommentCount >= 20;

  return (
    <div className="space-y-4">
      <ClearPostDraft />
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
          {isAdminUser && post.serialNo != null && (
            <span className="chip !bg-slate-900 !text-white">#{post.serialNo}</span>
          )}
          <h1 className="text-lg font-semibold">{post.title}</h1>
          {post.visibleToId && <span className="chip">仅指定人可见</span>}
          {post.hiddenByAdmin && <span className="chip bg-amber-100 text-amber-700">已被管理员隐藏</span>}
          {expired && <span className="chip">已过期</span>}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-[11px] font-medium text-slate-600">
            {post.author.nickname.slice(0, 1)}
          </span>
          <span className="font-medium text-slate-700">{post.author.nickname}</span>
          <span className="text-slate-300">·</span>
          {post.author.enrollYear ? <span>{post.author.enrollYear}级</span> : null}
          {post.author.collegeName ? <span>{post.author.collegeName}</span> : null}
          {post.author.majorName ? <span>{post.author.majorName}</span> : null}
          <span className="text-slate-300">·</span>
          <span>{post.createdAt.toLocaleString("zh-CN")}</span>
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
          <div className="flex items-center gap-3 text-xs">
            {isAuthor && (
              <Link
                href={`/posts/${post.id}/edit`}
                className="tap text-slate-600 hover:text-slate-900"
              >
                修改帖子
              </Link>
            )}
            <form action={deletePost}>
              <input type="hidden" name="postId" value={post.id} />
              <button type="submit" className="tap text-red-500 hover:text-red-600">
                {isAuthor ? "删除我的帖子" : "管理员删除此帖"}
              </button>
            </form>
          </div>
        )}
      </article>

      {/* 回复区 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">
            回复 {visibleComments.length > 0 ? `(${visibleComments.length})` : ""}
          </h2>
          {!isAuthor && (
            <span className="text-xs text-slate-400">
              你与楼主的对话 {pairCommentCount}/20
            </span>
          )}
        </div>

        {/* 回复表单 */}
        <ReplyBox
          postId={post.id}
          disabled={replyCapReached}
          capHint="你和楼主的对话已达 20 轮上限，无法继续回复"
        />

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
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-[11px] font-medium text-slate-600">
                      {c.author.nickname.slice(0, 1)}
                    </span>
                    <span className="font-medium text-slate-800">{c.author.nickname}</span>
                    {c.authorId === postAuthorId && <span className="chip">楼主</span>}
                    {c.authorId === user.id && <span className="chip !bg-slate-900 !text-white">我</span>}
                    {c.onlyAuthorVisible && (
                      <span className="chip bg-amber-100 text-amber-700">私密</span>
                    )}
                    <span className="text-slate-400">{c.createdAt.toLocaleString("zh-CN")}</span>
                  </div>
                  {(c.authorId === user.id || isAdminUser) && (
                    <form action={deleteComment}>
                      <input type="hidden" name="commentId" value={c.id} />
                      <button
                        type="submit"
                        className="tap text-xs text-red-500 hover:text-red-600"
                      >
                        删除
                      </button>
                    </form>
                  )}
                </div>
                <p className="whitespace-pre-line text-sm leading-6 text-slate-700">
                  {c.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
