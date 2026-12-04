"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { OrderListFilters, OrderListRow } from "@/features/admin/store/model/order-list";

type OrderPage = { rows: OrderListRow[]; nextCursor: string | null };

export function StoreOrdersList({ filters, firstPage, locale }: { filters: OrderListFilters; firstPage: OrderPage; locale: string }) {
  const t = useTranslations("AdminStoreOrders");
  const [rows, setRows] = useState(firstPage.rows);
  const [cursor, setCursor] = useState(firstPage.nextCursor);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const money = (value: number) => new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US", { style: "currency", currency: "SAR" }).format(value / 100);
  const date = (value: string) => new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-ca-gregory" : "en-US", { dateStyle: "medium", timeZone: "Asia/Riyadh" }).format(new Date(value));
  const columns = ["invoice", "student", "product", "total", "status", "date", "actions"] as const;

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const loadMore = useCallback(async () => {
    if (inFlight.current || !cursor) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const params = new URLSearchParams({ q: filters.q, status: filters.status, sort: filters.sort, cursor });
      const response = await fetch(`/api/admin/store/orders?${params}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Orders request failed");
      const next = await response.json() as OrderPage;
      if (!mounted.current) return;
      setRows((current) => {
        const seen = new Set(current.map((row) => row.id));
        return [...current, ...next.rows.filter((row) => !seen.has(row.id))];
      });
      setCursor(next.nextCursor);
      setFailed(false);
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      inFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }, [cursor, filters]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !cursor || failed || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) void loadMore();
    }, { rootMargin: "400px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [cursor, failed, loadMore]);

  return <>
    <section className="admin-data-table">
      <div className="admin-data-table-header hidden grid-cols-[1.1fr_1.2fr_1.5fr_1fr_1fr_1fr_auto] gap-3 px-5 py-3 md:grid">
        {columns.map((key) => <span key={key}>{t(key)}</span>)}
      </div>
      <div className="admin-data-table-body divide-y divide-border">
        {rows.map((order) => <article key={order.id} className="admin-data-table-row grid grid-cols-[1.1fr_1.2fr_1.5fr_1fr_1fr_1fr_auto] gap-3 px-5 py-4 md:items-center">
          <p data-label={t("invoice")} dir="ltr" className="font-bold">{order.invoiceNumber}</p>
          <div data-label={t("student")} className="text-sm">{order.studentName}<p dir="ltr" className="text-xs text-muted-foreground">{order.studentPhone}</p></div>
          <p data-label={t("product")} className="text-sm">{order.productTitle} · {order.courseShortCode}</p>
          <p data-label={t("total")} className="font-bold">{order.totalHalalas === 0 ? t("free") : money(order.totalHalalas)}</p>
          <p data-label={t("status")} className="text-sm">{t(order.status)}</p>
          <p data-label={t("date")} className="text-sm">{date(order.createdAt)}</p>
          <div data-label={t("actions")}>{order.hasInvoice ? <Link href={`/orders/${encodeURIComponent(order.invoiceNumber)}/invoice`} className="text-sm font-bold text-brand underline">{t("viewInvoice")}</Link> : "—"}</div>
        </article>)}
        {!rows.length && <p className="p-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}
      </div>
    </section>
    <div ref={sentinel} className="h-px" aria-hidden="true" />
    <div className="flex flex-col items-center gap-3 text-center text-sm" aria-live="polite">
      {loading && <p role="status" className="text-muted-foreground">{t("loading")}</p>}
      {failed && <><p className="text-destructive">{t("loadError")}</p><Button type="button" variant="outline" onClick={() => void loadMore()}>{t("retry")}</Button></>}
      {!loading && !failed && cursor && <Button type="button" variant="outline" onClick={() => void loadMore()}>{t("loadMore")}</Button>}
      {!loading && !failed && !cursor && rows.length > 0 && <p className="text-muted-foreground">{t("end")}</p>}
    </div>
  </>;
}
