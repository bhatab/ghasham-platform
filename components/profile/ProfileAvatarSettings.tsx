"use client";

import { useEffect, useState, useTransition } from "react";
import { Pencil, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";

import { updateAvatar } from "@/actions/auth";
import AvatarCustomizer, { type AvatarCustomizerLabels } from "@/components/avatar/AvatarCustomizer";
import ModalPortal from "@/components/ui/ModalPortal";
import { useToast } from "@/components/ui/Toast";
import StableButtonContent from "@/components/ui/StableButtonContent";

export default function ProfileAvatarSettings({
  avatar,
  labels,
}: {
  avatar?: string | null;
  labels: AvatarCustomizerLabels & {
    changeAvatar: string;
    removeAvatar: string;
    saved: string;
    removed: string;
    failed: string;
  };
}) {
  const [open, setOpen] = useState(false);
  const [currentAvatar, setCurrentAvatar] = useState(avatar || null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

  useEffect(() => {
    setCurrentAvatar(avatar || null);
  }, [avatar]);

  const save = (nextAvatar: string) => {
    startTransition(async () => {
      const result = await updateAvatar(nextAvatar);
      if (!result?.success) {
        toast.error(labels.failed, result?.error);
        return;
      }
      setCurrentAvatar(nextAvatar);
      setOpen(false);
      toast.success(labels.saved);
      router.refresh();
    });
  };

  const remove = () => {
    startTransition(async () => {
      const result = await updateAvatar(null);
      if (!result?.success) {
        toast.error(labels.failed, result?.error);
        return;
      }
      setCurrentAvatar(null);
      toast.success(labels.removed);
      router.refresh();
    });
  };

  return (
    <>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover"
        >
          <Pencil className="size-4" />
          {labels.changeAvatar}
        </button>

        {currentAvatar && (
          <button
            type="button"
            onClick={remove}
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
          >
            <StableButtonContent loading={isPending}>
              <Trash2 className="size-4" />
              <span>{labels.removeAvatar}</span>
            </StableButtonContent>
          </button>
        )}
      </div>

      {open && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[260] flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="avatar-editor-title"
          >
            <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
              <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border/70 px-5 py-4 sm:px-7">
                <h2 id="avatar-editor-title" className="text-xl font-black text-foreground">
                  {labels.title}
                </h2>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  disabled={isPending}
                  className="grid size-9 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                  aria-label={labels.cancel}
                >
                  <X className="size-4" />
                </button>
              </header>

              <div className="min-h-0 overflow-y-auto p-5 sm:p-7">
                <AvatarCustomizer
                  key={currentAvatar || "empty"}
                  initialAvatar={currentAvatar}
                  labels={labels}
                  saving={isPending}
                  onSave={save}
                  onCancel={() => setOpen(false)}
                />
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
