import Link from "next/link";

import { Button } from "@/components/ui/Button";

type Props = {
  page: number;
  totalPages: number;
  previousLabel: string;
  nextLabel: string;
  ariaLabel: string;
  baseQuery?: URLSearchParams;
  pageParam?: string;
};

export function AdminPagination({
  page,
  totalPages,
  previousLabel,
  nextLabel,
  ariaLabel,
  baseQuery = new URLSearchParams(),
  pageParam = "page",
}: Props) {
  if (totalPages <= 1) return null;

  const hrefFor = (nextPage: number) => {
    const params = new URLSearchParams(baseQuery);
    params.set(pageParam, String(nextPage));
    return `?${params.toString()}`;
  };

  return (
    <nav className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-sm" aria-label={ariaLabel}>
      {page > 1 ? (
        <Button asChild variant="outline" size="sm"><Link href={hrefFor(page - 1)}>{previousLabel}</Link></Button>
      ) : (
        <Button type="button" variant="outline" size="sm" disabled>{previousLabel}</Button>
      )}
      <span className="min-w-16 text-center text-sm font-bold tabular-nums text-muted-foreground">{page} / {totalPages}</span>
      {page < totalPages ? (
        <Button asChild variant="outline" size="sm"><Link href={hrefFor(page + 1)}>{nextLabel}</Link></Button>
      ) : (
        <Button type="button" variant="outline" size="sm" disabled>{nextLabel}</Button>
      )}
    </nav>
  );
}
