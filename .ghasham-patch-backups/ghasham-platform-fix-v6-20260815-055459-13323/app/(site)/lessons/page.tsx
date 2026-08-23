import type { Metadata } from "next";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Atom, Beaker, Calculator, ChevronLeft, FlaskConical, PlayCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";

import type { BookSubject } from "@/app/generated/prisma/enums";
import { LockedOverlay } from "@/components/LockedOverlay";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { getPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> { return getPageMetadata({ page: "lessons", path: "/lessons" }); }
type Subject = { key: BookSubject; icon: LucideIcon; color: string; soft: string };
const SUBJECTS: Subject[] = [
  { key: "math", icon: Calculator, color: "bg-math", soft: "bg-math/10 text-math" },
  { key: "physics", icon: Atom, color: "bg-physics", soft: "bg-physics/10 text-physics" },
  { key: "chemistry", icon: Beaker, color: "bg-chemistry", soft: "bg-chemistry/10 text-chemistry" },
  { key: "biology", icon: FlaskConical, color: "bg-biology", soft: "bg-biology/10 text-biology" },
];

export default async function LessonsPage() {
  const t = await getTranslations("Lessons");
  const user = await getCurrentUser();
  if (!user) return <main className="min-h-[calc(100vh-80px)] bg-background"><section className="container mx-auto max-w-7xl px-5 py-8 lg:px-8"><h1 className="mb-4 text-3xl font-black">{t("title")}</h1><div className="max-w-3xl"><LockedOverlay /></div></section></main>;
  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return <main className="grid min-h-[calc(100vh-80px)] place-items-center bg-background px-5"><div className="max-w-xl rounded-3xl border border-border bg-card p-8 text-center"><h1 className="text-2xl font-black">{t("noActiveCourse")}</h1><p className="mt-3 text-sm leading-7 text-muted-foreground">{t("chooseCourse")}</p><Link href="/my-content" className="mt-5 inline-flex rounded-xl bg-brand px-5 py-2.5 text-sm font-black text-white">{t("manageContent")}</Link></div></main>;

  const curricula = await prisma.curriculum.findMany({ where: { courseId: selectedCourse.id, isVisible: true, hasLessons: true }, orderBy: [{ subject: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, subject: true } });
  return <main className="min-h-[calc(100vh-80px)] bg-background"><section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8"><div className="mb-7"><h1 className="text-3xl font-black">{t("title")}</h1><p className="mt-2 text-sm text-muted-foreground">{t("description")}</p></div><div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
    {SUBJECTS.map((subject) => { const rows = curricula.filter((item) => item.subject === subject.key); const Icon = subject.icon; return <section key={subject.key} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"><div className={`flex items-center gap-3 ${subject.color} p-5 text-white`}><Icon className="size-8" /><div><h2 className="text-xl font-black">{t(subject.key)}</h2><p className="text-xs font-bold text-white/75">{t("curriculaAvailable", { count: rows.length })}</p></div></div><div className="space-y-2.5 p-4">{rows.map((curriculum) => <Link key={curriculum.id} href={`/lessons/${curriculum.id}`} className="group flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-3.5 transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-sm"><span className="flex min-w-0 items-center gap-3"><span className={`grid size-9 shrink-0 place-items-center rounded-lg ${subject.soft}`}><PlayCircle className="size-4" /></span><span className="truncate text-sm font-black">{curriculum.name}</span></span><ChevronLeft className="size-4 shrink-0 text-muted-foreground transition group-hover:text-brand rtl:rotate-0 ltr:rotate-180" /></Link>)}{rows.length === 0 && <p className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">{t("noCurricula")}</p>}</div></section>; })}
  </div></section></main>;
}
