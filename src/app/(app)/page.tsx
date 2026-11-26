import Link from "next/link";
import { adminHidePost, adminShowPost, deletePost } from "@/app/actions";
import { PostCard } from "@/components/PostCard";
import { isAdmin, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ tag?: string }>;
}) {
  const user = await requireUser();
  const isAdminUser = isAdmin(user);
  const { tag } = await searchParams;
  const now = new Date();

  const [tags, posts] = await Promise.all([
    prisma.tag.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    prisma.post.findMany({
      where: {
        deletedAt: null,
        visibleToId: null,
        activeUntil: { gt: now },
        ...(isAdminUser ? {} : { hiddenByAdmin: null }),
        ...(tag ? { tags: { some: { tag: { slug: tag } } } } : {}),
      },
      include: {
        tags: { include: { tag: true } },
        author: { select: { nickname: true, enrollYear: true, collegeName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  const activeTag = tag ? tags.find((t) => t.slug === tag) : undefined;

  // 给管理员补充查询被隐藏的帖子（数量少时直接查）
  const hiddenPosts = isAdminUser
    ? await prisma.post.findMany({
        where: { deletedAt: null, hiddenByAdmin: { not: null } },
        include: {
          tags: { include: { tag: true } },
          author: { select: { nickname: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      })
    : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">
          {activeTag ? `#${activeTag.name}` : "最新帖子"}
        </h1>
        <Link href="/posts/new" className="btn">
          发帖
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          href="/"
          className={`chip ${!tag ? "!bg-slate-900 !text-white" : ""}`}
        >
          全部
        </Link>
        {tags.map((item) => (
          <Link
            key={item.id}
            href={`/?tag=${encodeURIComponent(item.slug)}`}
            className={`chip ${tag === item.slug ? "!bg-slate-900 !text-white" : ""}`}
          >
            {item.name}
          </Link>
        ))}
      </div>

      {posts.length === 0 && hiddenPosts.length === 0 ? (
        <div className="card text-center text-sm text-slate-500">
          这里还没有帖子，发一条试试吧。
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <div key={post.id} className="relative">
              <PostCard post={post} />
              {isAdminUser && (
                <div className="absolute right-2 top-2 flex gap-2 text-xs">
                  <form action={adminHidePost}>
                    <input type="hidden" name="postId" value={post.id} />
                    <button type="submit" className="rounded bg-amber-100 px-2 py-1 text-amber-700 hover:bg-amber-200">
                      隐藏
                    </button>
                  </form>
                  <form action={deletePost}>
                    <input type="hidden" name="postId" value={post.id} />
                    <button type="submit" className="rounded bg-red-100 px-2 py-1 text-red-700 hover:bg-red-200">
                      删除
                    </button>
                  </form>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {isAdminUser && hiddenPosts.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-amber-700">被隐藏的帖子（仅作者自己可见）</h2>
          <div className="space-y-2">
            {hiddenPosts.map((post) => (
              <div key={post.id} className="card space-y-2 border-amber-200">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/posts/${post.id}`} className="font-medium text-amber-800 hover:underline">
                    {post.title}
                  </Link>
                  <span className="shrink-0 text-xs text-slate-400">
                    {post.author.nickname} · {post.createdAt.toLocaleDateString("zh-CN")}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {post.tags.map(({ tag }) => (
                    <span key={tag.id} className="chip">
                      {tag.name}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <form action={adminShowPost}>
                    <input type="hidden" name="postId" value={post.id} />
                    <button type="submit" className="text-xs text-green-600 hover:text-green-700">
                      恢复
                    </button>
                  </form>
                  <form action={deletePost}>
                    <input type="hidden" name="postId" value={post.id} />
                    <button type="submit" className="text-xs text-red-500 hover:text-red-600">
                      永久删除
                    </button>
                  </form>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
