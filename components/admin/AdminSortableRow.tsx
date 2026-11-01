"use client";

import { useRouter } from "next/navigation";
import { GripVertical } from "lucide-react";
import { useRef, useState, useTransition, type DragEvent, type PointerEvent, type ReactNode } from "react";

import { reorderCurriculumGroups } from "@/features/admin/curricula/actions/curriculum-actions";
import { reorderCurriculumSections, reorderLesson } from "@/features/admin/curricula/actions/content-actions";
import { reorderFreeContent, type FreeContentSortKind } from "@/actions/admin/free-content";
import { reorderCurriculumBooks } from "@/actions/admin/books/write";
import { cn } from "@/lib/utils";

type SortKind = "curriculum" | "section" | "lesson" | "book" | `free:${FreeContentSortKind}`;

type Props = {
  kind: SortKind;
  itemId: string;
  contextId?: string;
  containerId?: string;
  children: ReactNode;
  className?: string;
  handleLabel: string;
};

type DragPayload = { kind: SortKind; itemId: string; contextId?: string; containerId?: string };

function findTarget(x: number, y: number, kind: SortKind) {
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  const row = el?.closest<HTMLElement>(`[data-admin-sort-kind="${CSS.escape(kind)}"]`);
  if (row) return { itemId: row.dataset.adminSortId ?? "", containerId: row.dataset.adminSortContainer ?? "" };
  if (kind === "lesson") {
    const zone = el?.closest<HTMLElement>("[data-admin-lesson-dropzone]");
    if (zone) return { itemId: "", containerId: zone.dataset.adminLessonDropzone ?? "" };
  }
  return null;
}

async function persist(payload: DragPayload, target: { itemId: string; containerId: string }) {
  if (payload.kind === "curriculum" && payload.contextId && target.itemId) {
    await reorderCurriculumGroups(payload.contextId, payload.itemId, target.itemId);
    return;
  }
  if (payload.kind === "section" && payload.contextId && target.itemId) {
    await reorderCurriculumSections(payload.contextId, payload.itemId, target.itemId);
    return;
  }
  if (payload.kind === "book" && payload.contextId && target.itemId && payload.containerId === target.containerId) {
    await reorderCurriculumBooks(payload.contextId, payload.itemId, target.itemId);
    return;
  }
  if (payload.kind === "lesson" && payload.contextId && target.containerId) {
    if (payload.itemId === target.itemId && payload.containerId === target.containerId) return;
    await reorderLesson(payload.contextId, payload.itemId, target.itemId || null, target.containerId);
    return;
  }
  if (payload.kind.startsWith("free:") && target.itemId) {
    await reorderFreeContent(payload.kind.slice(5) as FreeContentSortKind, payload.itemId, target.itemId);
  }
}

export function AdminSortableRow({ kind, itemId, contextId, containerId, children, className, handleLabel }: Props) {
  const router = useRouter();
  const [isOver, setIsOver] = useState(false);
  const [isPending, startTransition] = useTransition();
  const pointer = useRef<{ id: number; startX: number; startY: number; dragging: boolean } | null>(null);
  const payload: DragPayload = { kind, itemId, contextId, containerId };

  const finish = (target: { itemId: string; containerId: string } | null) => {
    setIsOver(false);
    if (!target) return;
    startTransition(async () => {
      await persist(payload, target);
      router.refresh();
    });
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (isPending) return;
    pointer.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, dragging: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const state = pointer.current;
    if (!state || state.id !== event.pointerId) return;
    if (!state.dragging && Math.hypot(event.clientX - state.startX, event.clientY - state.startY) > 6) state.dragging = true;
    if (!state.dragging) return;
    event.preventDefault();
    document.body.style.userSelect = "none";
    const target = findTarget(event.clientX, event.clientY, kind);
    setIsOver(Boolean(target && (target.itemId !== itemId || target.containerId !== containerId)));
  };

  const onPointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    const state = pointer.current;
    pointer.current = null;
    document.body.style.userSelect = "";
    if (!state?.dragging) return;
    event.preventDefault();
    finish(findTarget(event.clientX, event.clientY, kind));
  };

  const onDragStart = (event: DragEvent<HTMLButtonElement>) => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-ghasham-admin-sort", JSON.stringify(payload));
  };

  const onDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setIsOver(false);
    try {
      const source = JSON.parse(event.dataTransfer.getData("application/x-ghasham-admin-sort")) as DragPayload;
      if (source.kind !== kind) return;
      startTransition(async () => {
        await persist(source, { itemId, containerId: containerId ?? "" });
        router.refresh();
      });
    } catch {
      // Ignore unrelated external drags.
    }
  };

  return (
    <div
      data-admin-sort-kind={kind}
      data-admin-sort-id={itemId}
      data-admin-sort-container={containerId}
      onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setIsOver(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOver(false); }}
      onDrop={onDrop}
      className={cn("relative transition", isOver && "bg-brand/5 ring-1 ring-inset ring-brand/30", isPending && "pointer-events-none opacity-65", className)}
    >
      <div className="flex min-w-0 items-stretch gap-2">
        <button
          type="button"
          aria-label={handleLabel}
          title={handleLabel}
          draggable={!isPending}
          onDragStart={onDragStart}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { pointer.current = null; document.body.style.userSelect = ""; }}
          className="grid min-h-10 w-9 shrink-0 touch-none place-items-center self-center rounded-lg border border-border bg-muted/35 text-muted-foreground transition hover:border-brand/35 hover:bg-brand/10 hover:text-brand active:scale-[.98]"
        >
          <GripVertical className="size-4" />
        </button>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

export function AdminLessonDropZone({ sectionId, contextId, children, className }: { sectionId: string; contextId: string; children: ReactNode; className?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <div
    data-admin-lesson-dropzone={sectionId}
    className={cn(className, pending && "pointer-events-none opacity-65")}
    onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; }}
    onDrop={(event) => {
      event.preventDefault();
      try {
        const source = JSON.parse(event.dataTransfer.getData("application/x-ghasham-admin-sort")) as DragPayload;
        if (source.kind !== "lesson") return;
        startTransition(async () => { await reorderLesson(contextId, source.itemId, null, sectionId); router.refresh(); });
      } catch {
        // Ignore unrelated external drags.
      }
    }}
  >{children}</div>;
}
