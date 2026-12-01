import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const qaScript = readFileSync(new URL("../scripts/qa.sh", import.meta.url), "utf8");

test("QA init and database smoke checks use Node's type stripping", () => {
  assert.match(qaScript, /node --experimental-strip-types \/app\/scripts\/qa\/seed\.mjs/u);
  assert.match(qaScript, /node --experimental-strip-types \/app\/scripts\/qa\/model-smoke\.mjs/u);
  assert.doesNotMatch(qaScript, /node --experimental-transform-types/u);
});

test("Node QA TypeScript loader can strip the PDF tracking helper without transforms", () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "ghasham-qa-ts-"));
  try {
    const fixture = path.join(directory, "check.mjs");
    const helperUrl = new URL("../lib/pdf-tracking.ts", import.meta.url).href;
    writeFileSync(fixture, `import { createPdfMetadataPatchStream } from ${JSON.stringify(helperUrl)};\nconst patch = createPdfMetadataPatchStream(2, Buffer.from('XY'));\npatch.on('data', (chunk) => console.log(chunk.toString()));\npatch.end(Buffer.from('abcdef'));\n`);
    const output = execFileSync(process.execPath, ["--experimental-strip-types", fixture], {
      encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    });
    assert.equal(output.trim(), "abXYef");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
