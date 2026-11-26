import Link from "next/link";
import { registerInvite } from "@/app/actions";
import { SCHOOL } from "@/lib/school";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <div className="card space-y-4">
      <div>
        <h1 className="text-xl font-semibold">注册 {SCHOOL.name}</h1>
        <p className="mt-1 text-sm text-slate-500">仅限校内同学，需要管理员发放的邀请码</p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </div>
      )}

      <form action={registerInvite} className="space-y-3">
        <div>
          <label className="mb-1 block text-sm font-medium">邀请码</label>
          <input name="inviteCode" className="input" placeholder="管理员发给你的邀请码" required />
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

      <p className="text-center text-sm text-slate-500">
        已有账号？
        <Link href="/login" className="ml-1 text-slate-900 underline">
          登录
        </Link>
      </p>
    </div>
  );
}
