import type { ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";

import { buttonVariants } from "@/components/ui/Button";

export function AdminActionsMenu({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <details className="admin-action-menu">
      <summary aria-label={label} title={label} className={buttonVariants({ variant: "outline", size: "icon-sm" })}>
        <MoreHorizontal className="size-4" />
      </summary>
      <div>{children}</div>
    </details>
  );
}
