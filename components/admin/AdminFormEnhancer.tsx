"use client";

import { useEffect } from "react";

const MIN_HEIGHT = 42;
const MAX_HEIGHT = 192;

function resizeTextarea(textarea: HTMLTextAreaElement) {
  textarea.rows = 1;
  textarea.style.height = "0px";
  const nextHeight = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, textarea.scrollHeight));
  textarea.style.height = `${nextHeight}px`;
  textarea.style.overflowY = textarea.scrollHeight > MAX_HEIGHT ? "auto" : "hidden";
}

export function AdminFormEnhancer() {
  useEffect(() => {
    const resizeAll = () => {
      document.querySelectorAll<HTMLTextAreaElement>(".admin-shell textarea").forEach(resizeTextarea);
    };

    resizeAll();

    const onInput = (event: Event) => {
      if (event.target instanceof HTMLTextAreaElement && event.target.closest(".admin-shell")) {
        resizeTextarea(event.target);
      }
    };

    const observer = new MutationObserver(() => requestAnimationFrame(resizeAll));
    const root = document.querySelector(".admin-shell");
    if (root) observer.observe(root, { childList: true, subtree: true });
    document.addEventListener("input", onInput, true);

    return () => {
      observer.disconnect();
      document.removeEventListener("input", onInput, true);
    };
  }, []);

  return null;
}
