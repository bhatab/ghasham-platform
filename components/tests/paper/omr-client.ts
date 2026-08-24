"use client";

export const OMR_CANONICAL_WIDTH = 1000;
export const OMR_CANONICAL_HEIGHT = 1414;
export const OMR_MARKER_CENTERS = [
  [55, 55],
  [945, 55],
  [55, 1359],
  [945, 1359],
] as const;
export const OMR_COLUMN_CENTERS = [135, 380, 620, 865] as const;
export const OMR_OPTION_OFFSETS = [-52, -17, 18, 53] as const;
export const OMR_ROW_START_Y = 210;
export const OMR_ROW_GAP = 42;
export const OMR_QUESTIONS_PER_SHEET = 100;

export type OmrAnswerState = "clear" | "blank" | "uncertain";
export type OmrDetection = {
  position: number;
  displayIndex: number | null;
  state: OmrAnswerState;
  confidence: number;
  scores: number[];
};

export type OmrPageResult = {
  detections: OmrDetection[];
  markerConfidence: number;
  imageWidth: number;
  imageHeight: number;
};

type Point = { x: number; y: number };

type Homography = [number, number, number, number, number, number, number, number];

function grayAt(data: Uint8ClampedArray, width: number, height: number, x: number, y: number) {
  const px = Math.max(0, Math.min(width - 1, Math.round(x)));
  const py = Math.max(0, Math.min(height - 1, Math.round(y)));
  const index = (py * width + px) * 4;
  return data[index]! * 0.299 + data[index + 1]! * 0.587 + data[index + 2]! * 0.114;
}

function buildDarkIntegral(data: Uint8ClampedArray, width: number, height: number) {
  const stride = width + 1;
  const integral = new Uint32Array((width + 1) * (height + 1));
  for (let y = 1; y <= height; y += 1) {
    let row = 0;
    for (let x = 1; x <= width; x += 1) {
      const i = ((y - 1) * width + (x - 1)) * 4;
      const gray = data[i]! * 0.299 + data[i + 1]! * 0.587 + data[i + 2]! * 0.114;
      row += gray < 82 ? 1 : 0;
      integral[y * stride + x] = integral[(y - 1) * stride + x]! + row;
    }
  }
  return { integral, stride };
}

function rectSum(integral: Uint32Array, stride: number, x: number, y: number, size: number) {
  const x1 = Math.max(0, Math.floor(x));
  const y1 = Math.max(0, Math.floor(y));
  const x2 = Math.max(x1 + 1, Math.floor(x + size));
  const y2 = Math.max(y1 + 1, Math.floor(y + size));
  return integral[y2 * stride + x2]! - integral[y1 * stride + x2]! - integral[y2 * stride + x1]! + integral[y1 * stride + x1]!;
}

function findMarker(
  integral: Uint32Array,
  stride: number,
  width: number,
  height: number,
  corner: 0 | 1 | 2 | 3,
): { point: Point; score: number } {
  const size = Math.max(18, Math.round(width * 0.034));
  const xMin = corner === 0 || corner === 2 ? 0 : Math.round(width * 0.80);
  const xMax = corner === 0 || corner === 2 ? Math.round(width * 0.20) : width;
  const yMin = corner === 0 || corner === 1 ? 0 : Math.round(height * 0.82);
  const yMax = corner === 0 || corner === 1 ? Math.round(height * 0.18) : height;
  let step = Math.max(3, Math.round(size / 3));
  let bestX = xMin;
  let bestY = yMin;
  let bestScore = -1;

  const scan = (fromX: number, toX: number, fromY: number, toY: number, scanStep: number) => {
    for (let y = Math.max(0, fromY); y <= Math.min(height - size - 1, toY - size); y += scanStep) {
      for (let x = Math.max(0, fromX); x <= Math.min(width - size - 1, toX - size); x += scanStep) {
        const score = rectSum(integral, stride, x, y, size) / (size * size);
        if (score > bestScore) {
          bestScore = score;
          bestX = x;
          bestY = y;
        }
      }
    }
  };

  scan(xMin, xMax, yMin, yMax, step);
  step = Math.max(1, Math.round(step / 3));
  scan(bestX - size, bestX + size * 2, bestY - size, bestY + size * 2, step);
  return { point: { x: bestX + size / 2, y: bestY + size / 2 }, score: bestScore };
}

function solveLinear(matrix: number[][], vector: number[]) {
  const n = vector.length;
  const a = matrix.map((row, index) => [...row, vector[index]!]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
    [a[col], a[pivot]] = [a[pivot]!, a[col]!];
    const divisor = a[col]![col]!;
    if (Math.abs(divisor) < 1e-9) throw new Error("OMR_GEOMETRY_INVALID");
    for (let c = col; c <= n; c += 1) a[col]![c] = a[col]![c]! / divisor;
    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = a[row]![col]!;
      for (let c = col; c <= n; c += 1) a[row]![c] = a[row]![c]! - factor * a[col]![c]!;
    }
  }
  return a.map((row) => row[n]!);
}

function homographyFromFour(source: readonly (readonly [number, number])[], target: Point[]): Homography {
  const matrix: number[][] = [];
  const vector: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const [x, y] = source[i]!;
    const u = target[i]!.x;
    const v = target[i]!.y;
    matrix.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    vector.push(u);
    matrix.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    vector.push(v);
  }
  return solveLinear(matrix, vector) as Homography;
}

function project(h: Homography, x: number, y: number): Point {
  const denominator = h[6] * x + h[7] * y + 1;
  return {
    x: (h[0] * x + h[1] * y + h[2]) / denominator,
    y: (h[3] * x + h[4] * y + h[5]) / denominator,
  };
}

function sampleBubble(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  homography: Homography,
  cx: number,
  cy: number,
) {
  let darkness = 0;
  let count = 0;
  const radius = 7;
  for (let dy = -radius; dy <= radius; dy += 2) {
    for (let dx = -radius; dx <= radius; dx += 2) {
      if (dx * dx + dy * dy > radius * radius) continue;
      const point = project(homography, cx + dx, cy + dy);
      if (point.x < 0 || point.y < 0 || point.x >= width || point.y >= height) continue;
      darkness += (255 - grayAt(data, width, height, point.x, point.y)) / 255;
      count += 1;
    }
  }
  return count ? darkness / count : 0;
}

export async function processOmrImage(file: File, sheetIndex: number, totalQuestions: number): Promise<OmrPageResult> {
  const bitmap = await createImageBitmap(file);
  try {
    const portraitRatio = bitmap.height / Math.max(bitmap.width, 1);
    if (portraitRatio < 1.1) throw new Error("OMR_PORTRAIT_REQUIRED");
    const targetWidth = Math.min(1200, bitmap.width);
    const scale = targetWidth / bitmap.width;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("OMR_CANVAS_UNAVAILABLE");
    context.drawImage(bitmap, 0, 0, width, height);
    const image = context.getImageData(0, 0, width, height);
    const { integral, stride } = buildDarkIntegral(image.data, width, height);
    const markers = ([0, 1, 2, 3] as const).map((corner) => findMarker(integral, stride, width, height, corner));
    const markerConfidence = Math.min(...markers.map((marker) => marker.score));
    if (markerConfidence < 0.42) throw new Error("OMR_MARKERS_NOT_FOUND");

    const homography = homographyFromFour(OMR_MARKER_CENTERS, markers.map((marker) => marker.point));
    const pageStart = sheetIndex * OMR_QUESTIONS_PER_SHEET;
    const pageQuestionCount = Math.max(0, Math.min(OMR_QUESTIONS_PER_SHEET, totalQuestions - pageStart));
    const detections: OmrDetection[] = [];

    for (let local = 0; local < pageQuestionCount; local += 1) {
      const column = Math.floor(local / 25);
      const row = local % 25;
      const cy = OMR_ROW_START_Y + row * OMR_ROW_GAP;
      const scores = OMR_OPTION_OFFSETS.map((offset) => sampleBubble(image.data, width, height, homography, OMR_COLUMN_CENTERS[column]! + offset, cy));
      const ranked = scores.map((score, index) => ({ score, index })).sort((a, b) => b.score - a.score);
      const first = ranked[0]!;
      const second = ranked[1]!;
      let state: OmrAnswerState = "clear";
      let displayIndex: number | null = first.index;
      let confidence = Math.max(0, Math.min(1, (first.score - second.score) * 4 + first.score));

      if (first.score < 0.16) {
        state = "blank";
        displayIndex = null;
        confidence = Math.max(0.4, 1 - first.score / 0.16);
      } else if ((second.score > 0.14 && first.score - second.score < 0.09) || first.score - second.score < 0.055) {
        state = "uncertain";
        displayIndex = null;
        confidence = Math.max(0.05, Math.min(0.6, (first.score - second.score) * 6));
      }

      detections.push({ position: pageStart + local, displayIndex, state, confidence, scores });
    }

    return { detections, markerConfidence, imageWidth: width, imageHeight: height };
  } finally {
    bitmap.close();
  }
}
