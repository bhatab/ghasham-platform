"use client";

export const OMR_CANONICAL_WIDTH = 1000;
export const OMR_CANONICAL_HEIGHT = 1414;
export const OMR_MARKER_CENTERS = [
  [62, 62],
  [938, 62],
  [62, 1352],
  [938, 1352],
] as const;
export const OMR_ARUCO_MARKER_IDS = [0, 1, 2, 3] as const;
export const OMR_COLUMN_CENTERS = [140, 380, 620, 860] as const;
export const OMR_OPTION_OFFSETS = [-48, -16, 16, 48] as const;
export const OMR_ROW_START_Y = 270;
export const OMR_ROW_GAP = 39;
export const OMR_QUESTIONS_PER_SHEET = 100;

export type OmrAnswerState = "clear" | "blank" | "uncertain";
export type OmrDetection = {
  position: number;
  displayIndex: number | null;
  state: OmrAnswerState;
  confidence: number;
  scores: number[];
};

export type OmrPointRatio = { x: number; y: number };
export type OmrPageResult = {
  detections: OmrDetection[];
  markerConfidence: number;
  imageWidth: number;
  imageHeight: number;
  qrVerified: boolean;
};

export type OmrProcessOptions = {
  expectedTestId?: string;
  cornerRatios?: OmrPointRatio[];
};

export type OmrFrameAssessment = {
  ready: boolean;
  portrait: boolean;
  markerCount: number;
  brightness: number;
  sharpness: number;
  coverageX: number;
  coverageY: number;
  glare: number;
  issue: "ready" | "portrait" | "markers" | "far" | "close" | "dark" | "glare" | "blur";
};

type Point = { x: number; y: number };
type Candidate = Point & { score: number; area: number };
type Cv = any;

declare global {
  interface Window {
    cv?: any;
  }
}

let openCvPromise: Promise<Cv> | null = null;

export function buildOmrQrPayload(testId: string, sheetIndex: number, questionCount: number) {
  return `GHASHAM_OMR_V2|${testId}|${sheetIndex}|${questionCount}`;
}

function parseOmrQrPayload(value: string) {
  const [prefix, testId, rawSheet, rawCount] = value.trim().split("|");
  const sheetIndex = Number(rawSheet);
  const questionCount = Number(rawCount);
  if (!["GHASHAM_OMR_V1", "GHASHAM_OMR_V2"].includes(prefix) || !testId || !Number.isInteger(sheetIndex) || !Number.isInteger(questionCount)) return null;
  return { testId, sheetIndex, questionCount };
}

function waitForOpenCvRuntime(candidate: any): Promise<Cv> {
  if (candidate?.Mat) return Promise.resolve(candidate);
  if (candidate && typeof candidate.then === "function") {
    return Promise.resolve(candidate).then((resolved) => {
      if (!resolved?.Mat) throw new Error("OMR_OPENCV_UNAVAILABLE");
      return resolved;
    });
  }
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error("OMR_OPENCV_UNAVAILABLE")), 20_000);
    const current = candidate ?? window.cv ?? {};
    current.onRuntimeInitialized = () => {
      window.clearTimeout(timeout);
      const ready = window.cv ?? current;
      if (ready?.Mat) resolve(ready);
      else reject(new Error("OMR_OPENCV_UNAVAILABLE"));
    };
  });
}

export async function getOpenCv(): Promise<Cv> {
  if (typeof window === "undefined") throw new Error("OMR_BROWSER_REQUIRED");
  if (window.cv?.Mat) return window.cv;
  if (openCvPromise) return openCvPromise;

  openCvPromise = new Promise<Cv>((resolve, reject) => {
    const finish = () => {
      void waitForOpenCvRuntime(window.cv).then(resolve, reject);
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-ghasham-opencv="1"]');
    if (existing) {
      if (window.cv) finish();
      else {
        existing.addEventListener("load", finish, { once: true });
        existing.addEventListener("error", () => reject(new Error("OMR_OPENCV_LOAD_FAILED")), { once: true });
      }
      return;
    }

    const script = document.createElement("script");
    script.src = "/vendor/opencv.js";
    script.async = true;
    script.dataset.ghashamOpencv = "1";
    script.addEventListener("load", finish, { once: true });
    script.addEventListener("error", () => reject(new Error("OMR_OPENCV_LOAD_FAILED")), { once: true });
    document.head.appendChild(script);
  }).catch((error) => {
    openCvPromise = null;
    throw error;
  });
  return openCvPromise;
}

async function drawBitmap(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    const portraitRatio = bitmap.height / Math.max(bitmap.width, 1);
    if (portraitRatio < 1.08) throw new Error("OMR_PORTRAIT_REQUIRED");
    const maxDimension = 2600;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("OMR_CANVAS_UNAVAILABLE");
    context.drawImage(bitmap, 0, 0, width, height);
    return { canvas, width, height };
  } finally {
    bitmap.close();
  }
}

function orderPoints(points: Point[]): [Point, Point, Point, Point] {
  if (points.length !== 4) throw new Error("OMR_MANUAL_CORNERS_REQUIRED");
  const remaining = [...points];
  const take = (selector: (point: Point) => number, min: boolean) => {
    let bestIndex = 0;
    for (let index = 1; index < remaining.length; index += 1) {
      const better = min ? selector(remaining[index]!) < selector(remaining[bestIndex]!) : selector(remaining[index]!) > selector(remaining[bestIndex]!);
      if (better) bestIndex = index;
    }
    return remaining.splice(bestIndex, 1)[0]!;
  };
  const tl = take((point) => point.x + point.y, true);
  const br = take((point) => point.x + point.y, false);
  const tr = remaining[0]!.x - remaining[0]!.y > remaining[1]!.x - remaining[1]!.y ? remaining[0]! : remaining[1]!;
  const bl = tr === remaining[0] ? remaining[1]! : remaining[0]!;
  return [tl, tr, bl, br];
}

type ArucoMarker = { id: number; corners: Array<{ x: number; y: number }>; hammingDistance?: number };

function getArucoNamespace() {
  // js-aruco2 is bundled client-side; it exposes the AR namespace from CommonJS.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const moduleValue = require("js-aruco2") as { AR?: any; default?: { AR?: any } };
  const AR = moduleValue.AR ?? moduleValue.default?.AR;
  if (!AR?.Detector) throw new Error("OMR_ARUCO_UNAVAILABLE");
  return AR;
}

let arucoDetector: any | null = null;
function detectArucoMarkers(canvas: HTMLCanvasElement): ArucoMarker[] {
  try {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return [];
    if (!arucoDetector) {
      const AR = getArucoNamespace();
      arucoDetector = new AR.Detector({ dictionaryName: "ARUCO_MIP_36h12", maxHammingDistance: 4 });
    }
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const markers = arucoDetector.detect(imageData) as ArucoMarker[];
    return Array.isArray(markers) ? markers : [];
  } catch (error) {
    console.warn("ArUco detection unavailable", error);
    return [];
  }
}

function markerCenter(marker: ArucoMarker): Point {
  const corners = marker.corners ?? [];
  const total = corners.reduce((sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }), { x: 0, y: 0 });
  return { x: total.x / Math.max(1, corners.length), y: total.y / Math.max(1, corners.length) };
}

function detectArucoMarkerCenters(canvas: HTMLCanvasElement): { points: [Point, Point, Point, Point]; confidence: number; count: number } | null {
  const markers = detectArucoMarkers(canvas);
  const byId = new Map(markers.map((marker) => [marker.id, marker]));
  const ordered = OMR_ARUCO_MARKER_IDS.map((id) => byId.get(id));
  if (ordered.some((marker) => !marker)) return null;
  const points = ordered.map((marker) => markerCenter(marker!)) as [Point, Point, Point, Point];
  const averageError = ordered.reduce((sum, marker) => sum + Math.max(0, marker?.hammingDistance ?? 0), 0) / 4;
  return { points, count: 4, confidence: Math.max(0.72, Math.min(1, 1 - averageError / 10)) };
}

function sampleImageQuality(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return { brightness: 0, sharpness: 0, glare: 1 };
  const { width, height } = canvas;
  const data = context.getImageData(0, 0, width, height).data;
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 18000)));
  let sum = 0;
  let count = 0;
  let glare = 0;
  let gradient = 0;
  for (let y = step; y < height - step; y += step) {
    for (let x = step; x < width - step; x += step) {
      const index = (y * width + x) * 4;
      const lum = data[index]! * 0.2126 + data[index + 1]! * 0.7152 + data[index + 2]! * 0.0722;
      const rightIndex = (y * width + Math.min(width - 1, x + step)) * 4;
      const downIndex = (Math.min(height - 1, y + step) * width + x) * 4;
      const right = data[rightIndex]! * 0.2126 + data[rightIndex + 1]! * 0.7152 + data[rightIndex + 2]! * 0.0722;
      const down = data[downIndex]! * 0.2126 + data[downIndex + 1]! * 0.7152 + data[downIndex + 2]! * 0.0722;
      sum += lum;
      gradient += Math.abs(lum - right) + Math.abs(lum - down);
      if (lum > 250) glare += 1;
      count += 1;
    }
  }
  return {
    brightness: count ? sum / count : 0,
    sharpness: count ? gradient / count : 0,
    glare: count ? glare / count : 1,
  };
}

export function assessOmrCanvas(canvas: HTMLCanvasElement): OmrFrameAssessment {
  const portrait = canvas.height > canvas.width * 1.08;
  const markers = detectArucoMarkers(canvas);
  const expected = markers.filter((marker) => (OMR_ARUCO_MARKER_IDS as readonly number[]).includes(marker.id));
  const uniqueById = new Map(expected.map((marker) => [marker.id, marker]));
  const uniqueMarkers = OMR_ARUCO_MARKER_IDS.map((id) => uniqueById.get(id)).filter(Boolean) as ArucoMarker[];
  const centers = uniqueMarkers.map(markerCenter);
  const quality = sampleImageQuality(canvas);
  const minX = centers.length ? Math.min(...centers.map((point) => point.x)) : 0;
  const maxX = centers.length ? Math.max(...centers.map((point) => point.x)) : 0;
  const minY = centers.length ? Math.min(...centers.map((point) => point.y)) : 0;
  const maxY = centers.length ? Math.max(...centers.map((point) => point.y)) : 0;
  const coverageX = centers.length >= 2 ? (maxX - minX) / canvas.width : 0;
  const coverageY = centers.length >= 2 ? (maxY - minY) / canvas.height : 0;

  let issue: OmrFrameAssessment["issue"] = "ready";
  if (!portrait) issue = "portrait";
  else if (uniqueMarkers.length < 4) issue = "markers";
  else if (coverageX < 0.58 || coverageY < 0.63) issue = "far";
  else if (coverageX > 0.94 || coverageY > 0.95) issue = "close";
  else if (quality.brightness < 82) issue = "dark";
  else if (quality.glare > 0.26) issue = "glare";
  else if (quality.sharpness < 11) issue = "blur";

  return {
    ready: issue === "ready",
    portrait,
    markerCount: uniqueMarkers.length,
    brightness: quality.brightness,
    sharpness: quality.sharpness,
    glare: quality.glare,
    coverageX,
    coverageY,
    issue,
  };
}

function pointsFromMat(mat: any): Point[] {
  const values: Point[] = [];
  const data = mat.data32S as Int32Array;
  for (let index = 0; index < mat.rows; index += 1) {
    values.push({ x: data[index * 2]!, y: data[index * 2 + 1]! });
  }
  return values;
}

function findMarkerCandidates(cv: Cv, binary: any, width: number, height: number): Candidate[] {
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  const candidates: Candidate[] = [];
  try {
    cv.findContours(binary, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
    const imageArea = width * height;
    for (let index = 0; index < contours.size(); index += 1) {
      const contour = contours.get(index);
      const approx = new cv.Mat();
      try {
        const area = Math.abs(cv.contourArea(contour));
        if (area < imageArea * 0.00016 || area > imageArea * 0.018) continue;
        const perimeter = cv.arcLength(contour, true);
        cv.approxPolyDP(contour, approx, perimeter * 0.045, true);
        if (approx.rows !== 4 || !cv.isContourConvex(approx)) continue;
        const rect = cv.boundingRect(approx);
        if (rect.width < 10 || rect.height < 10) continue;
        const ratio = Math.min(rect.width, rect.height) / Math.max(rect.width, rect.height);
        const fill = area / Math.max(1, rect.width * rect.height);
        if (ratio < 0.68 || fill < 0.52) continue;
        const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        const edgeBias = Math.min(center.x, width - center.x) / width + Math.min(center.y, height - center.y) / height;
        const score = ratio * 0.35 + Math.min(1, fill) * 0.42 + Math.max(0, 1 - edgeBias * 2.4) * 0.23;
        candidates.push({ ...center, area, score });
      } finally {
        approx.delete();
        contour.delete();
      }
    }
  } finally {
    contours.delete();
    hierarchy.delete();
  }
  return candidates;
}

function pickCorner(candidates: Candidate[], width: number, height: number, corner: 0 | 1 | 2 | 3): Candidate | null {
  const target = [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: 0, y: height },
    { x: width, y: height },
  ][corner]!;
  const zone = candidates.filter((candidate) => {
    const left = candidate.x < width * 0.38;
    const right = candidate.x > width * 0.62;
    const top = candidate.y < height * 0.34;
    const bottom = candidate.y > height * 0.66;
    return corner === 0 ? left && top : corner === 1 ? right && top : corner === 2 ? left && bottom : right && bottom;
  });
  if (!zone.length) return null;
  return zone.sort((a, b) => {
    const distanceA = Math.hypot(a.x - target.x, a.y - target.y) / Math.hypot(width, height);
    const distanceB = Math.hypot(b.x - target.x, b.y - target.y) / Math.hypot(width, height);
    return (b.score - distanceB * 0.5) - (a.score - distanceA * 0.5);
  })[0]!;
}

function detectLegacyMarkerCenters(cv: Cv, gray: any): { points: [Point, Point, Point, Point]; confidence: number } | null {
  const blur = new cv.Mat();
  const binary = new cv.Mat();
  try {
    cv.GaussianBlur(gray, blur, new cv.Size(5, 5), 0, 0, cv.BORDER_DEFAULT);
    cv.adaptiveThreshold(blur, binary, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 31, 13);
    const candidates = findMarkerCandidates(cv, binary, gray.cols, gray.rows);
    const selected = ([0, 1, 2, 3] as const).map((corner) => pickCorner(candidates, gray.cols, gray.rows, corner));
    if (selected.some((candidate) => !candidate)) return null;
    const points = selected.map((candidate) => ({ x: candidate!.x, y: candidate!.y })) as [Point, Point, Point, Point];
    const confidence = Math.max(0, Math.min(1, selected.reduce((sum, candidate) => sum + candidate!.score, 0) / 4));
    return { points, confidence };
  } finally {
    blur.delete();
    binary.delete();
  }
}

function makePointMat(cv: Cv, points: readonly Point[]) {
  return cv.matFromArray(4, 1, cv.CV_32FC2, points.flatMap((point) => [point.x, point.y]));
}

function warpFromPoints(cv: Cv, source: any, sourcePoints: readonly Point[], destinationPoints: readonly Point[]) {
  const src = makePointMat(cv, sourcePoints);
  const dst = makePointMat(cv, destinationPoints);
  const transform = cv.getPerspectiveTransform(src, dst);
  const warped = new cv.Mat();
  try {
    cv.warpPerspective(source, warped, transform, new cv.Size(OMR_CANONICAL_WIDTH, OMR_CANONICAL_HEIGHT), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(255, 255, 255, 255));
    return warped;
  } finally {
    src.delete();
    dst.delete();
    transform.delete();
  }
}

function rotate180(cv: Cv, source: any) {
  const rotated = new cv.Mat();
  cv.rotate(source, rotated, cv.ROTATE_180);
  return rotated;
}

async function decodeQrFromCanvas(canvas: HTMLCanvasElement) {
  try {
    const { BrowserQRCodeReader } = await import("@zxing/browser");
    const reader = new BrowserQRCodeReader();
    const result = reader.decodeFromCanvas(canvas);
    return result?.getText?.() ?? null;
  } catch {
    return null;
  }
}

async function decodeQrFromMat(cv: Cv, mat: any) {
  const canvas = document.createElement("canvas");
  canvas.width = mat.cols;
  canvas.height = mat.rows;
  cv.imshow(canvas, mat);
  return decodeQrFromCanvas(canvas);
}

function sampleBubble(binary: any, gray: any, cx: number, cy: number) {
  const binaryData = binary.data as Uint8Array;
  const grayData = gray.data as Uint8Array;
  const width = binary.cols as number;
  const height = binary.rows as number;
  const innerRadius = 6.2;
  const ringInner = 9.0;
  const ringOuter = 14.2;
  let innerDark = 0;
  let innerGray = 0;
  let innerCount = 0;
  let ringDark = 0;
  let ringGray = 0;
  let ringCount = 0;

  for (let dy = Math.ceil(-ringOuter); dy <= Math.floor(ringOuter); dy += 1) {
    for (let dx = Math.ceil(-ringOuter); dx <= Math.floor(ringOuter); dx += 1) {
      const distance2 = dx * dx + dy * dy;
      const x = Math.round(cx + dx);
      const y = Math.round(cy + dy);
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const offset = y * width + x;
      if (distance2 <= innerRadius * innerRadius) {
        if (binaryData[offset]! > 0) innerDark += 1;
        innerGray += grayData[offset]!;
        innerCount += 1;
      } else if (distance2 >= ringInner * ringInner && distance2 <= ringOuter * ringOuter) {
        if (binaryData[offset]! > 0) ringDark += 1;
        ringGray += grayData[offset]!;
        ringCount += 1;
      }
    }
  }

  if (!innerCount) return 0;
  const innerBinary = innerDark / innerCount;
  const ringBinary = ringCount ? ringDark / ringCount : 0;
  const innerTone = (255 - innerGray / innerCount) / 255;
  const ringTone = ringCount ? (255 - ringGray / ringCount) / 255 : 0;
  const localBinary = Math.max(0, innerBinary - ringBinary * 0.22);
  const localTone = Math.max(0, innerTone - ringTone * 0.25);
  return Math.max(0, Math.min(1, localBinary * 0.78 + localTone * 0.22));
}

function percentile(values: number[], fraction: number) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * fraction)))]!;
}

function detectAnswers(cv: Cv, warped: any, sheetIndex: number, totalQuestions: number) {
  const gray = new cv.Mat();
  const normalized = new cv.Mat();
  const blur = new cv.Mat();
  const binary = new cv.Mat();
  try {
    cv.cvtColor(warped, gray, cv.COLOR_RGBA2GRAY);
    try {
      cv.equalizeHist(gray, normalized);
    } catch {
      gray.copyTo(normalized);
    }
    cv.GaussianBlur(normalized, blur, new cv.Size(3, 3), 0, 0, cv.BORDER_DEFAULT);
    cv.adaptiveThreshold(blur, binary, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 41, 10);

    const pageStart = sheetIndex * OMR_QUESTIONS_PER_SHEET;
    const pageQuestionCount = Math.max(0, Math.min(OMR_QUESTIONS_PER_SHEET, totalQuestions - pageStart));
    const rawScores: number[][] = [];
    for (let local = 0; local < pageQuestionCount; local += 1) {
      const column = Math.floor(local / 25);
      const row = local % 25;
      const cy = OMR_ROW_START_Y + row * OMR_ROW_GAP;
      rawScores.push(OMR_OPTION_OFFSETS.map((offset) => sampleBubble(binary, normalized, OMR_COLUMN_CENTERS[column]! + offset, cy)));
    }

    const allScores = rawScores.flat();
    const baseline = percentile(allScores, 0.5);
    const upperBlank = percentile(allScores, 0.72);
    const noise = Math.max(0.018, upperBlank - baseline);
    const fillThreshold = Math.max(0.105, baseline + Math.max(0.05, noise * 2.2));
    const gapThreshold = Math.max(0.038, noise * 1.35);

    return rawScores.map((scores, local) => {
      const ranked = scores.map((score, index) => ({ score, index })).sort((a, b) => b.score - a.score);
      const first = ranked[0]!;
      const second = ranked[1]!;
      const gap = first.score - second.score;
      let state: OmrAnswerState = "clear";
      let displayIndex: number | null = first.index;
      let confidence = Math.max(0, Math.min(1, 0.5 + (first.score - fillThreshold) * 2.2 + gap * 2.8));

      if (first.score < fillThreshold) {
        state = "blank";
        displayIndex = null;
        confidence = Math.max(0.55, Math.min(1, 0.68 + (fillThreshold - first.score) * 2.2));
      } else if (gap < gapThreshold || second.score > fillThreshold * 0.94 || first.score < fillThreshold + 0.028) {
        state = "uncertain";
        displayIndex = null;
        confidence = Math.max(0.12, Math.min(0.68, 0.25 + gap * 4));
      }

      return { position: pageStart + local, displayIndex, state, confidence, scores } satisfies OmrDetection;
    });
  } finally {
    gray.delete();
    normalized.delete();
    blur.delete();
    binary.delete();
  }
}

export async function processOmrImage(
  file: File,
  sheetIndex: number,
  totalQuestions: number,
  options: OmrProcessOptions = {},
): Promise<OmrPageResult> {
  const cv = await getOpenCv();
  const { canvas, width, height } = await drawBitmap(file);
  await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

  const source = cv.imread(canvas);
  const gray = new cv.Mat();
  let warped: any | null = null;
  let markerConfidence = 1;
  try {
    cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);

    if (options.cornerRatios?.length === 4) {
      const manualPoints = orderPoints(options.cornerRatios.map((point) => ({ x: point.x * width, y: point.y * height })));
      warped = warpFromPoints(cv, source, manualPoints, OMR_MARKER_CENTERS.map(([x, y]) => ({ x, y })));
      markerConfidence = 0.9;
    } else {
      const aruco = detectArucoMarkerCenters(canvas);
      if (aruco) {
        warped = warpFromPoints(cv, source, aruco.points, OMR_MARKER_CENTERS.map(([x, y]) => ({ x, y })));
        markerConfidence = aruco.confidence;
      } else {
        // Compatibility with V17/V18 sheets that used plain black corner squares.
        const legacy = detectLegacyMarkerCenters(cv, gray);
        if (!legacy) throw new Error("OMR_MANUAL_CORNERS_REQUIRED");
        warped = warpFromPoints(cv, source, legacy.points, OMR_MARKER_CENTERS.map(([x, y]) => ({ x, y })));
        markerConfidence = Math.min(0.72, legacy.confidence);
      }
    }

    let qrText = await decodeQrFromMat(cv, warped);
    if (!qrText) {
      const rotated = rotate180(cv, warped);
      const rotatedQr = await decodeQrFromMat(cv, rotated);
      if (rotatedQr) {
        warped.delete();
        warped = rotated;
        qrText = rotatedQr;
      } else {
        rotated.delete();
      }
    }

    let qrVerified = false;
    if (qrText) {
      const parsed = parseOmrQrPayload(qrText);
      if (parsed) {
        if (options.expectedTestId && parsed.testId !== options.expectedTestId) throw new Error("OMR_QR_WRONG_TEST");
        if (parsed.sheetIndex !== sheetIndex) throw new Error("OMR_QR_WRONG_PAGE");
        qrVerified = true;
      }
    }

    const detections = detectAnswers(cv, warped, sheetIndex, totalQuestions);
    return { detections, markerConfidence, imageWidth: width, imageHeight: height, qrVerified };
  } finally {
    source.delete();
    gray.delete();
    if (warped) warped.delete();
  }
}
