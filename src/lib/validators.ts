import { z } from "zod";

export const nicknameSchema = z
  .string()
  .trim()
  .min(2, "昵称至少 2 个字")
  .max(20, "昵称最多 20 个字");

export const passwordSchema = z
  .string()
  .min(8, "密码至少 8 位")
  .max(72, "密码太长");

export const studentNoSchema = z
  .string()
  .trim()
  .min(1, "请输入学号")
  .max(20, "学号太长");

export const inviteCodeSchema = z
  .string()
  .trim()
  .min(4, "请输入邀请码")
  .max(32, "邀请码不正确");

export const postSchema = z.object({
  title: z.string().trim().min(2, "标题至少 2 个字").max(50, "标题最多 50 个字"),
  content: z
    .string()
    .trim()
    .min(10, "正文至少 10 个字")
    .max(2000, "正文最多 2000 个字"),
  contact: z.string().trim().max(100, "联系方式最多 100 个字").optional(),
  days: z.coerce.number().int().refine((v) => [1, 3, 7, 14].includes(v), {
    message: "有效期不正确",
  }),
  tags: z.array(z.string()).min(1, "至少选择一个标签"),
  visibleToNickname: z.string().trim().max(20).optional(),
});
