"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { createTelegramTeacherIdentity } from "@/actions/admin/telegram";
import { Button } from "@/components/ui/button";
import SelectMenu from "@/components/ui/SelectMenu";

export function TelegramTeacherIdentityForm({ botId, scopeChildren, copy }: { botId:string; scopeChildren:ReactNode; copy:{name:string;role:string;teacher:string;admin:string;create:string;code:string;copyCode:string;invalid:string} }) {
 const [role,setRole]=useState("teacher"); const [code,setCode]=useState<string|null>(null); const [error,setError]=useState<string|null>(null); const [copied,setCopied]=useState(false); const [pending,startTransition]=useTransition();
 if(code) return <div className="grid gap-3 rounded-2xl border border-success/25 bg-success/5 p-5"><p className="font-black">{copy.code}</p><code className="rounded-xl bg-background p-4 text-center text-xl font-black tracking-[.2em]" dir="ltr">{code}</code><Button type="button" onClick={()=>void navigator.clipboard.writeText(code).then(()=>setCopied(true))}>{copied?<Check className="size-4"/>:<Copy className="size-4"/>}{copy.copyCode}</Button></div>;
 return <form className="grid gap-4" onSubmit={(e)=>{e.preventDefault();const data=new FormData(e.currentTarget);data.set("botId",botId);data.set("role",role);startTransition(async()=>{const r=await createTelegramTeacherIdentity(data);if(r.ok&&r.activationCode)setCode(r.activationCode);else setError(copy.invalid);});}}><label className="grid gap-2 text-sm font-bold"><span>{copy.name}</span><input name="displayName" required maxLength={120}/></label><label className="grid gap-2 text-sm font-bold"><span>{copy.role}</span><SelectMenu value={role} onValueChange={setRole} options={[{value:"teacher",label:copy.teacher},{value:"admin",label:copy.admin}]} className="w-full"/></label>{role==="teacher"&&scopeChildren}{error&&<p className="text-sm font-bold text-destructive">{error}</p>}<Button type="submit" color="brand" disabled={pending}>{copy.create}</Button></form>;
}
