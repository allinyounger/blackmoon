import Link from "next/link";
import { deletePost, dismissMatchedPost, repushPost } from "@/app/actions";
import { AnnouncementBoard } from "@/components/AnnouncementBoard";
import { isAdmin, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sweepUserPosts } from "@/lib/matching";

export default async function HomePage() {
  const user = await requireUser();
  const isAdminUser = isAdmin(user);
  const now = Date.now();

  // 刷新匹配（保持与 /matches、/me 一致的行为）
  await sweepUserPosts(user.id);

  const [announcements, myPosts, myActiveTagRows, dismissedRows] = await Promise.all([
    prisma.announcement.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, content: true },
    }),
    // ===== 我发的帖子 =====
    prisma.post.findMany({
      where: { authorId: user.id, deletedAt: null },
      include: { tags: { include: { tag: true } } },
      orderBy: { createdAt: "desc" },
    }),
    // 我活跃公开帖的标签集合（用于匹配别人的帖子）
    prisma.postTag.findMany({
      where: {
        post: {
          authorId: user.id,
          deletedAt: null,
          visibleToId: null,
          activeUntil: { gt: new Date() },
        },
      },
      select: { tagId: true },
    }),
    prisma.dismissedPost.findMany({
      where: { userId: user.id },
      select: { postId: true },
    }),
  ]);

  const myTagIds = Array.from(new Set(myActiveTagRows.map((r) => r.tagId)));
  const dismissedIds = dismissedRows.map((r) => r.postId);

  // ===== 匹配到的别人的帖子：与我任一活跃公开帖子共享标签 =====
  const matchedPosts =
    myTagIds.length > 0
      ? await prisma.post.findMany({
          where: {
            deletedAt: null,
            authorId: { not: user.id },
            visibleToId: null,
            id: { notIn: dismissedIds },
            ...(isAdminUser ? {} : { hiddenByAdmin: null }),
            tags: { some: { tagId: { in: myTagIds } } },
          },
          include: {
            author: {
              select: { nickname: true, enrollYear: true, collegeName: true, majorName: true },
            },
            tags: { include: { tag: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        })
      : [];

  return (
    <div className="space-y-4">
      <AnnouncementBoard items={announcements} />

      {/* ===== 区块 A：我发的帖子（可增删改） ===== */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-semibold">我发的帖子</h1>
          <Link href="/posts/new" className="btn">
            + 发帖
          </Link>
        </div>

        {myPosts.length === 0 ? (
          <div className="card flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-slate-500">
              还没有发过帖子，发出第一条需求吧。带上标签，同样需求的同学会被推送给你。
            </p>
            <Link href="/posts/new" className="btn">
              去发帖
            </Link>
          </div>
        ) : (
          <div className="space-y-2">
            {myPosts.map((post) => {
              const expired = post.activeUntil.getTime() <= now;
              const isDirect = Boolean(post.visibleToId);
              return (
                <article key={post.id} className="card space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {isAdminUser && post.serialNo != null && (
                        <span className="chip !bg-slate-900 !text-white">#{post.serialNo}</span>
                      )}
                      <Link href={`/posts/${post.id}`} className="font-medium hover:underline">
                        {post.title}
                      </Link>
                    </div>
                    <span className="shrink-0 text-xs text-slate-400">
                      {post.hiddenByAdmin ? (
                        <span className="text-amber-600">被管理员隐藏</span>
                      ) : expired ? (
                        "已过期"
                      ) : (
                        `有效至 ${post.activeUntil.toLocaleDateString("zh-CN")}`
                      )}
                    </span>
                  </div>
                  <p className="line-clamp-2 whitespace-pre-line text-sm text-slate-600">
                    {post.content}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {post.tags.map(({ tag }) => (
                      <span key={tag.id} className="chip">
                        #{tag.name}
                      </span>
                    ))}
                    {isDirect && <span className="chip">仅指定人可见</span>}
                    {post.hiddenByAdmin && <span className="chip">仅自己可见</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <Link
                      href={`/posts/${post.id}/edit`}
                      className="tap text-slate-600 hover:text-slate-900"
                    >
                      修改
                    </Link>
                    {!isDirect && !post.hiddenByAdmin && (
                      <form action={repushPost}>
                        <input type="hidden" name="postId" value={post.id} />
                        <button type="submit" className="tap text-slate-600 hover:text-slate-900">
                          重新推送
                        </button>
                      </form>
                    )}
                    <form action={deletePost}>
                      <input type="hidden" name="postId" value={post.id} />
                      <button type="submit" className="tap text-red-500 hover:text-red-600">
                        删除
                      </button>
                    </form>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ===== 区块 B：匹配到的别人的帖子（可回复或移除） ===== */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">匹配到的帖子</h2>
          <span className="text-xs text-slate-400">与你的帖子标签相同</span>
        </div>

        {matchedPosts.length === 0 ? (
          <div className="card text-center text-sm text-slate-500">
            {myTagIds.length === 0
              ? "发一条带标签的帖子，就会为你匹配同样需求的同学。"
              : "暂时没有新的匹配，过段时间再来看看，或用「重新推送」扩大匹配。"}
          </div>
        ) : (
          <div className="space-y-2">
            {matchedPosts.map((post) => {
              const excerpt =
                post.content.length > 100 ? `${post.content.slice(0, 100)}…` : post.content;
              return (
                <article key={post.id} className="card space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {isAdminUser && post.serialNo != null && (
                        <span className="chip !bg-slate-900 !text-white">#{post.serialNo}</span>
                      )}
                      <Link href={`/posts/${post.id}`} className="font-medium hover:underline">
                        {post.title}
                      </Link>
                    </div>
                    <span className="shrink-0 text-xs text-slate-400">
                      {post.createdAt.toLocaleDateString("zh-CN")}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{post.author.nickname}</span>
                    {post.author.enrollYear ? ` · ${post.author.enrollYear}级` : ""}
                    {post.author.collegeName ? ` · ${post.author.collegeName}` : ""}
                  </div>
                  <p className="line-clamp-3 whitespace-pre-line text-sm text-slate-600">
                    {excerpt}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {post.tags.map(({ tag }) => (
                      <span key={tag.id} className="chip">
                        #{tag.name}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <Link
                      href={`/posts/${post.id}`}
                      className="tap text-slate-700 hover:underline"
                    >
                      查看 / 回复
                    </Link>
                    <form action={dismissMatchedPost}>
                      <input type="hidden" name="postId" value={post.id} />
                      <button type="submit" className="tap text-slate-400 hover:text-red-500">
                        不感兴趣，移除
                      </button>
                    </form>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
