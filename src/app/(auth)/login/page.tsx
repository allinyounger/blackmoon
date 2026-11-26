import Link from "next/link";
import { login } from "@/app/actions";
import { SCHOOL } from "@/lib/school";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <div className="card space-y-4">
      <div>
        <h1 className="text-xl font-semibold">{SCHOOL.name}</h1>
        <p className="mt-1 text-sm text-slate-500">用昵称和密码登录</p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </div>
      )}

      <form action={login} className="space-y-3">
        <div>
          <label className="mb-1 block text-sm font-medium">昵称</label>
          <input name="nickname" className="input" autoComplete="username" required />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">密码</label>
          <input
            name="password"
            type="password"
            className="input"
            autoComplete="current-password"
            required
          />
        </div>
        <button type="submit" className="btn w-full">
          登录
        </button>
      </form>

      <p className="text-center text-sm text-slate-500">
        还没有账号？
        <Link href="/register" className="ml-1 text-slate-900 underline">
          注册
        </Link>
      </p>
    </div>
  );
}
