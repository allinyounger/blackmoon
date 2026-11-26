import Link from "next/link";
import { requestTag } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

const STATUS_TEXT: Record<string, string> = {
  PENDING: "审批中",
  APPROVED: "已通过",
  REJECTED: "未通过",
};

export default async function TagRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { error, notice } = await searchParams;
  const user = await requireUser();

  const requests = await prisma.tagRequest.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">申请新标签</h1>
        <Link href="/posts/new" className="text-sm text-slate-500 hover:text-slate-700">
          去发帖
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

      <form action={requestTag} className="card space-y-3">
        <p className="text-xs text-slate-500">
          发帖时必须选择已有标签。如果确实需要新标签，提交申请，管理员审批通过后会自动上线。
        </p>
        <div>
          <label className="mb-1 block text-sm font-medium">标签名称</label>
          <input name="name" className="input" maxLength={12} placeholder="如：骑行" required />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">
            分类 <span className="text-slate-400">（选填）</span>
          </label>
          <input
            name="category"
            className="input"
            maxLength={10}
            placeholder="如：运动 / 学习 / 生活"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">
            申请理由 <span className="text-slate-400">（选填）</span>
          </label>
          <input
            name="reason"
            className="input"
            maxLength={100}
            placeholder="简单说明用途，方便管理员判断"
          />
        </div>
        <button type="submit" className="btn w-full">
          提交申请
        </button>
      </form>

      <section className="space-y-2">
        <h2 className="font-medium">我的申请</h2>
        {requests.length === 0 ? (
          <div className="card text-center text-sm text-slate-500">还没有提交过申请</div>
        ) : (
          requests.map((request) => (
            <div key={request.id} className="card flex items-center justify-between gap-2 text-sm">
              <div>
                <span className="font-medium">{request.name}</span>
                <span className="ml-2 text-xs text-slate-400">
                  {request.category ?? "未分类"} · {request.createdAt.toLocaleDateString("zh-CN")}
                </span>
              </div>
              <span
                className={
                  request.status === "APPROVED"
                    ? "shrink-0 text-xs text-green-600"
                    : request.status === "REJECTED"
                      ? "shrink-0 text-xs text-slate-400"
                      : "shrink-0 text-xs text-amber-600"
                }
              >
                {STATUS_TEXT[request.status] ?? request.status}
              </span>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
