import "server-only";

import type { Browser } from "playwright";
import { chromium } from "playwright";

import {
  readPaperPdfCache,
  writePaperPdfCache,
} from "@/lib/paper-pdf-cache";

const PDF_TEMPLATE_VERSION =
  "paper-a4-server-v8-mock-watermark-20260826";

const BROWSER_IDLE_MS = 2 * 60 * 1000;
const RENDER_TIMEOUT_MS = 90 * 1000;

type RendererGlobals = {
  paperPdfBrowserPromise?: Promise<Browser> | null;
  paperPdfQueue?: Promise<void>;
  paperPdfIdleTimer?: ReturnType<
    typeof setTimeout
  > | null;
  paperPdfInflight?: Map<
    string,
    Promise<Buffer>
  >;
};

const rendererGlobals =
  globalThis as typeof globalThis &
    RendererGlobals;

function getInflightMap() {
  rendererGlobals.paperPdfInflight ??=
    new Map<string, Promise<Buffer>>();

  return rendererGlobals.paperPdfInflight;
}

function clearIdleTimer() {
  const timer =
    rendererGlobals.paperPdfIdleTimer;

  if (timer) {
    clearTimeout(timer);
    rendererGlobals.paperPdfIdleTimer =
      null;
  }
}

async function closeBrowserIfIdle() {
  const browserPromise =
    rendererGlobals.paperPdfBrowserPromise;

  rendererGlobals.paperPdfBrowserPromise =
    null;

  if (!browserPromise) {
    return;
  }

  try {
    const browser = await browserPromise;

    if (browser.isConnected()) {
      await browser.close();
    }
  } catch {
    // Browser may already have crashed or closed.
  }
}

function scheduleIdleBrowserClose() {
  clearIdleTimer();

  const timer = setTimeout(() => {
    void closeBrowserIfIdle();
  }, BROWSER_IDLE_MS);

  timer.unref?.();

  rendererGlobals.paperPdfIdleTimer =
    timer;
}

async function getBrowser() {
  clearIdleTimer();

  const existing =
    rendererGlobals.paperPdfBrowserPromise;

  if (existing) {
    try {
      const browser = await existing;

      if (browser.isConnected()) {
        return browser;
      }
    } catch {
      rendererGlobals.paperPdfBrowserPromise =
        null;
    }
  }

  const browserPromise = chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
      : {}),
    args: [
      "--disable-dev-shm-usage",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-default-apps",
      "--disable-extensions",
      "--disable-sync",
      "--metrics-recording-only",
      "--no-first-run",
    ],
  });

  rendererGlobals.paperPdfBrowserPromise =
    browserPromise;

  try {
    return await browserPromise;
  } catch (error) {
    rendererGlobals.paperPdfBrowserPromise =
      null;
    throw error;
  }
}

function enqueueOneAtATime<T>(
  task: () => Promise<T>,
) {
  const previous =
    rendererGlobals.paperPdfQueue ??
    Promise.resolve();

  const run = previous.then(
    task,
    task,
  );

  rendererGlobals.paperPdfQueue =
    run.then(
      () => undefined,
      () => undefined,
    );

  return run;
}

function buildCacheKey(input: {
  testId: string;
  paperCode: number;
  questionCount: number;
  createdAt: Date;
}) {
  return [
    PDF_TEMPLATE_VERSION,
    input.testId,
    input.paperCode,
    input.questionCount,
    input.createdAt.toISOString(),
  ].join(":");
}

async function waitForPrintablePage(
  page: Awaited<
    ReturnType<
      Awaited<
        ReturnType<typeof getBrowser>
      >["newPage"]
    >
  >,
) {
  await page.waitForSelector(
    "[data-paper-document]",
    {
      state: "attached",
      timeout: RENDER_TIMEOUT_MS,
    },
  );

  await page.waitForFunction(
    () =>
      document.querySelectorAll(
        ".paper-sheet",
      ).length > 0,
    undefined,
    {
      timeout: RENDER_TIMEOUT_MS,
    },
  );

  // Force lazy images to load even if they are below the viewport.
  await page.evaluate(async () => {
    const images = Array.from(
      document.images,
    );

    for (const image of images) {
      image.loading = "eager";
    }

    const fontReady =
      "fonts" in document
        ? document.fonts.ready
        : Promise.resolve();

    const imageReady = Promise.all(
      images.map((image) => {
        if (
          image.complete &&
          image.naturalWidth > 0
        ) {
          return Promise.resolve();
        }

        return new Promise<void>(
          (resolve) => {
            const done = () =>
              resolve();

            image.addEventListener(
              "load",
              done,
              { once: true },
            );
            image.addEventListener(
              "error",
              done,
              { once: true },
            );
          },
        );
      }),
    );

    await Promise.all([
      fontReady,
      imageReady,
    ]);
  });

  // Give React/KaTeX/layout one final frame after fonts/images settle.
  await page.waitForTimeout(75);
}

async function renderPdf(input: {
  renderUrl: string;
  cookieHeader: string;
}) {
  const browser = await getBrowser();

  const context =
    await browser.newContext({
      viewport: {
        width: Number(
          process.env.PAPER_PDF_VIEWPORT_WIDTH || 1710,
        ),
        height: Number(
          process.env.PAPER_PDF_VIEWPORT_HEIGHT || 1200,
        ),
      },
      deviceScaleFactor: 1,
      extraHTTPHeaders:
        input.cookieHeader
          ? {
              cookie:
                input.cookieHeader,
            }
          : undefined,
    });

  try {
    const page = await context.newPage();

    page.setDefaultTimeout(
      RENDER_TIMEOUT_MS,
    );
    page.setDefaultNavigationTimeout(
      RENDER_TIMEOUT_MS,
    );

    await page.goto(input.renderUrl, {
      waitUntil: "domcontentloaded",
      timeout: RENDER_TIMEOUT_MS,
    });

    await waitForPrintablePage(page);

    // Preserve the original preview DOM/RTL inheritance,
    // while hiding all UI that is not on the printable document path.
    await page.evaluate(() => {
      const documentRoot =
        document.querySelector<HTMLElement>(
          "[data-paper-document]",
        );

      if (!documentRoot) {
        throw new Error(
          "PAPER_PDF_DOCUMENT_NOT_FOUND",
        );
      }

      let current: HTMLElement | null =
        documentRoot;

      while (
        current &&
        current !== document.body
      ) {
        const parentElement: HTMLElement | null =
          current.parentElement;

        if (!parentElement) {
          break;
        }

        for (
          const sibling of
          Array.from(parentElement.children)
        ) {
          if (
            sibling !== current &&
            sibling instanceof HTMLElement
          ) {
            sibling.style.setProperty(
              "display",
              "none",
              "important",
            );
          }
        }

        current = parentElement;
      }

      documentRoot.setAttribute(
        "data-server-pdf-isolated",
        "true",
      );
    });

    await page.waitForTimeout(25);

    await page.addStyleTag({
      content: `
        /*
         * Server PDF physical-page rules.
         *
         * Question/OMR sheets use mt-5 in the browser preview to create
         * visual gaps between sheets. That margin must NOT exist in a
         * physical PDF, otherwise each 297mm sheet starts lower and its
         * footer spills onto a second page.
         *
         * Chromium also has sub-pixel mm rounding. Keep each sheet slightly
         * inside the 297mm page and make only subsequent sheets force a page
         * break. That prevents both first-page offset and trailing blank pages.
         */
        .paper-controls,
        [data-pdf-exclude="true"] {
          display: none !important;
        }

        html, body, main, [data-paper-document] {
          margin: 0 !important;
          padding: 0 !important;
        }

        html, body {
          width: 210mm !important;
          min-width: 210mm !important;
          background: #fff !important;
        }

        .paper-sheet {
          box-sizing: border-box !important;

          width: 210mm !important;

          height: 296.5mm !important;
          min-height: 296.5mm !important;
          max-height: 296.5mm !important;

          margin-top: 0 !important;
          margin-bottom: 0 !important;

          overflow: hidden !important;
          box-shadow: none !important;

          break-before: auto !important;
          break-after: auto !important;
          break-inside: avoid-page !important;

          page-break-before: auto !important;
          page-break-after: auto !important;
          page-break-inside: avoid !important;
        }

        .paper-sheet + .paper-sheet {
          break-before: page !important;
          page-break-before: always !important;
        }

        @page {
          size: 210mm 297mm;
          margin: 0;
        }

        * {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
      `,
    });

    await page.emulateMedia({
      media: "screen",
    });

    const pdf = await page.pdf({
      format: "A4",
      preferCSSPageSize: true,
      printBackground: true,
      margin: {
        top: "0",
        right: "0",
        bottom: "0",
        left: "0",
      },
    });

    return Buffer.from(pdf);
  } finally {
    await context.close();
    scheduleIdleBrowserClose();
  }
}

export async function getOrCreatePaperPdf(
  input: {
    testId: string;
    paperCode: number;
    questionCount: number;
    createdAt: Date;
    renderUrl: string;
    cookieHeader: string;
  },
) {
  const cacheKey = buildCacheKey(input);

  const cached =
    await readPaperPdfCache(cacheKey);

  if (cached) {
    return {
      pdf: cached,
      cache: "HIT" as const,
    };
  }

  const inflight = getInflightMap();
  const existing =
    inflight.get(cacheKey);

  if (existing) {
    return {
      pdf: await existing,
      cache: "WAIT" as const,
    };
  }

  const generation = enqueueOneAtATime(
    async () => {
      // It may have been produced while this job was waiting in the queue.
      const secondCacheCheck =
        await readPaperPdfCache(
          cacheKey,
        );

      if (secondCacheCheck) {
        return secondCacheCheck;
      }

      const pdf = await renderPdf({
        renderUrl: input.renderUrl,
        cookieHeader:
          input.cookieHeader,
      });

      await writePaperPdfCache(
        cacheKey,
        pdf,
      );

      return pdf;
    },
  );

  inflight.set(cacheKey, generation);

  try {
    return {
      pdf: await generation,
      cache: "MISS" as const,
    };
  } finally {
    inflight.delete(cacheKey);
  }
}
