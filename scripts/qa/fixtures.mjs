import { randomBytes, randomInt } from "node:crypto";

export const sampleFirst = ["Ahmed", "Sara", "Noura", "Omar", "Fahad", "Huda", "Lama", "Ali", "Maha", "Ziyad"];
export const sampleLast = ["Alqahtani", "Alharbi", "Alghamdi", "Alotaibi", "Alshehri", "Alzahrani"];
export const subjects = [
  ["math", "الرياضيات"],
  ["physics", "الفيزياء"],
  ["chemistry", "الكيمياء"],
  ["biology", "الأحياء"],
];
export const choice = (items) => items[randomInt(items.length)];
export const qaId = () => randomBytes(4).toString("hex").toUpperCase();

// Real account/registration handlers expect valid Saudi mobile prefixes.
export const samplePhone = (taken) => {
  for (let n = 0; n < 2000; n++) {
    const phone = `+966${choice(["50", "53", "54", "55", "56", "57", "58", "59"])}${String(randomInt(10_000_000)).padStart(7, "0")}`;
    if (!taken.has(phone)) { taken.add(phone); return phone; }
  }
  throw new Error("Unable to allocate unique QA phone");
};

// Matches lib/course-code.ts and actions/admin/courses/write.ts exactly.
// A = Tahsili, E = SAAT; E = early, N = regular; four-digit year.
export const courseShortCode = (used, { tahsiliOnly = false } = {}) => {
  for (let attempt = 0; attempt < 2000; attempt++) {
    const exam = tahsiliOnly ? "A" : choice(["A", "E"]);
    const value = `${exam}${choice(["E", "N"])}${randomInt(tahsiliOnly ? new Date().getFullYear() : 2026, tahsiliOnly ? new Date().getFullYear() + 4 : 2090)}`;
    if (!used.has(value)) { used.add(value); return value; }
  }
  throw new Error("Unable to allocate a unique canonical course code");
};

export function buildQuestion(n, lessonNumber) {
  const a = randomInt(3, 75);
  const b = randomInt(3, 65);
  const multiply = n % 3 === 0;
  const answer = multiply ? a * b : a + b;
  const options = [answer, answer + 1, answer + 3, Math.max(0, answer - 2)];
  const correctOption = randomInt(4);
  const arranged = options.map((_, i) => String(options[(i - correctOption + 4) % 4]));
  return {
    prompt: multiply
      ? `[QA] الدرس ${lessonNumber}: احسب ${a} × ${b}`
      : `[QA] الدرس ${lessonNumber}: احسب ${a} + ${b}`,
    optionA: arranged[0], optionB: arranged[1], optionC: arranged[2], optionD: arranged[3],
    correctOption,
    difficulty: choice(["easy", "medium", "hard"]),
    sortOrder: n * 10,
  };
}

// The data model stores YouTube IDs, not uploaded videos. Override these test
// references with your own real educational IDs via GHASHAM_QA_VIDEO_IDS.
export const demoVideoIds = ["jNQXAC9IVRw", "M7lc1UVf-VE", "aqz-KE-bpKQ"];
export function videoIds(input = "") {
  const ids = input ? input.split(",").map((id) => id.trim()) : demoVideoIds;
  if (ids.length === 0 || ids.length > 30 || ids.some((id) => !/^[A-Za-z0-9_-]{11}$/.test(id))) {
    throw new Error("GHASHAM_QA_VIDEO_IDS must contain 1–30 comma-separated 11-character YouTube IDs");
  }
  return ids;
}

/** Subject-specific question templates, with one verifiable correct option. */
export function buildSubjectQuestion(subject, n, lessonNumber) {
  if (subject === "math") return buildQuestion(n, lessonNumber);
  let prompt, answer, distractors;
  if (subject === "physics") {
    const speed = randomInt(4, 27), time = randomInt(2, 11);
    answer = `${speed} م/ث`;
    prompt = `[QA] الفيزياء - الدرس ${lessonNumber}: جسم قطع ${speed * time} مترًا خلال ${time} ثوانٍ، ما سرعته المتوسطة؟`;
    distractors = [`${speed + 1} م/ث`, `${speed + 3} م/ث`, `${speed + 5} م/ث`];
  } else if (subject === "chemistry") {
    const elements = [["الهيدروجين", "H", "He", "O", "N"], ["الأكسجين", "O", "C", "H", "Na"], ["الكربون", "C", "Ca", "Co", "O"], ["الصوديوم", "Na", "N", "Ne", "Ni"]];
    const [label, right, ...wrong] = choice(elements);
    answer = right; distractors = wrong;
    prompt = `[QA] الكيمياء - الدرس ${lessonNumber}: ما الرمز الكيميائي لعنصر ${label}؟`;
  } else if (subject === "biology") {
    const facts = [
      ["أي عضية مسؤولة عن إنتاج معظم ATP في الخلية؟", "الميتوكوندريا", "النواة", "الجدار الخلوي", "الريبوسوم"],
      ["أين تُخزن المعلومات الوراثية في الخلية حقيقية النواة؟", "النواة", "الغشاء البلازمي", "السيتوبلازم", "الليسوسوم"],
      ["ما الوظيفة الأساسية لكريات الدم الحمراء؟", "نقل الأكسجين", "إنتاج الأجسام المضادة", "هضم البروتين", "تخزين الكالسيوم"],
    ];
    const [question, right, ...wrong] = choice(facts);
    answer = right; distractors = wrong;
    prompt = `[QA] الأحياء - الدرس ${lessonNumber}: ${question}`;
  } else {
    throw new Error(`Unknown subject ${subject}`);
  }
  const correctOption = randomInt(4);
  const options = [...distractors];
  options.splice(correctOption, 0, answer);
  return {
    prompt, optionA: options[0], optionB: options[1], optionC: options[2], optionD: options[3],
    correctOption, difficulty: choice(["easy", "medium", "hard"]), sortOrder: n * 10,
  };
}
