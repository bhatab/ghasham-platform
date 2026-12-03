"use server";

import { revalidatePath } from "next/cache";
import { getAdminActor } from "@/lib/admin";
import { logEvent } from "@/lib/logger";
import prisma from "@/lib/prisma";
import { detectWeightedUniversityLogoMime, WEIGHTED_UNIVERSITY_LOGO_MAX_BYTES } from "@/lib/weighted-university-logo";

const read = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();
const asWeight = (formData: FormData, key: string) => Number(read(formData, key));
const invalidate = () => { revalidatePath("/admin/weighted-universities"); revalidatePath("/tools/weighted-grade"); };

export async function saveWeightedUniversity(formData: FormData) {
  const actor = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!actor) return;
  const id = read(formData, "id");
  const nameAr = read(formData, "nameAr");
  const nameEn = read(formData, "nameEn");
  const academicYear = read(formData, "academicYear");
  const sourceUrl = read(formData, "sourceUrl");
  if (!nameAr || !nameEn || !academicYear || nameAr.length > 120 || nameEn.length > 120 || academicYear.length > 40) return;
  try {
    const source = new URL(sourceUrl);
    if (source.protocol !== "https:" || !source.hostname.endsWith(".edu.sa")) return;
  } catch { return; }
  const logoFile = formData.get("logoFile");
  let logo: { logoData: Uint8Array<ArrayBuffer>; logoMimeType: string } | null = null;
  if (logoFile instanceof File && logoFile.size > 0) {
    if (logoFile.size > WEIGHTED_UNIVERSITY_LOGO_MAX_BYTES) return;
    const bytes = new Uint8Array(await logoFile.arrayBuffer());
    const mimeType = detectWeightedUniversityLogoMime(bytes);
    if (!mimeType || (logoFile.type && logoFile.type !== mimeType)) return;
    logo = { logoData: bytes, logoMimeType: mimeType };
  }
  if (!id && !logo) return;
  const data = { nameAr, nameEn, academicYear, sourceUrl, isActive: read(formData, "isActive") !== "false", ...(logo ?? {}) };
  const university = id ? await prisma.weightedUniversity.update({ where: { id }, data }) : await prisma.weightedUniversity.create({ data });
  await logEvent("ADMIN_WEIGHTED_UNIVERSITY_SAVED", { actorId: actor.user.id, universityId: university.id });
  invalidate();
}

export async function saveWeightedUniversityRule(formData: FormData) {
  const actor = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!actor) return;
  const id = read(formData, "id");
  const universityId = read(formData, "universityId");
  const gender = read(formData, "gender");
  const track = read(formData, "track");
  const highSchool = asWeight(formData, "highSchool");
  const qudurat = asWeight(formData, "qudurat");
  const tahsili = asWeight(formData, "tahsili");
  const step = asWeight(formData, "step");
  if (!universityId || !["ALL", "MALE", "FEMALE"].includes(gender) || !["ALL", "SCIENCE", "GENERAL", "MEDICAL", "ENGINEERING"].includes(track)) return;
  const weights = [highSchool, qudurat, tahsili, step];
  if (weights.some((value) => !Number.isFinite(value) || value < 0 || value > 100) || Math.abs(weights.reduce((a, b) => a + b, 0) - 100) > 0.01) return;
  const data = { highSchool, qudurat, tahsili, step, noteAr: read(formData, "noteAr").slice(0, 2000) || null, noteEn: read(formData, "noteEn").slice(0, 2000) || null };
  if (id) await prisma.weightedUniversityRule.update({ where: { id }, data: { ...data, gender, track } });
  else await prisma.weightedUniversityRule.upsert({ where: { universityId_gender_track: { universityId, gender, track } }, create: { universityId, gender, track, ...data }, update: data });
  await logEvent("ADMIN_WEIGHTED_UNIVERSITY_RULE_SAVED", { actorId: actor.user.id, universityId, ruleId: id || null, gender, track });
  invalidate();
}

export async function deleteWeightedUniversityRule(formData: FormData) {
  const actor = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!actor) return;
  const id = read(formData, "id");
  if (!id) return;
  await prisma.weightedUniversityRule.delete({ where: { id } });
  await logEvent("ADMIN_WEIGHTED_UNIVERSITY_RULE_DELETED", { actorId: actor.user.id, ruleId: id });
  invalidate();
}
