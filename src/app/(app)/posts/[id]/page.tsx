import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function PostDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();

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
  if (post.visibleToId && !isAuthor && !isRecipient) notFound();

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

  return (
    <div className="space-y-4">
      <Link href="/" className="text-sm text-slate-500 hover:text-slate-700">
        ← 返回
      </Link>

      <article className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold">{post.title}</h1>
          {post.visibleToId && <span className="chip">仅指定人可见</span>}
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
      </article>
    </div>
  );
}
