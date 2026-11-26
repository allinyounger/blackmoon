import { describe, expect, it } from "vitest";
import { parseStudentNo } from "./student-id";

describe("parseStudentNo", () => {
  it("接受 12 位学号并解析出各字段", () => {
    const result = parseStudentNo("202325360266");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.enrollYear).toBe(2023);
      expect(result.value.collegeCode).toBe("25");
      expect(result.value.majorCode).toBe("36");
      expect(result.value.classNo).toBe(2);
      expect(result.value.serialNo).toBe(66);
    }
  });

  it("保留学院代码的前导零", () => {
    const result = parseStudentNo("202305010101");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.collegeCode).toBe("05");
      expect(result.value.majorCode).toBe("01");
      expect(result.value.classNo).toBe(1);
      expect(result.value.serialNo).toBe(1);
    }
  });

  it("位数不对时拒绝", () => {
    expect(parseStudentNo("20232536026").ok).toBe(false);
    expect(parseStudentNo("2023253602666").ok).toBe(false);
    expect(parseStudentNo("abcdefghijkl").ok).toBe(false);
    expect(parseStudentNo("").ok).toBe(false);
  });

  it("年份越界时拒绝", () => {
    const result = parseStudentNo("199925360266");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("学号年份不正确");
  });

  it("忽略首尾空格", () => {
    expect(parseStudentNo(" 202325360266 ").ok).toBe(true);
  });
});
