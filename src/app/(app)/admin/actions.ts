"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin, requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notify } from "@/lib/notify";
import { createTag, normalizeTagName } from "@/lib/tags";
import { nicknameSchema } from "@/lib/validators";

function back(path: string, message: string, extra?: Record<string, string>): never {
  const params = new URLSearchParams(extra);
  if (message) params.set("error", message);
  const query = params.toString();
  redirect(query ? `${path}?${query}` : path);
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function isCode2(value: string): boolean {
  return /^\d{2}$/.test(value);
}

export async function addCollege(formData: FormData): Promise<void> {
  await requireAdmin();
  const code = text(formData, "code");
  const name = text(formData, "name");

  if (!isCode2(code)) back("/admin/ids", "学院代码必须是 2 位数字");
  if (!name || name.length > 20) back("/admin/ids", "学院名称需为 1–20 字");

  const exists = await prisma.college.findUnique({ where: { code }, select: { code: true } });
  if (exists) back("/admin/ids", `学院代码 ${code} 已存在`);

  await prisma.college.create({ data: { code, name } });
  back("/admin/ids", "", { notice: `已添加学院 ${code} ${name}` });
}

export async function deleteCollege(formData: FormData): Promise<void> {
  await requireAdmin();
  const code = text(formData, "code");
  if (!code) back("/admin/ids", "缺少学院代码");

  await prisma.college.deleteMany({ where: { code } });
  back("/admin/ids", "", { notice: `已删除学院 ${code}（其下专业一并删除）` });
}

export async function updateCollege(formData: FormData): Promise<void> {
  await requireAdmin();
  const oldCode = text(formData, "oldCode");
  const newCode = text(formData, "code");
  const name = text(formData, "name");

  if (!isCode2(oldCode)) back("/admin/ids", "缺少原学院代码");
  if (!isCode2(newCode)) back("/admin/ids", "学院代码必须是 2 位数字");
  if (!name || name.length > 20) back("/admin/ids", "学院名称需为 1–20 字");

  const college = await prisma.college.findUnique({ where: { code: oldCode } });
  if (!college) back("/admin/ids", `学院 ${oldCode} 不存在`);

  if (newCode !== oldCode) {
    const conflict = await prisma.college.findUnique({
      where: { code: newCode },
      select: { code: true },
    });
    if (conflict) back("/admin/ids", `学院代码 ${newCode} 已被占用`);

    // code 是主键且被 Major 外键引用，用"新建 → 迁移 → 删除"避开外键即时检查
    await prisma.$transaction(async (tx) => {
      await tx.college.create({ data: { code: newCode, name } });
      await tx.major.updateMany({
        where: { collegeCode: oldCode },
        data: { collegeCode: newCode },
      });
      await tx.user.updateMany({
        where: { collegeCode: oldCode },
        data: { collegeCode: newCode, collegeName: name },
      });
      await tx.college.delete({ where: { code: oldCode } });
    });
  } else {
    await prisma.$transaction(async (tx) => {
      await tx.college.update({ where: { code: oldCode }, data: { name } });
      await tx.user.updateMany({
        where: { collegeCode: oldCode },
        data: { collegeName: name },
      });
    });
  }

  back("/admin/ids", "", { notice: `已保存学院 ${newCode} ${name}` });
}

export async function addMajor(formData: FormData): Promise<void> {
  await requireAdmin();
  const collegeCode = text(formData, "collegeCode");
  const code = text(formData, "code");
  const name = text(formData, "name");

  if (!isCode2(collegeCode) || !isCode2(code)) back("/admin/ids", "学院/专业代码必须是 2 位数字");
  if (!name || name.length > 30) back("/admin/ids", "专业名称需为 1–30 字");

  const college = await prisma.college.findUnique({
    where: { code: collegeCode },
    select: { code: true },
  });
  if (!college) back("/admin/ids", `学院代码 ${collegeCode} 不存在`);

  await prisma.major.upsert({
    where: { collegeCode_code: { collegeCode, code } },
    update: { name },
    create: { collegeCode, code, name },
  });
  back("/admin/ids", "", { notice: `已保存专业 ${collegeCode}${code} ${name}` });
}

export async function deleteMajor(formData: FormData): Promise<void> {
  await requireAdmin();
  const collegeCode = text(formData, "collegeCode");
  const code = text(formData, "code");
  if (!collegeCode || !code) back("/admin/ids", "缺少学院或专业代码");

  await prisma.major.deleteMany({ where: { collegeCode, code } });
  back("/admin/ids", "", { notice: `已删除专业 ${collegeCode}${code}` });
}

export async function importColleges(formData: FormData): Promise<void> {
  await requireAdmin();
  const raw = text(formData, "lines");
  if (!raw) back("/admin/ids", "请粘贴要导入的内容");

  let ok = 0;
  let skipped = 0;
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/\s+/);
    const code = parts[0];
    const name = parts.slice(1).join(" ");
    if (!isCode2(code) || !name) {
      skipped += 1;
      continue;
    }
    await prisma.college.upsert({
      where: { code },
      update: { name },
      create: { code, name },
    });
    ok += 1;
  }

  back("/admin/ids", "", { notice: `学院导入完成：成功 ${ok} 条，跳过 ${skipped} 条` });
}

export async function importMajors(formData: FormData): Promise<void> {
  await requireAdmin();
  const raw = text(formData, "lines");
  if (!raw) back("/admin/ids", "请粘贴要导入的内容");

  const colleges = await prisma.college.findMany({ select: { code: true } });
  const known = new Set(colleges.map((c) => c.code));

  let ok = 0;
  let skipped = 0;
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/\s+/);
    const collegeCode = parts[0];
    const code = parts[1];
    const name = parts.slice(2).join(" ");
    if (!isCode2(collegeCode) || !isCode2(code) || !name || !known.has(collegeCode)) {
      skipped += 1;
      continue;
    }
    await prisma.major.upsert({
      where: { collegeCode_code: { collegeCode, code } },
      update: { name },
      create: { collegeCode, code, name },
    });
    ok += 1;
  }

  back("/admin/ids", "", { notice: `专业导入完成：成功 ${ok} 条，跳过 ${skipped} 条` });
}

export async function addTag(formData: FormData): Promise<void> {
  await requireAdmin();
  const name = text(formData, "name");
  const category = text(formData, "category");

  const result = await createTag(name, category);
  if (!result.ok) back("/admin/tags", result.error);

  back("/admin/tags", "", { notice: `已添加标签「${result.tag.name}」` });
}

export async function updateTag(formData: FormData): Promise<void> {
  await requireAdmin();
  const tagId = text(formData, "tagId");
  const name = normalizeTagName(text(formData, "name"));
  const category = text(formData, "category");

  if (!tagId) back("/admin/tags", "缺少标签");
  if (!name) back("/admin/tags", "标签名称不能为空");
  if (name.length > 12) back("/admin/tags", "标签名称最多 12 个字");
  if (category.length > 10) back("/admin/tags", "分类名称最多 10 个字");

  const tag = await prisma.tag.findUnique({ where: { id: tagId }, select: { id: true } });
  if (!tag) back("/admin/tags", "标签不存在");

  const conflict = await prisma.tag.findUnique({
    where: { name },
    select: { id: true },
  });
  if (conflict && conflict.id !== tagId) back("/admin/tags", `标签「${name}」已存在`);

  // slug 保持不变，避免已分享的 /?tag= 链接失效
  await prisma.tag.update({
    where: { id: tagId },
    data: { name, category: category || null },
  });

  back("/admin/tags", "", { notice: `已保存标签「${name}」` });
}

export async function deleteTag(formData: FormData): Promise<void> {
  await requireAdmin();
  const tagId = text(formData, "tagId");
  if (!tagId) back("/admin/tags", "缺少标签");

  const tag = await prisma.tag.findUnique({ where: { id: tagId }, select: { name: true } });
  if (!tag) back("/admin/tags", "标签不存在");

  const [postCount, groupCount] = await Promise.all([
    prisma.postTag.count({ where: { tagId } }),
    prisma.matchGroup.count({ where: { tagId } }),
  ]);
  if (postCount > 0 || groupCount > 0) {
    back(
      "/admin/tags",
      `「${tag.name}」已被 ${postCount} 篇帖子使用，不能删除，可以改为停用`
    );
  }

  await prisma.tag.delete({ where: { id: tagId } });
  back("/admin/tags", "", { notice: `已删除标签「${tag.name}」` });
}

export async function toggleTag(formData: FormData): Promise<void> {
  await requireAdmin();
  const tagId = text(formData, "tagId");
  if (!tagId) back("/admin/tags", "缺少标签");

  const tag = await prisma.tag.findUnique({
    where: { id: tagId },
    select: { name: true, isActive: true },
  });
  if (!tag) back("/admin/tags", "标签不存在");

  await prisma.tag.update({
    where: { id: tagId },
    data: { isActive: !tag.isActive },
  });

  back("/admin/tags", "", {
    notice: `已${tag.isActive ? "停用" : "启用"}标签「${tag.name}」`,
  });
}

export async function approveTagRequest(formData: FormData): Promise<void> {
  await requireAdmin();
  const requestId = text(formData, "requestId");
  if (!requestId) back("/admin/tags", "缺少申请记录");

  const request = await prisma.tagRequest.findUnique({ where: { id: requestId } });
  if (!request) back("/admin/tags", "申请不存在");
  if (request.status !== "PENDING") back("/admin/tags", "该申请已处理");

  const result = await createTag(request.name, request.category);
  if (!result.ok) back("/admin/tags", result.error);

  await prisma.tagRequest.update({
    where: { id: request.id },
    data: { status: "APPROVED", handledAt: new Date() },
  });

  await notify(
    request.userId,
    "SYSTEM",
    "标签申请已通过",
    `「${result.tag.name}」已上线，发帖时可以直接勾选。`,
    "/posts/new"
  );

  back("/admin/tags", "", { notice: `已通过并创建标签「${result.tag.name}」` });
}

export async function rejectTagRequest(formData: FormData): Promise<void> {
  await requireAdmin();
  const requestId = text(formData, "requestId");
  if (!requestId) back("/admin/tags", "缺少申请记录");

  const request = await prisma.tagRequest.findUnique({ where: { id: requestId } });
  if (!request) back("/admin/tags", "申请不存在");
  if (request.status !== "PENDING") back("/admin/tags", "该申请已处理");

  await prisma.tagRequest.update({
    where: { id: request.id },
    data: { status: "REJECTED", handledAt: new Date() },
  });

  await notify(
    request.userId,
    "SYSTEM",
    "标签申请未通过",
    `「${request.name}」暂未通过审批，可以换个方向再申请。`,
    "/posts/new"
  );

  back("/admin/tags", "", { notice: `已拒绝标签申请「${request.name}」` });
}

// ===== 超级管理员设置管理员 =====

export async function setUserRole(formData: FormData): Promise<void> {
  // 只有超级管理员可以设置其他管理员
  const me = await requireSuperAdmin();
  const nickname = text(formData, "nickname");
  const role = text(formData, "role");

  if (!nickname) back("/admin/tags", "缺少用户昵称");
  if (!["USER", "ADMIN", "SUPER_ADMIN"].includes(role)) {
    back("/admin/tags", "角色值不合法");
  }

  const target = await prisma.user.findUnique({
    where: { nicknameLower: nickname.toLowerCase() },
    select: { id: true, nickname: true },
  });
  if (!target) back("/admin/tags", `找不到用户「${nickname}」`);

  // 不能取消自己的超级管理员身份
  if (target.id === me.id && role !== "SUPER_ADMIN") {
    back("/admin/tags", "不能取消自己的超级管理员身份");
  }

  await prisma.user.update({ where: { id: target.id }, data: { role } });

  const roleLabel =
    role === "SUPER_ADMIN" ? "超级管理员" : role === "ADMIN" ? "管理员" : "普通用户";
  back("/admin/tags", "", { notice: `已将「${target.nickname}」设为 ${roleLabel}` });
}

// ===== 管理员查看全部帖子（含已隐藏/已删除） =====

export async function adminDeletePost(formData: FormData): Promise<void> {
  await requireAdmin();
  const postId = text(formData, "postId");
  if (!postId) back("/admin/tags", "缺少帖子");

  const post = await prisma.post.findUnique({ where: { id: postId }, select: { title: true } });
  if (!post) back("/admin/tags", "帖子不存在");

  await prisma.post.update({
    where: { id: postId },
    data: { deletedAt: new Date() },
  });
  back("/admin/tags", "", { notice: `已删除帖子「${post.title}」` });
}

export async function adminHidePost(formData: FormData): Promise<void> {
  await requireAdmin();
  const postId = text(formData, "postId");
  if (!postId) back("/admin/tags", "缺少帖子");

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { title: true, hiddenByAdmin: true },
  });
  if (!post) back("/admin/tags", "帖子不存在");
  if (post.hiddenByAdmin) back("/admin/tags", "帖子已隐藏");

  await prisma.post.update({
    where: { id: postId },
    data: { hiddenByAdmin: new Date() },
  });
  back("/admin/tags", "", { notice: `已隐藏帖子「${post.title}」（仅作者可见）` });
}

export async function adminShowPost(formData: FormData): Promise<void> {
  await requireAdmin();
  const postId = text(formData, "postId");
  if (!postId) back("/admin/tags", "缺少帖子");

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { title: true, hiddenByAdmin: true },
  });
  if (!post) back("/admin/tags", "帖子不存在");
  if (!post.hiddenByAdmin) back("/admin/tags", "帖子未被隐藏");

  await prisma.post.update({
    where: { id: postId },
    data: { hiddenByAdmin: null },
  });
  back("/admin/tags", "", { notice: `已恢复帖子「${post.title}」` });
}

// ===== 邀请码管理 =====

const INVITE_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomInviteCode(length = 10): string {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += INVITE_CODE_CHARS[Math.floor(Math.random() * INVITE_CODE_CHARS.length)];
  }
  return out;
}

export async function createInvites(formData: FormData): Promise<void> {
  await requireAdmin();

  const count = Number(text(formData, "count") || "1");
  const uses = Number(text(formData, "uses") || "1");
  const note = text(formData, "note") || undefined;
  const daysRaw = text(formData, "days");

  if (!Number.isFinite(count) || count < 1 || count > 50) {
    back("/admin/tags", "数量必须是 1–50 之间的整数");
  }
  if (!Number.isFinite(uses) || uses < 1 || uses > 100) {
    back("/admin/tags", "可使用次数必须是 1–100 之间的整数");
  }

  let expiresAt: Date | undefined;
  if (daysRaw) {
    const days = Number(daysRaw);
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      back("/admin/tags", "有效期必须是 1–365 之间的整数（天数）");
    }
    expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  const created: string[] = [];
  for (let i = 0; i < count; i += 1) {
    let code = randomInviteCode();
    // 极端情况下避免重复
    for (let tries = 0; tries < 3; tries += 1) {
      const exists = await prisma.inviteCode.findUnique({ where: { code } });
      if (!exists) break;
      code = randomInviteCode();
    }
    await prisma.inviteCode.create({
      data: { code, maxUses: uses, note, expiresAt },
    });
    created.push(code);
  }

  const noticeMsg = `已生成 ${count} 个邀请码：${created.join(", ")}`;
  // 长消息存到 session？这里直接截断以免 URL 太长
  back("/admin/tags", "", { notice: count <= 10 ? noticeMsg : `已生成 ${count} 个邀请码` });
}

export async function revokeInvite(formData: FormData): Promise<void> {
  await requireAdmin();
  const code = text(formData, "code");
  if (!code) back("/admin/tags", "缺少邀请码");

  await prisma.inviteCode.deleteMany({ where: { code } });
  back("/admin/tags", "", { notice: `已撤销邀请码 ${code}` });
}

// ===== 公告管理（仅超级管理员） =====

const ANNOUNCEMENT_PATH = "/admin/announcements";
const ANNOUNCEMENT_MAX_LENGTH = 500;
const ANNOUNCEMENT_MAX_COUNT = 20;

export async function createAnnouncement(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const content = text(formData, "content");

  if (!content) back(ANNOUNCEMENT_PATH, "公告内容不能为空");
  if (content.length > ANNOUNCEMENT_MAX_LENGTH) {
    back(ANNOUNCEMENT_PATH, `公告最多 ${ANNOUNCEMENT_MAX_LENGTH} 字`);
  }

  const count = await prisma.announcement.count();
  if (count >= ANNOUNCEMENT_MAX_COUNT) {
    back(ANNOUNCEMENT_PATH, `公告最多 ${ANNOUNCEMENT_MAX_COUNT} 条，请先删除不用的公告`);
  }

  await prisma.announcement.create({ data: { content } });
  revalidatePath("/");
  back(ANNOUNCEMENT_PATH, "", { notice: "公告已发布" });
}

export async function updateAnnouncement(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = text(formData, "id");
  const content = text(formData, "content");

  if (!id) back(ANNOUNCEMENT_PATH, "缺少公告");
  if (!content) back(ANNOUNCEMENT_PATH, "公告内容不能为空");
  if (content.length > ANNOUNCEMENT_MAX_LENGTH) {
    back(ANNOUNCEMENT_PATH, `公告最多 ${ANNOUNCEMENT_MAX_LENGTH} 字`);
  }

  const existing = await prisma.announcement.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) back(ANNOUNCEMENT_PATH, "公告不存在");

  await prisma.announcement.update({ where: { id }, data: { content } });
  revalidatePath("/");
  back(ANNOUNCEMENT_PATH, "", { notice: "公告已更新" });
}

export async function toggleAnnouncement(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = text(formData, "id");
  if (!id) back(ANNOUNCEMENT_PATH, "缺少公告");

  const announcement = await prisma.announcement.findUnique({
    where: { id },
    select: { isActive: true },
  });
  if (!announcement) back(ANNOUNCEMENT_PATH, "公告不存在");

  await prisma.announcement.update({
    where: { id },
    data: { isActive: !announcement.isActive },
  });
  revalidatePath("/");
  back(ANNOUNCEMENT_PATH, "", {
    notice: `公告已${announcement.isActive ? "下线" : "上线"}`,
  });
}

export async function deleteAnnouncement(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = text(formData, "id");
  if (!id) back(ANNOUNCEMENT_PATH, "缺少公告");

  await prisma.announcement.deleteMany({ where: { id } });
  revalidatePath("/");
  back(ANNOUNCEMENT_PATH, "", { notice: "公告已删除" });
}

// ===== 用户管理（仅超级管理员） =====

const USERS_PATH = "/admin/users";

// 取目标用户并校验：不能操作另一个超级管理员
async function loadManageableUser(meId: string, userId: string) {
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, nickname: true, role: true, status: true },
  });
  if (!target) back(USERS_PATH, "用户不存在");
  if (target.role === "SUPER_ADMIN" && target.id !== meId) {
    back(USERS_PATH, "不能操作其他超级管理员");
  }
  return target;
}

export async function adminUpdateUserNickname(formData: FormData): Promise<void> {
  const me = await requireSuperAdmin();
  const userId = text(formData, "userId");
  const nickname = text(formData, "nickname");

  const parsed = nicknameSchema.safeParse(nickname);
  if (!parsed.success) back(USERS_PATH, parsed.error.issues[0].message);

  const target = await loadManageableUser(me.id, userId);
  const lower = parsed.data.toLowerCase();

  const conflict = await prisma.user.findUnique({
    where: { nicknameLower: lower },
    select: { id: true },
  });
  if (conflict && conflict.id !== target.id) {
    back(USERS_PATH, "该昵称已被使用");
  }

  await prisma.user.update({
    where: { id: target.id },
    data: { nickname: parsed.data, nicknameLower: lower },
  });
  back(USERS_PATH, "", { notice: `已将昵称改为「${parsed.data}」` });
}

export async function adminSetUserRole(formData: FormData): Promise<void> {
  const me = await requireSuperAdmin();
  const userId = text(formData, "userId");
  const role = text(formData, "role");

  if (!["USER", "ADMIN", "SUPER_ADMIN"].includes(role)) {
    back(USERS_PATH, "角色值不合法");
  }

  const target = await loadManageableUser(me.id, userId);
  // 不能取消自己的超级管理员身份，避免把自己锁在门外
  if (target.id === me.id && role !== "SUPER_ADMIN") {
    back(USERS_PATH, "不能取消自己的超级管理员身份");
  }

  await prisma.user.update({ where: { id: target.id }, data: { role } });
  const label = role === "SUPER_ADMIN" ? "超级管理员" : role === "ADMIN" ? "管理员" : "普通用户";
  back(USERS_PATH, "", { notice: `已将「${target.nickname}」设为 ${label}` });
}

export async function adminSetUserStatus(formData: FormData): Promise<void> {
  const me = await requireSuperAdmin();
  const userId = text(formData, "userId");
  const status = text(formData, "status");

  if (!["ACTIVE", "BANNED"].includes(status)) {
    back(USERS_PATH, "状态值不合法");
  }

  const target = await loadManageableUser(me.id, userId);
  if (target.id === me.id) {
    back(USERS_PATH, "不能封禁/解封自己");
  }

  await prisma.user.update({ where: { id: target.id }, data: { status } });

  if (status === "BANNED") {
    await notify(
      target.id,
      "SYSTEM",
      "账号已被封禁",
      "如有疑问请联系超级管理员。",
      "/"
    );
  }
  back(USERS_PATH, "", {
    notice: status === "BANNED" ? `已封禁「${target.nickname}」` : `已解封「${target.nickname}」`,
  });
}

// 超级管理员手动调整用户序号（论坛内唯一 ID）
export async function adminSetUserSerialNo(formData: FormData): Promise<void> {
  const me = await requireSuperAdmin();
  const userId = text(formData, "userId");
  const raw = text(formData, "serialNo");
  const serialNo = Number(raw);

  if (!userId) back(USERS_PATH, "缺少用户");
  if (!raw || !Number.isInteger(serialNo) || serialNo < 1) {
    back(USERS_PATH, "序号必须是正整数");
  }

  const target = await loadManageableUser(me.id, userId);

  const conflict = await prisma.user.findUnique({
    where: { serialNo },
    select: { id: true },
  });
  if (conflict && conflict.id !== target.id) {
    back(USERS_PATH, `序号 #${serialNo} 已被其他用户占用`);
  }

  await prisma.user.update({
    where: { id: target.id },
    data: { serialNo },
  });
  back(USERS_PATH, "", { notice: `已将「${target.nickname}」的序号改为 #${serialNo}` });
}

