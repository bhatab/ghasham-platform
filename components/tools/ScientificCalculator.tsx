"use client";

import { all, create } from "mathjs";
import { useState } from "react";
import { useTranslations } from "next-intl";

const math = create(all);
const allowedFunctions = new Set(["sqrt", "sin", "cos", "tan", "asin", "acos", "atan", "log", "log10", "abs", "exp", "factorial"]);
const allowedSymbols = new Set(["x", "pi", "e", ...allowedFunctions]);

function checkedParse(source: string) {
  const tree = math.parse(source);
  tree.traverse((node) => {
    const item = node as typeof node & { isSymbolNode?: boolean; isConstantNode?: boolean; isParenthesisNode?: boolean; name?: string; isFunctionNode?: boolean; fn?: { name?: string }; isOperatorNode?: boolean; op?: string };
    if (item.isSymbolNode && !allowedSymbols.has(item.name ?? "")) throw new Error("Unsupported symbol");
    if (item.isFunctionNode && !allowedFunctions.has(item.fn?.name ?? "")) throw new Error("Unsupported function");
    if (item.isOperatorNode && !["+", "-", "*", "/", "^", "%"].includes(item.op ?? "")) throw new Error("Unsupported operator");
    if (!(item.isSymbolNode || item.isFunctionNode || item.isOperatorNode || item.isConstantNode || item.isParenthesisNode)) throw new Error("Unsupported expression");
  });
  return tree;
}

function simpson(expression: string, lower: number, upper: number) {
  const tree = checkedParse(expression);
  const n = 500;
  const h = (upper - lower) / n;
  const evaluateAt = (x: number) => {
    const value = Number(tree.evaluate({ x }));
    if (!Number.isFinite(value)) throw new Error("Non-finite integral value");
    return value;
  };
  let sum = evaluateAt(lower) + evaluateAt(upper);
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * evaluateAt(lower + h * i);
  return sum * h / 3;
}

export default function ScientificCalculator() {
  const t = useTranslations("Tools.scientificCalculator");
  const [expression, setExpression] = useState("");
  const [result, setResult] = useState("");
  const [derivativeInput, setDerivativeInput] = useState("x^2 + 3x + 2");
  const [derivative, setDerivative] = useState("");
  const [integralInput, setIntegralInput] = useState("x^2");
  const [lower, setLower] = useState("0");
  const [upper, setUpper] = useState("1");
  const [integral, setIntegral] = useState("");
  const [error, setError] = useState(false);

  function calculate() {
    try { const tree = checkedParse(expression); setResult(String(tree.evaluate())); setError(false); }
    catch { setResult(""); setError(true); }
  }
  function differentiate() {
    try { const tree = checkedParse(derivativeInput); setDerivative(math.derivative(tree, "x").toString()); setError(false); }
    catch { setDerivative(""); setError(true); }
  }
  function integrate() {
    try {
      const a = Number(lower), b = Number(upper);
      if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(b - a) > 1e6) throw new Error("Invalid bounds");
      setIntegral(new Intl.NumberFormat(undefined, { maximumSignificantDigits: 10 }).format(simpson(integralInput, a, b)));
      setError(false);
    } catch { setIntegral(""); setError(true); }
  }

  const field = "h-11 w-full rounded-xl border border-border bg-background px-3 text-base";
  return <div className="grid max-w-4xl gap-5">
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
      <p className="mb-5 text-sm leading-6 text-muted-foreground">{t("description")}</p>
      <label className="grid gap-2 text-sm font-bold">{t("expression")}<input className={field} value={expression} onChange={(e) => setExpression(e.target.value)} placeholder={t("expressionPlaceholder")} dir="ltr" /></label>
      <button className="mt-3 h-11 rounded-xl bg-brand px-5 text-sm font-black text-white" onClick={calculate}>{t("calculate")}</button>
      {result && <Output label={t("result")} value={result} />}
    </section>
    <section className="grid gap-5 sm:grid-cols-2">
      <article className="rounded-2xl border border-border bg-card p-5 shadow-sm"><h2 className="mb-4 font-black">{t("derivative")}</h2><label className="grid gap-2 text-sm font-bold">{t("function")}<input className={field} value={derivativeInput} onChange={(e) => setDerivativeInput(e.target.value)} dir="ltr" /></label><button className="mt-3 h-11 rounded-xl border border-border px-4 text-sm font-black" onClick={differentiate}>{t("differentiate")}</button>{derivative && <Output label={t("result")} value={derivative} />}</article>
      <article className="rounded-2xl border border-border bg-card p-5 shadow-sm"><h2 className="mb-4 font-black">{t("integral")}</h2><label className="grid gap-2 text-sm font-bold">{t("function")}<input className={field} value={integralInput} onChange={(e) => setIntegralInput(e.target.value)} dir="ltr" /></label><div className="mt-3 grid grid-cols-2 gap-3"><input aria-label={t("lowerBound")} className={field} value={lower} onChange={(e) => setLower(e.target.value)} type="number"/><input aria-label={t("upperBound")} className={field} value={upper} onChange={(e) => setUpper(e.target.value)} type="number"/></div><button className="mt-3 h-11 rounded-xl border border-border px-4 text-sm font-black" onClick={integrate}>{t("integrate")}</button>{integral && <><Output label={t("result")} value={integral} /><p className="mt-2 text-xs text-muted-foreground">{t("approximationNote")}</p></>}</article>
    </section>
    {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm font-bold text-destructive">{t("error")}</p>}
  </div>;
}

function Output({ label, value }: { label: string; value: string }) {
  return <div className="mt-4 rounded-xl bg-brand/10 p-4"><p className="text-xs font-bold text-muted-foreground">{label}</p><p className="mt-1 break-all text-xl font-black" dir="ltr">{value}</p></div>;
}
