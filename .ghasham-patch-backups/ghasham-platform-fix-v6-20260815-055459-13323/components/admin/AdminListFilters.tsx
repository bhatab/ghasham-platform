"use client";

import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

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
  const pathname = usePathname();
  const router = useRouter();
  const currentParams = useSearchParams();
  const [value, setValue] = useState(query);
  const paramsKey = currentParams.toString();

  const baseParams = useMemo(() => new URLSearchParams(paramsKey), [paramsKey]);

  useEffect(() => {
    setValue(query);
  }, [query]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const params = new URLSearchParams(baseParams);
      const nextQuery = value.trim();
      if (nextQuery) params.set("q", nextQuery);
      else params.delete("q");
      params.delete("page");

      const nextUrl = params.size ? `${pathname}?${params.toString()}` : pathname;
      const currentUrl = paramsKey ? `${pathname}?${paramsKey}` : pathname;
      if (nextUrl !== currentUrl) router.replace(nextUrl, { scroll: false });
    }, 450);

    return () => window.clearTimeout(timeout);
  }, [baseParams, paramsKey, pathname, router, value]);

  const updateFilter = (name: string, nextValue: string) => {
    const params = new URLSearchParams(currentParams.toString());
    if (nextValue && nextValue !== "all") params.set(name, nextValue);
    else params.delete(name);
    params.delete("page");
    router.replace(params.size ? `${pathname}?${params.toString()}` : pathname, { scroll: false });
  };

  return (
    <div className="admin-filter-bar">
      <label className="admin-search-control">
        <span className="sr-only">{placeholder}</span>
        <Search className="admin-search-icon size-4" />
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          className="ps-10"
        />
      </label>

      {filters.map((filter) => (
        <label key={filter.name} className="admin-filter-control">
          <span>{filter.label}</span>
          <select
            aria-label={filter.label}
            value={filter.value}
            onChange={(event) => updateFilter(filter.name, event.target.value)}
          >
            {filter.options.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
