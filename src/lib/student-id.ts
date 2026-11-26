import { SCHOOL } from "./school";

export type ParsedStudentNo = {
  enrollYear: number;
  collegeCode: string;
  majorCode: string;
  classNo: number;
  serialNo: number;
};

export type ParseResult =
  | { ok: true; value: ParsedStudentNo }
  | { ok: false; error: string };

/**
 * 纯格式校验，不查数据库。
 * 学院 / 专业是否存在由 student-registry.ts 查库确认。
 */
export function parseStudentNo(input: string): ParseResult {
  const studentNo = input.trim();
  const match = SCHOOL.pattern.exec(studentNo);
  if (!match?.groups) {
    return { ok: false, error: "学号格式不正确，应为 12 位数字" };
  }

  const enrollYear = Number(match.groups.year);
  if (enrollYear < SCHOOL.yearMin || enrollYear > SCHOOL.yearMax) {
    return { ok: false, error: "学号年份不正确" };
  }

  return {
    ok: true,
    value: {
      enrollYear,
      collegeCode: match.groups.college,
      majorCode: match.groups.major,
      classNo: Number(match.groups.classNo),
      serialNo: Number(match.groups.serial),
    },
  };
}
