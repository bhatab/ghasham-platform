import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { ErrorShell } from "@/components/errors/ErrorShell";

export default async function NotFound() {
  const t = await getTranslations("Errors");

  return (
    <ErrorShell
      code="404"
      kind="not-found"
      title={t("notFoundTitle")}
      description={t("notFoundDescription")}
    >
      <Link href="/" className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover">
        {t("backHome")}
      </Link>
    </ErrorShell>
  );
}
