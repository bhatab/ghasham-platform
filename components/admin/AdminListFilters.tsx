"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { RotateCcw, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import StableButtonContent from "@/components/ui/StableButtonContent";

export type AdminFilter = {
  name: string;
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
};

export function AdminListFilters({
  query,
  placeholder,
  filters = [],
}: {
  query: string;
  placeholder: string;
  filters?: AdminFilter[];
}) {
  const t = useTranslations("Admin");
  const pathname = usePathname();
  const router = useRouter();
  const currentParams = useSearchParams();
  const [value, setValue] = useState(query);
  const [pending, startTransition] = useTransition();
  const paramsKey = currentParams.toString();
  const baseParams = useMemo(() => new URLSearchParams(paramsKey), [paramsKey]);
  const hasActiveFilters = Boolean(query.trim()) || filters.some((filter) => filter.value && filter.value !== "all");

  useEffect(() => setValue(query), [query]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const params = new URLSearchParams(baseParams);
      const nextQuery = value.trim();
      if (nextQuery) params.set("q", nextQuery);
      else params.delete("q");
      params.delete("page");

      const nextUrl = params.size ? `${pathname}?${params.toString()}` : pathname;
      const currentUrl = paramsKey ? `${pathname}?${paramsKey}` : pathname;
      if (nextUrl !== currentUrl) startTransition(() => router.replace(nextUrl, { scroll: false }));
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [baseParams, paramsKey, pathname, router, value]);

  const updateFilter = (name: string, nextValue: string) => {
    const params = new URLSearchParams(currentParams.toString());
    if (nextValue && nextValue !== "all") params.set(name, nextValue);
    else params.delete(name);
    params.delete("page");
    startTransition(() => router.replace(params.size ? `${pathname}?${params.toString()}` : pathname, { scroll: false }));
  };

  const clear = () => {
    setValue("");
    startTransition(() => router.replace(pathname, { scroll: false }));
  };

  return (
    <div className="admin-filter-bar" aria-busy={pending}>
      <label className="admin-search-control">
        <span className="admin-filter-label">{t("search")}</span>
        <span className="admin-control-shell">
          <Search className="admin-search-icon size-4" />
          <input value={value} onChange={(event) => setValue(event.target.value)} placeholder={placeholder} autoComplete="off" className="ps-10" />
        </span>
      </label>

      <div className="admin-filter-options">
        {filters.map((filter) => (
          <label key={filter.name} className="admin-filter-control">
            <span className="admin-filter-label">{filter.label}</span>
            <select aria-label={filter.label} value={filter.value} onChange={(event) => updateFilter(filter.name, event.target.value)}>
              {filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        ))}
        {hasActiveFilters && (
          <button type="button" onClick={clear} className="admin-filter-reset" disabled={pending}>
            <StableButtonContent loading={pending}>
              <RotateCcw className="size-4" />
              <span>{t("clearFilters")}</span>
            </StableButtonContent>
          </button>
        )}
      </div>
    </div>
  );
}
