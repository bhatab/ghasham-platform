import { createHmac, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";

const port = Number(process.env.PORT || 8090);
const secret = process.env.HLS_GATEWAY_SECRET || "";
const upstreamUsername = process.env.OPENCAST_UPSTREAM_USERNAME || "";
const upstreamPassword = process.env.OPENCAST_UPSTREAM_PASSWORD || "";
const teacherAuthUrl = process.env.HLS_TEACHER_AUTH_URL || "";
const allowedWebOrigins = new Set((process.env.HLS_ALLOWED_ORIGINS || "").split(",").map((entry) => {
  try { return new URL(entry.trim()).origin; } catch { return ""; }
}).filter(Boolean));
const allowedOrigins = new Set((process.env.HLS_UPSTREAM_ORIGINS || "").split(",").map((entry) => {
  try { return new URL(entry.trim()).origin; } catch { return ""; }
}).filter(Boolean));

if (secret.length < 32 || !upstreamUsername || !upstreamPassword || allowedOrigins.size === 0 || allowedWebOrigins.size === 0) {
  throw new Error("HLS_GATEWAY_SECRET (32+ chars), OpenCast upstream credentials, HLS_UPSTREAM_ORIGINS, and HLS_ALLOWED_ORIGINS are required");
}

function sign(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

function verify(token) {
  const [encoded, supplied, extra] = token.split(".");
  if (!encoded || !supplied || extra) return null;
  const expected = createHmac("sha256", secret).update(encoded).digest();
  let actual;
  try { actual = Buffer.from(supplied, "base64url"); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!payload || typeof payload.url !== "string" || typeof payload.exp !== "number" || payload.exp <= Date.now() / 1000) return null;
    if (payload.teacher && (typeof payload.teacher.userId !== "string" || typeof payload.teacher.courseId !== "string" || !["math", "physics", "chemistry", "biology"].includes(payload.teacher.subject) || typeof payload.videoId !== "string")) return null;
    const url = new URL(payload.url);
    if (!allowedOrigins.has(url.origin) || !["http:", "https:"].includes(url.protocol)) return null;
    return { ...payload, url };
  } catch { return null; }
}

function signedChild(url, exp, videoId, teacher) {
  return `/hls/${sign({ url: url.href, exp, videoId, ...(teacher ? { teacher } : {}) })}`;
}

async function proxy(req, res, token) {
  const origin = req.headers.origin;
  // Browsers fetch cross-origin HLS with Origin. Requiring it blocks direct
  // navigation to a copied media URL and rejects requests from other sites.
  if (!origin || !allowedWebOrigins.has(origin)) { res.writeHead(403, { "Cache-Control": "no-store" }).end(); return; }
  const grant = verify(token);
  if (!grant) { res.writeHead(403, { "Cache-Control": "no-store" }).end("Forbidden"); return; }
  if (grant.teacher) {
    if (!teacherAuthUrl) { res.writeHead(503, { "Cache-Control": "no-store" }).end(); return; }
    try {
      const auth = await fetch(teacherAuthUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-hls-gateway-secret": secret },
        body: JSON.stringify({ ...grant.teacher, videoId: grant.videoId }),
        signal: AbortSignal.timeout(5000),
      });
      if (!auth.ok) { res.writeHead(403, { "Cache-Control": "no-store" }).end(); return; }
    } catch { res.writeHead(503, { "Cache-Control": "no-store" }).end(); return; }
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const headers = {};
    for (const name of ["range", "if-range"]) if (req.headers[name]) headers[name] = req.headers[name];
    // OpenCast protects its distributed static media. Browser-facing search
    // results may contain unsigned URLs, so authenticate this private
    // server-to-server fetch after the platform has authorized the student
    // and issued the short-lived, signed gateway grant.
    headers.authorization = `Basic ${Buffer.from(`${upstreamUsername}:${upstreamPassword}`).toString("base64")}`;
    const upstream = await fetch(grant.url, { headers, redirect: "manual", signal: controller.signal });
    clearTimeout(timeout);
    if (upstream.status >= 300 && upstream.status < 400) { res.writeHead(502, { "Cache-Control": "no-store" }).end("Upstream redirect rejected"); return; }
    if (!upstream.ok) { res.writeHead(upstream.status, { "Cache-Control": "no-store" }).end(); return; }
    const contentType = upstream.headers.get("content-type") || "application/octet-stream";
    const isPlaylist = /mpegurl|\.m3u8/i.test(contentType) || grant.url.pathname.toLowerCase().endsWith(".m3u8");
    const responseHeaders = {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Type": contentType,
      "Accept-Ranges": upstream.headers.get("accept-ranges") || "bytes",
    };
    if (origin) {
      responseHeaders["Access-Control-Allow-Origin"] = origin;
      responseHeaders["Access-Control-Expose-Headers"] = "Accept-Ranges, Content-Length, Content-Range";
      responseHeaders.Vary = "Origin";
    }
    if (!isPlaylist && upstream.headers.has("content-length")) responseHeaders["Content-Length"] = upstream.headers.get("content-length");
    if (upstream.headers.has("content-range")) responseHeaders["Content-Range"] = upstream.headers.get("content-range");
    res.writeHead(upstream.status, responseHeaders);
    if (isPlaylist) {
      const body = await upstream.text();
      const base = grant.url;
      const rewrite = (value) => {
        try {
          const child = new URL(value, base);
          if (!allowedOrigins.has(child.origin)) return "";
          return signedChild(child, grant.exp, grant.videoId, grant.teacher);
        } catch { return ""; }
      };
      const rewritten = body.split(/\r?\n/).map((line) => {
        if (!line) return line;
        if (line.startsWith("#")) return line.replace(/URI="([^"]+)"/g, (_match, uri) => `URI="${rewrite(uri)}"`);
        return rewrite(line);
      }).join("\n");
      res.end(rewritten);
      return;
    }
    if (!upstream.body) { res.end(); return; }
    for await (const chunk of upstream.body) {
      if (!res.write(chunk)) await new Promise((resolve) => res.once("drain", resolve));
    }
    res.end();
  } catch {
    if (!res.headersSent) res.writeHead(502, { "Cache-Control": "no-store" });
    res.end("Media upstream unavailable");
  } finally {
    clearTimeout(timeout);
  }
}

const server = createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") { res.writeHead(200, { "Content-Type": "text/plain" }).end("ok"); return; }
  if (req.method === "OPTIONS" && req.url?.startsWith("/hls/")) {
    const origin = req.headers.origin;
    if (!origin || !allowedWebOrigins.has(origin)) { res.writeHead(403, { "Cache-Control": "no-store" }).end(); return; }
    res.writeHead(204, {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Range, If-Range",
      "Access-Control-Max-Age": "600",
      Vary: "Origin",
    }).end();
    return;
  }
  const match = req.method === "GET" && req.url?.match(/^\/hls\/([A-Za-z0-9_.-]+)$/);
  if (!match) { res.writeHead(404, { "Cache-Control": "no-store" }).end(); return; }
  void proxy(req, res, match[1]);
});

server.listen(port, "0.0.0.0");
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.close(() => process.exit(0)));

export { sign };
