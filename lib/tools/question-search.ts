import "server-only";

import prisma from "@/lib/prisma";

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function latinDigit(char: string) {
  const arabic = ARABIC_DIGITS.indexOf(char);
  if (arabic >= 0) return String(arabic);
  const persian = PERSIAN_DIGITS.indexOf(char);
  return persian >= 0 ? String(persian) : char;
}

function simplifyLatex(value: string) {
  let text = value;
  for (let i = 0; i < 3; i += 1) {
    text = text.replace(/\\(?:dfrac|tfrac|frac)\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, "($1)/($2)");
    text = text.replace(/\\sqrt(?:\[[^\]]+\])?\s*\{([^{}]+)\}/g, "sqrt($1)");
  }
  return text
    .replace(/\\begin\s*\{[^}]+\}|\\end\s*\{[^}]+\}/g, " ")
    .replace(/\\(?:left|right|mathrm|mathbf|textbf|textit|text|operatorname|displaystyle|qquad|quad)\b/g, " ")
    .replace(/\\[,;!: ]/g, " ")
    .replace(/\\(?:overline|underline|vec|hat|bar)\s*\{([^{}]+)\}/g, "$1")
    .replace(/\\(sin|cos|tan|cot|sec|csc|log|ln|sqrt)\b/g, "$1")
    .replace(/\\(?:pi|theta|alpha|beta|gamma|delta|lambda|mu|sigma|omega)\b/g, (match) => ` ${match.slice(1)} `)
    .replace(/\\cdot|\\times/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\pm/g, "+-")
    .replace(/\\leq?/g, "<=")
    .replace(/\\geq?/g, ">=")
    .replace(/\\neq/g, "!=");
}

export function normalizeQuestionSearchText(value: string) {
  return simplifyLatex(value.normalize("NFKC"))
    .split("").map(latinDigit).join("")
    .toLowerCase()
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[ـًٌٍَُِّْ]/g, "")
    .replace(/[×✕⋅·]/g, "*")
    .replace(/[÷]/g, "/")
    .replace(/[−–—]/g, "-")
    .replace(/[√]/g, " sqrt ")
    .replace(/[²]/g, "^2")
    .replace(/[³]/g, "^3")
    .replace(/لوغاريتم|لوغ/g, " log ")
    .replace(/جا(?=\s|\()/g, " sin ")
    .replace(/جتا(?=\s|\()/g, " cos ")
    .replace(/ظا(?=\s|\()/g, " tan ")
    .replace(/\^\s*\{\s*([^{}]+)\s*\}/g, "^$1")
    .replace(/_\s*\{\s*([^{}]+)\s*\}/g, "_$1")
    .replace(/[{}\[\]$]/g, " ")
    .replace(/[^\p{L}\p{N}+\-*/^_=<>.!()]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function searchTokens(normalized: string) {
  const chunks = normalized.match(/[\p{L}]{2,}|\d+(?:\.\d+)?|(?:sin|cos|tan|log|ln|sqrt)/gu) ?? [];
  const tokens = chunks.filter((token) => /^\d/.test(token) || token.length >= 3 || /^(?:sin|cos|tan|log|ln|sqrt)$/.test(token));
  return Array.from(new Set(tokens)).sort((a, b) => b.length - a.length).slice(0, 8);
}

function digitVariants(token: string) {
  if (!/^\d+(?:\.\d+)?$/.test(token)) return [token];
  const arabic = token.replace(/\d/g, (digit) => ARABIC_DIGITS[Number(digit)] ?? digit);
  const persian = token.replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
  return Array.from(new Set([token, arabic, persian]));
}

function databaseSearchTokens(rawQuery: string, normalizedQuery: string) {
  const rawWords = rawQuery.normalize("NFKC")
    .split("").map(latinDigit).join("")
    .match(/[\p{L}]{3,}|\d+(?:\.\d+)?/gu) ?? [];
  return Array.from(new Set([...rawWords, ...searchTokens(normalizedQuery)]))
    .sort((a, b) => b.length - a.length)
    .slice(0, 6);
}

function trigrams(value: string) {
  const compact = value.replace(/\s+/g, " ").trim();
  if (compact.length < 3) return new Set(compact ? [compact] : []);
  const set = new Set<string>();
  for (let index = 0; index <= compact.length - 3; index += 1) set.add(compact.slice(index, index + 3));
  return set;
}

function diceSimilarity(a: string, b: string) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const left = trigrams(a);
  const right = trigrams(b);
  if (!left.size || !right.size) return 0;
  let common = 0;
  for (const item of left) if (right.has(item)) common += 1;
  return (2 * common) / (left.size + right.size);
}

function tokenCoverage(queryTokens: string[], candidate: string) {
  if (!queryTokens.length) return 0;
  const hits = queryTokens.filter((token) => candidate.includes(token)).length;
  return hits / queryTokens.length;
}

export type QuestionSearchResult = {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctOption: number;
  subject: "math" | "physics" | "chemistry" | "biology";
  curriculumName: string;
  sectionTitle: string;
  lessonTitle: string;
  imageUrl: string | null;
  hasExplanation: boolean;
  score: number;
  bestMatch: boolean;
};

export async function searchCourseQuestions(courseId: string, rawQuery: string): Promise<QuestionSearchResult[]> {
  const normalizedQuery = normalizeQuestionSearchText(rawQuery).slice(0, 600);
  if (!normalizedQuery) return [];
  const tokens = searchTokens(normalizedQuery);
  const lexicalTokens = databaseSearchTokens(rawQuery, normalizedQuery);

  const baseWhere = {
    isActive: true,
    lesson: {
      section: {
        curriculum: {
          courseId,
          isVisible: true,
          hasLessons: true,
          hasOnlineTests: true,
        },
      },
    },
  } as const;

  const select = {
    id: true,
    prompt: true,
    optionA: true,
    optionB: true,
    optionC: true,
    optionD: true,
    correctOption: true,
    imageMimeType: true,
    updatedAt: true,
    explanationVideos: {
      where: { instructor: { isActive: true } },
      take: 1,
      select: { id: true },
    },
    lesson: {
      select: {
        title: true,
        section: {
          select: {
            title: true,
            curriculum: { select: { name: true, subject: true } },
          },
        },
      },
    },
  } as const;

  const fieldContains = (token: string) => digitVariants(token).flatMap((variant) => [
    { prompt: { contains: variant } },
    { optionA: { contains: variant } },
    { optionB: { contains: variant } },
    { optionC: { contains: variant } },
    { optionD: { contains: variant } },
  ]);

  // Start with an AND query across the most informative tokens. This is especially
  // useful for equations: "2 + 5 = 7" should not be reduced to a random sample of
  // every question containing the digit 2.
  const strictTokens = lexicalTokens.slice(0, 4);
  let candidates = strictTokens.length
    ? await prisma.practiceQuestion.findMany({
        where: {
          ...baseWhere,
          AND: strictTokens.map((token) => ({ OR: fieldContains(token) })),
        },
        orderBy: { updatedAt: "desc" },
        take: 120,
        select,
      })
    : [];

  // If strict matching is too narrow, broaden to any useful token, still bounded.
  if (candidates.length < 12 && lexicalTokens.length) {
    const broad = await prisma.practiceQuestion.findMany({
      where: { ...baseWhere, OR: lexicalTokens.flatMap(fieldContains) },
      orderBy: { updatedAt: "desc" },
      take: 140,
      select,
    });
    const seen = new Set(candidates.map((question) => question.id));
    candidates = [...candidates, ...broad.filter((question) => !seen.has(question.id))];
  }

  // Last bounded fallback for very short symbol-only queries.
  if (candidates.length < 8) {
    const fallback = await prisma.practiceQuestion.findMany({
      where: baseWhere,
      orderBy: { updatedAt: "desc" },
      take: 200,
      select,
    });
    const seen = new Set(candidates.map((question) => question.id));
    candidates = [...candidates, ...fallback.filter((question) => !seen.has(question.id))];
  }

  const scored = candidates.map((question) => {
    const normalizedPrompt = normalizeQuestionSearchText(question.prompt);
    const normalizedAll = normalizeQuestionSearchText(`${question.prompt} ${question.optionA} ${question.optionB} ${question.optionC} ${question.optionD}`);
    const exact = normalizedPrompt === normalizedQuery;
    const containment = normalizedPrompt.includes(normalizedQuery) || normalizedQuery.includes(normalizedPrompt);
    const dice = diceSimilarity(normalizedQuery, normalizedPrompt);
    const coverage = tokenCoverage(tokens, normalizedAll);
    const score = exact ? 1 : Math.min(0.99, dice * 0.64 + coverage * 0.28 + (containment ? 0.08 : 0));
    return { question, score, exact };
  })
    .filter(({ score }) => score >= 0.12)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  const bestScore = scored[0]?.score ?? 0;
  return scored.map(({ question, score, exact }, index) => ({
    id: question.id,
    prompt: question.prompt,
    options: [question.optionA, question.optionB, question.optionC, question.optionD],
    correctOption: question.correctOption,
    subject: question.lesson.section.curriculum.subject,
    curriculumName: question.lesson.section.curriculum.name,
    sectionTitle: question.lesson.section.title,
    lessonTitle: question.lesson.title,
    imageUrl: question.imageMimeType ? `/api/tools/questions/${encodeURIComponent(question.id)}/image` : null,
    hasExplanation: question.explanationVideos.length > 0,
    score,
    bestMatch: index === 0 && (exact || bestScore >= 0.88),
  }));
}
