import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { deleteFreeBook, deleteFreeExplanation, deleteFreeTestSource, saveFreeExplanation } from "@/actions/admin/free-content";
import { AdminActionsMenu } from "@/components/admin/AdminActionsMenu";
import { AdminModal } from "@/components/admin/AdminModal";
import { DraggableAdminRow } from "@/components/admin/DraggableAdminRow";
import { HoldToConfirmButton } from "@/components/admin/HoldToConfirmButton";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { FreeBookAdminForm, FreeTestSourceAdminForm, type FreeTestCourseOption } from "@/components/admin/free-content/FreeContentForms";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";
import { getPrivatePageMetadata } from "@/lib/seo";

const ACCESS = ["COURSES_VIEW", "COURSES_CREATE", "COURSES_EDIT", "COURSES_DELETE", "BOOKS_VIEW", "BOOKS_CREATE", "BOOKS_EDIT", "BOOKS_DELETE", "FILES_VIEW", "FILES_UPLOAD", "FILES_DELETE"] as const;
const PAGE_SIZE = 12;

export async function generateMetadata() {
  const t = await getTranslations("AdminFreeContent");
  return getPrivatePageMetadata(t("title"));
}

function pageNumber(value: string | undefined) {
  return Math.max(1, Number.parseInt(value ?? "1", 10) || 1);
}

export default async function AdminFreeContentPage({
  searchParams,
}: {
  searchParams: Promise<{ booksPage?: string; explanationsPage?: string; trainingPage?: string; mockPage?: string }>;
}) {
  await requireAdminUser({ anyOf: [...ACCESS] });
  const params = await searchParams;
  const booksPage = pageNumber(params.booksPage);
  const explanationsPage = pageNumber(params.explanationsPage);
  const trainingPage = pageNumber(params.trainingPage);
  const mockPage = pageNumber(params.mockPage);
  const [t, courseT, books, booksCount, explanations, explanationsCount, trainingSources, trainingCount, mockSources, mockCount, courses] = await Promise.all([
    getTranslations("AdminFreeContent"),
    getTranslations("MyContent"),
    prisma.freeBook.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], skip: (booksPage - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.freeBook.count(),
    prisma.freeExplanation.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], skip: (explanationsPage - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.freeExplanation.count(),
    prisma.freeTestSource.findMany({
      where: { kind: "course_curriculum", trainingEnabled: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: { course: { select: { shortCode: true } } },
      skip: (trainingPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.freeTestSource.count({ where: { kind: "course_curriculum", trainingEnabled: true } }),
    prisma.freeTestSource.findMany({
      where: { kind: "course_curriculum", mockEnabled: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: { course: { select: { shortCode: true } } },
      skip: (mockPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.freeTestSource.count({ where: { kind: "course_curriculum", mockEnabled: true } }),
    prisma.availableCourses.findMany({
      orderBy: [{ isActive: "desc" }, { startingDate: "desc" }],
      take: 100,
      select: {
        id: true,
        shortCode: true,
        curricula: {
          where: { isVisible: true, hasLessons: true, hasOnlineTests: true },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          take: 100,
          select: { groupId: true, name: true },
        },
      },
    }),
  ]);

  const courseOptions: FreeTestCourseOption[] = courses.map((course) => ({
    id: course.id,
    label: getCourseDisplayName(course.shortCode, (key) => courseT(key)),
    curricula: Array.from(new Map(course.curricula.map((curriculum) => [curriculum.groupId, { groupId: curriculum.groupId, name: curriculum.name }])).values()),
  })).filter((course) => course.curricula.length > 0);
  const courseLabel = new Map(courseOptions.map((course) => [course.id, course.label]));

  const curriculumLabel = new Map<string, string>();
  for (const course of courseOptions) {
    for (const curriculum of course.curricula) curriculumLabel.set(`${course.id}::${curriculum.groupId}`, curriculum.name);
  }

  const bookCopy = {
    name: t("name"), sourceType: t("books.sourceType"), upload: t("books.uploaded"), external: t("books.external"), file: t("books.file"), externalUrl: t("externalUrl"),
    visibility: t("visibility"), visible: t("visible"), hidden: t("hidden"), save: t("save"),
  };
  const testCopy = {
    name: t("name"), course: t("tests.course"), curriculum: t("tests.curriculum"), chooseCourse: t("tests.chooseCourse"), chooseCurriculum: t("tests.chooseCurriculum"),
    visibility: t("visibility"), visible: t("visible"), hidden: t("hidden"), save: t("save"),
  };
  const baseQuery = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])));

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} />

      <AdminSection title={t("books.title")} action={<AdminModal title={t("books.add")} trigger={<Button color="brand"><Plus className="size-4" />{t("books.add")}</Button>}><FreeBookAdminForm copy={bookCopy} /></AdminModal>}>
        {books.length ? <div className="divide-y divide-border">{books.map((book) => (
          <DraggableAdminRow key={book.id} itemId={book.id} kind="book" handleLabel={t("dragToReorder")} className="p-4">
            <div><div className="flex flex-wrap items-center gap-2"><p className="font-black">{book.title}</p><Status visible={book.isVisible} t={t} /></div><p className="mt-1 text-xs font-bold text-muted-foreground">{book.filePath ? t("books.uploaded") : t("books.external")}</p></div>
            <AdminActionsMenu label={t("actions")}>
              {(book.filePath || book.externalUrl) && <Button asChild size="sm" variant="ghost"><a href={book.filePath ?? book.externalUrl ?? "#"} target="_blank" rel="noreferrer">{t("open")}</a></Button>}
              <AdminModal title={t("books.edit")} trigger={<Button size="sm" variant="ghost">{t("edit")}</Button>}><FreeBookAdminForm copy={bookCopy} book={book} /></AdminModal>
              <AdminModal title={t("delete")} size="sm" trigger={<Button size="sm" variant="ghost" color="destructive">{t("delete")}</Button>}>
                <form action={deleteFreeBook} className="grid gap-4">
                  <input type="hidden" name="id" value={book.id} />
                  <p className="text-sm leading-6 text-muted-foreground">{t("deleteWarning")}</p>
                  <HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} className="h-9 w-full" />
                </form>
              </AdminModal>
            </AdminActionsMenu>
          </DraggableAdminRow>
        ))}</div> : <Empty t={t} />}
        <SectionPagination page={booksPage} total={booksCount} pageParam="booksPage" baseQuery={baseQuery} t={t} />
      </AdminSection>

      <AdminSection title={t("explanations.title")} action={<AdminModal title={t("explanations.add")} trigger={<Button color="brand"><Plus className="size-4" />{t("explanations.add")}</Button>}><ExplanationForm t={t} /></AdminModal>}>
        {explanations.length ? <div className="divide-y divide-border">{explanations.map((explanation) => (
          <DraggableAdminRow key={explanation.id} itemId={explanation.id} kind="explanation" handleLabel={t("dragToReorder")} className="p-4">
            <div><div className="flex flex-wrap items-center gap-2"><p className="font-black">{explanation.name}</p><Status visible={explanation.isVisible} t={t} /></div><p className="mt-1 max-w-xl truncate text-xs font-bold text-muted-foreground">{explanation.externalUrl}</p></div>
            <AdminActionsMenu label={t("actions")}>
              {explanation.externalUrl && <Button asChild size="sm" variant="ghost"><a href={explanation.externalUrl} target="_blank" rel="noreferrer">{t("open")}</a></Button>}
              <AdminModal title={t("explanations.edit")} trigger={<Button size="sm" variant="ghost">{t("edit")}</Button>}><ExplanationForm t={t} explanation={explanation} /></AdminModal>
              <AdminModal title={t("delete")} size="sm" trigger={<Button size="sm" variant="ghost" color="destructive">{t("delete")}</Button>}>
                <form action={deleteFreeExplanation} className="grid gap-4">
                  <input type="hidden" name="id" value={explanation.id} />
                  <p className="text-sm leading-6 text-muted-foreground">{t("deleteWarning")}</p>
                  <HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} className="h-9 w-full" />
                </form>
              </AdminModal>
            </AdminActionsMenu>
          </DraggableAdminRow>
        ))}</div> : <Empty t={t} />}
        <SectionPagination page={explanationsPage} total={explanationsCount} pageParam="explanationsPage" baseQuery={baseQuery} t={t} />
      </AdminSection>

      <TestSection title={t("tests.trainingTitle")} mode="training" sources={trainingSources} page={trainingPage} count={trainingCount} pageParam="trainingPage" baseQuery={baseQuery} t={t} copy={testCopy} courseOptions={courseOptions} courseLabel={courseLabel} curriculumLabel={curriculumLabel} />
      <TestSection title={t("tests.mockTitle")} mode="mock" sources={mockSources} page={mockPage} count={mockCount} pageParam="mockPage" baseQuery={baseQuery} t={t} copy={testCopy} courseOptions={courseOptions} courseLabel={courseLabel} curriculumLabel={curriculumLabel} />
    </div>
  );
}

type T = Awaited<ReturnType<typeof getTranslations>>;
type ExplanationRow = { id: string; name: string; externalUrl: string | null; isVisible: boolean; sortOrder: number };
type TestRow = { id: string; title: string; courseId: string | null; curriculumGroupId: string | null; trainingEnabled: boolean; mockEnabled: boolean; isVisible: boolean; sortOrder: number; course: { shortCode: string } | null };
const inputClass = "h-[2.625rem] rounded-xl border border-border bg-background px-3 text-sm font-bold text-foreground outline-none transition hover:border-foreground/20 focus:border-brand focus:ring-2 focus:ring-brand/10";

function AdminSection({ title, action, children }: { title: string; action: ReactNode; children: ReactNode }) {
  return <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"><div className="flex flex-col gap-3 border-b border-border bg-muted/25 p-5 sm:flex-row sm:items-center sm:justify-between"><h2 className="font-black">{title}</h2>{action}</div>{children}</section>;
}
function Status({ visible, t }: { visible: boolean; t: T }) { return <span className={`rounded-full px-2.5 py-1 text-[10px] font-black ${visible ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>{visible ? t("visible") : t("hidden")}</span>; }
function Empty({ t }: { t: T }) { return <p className="p-8 text-center text-sm font-bold text-muted-foreground">{t("empty")}</p>; }
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="grid gap-2 text-sm font-black text-foreground"><span>{label}</span>{children}</label>; }

function ExplanationForm({ t, explanation }: { t: T; explanation?: ExplanationRow }) {
  return (
    <form action={saveFreeExplanation} className="grid gap-4">
      {explanation && <input type="hidden" name="id" value={explanation.id} />}
      <Field label={t("name")}><input name="name" required maxLength={180} defaultValue={explanation?.name ?? ""} className={inputClass} /></Field>
      <Field label={t("explanations.url")}><input name="externalUrl" type="url" required defaultValue={explanation?.externalUrl ?? ""} className={inputClass} /></Field>
      <AdminSelectField name="isVisible" label={t("visibility")} defaultValue={String(explanation?.isVisible ?? true)} options={[{ value: "true", label: t("visible") }, { value: "false", label: t("hidden") }]} />
      <Button type="submit" color="brand" className="w-full sm:w-fit sm:justify-self-end">{t("save")}</Button>
    </form>
  );
}

function TestSection({ title, mode, sources, page, count, pageParam, baseQuery, t, copy, courseOptions, courseLabel, curriculumLabel }: { title: string; mode: "training" | "mock"; sources: TestRow[]; page: number; count: number; pageParam: string; baseQuery: URLSearchParams; t: T; copy: Parameters<typeof FreeTestSourceAdminForm>[0]["copy"]; courseOptions: FreeTestCourseOption[]; courseLabel: Map<string, string>; curriculumLabel: Map<string, string> }) {
  return (
    <AdminSection title={title} action={<AdminModal title={t("tests.add")} size="lg" trigger={<Button color="brand"><Plus className="size-4" />{t("tests.add")}</Button>}><FreeTestSourceAdminForm copy={copy} courses={courseOptions} mode={mode} /></AdminModal>}>
      {sources.length ? <div className="divide-y divide-border">{sources.map((source) => {
        const curriculum = source.courseId && source.curriculumGroupId ? curriculumLabel.get(`${source.courseId}::${source.curriculumGroupId}`) : null;
        const contentName = source.courseId ? courseLabel.get(source.courseId) : null;
        return (
          <DraggableAdminRow key={source.id} itemId={source.id} kind={mode} handleLabel={t("dragToReorder")} className="p-4">
            <div><div className="flex flex-wrap items-center gap-2"><p className="font-black">{source.title}</p><Status visible={source.isVisible} t={t} /></div><p className="mt-1 text-xs font-bold text-muted-foreground">{contentName ?? "—"} — {curriculum ?? "—"}</p></div>
            <AdminActionsMenu label={t("actions")}>
              <AdminModal title={t("tests.edit")} size="lg" trigger={<Button size="sm" variant="ghost">{t("edit")}</Button>}><FreeTestSourceAdminForm copy={copy} courses={courseOptions} source={source} mode={mode} /></AdminModal>
              <AdminModal title={t("delete")} size="sm" trigger={<Button size="sm" variant="ghost" color="destructive">{t("delete")}</Button>}>
                <form action={deleteFreeTestSource} className="grid gap-4">
                  <input type="hidden" name="id" value={source.id} /><input type="hidden" name="mode" value={mode} />
                  <p className="text-sm leading-6 text-muted-foreground">{t("deleteWarning")}</p>
                  <HoldToConfirmButton label={t("holdToDelete")} holdingLabel={t("keepHolding")} showIcon={false} className="h-9 w-full" />
                </form>
              </AdminModal>
            </AdminActionsMenu>
          </DraggableAdminRow>
        );
      })}</div> : <Empty t={t} />}
      <SectionPagination page={page} total={count} pageParam={pageParam} baseQuery={baseQuery} t={t} />
    </AdminSection>
  );
}

function SectionPagination({ page, total, pageParam, baseQuery, t }: { page: number; total: number; pageParam: string; baseQuery: URLSearchParams; t: T }) {
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (totalPages <= 1) return null;
  return <div className="border-t border-border p-3"><AdminPagination page={page} totalPages={totalPages} previousLabel={t("previous")} nextLabel={t("next")} ariaLabel={t("pagination")} baseQuery={baseQuery} pageParam={pageParam} /></div>;
}
