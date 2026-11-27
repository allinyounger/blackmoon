// 学号结构：入学年份(4) + 学院代码(2) + 专业代码(2) + 班级(2) + 班内学号(2)
// 例：2023 25 36 02 66
//
// 学院、专业代码不写死在这里，改由管理员在 /admin/ids 页面维护（存数据库）。
// 这里只保留格式和年份范围；如需调整位数，只改 pattern 和下面的注释即可。

export const SCHOOL = {
  name: "blackmoon校内论坛",

  pattern:
    /^(?<year>\d{4})(?<college>\d{2})(?<major>\d{2})(?<classNo>\d{2})(?<serial>\d{2})$/,

  yearMin: 2015,
  yearMax: 2035,
};
