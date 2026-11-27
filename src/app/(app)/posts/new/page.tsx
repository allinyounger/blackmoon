import Link from "next/link";
import { PostForm } from "@/components/PostForm";
import { createPost } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function NewPostPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const user = await requireUser();

  const tags = await prisma.tag.findMany({
    where: { isActive: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">发帖</h1>
        <Link href="/" className="text-sm text-slate-500 hover:text-slate-700">
          返回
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
        action={createPost}
        tags={tags}
        userId={user.id}
        draftKey={`postDraft:${user.id}`}
        submitLabel="发布"
      />
    </div>
  );
}
