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
import { parseStudentNo } from "@/lib/student-id";
import { resolveStudentNo } from "@/lib/student-registry";
import {
  inviteCodeSchema,
  nicknameSchema,
  passwordSchema,
  postSchema,
  studentNoSchema,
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

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        authLevel: "INVITE",
        nickname: nickname.trim(),
        nicknameLower: nickname.trim().toLowerCase(),
        passwordHash: await hashPassword(password),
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

  const studentNo = field(formData, "studentNo").trim();
  const sid = studentNoSchema.safeParse(studentNo);
  if (!sid.success) fail("/me", sid.error.issues[0].message);

  const parsed = parseStudentNo(studentNo);
  if (!parsed.ok) fail("/me", parsed.error);

  const resolved = await resolveStudentNo(parsed.value);
  if (!resolved.ok) fail("/me", resolved.error);

  const existingNo = await prisma.user.findUnique({
    where: { studentNo },
    select: { id: true },
  });
  if (existingNo && existingNo.id !== user.id) {
    fail("/me", "该学号已被其他账号注册，如有疑问请联系管理员");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      studentNo,
      authLevel: "STUDENT",
      enrollYear: parsed.value.enrollYear,
      collegeCode: parsed.value.collegeCode,
      collegeName: resolved.value.collegeName,
      majorCode: parsed.value.majorCode,
      majorName: resolved.value.majorName,
      classNo: parsed.value.classNo,
      serialNo: parsed.value.serialNo,
    },
  });

  fail("/me", "", { notice: "学号绑定成功，现在可以发帖了" });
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

  // 邀请码用户还没绑定学号的，登录后强制跳转到绑定页面
  if (user.authLevel === "INVITE" && !user.studentNo) {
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

  // 邀请码用户必须先绑定学号才能发帖
  if (user.authLevel === "INVITE" && !user.studentNo) {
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

  const post = await prisma.post.create({
    data: {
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
  if (!post) fail("/me", "帖子不存在");

  // 作者自己 或 管理员（包括超级管理员）可以删除
  if (post.authorId !== user.id && !isAdmin(user)) {
    fail("/me", "帖子不存在");
  }

  await prisma.post.update({
    where: { id: postId },
    data: { deletedAt: new Date() },
  });

  redirect("/me");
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

export async function markAllRead(): Promise<void> {
  const user = await requireUser();
  await prisma.notification.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
  redirect("/notifications");
}

// ===== 回复功能 =====

export async function createComment(formData: FormData): Promise<void> {
  const user = await requireUser();
  const postId = field(formData, "postId");
  const content = field(formData, "content").trim();
  const onlyAuthorRaw = field(formData, "onlyAuthorVisible");

  if (!content) fail(`/posts/${postId}`, "回复内容不能为空");
  if (content.length > 500) fail(`/posts/${postId}`, "回复最多 500 字");

  const post = await prisma.post.findUnique({
    where: { id: postId, deletedAt: null },
    select: { id: true, authorId: true, title: true },
  });
  if (!post) fail("/", "帖子不存在");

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

  // 如果回复选择仅楼主可见，给楼主发一条站内通知
  if (onlyAuthorVisible && post.authorId !== user.id) {
    await notify(
      post.authorId,
      "DIRECT",
      `${user.nickname} 给你发了一条私密回复`,
      content.length > 50 ? content.slice(0, 50) + "…" : content,
      `/posts/${postId}`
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
