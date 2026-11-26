import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { parseStudentNo } from "@/lib/student-id";
import { resolveStudentNo } from "@/lib/student-registry";

type Row = { id: string; ok: boolean; detail: string };

export default async function CheckPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  await requireAdmin();
  const { ids } = await searchParams;

  const list = (ids ?? "")
    .split(/[\s,，、]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 200);

  const rows: Row[] = [];
  for (const id of list) {
    const parsed = parseStudentNo(id);
    if (!parsed.ok) {
      rows.push({ id, ok: false, detail: parsed.error });
      continue;
    }

    const resolved = await resolveStudentNo(parsed.value);
    if (!resolved.ok) {
      rows.push({
        id,
        ok: false,
        detail: `${resolved.error}（学院 ${parsed.value.collegeCode} / 专业 ${parsed.value.majorCode}）`,
      });
      continue;
    }

    rows.push({
      id,
      ok: true,
      detail: `${parsed.value.enrollYear}级 · ${resolved.value.collegeName} · ${resolved.value.majorName} · ${parsed.value.classNo}班 · ${parsed.value.serialNo}号`,
    });
  }

  const okCount = rows.filter((row) => row.ok).length;

  return (
    <div className="space-y-4">
      <Link href="/admin/ids" className="text-sm text-slate-500 hover:text-slate-700">
        ← 返回代码管理
      </Link>

      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">校验结果</h1>
        <span className="text-sm text-slate-500">
          通过 {okCount} / {rows.length}
        </span>
      </div>

      <form action="/admin/ids/check" method="get" className="card space-y-2">
        <textarea
          name="ids"
          className="input min-h-24 font-mono"
          defaultValue={list.join("\n")}
          placeholder={"202325360266\n202325360267"}
        />
        <button type="submit" className="btn">
          重新校验
        </button>
      </form>

      {rows.length === 0 ? (
        <div className="card text-center text-sm text-slate-500">没有输入学号</div>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">学号</th>
                <th className="px-3 py-2 font-medium">结果</th>
                <th className="px-3 py-2 font-medium">说明</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-3 py-2 font-mono">{row.id}</td>
                  <td className="px-3 py-2">
                    {row.ok ? (
                      <span className="text-green-600">通过</span>
                    ) : (
                      <span className="text-red-500">不通过</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-slate-600">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
