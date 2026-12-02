import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("tools dashboard exposes course tools and free content without noisy card descriptions", () => {
  for (const path of [
    "app/(site)/tools/page.tsx",
    "app/(site)/tools/question-search/page.tsx",
    "app/(site)/tools/explanations/page.tsx",
    "app/(site)/tools/ai/page.tsx",
    "app/(site)/tools/weighted-grade/page.tsx",
  ]) assert.equal(existsSync(join(root, path)), true, path);
  const dashboard = read("app/(site)/tools/page.tsx");
  assert.match(dashboard, /\/tools\/question-search/);
  assert.match(dashboard, /\/tools\/explanations/);
  assert.match(dashboard, /\/tools\/ai/);
  assert.match(dashboard, /\/tools\/weighted-grade/);
  assert.match(dashboard, /"\/free-content"/);
  assert.match(dashboard, /key === "freeContent"/);
  assert.doesNotMatch(dashboard, /cardDescription/);
  assert.match(dashboard, /assistantName/);
  const header = read("components/header.tsx");
  assert.match(header, /tools: "\/tools"/);
  assert.match(header, /const toolsActive = pathname === futureLinks\.tools/);
  assert.match(header, /desktopNavClass\(toolsActive\)/);
  assert.match(header, /<OfflineAwareLink href=\{futureLinks\.tools\}[\s\S]*?<Wrench className="size-5"/);
  assert.doesNotMatch(dashboard, / — \$\{assistantName\}/);
});

test("question search is bounded math-aware and exports with a local brand mark", () => {
  const search = read("lib/tools/question-search.ts");
  const card = read("components/tools/QuestionSearchCard.tsx");
  const modal = read("components/tests/QuestionExplanationModal.tsx");
  assert.match(search, /normalizeQuestionSearchText/);
  assert.match(search, /ARABIC_DIGITS/);
  assert.match(search, /digitVariants/);
  assert.match(search, /strictTokens/);
  assert.match(search, /take: 120/);
  assert.match(search, /slice\(0, 10\)/);
  assert.match(card, /QuestionExplanationModal/);
  assert.match(card, /html2canvas/);
  assert.match(card, /ExportBrandHeader/);
  assert.doesNotMatch(card, /logo-Chx_waP3\.avif/);
  assert.match(read("features/test-prep/components/runner/HandwritingBoard.tsx"), /ExportBrandHeader/);
  assert.match(modal, /<Dialog open=\{open\} onOpenChange=\{onOpenChange\}/);
  assert.doesNotMatch(modal, /createPortal|z-\[260\]/);
});

test("tools AI is image-limited strictly scoped and lesson player contains no AI", () => {
  const route = read("app/api/tools/ai/route.ts");
  const rates = read("lib/ratelimit.ts");
  const player = read("components/lessons/LessonPlayerPanel.tsx");
  assert.match(route, /MAX_IMAGE_BYTES = 1_250_000/);
  assert.match(route, /IMAGE_TYPES/);
  assert.match(route, /detail: "low"/);
  assert.match(route, /toolsAiDailyRateLimit/);
  const profile = read("lib/ai/profiles/study-assistant.ts");
  assert.match(route, /buildStudyAssistantSystemPrompt/);
  assert.match(profile, /Help only with mathematics, physics, chemistry, biology/);
  assert.match(rates, /AI_TOOLS_PER_DAY/);
  assert.doesNotMatch(player, /LessonAiDrawer/);
  assert.doesNotMatch(player, /lessonAiAssistantName/);
  assert.equal(existsSync(join(root, "components/tools/LessonAiDrawer.tsx")), false);
});

test("weighted grade calculator only warns when total percentages are invalid", () => {
  const source = read("components/tools/WeightedGradeCalculator.tsx");
  assert.match(source, /highSchool: 30/);
  assert.match(source, /qudurat: 30/);
  assert.match(source, /tahsili: 40/);
  assert.match(source, /step: 10/);
  assert.match(source, /setWeights/);
  assert.match(source, /totalWeight !== 100/);
  assert.match(source, /invalidWeights/);
  assert.match(source, /t\("note"\)/);
  assert.doesNotMatch(source, /stepDescription/);
});

test("lesson questions are sanitized and rate limited and completion is optimistic", () => {
  const actions = read("actions/lessons.ts");
  const questionText = read("lib/lesson-question-text.ts");
  const completion = read("components/lessons/LessonCompletionButton.tsx");
  assert.match(actions, /lessonQuestionRateLimit/);
  assert.match(actions, /validateLessonQuestionText/);
  assert.match(actions, /recentDuplicate/);
  assert.match(questionText, /URL_OR_CODE/);
  assert.match(questionText, /Script=Arabic/);
  assert.match(questionText, /Script=Latin/);
  assert.match(completion, /setValue\(next\)/);
  assert.doesNotMatch(completion, /BrandLoader/);
  assert.match(completion, /ghasham:lesson-completion/);
});

test("requested loading and mock-history cleanup stays stable", () => {
  assert.match(read("components/books/DownloadBookButton.tsx"), /<BookOpen/);
  assert.match(read("components/tests/PaperDownloadTab.tsx"), /StableButtonContent/);
  assert.match(read("features/test-prep/components/runner/TrainingFinishReview.tsx"), /StableButtonContent/);
  const history = read("components/tests/TrainingTestsHistory.tsx");
  assert.doesNotMatch(history, /holdHint/);
  assert.match(history, /const parts = isMock[\s\S]*progressOrResult\(test\)[\s\S]*dateFormatter\.format/);
});
