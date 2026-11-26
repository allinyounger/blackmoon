import Link from "next/link";
import { registerInvite, registerStudent } from "@/app/actions";
import { SCHOOL } from "@/lib/school";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; error?: string }>;
}) {
  const { tab, error } = await searchParams;
  const active = tab === "invite" ? "invite" : "student";

  return (
    <div className="card space-y-4">
      <div>
        <h1 className="text-xl font-semibold">注册 {SCHOOL.name}</h1>
        <p className="mt-1 text-sm text-slate-500">仅限校内同学</p>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1 text-sm">
        <Link
          href="/register?tab=student"
          className={`rounded-md py-1.5 text-center ${
            active === "student" ? "bg-white font-medium shadow-sm" : "text-slate-500"
          }`}
        >
          学号注册
        </Link>
        <Link
          href="/register?tab=invite"
          className={`rounded-md py-1.5 text-center ${
            active === "invite" ? "bg-white font-medium shadow-sm" : "text-slate-500"
          }`}
        >
          邀请码注册
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </div>
      )}

      {active === "student" ? (
        <form action={registerStudent} className="space-y-3">
          <div>
            <label className="mb-1 block text-sm font-medium">学号</label>
            <input
              name="studentNo"
              className="input"
              inputMode="numeric"
              placeholder="12 位数字学号"
              required
            />
            <p className="mt-1 text-xs text-slate-400">
              共 12 位：年份 4 位 + 学院 2 位 + 专业 2 位 + 班级 2 位 + 学号 2 位
            </p>
            <p className="mt-1 text-xs text-slate-400">
              例：202325360266 → 2023 年入学、25 学院、36 专业、02 班、66 号
            </p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">昵称</label>
            <input name="nickname" className="input" maxLength={20} required />
            <p className="mt-1 text-xs text-slate-400">昵称会公开展示，不要用真实姓名</p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">密码</label>
            <input
              name="password"
              type="password"
              className="input"
              minLength={8}
              autoComplete="new-password"
              required
            />
          </div>
          <button type="submit" className="btn w-full">
            注册
          </button>
        </form>
      ) : (
        <form action={registerInvite} className="space-y-3">
          <div>
            <label className="mb-1 block text-sm font-medium">邀请码</label>
            <input name="inviteCode" className="input" placeholder="管理员发给你的邀请码" required />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">昵称</label>
            <input name="nickname" className="input" maxLength={20} required />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">密码</label>
            <input
              name="password"
              type="password"
              className="input"
              minLength={8}
              autoComplete="new-password"
              required
            />
          </div>
          <button type="submit" className="btn w-full">
            注册
          </button>
        </form>
      )}

      <p className="text-center text-sm text-slate-500">
        已有账号？
        <Link href="/login" className="ml-1 text-slate-900 underline">
          登录
        </Link>
      </p>
    </div>
  );
}
