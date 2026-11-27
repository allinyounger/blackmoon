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
  // 标题不限字数，只要求非空
  title: z.string().trim().min(1, "请填写标题"),
  content: z.string().trim().min(1, "请填写正文").max(300, "正文最多 300 个字"),
  contact: z.string().trim().optional(),
  days: z.coerce.number().int().refine((v) => [1, 3, 7, 14].includes(v), {
    message: "有效期不正确",
  }),
  tags: z.array(z.string()).min(1, "至少选择一个标签"),
  visibleToNickname: z.string().trim().optional(),
});

// 回复正文最多 100 字
export const commentContentSchema = z
  .string()
  .trim()
  .min(1, "回复内容不能为空")
  .max(100, "回复最多 100 个字");
