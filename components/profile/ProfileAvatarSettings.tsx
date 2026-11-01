"use client";

import { useState, useTransition } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";

import { updateAvatar } from "@/actions/auth";
import AvatarCustomizer, {
  type AvatarCustomizerLabels,
} from "@/components/avatar/AvatarCustomizer";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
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

  const sourceAvatar = avatar || null;
  const [avatarOverride, setAvatarOverride] = useState(() => ({
    source: sourceAvatar,
    value: sourceAvatar,
  }));

  const currentAvatar =
    avatarOverride.source === sourceAvatar
      ? avatarOverride.value
      : sourceAvatar;

  const setCurrentAvatar = (value: string | null) =>
    setAvatarOverride({
      source: sourceAvatar,
      value,
    });

  const [draftAvatar, setDraftAvatar] = useState(
    currentAvatar || "",
  );

  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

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
      setDraftAvatar("");
      toast.success(labels.removed);
      router.refresh();
    });
  };

  const openEditor = () => {
    setDraftAvatar(currentAvatar || "");
    setOpen(true);
  };

  const closeEditor = () => {
    if (isPending) {
      return;
    }

    setOpen(false);
  };

  return (
    <>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button
          type="button"
          onClick={openEditor}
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

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!isPending) {
            setOpen(nextOpen);
          }
        }}
      >
        <DialogContent
          className="flex max-h-[calc(100dvh-2rem)] max-w-6xl flex-col"
          overlayClassName="backdrop-blur-sm"
          showClose
          closeLabel={labels.cancel}
        >
          <DialogHeader>
            <DialogTitle className="text-xl">
              {labels.title}
            </DialogTitle>
          </DialogHeader>

          <DialogBody className="min-h-0 flex-1 p-5 sm:p-7">
            <AvatarCustomizer
              key={currentAvatar || "empty"}
              initialAvatar={currentAvatar}
              labels={labels}
              saving={isPending}
              onSave={save}
              onCancel={closeEditor}
              onDraftChange={setDraftAvatar}
              showActions={false}
            />
          </DialogBody>

          <DialogFooter className="shrink-0 bg-card">
            <button
              type="button"
              onClick={closeEditor}
              disabled={isPending}
              className="rounded-xl border border-border px-5 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
            >
              {labels.cancel}
            </button>

            <button
              type="button"
              onClick={() => save(draftAvatar)}
              disabled={isPending || !draftAvatar}
              className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover disabled:pointer-events-none disabled:opacity-50"
            >
              <StableButtonContent loading={isPending}>
                {labels.save}
              </StableButtonContent>
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
