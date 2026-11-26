import Link from "next/link";
import { PostCard } from "@/components/PostCard";
import { prisma } from "@/lib/db";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ tag?: string }>;
}) {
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
        ...(tag ? { tags: { some: { tag: { slug: tag } } } } : {}),
      },
      include: {
        tags: { include: { tag: true } },
        author: { select: { nickname: true, enrollYear: true, collegeName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  const activeTag = tag ? tags.find((t) => t.slug === tag) : undefined;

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

      {posts.length === 0 ? (
        <div className="card text-center text-sm text-slate-500">
          这里还没有帖子，发一条试试吧。
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
    </div>
  );
}
