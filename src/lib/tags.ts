import type { Tag } from "@prisma/client";
import { prisma } from "./db";

export type CreateTagResult =
  | { ok: true; tag: Tag }
  | { ok: false; error: string };

/**
 * 规范化用户输入的标签名：去空格、去掉开头的 #
 */
export function normalizeTagName(input: string): string {
  return input.trim().replace(/^#+/, "").trim();
}

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}

/**
 * 中文名转不出有意义的 slug，退化为随机短码；纯英文/数字则转 kebab-case。
 */
function baseSlug(name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return ascii || `tag-${randomSuffix()}`;
}

async function uniqueSlug(name: string): Promise<string> {
  const base = baseSlug(name);
  for (let i = 1; i <= 20; i += 1) {
    const candidate = i === 1 ? base : `${base}-${i}`;
    const exists = await prisma.tag.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
  }
  return `${base}-${randomSuffix()}`;
}

/**
 * 创建新标签；名称重复时返回错误而不是抛异常。
 */
export async function createTag(
  nameInput: string,
  categoryInput?: string | null
): Promise<CreateTagResult> {
  const name = normalizeTagName(nameInput);
  const category = (categoryInput ?? "").trim() || null;

  if (!name) return { ok: false, error: "标签名称不能为空" };
  if (name.length > 12) return { ok: false, error: "标签名称最多 12 个字" };
  if (category && category.length > 10) {
    return { ok: false, error: "分类名称最多 10 个字" };
  }

  const exists = await prisma.tag.findUnique({
    where: { name },
    select: { id: true },
  });
  if (exists) {
    return { ok: false, error: `标签「${name}」已存在` };
  }

  const tag = await prisma.tag.create({
    data: { name, slug: await uniqueSlug(name), category },
  });
  return { ok: true, tag };
}
