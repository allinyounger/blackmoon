import Link from "next/link";
import { redirect } from "next/navigation";
import { PostForm } from "@/components/PostForm";
import { updatePost } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function EditPostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const user = await requireUser();

  const post = await prisma.post.findUnique({
    where: { id },
    select: {
      id: true,
      authorId: true,
      title: true,
      content: true,
      contact: true,
      deletedAt: true,
      tags: { select: { tagId: true } },
    },
  });

  if (!post || post.deletedAt) redirect("/me");
  if (post.authorId !== user.id) redirect("/me");

  const tags = await prisma.tag.findMany({
    where: { isActive: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">编辑帖子</h1>
        <Link href={`/posts/${post.id}`} className="text-sm text-slate-500 hover:text-slate-700">
          返回帖子
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="animate-fade-in rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600"
        >
          {error}
        </div>
      )}

      <PostForm
        action={updatePost}
        tags={tags}
        userId={user.id}
        draftKey={`postDraft:edit:${user.id}:${post.id}`}
        submitLabel="保存修改"
        initial={{
          postId: post.id,
          title: post.title,
          content: post.content,
          contact: post.contact ?? "",
          tags: post.tags.map((t) => t.tagId),
        }}
      />

      <p className="text-center text-xs text-slate-400">
        修改只更新内容，不会重新匹配；想让更多人看到请用「重新推送」。
      </p>
    </div>
  );
}
