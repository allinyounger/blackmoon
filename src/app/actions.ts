"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  createSession,
  destroySession,
  hashPassword,
  isAdmin,
  requireUser,
  verifyPassword,
} from "@/lib/auth";
import {
  commentContentSchema,
  inviteCodeSchema,
  nicknameSchema,
  passwordSchema,
  postSchema,
} from "@/lib/validators";
import { matchPost } from "@/lib/matching";
import { notify } from "@/lib/notify";
import { normalizeTagName } from "@/lib/tags";

const DAY_MS = 24 * 60 * 60 * 1000;

function fail(path: string, message: string, extra?: Record<string, string>): never {
  const params = new URLSearchParams(extra);
  if (message) params.set("error", message);
  const query = params.toString();
  redirect(query ? `${path}?${query}` : path);
}

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

async function nicknameTaken(nickname: string): Promise<boolean> {
  const found = await prisma.user.findUnique({
    where: { nicknameLower: nickname.trim().toLowerCase() },
    select: { id: true },
  });
  return Boolean(found);
}

// 生成下一个管理员可见的帖子序号（PostSequence 单行表，原子递增）
async function nextSerialNo(): Promise<number> {
  const seq = await prisma.$transaction(async (tx) => {
    return tx.postSequence.upsert({
      where: { id: 1 },
      update: { value: { increment: 1 } },
      create: { id: 1, value: 1 },
      select: { value: true },
    });
  });
  return seq.value;
}

// 生成下一个用户序号（UserSequence 单行表，原子递增，全局唯一）
async function nextUserSerialNo(): Promise<number> {
  const seq = await prisma.$transaction(async (tx) => {
    return tx.userSequence.upsert({
      where: { id: 1 },
      update: { value: { increment: 1 } },
      create: { id: 1, value: 1 },
      select: { value: true },
    });
  });
  return seq.value;
}

export async function registerInvite(formData: FormData): Promise<void> {
  const nickname = field(formData, "nickname");
  const password = field(formData, "password");
  const codeRaw = field(formData, "inviteCode").trim().toUpperCase();

  const nick = nicknameSchema.safeParse(nickname);
  if (!nick.success) fail("/register", nick.error.issues[0].message);

  const pw = passwordSchema.safeParse(password);
  if (!pw.success) fail("/register", pw.error.issues[0].message);

  const code = inviteCodeSchema.safeParse(codeRaw);
  if (!code.success) fail("/register", code.error.issues[0].message);

  const invite = await prisma.inviteCode.findUnique({ where: { code: codeRaw } });
  if (!invite) fail("/register", "邀请码无效");
  if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) {
    fail("/register", "邀请码已过期");
  }
  if (invite.usedCount >= invite.maxUses) {
    fail("/register", "邀请码已用完");
  }

  if (await nicknameTaken(nickname)) {
    fail("/register", "该昵称已被使用");
  }

  const serialNo = await nextUserSerialNo();

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        authLevel: "INVITE",
        nickname: nickname.trim(),
        nicknameLower: nickname.trim().toLowerCase(),
        passwordHash: await hashPassword(password),
        serialNo,
      },
      select: { id: true },
    });
    await tx.inviteCode.update({
      where: { id: invite.id },
      data: { usedCount: { increment: 1 } },
    });
    return created;
  });

  await createSession(user.id);
  // 邀请码注册后，需要绑定学号才能发帖，跳转到 /me
  redirect("/me");
}

export async function bindStudentNo(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (user.authLevel !== "INVITE") fail("/me", "你已绑定过学号");

  // 不做任何格式/学院校验，填什么存什么
  const studentNo = field(formData, "studentNo").trim();
  if (!studentNo) fail("/me", "请输入学号");

  const existingNo = await prisma.user.findUnique({
    where: { studentNo },
    select: { id: true },
  });
  if (existingNo && existingNo.id !== user.id) {
    fail("/me", "该学号已被其他账号使用，如有疑问请联系管理员");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      studentNo,
      authLevel: "STUDENT",
    },
  });

  fail("/me", "", { notice: "学号已保存，现在可以发帖了" });
}

export async function login(formData: FormData): Promise<void> {
  const nickname = field(formData, "nickname").trim();
  const password = field(formData, "password");

  if (!nickname || !password) {
    fail("/login", "请输入昵称和密码");
  }

  const user = await prisma.user.findUnique({
    where: { nicknameLower: nickname.toLowerCase() },
  });

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    fail("/login", "昵称或密码错误");
  }

  if (user.status !== "ACTIVE") {
    fail("/login", "该账号已被封禁");
  }

  await createSession(user.id);

  // 普通邀请码用户还没绑定学号的，登录后引导到绑定页面；管理员无需绑定
  if (!isAdmin(user) && user.authLevel === "INVITE" && !user.studentNo) {
    redirect("/me");
  }

  redirect("/");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}

export async function changePassword(formData: FormData): Promise<void> {
  const user = await requireUser();
  const oldPassword = field(formData, "oldPassword");
  const newPassword = field(formData, "newPassword");

  if (!(await verifyPassword(oldPassword, user.passwordHash))) {
    fail("/me", "原密码不正确");
  }

  const pw = passwordSchema.safeParse(newPassword);
  if (!pw.success) fail("/me", pw.error.issues[0].message);

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(newPassword) },
  });

  fail("/me", "", { notice: "密码已修改" });
}

export async function createPost(formData: FormData): Promise<void> {
  const user = await requireUser();

  // 邀请码用户必须先绑定学号才能发帖（管理员除外）
  if (!isAdmin(user) && user.authLevel === "INVITE" && !user.studentNo) {
    fail("/me", "请先绑定学号再发帖");
  }

  const tagIds = Array.from(new Set(formData.getAll("tags").map(String).filter(Boolean)));
  const contact = field(formData, "contact").trim();
  const visibleToNickname = field(formData, "visibleToNickname").trim();

  const parsed = postSchema.safeParse({
    title: field(formData, "title"),
    content: field(formData, "content"),
    contact,
    days: field(formData, "days"),
    tags: tagIds,
    visibleToNickname,
  });

  if (!parsed.success) {
    fail("/posts/new", parsed.error.issues[0].message);
  }

  const tags = await prisma.tag.findMany({
    where: { id: { in: tagIds }, isActive: true },
    select: { id: true },
  });
  if (tags.length !== tagIds.length) {
    fail("/posts/new", "标签不存在或已停用");
  }

  let visibleToId: string | null = null;
  if (visibleToNickname) {
    const recipient = await prisma.user.findUnique({
      where: { nicknameLower: visibleToNickname.toLowerCase() },
      select: { id: true, status: true },
    });
    if (!recipient || recipient.status !== "ACTIVE") {
      fail("/posts/new", "找不到该用户");
    }
    if (recipient.id === user.id) {
      fail("/posts/new", "不能指定自己");
    }
    visibleToId = recipient.id;
  }

  const serialNo = await nextSerialNo();
  const post = await prisma.post.create({
    data: {
      serialNo,
      authorId: user.id,
      title: parsed.data.title,
      content: parsed.data.content,
      contact: contact || null,
      visibleToId,
      activeUntil: new Date(Date.now() + parsed.data.days * DAY_MS),
      tags: { create: tags.map((tag) => ({ tagId: tag.id })) },
    },
    select: { id: true, title: true },
  });

  if (visibleToId) {
    await notify(
      visibleToId,
      "DIRECT",
      `${user.nickname} 给你发了一条帖子`,
      post.title,
      `/posts/${post.id}`
    );
  } else {
    await matchPost(post.id);
  }

  redirect(`/posts/${post.id}`);
}

export async function deletePost(formData: FormData): Promise<void> {
  const user = await requireUser();
  const postId = field(formData, "postId");

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { authorId: true },
  });
  if (!post) fail("/", "帖子不存在");

  // 作者自己 或 管理员（包括超级管理员）可以删除
  if (post.authorId !== user.id && !isAdmin(user)) {
    fail("/", "帖子不存在");
  }

  await prisma.post.update({
    where: { id: postId },
    data: { deletedAt: new Date() },
  });

  redirect("/");
}

// 修改自己的帖子（标题/正文/联系方式/标签），不重新匹配
export async function updatePost(formData: FormData): Promise<void> {
  const user = await requireUser();
  const postId = field(formData, "postId");
  const tagIds = Array.from(new Set(formData.getAll("tags").map(String).filter(Boolean)));
  const contact = field(formData, "contact").trim();

  const parsed = postSchema.safeParse({
    title: field(formData, "title"),
    content: field(formData, "content"),
    contact,
    days: "7", // 编辑不改有效期，给个占位通过校验
    tags: tagIds,
  });
  if (!parsed.success) {
    fail(`/posts/${postId}/edit`, parsed.error.issues[0].message);
  }

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { authorId: true, deletedAt: true },
  });
  if (!post || post.deletedAt) fail("/", "帖子不存在");
  if (post.authorId !== user.id) fail("/", "只能修改自己的帖子");

  const tags = await prisma.tag.findMany({
    where: { id: { in: tagIds }, isActive: true },
    select: { id: true },
  });
  if (tags.length !== tagIds.length) {
    fail(`/posts/${postId}/edit`, "标签不存在或已停用");
  }

  await prisma.$transaction(async (tx) => {
    await tx.post.update({
      where: { id: postId },
      data: {
        title: parsed.data.title,
        content: parsed.data.content,
        contact: contact || null,
      },
    });
    await tx.postTag.deleteMany({ where: { postId } });
    if (tags.length > 0) {
      await tx.postTag.createMany({
        data: tags.map((tag) => ({ postId, tagId: tag.id })),
      });
    }
  });

  fail(`/posts/${postId}`, "", { notice: "修改已保存" });
}

// 重新推送：续期 7 天 + 重新跑匹配，给新匹配到的人发通知
export async function repushPost(formData: FormData): Promise<void> {
  const user = await requireUser();
  const postId = field(formData, "postId");

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { authorId: true, deletedAt: true, visibleToId: true, activeUntil: true },
  });
  if (!post || post.deletedAt) fail("/", "帖子不存在");
  if (post.authorId !== user.id) fail("/", "只能重新推送自己的帖子");
  if (post.visibleToId) fail("/", "指定人可见的帖子不参与匹配，无需推送");

  const extendedUntil = new Date(Date.now() + 7 * DAY_MS);
  await prisma.post.update({
    where: { id: postId },
    data: { activeUntil: extendedUntil },
  });

  await matchPost(postId);

  fail("/", "", { notice: "已重新推送，正在为你匹配新的同学" });
}

// 把匹配到的别人的帖子从自己的列表里移除（不影响对方和原帖）
export async function dismissMatchedPost(formData: FormData): Promise<void> {
  const user = await requireUser();
  const postId = field(formData, "postId");
  const returnTo = field(formData, "returnTo");
  const redirectTo =
    returnTo === "/matches" || returnTo.startsWith("/matches/") ? returnTo : "/";

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { authorId: true, deletedAt: true },
  });
  if (!post || post.deletedAt) fail(redirectTo, "帖子不存在");
  if (post.authorId === user.id) fail(redirectTo, "不能移除自己的帖子");

  await prisma.dismissedPost.upsert({
    where: { userId_postId: { userId: user.id, postId } },
    update: {},
    create: { userId: user.id, postId },
  });

  fail(redirectTo, "", { notice: "已从匹配列表移除" });
}

// 管理员：强制隐藏帖子（仅作者自己可见）
export async function adminHidePost(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!isAdmin(user)) redirect("/");

  const postId = field(formData, "postId");
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { title: true, hiddenByAdmin: true },
  });
  if (!post || post.hiddenByAdmin) fail("/admin/tags", "帖子不存在或已隐藏");

  await prisma.post.update({
    where: { id: postId },
    data: { hiddenByAdmin: new Date() },
  });

  fail("/admin/tags", "", { notice: `已隐藏帖子「${post.title}」（仅作者可见）` });
}

// 管理员：恢复隐藏的帖子
export async function adminShowPost(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (!isAdmin(user)) redirect("/");

  const postId = field(formData, "postId");
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { title: true, hiddenByAdmin: true },
  });
  if (!post || !post.hiddenByAdmin) fail("/admin/tags", "帖子不存在或未隐藏");

  await prisma.post.update({
    where: { id: postId },
    data: { hiddenByAdmin: null },
  });

  fail("/admin/tags", "", { notice: `已恢复帖子「${post.title}」` });
}

export async function requestTag(formData: FormData): Promise<void> {
  const user = await requireUser();
  const name = normalizeTagName(field(formData, "name"));
  const category = field(formData, "category").trim();
  const reason = field(formData, "reason").trim();

  if (!name) fail("/tags/request", "请填写标签名称");
  if (name.length > 12) fail("/tags/request", "标签名称最多 12 个字");
  if (category.length > 10) fail("/tags/request", "分类最多 10 个字");
  if (reason.length > 100) fail("/tags/request", "申请理由最多 100 个字");

  const existing = await prisma.tag.findUnique({ where: { name }, select: { id: true } });
  if (existing) fail("/tags/request", `标签「${name}」已存在，直接勾选即可`);

  const pendingSame = await prisma.tagRequest.findFirst({
    where: { name, status: "PENDING" },
    select: { id: true },
  });
  if (pendingSame) fail("/tags/request", `标签「${name}」已在审批中，请耐心等待`);

  const pendingCount = await prisma.tagRequest.count({
    where: { userId: user.id, status: "PENDING" },
  });
  if (pendingCount >= 5) {
    fail("/tags/request", "你已有 5 条申请在审批中，请等待管理员处理");
  }

  await prisma.tagRequest.create({
    data: { userId: user.id, name, category: category || null, reason: reason || null },
  });

  fail("/tags/request", "", { notice: `已提交标签「${name}」的申请，审批通过后即可使用` });
}

// 查看单条通知：标记该条已读，然后跳转到通知指向的页面
export async function markNotificationRead(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = field(formData, "notificationId");

  const notification = await prisma.notification.findUnique({
    where: { id },
    select: { userId: true, readAt: true, link: true },
  });
  if (!notification || notification.userId !== user.id) {
    fail("/notifications", "通知不存在");
  }

  if (!notification.readAt) {
    await prisma.notification.update({
      where: { id },
      data: { readAt: new Date() },
    });
  }

  redirect(notification.link || "/notifications");
}

export async function markAllRead(): Promise<void> {
  const user = await requireUser();
  await prisma.notification.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
  redirect("/notifications");
}

// 删除自己的通知
export async function deleteNotification(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = field(formData, "notificationId");

  const result = await prisma.notification.deleteMany({
    where: { id, userId: user.id },
  });
  if (result.count === 0) fail("/notifications", "通知不存在");

  redirect("/notifications");
}

// ===== 回复功能 =====

export async function createComment(formData: FormData): Promise<void> {
  const user = await requireUser();
  const postId = field(formData, "postId");
  let content = field(formData, "content").trim();
  const onlyAuthorRaw = field(formData, "onlyAuthorVisible");

  const parsed = commentContentSchema.safeParse(content);
  if (!parsed.success) fail(`/posts/${postId}`, parsed.error.issues[0].message);
  content = parsed.data;

  const post = await prisma.post.findUnique({
    where: { id: postId, deletedAt: null },
    select: { id: true, authorId: true, title: true },
  });
  if (!post) fail("/", "帖子不存在");

  // 两人 20 轮上限：当前用户与楼主之间的对话（未删除回复）达到 20 条则禁止再回复
  if (user.id !== post.authorId) {
    const pairCount = await prisma.comment.count({
      where: {
        postId,
        deletedAt: null,
        authorId: { in: [user.id, post.authorId] },
      },
    });
    if (pairCount >= 20) {
      fail(`/posts/${postId}`, "你和楼主的对话已达 20 轮上限");
    }
  }

  const onlyAuthorVisible = onlyAuthorRaw === "on";

  const comment = await prisma.comment.create({
    data: {
      postId,
      authorId: user.id,
      content,
      onlyAuthorVisible,
    },
    select: { id: true },
  });

  const excerpt = content.length > 50 ? `${content.slice(0, 50)}…` : content;

  if (onlyAuthorVisible) {
    // 私密回复只通知楼主
    if (post.authorId !== user.id) {
      await notify(
        post.authorId,
        "DIRECT",
        `${user.nickname} 给你发了一条私密回复`,
        excerpt,
        `/posts/${postId}`
      );
    }
  } else {
    // 公开回复：通知楼主以及参与过本帖讨论的其他人（不含自己）
    const previousCommenters = await prisma.comment.findMany({
      where: { postId, deletedAt: null, authorId: { not: user.id } },
      select: { authorId: true },
      distinct: ["authorId"],
    });

    const targets = new Set<string>();
    if (post.authorId !== user.id) targets.add(post.authorId);
    for (const item of previousCommenters) targets.add(item.authorId);

    await Promise.all(
      Array.from(targets).map((userId) =>
        notify(
          userId,
          "DIRECT",
          `${user.nickname} 回复了「${post.title}」`,
          excerpt,
          `/posts/${postId}`
        )
      )
    );
  }

  fail(`/posts/${postId}`, "", { notice: "回复成功" });
}

export async function deleteComment(formData: FormData): Promise<void> {
  const user = await requireUser();
  const commentId = field(formData, "commentId");

  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { postId: true, authorId: true },
  });
  if (!comment) fail("/", "回复不存在");

  // 回复作者自己 或 管理员可以删除
  if (comment.authorId !== user.id && !isAdmin(user)) {
    fail("/", "回复不存在");
  }

  await prisma.comment.update({
    where: { id: commentId },
    data: { deletedAt: new Date() },
  });

  redirect(`/posts/${comment.postId}`);
}
