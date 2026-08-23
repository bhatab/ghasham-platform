import type { ReactNode } from "react";

import { BrandLoader } from "@/components/ui/BrandMark";
import { cn } from "@/lib/utils";

export default function StableButtonContent({
  loading,
  children,
  className,
  loaderClassName = "h-5 w-auto",
}: {
  loading: boolean;
  children: ReactNode;
  className?: string;
  loaderClassName?: string;
}) {
  return (
    <span className={cn("relative inline-flex items-center justify-center [gap:inherit]", className)}>
      <span className={cn("inline-flex items-center justify-center [gap:inherit]", loading && "invisible")}>
        {children}
      </span>
      {loading && (
        <span className="absolute inset-0 grid place-items-center" role="status" aria-label="Loading">
          <BrandLoader className={loaderClassName} />
        </span>
      )}
    </span>
  );
}
