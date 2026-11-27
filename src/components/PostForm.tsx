"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { SubmitButton } from "@/components/SubmitButton";

type Tag = { id: string; name: string; category: string | null };

const SUBMIT_FLAG = "postSubmitAttempted";
const SUBMIT_USER = "postSubmitUser";
const SUBMIT_DRAFT_KEY = "postSubmitDraftKey";
const CONTENT_MAX = 300;

type Draft = {
  title: string;
  content: string;
  contact: string;
  visibleToNickname: string;
  days: string;
  tags: string[];
};

export type PostFormInitial = {
  postId: string;
  title: string;
  content: string;
  contact: string;
  tags: string[];
};

function readDraft(draftKey: string): Draft | null {
  try {
    const raw = localStorage.getItem(draftKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Draft>;
    return {
      title: String(parsed.title ?? ""),
      content: String(parsed.content ?? ""),
      contact: String(parsed.contact ?? ""),
      visibleToNickname: String(parsed.visibleToNickname ?? ""),
      days: String(parsed.days ?? "7"),
      tags: Array.isArray(parsed.tags) ? parsed.tags.map(String) : [],
    };
  } catch {
    return null;
  }
}

function setField(form: HTMLFormElement, name: string, value: string) {
  const el = form.elements.namedItem(name);
  if (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
    el.value = value;
  }
}

function applyDraftOrInitial(
  form: HTMLFormElement,
  source: Draft | PostFormInitial,
  isDraft: boolean
) {
  setField(form, "title", source.title);
  setField(form, "content", source.content);
  setField(form, "contact", source.contact);
  if (isDraft) {
    const d = source as Draft;
    setField(form, "visibleToNickname", d.visibleToNickname);
    setField(form, "days", d.days);
  }
  const tagSet = new Set(source.tags);
  form
    .querySelectorAll<HTMLInputElement>('input[name="tags"][type="checkbox"]')
    .forEach((cb) => {
      cb.checked = tagSet.has(cb.value);
    });
  return source.content.length;
}

export function PostForm({
  action,
  tags,
  userId,
  draftKey,
  initial,
  submitLabel = "发布",
}: {
  action: (formData: FormData) => Promise<void>;
  tags: Tag[];
  userId: string;
  draftKey: string;
  initial?: PostFormInitial;
  submitLabel?: string;
}) {
  const editing = Boolean(initial);
  const formRef = useRef<HTMLFormElement>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [contentLen, setContentLen] = useState(initial?.content.length ?? 0);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // 回到编辑页（发帖/改帖）时清理提交标记：
  // 成功提交会跳去详情页（由 ClearPostDraft 清草稿）；
  // 失败提交会跳回本页，此时清除标记、保留草稿。
  useEffect(() => {
    const isEditorPage =
      pathname === "/posts/new" || /^\/posts\/[^/]+\/edit$/.test(pathname);
    if (isEditorPage && sessionStorage.getItem(SUBMIT_FLAG) === "1") {
      sessionStorage.removeItem(SUBMIT_FLAG);
      sessionStorage.removeItem(SUBMIT_USER);
      sessionStorage.removeItem(SUBMIT_DRAFT_KEY);
    }
  }, [pathname, searchParams]);

  // 恢复：优先本地草稿，其次服务端传入的初始值（编辑场景）
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const draft = readDraft(draftKey);
    if (draft) {
      const len = applyDraftOrInitial(form, draft, true);
      setContentLen(len);
      setHasDraft(true);
    } else if (initial) {
      const len = applyDraftOrInitial(form, initial, false);
      setContentLen(len);
      setHasDraft(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  function persist() {
    const form = formRef.current;
    if (!form) return;
    const fd = new FormData(form);
    const content = String(fd.get("content") ?? "");
    setContentLen(content.length);
    const draft: Draft = {
      title: String(fd.get("title") ?? ""),
      content,
      contact: String(fd.get("contact") ?? ""),
      visibleToNickname: editing ? "" : String(fd.get("visibleToNickname") ?? ""),
      days: String(fd.get("days") ?? "7"),
      tags: fd.getAll("tags").map(String),
    };
    const empty =
      !draft.title &&
      !draft.content &&
      !draft.contact &&
      !draft.visibleToNickname &&
      draft.tags.length === 0;
    if (empty) {
      localStorage.removeItem(draftKey);
      setHasDraft(false);
    } else {
      localStorage.setItem(draftKey, JSON.stringify(draft));
      setHasDraft(true);
    }
    setJustSaved(true);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => setJustSaved(false), 1200);
  }

  function clearDraft() {
    const form = formRef.current;
    if (form) form.reset();
    localStorage.removeItem(draftKey);
    setHasDraft(false);
    setContentLen(0);
    // 编辑场景：清空后恢复成初始值，避免变成全空
    if (initial && formRef.current) {
      const len = applyDraftOrInitial(formRef.current, initial, false);
      setContentLen(len);
    }
  }

  function handleSubmit() {
    sessionStorage.setItem(SUBMIT_FLAG, "1");
    sessionStorage.setItem(SUBMIT_USER, userId);
    sessionStorage.setItem(SUBMIT_DRAFT_KEY, draftKey);
  }

  const grouped = new Map<string, Tag[]>();
  for (const tag of tags) {
    const key = tag.category ?? "其它";
    const list = grouped.get(key) ?? [];
    list.push(tag);
    grouped.set(key, list);
  }

  return (
    <form
      ref={formRef}
      action={action}
      onInput={persist}
      onChange={persist}
      onSubmit={handleSubmit}
      className="card space-y-4"
    >
      {initial && <input type="hidden" name="postId" value={initial.postId} />}

      <div>
        <label className="mb-1 block text-sm font-medium">标题</label>
        <input name="title" className="input" required />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">
          正文 <span className="text-slate-400">（最多 {CONTENT_MAX} 字）</span>
        </label>
        <textarea
          name="content"
          className="input min-h-32"
          required
          maxLength={CONTENT_MAX}
          placeholder="说说你的需求，比如时间、地点、人数……"
        />
        <div className="mt-1 text-right text-xs text-slate-400">
          {contentLen} / {CONTENT_MAX}
        </div>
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
                    className="cursor-pointer rounded-full border border-slate-300 px-3 py-1 text-xs text-slate-600 transition has-[:checked]:border-slate-900 has-[:checked]:bg-slate-900 has-[:checked]:text-white"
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
        <input name="contact" className="input" placeholder="微信号 / QQ / 手机号" />
      </div>

      {!editing && (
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
            <input name="visibleToNickname" className="input" placeholder="对方昵称" />
            <p className="mt-1 text-xs text-slate-400">填了就只有对方能看到，且不参与匹配</p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>
          {justSaved
            ? "已自动保存草稿"
            : hasDraft
              ? "草稿已保存，离开页面也不会丢失"
              : "内容会自动保存到本地"}
        </span>
        {hasDraft && (
          <button
            type="button"
            onClick={clearDraft}
            className="tap text-slate-500 hover:text-red-500"
          >
            {editing ? "恢复原文" : "清除草稿"}
          </button>
        )}
      </div>

      <SubmitButton className="btn w-full" pendingText={`${submitLabel}中…`}>
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
