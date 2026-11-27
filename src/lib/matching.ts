import type { Post, Tag } from "@prisma/client";
import { prisma } from "./db";
import { notify } from "./notify";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOTIFY_INTERVAL_MS = 30 * 60 * 1000;

/**
 * 把一条公开帖子按标签尝试并入某个匹配组。
 * 幂等：同一帖子在同一标签下只会入组一次。
 */
export async function matchPost(postId: string): Promise<void> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: { tags: { include: { tag: true } } },
  });

  if (!post) return;
  if (post.deletedAt) return;
  if (post.visibleToId) return; // 指定人可见的帖子不参与匹配
  if (post.activeUntil.getTime() <= Date.now()) return;

  for (const postTag of post.tags) {
    if (!postTag.tag.isActive) continue;
    await matchForTag(post, postTag.tag);
  }
}

async function matchForTag(post: Post, tag: Tag): Promise<void> {
  const already = await prisma.matchGroupMember.findFirst({
    where: { postId: post.id, group: { tagId: tag.id } },
    select: { id: true },
  });
  if (already) return;

  const now = Date.now();
  const windowStart = new Date(now - tag.matchWindowDays * DAY_MS);
  const cooldownStart = new Date(now - tag.cooldownDays * DAY_MS);

  // 与该用户在同一标签下、冷却期内同组过的其他人
  const recentMembers = await prisma.matchGroupMember.findMany({
    where: {
      userId: { not: post.authorId },
      group: {
        tagId: tag.id,
        createdAt: { gte: cooldownStart },
        members: { some: { userId: post.authorId } },
      },
    },
    select: { userId: true },
  });
  const cooldownUsers = new Set(recentMembers.map((m) => m.userId));

  const groups = await prisma.matchGroup.findMany({
    where: { tagId: tag.id, createdAt: { gte: windowStart } },
    include: { members: true },
    orderBy: { createdAt: "asc" },
  });

  const target = groups.find(
    (g) =>
      g.members.length < tag.maxGroupSize &&
      !g.members.some((m) => m.userId === post.authorId) &&
      !g.members.some((m) => cooldownUsers.has(m.userId))
  );

  let groupId: string;
  if (target) {
    groupId = target.id;
    await prisma.matchGroupMember.create({
      data: { groupId, postId: post.id, userId: post.authorId },
    });
  } else {
    const created = await prisma.matchGroup.create({
      data: { tagId: tag.id },
      select: { id: true },
    });
    groupId = created.id;
    await prisma.matchGroupMember.create({
      data: { groupId, postId: post.id, userId: post.authorId },
    });
  }

  await notifyGroup(groupId, tag);
}

async function notifyGroup(groupId: string, tag: Tag): Promise<void> {
  const group = await prisma.matchGroup.findUnique({
    where: { id: groupId },
    include: { members: true },
  });
  if (!group || group.members.length < 2) return;

  const cutoff = new Date(Date.now() - NOTIFY_INTERVAL_MS);

  for (const member of group.members) {
    if (member.lastNotifiedAt && member.lastNotifiedAt > cutoff) continue;

    const firstTime = !member.lastNotifiedAt;
    await notify(
      member.userId,
      "MATCH",
      firstTime ? `「${tag.name}」找到搭子了` : `「${tag.name}」又有人加入`,
      `当前共 ${group.members.length} 人，点击查看帖子与联系方式。`,
      `/matches/${groupId}`
    );
    await prisma.matchGroupMember.update({
      where: { id: member.id },
      data: { lastNotifiedAt: new Date() },
    });
  }
}

/**
 * 补漏：用户打开"我的匹配"时，把近 7 天还没入组的公开帖子重新跑一次。
 */
export async function sweepUserPosts(userId: string): Promise<void> {
  const since = new Date(Date.now() - 7 * DAY_MS);
  const posts = await prisma.post.findMany({
    where: {
      authorId: userId,
      deletedAt: null,
      visibleToId: null,
      activeUntil: { gt: new Date() },
      createdAt: { gte: since },
    },
    select: { id: true },
  });

  for (const post of posts) {
    await matchPost(post.id);
  }
}
