import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("home SEO uses local brand assets and rich sharing metadata", () => {
  for (const path of [
    "public/brand/logo.svg",
    "public/brand/logo-white.svg",
    "public/brand/logo-icon-512.png",
    "public/brand/og-home.png",
    "app/favicon.ico",
    "app/icon.png",
    "app/apple-icon.png",
    "app/manifest.ts",
  ]) assert.equal(existsSync(join(root, path)), true, path);

  const layout = read("app/layout.tsx");
  const home = read("app/(site)/page.tsx");
  assert.match(layout, /summary_large_image/);
  assert.match(layout, /\/brand\/og-home\.png/);
  assert.match(home, /EducationalOrganization/);
  assert.match(home, /"@type": "WebSite"/);
  assert.match(home, /primaryImageOfPage/);
  assert.match(home, /foundation-files/);
  assert.match(home, /collections-files/);
});

test("search indexing stays focused on public landing content", () => {
  const robots = read("app/robots.ts");
  const sitemap = read("app/sitemap.ts");
  const config = read("next.config.ts");
  assert.match(robots, /"\/admin"/);
  assert.match(robots, /"\/api"/);
  assert.doesNotMatch(sitemap, /"\/books"/);
  assert.doesNotMatch(sitemap, /"\/lessons"/);
  assert.match(config, /X-Robots-Tag/);
  assert.match(config, /"\/tests\/:path\*"/);
  assert.match(config, /"\/tools\/:path\*"/);
  assert.match(read("app/(site)/books/page.tsx"), /index: false/);
  assert.match(read("app/(site)/lessons/page.tsx"), /index: false/);
});

test("platform logos no longer depend on the legacy remote logo asset", () => {
  for (const path of [
    "components/header.tsx",
    "components/Footer.tsx",
    "components/admin/AdminSidebar.tsx",
    "components/errors/ErrorShell.tsx",
    "components/lessons/LessonPlayerPanel.tsx",
    "components/onboarding/OnboardingFlow.tsx",
    "components/tests/TrainingTestRunner.tsx",
    "components/tests/PaperTestPrint.tsx",
  ]) {
    const source = read(path);
    assert.doesNotMatch(source, /logo-Chx_waP3\.avif/, path);
  }
});
