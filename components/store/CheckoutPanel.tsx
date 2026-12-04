"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, LoaderCircle, Tag } from "lucide-react";

import { quoteStoreProduct, type StoreQuote } from "@/actions/store/quote";
import { completeFreeStoreCheckout } from "@/actions/store/checkout";

function price(halalas: number, locale: string) {
  return <span dir="ltr" className="inline-flex items-baseline gap-1"><span>{(halalas / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span><span aria-label={locale === "ar" ? "ريال سعودي" : "Saudi riyal"}>{"\uE900"}</span></span>;
}

export function CheckoutPanel({ locale, shortCode, title, cover, priceHalalas, compareAtHalalas, accessMessage, isSignedIn }: {
  locale: string; shortCode: string; title: string; cover: string | null; priceHalalas: number; compareAtHalalas: number | null; accessMessage: string | null; isSignedIn: boolean;
}) {
  const [coupon, setCoupon] = useState("");
  const [quote, setQuote] = useState<StoreQuote | null>(null);
  const [acceptedPolicy, setAcceptedPolicy] = useState(false);
  const [showPaymentNotice, setShowPaymentNotice] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [completedInvoice, setCompletedInvoice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const english = locale !== "ar";
  const activeQuote = quote?.success ? quote : null;
  const displayedTotal = activeQuote?.totalHalalas ?? priceHalalas;
  const applyCoupon = () => startTransition(async () => setQuote(await quoteStoreProduct(shortCode, coupon)));
  const completeFree = () => startTransition(async () => {
    setCheckoutError(null);
    const result = await completeFreeStoreCheckout(shortCode, coupon, acceptedPolicy);
    if (result.ok) setCompletedInvoice(result.invoiceNumber);
    else setCheckoutError(result.error);
  });

  return <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_0.85fr]">
    <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-7">
      <h2 className="text-xl font-black">{english ? "Order summary" : "ملخص الطلب"}</h2>
      <div className="mt-5 flex gap-4 rounded-2xl border border-border bg-muted/15 p-3">
        <div className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-brand to-brand-hover">
          {cover ? <Image src={cover} alt={title} fill unoptimized sizes="96px" className="object-cover" /> : <div className="grid h-full place-items-center text-sm font-black text-white">GH</div>}
        </div>
        <div className="min-w-0 flex-1"><p className="text-xs font-black text-brand">{shortCode}</p><h3 className="mt-1 font-black leading-6">{title}</h3><p className="mt-3 text-xs text-muted-foreground">{english ? "Digital educational content" : "محتوى تعليمي رقمي"}</p></div>
      </div>
      {accessMessage && <p className="mt-3 rounded-xl border border-brand/15 bg-brand/[0.04] px-3 py-2 text-xs font-semibold leading-6 text-muted-foreground">{accessMessage}</p>}
      <div className="mt-5 space-y-3 border-t border-border pt-4 text-sm">
        {compareAtHalalas && compareAtHalalas > priceHalalas && <div className="flex justify-between gap-4 text-muted-foreground"><span>{english ? "Regular price" : "السعر قبل الخصم"}</span><del>{price(compareAtHalalas, locale)}</del></div>}
        <div className="flex justify-between gap-4"><span>{english ? "Product price" : "سعر المنتج"}</span><span className="font-bold">{price(priceHalalas, locale)}</span></div>
        {activeQuote && activeQuote.discountHalalas > 0 && <div className="flex justify-between gap-4 text-success"><span>{english ? "Discount" : "الخصم"}</span><span className="font-bold">− {price(activeQuote.discountHalalas, locale)}</span></div>}
        <div className="flex justify-between gap-4 border-t border-border pt-3 text-base font-black"><span>{english ? "Total" : "الإجمالي"}</span><span className="text-brand">{price(displayedTotal, locale)}</span></div>
      </div>
      <div className="mt-5">
        <label htmlFor="store-coupon" className="mb-2 block text-sm font-bold">{english ? "Discount code" : "رمز الخصم"}</label>
        <div className="flex gap-2"><input id="store-coupon" value={coupon} onChange={(event) => setCoupon(event.target.value)} maxLength={64} dir="ltr" placeholder={english ? "Enter code" : "أدخل الرمز"} className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-brand" /><button type="button" onClick={applyCoupon} disabled={pending || !coupon.trim()} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-bold transition hover:bg-muted disabled:opacity-50">{pending ? <LoaderCircle className="size-4 animate-spin" /> : <Tag className="size-4" />}{english ? "Apply" : "تطبيق"}</button></div>
        {quote && !quote.success && <p role="alert" className="mt-2 text-xs font-bold text-destructive">{quote.error}</p>}
        {activeQuote?.discountHalalas ? <p className="mt-2 text-xs font-bold text-success"><Check className="me-1 inline size-3" />{english ? "Discount applied" : "تم تطبيق الخصم"}</p> : null}
      </div>
    </section>
    <section className="h-fit rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-7">
      <h2 className="text-xl font-black">{english ? "Payment" : "الدفع"}</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{english ? "Digital books and course content are delivered through your platform account." : "الكتب ومحتوى الدورة منتجات رقمية تُتاح في حسابك داخل المنصة."}</p>
      <label className="mt-5 flex items-start gap-3 rounded-xl border border-border bg-muted/15 p-4 text-sm leading-6"><input type="checkbox" checked={acceptedPolicy} onChange={(event) => { setAcceptedPolicy(event.target.checked); setShowPaymentNotice(false); }} className="mt-1 size-4 shrink-0 accent-brand" /><span>{english ? <>I have read and agree to the <a href="/refund-policy" className="font-bold text-brand underline">replacement and refund policy</a>.</> : <>اطلعت على <a href="/refund-policy" className="font-bold text-brand underline">سياسة الاستبدال والاسترجاع</a> وأوافق عليها.</>}</span></label>
      {completedInvoice ? <div role="status" className="mt-4 rounded-xl border border-success/30 bg-success/5 p-4 text-center"><p className="font-black">{english ? "Your course is ready." : "تم تجهيز الدورة في حسابك."}</p><p className="mt-1 text-xs text-muted-foreground">{english ? `Order ${completedInvoice}` : `رقم الطلب ${completedInvoice}`}</p><Link href={`/orders/${encodeURIComponent(completedInvoice)}/invoice`} className="mt-3 inline-flex h-10 items-center justify-center rounded-xl bg-brand px-4 text-sm font-black text-white">{english ? "View invoice" : "عرض الفاتورة"}</Link></div> : displayedTotal === 0 ? <div className="mt-4 rounded-xl border border-border bg-muted/15 p-4">{isSignedIn ? <><button type="button" onClick={completeFree} disabled={!acceptedPolicy || pending} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-black text-white transition hover:bg-brand-hover disabled:opacity-50">{pending ? <LoaderCircle className="size-4 animate-spin" /> : null}{english ? "Get course" : "الحصول على الدورة"}</button><p className="mt-2 text-center text-xs text-muted-foreground">{english ? "No payment will be collected for this free order." : "لن يتم تحصيل مبلغ لهذا الطلب المجاني."}</p></> : <Link href={`/login?next=${encodeURIComponent(`/store/${shortCode}/checkout`)}`} className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-brand px-4 text-sm font-black text-white">{english ? "Sign in to continue" : "سجّل الدخول لإكمال الطلب"}</Link>}</div> : !acceptedPolicy ? <p className="mt-4 rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{english ? "No payment methods are available yet." : "لا توجد وسائل دفع متاحة حالياً."}</p> : <div className="mt-4 rounded-xl border border-border bg-muted/15 p-4">
        <button type="button" onClick={() => setShowPaymentNotice(true)} className="h-11 w-full rounded-xl bg-brand px-4 text-sm font-black text-white transition hover:bg-brand-hover">{english ? "Continue" : "متابعة"}</button>
        {showPaymentNotice && <p role="status" className="mt-3 text-center text-sm font-bold text-muted-foreground">{english ? "No suitable payment options are configured yet." : "لا توجد خيارات دفع مناسبة حالياً."}</p>}
      </div>}
      {checkoutError && <p role="alert" className="mt-3 text-center text-sm font-bold text-destructive">{checkoutError}</p>}
      <p className="mt-4 text-[11px] leading-5 text-muted-foreground">{english ? "No payment is collected on this page at this time." : "لا يتم تحصيل أي مبلغ في هذه الصفحة حالياً."}</p>
    </section>
  </div>;
}
