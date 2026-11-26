import { prisma } from "./db";
import type { ParsedStudentNo } from "./student-id";

export type ResolvedStudentNo = {
  collegeName: string;
  majorName: string;
};

export type ResolveResult =
  | { ok: true; value: ResolvedStudentNo }
  | { ok: false; error: string };

/**
 * 用管理员维护的学院 / 专业代码表做二次校验。
 */
export async function resolveStudentNo(
  parsed: ParsedStudentNo
): Promise<ResolveResult> {
  const college = await prisma.college.findUnique({
    where: { code: parsed.collegeCode },
    select: { name: true },
  });
  if (!college) {
    return { ok: false, error: "学院代码未登记，请联系管理员" };
  }

  const major = await prisma.major.findUnique({
    where: {
      collegeCode_code: {
        collegeCode: parsed.collegeCode,
        code: parsed.majorCode,
      },
    },
    select: { name: true },
  });
  if (!major) {
    return { ok: false, error: "专业代码未登记，请联系管理员" };
  }

  return { ok: true, value: { collegeName: college.name, majorName: major.name } };
}
