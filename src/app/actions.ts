"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  createSession,
  destroySession,
  hashPassword,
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

export async function registerStudent(formData: FormData): Promise<void> {
  const nickname = field(formData, "nickname");
  const password = field(formData, "password");
  const studentNo = field(formData, "studentNo").trim();

  const nick = nicknameSchema.safeParse(nickname);
  if (!nick.success) fail("/register", nick.error.issues[0].message, { tab: "student" });

  const pw = passwordSchema.safeParse(password);
  if (!pw.success) fail("/register", pw.error.issues[0].message, { tab: "student" });

  const sid = studentNoSchema.safeParse(studentNo);
  if (!sid.success) fail("/register", sid.error.issues[0].message, { tab: "student" });

  const parsed = parseStudentNo(studentNo);
  if (!parsed.ok) fail("/register", parsed.error, { tab: "student" });

  const resolved = await resolveStudentNo(parsed.value);
  if (!resolved.ok) fail("/register", resolved.error, { tab: "student" });

  const existingNo = await prisma.user.findUnique({
    where: { studentNo },
    select: { id: true },
  });
  if (existingNo) {
    fail("/register", "该学号已注册，如有疑问请联系管理员", { tab: "student" });
  }

  if (await nicknameTaken(nickname)) {
    fail("/register", "该昵称已被使用", { tab: "student" });
  }

  const user = await prisma.user.create({
    data: {
      studentNo,
      authLevel: "STUDENT",
      nickname: nickname.trim(),
      nicknameLower: nickname.trim().toLowerCase(),
      passwordHash: await hashPassword(password),
      enrollYear: parsed.value.enrollYear,
      collegeCode: parsed.value.collegeCode,
      collegeName: resolved.value.collegeName,
      majorCode: parsed.value.majorCode,
      majorName: resolved.value.majorName,
      classNo: parsed.value.classNo,
      serialNo: parsed.value.serialNo,
    },
    select: { id: true },
  });

  await createSession(user.id);
  redirect("/");
}

export async function registerInvite(formData: FormData): Promise<void> {
  const nickname = field(formData, "nickname");
  const password = field(formData, "password");
  const codeRaw = field(formData, "inviteCode").trim().toUpperCase();

  const nick = nicknameSchema.safeParse(nickname);
  if (!nick.success) fail("/register", nick.error.issues[0].message, { tab: "invite" });

  const pw = passwordSchema.safeParse(password);
  if (!pw.success) fail("/register", pw.error.issues[0].message, { tab: "invite" });

  const code = inviteCodeSchema.safeParse(codeRaw);
  if (!code.success) fail("/register", code.error.issues[0].message, { tab: "invite" });

  const invite = await prisma.inviteCode.findUnique({ where: { code: codeRaw } });
  if (!invite) fail("/register", "邀请码无效", { tab: "invite" });
  if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) {
    fail("/register", "邀请码已过期", { tab: "invite" });
  }
  if (invite.usedCount >= invite.maxUses) {
    fail("/register", "邀请码已用完", { tab: "invite" });
  }

  if (await nicknameTaken(nickname)) {
    fail("/register", "该昵称已被使用", { tab: "invite" });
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
  redirect("/");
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
  if (!post || post.authorId !== user.id) {
    fail("/me", "帖子不存在");
  }

  await prisma.post.update({
    where: { id: postId },
    data: { deletedAt: new Date() },
  });

  redirect("/me");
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
