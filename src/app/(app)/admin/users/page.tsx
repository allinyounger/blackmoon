import { isSuperAdmin, requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AdminTabs } from "@/components/AdminTabs";
import { SubmitButton } from "@/components/SubmitButton";
import {
  adminSetUserRole,
  adminSetUserSerialNo,
  adminSetUserStatus,
  adminUpdateUserNickname,
} from "../actions";

const ROLE_LABEL: Record<string, string> = {
  USER: "普通用户",
  ADMIN: "管理员",
  SUPER_ADMIN: "超级管理员",
};

function RoleBadge({ role }: { role: string }) {
  if (role === "SUPER_ADMIN") {
    return <span className="chip !bg-purple-100 !text-purple-700">超管</span>;
  }
  if (role === "ADMIN") {
    return <span className="chip !bg-blue-100 !text-blue-700">管理员</span>;
  }
  return <span className="chip">普通用户</span>;
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const me = await requireSuperAdmin();
  const { error, notice } = await searchParams;

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      nickname: true,
      studentNo: true,
      authLevel: true,
      role: true,
      status: true,
      createdAt: true,
      serialNo: true,
      _count: { select: { posts: true } },
    },
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">用户管理</h1>
        <p className="mt-1 text-xs text-slate-500">
          所有注册用户都会留存在这里。可修改昵称、调整角色、封禁/解封。不能操作其他超级管理员。
        </p>
      </div>

      <AdminTabs current="users" isSuper={isSuperAdmin(me)} />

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

      <div className="card">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-medium">全部用户</h2>
          <span className="text-xs text-slate-400">共 {users.length} 人</span>
        </div>

        {users.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500">还没有用户</div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {users.map((u) => {
              const isOtherSuper = u.role === "SUPER_ADMIN" && u.id !== me.id;
              const isMe = u.id === me.id;
              const locked = isOtherSuper; // 不能动其他超管
              return (
                <li key={u.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium text-slate-800">{u.nickname}</span>
                    <RoleBadge role={u.role} />
                    {u.status === "BANNED" && (
                      <span className="chip !bg-red-100 !text-red-600">已封禁</span>
                    )}
                    {u.authLevel === "INVITE" && (
                      <span className="chip">未绑定学号</span>
                    )}
                    {isMe && <span className="chip !bg-slate-900 !text-white">我</span>}
                    <span className="ml-auto text-xs text-slate-400">
                      注册于 {u.createdAt.toLocaleDateString("zh-CN")} · 发帖 {u._count.posts}
                    </span>
                  </div>

                  <div className="mt-1 text-xs text-slate-500">
                    学号：{u.studentNo ?? "—"}
                    {u.serialNo ? ` · 序号 #${u.serialNo}` : ""}
                  </div>

                  {!locked && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <form
                        action={adminUpdateUserNickname}
                        className="flex items-center gap-1.5"
                      >
                        <input type="hidden" name="userId" value={u.id} />
                        <input
                          name="nickname"
                          className="input !py-1 text-xs"
                          defaultValue={u.nickname}
                          maxLength={20}
                          required
                        />
                        <SubmitButton className="btn-outline !py-1 text-xs" pendingText="…">
                          改昵称
                        </SubmitButton>
                      </form>

                      <form action={adminSetUserRole} className="flex items-center gap-1.5">
                        <input type="hidden" name="userId" value={u.id} />
                        <select
                          name="role"
                          className="input !py-1 text-xs"
                          defaultValue={u.role}
                          disabled={isMe && u.role === "SUPER_ADMIN"}
                        >
                          <option value="USER">普通用户</option>
                          <option value="ADMIN">管理员</option>
                          <option value="SUPER_ADMIN">超级管理员</option>
                        </select>
                        <SubmitButton className="btn-outline !py-1 text-xs" pendingText="…">
                          调角色
                        </SubmitButton>
                      </form>

                      <form action={adminSetUserStatus}>
                        <input type="hidden" name="userId" value={u.id} />
                        <input
                          type="hidden"
                          name="status"
                          value={u.status === "BANNED" ? "ACTIVE" : "BANNED"}
                        />
                        <button
                          type="submit"
                          className={`tap text-xs ${
                            u.status === "BANNED"
                              ? "text-green-600 hover:text-green-700"
                              : "text-red-500 hover:text-red-600"
                          }`}
                        >
                          {u.status === "BANNED" ? "解封" : "封禁"}
                        </button>
                      </form>

                      <form
                        action={adminSetUserSerialNo}
                        className="flex items-center gap-1.5"
                      >
                        <input type="hidden" name="userId" value={u.id} />
                        <input
                          name="serialNo"
                          type="number"
                          min={1}
                          className="input !w-20 !py-1 text-xs"
                          defaultValue={u.serialNo ?? ""}
                          required
                          title="论坛内用户序号（唯一）"
                        />
                        <SubmitButton className="btn-outline !py-1 text-xs" pendingText="…">
                          改序号
                        </SubmitButton>
                      </form>
                    </div>
                  )}

                  {locked && (
                    <div className="mt-2 text-xs text-slate-400">
                      其他超级管理员，无法在此修改（{ROLE_LABEL[u.role] ?? u.role}）
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
