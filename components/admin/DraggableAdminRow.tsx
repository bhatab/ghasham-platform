"use client";

import type { ReactNode } from "react";

import { AdminSortableRow } from "@/components/admin/AdminSortableRow";
import type { FreeContentSortKind } from "@/actions/admin/free-content";

export function DraggableAdminRow({ itemId, kind, children, className, handleLabel }: { itemId: string; kind: FreeContentSortKind; children: ReactNode; className?: string; handleLabel?: string }) {
  return <AdminSortableRow kind={`free:${kind}`} itemId={itemId} handleLabel={handleLabel ?? "Move"} className={className}><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">{children}</div></AdminSortableRow>;
}
