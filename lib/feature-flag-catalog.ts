export const FEATURE_FLAG_CATALOG = [
  { key: "weighted-grade", name: "حاسبة النسبة الموزونة", description: "الوصول إلى حاسبة النسب والجامعات." },
  { key: "study-timer", name: "مؤقت المذاكرة", description: "جلسات التركيز والغابة وإحصاءاتها." },
  { key: "unit-converter", name: "محول الوحدات", description: "تحويل الوحدات العلمية للطلاب." },
  { key: "periodic-table", name: "الجدول الدوري", description: "الجدول الدوري التفاعلي وبيانات العناصر." },
] as const;
export type CatalogFeatureKey = (typeof FEATURE_FLAG_CATALOG)[number]["key"];
export function isCatalogFeatureKey(key: string): key is CatalogFeatureKey {
  return FEATURE_FLAG_CATALOG.some((feature) => feature.key === key);
}
