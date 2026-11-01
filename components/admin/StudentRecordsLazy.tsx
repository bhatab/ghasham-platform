"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { loadStudentRecordPage, type StudentRecordKind } from "@/actions/admin/users/records";
import { getDateLocale } from "@/i18n/format";

export function StudentRecordsLazy({ studentId, kind, courseNames = {} }: { studentId: string; kind: StudentRecordKind; courseNames?: Record<string, string> }) {
  const t = useTranslations("Admin");
  const locale = useLocale();
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const loadMore = useCallback(async () => {
    if (loading || cursor === null) return;
    setLoading(true); setFailed(false);
    const result = await loadStudentRecordPage({ studentId, kind, cursor: cursor ?? null });
    if (!result.ok) setFailed(true);
    else { setItems((current) => [...current, ...result.items]); setCursor(result.nextCursor); }
    setLoading(false);
  }, [cursor, kind, loading, studentId]);

  useEffect(() => { if (!started.current) { started.current = true; void loadMore(); } }, [loadMore]);
  useEffect(() => {
    const node = sentinel.current; if (!node || cursor === null) return;
    const observer = new IntersectionObserver((entries) => { if (entries[0]?.isIntersecting) void loadMore(); }, { rootMargin: "300px" });
    observer.observe(node); return () => observer.disconnect();
  }, [cursor, loadMore]);

  const date = (value: unknown) => typeof value === "string" ? new Intl.DateTimeFormat(getDateLocale(locale), { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "—";
  const text = (value: unknown) => typeof value === "string" && value ? value : "—";
  const num = (value: unknown) => typeof value === "number" ? value : 0;
  const ip = (value: unknown) => { const raw = text(value); if (["::1", "0:0:0:0:0:0:0:1", "127.0.0.1"].includes(raw.toLowerCase())) return `${t("localIpAddress")} (127.0.0.1)`; return raw.replace(/^::ffff:/i, ""); };
  const course = (value: unknown) => courseNames[text(value)] ?? text(value);
  const deviceType = (type: unknown, name: unknown) => { const value = `${text(type)} ${text(name)}`.toLowerCase(); if (/mobile|phone|iphone|android/.test(value)) return t("deviceTypeMobile"); if (/tablet|ipad/.test(value)) return t("deviceTypeTablet"); if (/desktop|mac|windows|linux/.test(value)) return t("deviceTypeComputer"); return t("deviceTypeUnknown"); };
  const revokedBy = (value: unknown) => value === "User" ? t("revokedByUserReadable") : value === "Admin" || value === "AdminBan" ? t("revokedByAdminReadable") : value === "AccountDeletion" ? t("revokedByDeletionReadable") : value ? t("revokedBySystemReadable") : "—";
  const auditLabel = (value: unknown) => ({ ADMIN_CREATE_STUDENT: t("auditStudentCreated"), ADMIN_UPDATE_STUDENT: t("auditStudentUpdated"), ADMIN_UPDATE_STUDENT_AVATAR: t("auditStudentAvatarUpdated"), ADMIN_TOGGLE_STUDENT: t("auditStudentStatusChanged"), ADMIN_DELETE_STUDENT: t("auditStudentDeleted"), ADMIN_BAN_REGISTERED_STUDENT: t("auditStudentBanned"), ADMIN_UNBAN_REGISTERED_STUDENT: t("auditStudentUnbanned"), ADMIN_GRANT_ENROLLMENT: t("auditEnrollmentGranted"), ADMIN_UPDATE_ENROLLMENT: t("auditEnrollmentUpdated") } as Record<string,string>)[text(value)] ?? t("auditSystemAction");

  let body: React.ReactNode;
  if (kind === "devices") body = <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{items.map((r) => <div key={text(r.id)} className="rounded-xl border border-border p-4 text-sm"><p className="font-black">{text(r.deviceName) === "Macintosh" ? "Mac" : text(r.deviceName)}</p><p className="mt-1 text-xs text-muted-foreground">{deviceType(r.deviceType, r.deviceName)}</p><dl className="mt-4 grid gap-2 text-xs"><Row l={t("sessionState")} v={r.isRevoked ? t("revoked") : t("valid")} /><Row l={t("sessionCreatedAt")} v={date(r.createdAt)} /><Row l={t("sessionExpiresAt")} v={date(r.expiresAt)} /><Row l={t("revokedBy")} v={revokedBy(r.revokedBy)} /></dl></div>)}</div>;
  else if (kind === "downloads") body = <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="border-b border-border text-xs text-muted-foreground"><Th>{t("fileNameColumn")}</Th><Th>{t("fileTitle")}</Th><Th>{t("statusColumn")}</Th><Th>{t("downloadDate")}</Th><Th>{t("ipAddress")}</Th></tr></thead><tbody>{items.map((r)=><tr key={text(r.id)} className="border-b border-border/70"><Td>{text(r.fileName)}</Td><Td>{text(r.bookTitle)} · {course(r.courseCode)}</Td><Td>{text(r.status)}</Td><Td>{date(r.createdAt)}</Td><Td>{ip(r.ipAddress)}</Td></tr>)}</tbody></table></div>;
  else if (kind === "tests") body = <div className="grid gap-3 md:grid-cols-2">{items.map((r)=><div key={text(r.id)} className="rounded-xl border border-border p-4"><div className="flex justify-between gap-3"><p className="font-black">{text(r.title)}</p><span className="text-xs font-bold">{text(r.status) === "completed" ? t("trainingStatusCompleted") : t("trainingStatusActive")}</span></div><p className="mt-1 text-xs text-muted-foreground">{course(r.courseCode)}</p><dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2"><Row l={t("testQuestions")} v={String(num(r.questionCount))}/><Row l={t("testScore")} v={`${Math.round(num(r.scorePercent))}%`}/><Row l={t("testStartedAt")} v={date(r.startedAt)}/><Row l={t("testLastActivity")} v={date(r.lastActivityAt)}/></dl></div>)}</div>;
  else if (kind === "lessons") body = <div className="grid gap-2">{items.map((r)=><div key={text(r.id)} className="rounded-xl border border-border p-3 text-sm"><div className="flex justify-between gap-3"><div><p className="font-bold">{text(r.lessonTitle)}</p><p className="mt-1 text-xs text-muted-foreground">{text(r.curriculumName)} · {course(r.courseCode)}</p></div><span className="text-xs font-bold">{r.isCompleted ? t("completedLesson") : t("inProgressLesson")}</span></div><p className="mt-2 text-xs text-muted-foreground">{date(r.updatedAt)}</p></div>)}</div>;
  else if (kind === "xp") body = <div className="grid gap-2">{items.map((r)=><div key={text(r.id)} className="grid grid-cols-[1fr_auto] gap-3 rounded-xl border border-border p-3 text-sm"><div><p className="font-bold">{text(r.sourceType) === "training_test" ? t("xpSourceTrainingTest") : text(r.sourceType) === "lesson_completion" ? t("xpSourceLessonCompletion") : t("auditSystemAction")}</p><p className="mt-1 text-xs text-muted-foreground">{date(r.earnedAt)}</p></div><strong className="text-brand">+{num(r.xp)}</strong></div>)}</div>;
  else if (kind === "reviews") body = <div className="grid gap-2">{items.map((r)=><div key={text(r.id)} className="flex items-center justify-between rounded-xl border border-border p-3 text-sm"><div><p className="font-bold">{text(r.name)}</p><p className="mt-1 text-xs text-muted-foreground">{date(r.updatedAt)}</p></div><span className="rounded-lg bg-muted px-2 py-1 text-xs font-bold">{num(r.itemCount)}</span></div>)}</div>;
  else body = <div className="grid gap-2">{items.map((r)=>{ const m = r.metadata && typeof r.metadata === "object" ? r.metadata as Record<string,unknown> : {}; return <article key={text(r.id)} className="rounded-xl border border-border p-3 text-sm sm:p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{auditLabel(r.action)}</strong><span className="text-xs text-muted-foreground">{date(r.createdAt)}</span></div>{typeof m.isActive === "boolean" && <p className="mt-1 text-xs text-muted-foreground">{m.isActive ? t("auditActivated") : t("auditDisabled")}</p>}<details className="mt-3"><summary className="w-fit cursor-pointer rounded-lg border border-border px-2.5 py-1.5 text-xs font-bold text-muted-foreground">{t("technicalDetails")}</summary><pre dir="ltr" className="mt-2 max-h-64 overflow-auto rounded-lg bg-muted/50 p-3 text-[11px]">{JSON.stringify(m,null,2)}</pre></details></article>})}</div>;

  return <>{body}{items.length === 0 && !loading && !failed && cursor === null && <p className="p-5 text-center text-sm text-muted-foreground">{t("noActivity")}</p>}{failed && <button type="button" onClick={() => void loadMore()} className="mt-3 w-full rounded-xl border border-border p-3 text-sm font-bold">{t("recordsRetry")}</button>}<div ref={sentinel} className="h-2" />{loading && <p className="py-3 text-center text-xs text-muted-foreground">{t("recordsLoading")}</p>}</>;
}

function Row({l,v}:{l:string;v:string}) { return <div><dt className="text-xs font-bold text-muted-foreground">{l}</dt><dd className="mt-1 font-bold text-foreground">{v}</dd></div>; }
function Th({children}:{children:React.ReactNode}) { return <th className="px-3 py-3 text-start font-bold">{children}</th>; }
function Td({children}:{children:React.ReactNode}) { return <td className="px-3 py-3 align-top">{children}</td>; }
