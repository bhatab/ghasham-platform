import { Mail } from "lucide-react";

import { siteConfig } from "@/lib/site-config";

type LegalSection = {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
};

export function LegalPage({
  title,
  intro,
  updatedAt,
  sections,
  contactLabel,
  contentsLabel,
}: {
  title: string;
  intro: string;
  updatedAt: string;
  sections: LegalSection[];
  contactLabel: string;
  contentsLabel: string;
}) {
  return (
    <main className="bg-background">
      <div className="container mx-auto max-w-6xl px-5 py-12 lg:px-8 lg:py-16">
        <header className="max-w-4xl border-b border-border pb-8">
          <p className="mb-3 text-xs font-bold text-brand">{updatedAt}</p>
          <h1 className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">{title}</h1>
          <p className="mt-5 text-sm leading-8 text-muted-foreground sm:text-[15px]">{intro}</p>
        </header>

        <div className="mt-10 grid items-start gap-10 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-14">
          <aside className="hidden lg:sticky lg:top-28 lg:block">
            <p className="mb-4 text-xs font-black text-foreground">{contentsLabel}</p>
            <nav aria-label={contentsLabel}>
              <ol className="space-y-2 border-s border-border ps-4">
                {sections.map((section, index) => (
                  <li key={section.title}>
                    <a
                      href={`#policy-section-${index + 1}`}
                      className="block text-xs leading-5 text-muted-foreground transition-colors hover:text-brand"
                    >
                      {section.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>

          <article className="min-w-0 max-w-3xl">
            {sections.map((section, index) => (
              <section
                id={`policy-section-${index + 1}`}
                key={section.title}
                className="scroll-mt-28 border-b border-border/70 py-7 first:pt-0 last:border-b-0"
              >
                <h2 className="text-lg font-black leading-7 text-foreground sm:text-xl">{section.title}</h2>
                {section.paragraphs?.map((paragraph) => (
                  <p key={paragraph} className="mt-4 text-sm leading-8 text-muted-foreground sm:text-[15px]">
                    {paragraph}
                  </p>
                ))}
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="mt-4 list-disc space-y-2 ps-5 text-sm leading-8 text-muted-foreground marker:text-brand sm:text-[15px]">
                    {section.bullets.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                )}
              </section>
            ))}

            {siteConfig.supportEmail && (
              <div className="mt-8 flex items-start gap-3 border-s-2 border-brand bg-brand/5 px-4 py-4 text-sm">
                <Mail className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                <div>
                  <span className="font-bold text-foreground">{contactLabel}: </span>
                  <a className="font-bold text-brand hover:underline" href={`mailto:${siteConfig.supportEmail}`}>
                    {siteConfig.supportEmail}
                  </a>
                </div>
              </div>
            )}
          </article>
        </div>
      </div>
    </main>
  );
}
