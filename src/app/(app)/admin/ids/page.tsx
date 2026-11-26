import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  addCollege,
  addMajor,
  deleteCollege,
  deleteMajor,
  importColleges,
  importMajors,
  updateCollege,
} from "../actions";

export default async function AdminIdsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  await requireAdmin();
  const { error, notice } = await searchParams;

  const colleges = await prisma.college.findMany({
    include: { majors: { orderBy: { code: "asc" } } },
    orderBy: { code: "asc" },
  });
  const majorCount = colleges.reduce((sum, college) => sum + college.majors.length, 0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">学号代码管理</h1>
        <p className="mt-1 text-xs text-slate-500">
          学号 = 年份(4) + 学院(2) + 专业(2) + 班级(2) + 学号(2)。这里维护学院和专业代码，
          学生注册时按此校验；代码没登记的学号会被拒绝。
        </p>
      </div>

      <div className="flex gap-4 text-sm">
        <span className="font-medium text-slate-900">学号代码</span>
        <Link href="/admin/tags" className="text-slate-500 hover:text-slate-700">
          标签
        </Link>
        <Link href="/admin/tags#invites" className="text-slate-500 hover:text-slate-700">
          邀请码
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
          {notice}
        </div>
      )}

      <div className="flex gap-3 text-sm text-slate-500">
        <span>已登记学院 {colleges.length} 个</span>
        <span>已登记专业 {majorCount} 个</span>
      </div>

      <form action="/admin/ids/check" method="get" className="card space-y-2">
        <h2 className="font-medium">学号校验器</h2>
        <p className="text-xs text-slate-400">粘贴一批学号（换行或空格分隔），检查是否能注册。</p>
        <textarea
          name="ids"
          className="input min-h-24 font-mono"
          placeholder={"202325360266\n202325360267"}
        />
        <button type="submit" className="btn">
          校验
        </button>
      </form>

      <form action={addCollege} className="card space-y-2">
        <h2 className="font-medium">添加学院</h2>
        <div className="flex gap-2">
          <input
            name="code"
            className="input w-20 text-center font-mono"
            maxLength={2}
            placeholder="25"
            required
          />
          <input name="name" className="input" maxLength={20} placeholder="学院名称" required />
          <button type="submit" className="btn shrink-0">
            添加
          </button>
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="font-medium">学院与专业</h2>
        {colleges.length === 0 && (
          <div className="card text-center text-sm text-slate-500">
            还没有学院，先在下面批量导入或手动添加。
          </div>
        )}
        {colleges.map((college) => (
          <div key={college.code} className="card space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="chip font-mono">{college.code}</span>
                <span className="font-medium">{college.name}</span>
                <span className="text-xs text-slate-400">{college.majors.length} 个专业</span>
              </div>
              <form action={deleteCollege}>
                <input type="hidden" name="code" value={college.code} />
                <button type="submit" className="text-xs text-red-500 hover:text-red-600">
                  删除学院
                </button>
              </form>
            </div>

            <ul className="divide-y divide-slate-100 text-sm">
              {college.majors.map((major) => (
                <li key={major.code} className="flex items-center justify-between py-1.5">
                  <span>
                    <span className="font-mono text-slate-500">{major.code}</span> · {major.name}
                  </span>
                  <form action={deleteMajor}>
                    <input type="hidden" name="collegeCode" value={college.code} />
                    <input type="hidden" name="code" value={major.code} />
                    <button type="submit" className="text-xs text-slate-400 hover:text-red-500">
                      删除
                    </button>
                  </form>
                </li>
              ))}
              {college.majors.length === 0 && (
                <li className="py-1.5 text-slate-400">还没有专业</li>
              )}
            </ul>

            <form action={addMajor} className="flex gap-2">
              <input type="hidden" name="collegeCode" value={college.code} />
              <input
                name="code"
                className="input w-20 text-center font-mono"
                maxLength={2}
                placeholder="36"
                required
              />
              <input name="name" className="input" maxLength={30} placeholder="专业名称" required />
              <button type="submit" className="btn-outline shrink-0">
                加专业
              </button>
            </form>

            <details className="rounded-lg border border-slate-200 px-3 py-2">
              <summary className="cursor-pointer text-xs text-slate-500">
                编辑学院代码 / 名称
              </summary>
              <form action={updateCollege} className="mt-2 flex gap-2">
                <input type="hidden" name="oldCode" value={college.code} />
                <input
                  name="code"
                  className="input w-20 text-center font-mono"
                  maxLength={2}
                  defaultValue={college.code}
                  required
                />
                <input
                  name="name"
                  className="input"
                  maxLength={20}
                  defaultValue={college.name}
                  required
                />
                <button type="submit" className="btn-outline shrink-0">
                  保存
                </button>
              </form>
              <p className="mt-1 text-xs text-slate-400">
                改代码会同步更新其下所有专业和已注册用户的学院信息
              </p>
            </details>
          </div>
        ))}
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <form action={importColleges} className="card space-y-2">
          <h2 className="font-medium">批量导入学院</h2>
          <p className="text-xs text-slate-400">每行：学院代码 学院名称</p>
          <textarea
            name="lines"
            className="input min-h-28 font-mono text-xs"
            placeholder={"25 计算机学院\n26 电子信息学院"}
          />
          <button type="submit" className="btn">
            导入
          </button>
        </form>

        <form action={importMajors} className="card space-y-2">
          <h2 className="font-medium">批量导入专业</h2>
          <p className="text-xs text-slate-400">每行：学院代码 专业代码 专业名称（学院需先存在）</p>
          <textarea
            name="lines"
            className="input min-h-28 font-mono text-xs"
            placeholder={"25 36 软件工程\n25 37 计算机科学与技术"}
          />
          <button type="submit" className="btn">
            导入
          </button>
        </form>
      </section>
    </div>
  );
}
