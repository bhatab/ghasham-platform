"use client";

import { useState, useTransition } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";

import { updateStudentAvatar } from "@/actions/admin/users/write";
import AvatarCustomizer, { type AvatarCustomizerLabels } from "@/components/avatar/AvatarCustomizer";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import StableButtonContent from "@/components/ui/StableButtonContent";

export function AdminStudentAvatarSettings({ userId, avatar, labels }: { userId: string; avatar?: string | null; labels: AvatarCustomizerLabels & { changeAvatar: string; removeAvatar: string; saved: string; removed: string; failed: string } }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(avatar ?? null);
  const [draft, setDraft] = useState(avatar ?? "");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const save = (next: string | null) => startTransition(async () => {
    const result = await updateStudentAvatar(userId, next);
    if (!result.success) return;
    setCurrent(next); setDraft(next ?? ""); setOpen(false); router.refresh();
  });

  return <>
    <div className="flex shrink-0 flex-col gap-1.5">
      <button type="button" onClick={() => { setDraft(current ?? ""); setOpen(true); }} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-bold hover:bg-muted"><Pencil className="size-3.5" />{labels.changeAvatar}</button>
      {current && <button type="button" disabled={pending} onClick={() => save(null)} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-bold text-destructive hover:bg-destructive/10"><Trash2 className="size-3.5" />{labels.removeAvatar}</button>}
    </div>
    <Dialog open={open} onOpenChange={(value) => !pending && setOpen(value)}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] max-w-6xl flex-col" showClose closeLabel={labels.cancel}>
        <DialogHeader><DialogTitle>{labels.title}</DialogTitle></DialogHeader>
        <DialogBody className="min-h-0 flex-1 p-5 sm:p-7"><AvatarCustomizer initialAvatar={current} labels={labels} saving={pending} onSave={(v) => save(v)} onCancel={() => setOpen(false)} onDraftChange={setDraft} showActions={false} /></DialogBody>
        <DialogFooter><button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-border px-5 py-2.5 text-sm font-bold">{labels.cancel}</button><button type="button" disabled={pending || !draft} onClick={() => save(draft)} className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"><StableButtonContent loading={pending}>{labels.save}</StableButtonContent></button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
