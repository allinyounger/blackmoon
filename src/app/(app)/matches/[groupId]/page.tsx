import Link from "next/link";
import { notFound } from "next/navigation";
import { dismissMatchedPost } from "@/app/actions";
import { isAdmin, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function MatchDetailPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;
  const user = await requireUser();
  const isAdminUser = isAdmin(user);

  const membership = await prisma.matchGroupMember.findFirst({
    where: { groupId, userId: user.id },
    select: { id: true },
  });
  if (!membership) notFound();

  const group = await prisma.matchGroup.findUnique({
    where: { id: groupId },
    include: {
      tag: true,
      members: {
        include: {
          post: {
            select: {
              id: true,
              title: true,
              content: true,
              contact: true,
              hiddenByAdmin: true,
              authorId: true,
              author: {
                select: {
                  nickname: true,
                  enrollYear: true,
                  collegeName: true,
                  majorName: true,
                },
              },
            },
          },
        },
        orderBy: { joinedAt: "asc" },
      },
    },
  });

  if (!group) notFound();

  const dismissedRows = await prisma.dismissedPost.findMany({
    where: { userId: user.id },
    select: { postId: true },
  });
  const dismissedPostIds = new Set(dismissedRows.map((row) => row.postId));

  // 过滤：已移除的帖子不再展示；被隐藏的帖子仅作者自己或管理员可见
  const visibleMembers = group.members.filter((m) => {
    if (dismissedPostIds.has(m.post.id)) return false;
    if (!m.post.hiddenByAdmin) return true;
    if (isAdminUser) return true;
    if (m.post.authorId === user.id) return true;
    return false;
  });

  return (
    <div className="space-y-4">
      <Link href="/matches" className="text-sm text-slate-500 hover:text-slate-700">
        ← 我的匹配
      </Link>

      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">#{group.tag.name}</h1>
        <span className="text-xs text-slate-400">{visibleMembers.length} 人可见</span>
      </div>

      <div className="space-y-3">
        {visibleMembers.map((member) => {
          const author = member.post.author;
          return (
            <article key={member.id} className="card space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-medium">{member.post.title}</h2>
                {member.userId === user.id && <span className="chip">我</span>}
                {member.post.hiddenByAdmin && (
                  <span className="chip bg-amber-100 text-amber-700">被管理员隐藏</span>
                )}
              </div>
              <div className="text-xs text-slate-400">
                {author.nickname}
                {author.enrollYear ? ` · ${author.enrollYear}级` : ""}
                {author.collegeName ? ` · ${author.collegeName}` : ""}
                {author.majorName ? ` · ${author.majorName}` : ""}
              </div>
              <p className="whitespace-pre-line text-sm leading-6 text-slate-700">
                {member.post.content}
              </p>
              <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                {member.post.contact ? (
                  <>
                    <span className="text-slate-500">联系方式：</span>
                    <span className="font-medium">{member.post.contact}</span>
                  </>
                ) : (
                  <span className="text-slate-400">对方没有留联系方式，可以在帖子里找线索</span>
                )}
              </div>
              {member.post.authorId !== user.id && (
                <div className="flex justify-end">
                  <form action={dismissMatchedPost}>
                    <input type="hidden" name="postId" value={member.post.id} />
                    <input type="hidden" name="returnTo" value={`/matches/${groupId}`} />
                    <button type="submit" className="tap text-xs text-slate-400 hover:text-red-500">
                      不感兴趣，移除
                    </button>
                  </form>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
