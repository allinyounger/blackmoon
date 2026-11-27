import { bindStudentNo, changePassword } from "@/app/actions";
import { requireUser } from "@/lib/auth";

export default async function MePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { error, notice } = await searchParams;
  const user = await requireUser();

  const isAdminRole = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  const needBind = !isAdminRole && user.authLevel === "INVITE" && !user.studentNo;

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">我的</h1>

      {error && (
        <div
          role="alert"
          className="animate-fade-in rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="animate-fade-in rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700"
        >
          {notice}
        </div>
      )}

      <section className="card space-y-1 text-sm">
        <div className="text-base font-medium">
          {user.nickname}
          {user.role === "SUPER_ADMIN" && (
            <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700">
              超级管理员
            </span>
          )}
          {user.role === "ADMIN" && (
            <span className="ml-2 rounded bg-blue-100 px-1.5 py-0.5 text-xs text-blue-700">
              管理员
            </span>
          )}
        </div>
        <div className="text-slate-500">
          {user.authLevel === "STUDENT" ? (
            <>
              {user.studentNo}
              {user.enrollYear ? ` · ${user.enrollYear}级` : ""}
              {user.collegeName ? ` · ${user.collegeName}` : ""}
              {user.majorName ? ` · ${user.majorName}` : ""}
              {user.classNo !== null ? ` · ${user.classNo}班` : ""}
            </>
          ) : (
            <span className="text-amber-600">邀请码账号</span>
          )}
        </div>
      </section>

      {needBind && (
        <section className="card space-y-3">
          <div>
            <h2 className="font-medium">绑定学号</h2>
            <p className="mt-1 text-xs text-slate-500">发帖前需要先填学号，方便同学认出你。</p>
          </div>
          <form action={bindStudentNo} className="space-y-3">
            <input name="studentNo" className="input" placeholder="填写你的学号" required />
            <button type="submit" className="btn">
              绑定学号
            </button>
          </form>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="font-medium">修改密码</h2>
        <form action={changePassword} className="space-y-3">
          <input
            name="oldPassword"
            type="password"
            className="input"
            placeholder="原密码"
            autoComplete="current-password"
            required
          />
          <input
            name="newPassword"
            type="password"
            className="input"
            placeholder="新密码（至少 8 位）"
            autoComplete="new-password"
            minLength={8}
            required
          />
          <button type="submit" className="btn">
            保存
          </button>
        </form>
      </section>
    </div>
  );
}
