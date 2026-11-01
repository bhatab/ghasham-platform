"use client";

import { useRouter } from "next/navigation";

import SelectMenu from "@/components/ui/SelectMenu";

type DetailSubject = "math" | "physics" | "chemistry" | "biology";

export default function AnalyticsDetailSelectors({
  rangeDays,
  contents,
  selectedContentId,
  selectedSubject,
  contentLabel,
  subjectLabel,
}: {
  rangeDays: number;
  contents: Array<{ id: string; label: string; subjects: Array<{ key: DetailSubject; label: string }> }>;
  selectedContentId: string;
  selectedSubject: DetailSubject | "";
  contentLabel: string;
  subjectLabel: string;
}) {
  const router = useRouter();
  const selectedContent = contents.find((content) => content.id === selectedContentId) ?? null;

  return (
    <div className="flex flex-wrap items-center gap-3 p-4 sm:p-5">
      <SelectMenu
        value={selectedContentId}
        onValueChange={(contentId) => {
          const params = new URLSearchParams({ range: String(rangeDays), tab: "details", content: contentId });
          router.push(`/analytics?${params.toString()}`);
        }}
        ariaLabel={contentLabel}
        placeholder={contentLabel}
        triggerClassName="min-w-52 flex-1 sm:flex-none sm:w-64"
        options={contents.map((content) => ({ value: content.id, label: content.label }))}
      />
      <SelectMenu<DetailSubject | "">
        value={selectedSubject}
        onValueChange={(subject) => {
          if (!selectedContentId || !subject) return;
          const params = new URLSearchParams({
            range: String(rangeDays),
            tab: "details",
            content: selectedContentId,
            detailSubject: subject,
          });
          router.push(`/analytics?${params.toString()}`);
        }}
        ariaLabel={subjectLabel}
        placeholder={subjectLabel}
        disabled={!selectedContent}
        triggerClassName="min-w-44 flex-1 sm:flex-none sm:w-52"
        options={(selectedContent?.subjects ?? []).map((subject) => ({ value: subject.key, label: subject.label }))}
      />
    </div>
  );
}
