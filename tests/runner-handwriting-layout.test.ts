import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

test("training test runner uses the available screen width again", () => {
  const runner = source("components/tests/TrainingTestRunner.tsx");
  assert.doesNotMatch(runner, /max-w-\[1500px\]/);
  assert.match(runner, /grid w-full gap-5/);
  assert.match(runner, /flex h-16 w-full items-center/);
});

test("handwriting notes are movable resizable color canvas with quiet autosave and per-question scratch storage", () => {
  const board = source("features/test-prep/components/runner/HandwritingBoard.tsx");
  const notes = source("app/api/tests/training/[testId]/notes/route.ts");
  const scratch = source("lib/training-note-scratch.ts");
  assert.match(board, /<canvas/);
  assert.match(board, /onPointerDown=\{beginStroke\}/);
  assert.match(board, /onPointerMove=\{extendStroke\}/);
  assert.match(board, /touch-none/);
  assert.match(board, /aspectRatio: "1 \/ 1"/);
  assert.match(board, /startMove/);
  assert.match(board, /startResize/);
  assert.match(board, /PEN_COLORS/);
  assert.match(board, /setTimeout\(\(\) => void save\(\), 900\)/);
  assert.match(board, /retryTimerRef/);
  assert.doesNotMatch(board, /toast\.error\(t\("notesSaveError"\)\)/);
  assert.match(board, /questionId/);
  assert.match(notes, /trainingTestQuestion\.findFirst/);
  assert.match(notes, /questionAccess\(testId, parsed\.data\.questionId, user\.id\)/);
  assert.match(notes, /saveTrainingQuestionScratch/);
  assert.doesNotMatch(notes, /lastActivityAt: new Date\(\)/);
  assert.match(scratch, /TRAINING_NOTE_TTL_SECONDS = 30 \* 24 \* 60 \* 60/);
  assert.match(scratch, /deflateRawSync/);
  assert.match(board, /CompactBoardPayload/);
});

test("notes download captures the real test typography LaTeX options image and handwriting", () => {
  const board = source("features/test-prep/components/runner/HandwritingBoard.tsx");
  const tools = source("features/test-prep/components/runner/TrainingToolsPanel.tsx");
  assert.match(board, /import LatexText from "@\/components\/math\/LatexText"/);
  assert.match(board, /html2canvas-pro/);
  assert.match(board, /data-handwriting-export/);
  assert.match(board, /style=\{\{ fontFamily: "inherit" \}\}/);
  assert.match(board, /<LatexText text=\{questionPrompt\}/);
  assert.match(board, /<LatexText text=\{option\}/);
  assert.match(board, /questionImageUrl/);
  assert.match(board, /grid-cols-\[minmax\(0,1fr\)_220px\]/);
  assert.match(board, /ghasham-notes-question-/);
  assert.match(tools, /questionImageUrl=\{question\?\.imageUrl \?\? null\}/);
  assert.doesNotMatch(board, /cleanExportText/);
  assert.doesNotMatch(board, /drawWrappedText/);
});

test("AI tutor uses neutral tool icon compact growing composer typing replies and a real sliding drawer", () => {
  const tools = source("features/test-prep/components/runner/TrainingToolsPanel.tsx");
  assert.match(tools, /HandwritingBoard/);
  assert.match(tools, /min-w-10 items-center justify-center/);
  assert.match(tools, /sm:px-3/);
  assert.match(tools, /<AiAssistantButton/);
  assert.match(source("components/ai/AiAssistantButton.tsx"), /<Bot className="size-4 shrink-0"/);
  assert.doesNotMatch(tools, /grid size-6 place-items-center rounded-lg bg-muted/);
  assert.match(tools, /TypingSafeAiMessage/);
  assert.match(tools, /transition-transform duration-300/);
  assert.match(tools, /coachOpen \? "translate-x-0" : coachSide === "right" \? "translate-x-full" : "-translate-x-full"/);
  assert.match(tools, /w-full max-w-\[430px\]/);
  assert.match(tools, /rows=\{1\}/);
  assert.match(tools, /Math\.min\(event\.currentTarget\.scrollHeight, 96\)/);
  assert.doesNotMatch(tools, /rtl:rotate-180/);
  assert.doesNotMatch(tools, /coachSubtitle/);
  assert.doesNotMatch(tools, /coachGuardrail/);
  assert.doesNotMatch(tools, /coachShortHint/);
});

test("runner keeps action buttons on the physical left and question number alone on the right", () => {
  const runner = source("components/tests/TrainingTestRunner.tsx");
  assert.match(runner, /style=\{\{ direction: "ltr" \}\}/);
  const toolsAt = runner.indexOf("<TrainingToolsPanel");
  const flagAt = runner.indexOf("onClick={toggleFlag}", toolsAt);
  const numberAt = runner.indexOf('className="shrink-0 text-xs font-black text-muted-foreground', flagAt);
  assert.ok(toolsAt >= 0 && flagAt > toolsAt && numberAt > flagAt);
  assert.match(runner, /flex min-w-0 flex-wrap items-center justify-end gap-2/);
});
