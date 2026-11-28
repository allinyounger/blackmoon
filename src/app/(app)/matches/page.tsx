import Link from "next/link";
import { dismissMatchedPost } from "@/app/actions";
import { isAdmin, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sweepUserPosts } from "@/lib/matching";

export default async function MatchesPage() {
  const user = await requireUser();
  const isAdminUser = isAdmin(user);
  await sweepUserPosts(user.id);

  const [memberships, unread, dismissedRows] = await Promise.all([
    prisma.matchGroupMember.findMany({
      where: { userId: user.id },
      include: {
        group: {
          include: {
            tag: true,
            members: {
              include: {
                post: {
                  select: {
                    id: true,
                    title: true,
                    authorId: true,
                    author: { select: { nickname: true } },
                    hiddenByAdmin: true,
                  },
                },
              },
              orderBy: { joinedAt: "asc" },
            },
          },
        },
      },
      orderBy: { joinedAt: "desc" },
    }),
    prisma.notification.findMany({
      where: { userId: user.id, readAt: null },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.dismissedPost.findMany({
      where: { userId: user.id },
      select: { postId: true },
    }),
  ]);

  const dismissedPostIds = new Set(dismissedRows.map((row) => row.postId));

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">我的匹配</h1>

      {unread.length > 0 && (
        <div className="card space-y-2 border-amber-200 bg-amber-50">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-amber-800">有新的匹配通知</span>
            <Link href="/notifications" className="text-xs text-amber-700 underline">
              全部通知
            </Link>
          </div>
          {unread.map((item) => (
            <Link
              key={item.id}
              href={item.link ?? "/notifications"}
              className="block text-sm text-amber-900"
            >
              {item.title} · {item.body}
            </Link>
          ))}
        </div>
      )}

      {memberships.length === 0 ? (
        <div className="card text-center text-sm text-slate-500">
          还没有匹配。发一条带标签的帖子，等同样需求的人出现吧。
        </div>
      ) : (
        <div className="space-y-3">
          {memberships.map(({ group }) => {
            // 过滤掉被管理员隐藏的、不是自己的帖子
            const visibleMembers = group.members.filter((m) => {
              if (dismissedPostIds.has(m.post.id)) return false;
              if (!m.post.hiddenByAdmin) return true;
              if (isAdminUser) return true;
              if (m.post.authorId === user.id) return true;
              return false;
            });

            return (
              <article key={group.id} className="card transition hover:border-slate-300">
                <Link href={`/matches/${group.id}`} className="block">
                  <div className="flex items-center justify-between">
                    <span className="chip !bg-slate-900 !text-white">#{group.tag.name}</span>
                    <span className="text-xs text-slate-400">{visibleMembers.length} 人可见</span>
                  </div>
                </Link>
                <ul className="mt-2 space-y-1 text-sm text-slate-600">
                  {visibleMembers.map((member) => (
                    <li key={member.id} className="flex items-center gap-2">
                      <Link href={`/matches/${group.id}`} className="min-w-0 flex-1">
                        {member.post.author.nickname}：{member.post.title}
                        {member.post.hiddenByAdmin && (
                          <span className="ml-1 chip bg-amber-100 text-amber-700">仅作者可见</span>
                        )}
                      </Link>
                      {member.post.authorId !== user.id && (
                        <form action={dismissMatchedPost} className="shrink-0">
                          <input type="hidden" name="postId" value={member.post.id} />
                          <input type="hidden" name="returnTo" value="/matches" />
                          <button
                            type="submit"
                            className="tap text-xs text-slate-400 hover:text-red-500"
                          >
                            移除
                          </button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
