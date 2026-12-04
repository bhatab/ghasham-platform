import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";

async function listen(handler) {
  const server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server;
}

async function freePort() {
  const server = await listen((_req, res) => res.end());
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

function sign(payload, secret) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${createHmac("sha256", secret).update(encoded).digest("base64url")}`;
}

test("teacher HLS playlists and child files are rejected on the first request after revocation", async () => {
  let assigned = true;
  let checks = 0;
  const secret = "teacher-hls-test-secret-with-32-characters";
  const origin = "https://teacher.example";
  const auth = await listen((req, res) => {
    checks++;
    assert.equal(req.headers["x-hls-gateway-secret"], secret);
    res.writeHead(assigned ? 204 : 403).end();
  });
  const upstream = await listen((req, res) => {
    if (req.url === "/lesson.m3u8") res.writeHead(200, { "Content-Type": "application/vnd.apple.mpegurl" }).end("#EXTM3U\nsegment.ts\n");
    else res.writeHead(200, { "Content-Type": "video/mp2t" }).end("video bytes");
  });
  const port = await freePort();
  const upstreamOrigin = `http://127.0.0.1:${upstream.address().port}`;
  const gateway = spawn(process.execPath, ["media/auth-gateway/server.mjs"], {
    env: {
      ...process.env,
      PORT: String(port),
      HLS_GATEWAY_SECRET: secret,
      HLS_UPSTREAM_ORIGINS: upstreamOrigin,
      HLS_ALLOWED_ORIGINS: origin,
      HLS_TEACHER_AUTH_URL: `http://127.0.0.1:${auth.address().port}/check`,
      OPENCAST_UPSTREAM_USERNAME: "test",
      OPENCAST_UPSTREAM_PASSWORD: "test",
    },
    stdio: "ignore",
  });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 50; attempt++) {
      try { ready = (await fetch(`http://127.0.0.1:${port}/health`)).ok; } catch { /* startup */ }
      if (ready) break;
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    assert.equal(ready, true, "gateway should start");
    const token = sign({ url: `${upstreamOrigin}/lesson.m3u8`, videoId: "video-1", exp: Math.floor(Date.now() / 1000) + 120, teacher: { userId: "teacher-1", courseId: "course-1", subject: "math" } }, secret);
    const playlist = await fetch(`http://127.0.0.1:${port}/hls/${token}`, { headers: { Origin: origin } });
    assert.equal(playlist.status, 200);
    const child = (await playlist.text()).split("\n").find((line) => line.startsWith("/hls/"));
    assert.ok(child);
    const segment = await fetch(`http://127.0.0.1:${port}${child}`, { headers: { Origin: origin } });
    assert.equal(segment.status, 200);
    assigned = false;
    const revokedSegment = await fetch(`http://127.0.0.1:${port}${child}`, { headers: { Origin: origin } });
    assert.equal(revokedSegment.status, 403);
    assert.equal(checks, 3);
  } finally {
    gateway.kill("SIGTERM");
    await Promise.all([new Promise((resolve) => auth.close(resolve)), new Promise((resolve) => upstream.close(resolve))]);
  }
});
