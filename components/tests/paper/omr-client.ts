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

export function getOmrColumnCenter(
  columnIndex: number,
  pageQuestionCount: number,
) {
  const activeColumnCount = Math.max(
    1,
    Math.min(
      OMR_COLUMN_CENTERS.length,
      Math.ceil(pageQuestionCount / 25),
    ),
  );

  const layouts: Record<
    number,
    readonly number[]
  > = {
    1: [500],
    2: [380, 620],
    3: [260, 500, 740],
    4: OMR_COLUMN_CENTERS,
  };

  return (
    layouts[activeColumnCount]?.[
      columnIndex
    ] ??
    OMR_COLUMN_CENTERS[
      columnIndex
    ] ??
    500
  );
}
export const OMR_OPTION_OFFSETS = [-48, -16, 16, 48] as const;
export const OMR_ROW_START_Y = 270;
export const OMR_ROW_GAP = 39;
export const OMR_QUESTIONS_PER_SHEET = 100;

export const OMR_PAPER_CODE_SPACE = 1_000_000;
export const OMR_PAPER_CODE_BIT_COUNT = 20;
export const OMR_SHEET_INDEX_BIT_COUNT = 5;
export const OMR_CODE_SENTINEL = [1, 0, 1, 1, 0, 1, 0, 0] as const;
export const OMR_CODE_CELL_START_X = 236;
export const OMR_CODE_CELL_GAP = 16.5;
export const OMR_CODE_CELL_Y = 155;
export const OMR_MOCK_W6_CODE_CELL_Y = 1320;

// Bubble geometry measured from the official 150-question W6 answer sheet.
// The source image is normalized to the same 1000×1414 OMR canvas used by the
// platform, so paper mock tests can be corrected with the real answer sheet.
export const OMR_MOCK_W6_GROUP_X = [
  [138.8, 162.65, 185.89, 209.97],
  [312.99, 336.51, 359.97, 384.1],
  [483.09, 506.72, 529.68, 553.75],
  [659.57, 683.09, 706.44, 730.35],
  [830.91, 854.42, 877.44, 901.46],
] as const;
export const OMR_MOCK_W6_ROW_Y = [
  595.04, 616.88, 639.83, 662.22, 686.29, 708.17, 731.01, 754.8, 778.64, 802.71,
  826.79, 849.08, 871.56, 895.52, 919.14, 942.1, 964.49, 986.76, 1010.55, 1035.02,
  1056.97, 1079.8, 1103.42, 1126.23, 1150.0, 1172.72, 1194.78, 1218.62, 1241.23, 1265.1,
] as const;

function numberToBits(value: number, bitCount: number) {
  return Array.from(
    { length: bitCount },
    (_, index) => (value >> (bitCount - index - 1)) & 1,
  );
}

function bitsToNumber(bits: number[]) {
  return bits.reduce((value, bit) => value * 2 + bit, 0);
}

export function encodeOmrPaperCode(paperCode: number, sheetIndex: number) {
  if (!Number.isInteger(paperCode) || paperCode < 0 || paperCode >= OMR_PAPER_CODE_SPACE) {
    throw new Error("INVALID_PAPER_TEST_CODE");
  }

  if (!Number.isInteger(sheetIndex) || sheetIndex < 0 || sheetIndex >= 2 ** OMR_SHEET_INDEX_BIT_COUNT) {
    throw new Error("INVALID_OMR_SHEET_INDEX");
  }

  return [
    ...OMR_CODE_SENTINEL,
    ...numberToBits(paperCode, OMR_PAPER_CODE_BIT_COUNT),
    ...numberToBits(sheetIndex, OMR_SHEET_INDEX_BIT_COUNT),
  ];
}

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
  codeVerified: boolean;
};

export type OmrTemplate = "standard" | "mock_w6";

export type OmrProcessOptions = {
  expectedPaperCode?: number;
  cornerRatios?: OmrPointRatio[];
  template?: OmrTemplate;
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

type CvMat = {
  rows: number;
  cols: number;
  data: Uint8Array;
  data32S: Int32Array;
  delete(): void;
  copyTo(target: CvMat): void;
};

type CvMatVector = {
  size(): number;
  get(index: number): CvMat;
  delete(): void;
};

type Cv = {
  Mat: new () => CvMat;
  MatVector: new () => CvMatVector;
  Size: new (width: number, height: number) => object;
  Scalar: new (...values: number[]) => object;
  ADAPTIVE_THRESH_GAUSSIAN_C: number;
  BORDER_CONSTANT: number;
  BORDER_DEFAULT: number;
  CHAIN_APPROX_SIMPLE: number;
  COLOR_RGBA2GRAY: number;
  CV_32FC2: number;
  INTER_LINEAR: number;
  RETR_LIST: number;
  ROTATE_180: number;
  THRESH_BINARY_INV: number;
  GaussianBlur(source: CvMat, destination: CvMat, size: object, sigmaX: number, sigmaY: number, borderType: number): void;
  adaptiveThreshold(source: CvMat, destination: CvMat, maxValue: number, adaptiveMethod: number, thresholdType: number, blockSize: number, c: number): void;
  approxPolyDP(curve: CvMat, approximation: CvMat, epsilon: number, closed: boolean): void;
  arcLength(curve: CvMat, closed: boolean): number;
  boundingRect(points: CvMat): { x: number; y: number; width: number; height: number };
  contourArea(contour: CvMat): number;
  cvtColor(source: CvMat, destination: CvMat, code: number): void;
  equalizeHist(source: CvMat, destination: CvMat): void;
  findContours(image: CvMat, contours: CvMatVector, hierarchy: CvMat, mode: number, method: number): void;
  getPerspectiveTransform(source: CvMat, destination: CvMat): CvMat;
  imread(source: HTMLCanvasElement): CvMat;
  imshow(canvas: HTMLCanvasElement, mat: CvMat): void;
  isContourConvex(contour: CvMat): boolean;
  matFromArray(rows: number, cols: number, type: number, values: number[]): CvMat;
  rotate(source: CvMat, destination: CvMat, rotateCode: number): void;
  warpPerspective(source: CvMat, destination: CvMat, transform: CvMat, size: object, interpolation: number, borderMode: number, borderValue: object): void;
};

type CvRuntimeCandidate = Partial<Cv> & {
  onRuntimeInitialized?: () => void;
  then?: (resolve: (value: unknown) => void, reject?: (reason: unknown) => void) => unknown;
};

type ArucoDetector = { detect(imageData: ImageData): unknown };
type ArucoNamespace = { Detector: new (options: { dictionaryName: string; maxHammingDistance: number }) => ArucoDetector };

declare global {
  interface Window {
    cv?: CvRuntimeCandidate;
  }
}

let openCvPromise: Promise<Cv> | null = null;


function isCvRuntime(value: unknown): value is Cv {
  return Boolean(value && typeof value === "object" && "Mat" in value && typeof (value as { Mat?: unknown }).Mat === "function");
}

function waitForOpenCvRuntime(candidate: unknown): Promise<Cv> {
  if (isCvRuntime(candidate)) return Promise.resolve(candidate);
  if (candidate && typeof candidate === "object" && "then" in candidate && typeof (candidate as CvRuntimeCandidate).then === "function") {
    return Promise.resolve(candidate as PromiseLike<unknown>).then((resolved) => {
      if (!isCvRuntime(resolved)) throw new Error("OMR_OPENCV_UNAVAILABLE");
      return resolved;
    });
  }
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error("OMR_OPENCV_UNAVAILABLE")), 20_000);
    const current: CvRuntimeCandidate =
      candidate && typeof candidate === "object" ? candidate as CvRuntimeCandidate : window.cv ?? {};
    current.onRuntimeInitialized = () => {
      window.clearTimeout(timeout);
      const ready = window.cv ?? current;
      if (isCvRuntime(ready)) resolve(ready);
      else reject(new Error("OMR_OPENCV_UNAVAILABLE"));
    };
  });
}

export async function getOpenCv(): Promise<Cv> {
  if (typeof window === "undefined") throw new Error("OMR_BROWSER_REQUIRED");
  if (isCvRuntime(window.cv)) return window.cv;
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
  const moduleValue = require("js-aruco2") as { AR?: ArucoNamespace; default?: { AR?: ArucoNamespace } };
  const AR = moduleValue.AR ?? moduleValue.default?.AR;
  if (!AR?.Detector) throw new Error("OMR_ARUCO_UNAVAILABLE");
  return AR;
}

let arucoDetector: ArucoDetector | null = null;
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


function findMarkerCandidates(cv: Cv, binary: CvMat, width: number, height: number): Candidate[] {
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

function detectLegacyMarkerCenters(cv: Cv, gray: CvMat): { points: [Point, Point, Point, Point]; confidence: number } | null {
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

function warpFromPoints(cv: Cv, source: CvMat, sourcePoints: readonly Point[], destinationPoints: readonly Point[]) {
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

function rotate180(cv: Cv, source: CvMat) {
  const rotated = new cv.Mat();
  cv.rotate(source, rotated, cv.ROTATE_180);
  return rotated;
}


function sampleCodeCell(gray: CvMat, cx: number, cy: number) {
  const data = gray.data as Uint8Array;
  const width = gray.cols as number;
  const height = gray.rows as number;
  let darkness = 0;
  let count = 0;

  for (let dy = -4; dy <= 4; dy += 1) {
    for (let dx = -4; dx <= 4; dx += 1) {
      const x = Math.round(cx + dx);
      const y = Math.round(cy + dy);
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      darkness += (255 - data[y * width + x]!) / 255;
      count += 1;
    }
  }

  return count ? darkness / count : 0;
}

function decodeOmrPaperCode(cv: Cv, warped: CvMat, template: OmrTemplate = "standard") {
  const gray = new cv.Mat();

  try {
    cv.cvtColor(warped, gray, cv.COLOR_RGBA2GRAY);

    const cellCount =
      OMR_CODE_SENTINEL.length +
      OMR_PAPER_CODE_BIT_COUNT +
      OMR_SHEET_INDEX_BIT_COUNT;

    const scores = Array.from(
      { length: cellCount },
      (_, index) =>
        sampleCodeCell(
          gray,
          OMR_CODE_CELL_START_X + index * OMR_CODE_CELL_GAP,
          template === "mock_w6" ? OMR_MOCK_W6_CODE_CELL_Y : OMR_CODE_CELL_Y,
        ),
    );

    const sentinelScores = scores.slice(0, OMR_CODE_SENTINEL.length);
    const blackReference =
      sentinelScores.reduce(
        (sum, score, index) =>
          sum + (OMR_CODE_SENTINEL[index] === 1 ? score : 0),
        0,
      ) / OMR_CODE_SENTINEL.filter((bit) => bit === 1).length;

    const whiteReference =
      sentinelScores.reduce(
        (sum, score, index) =>
          sum + (OMR_CODE_SENTINEL[index] === 0 ? score : 0),
        0,
      ) / OMR_CODE_SENTINEL.filter((bit) => bit === 0).length;

    const separation = blackReference - whiteReference;
    if (separation < 0.18) return null;

    const threshold = (blackReference + whiteReference) / 2;
    const bits = scores.map((score) => (score > threshold ? 1 : 0));

    const sentinelMatches = OMR_CODE_SENTINEL.reduce<number>(
      (count, bit, index) =>
        count + (bits[index] === bit ? 1 : 0),
      0,
    );

    if (sentinelMatches < OMR_CODE_SENTINEL.length - 1) return null;

    const codeStart = OMR_CODE_SENTINEL.length;
    const sheetStart = codeStart + OMR_PAPER_CODE_BIT_COUNT;

    const paperCode = bitsToNumber(
      bits.slice(codeStart, sheetStart),
    );

    const decodedSheetIndex = bitsToNumber(
      bits.slice(sheetStart, sheetStart + OMR_SHEET_INDEX_BIT_COUNT),
    );

    if (paperCode >= OMR_PAPER_CODE_SPACE) return null;

    return {
      paperCode,
      sheetIndex: decodedSheetIndex,
      confidence: Math.max(0, Math.min(1, separation / 0.65)),
    };
  } finally {
    gray.delete();
  }
}

function sampleBubble(
  binary: CvMat,
  gray: CvMat,
  cx: number,
  cy: number,
  radii: { inner: number; ringInner: number; ringOuter: number } = { inner: 6.2, ringInner: 9.0, ringOuter: 14.2 },
) {
  const binaryData = binary.data as Uint8Array;
  const grayData = gray.data as Uint8Array;
  const width = binary.cols as number;
  const height = binary.rows as number;
  const innerRadius = radii.inner;
  const ringInner = radii.ringInner;
  const ringOuter = radii.ringOuter;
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

/**
 * Classifies already-sampled bubble darkness values.
 *
 * Each printed choice has its own ink footprint. In particular, Arabic "أ"
 * can make the first bubble consistently darker even when the row is empty.
 * We therefore subtract a per-option blank baseline before comparing choices.
 * A completely empty row stays `blank`/`null` instead of falling back to A.
 */
export function classifyOmrScoreRows(rawScores: number[][], pageStart = 0): OmrDetection[] {
  if (!rawScores.length) return [];

  // Very small sheets do not provide enough rows to estimate each physical
  // option's blank baseline independently. Keep the original global adaptive
  // classifier for that edge case; ordinary training sheets and W6 have enough
  // rows for the option-specific normalization below.
  if (rawScores.length < 8) {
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
      if (first.score < fillThreshold) return { position: pageStart + local, displayIndex: null, state: "blank", confidence: 0.75, scores } satisfies OmrDetection;
      if (gap < gapThreshold || second.score > fillThreshold * 0.94 || first.score < fillThreshold + 0.028) return { position: pageStart + local, displayIndex: null, state: "uncertain", confidence: 0.4, scores } satisfies OmrDetection;
      return { position: pageStart + local, displayIndex: first.index, state: "clear", confidence: Math.min(1, 0.55 + gap * 3), scores } satisfies OmrDetection;
    });
  }

  const optionBaselines = [0, 1, 2, 3].map((optionIndex) =>
    percentile(rawScores.map((row) => row[optionIndex] ?? 0), 0.2),
  );
  const adjustedRows = rawScores.map((row) =>
    [0, 1, 2, 3].map((optionIndex) => Math.max(0, (row[optionIndex] ?? 0) - optionBaselines[optionIndex]!)),
  );
  // At most one bubble should normally be filled per row, so at least ~75%
  // of adjusted samples are blank/noise. The 70th percentile remains a useful
  // noise ceiling without letting one systematically dark printed letter win.
  const noiseCeiling = percentile(adjustedRows.flat(), 0.7);
  const fillThreshold = Math.max(0.05, noiseCeiling + 0.035);
  const gapThreshold = Math.max(0.025, fillThreshold * 0.45);

  return rawScores.map((scores, local) => {
    const adjusted = adjustedRows[local]!;
    const ranked = adjusted.map((score, index) => ({ score, index })).sort((a, b) => b.score - a.score);
    const first = ranked[0]!;
    const second = ranked[1]!;
    const gap = first.score - second.score;
    let state: OmrAnswerState = "clear";
    let displayIndex: number | null = first.index;
    let confidence = Math.max(0, Math.min(1, 0.5 + (first.score - fillThreshold) * 3 + gap * 3));

    if (first.score < fillThreshold) {
      state = "blank";
      displayIndex = null;
      confidence = Math.max(0.6, Math.min(1, 0.72 + (fillThreshold - first.score) * 3));
    } else if (gap < gapThreshold || second.score >= fillThreshold * 0.85) {
      state = "uncertain";
      displayIndex = null;
      confidence = Math.max(0.12, Math.min(0.68, 0.25 + gap * 5));
    }

    return { position: pageStart + local, displayIndex, state, confidence, scores } satisfies OmrDetection;
  });
}

function detectAnswers(
  cv: Cv,
  warped: CvMat,
  sheetIndex: number,
  totalQuestions: number,
  template: OmrTemplate = "standard",
) {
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

    const pageStart = template === "mock_w6" ? 0 : sheetIndex * OMR_QUESTIONS_PER_SHEET;
    const pageCapacity = template === "mock_w6" ? 150 : OMR_QUESTIONS_PER_SHEET;
    const pageQuestionCount = Math.max(0, Math.min(pageCapacity, totalQuestions - pageStart));
    const rawScores: number[][] = [];
    for (let local = 0; local < pageQuestionCount; local += 1) {
      if (template === "mock_w6") {
        const block = Math.floor(local / 30);
        const row = local % 30;
        const physicalGroup = OMR_MOCK_W6_GROUP_X[4 - block];
        const cy = OMR_MOCK_W6_ROW_Y[row];
        if (!physicalGroup || cy === undefined) continue;
        // W6 is printed right-to-left: physical order is د، ج، ب، أ.
        // The app's display index remains أ/A=0 through د/D=3.
        const centers = [physicalGroup[3], physicalGroup[2], physicalGroup[1], physicalGroup[0]];
        rawScores.push(centers.map((cx) => sampleBubble(binary, normalized, cx, cy, { inner: 3.7, ringInner: 5.4, ringOuter: 8.4 })));
      } else {
        const column = Math.floor(local / 25);
        const row = local % 25;
        const cy = OMR_ROW_START_Y + row * OMR_ROW_GAP;
        rawScores.push(OMR_OPTION_OFFSETS.map((offset) => sampleBubble(binary, normalized, getOmrColumnCenter(column, pageQuestionCount) + offset, cy)));
      }
    }

    return classifyOmrScoreRows(rawScores, pageStart);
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
  let warped: CvMat | null = null;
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

    const template = options.template ?? "standard";
    let decodedCode = decodeOmrPaperCode(cv, warped, template);

    const normalMatchesExpected =
      decodedCode &&
      (options.expectedPaperCode === undefined ||
        decodedCode.paperCode === options.expectedPaperCode) &&
      decodedCode.sheetIndex === sheetIndex;

    if (!normalMatchesExpected) {
      const rotated = rotate180(cv, warped);
      const rotatedCode = decodeOmrPaperCode(cv, rotated, template);

      const rotatedMatchesExpected =
        rotatedCode &&
        (options.expectedPaperCode === undefined ||
          rotatedCode.paperCode === options.expectedPaperCode) &&
        rotatedCode.sheetIndex === sheetIndex;

      if (rotatedMatchesExpected) {
        warped.delete();
        warped = rotated;
        decodedCode = rotatedCode;
      } else {
        rotated.delete();
      }
    }

    if (!decodedCode) {
      throw new Error("OMR_CODE_REQUIRED");
    }

    if (
      options.expectedPaperCode !== undefined &&
      decodedCode.paperCode !== options.expectedPaperCode
    ) {
      throw new Error("OMR_CODE_WRONG_TEST");
    }

    if (decodedCode.sheetIndex !== sheetIndex) {
      throw new Error("OMR_CODE_WRONG_PAGE");
    }

    const detections = detectAnswers(cv, warped, sheetIndex, totalQuestions, template);
    return {
      detections,
      markerConfidence,
      imageWidth: width,
      imageHeight: height,
      codeVerified: true,
    };
  } finally {
    source.delete();
    gray.delete();
    if (warped) warped.delete();
  }
}
