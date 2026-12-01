"use client";

import { useState, useTransition } from "react";
import { ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";

import { createTelegramBot } from "@/actions/admin/telegram";
import { Button } from "@/components/ui/button";
import SelectMenu from "@/components/ui/SelectMenu";

type Course = { id: string; label: string };
type Copy = {
  name: string;
  token: string;
  type: string;
  questions: string;
  contact: string;
  teacher: string;
  supervisor: string;
  course: string;
  create: string;
  help: string;
  botFather: string;
  suggested: string;
  privateNote: string;
  invalid: string;
  courseRequired: string;
  webhookFailed: string;
  suggestedName: string;
  suggestedUsername: string;
  suggestedDescription: string;
  suggestedPhoto: string;
  questionsProfile: {
    name: string;
    username: string;
    description: string;
    photo: string;
  };
  contactProfile: {
    name: string;
    username: string;
    description: string;
    photo: string;
  };
  teacherProfile: {
    name: string;
    username: string;
    description: string;
    photo: string;
  };
};

export function TelegramBotCreateForm({
  courses,
  copy,
}: {
  courses: Course[];
  copy: Copy;
}) {
  const router = useRouter();
  const [type, setType] = useState("questions");
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const profile =
    type === "questions"
      ? copy.questionsProfile
      : type === "contact"
        ? copy.contactProfile
        : copy.teacherProfile;
  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        data.set("type", type);
        if (type === "questions") data.set("courseId", courseId);
        setError(null);
        startTransition(async () => {
          const result = await createTelegramBot(data);
          if (result.ok && result.botId) {
            router.push(
              `/admin/settings/telegram/${result.botId}${result.warning === "WEBHOOK_FAILED" ? "?webhook=pending" : ""}`,
            );
            return;
          }
          setError(
            result.error === "COURSE_REQUIRED"
              ? copy.courseRequired
              : result.error === "WEBHOOK_FAILED"
                ? copy.webhookFailed
                : copy.invalid,
          );
        });
      }}
    >
      <label className="grid gap-2 text-sm font-bold">
        <span>{copy.name}</span>
        <input name="name" required maxLength={120} />
      </label>
      <label className="grid gap-2 text-sm font-bold">
        <span>{copy.type}</span>
        <SelectMenu
          value={type}
          onValueChange={setType}
          options={[
            { value: "questions", label: copy.questions },
            { value: "contact", label: copy.contact },
            { value: "teacher", label: copy.teacher },
            { value: "supervisor", label: copy.supervisor },
          ]}
          className="w-full"
        />
      </label>
      {type === "questions" && (
        <label className="grid gap-2 text-sm font-bold">
          <span>{copy.course}</span>
          <SelectMenu
            value={courseId}
            onValueChange={setCourseId}
            options={courses.map((course) => ({
              value: course.id,
              label: course.label,
            }))}
            className="w-full"
          />
        </label>
      )}
      <label className="grid gap-2 text-sm font-bold">
        <span>{copy.token}</span>
        <input
          name="token"
          required
          dir="ltr"
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      <details className="rounded-xl border border-border bg-muted/20 p-4">
        <summary className="cursor-pointer text-sm font-black text-foreground">
          {copy.help}
        </summary>
        <div className="mt-3 grid gap-3 text-sm font-semibold text-muted-foreground">
          <a
            className="inline-flex w-fit items-center gap-1 text-brand hover:underline"
            href="https://t.me/BotFather"
            target="_blank"
            rel="noreferrer"
          >
            {copy.botFather}
            <ExternalLink className="size-3.5" />
          </a>
          <p>{copy.suggested}</p>
          <dl className="grid gap-2 rounded-xl border border-border bg-background p-3 text-xs">
            <div className="grid gap-1">
              <dt className="font-black text-foreground">
                {copy.suggestedName}
              </dt>
              <dd>{profile.name}</dd>
            </div>
            <div className="grid gap-1">
              <dt className="font-black text-foreground">
                {copy.suggestedUsername}
              </dt>
              <dd dir="ltr" className="text-start font-mono">
                @{profile.username}
              </dd>
            </div>
            <div className="grid gap-1">
              <dt className="font-black text-foreground">
                {copy.suggestedDescription}
              </dt>
              <dd>{profile.description}</dd>
            </div>
            <div className="grid gap-1">
              <dt className="font-black text-foreground">
                {copy.suggestedPhoto}
              </dt>
              <dd>{profile.photo}</dd>
            </div>
          </dl>
          <p>{copy.privateNote}</p>
        </div>
      </details>
      {error && (
        <p className="rounded-xl bg-destructive/10 px-3 py-2 text-sm font-bold text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" color="brand" disabled={pending}>
        {copy.create}
      </Button>
    </form>
  );
}
