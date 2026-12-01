"use client";

import { useState, useTransition } from "react";
import { createTelegramJoinGrant } from "@/actions/admin/telegram";
import { Button } from "@/components/ui/button";

export function TelegramGrantForm({ botId, label, button, success, invalid }: { botId: string; label: string; button: string; success: string; invalid: string }) {
  const [message,setMessage]=useState<string|null>(null); const [pending,startTransition]=useTransition();
  return <form className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" onSubmit={(e)=>{e.preventDefault();const form=e.currentTarget;const data=new FormData(form);data.set("botId",botId);startTransition(async()=>{const r=await createTelegramJoinGrant(data);setMessage(r.ok?success:invalid);if(r.ok) form.reset();});}}>
    <label className="grid gap-2 text-sm font-bold"><span>{label}</span><input name="telegramUsername" required placeholder="@username" dir="ltr" /></label><Button type="submit" color="brand" disabled={pending}>{button}</Button>{message&&<p className="text-sm font-bold text-muted-foreground sm:col-span-2">{message}</p>}
  </form>;
}
