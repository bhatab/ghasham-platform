import { parseCourseShortCode } from "./course-code.ts";

export function storeCheckoutReturn(value: string | undefined): string | null {
  if (!value || !/^\/store\/[A-Za-z]{2}\d{4}\/checkout$/.test(value)) return null;
  const code = value.split("/")[2];
  return code && parseCourseShortCode(code) ? `/store/${code.toUpperCase()}/checkout` : null;
}
