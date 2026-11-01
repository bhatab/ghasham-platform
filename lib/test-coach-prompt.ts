import "server-only";

// Kept as a small compatibility surface for any older imports. The real policy
// now lives in the reusable AI profile below so future AI surfaces can have
// their own isolated instructions without copying provider/security code.
export {
  buildTahsiliCoachMessages,
  detectCoachLanguage,
  isSkillsCurriculumName,
  normalizeStudentGender,
  safeTahsiliFallback,
  validateTahsiliCoachOutput,
} from "@/lib/ai/profiles/tahsili-test-coach";
