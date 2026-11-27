"use client";

import { useEffect } from "react";

const SUBMIT_FLAG = "postSubmitAttempted";
const SUBMIT_USER = "postSubmitUser";
const SUBMIT_DRAFT_KEY = "postSubmitDraftKey";

/**
 * 发帖/改帖成功后会跳转到帖子详情页，此组件在详情页挂载时
 * 检测到「提交成功」标记，就清除本次提交对应的本地草稿。
 */
export function ClearPostDraft() {
  useEffect(() => {
    if (sessionStorage.getItem(SUBMIT_FLAG) === "1") {
      const key = sessionStorage.getItem(SUBMIT_DRAFT_KEY);
      if (key) {
        localStorage.removeItem(key);
      } else {
        // 兼容旧标记
        const uid = sessionStorage.getItem(SUBMIT_USER);
        if (uid) localStorage.removeItem(`postDraft:${uid}`);
      }
      sessionStorage.removeItem(SUBMIT_FLAG);
      sessionStorage.removeItem(SUBMIT_USER);
      sessionStorage.removeItem(SUBMIT_DRAFT_KEY);
    }
  }, []);

  return null;
}
