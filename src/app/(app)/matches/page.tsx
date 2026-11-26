import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sweepUserPosts } from "@/lib/matching";

export default async function MatchesPage() {
  const user = await requireUser();
  await sweepUserPosts(user.id);

  const [memberships, unread] = await Promise.all([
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
                    author: { select: { nickname: true } },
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
  ]);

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
          {memberships.map(({ group }) => (
            <Link
              key={group.id}
              href={`/matches/${group.id}`}
              className="card block transition hover:border-slate-300"
            >
              <div className="flex items-center justify-between">
                <span className="chip !bg-slate-900 !text-white">#{group.tag.name}</span>
                <span className="text-xs text-slate-400">{group.members.length} 人</span>
              </div>
              <ul className="mt-2 space-y-1 text-sm text-slate-600">
                {group.members.map((member) => (
                  <li key={member.id}>
                    {member.post.author.nickname}：{member.post.title}
                  </li>
                ))}
              </ul>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
