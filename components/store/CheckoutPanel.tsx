"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, LoaderCircle, Tag } from "lucide-react";
import { useTranslations } from "next-intl";

import { quoteStoreProduct, type StoreQuote } from "@/actions/store/quote";
import { completeFreeStoreCheckout } from "@/actions/store/checkout";
import { SaudiRiyalIcon } from "@/components/store/SaudiRiyalIcon";

function price(halalas: number, locale: string) {
  return <span dir="ltr" className="inline-flex items-center gap-1 tabular-nums" aria-label={`${(halalas / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${locale === "ar" ? "ريال سعودي" : "Saudi riyals"}`}><span>{(halalas / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span><SaudiRiyalIcon className="h-[0.85em] w-auto shrink-0" /></span>;
}

export function CheckoutPanel({ locale, shortCode, title, cover, priceHalalas, compareAtHalalas, accessMessage, isSignedIn }: {
  locale: string; shortCode: string; title: string; cover: string | null; priceHalalas: number; compareAtHalalas: number | null; accessMessage: string | null; isSignedIn: boolean;
}) {
  const t = useTranslations("StoreCheckout");
  const [coupon, setCoupon] = useState("");
  const [quote, setQuote] = useState<StoreQuote | null>(null);
  const [quotedCoupon, setQuotedCoupon] = useState("");
  const [acceptedPolicy, setAcceptedPolicy] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [completedInvoice, setCompletedInvoice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const activeQuote = quote?.success && quotedCoupon === coupon.trim() ? quote : null;
  const displayedTotal = activeQuote?.totalHalalas ?? priceHalalas;
  const applyCoupon = () => startTransition(async () => {
    const code = coupon.trim();
    const next = await quoteStoreProduct(shortCode, code);
    setQuotedCoupon(code);
    setQuote(next);
  });
  const completeFree = () => startTransition(async () => {
    setCheckoutError(null);
    const result = await completeFreeStoreCheckout(shortCode, coupon, acceptedPolicy);
    if (result.ok) setCompletedInvoice(result.invoiceNumber);
    else setCheckoutError(result.error);
  });

  return <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_0.85fr]">
    <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-7">
      <h2 className="text-xl font-black">{t("summary")}</h2>
      <div className="mt-5 flex items-center gap-4 rounded-2xl border border-border bg-muted/15 p-3">
        <div className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-brand/10">
          {cover ? <Image src={cover} alt={title} fill unoptimized sizes="96px" className="object-cover" /> : <Image src="/brand/logo.svg" alt="" fill sizes="96px" className="object-contain p-3 dark:hidden" />}
          {!cover && <Image src="/brand/logo-white.svg" alt="" fill sizes="96px" className="hidden object-contain p-3 dark:block" />}
        </div>
        <div className="min-w-0 flex-1"><h3 className="font-black leading-7">{title}</h3><p className="mt-2 text-xs text-muted-foreground">{t("digitalContent")}</p></div>
      </div>
      {accessMessage && <p className="mt-3 rounded-xl border border-brand/15 bg-brand/[0.04] px-3 py-2 text-xs font-semibold leading-6 text-muted-foreground">{accessMessage}</p>}
      <div className="mt-5 space-y-3 border-t border-border pt-4 text-sm">
        {compareAtHalalas && compareAtHalalas > priceHalalas && <div className="flex justify-between gap-4 text-muted-foreground"><span>{t("regularPrice")}</span><del>{price(compareAtHalalas, locale)}</del></div>}
        <div className="flex justify-between gap-4"><span>{t("productPrice")}</span><span className="font-bold">{price(priceHalalas, locale)}</span></div>
        {activeQuote && activeQuote.discountHalalas > 0 && <div className="flex justify-between gap-4 text-success"><span>{t("discount")}</span><span className="font-bold">− {price(activeQuote.discountHalalas, locale)}</span></div>}
        <div className="flex justify-between gap-4 border-t border-border pt-3 text-base font-black"><span>{t("total")}</span><span className="text-brand">{price(displayedTotal, locale)}</span></div>
      </div>
      <div className="mt-5">
        <label htmlFor="store-coupon" className="mb-2 block text-sm font-bold">{t("coupon")}</label>
        <div className="flex gap-2"><input id="store-coupon" value={coupon} onChange={(event) => setCoupon(event.target.value)} maxLength={64} dir="ltr" placeholder={t("couponPlaceholder")} className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-right text-sm outline-none focus:border-brand" /><button type="button" onClick={applyCoupon} disabled={pending || !coupon.trim()} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-bold transition hover:bg-muted disabled:opacity-50">{pending ? <LoaderCircle className="size-4 animate-spin" /> : <Tag className="size-4" />}{t("apply")}</button></div>
        {quote && !quote.success && quotedCoupon === coupon.trim() && <p role="alert" className="mt-2 text-xs font-bold text-destructive">{quote.error}</p>}
        {activeQuote?.discountHalalas ? <p className="mt-2 text-xs font-bold text-success"><Check className="me-1 inline size-3" />{t("discountApplied")}</p> : null}
      </div>
    </section>
    <section className="h-fit rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-7">
      <h2 className="text-xl font-black">{t("payment")}</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("delivery")}</p>
      <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-muted/15 p-4 text-sm leading-6 transition hover:border-brand/30"><input type="checkbox" checked={acceptedPolicy} onChange={(event) => setAcceptedPolicy(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-brand" /><span>{t("policyBefore")} <a href="/refund-policy" className="font-bold text-brand underline underline-offset-2">{t("policyLink")}</a> {t("policyAfter")}</span></label>
      {completedInvoice ? <div role="status" className="mt-4 rounded-xl border border-success/30 bg-success/5 p-4 text-center"><p className="font-black">{t("courseReady")}</p><p className="mt-1 text-xs text-muted-foreground">{t("orderNumber", { number: completedInvoice })}</p><Link href={`/orders/${encodeURIComponent(completedInvoice)}/invoice`} className="mt-3 inline-flex h-10 items-center justify-center rounded-xl bg-brand px-4 text-sm font-black text-white">{t("viewInvoice")}</Link></div> : displayedTotal === 0 ? <div className="mt-4 rounded-xl border border-border bg-muted/15 p-4">{isSignedIn ? <button type="button" onClick={completeFree} disabled={!acceptedPolicy || pending} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-black text-white transition hover:bg-brand-hover disabled:opacity-50">{pending ? <LoaderCircle className="size-4 animate-spin" /> : null}{t("getCourse")}</button> : <Link href={`/login?next=${encodeURIComponent(`/store/${shortCode}/checkout`)}`} className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-brand px-4 text-sm font-black text-white">{t("signIn")}</Link>}</div> : <p role="status" className="mt-4 rounded-xl border border-dashed border-border bg-muted/15 p-4 text-center text-sm font-bold text-muted-foreground">{t("noPaymentMethods")}</p>}
      {checkoutError && <p role="alert" className="mt-3 text-center text-sm font-bold text-destructive">{checkoutError}</p>}
    </section>
  </div>;
}
