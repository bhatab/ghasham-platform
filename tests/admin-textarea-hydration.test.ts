import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = process.cwd();

function sourceFiles(dir: string): string[] {
  const full = join(root, dir);
  const out: string[] = [];

  for (const entry of readdirSync(full)) {
    const path = join(full, entry);
    const stat = statSync(path);

    if (stat.isDirectory()) {
      if (["node_modules", ".next", ".git"].includes(entry)) continue;
      out.push(...sourceFiles(path.slice(root.length + 1)));
    } else if (/\.(tsx|ts|jsx|js)$/.test(entry)) {
      out.push(path);
    }
  }

  return out;
}

test("admin lesson-question reply textarea hydrates with deterministic initial size", () => {
  const files = [...sourceFiles("app"), ...sourceFiles("components")];

  const matches = files
    .map((file) => ({ file, source: readFileSync(file, "utf8") }))
    .filter(({ source }) =>
      source.includes("answerLessonQuestion") &&
      source.includes('name="content"') &&
      source.includes("maxLength={2500}")
    );

  assert.ok(matches.length > 0, "expected to find the admin reply textarea");

  for (const { source } of matches) {
    assert.match(
      source,
      /style=\{\{\s*height:\s*"42px",\s*overflowY:\s*"hidden"\s*\}\}/,
      "reply textarea must render the same initial style during SSR and hydration",
    );
    assert.doesNotMatch(
      source,
      /suppressHydrationWarning/,
      "do not hide the hydration bug; keep the DOM deterministic instead",
    );
  }
});
