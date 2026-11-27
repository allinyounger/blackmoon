import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { parseStudentNo } from "../src/lib/student-id";

const prisma = new PrismaClient();
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function randomCode(length = 10): string {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

// 生成下一个用户序号（UserSequence 单行表，原子递增）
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

async function createInvites() {
  const count = Number(arg("count") ?? 1);
  const uses = Number(arg("uses") ?? 1);
  const note = arg("note") ?? undefined;
  const days = arg("days") ? Number(arg("days")) : undefined;
  const expiresAt = days ? new Date(Date.now() + days * 24 * 60 * 60 * 1000) : undefined;

  for (let i = 0; i < count; i += 1) {
    const code = randomCode();
    await prisma.inviteCode.create({
      data: { code, maxUses: uses, note, expiresAt },
    });
    console.log(code);
  }
}

async function findUserByNickname(nickname: string) {
  const user = await prisma.user.findUnique({
    where: { nicknameLower: nickname.toLowerCase() },
  });
  if (!user) {
    console.error(`找不到用户：${nickname}`);
    process.exit(1);
  }
  return user;
}

async function banUser() {
  const nickname = arg("nickname");
  if (!nickname) throw new Error("缺少 --nickname");
  const user = await findUserByNickname(nickname);
  await prisma.user.update({ where: { id: user.id }, data: { status: "BANNED" } });
  console.log(`已封禁：${user.nickname}`);
}

async function unbanUser() {
  const nickname = arg("nickname");
  if (!nickname) throw new Error("缺少 --nickname");
  const user = await findUserByNickname(nickname);
  await prisma.user.update({ where: { id: user.id }, data: { status: "ACTIVE" } });
  console.log(`已解封：${user.nickname}`);
}

async function bindStudentNo() {
  const nickname = arg("nickname");
  const studentNo = arg("studentNo");
  if (!nickname || !studentNo) throw new Error("需要 --nickname 和 --studentNo");

  const user = await findUserByNickname(nickname);

  const parsed = parseStudentNo(studentNo);
  if (!parsed.ok) {
    console.error(`学号校验失败：${parsed.error}`);
    process.exit(1);
  }

  const college = await prisma.college.findUnique({
    where: { code: parsed.value.collegeCode },
  });
  if (!college) {
    console.error(`学院代码 ${parsed.value.collegeCode} 未登记，请先在 /admin/ids 添加`);
    process.exit(1);
  }

  const major = await prisma.major.findUnique({
    where: {
      collegeCode_code: {
        collegeCode: parsed.value.collegeCode,
        code: parsed.value.majorCode,
      },
    },
  });
  if (!major) {
    console.error(
      `专业代码 ${parsed.value.collegeCode}${parsed.value.majorCode} 未登记，请先在 /admin/ids 添加`
    );
    process.exit(1);
  }

  const occupied = await prisma.user.findUnique({ where: { studentNo } });
  if (occupied && occupied.id !== user.id) {
    console.error(`该学号已被 ${occupied.nickname} 占用，请先执行 unbind`);
    process.exit(1);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      studentNo,
      authLevel: "STUDENT",
      enrollYear: parsed.value.enrollYear,
      collegeCode: parsed.value.collegeCode,
      collegeName: college.name,
      majorCode: parsed.value.majorCode,
      majorName: major.name,
      classNo: parsed.value.classNo,
      // 注意：serialNo 现在是论坛内用户序号（UserSequence 生成），不被学号覆盖
    },
  });
  console.log(`已绑定：${user.nickname} → ${studentNo}（${college.name} ${major.name}）`);
}

async function unbindStudentNo() {
  const studentNo = arg("studentNo");
  if (!studentNo) throw new Error("缺少 --studentNo");

  const user = await prisma.user.findUnique({ where: { studentNo } });
  if (!user) {
    console.error(`没有账号占用该学号：${studentNo}`);
    process.exit(1);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { studentNo: null, authLevel: "INVITE" },
  });
  console.log(`已释放学号：${studentNo}（账号 ${user.nickname} 变为邀请码身份）`);
}

async function resetPassword() {
  const nickname = arg("nickname");
  const password = arg("password");
  if (!nickname || !password) throw new Error("需要 --nickname 和 --password");
  const user = await findUserByNickname(nickname);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(password, 10) },
  });
  console.log(`已重置密码：${user.nickname}`);
}

async function createAdmin() {
  const nickname = arg("nickname");
  const password = arg("password");
  if (!nickname || !password) throw new Error("需要 --nickname 和 --password");
  if (password.length < 8) throw new Error("密码至少 8 位");

  const exists = await prisma.user.findUnique({
    where: { nicknameLower: nickname.toLowerCase() },
  });
  if (exists) {
    console.error("昵称已存在，请用 promote 升级为管理员");
    process.exit(1);
  }

  const serialNo = await nextUserSerialNo();
  await prisma.user.create({
    data: {
      nickname,
      nicknameLower: nickname.toLowerCase(),
      passwordHash: await bcrypt.hash(password, 10),
      authLevel: "INVITE",
      role: "SUPER_ADMIN",
      serialNo,
    },
  });
  console.log(`已创建超级管理员：${nickname}（序号 #${serialNo}）`);
}

async function setRole(role: "ADMIN" | "USER" | "SUPER_ADMIN") {
  const nickname = arg("nickname");
  if (!nickname) throw new Error("缺少 --nickname");
  const user = await findUserByNickname(nickname);
  await prisma.user.update({ where: { id: user.id }, data: { role } });
  const label = role === "SUPER_ADMIN" ? "超级管理员" : role === "ADMIN" ? "管理员" : "普通用户";
  console.log(`已设为${label}：${user.nickname}`);
}

async function listColleges() {
  const colleges = await prisma.college.findMany({
    include: { majors: { orderBy: { code: "asc" } } },
    orderBy: { code: "asc" },
  });
  if (colleges.length === 0) {
    console.log("还没有登记学院，请在 /admin/ids 添加");
    return;
  }
  for (const college of colleges) {
    console.log(`${college.code} ${college.name}`);
    for (const major of college.majors) {
      console.log(`   ${major.code} ${major.name}`);
    }
  }
}

async function listTags() {
  const tags = await prisma.tag.findMany({
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });
  for (const tag of tags) {
    console.log(
      `${tag.isActive ? "✓" : "✗"} ${tag.category ?? "-"} / ${tag.name}  ` +
        `窗口${tag.matchWindowDays}天 上限${tag.maxGroupSize}人 冷却${tag.cooldownDays}天`
    );
  }
}

async function listUsers() {
  const q = arg("q");
  const users = await prisma.user.findMany({
    where: q
      ? {
          OR: [
            { nickname: { contains: q } },
            { studentNo: { contains: q } },
          ],
        }
      : undefined,
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  for (const user of users) {
    console.log(
      `${user.nickname}\t${user.studentNo ?? `INVITE:${user.authLevel}`}\t${user.status}`
    );
  }
}

async function main() {
  const command = process.argv[2];

  switch (command) {
    case "invite":
      await createInvites();
      break;
    case "ban":
      await banUser();
      break;
    case "unban":
      await unbanUser();
      break;
    case "bind":
      await bindStudentNo();
      break;
    case "unbind":
      await unbindStudentNo();
      break;
    case "reset-password":
      await resetPassword();
      break;
    case "promote":
      await setRole("ADMIN");
      break;
    case "super-promote":
      await setRole("SUPER_ADMIN");
      break;
    case "create-admin":
      await createAdmin();
      break;
    case "demote":
      await setRole("USER");
      break;
    case "colleges":
      await listColleges();
      break;
    case "tags":
      await listTags();
      break;
    case "users":
      await listUsers();
      break;
    default:
      console.log(
        [
          "用法：",
          "  npm run admin -- invite --count 5 --uses 1 --note \"给2023级软件工程\" [--days 30]",
          "  npm run admin -- ban --nickname 张三",
          "  npm run admin -- unban --nickname 张三",
          "  npm run admin -- bind --nickname 张三 --studentNo 2023010101",
          "  npm run admin -- unbind --studentNo 2023010101",
          "  npm run admin -- reset-password --nickname 张三 --password 新密码",
          "  npm run admin -- create-admin --nickname admin --password 至少8位   # 首次初始化，创建超级管理员",
          "  npm run admin -- promote --nickname 张三      # 设为普通管理员",
          "  npm run admin -- super-promote --nickname 张三  # 设为超级管理员",
          "  npm run admin -- demote --nickname 张三       # 取消管理员",
          "  npm run admin -- colleges",
          "  npm run admin -- tags",
          "  npm run admin -- users [--q 关键词]",
        ].join("\n")
      );
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
