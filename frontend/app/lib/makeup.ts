export type Category = 'lipstick' | 'blush' | 'eyeshadow' | 'eyeliner' | 'highlighter' | 'contour';
export type Point = { x: number; y: number; z?: number };
export type Effect = { enabled: boolean; shade: string; intensity: number };
export type Effects = Record<Category, Effect>;

export const CATEGORIES: Category[] = ['lipstick', 'blush', 'eyeshadow', 'eyeliner', 'highlighter', 'contour'];

export const LABELS: Record<Category, string> = {
  lipstick: 'Lipstick',
  blush: 'Blush',
  eyeshadow: 'Eyeshadow',
  eyeliner: 'Eyeliner',
  highlighter: 'Highlighter',
  contour: 'Contour',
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
  eyeliner: [
    { name: 'Soft brown', hex: '#4a2f2a' },
    { name: 'Espresso', hex: '#2e211f' },
    { name: 'Charcoal', hex: '#2b2b2f' },
    { name: 'Plum ink', hex: '#4a2b42' },
    { name: 'Olive', hex: '#3f4430' },
    { name: 'Navy', hex: '#26334d' },
  ],
  highlighter: [
    { name: 'Pearl', hex: '#f2e3cf' },
    { name: 'Champagne', hex: '#e8cda4' },
    { name: 'Rose glow', hex: '#e8c6c2' },
    { name: 'Bronze glow', hex: '#c99b73' },
    { name: 'Cool light', hex: '#dce3ea' },
  ],
  contour: [
    { name: 'Warm taupe', hex: '#8a6b5a' },
    { name: 'Cool shadow', hex: '#6d625f' },
    { name: 'Cocoa', hex: '#6b4b3d' },
    { name: 'Soft bronze', hex: '#9a7458' },
  ],
};

export const DEFAULT_EFFECTS: Effects = {
  lipstick: { enabled: false, shade: SHADES.lipstick[0].hex, intensity: 0.65 },
  blush: { enabled: false, shade: SHADES.blush[0].hex, intensity: 0.45 },
  eyeshadow: { enabled: false, shade: SHADES.eyeshadow[0].hex, intensity: 0.55 },
  eyeliner: { enabled: false, shade: SHADES.eyeliner[0].hex, intensity: 0.6 },
  highlighter: { enabled: false, shade: SHADES.highlighter[0].hex, intensity: 0.35 },
  contour: { enabled: false, shade: SHADES.contour[0].hex, intensity: 0.3 },
};

// Follow the contours in MediaPipe's FACE_LANDMARKS_LIPS and upper eye connections.
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const INNER_LIPS = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
const LEFT_LID = [33, 246, 161, 160, 159, 158, 157, 173, 133];
const LEFT_BROW = [70, 63, 105, 66, 107];
const RIGHT_LID = [362, 398, 384, 385, 386, 387, 388, 466, 263];
const RIGHT_BROW = [300, 293, 334, 296, 336];

export type Ellipse = { x: number; y: number; rx: number; ry: number; rotation?: number };

export type Regions = {
  lips: Point[];
  mouth: Point[];
  blush: { left: Ellipse; right: Ellipse };
  eyeshadow: { left: Point[]; right: Point[] };
  eyeliner: { left: Point[]; right: Point[] };
  highlighter: { left: Ellipse; right: Ellipse; nose: Point[] };
  contour: { left: Ellipse; right: Ellipse; jaw: Point[] };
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
    eyeliner: {
      left: chain(points, LEFT_LID, width, height),
      right: chain(points, RIGHT_LID, width, height),
    },
    highlighter: {
      left: { x: (leftCenter?.x ?? width * 0.32) - leftRadius * 0.15, y: (leftCenter?.y ?? height * 0.58) - leftRadius * 0.85, rx: leftRadius * 1.1, ry: leftRadius * 0.42, rotation: -0.15 },
      right: { x: (rightCenter?.x ?? width * 0.68) + rightRadius * 0.15, y: (rightCenter?.y ?? height * 0.58) - rightRadius * 0.85, rx: rightRadius * 1.1, ry: rightRadius * 0.42, rotation: 0.15 },
      nose: chain(points, [168, 6, 197, 195, 5, 4, 1, 2], width, height),
    },
    contour: {
      left: { x: (leftCenter?.x ?? width * 0.32) - leftRadius * 0.65, y: (leftCenter?.y ?? height * 0.58) + leftRadius * 0.25, rx: leftRadius * 0.85, ry: leftRadius * 1.55, rotation: -0.25 },
      right: { x: (rightCenter?.x ?? width * 0.68) + rightRadius * 0.65, y: (rightCenter?.y ?? height * 0.58) + rightRadius * 0.25, rx: rightRadius * 0.85, ry: rightRadius * 1.55, rotation: 0.25 },
      jaw: chain(points, [234, 93, 132, 58, 172, 136, 150, 149, 176, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454], width, height),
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

function withEffect(
  ctx: CanvasRenderingContext2D,
  effect: Effect,
  factor: number,
  composite: GlobalCompositeOperation,
  draw: () => void,
): void {
  if (!effect.enabled || effect.intensity <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, effect.intensity * factor));
  ctx.globalCompositeOperation = composite;
  ctx.fillStyle = effect.shade;
  ctx.strokeStyle = effect.shade;
  draw();
  ctx.restore();
}

function fade(hex: string, opacity: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) return hex;
  const value = parseInt(match[1], 16);
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${opacity})`;
}

function paintEllipse(ctx: CanvasRenderingContext2D, ellipse: Ellipse, shade: string, core = 0.6): void {
  const radius = Math.max(ellipse.rx, ellipse.ry);
  const gradient = ctx.createRadialGradient(ellipse.x, ellipse.y, radius * 0.05, ellipse.x, ellipse.y, radius);
  gradient.addColorStop(0, shade);
  gradient.addColorStop(core, shade);
  gradient.addColorStop(1, fade(shade, 0));
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(ellipse.x, ellipse.y, ellipse.rx, ellipse.ry, ellipse.rotation ?? 0, 0, Math.PI * 2);
  ctx.fill();
}

function average(points: Point[]): Point | null {
  if (!points.length) return null;
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  };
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
  withEffect(ctx, effects.contour, 0.34, 'multiply', () => {
    ctx.filter = `blur(${Math.max(3, width * 0.014)}px)`;
    paintEllipse(ctx, regions.contour.left, effects.contour.shade);
    paintEllipse(ctx, regions.contour.right, effects.contour.shade);
    if (regions.contour.jaw.length > 2) {
      ctx.lineWidth = Math.max(1, width * 0.006);
      ctx.beginPath();
      ctx.moveTo(regions.contour.jaw[0].x, regions.contour.jaw[0].y);
      for (const point of regions.contour.jaw.slice(1)) ctx.lineTo(point.x, point.y);
      ctx.stroke();
    }
  });

  withEffect(ctx, effects.blush, 0.4, 'multiply', () => {
    ctx.filter = `blur(${Math.max(2, width * 0.012)}px)`;
    paintEllipse(ctx, regions.blush.left, effects.blush.shade);
    paintEllipse(ctx, regions.blush.right, effects.blush.shade);
  });

  withEffect(ctx, effects.highlighter, 0.5, 'screen', () => {
    ctx.filter = `blur(${Math.max(2, width * 0.01)}px)`;
    paintEllipse(ctx, regions.highlighter.left, effects.highlighter.shade, 0.35);
    paintEllipse(ctx, regions.highlighter.right, effects.highlighter.shade, 0.35);
    if (regions.highlighter.nose.length > 2) {
      ctx.lineWidth = Math.max(1, width * 0.004);
      ctx.beginPath();
      ctx.moveTo(regions.highlighter.nose[0].x, regions.highlighter.nose[0].y);
      for (const point of regions.highlighter.nose.slice(1)) ctx.lineTo(point.x, point.y);
      ctx.stroke();
    }
  });

  withEffect(ctx, effects.eyeshadow, 0.5, 'multiply', () => {
    ctx.filter = `blur(${Math.max(1, width * 0.005)}px)`;
    fillPolygon(ctx, regions.eyeshadow.left);
    fillPolygon(ctx, regions.eyeshadow.right);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha *= 0.4;
    fillPolygon(ctx, regions.eyeshadow.left);
    fillPolygon(ctx, regions.eyeshadow.right);
  });

  withEffect(ctx, effects.eyeliner, 0.82, 'source-over', () => {
    ctx.filter = `blur(${Math.max(0.4, width * 0.0008)}px)`;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, width * 0.0032);
    for (const lid of [regions.eyeliner.left, regions.eyeliner.right]) {
      if (lid.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(lid[0].x, lid[0].y);
      for (const point of lid.slice(1)) ctx.lineTo(point.x, point.y);
      ctx.stroke();
    }
  });

  withEffect(ctx, effects.lipstick, 0.64, 'multiply', () => {
    ctx.filter = `blur(${Math.max(0.5, width * 0.0015)}px)`;
    ctx.beginPath();
    traceContour(ctx, regions.lips);
    traceContour(ctx, regions.mouth);
    ctx.fill('evenodd');
  });

  const mouthCenter = average(regions.mouth);
  const lowerLip = mouthCenter ? average(regions.lips.filter(point => point.y > mouthCenter.y)) : null;
  if (effects.lipstick.enabled && lowerLip) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(0.32, effects.lipstick.intensity * 0.4);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(lowerLip.x, lowerLip.y, width * 0.012, height * 0.004, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.filter = 'none';
}
