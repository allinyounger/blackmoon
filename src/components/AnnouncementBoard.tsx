"use client";

import { useState } from "react";

export type AnnouncementItem = {
  id: string;
  content: string;
};

export function AnnouncementBoard({ items }: { items: AnnouncementItem[] }) {
  const [open, setOpen] = useState(true);

  if (items.length === 0) return null;

  return (
    <section
      aria-label="公告"
      className="animate-pop overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-white shadow-sm"
    >
      <div className="flex items-center gap-2 px-4 py-3">
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-70" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
        </span>
        <h2 className="text-sm font-semibold text-amber-900">公告</h2>
        <span className="text-xs text-amber-600/70">{items.length} 条</span>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="announcement-body"
          className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-amber-700 transition duration-200 hover:bg-amber-100 active:scale-95"
        >
          {open ? "收起" : "展开"}
          <svg
            viewBox="0 0 16 16"
            aria-hidden="true"
            className={`h-3.5 w-3.5 transition-transform duration-300 ${open ? "rotate-180" : ""}`}
          >
            <path
              d="M4 6l4 4 4-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      <div
        id="announcement-body"
        className={`grid transition-all duration-300 ease-out ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <ul className="space-y-2 px-4 pb-4">
            {items.map((item, index) => (
              <li
                key={item.id}
                className="animate-fade-up flex gap-2 text-sm leading-6 text-slate-700"
                style={{ animationDelay: `${index * 60}ms` }}
              >
                <span
                  className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400"
                  aria-hidden="true"
                />
                <p className="whitespace-pre-line">{item.content}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
