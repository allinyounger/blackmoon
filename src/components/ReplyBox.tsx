"use client";

import { useState } from "react";
import { createComment } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";

const MAX = 100;

export function ReplyBox({
  postId,
  disabled,
  capHint,
}: {
  postId: string;
  disabled?: boolean;
  capHint?: string;
}) {
  const [len, setLen] = useState(0);

  return (
    <form action={createComment} className="card space-y-2">
      <input type="hidden" name="postId" value={postId} />
      <textarea
        name="content"
        className="input min-h-[80px]"
        placeholder={disabled ? capHint ?? "已达回复上限" : "写个回复...（最多 100 字）"}
        maxLength={MAX}
        required
        disabled={disabled}
        onInput={(e) => setLen(e.currentTarget.value.length)}
      />
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-1.5 text-xs text-slate-500">
          <input type="checkbox" name="onlyAuthorVisible" className="h-3.5 w-3.5" />
          仅楼主可见（私密回复）
        </label>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400">
            {len} / {MAX}
          </span>
          <SubmitButton className="btn" pendingText="发送中…" disabled={disabled}>
            回复
          </SubmitButton>
        </div>
      </div>
      {disabled && capHint && (
        <p className="text-xs text-amber-600">{capHint}</p>
      )}
    </form>
  );
}
