import Link from "next/link";

export type PostCardData = {
  id: string;
  serialNo: number | null;
  title: string;
  content: string;
  createdAt: Date;
  tags: { tag: { name: string; slug: string } }[];
  author: { nickname: string; enrollYear: number | null; collegeName: string | null };
};

export function PostCard({ post, isAdmin = false }: { post: PostCardData; isAdmin?: boolean }) {
  const excerpt = post.content.length > 80 ? `${post.content.slice(0, 80)}…` : post.content;

  return (
    <Link href={`/posts/${post.id}`} className="card card-hover block hover:border-slate-300">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          {isAdmin && post.serialNo != null && (
            <span className="chip !bg-slate-900 !text-white">#{post.serialNo}</span>
          )}
          <h3 className="font-medium leading-6">{post.title}</h3>
        </div>
        <span className="shrink-0 text-xs text-slate-400">
          {post.createdAt.toLocaleDateString("zh-CN")}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm text-slate-600">{excerpt}</p>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {post.tags.map(({ tag }) => (
          <span key={tag.slug} className="chip">
            {tag.name}
          </span>
        ))}
        <span className="ml-auto text-xs text-slate-400">
          <span className="font-medium text-slate-600">{post.author.nickname}</span>
          {post.author.enrollYear ? ` · ${post.author.enrollYear}级` : ""}
          {post.author.collegeName ? ` · ${post.author.collegeName}` : ""}
        </span>
      </div>
    </Link>
  );
}
