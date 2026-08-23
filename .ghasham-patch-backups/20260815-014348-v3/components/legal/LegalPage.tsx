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
}: {
  title: string;
  intro: string;
  updatedAt: string;
  sections: LegalSection[];
  contactLabel: string;
}) {
  return (
    <main className="container mx-auto max-w-4xl px-5 py-12 lg:px-8 lg:py-16">
      <header className="mb-10 border-b border-border/60 pb-8">
        <p className="mb-2 text-xs font-bold text-brand">{updatedAt}</p>
        <h1 className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">{title}</h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-muted-foreground sm:text-base">{intro}</p>
      </header>

      <div className="space-y-8">
        {sections.map((section) => (
          <section key={section.title} className="rounded-2xl border border-border/60 bg-card p-5 sm:p-6">
            <h2 className="text-lg font-black text-foreground">{section.title}</h2>
            {section.paragraphs?.map((paragraph) => (
              <p key={paragraph} className="mt-3 text-sm leading-7 text-muted-foreground">{paragraph}</p>
            ))}
            {section.bullets && section.bullets.length > 0 && (
              <ul className="mt-4 list-disc space-y-2 ps-5 text-sm leading-7 text-muted-foreground">
                {section.bullets.map((item) => <li key={item}>{item}</li>)}
              </ul>
            )}
          </section>
        ))}
      </div>

      {siteConfig.supportEmail && (
        <div className="mt-8 rounded-2xl border border-brand/20 bg-brand/5 p-5 text-sm">
          <span className="font-bold text-foreground">{contactLabel}: </span>
          <a className="font-bold text-brand hover:underline" href={`mailto:${siteConfig.supportEmail}`}>{siteConfig.supportEmail}</a>
        </div>
      )}
    </main>
  );
}
