"use client";

import type { ReactNode } from "react";
import Link from "next/link";

export function LoginLink({ children, className }: { children: ReactNode; className?: string }) {
  return <Link
    href="/login"
    prefetch={false}
    className={className}
    onClick={(event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      window.location.assign(new URL("/login", window.location.origin).href);
    }}
  >{children}</Link>;
}
