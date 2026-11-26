import type { Metadata } from "next";
import "./globals.css";
import { SCHOOL } from "@/lib/school";

export const metadata: Metadata = {
  title: SCHOOL.name,
  description: "校内同学按标签找搭子",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
