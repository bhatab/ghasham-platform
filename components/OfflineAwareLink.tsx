"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

type Props = ComponentProps<typeof Link>;

export function OfflineAwareLink({ href, onClick, ...props }: Props) {
  return (
    <Link
      href={href}
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || navigator.onLine) return;
        event.preventDefault();
        window.location.assign(typeof href === "string" ? href : href.pathname ?? "/");
      }}
    />
  );
}
