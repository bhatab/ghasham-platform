const ENGLISH_TERMS = [
  "fuck", "fucking", "fucked", "motherfucker", "shit", "bullshit", "bitch", "bastard", "asshole", "arsehole", "dick", "piss off", "cunt", "nigger", "faggot", "retard", "dumbass", "idiot", "moron", "stupid",
];
const ARABIC_TERMS = [
  "كس", "كسم", "كس امك", "قحبة", "شرموط", "شرموطة", "متناك", "منيوك", "طيز", "زب", "زبي", "ابن الكلب", "ابن القحبة", "يلعن", "لعنة الله عليك",
];

function normalizeForModeration(value: string) {
  const arabicDigits: Record<string, string> = { "2": "ء", "3": "ع", "5": "خ", "6": "ط", "7": "ح", "8": "غ", "9": "ص" };
  return value.normalize("NFKC")
    .toLocaleLowerCase("und")
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/([\p{Script=Arabic}])([2356789])(?=[\p{Script=Arabic}])/gu, (_, letter: string, digit: string) => letter + arabicDigits[digit])
    .replace(/(?<=[\p{Script=Arabic}])([2356789])(?=[\p{Script=Arabic}]|\b)/gu, (digit) => arabicDigits[digit])
    .replace(/([2356789])(?=[\p{Script=Arabic}])/gu, (digit) => arabicDigits[digit])
    .replace(/[0]/g, "o").replace(/[1!]/g, "i").replace(/[3]/g, "e").replace(/[4@]/g, "a").replace(/[5$]/g, "s").replace(/[7]/g, "h").replace(/[8]/g, "b")
    .replace(/[^\p{Script=Arabic}\p{Script=Latin}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ").trim();
}

export function containsLessonProfanity(value: string) {
  const normalized = normalizeForModeration(value);
  if (!normalized) return false;
  const compact = normalized.replace(/\s+/g, "");
  const joinedLetters: string[] = [];
  let currentRun = "";
  for (const token of normalized.split(/\s+/)) {
    if (Array.from(token).length === 1 && /[\p{Script=Arabic}\p{Script=Latin}]/u.test(token)) currentRun += token;
    else {
      if (currentRun.length > 1) joinedLetters.push(currentRun);
      currentRun = "";
    }
  }
  if (currentRun.length > 1) joinedLetters.push(currentRun);
  return [...ENGLISH_TERMS, ...ARABIC_TERMS].some((term) => {
    const needle = normalizeForModeration(term);
    if (!needle) return false;
    if ((` ${normalized} `).includes(` ${needle} `)) return true;
    const compactNeedle = needle.replace(/\s+/g, "");
    if (Array.from(compactNeedle).length >= 4 && compact.includes(compactNeedle)) return true;
    return joinedLetters.some((run) => run.includes(compactNeedle));
  });
}
