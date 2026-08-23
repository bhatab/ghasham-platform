"use client";

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px", fontFamily: "system-ui, sans-serif", background: "#f8fafc", color: "#0f172a" }}>
          <section style={{ width: "100%", maxWidth: 560, border: "1px solid #e2e8f0", borderRadius: 24, padding: 32, textAlign: "center", background: "white" }}>
            <h1 style={{ margin: 0, fontSize: 28 }}>حدث خطأ غير متوقع</h1>
            <p style={{ margin: "12px 0 0", color: "#64748b", lineHeight: 1.8 }}>تعذر تحميل المنصة بشكل صحيح. حاول إعادة المحاولة.</p>
            <p style={{ margin: "6px 0 0", color: "#94a3b8", fontSize: 13 }}>The platform could not load correctly. Please try again.</p>
            <button type="button" onClick={reset} style={{ marginTop: 24, border: 0, borderRadius: 12, padding: "11px 20px", cursor: "pointer", background: "#2563eb", color: "white", fontWeight: 700 }}>إعادة المحاولة</button>
          </section>
        </main>
      </body>
    </html>
  );
}
