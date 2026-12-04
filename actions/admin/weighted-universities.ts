"use server";

import { revalidatePath } from "next/cache";
import { getAdminActor } from "@/lib/admin";
import { logEvent } from "@/lib/logger";
import prisma from "@/lib/prisma";
import { parseWeightedRuleWeights } from "@/lib/weighted-rule-validation";
import { detectWeightedUniversityLogoMime, WEIGHTED_UNIVERSITY_LOGO_MAX_BYTES } from "@/lib/weighted-university-logo";

const read = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();
const invalidate = () => { revalidatePath("/admin/weighted-universities"); revalidatePath("/tools/weighted-grade"); };

export async function saveWeightedUniversity(formData: FormData) {
  const actor = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!actor) return false;
  const id = read(formData, "id");
  const nameAr = read(formData, "nameAr");
  const nameEn = read(formData, "nameEn");
  if (!nameAr || !nameEn || nameAr.length > 120 || nameEn.length > 120) return false;
  const logoFile = formData.get("logoFile");
  let logo: { logoData: Uint8Array<ArrayBuffer>; logoMimeType: string } | null = null;
  if (logoFile instanceof File && logoFile.size > 0) {
    if (logoFile.size > WEIGHTED_UNIVERSITY_LOGO_MAX_BYTES) return false;
    const bytes = new Uint8Array(await logoFile.arrayBuffer());
    const mimeType = detectWeightedUniversityLogoMime(bytes);
    if (!mimeType || (logoFile.type && logoFile.type !== mimeType)) return false;
    logo = { logoData: bytes, logoMimeType: mimeType };
  }
  if (!id && !logo) return false;
  const data = { nameAr, nameEn, isActive: read(formData, "isActive") !== "false", ...(logo ?? {}) };
  const university = id ? await prisma.weightedUniversity.update({ where: { id }, data }) : await prisma.weightedUniversity.create({ data });
  await logEvent("ADMIN_WEIGHTED_UNIVERSITY_SAVED", { actorId: actor.user.id, universityId: university.id });
  invalidate();
  return true;
}

export async function saveWeightedUniversityRule(formData: FormData) {
  const actor = await getAdminActor({ permission: "SETTINGS_EDIT" });
  if (!actor) return false;
  const id = read(formData, "id");
  const universityId = read(formData, "universityId");
  const gender = read(formData, "gender");
  const track = read(formData, "track");
  const weights = parseWeightedRuleWeights({ highSchool: read(formData, "highSchool"), qudurat: read(formData, "qudurat"), tahsili: read(formData, "tahsili"), step: read(formData, "step") });
  if (!universityId || !weights || !["ALL", "MALE", "FEMALE"].includes(gender) || !["ALL", "SCIENCE", "GENERAL", "MEDICAL", "ENGINEERING"].includes(track)) return false;
  const { highSchool, qudurat, tahsili, step } = weights;
  const data = { highSchool, qudurat, tahsili, step, noteAr: read(formData, "noteAr").slice(0, 2000) || null, noteEn: read(formData, "noteEn").slice(0, 2000) || null };
  if (id) {
    const updated = await prisma.weightedUniversityRule.updateMany({ where: { id, universityId }, data: { ...data, gender, track } });
    if (!updated.count) return false;
  }
  else await prisma.weightedUniversityRule.upsert({ where: { universityId_gender_track: { universityId, gender, track } }, create: { universityId, gender, track, ...data }, update: data });
  await logEvent("ADMIN_WEIGHTED_UNIVERSITY_RULE_SAVED", { actorId: actor.user.id, universityId, ruleId: id || null, gender, track });
  invalidate();
  return true;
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
