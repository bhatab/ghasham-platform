import { Atom, Beaker, Calculator, CircleHelp, FlaskConical, Pencil, Plus, Power, PowerOff } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { createInstructor, renameInstructor, setInstructorActive } from "@/actions/admin/lessons";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { Button } from "@/components/ui/Button";
import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

const subjects = [
  { key: "math", icon: Calculator, tone: "bg-math/10 text-math" },
  { key: "physics", icon: Atom, tone: "bg-physics/10 text-physics" },
  { key: "chemistry", icon: Beaker, tone: "bg-chemistry/10 text-chemistry" },
  { key: "biology", icon: FlaskConical, tone: "bg-biology/10 text-biology" },
] as const;

type SubjectKey = (typeof subjects)[number]["key"];
type InstructorRow = {
  id: string;
  name: string;
  subject: SubjectKey | null;
  isActive: boolean;
  _count: { videos: number };
};

export async function generateMetadata() { return getAdminMetadata("instructorsTitle"); }

export default async function InstructorsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });
  const [t, instructors] = await Promise.all([
    getTranslations("Admin"),
    prisma.instructor.findMany({
      where: { courseId },
      orderBy: [{ subject: "asc" }, { isActive: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, subject: true, isActive: true, _count: { select: { videos: true } } },
    }),
  ]);

  const rows = instructors as InstructorRow[];
  const unassigned = rows.filter((instructor) => !instructor.subject);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("instructorsTitle")}
        actions={
          <PermissionGuard permission="COURSES_EDIT">
            <AdminModal title={t("addInstructor")} size="md" trigger={<Button color="brand"><Plus className="size-4" />{t("addInstructor")}</Button>}>
              <InstructorForm courseId={courseId} t={t} />
            </AdminModal>
          </PermissionGuard>
        }
      />

      <div className="grid gap-4 xl:grid-cols-2">
        {subjects.map((subject) => {
          const subjectInstructors = rows.filter((instructor) => instructor.subject === subject.key);
          const Icon = subject.icon;
          return (
            <section key={subject.key} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/25 px-4 py-3.5 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${subject.tone}`}><Icon className="size-4.5" /></span>
                  <div className="min-w-0">
                    <h2 className="font-black">{t(subject.key)}</h2>
                    <p className="text-xs font-bold text-muted-foreground">{t("instructorsCount", { count: subjectInstructors.length })}</p>
                  </div>
                </div>
              </div>
              <InstructorList courseId={courseId} t={t} instructors={subjectInstructors} />
            </section>
          );
        })}
      </div>

      {unassigned.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-amber-500/25 bg-card shadow-sm">
          <div className="flex items-center gap-3 border-b border-amber-500/20 bg-amber-500/8 px-4 py-3.5 sm:px-5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300"><CircleHelp className="size-4.5" /></span>
            <div>
              <h2 className="font-black">{t("unassignedInstructors")}</h2>
              <p className="text-xs font-bold text-muted-foreground">{t("assignInstructorSubjectHint")}</p>
            </div>
          </div>
          <InstructorList courseId={courseId} t={t} instructors={unassigned} />
        </section>
      )}
    </div>
  );
}

function InstructorList({ courseId, t, instructors }: { courseId: string; t: Awaited<ReturnType<typeof getTranslations>>; instructors: InstructorRow[] }) {
  if (instructors.length === 0) return <p className="p-7 text-center text-sm font-medium text-muted-foreground">{t("noInstructorsInSubject")}</p>;

  return (
    <div className="divide-y divide-border">
      {instructors.map((instructor) => (
        <article key={instructor.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate font-black">{instructor.name}</p>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-black ${instructor.isActive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>
                {instructor.isActive ? t("activeInstructor") : t("inactiveInstructor")}
              </span>
            </div>
            <p className="mt-1 text-xs font-bold text-muted-foreground">{t("videoCount", { count: instructor._count.videos })}</p>
          </div>
          <PermissionGuard permission="COURSES_EDIT">
            <div className="flex flex-wrap items-center gap-1.5">
              <AdminModal title={t("editInstructor")} size="md" trigger={<Button size="sm" variant="ghost"><Pencil className="size-4" />{t("editLabel")}</Button>}>
                <InstructorForm courseId={courseId} t={t} instructor={instructor} />
              </AdminModal>
              <form action={setInstructorActive}>
                <input type="hidden" name="instructorId" value={instructor.id} />
                <input type="hidden" name="active" value={instructor.isActive ? "false" : "true"} />
                <Button type="submit" size="sm" variant="ghost" color={instructor.isActive ? "destructive" : "brand"}>
                  {instructor.isActive ? <PowerOff className="size-4" /> : <Power className="size-4" />}
                  {instructor.isActive ? t("deactivate") : t("activate")}
                </Button>
              </form>
            </div>
          </PermissionGuard>
        </article>
      ))}
    </div>
  );
}

function InstructorForm({ courseId, t, instructor }: { courseId: string; t: Awaited<ReturnType<typeof getTranslations>>; instructor?: InstructorRow }) {
  return (
    <form action={instructor ? renameInstructor : createInstructor} className="grid gap-4">
      <input type="hidden" name="courseId" value={courseId} />
      {instructor && <input type="hidden" name="instructorId" value={instructor.id} />}
      <label className="grid gap-2 text-sm font-bold">
        {t("instructorName")}
        <input name="name" required maxLength={120} defaultValue={instructor?.name ?? ""} autoFocus={!instructor} />
      </label>
      <label className="grid gap-2 text-sm font-bold">
        {t("instructorSubject")}
        <select name="subject" required defaultValue={instructor?.subject ?? ""}>
          <option value="" disabled>{t("selectSubject")}</option>
          {subjects.map((subject) => <option key={subject.key} value={subject.key}>{t(subject.key)}</option>)}
        </select>
      </label>
      <Button type="submit" color="brand">{instructor ? t("saveChanges") : t("addInstructor")}</Button>
    </form>
  );
}
