import Link from "next/link";
import { createPost } from "@/app/actions";
import { prisma } from "@/lib/db";

export default async function NewPostPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const tags = await prisma.tag.findMany({
    where: { isActive: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });

  const grouped = new Map<string, typeof tags>();
  for (const tag of tags) {
    const key = tag.category ?? "其它";
    const list = grouped.get(key) ?? [];
    list.push(tag);
    grouped.set(key, list);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">发帖</h1>
        <Link href="/" className="text-sm text-slate-500 hover:text-slate-700">
          返回
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </div>
      )}

      <form action={createPost} className="card space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium">标题</label>
          <input name="title" className="input" maxLength={50} required />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">正文</label>
          <textarea
            name="content"
            className="input min-h-32"
            maxLength={2000}
            required
            placeholder="说说你的需求，比如时间、地点、人数……"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">
            标签 <span className="text-slate-400">（至少 1 个，可多选）</span>
          </label>
          <div className="space-y-3">
            {Array.from(grouped.entries()).map(([category, items]) => (
              <div key={category}>
                <div className="mb-1 text-xs text-slate-400">{category}</div>
                <div className="flex flex-wrap gap-2">
                  {items.map((tag) => (
                    <label
                      key={tag.id}
                      className="cursor-pointer rounded-full border border-slate-300 px-3 py-1 text-xs text-slate-600 has-[:checked]:border-slate-900 has-[:checked]:bg-slate-900 has-[:checked]:text-white"
                    >
                      <input type="checkbox" name="tags" value={tag.id} className="sr-only" />
                      {tag.name}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-400">
            没有想要的标签？
            <Link href="/tags/request" className="ml-1 text-slate-700 underline">
              申请新增
            </Link>
          </p>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">
            联系方式 <span className="text-slate-400">（选填，仅匹配到的人可见）</span>
          </label>
          <input name="contact" className="input" maxLength={100} placeholder="微信号 / QQ / 手机号" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-sm font-medium">有效期</label>
            <select name="days" className="input" defaultValue="7">
              <option value="1">1 天</option>
              <option value="3">3 天</option>
              <option value="7">7 天</option>
              <option value="14">14 天</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">
              指定人可见 <span className="text-slate-400">（选填）</span>
            </label>
            <input
              name="visibleToNickname"
              className="input"
              maxLength={20}
              placeholder="对方昵称"
            />
            <p className="mt-1 text-xs text-slate-400">填了就只有对方能看到，且不参与匹配</p>
          </div>
        </div>

        <button type="submit" className="btn w-full">
          发布
        </button>
      </form>
    </div>
  );
}
