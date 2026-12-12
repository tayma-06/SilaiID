export type Category = 'lipstick' | 'blush' | 'eyeshadow';
export type Point = { x: number; y: number; z?: number };
export type Effect = { enabled: boolean; shade: string; intensity: number };
export type Effects = Record<Category, Effect>;

export const CATEGORIES: Category[] = ['lipstick', 'blush', 'eyeshadow'];

export const LABELS: Record<Category, string> = {
  lipstick: 'Lipstick',
  blush: 'Blush',
  eyeshadow: 'Eyeshadow',
};

export const SHADES: Record<Category, { name: string; hex: string }[]> = {
  lipstick: [
    { name: 'Rosewood', hex: '#9b4943' },
    { name: 'Brick', hex: '#b45b45' },
    { name: 'Berry', hex: '#8d3b56' },
    { name: 'Coral', hex: '#c96f5e' },
    { name: 'Mauve', hex: '#a46d7a' },
    { name: 'Cocoa', hex: '#7d4a42' },
  ],
  blush: [
    { name: 'Soft peach', hex: '#cfaaa1' },
    { name: 'Pink veil', hex: '#d38fa0' },
    { name: 'Apricot', hex: '#d9a77d' },
    { name: 'Plum flush', hex: '#a9697d' },
    { name: 'Warm rose', hex: '#bd7a72' },
  ],
  eyeshadow: [
    { name: 'Sage', hex: '#8d9fb7' },
    { name: 'Bronze', hex: '#9a7355' },
    { name: 'Taupe', hex: '#887b73' },
    { name: 'Champagne', hex: '#d7be85' },
    { name: 'Plum', hex: '#6d5772' },
    { name: 'Cocoa', hex: '#5d4b45' },
  ],
};

export const DEFAULT_EFFECTS: Effects = {
  lipstick: { enabled: false, shade: SHADES.lipstick[0].hex, intensity: 0.65 },
  blush: { enabled: false, shade: SHADES.blush[0].hex, intensity: 0.45 },
  eyeshadow: { enabled: false, shade: SHADES.eyeshadow[0].hex, intensity: 0.55 },
};

// Follow the contours in MediaPipe's FACE_LANDMARKS_LIPS and upper eye connections.
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const INNER_LIPS = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
const LEFT_LID = [33, 246, 161, 160, 159, 158, 157, 173, 133];
const LEFT_BROW = [70, 63, 105, 66, 107];
const RIGHT_LID = [362, 398, 384, 385, 386, 387, 388, 466, 263];
const RIGHT_BROW = [300, 293, 334, 296, 336];

export type Regions = {
  lips: Point[];
  mouth: Point[];
  blush: { left: { x: number; y: number; rx: number; ry: number }; right: { x: number; y: number; rx: number; ry: number } };
  eyeshadow: { left: Point[]; right: Point[] };
};

function at(points: Point[], index: number): Point | undefined {
  return points[index];
}

function scaled(point: Point | undefined, width: number, height: number): Point | null {
  return point ? { x: point.x * width, y: point.y * height, z: point.z ?? 0 } : null;
}

function chain(points: Point[], indexes: number[], width: number, height: number): Point[] {
  return indexes.map(index => scaled(at(points, index), width, height)).filter((point): point is Point => point !== null);
}

function distance(a: Point | null, b: Point | null): number {
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
}

function lidBand(points: Point[], lid: number[], brow: number[], width: number, height: number): Point[] {
  const lower = chain(points, lid, width, height);
  const browPoints = chain(points, brow, width, height);
  if (!lower.length || !browPoints.length) return [];
  const browY = browPoints.reduce((sum, point) => sum + point.y, 0) / browPoints.length;
  const upper = lower.map(point => ({ x: point.x, y: point.y - Math.max(0, point.y - browY) * 0.45 }));
  return [...lower, ...upper.reverse()];
}

export function landmarkRegions(points: Point[], width: number, height: number): Regions {
  const leftCenter = scaled(at(points, 118), width, height);
  const rightCenter = scaled(at(points, 347), width, height);
  const leftRadius = distance(scaled(at(points, 117), width, height), scaled(at(points, 119), width, height)) || width * 0.045;
  const rightRadius = distance(scaled(at(points, 346), width, height), scaled(at(points, 348), width, height)) || width * 0.045;
  return {
    lips: chain(points, LIPS, width, height),
    mouth: chain(points, INNER_LIPS, width, height),
    blush: {
      left: { x: leftCenter?.x ?? width * 0.32, y: leftCenter?.y ?? height * 0.58, rx: leftRadius * 1.25, ry: leftRadius * 0.75 },
      right: { x: rightCenter?.x ?? width * 0.68, y: rightCenter?.y ?? height * 0.58, rx: rightRadius * 1.25, ry: rightRadius * 0.75 },
    },
    eyeshadow: {
      left: lidBand(points, LEFT_LID, LEFT_BROW, width, height),
      right: lidBand(points, RIGHT_LID, RIGHT_BROW, width, height),
    },
  };
}

function traceContour(ctx: CanvasRenderingContext2D, points: Point[]): void {
  if (points.length < 3) return;
  ctx.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
  ctx.closePath();
}

export function fillPolygon(ctx: CanvasRenderingContext2D, points: Point[]): void {
  ctx.beginPath();
  traceContour(ctx, points);
  ctx.fill();
}

function paint(ctx: CanvasRenderingContext2D, effect: Effect, factor: number, draw: () => void): void {
  if (!effect.enabled || effect.intensity <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, effect.intensity * factor));
  ctx.fillStyle = effect.shade;
  draw();
  ctx.restore();
}

export function drawMakeup(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  landmarks: Point[],
  effects: Effects,
  width: number,
  height: number,
  showMakeup = true,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  if (!showMakeup || landmarks.length < 400) return;

  const regions = landmarkRegions(landmarks, width, height);
  paint(ctx, effects.eyeshadow, 0.42, () => {
    ctx.filter = `blur(${Math.max(1, width * 0.004)}px)`;
    fillPolygon(ctx, regions.eyeshadow.left);
    fillPolygon(ctx, regions.eyeshadow.right);
  });
  paint(ctx, effects.blush, 0.34, () => {
    ctx.filter = `blur(${Math.max(2, width * 0.012)}px)`;
    for (const cheek of [regions.blush.left, regions.blush.right]) {
      ctx.beginPath();
      ctx.ellipse(cheek.x, cheek.y, cheek.rx, cheek.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  paint(ctx, effects.lipstick, 0.58, () => {
    ctx.filter = `blur(${Math.max(0.5, width * 0.0015)}px)`;
    ctx.beginPath();
    traceContour(ctx, regions.lips);
    traceContour(ctx, regions.mouth);
    ctx.fill('evenodd');
  });
  ctx.filter = 'none';
}
