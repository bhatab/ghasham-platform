export type AudiencePrice = { audienceCourseId: string; priceHalalas: number; compareAtHalalas: number | null };

/** A student gets the lowest configured price among courses they currently own. */
export function resolveStorePrice<T extends { courseId: string; priceHalalas: number; compareAtHalalas: number | null; existingStudentPriceHalalas?: number | null; audiencePrices?: AudiencePrice[] }>(
  product: T,
  activeCourseIds: Iterable<string>,
) {
  const active = new Set(activeCourseIds);
  const matches = (product.audiencePrices ?? []).filter((tier) => tier.audienceCourseId !== product.courseId && active.has(tier.audienceCourseId));
  if (matches.length) {
    const selected = matches.reduce((best, current) => current.priceHalalas < best.priceHalalas ? current : best);
    return { priceHalalas: selected.priceHalalas, compareAtHalalas: selected.compareAtHalalas };
  }
  if (active.size && product.existingStudentPriceHalalas !== undefined && product.existingStudentPriceHalalas !== null) {
    return { priceHalalas: product.existingStudentPriceHalalas, compareAtHalalas: product.compareAtHalalas };
  }
  return { priceHalalas: product.priceHalalas, compareAtHalalas: product.compareAtHalalas };
}
