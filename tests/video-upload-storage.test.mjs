import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { videoUploadStorageErrorResponse, withVideoUploadStorageErrors } from "../lib/video-upload-storage-error.ts";

const repository = fileURLToPath(new URL("..", import.meta.url));
const prepare = path.join(repository, "docker/prepare-video-upload-storage.sh");
const identity = (option) => spawnSync("id", [option], { encoding: "utf8" }).stdout.trim();

test("video storage preparation survives restart and repairs private permissions without deleting uploads", () => {
  const temporary = mkdtempSync(path.join(tmpdir(), "ghasham-video-storage-"));
  const directory = path.join(temporary, "video-uploads");
  const owner = identity("-un");
  const group = identity("-gn");
  const run = () => spawnSync("bash", [prepare, directory, owner, group], { encoding: "utf8" });
  try {
    assert.equal(run().status, 0);
    const upload = path.join(directory, "upload-id");
    mkdirSync(upload);
    const manifest = path.join(upload, "manifest.json");
    const partial = path.join(upload, "source.part");
    writeFileSync(manifest, '{"offset":4}');
    writeFileSync(partial, "data");
    chmodSync(directory, 0o755);
    chmodSync(upload, 0o755);
    chmodSync(manifest, 0o644);
    assert.equal(run().status, 0);
    assert.equal(statSync(directory).mode & 0o777, 0o700);
    assert.equal(statSync(upload).mode & 0o777, 0o700);
    assert.equal(statSync(manifest).mode & 0o777, 0o600);
    assert.equal(readFileSync(manifest, "utf8"), '{"offset":4}');
    assert.equal(readFileSync(partial, "utf8"), "data");
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
});

test("unrepairable mount fails startup with a path-specific diagnostic", () => {
  const temporary = mkdtempSync(path.join(tmpdir(), "ghasham-video-storage-"));
  const directory = path.join(temporary, "video-uploads");
  const fakeBin = path.join(temporary, "bin");
  try {
    mkdirSync(fakeBin);
    const fakeChown = path.join(fakeBin, "chown");
    writeFileSync(fakeChown, "#!/bin/sh\nexit 1\n", { mode: 0o700 });
    const result = spawnSync("bash", [prepare, directory, identity("-un"), identity("-gn")], {
      encoding: "utf8",
      env: { ...process.env, PATH: `${fakeBin}:${process.env.PATH}` },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Video upload storage at /);
    assert.ok(result.stderr.includes(directory));
    assert.match(result.stderr, /ownership and permissions/);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
});

test("storage failures have stable public responses without internal paths", async () => {
  const previousLog = console.error;
  console.error = () => {};
  try {
    for (const [code, status] of [["EACCES", 503], ["EROFS", 503], ["ENOSPC", 507]]) {
      const failure = Object.assign(new Error("/data/video-uploads/source.part"), { code });
      const response = videoUploadStorageErrorResponse(failure);
      assert.equal(response?.status, status);
      assert.deepEqual(await response.json(), { error: "UPLOAD_STORAGE_UNAVAILABLE" });
    }
    assert.equal(videoUploadStorageErrorResponse(new Error("INVALID_VIDEO")), null);
    const wrapped = withVideoUploadStorageErrors(async () => { throw Object.assign(new Error("private path"), { code: "EACCES" }); });
    assert.equal((await wrapped()).status, 503);
  } finally {
    console.error = previousLog;
  }
});

test("upload routes consistently translate storage failures while preserving size and checksum guards", () => {
  const source = (relative) => readFileSync(path.join(repository, relative), "utf8");
  for (const route of [
    "app/api/admin/lesson-video-uploads/route.ts",
    "app/api/admin/lesson-video-uploads/[uploadId]/route.ts",
    "app/api/admin/lesson-video-uploads/[uploadId]/complete/route.ts",
    "app/api/admin/lesson-video-uploads/[uploadId]/preview/route.ts",
    "app/api/admin/lesson-videos/[videoId]/original/route.ts",
  ]) assert.match(source(route), /withVideoUploadStorageErrors/);
  assert.match(source("app/api/admin/lesson-video-uploads/route.ts"), /10 \* 1024 \* 1024 \* 1024/);
  assert.match(source("app/api/admin/lesson-video-uploads/[uploadId]/route.ts"), /CHUNK_CHECKSUM_MISMATCH/);
  assert.doesNotMatch(source("app/api/admin/lesson-video-uploads/[uploadId]/route.ts"), /errorDetail: upload\.errorDetail/);
  assert.match(source("docker/entrypoint.sh"), /prepare-video-upload-storage\.sh/);
});
