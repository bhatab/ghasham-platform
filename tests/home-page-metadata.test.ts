import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

function pageFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) return pageFiles(absolute);
    return entry.isFile() && entry.name === "page.tsx" ? [absolute] : [];
  });
}

test("homepage is calm, telegram-forward, and uses content-first cards", () => {
  const source = read("app/(site)/page.tsx");
  assert.doesNotMatch(source, /radial-gradient|journeyTitle|t\("stage"/);
  assert.doesNotMatch(source, /t\("contentDescription"\)/);
  assert.match(source, /t\("telegramDescription"\)/);
  assert.match(source, /t\("telegramChannel"\)/);

  assert.match(source, /id="platform-content"/);
});

test("header always renders the colored brand logo", () => {
  const source = read("components/Header.tsx");
  assert.match(source, /src="\/brand\/logo\.svg"/);
  assert.doesNotMatch(source, /logo-white\.svg/);
});

test("page titles keep the platform suffix while the homepage stays the platform name", () => {
  const source = read("app/layout.tsx");
  assert.match(source, /template:\s*`%s \| \$\{siteName\}`/);
  assert.match(source, /default:\s*siteName/);
});

test("every app page declares page metadata", () => {
  const pages = pageFiles(path.join(root, "app"));
  const missing = pages
    .filter((file) => {
      const source = fs.readFileSync(file, "utf8");
      return !source.includes("generateMetadata") && !source.includes("export const metadata");
    })
    .map((file) => path.relative(root, file));
  assert.deepEqual(missing, []);
});

test("Arabic SEO titles match the visible navigation/page names", () => {
  const messages = JSON.parse(read("messages/ar.json"));
  assert.equal(messages.Seo.home.title, "منصة أ. غشام التعليمية");
  assert.equal(messages.Seo.books.title, "الكتب");
  assert.equal(messages.Seo.lessons.title, "الشروحات");
  assert.equal(messages.Home.foundationTitle, "كتب التأسيس");
  assert.equal(messages.Home.collectionsTitle, "كتب التجميعات");
  assert.equal(messages.Home.standardizedTitle, "كتب الاختبار المقنن وبحر الأسئلة");
  assert.match(messages.Home.toolsDescription, /وغيرها الكثير/);
});
