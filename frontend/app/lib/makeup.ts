export type Category = 'lipstick' | 'blush' | 'eyeshadow' | 'eyeliner' | 'highlighter' | 'contour';
export type Point = { x: number; y: number; z?: number };
export type Finish = 'matte' | 'satin' | 'gloss';
export type Undertone = 'warm' | 'cool' | 'neutral' | 'olive';
export type Shade = { name: string; hex: string; undertone: Undertone };
export type Complexion = { undertone: Undertone; luminance: number; boost: number };
export type Effect = { enabled: boolean; shade: string; intensity: number; finish: Finish };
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

export const SHADES: Record<Category, Shade[]> = {
  lipstick: [
    { name: 'Rosewood', hex: '#9b4943', undertone: 'neutral' },
    { name: 'Brick', hex: '#b45b45', undertone: 'warm' },
    { name: 'Berry', hex: '#8d3b56', undertone: 'cool' },
    { name: 'Coral', hex: '#c96f5e', undertone: 'warm' },
    { name: 'Mauve', hex: '#a46d7a', undertone: 'cool' },
    { name: 'Cocoa', hex: '#7d4a42', undertone: 'warm' },
    { name: 'Terracotta', hex: '#b85c38', undertone: 'warm' },
    { name: 'Plum wine', hex: '#6e2f45', undertone: 'cool' },
    { name: 'Olive nude', hex: '#9d7a5f', undertone: 'olive' },
  ],
  blush: [
    { name: 'Soft peach', hex: '#cfaaa1', undertone: 'warm' },
    { name: 'Pink veil', hex: '#d38fa0', undertone: 'cool' },
    { name: 'Apricot', hex: '#d9a77d', undertone: 'warm' },
    { name: 'Plum flush', hex: '#a9697d', undertone: 'cool' },
    { name: 'Warm rose', hex: '#bd7a72', undertone: 'warm' },
    { name: 'Olive bronze', hex: '#b08a62', undertone: 'olive' },
    { name: 'Neutral clay', hex: '#b98d82', undertone: 'neutral' },
  ],
  eyeshadow: [
    { name: 'Sage', hex: '#8d9fb7', undertone: 'cool' },
    { name: 'Bronze', hex: '#9a7355', undertone: 'warm' },
    { name: 'Taupe', hex: '#887b73', undertone: 'neutral' },
    { name: 'Champagne', hex: '#d7be85', undertone: 'warm' },
    { name: 'Plum', hex: '#6d5772', undertone: 'cool' },
    { name: 'Cocoa', hex: '#5d4b45', undertone: 'warm' },
    { name: 'Olive smoke', hex: '#6f7452', undertone: 'olive' },
    { name: 'Rose gold', hex: '#c08a7a', undertone: 'warm' },
  ],
  eyeliner: [
    { name: 'Soft brown', hex: '#4a2f2a', undertone: 'warm' },
    { name: 'Espresso', hex: '#2e211f', undertone: 'neutral' },
    { name: 'Charcoal', hex: '#2b2b2f', undertone: 'neutral' },
    { name: 'Plum ink', hex: '#4a2b42', undertone: 'cool' },
    { name: 'Olive', hex: '#3f4430', undertone: 'olive' },
    { name: 'Navy', hex: '#26334d', undertone: 'cool' },
  ],
  highlighter: [
    { name: 'Pearl', hex: '#f2e3cf', undertone: 'neutral' },
    { name: 'Champagne', hex: '#e8cda4', undertone: 'warm' },
    { name: 'Rose glow', hex: '#e8c6c2', undertone: 'cool' },
    { name: 'Bronze glow', hex: '#c99b73', undertone: 'warm' },
    { name: 'Cool light', hex: '#dce3ea', undertone: 'cool' },
    { name: 'Golden olive', hex: '#d6c38a', undertone: 'olive' },
  ],
  contour: [
    { name: 'Warm taupe', hex: '#8a6b5a', undertone: 'warm' },
    { name: 'Cool shadow', hex: '#6d625f', undertone: 'cool' },
    { name: 'Cocoa', hex: '#6b4b3d', undertone: 'warm' },
    { name: 'Soft bronze', hex: '#9a7458', undertone: 'warm' },
    { name: 'Neutral ash', hex: '#7a716c', undertone: 'neutral' },
  ],
};

export type ProductGuide = { product: string; finish: string; coverage: string; tool: string; tip: string; lookFor: string[] };

const PRODUCT_BASE: Record<Category, Pick<ProductGuide, 'product' | 'coverage' | 'tool'>> = {
  lipstick: { product: 'Lipstick, lip tint or gloss', coverage: 'Medium to full', tool: 'Lip brush or the bullet' },
  blush: { product: 'Cheek colour', coverage: 'Sheer to medium', tool: 'Fluffy brush or damp sponge' },
  eyeshadow: { product: 'Eyeshadow', coverage: 'Buildable', tool: 'Blending brush' },
  eyeliner: { product: 'Eyeliner', coverage: 'Precise', tool: 'Fine liner brush' },
  highlighter: { product: 'Highlighter or luminizer', coverage: 'Light-catching', tool: 'Fan brush or fingertips' },
  contour: { product: 'Contour or bronzer', coverage: 'Sheer, buildable', tool: 'Angled brush' },
};

const FINISH_DETAIL: Record<Finish, Pick<ProductGuide, 'finish' | 'tip'>> = {
  matte: { finish: 'Matte', tip: 'Use thin layers and blend the edges before adding more. Set with a light powder.' },
  satin: { finish: 'Satin', tip: 'Satin catches light without looking wet. Build slowly with a clean brush.' },
  gloss: { finish: 'Gloss', tip: 'Place product in the centre and press with fingertips for a soft shine.' },
};

const LOOK_FOR: Record<Category, Record<Finish, string[]>> = {
  lipstick: {
    matte: ['matte bullet', 'liquid lipstick', 'lip liner'],
    satin: ['satin bullet', 'tinted balm', 'lip liner'],
    gloss: ['lip gloss', 'gloss hybrid', 'lip liner'],
  },
  blush: {
    matte: ['powder blush', 'matte cream blush'],
    satin: ['cream-to-powder blush', 'satin powder blush'],
    gloss: ['cream blush', 'cheek tint'],
  },
  eyeshadow: {
    matte: ['matte pressed shadow', 'eyeshadow primer'],
    satin: ['satin shimmer shadow', 'flat shader brush'],
    gloss: ['cream shadow', 'eye gloss'],
  },
  eyeliner: {
    matte: ['pencil liner', 'gel liner'],
    satin: ['gel liner', 'kohl pencil'],
    gloss: ['liquid liner', 'vinyl liner'],
  },
  highlighter: {
    matte: ['liquid luminizer', 'mixing medium'],
    satin: ['powder highlighter', 'satin cream'],
    gloss: ['cream highlighter', 'highlighting balm'],
  },
  contour: {
    matte: ['matte contour stick', 'contour powder'],
    satin: ['satin bronzer', 'cream bronzer'],
    gloss: ['cream bronzer', 'glow bronzer'],
  },
};

export function productGuide(category: Category, finish: Finish): ProductGuide {
  return { ...PRODUCT_BASE[category], ...FINISH_DETAIL[finish], lookFor: LOOK_FOR[category][finish] };
}

export const DEFAULT_EFFECTS: Effects = {
  lipstick: { enabled: false, shade: SHADES.lipstick[0].hex, intensity: 0.8, finish: 'satin' },
  blush: { enabled: false, shade: SHADES.blush[0].hex, intensity: 0.62, finish: 'matte' },
  eyeshadow: { enabled: false, shade: SHADES.eyeshadow[0].hex, intensity: 0.72, finish: 'satin' },
  eyeliner: { enabled: false, shade: SHADES.eyeliner[0].hex, intensity: 0.78, finish: 'matte' },
  highlighter: { enabled: false, shade: SHADES.highlighter[0].hex, intensity: 0.52, finish: 'gloss' },
  contour: { enabled: false, shade: SHADES.contour[0].hex, intensity: 0.46, finish: 'matte' },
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
  const leftCheek = scaled(at(points, 205), width, height);
  const rightCheek = scaled(at(points, 425), width, height);
  const leftBone = scaled(at(points, 50), width, height);
  const rightBone = scaled(at(points, 280), width, height);
  const leftRadius = distance(scaled(at(points, 117), width, height), scaled(at(points, 119), width, height)) || width * 0.045;
  const rightRadius = distance(scaled(at(points, 346), width, height), scaled(at(points, 348), width, height)) || width * 0.045;
  return {
    lips: chain(points, LIPS, width, height),
    mouth: chain(points, INNER_LIPS, width, height),
    blush: {
      left: { x: leftCheek?.x ?? width * 0.34, y: leftCheek?.y ?? height * 0.56, rx: leftRadius * 0.95, ry: leftRadius * 0.62 },
      right: { x: rightCheek?.x ?? width * 0.66, y: rightCheek?.y ?? height * 0.56, rx: rightRadius * 0.95, ry: rightRadius * 0.62 },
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
      left: { x: leftBone?.x ?? width * 0.33, y: (leftBone?.y ?? height * 0.5) - leftRadius * 0.08, rx: leftRadius * 0.9, ry: leftRadius * 0.35, rotation: -0.15 },
      right: { x: rightBone?.x ?? width * 0.67, y: (rightBone?.y ?? height * 0.5) - rightRadius * 0.08, rx: rightRadius * 0.9, ry: rightRadius * 0.35, rotation: 0.15 },
      nose: chain(points, [168, 6, 197, 195, 5, 4, 1, 2], width, height),
    },
    contour: {
      left: { x: (leftCheek?.x ?? width * 0.34) - leftRadius * 0.55, y: (leftCheek?.y ?? height * 0.56) + leftRadius * 0.15, rx: leftRadius * 0.72, ry: leftRadius * 1.25, rotation: -0.2 },
      right: { x: (rightCheek?.x ?? width * 0.66) + rightRadius * 0.55, y: (rightCheek?.y ?? height * 0.56) + rightRadius * 0.15, rx: rightRadius * 0.72, ry: rightRadius * 1.25, rotation: 0.2 },
      jaw: chain(points, [234, 93, 132, 58, 172, 136, 150, 149, 176, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454], width, height),
    },
  };
}

export function estimateComplexion(ctx: CanvasRenderingContext2D, points: Point[], width: number, height: number): Complexion | null {
  if (typeof ctx.getImageData !== 'function') return null;
  const radius = Math.max(2, Math.round(width * .006));
  const pixels: [number, number, number][] = [];
  for (const index of [205, 425, 10, 152]) {
    const point = scaled(at(points, index), width, height);
    if (!point) continue;
    const x = Math.round(Math.min(width - 1, Math.max(0, point.x)));
    const y = Math.round(Math.min(height - 1, Math.max(0, point.y)));
    const left = Math.max(0, x - radius), top = Math.max(0, y - radius);
    const size = Math.max(1, Math.min(radius * 2 + 1, width - left, height - top));
    try {
      const data = ctx.getImageData(left, top, size, size).data;
      for (let offset = 0; offset < data.length; offset += 4) {
        if (data[offset + 3] < 128) continue;
        const value = .299 * data[offset] + .587 * data[offset + 1] + .114 * data[offset + 2];
        if (value < 25 || value > 250) continue;
        pixels.push([data[offset], data[offset + 1], data[offset + 2]]);
      }
    } catch {
      return null;
    }
  }
  if (!pixels.length) return null;
  const channel = (index: number) => pixels.reduce((sum, pixel) => sum + pixel[index], 0) / pixels.length;
  const r = channel(0), g = channel(1), b = channel(2);
  const luminance = .299 * r + .587 * g + .114 * b;
  const warmth = r - b;
  const undertone: Undertone = g > r * .72 && b < r * .58 ? 'olive' : warmth > 42 ? 'warm' : warmth < 18 ? 'cool' : 'neutral';
  const boost = Math.min(1.35, Math.max(.9, 1 + (180 - luminance) / 255 * .5));
  return { undertone, luminance: Math.round(luminance), boost: Math.round(boost * 100) / 100 };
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
): Complexion | null {
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  if (!showMakeup || landmarks.length < 400) return null;

  const regions = landmarkRegions(landmarks, width, height);
  const complexion = estimateComplexion(ctx, landmarks, width, height);
  const boost = complexion?.boost ?? 1;
  const apply = (effect: Effect, factor: number, composite: GlobalCompositeOperation, draw: () => void): void =>
    withEffect(ctx, effect, factor * boost, composite, draw);
  apply(effects.contour, 0.52, 'multiply', () => {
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

  apply(effects.blush, 0.62, 'multiply', () => {
    ctx.filter = `blur(${Math.max(2, width * 0.012)}px)`;
    paintEllipse(ctx, regions.blush.left, effects.blush.shade);
    paintEllipse(ctx, regions.blush.right, effects.blush.shade);
  });

  apply(effects.highlighter, 0.72, 'screen', () => {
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

  apply(effects.eyeshadow, 0.76, 'multiply', () => {
    ctx.filter = `blur(${Math.max(1, width * 0.005)}px)`;
    fillPolygon(ctx, regions.eyeshadow.left);
    fillPolygon(ctx, regions.eyeshadow.right);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha *= effects.eyeshadow.finish === 'gloss' ? .55 : effects.eyeshadow.finish === 'satin' ? .35 : .12;
    fillPolygon(ctx, regions.eyeshadow.left);
    fillPolygon(ctx, regions.eyeshadow.right);
  });

  apply(effects.eyeliner, 0.95, 'source-over', () => {
    ctx.filter = `blur(${Math.max(0.2, width * 0.0004)}px)`;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.2, width * 0.0024);
    const strokeLids = () => {
      for (const [lid, side] of [[regions.eyeliner.left, -1], [regions.eyeliner.right, 1]] as const) {
        if (lid.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(lid[0].x, lid[0].y);
        for (const point of lid.slice(1)) ctx.lineTo(point.x, point.y);
        ctx.stroke();
        const outer = side < 0 ? lid[0] : lid[lid.length - 1];
        ctx.beginPath();
        ctx.moveTo(outer.x, outer.y);
        ctx.lineTo(outer.x + side * width * 0.01, outer.y - height * 0.005);
        ctx.stroke();
      }
    };
    strokeLids();
    if (effects.eyeliner.finish !== 'matte') {
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha *= effects.eyeliner.finish === 'gloss' ? .5 : .24;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth *= .35;
      strokeLids();
    }
  });

  const fillLips = () => {
    ctx.beginPath();
    traceContour(ctx, regions.lips);
    traceContour(ctx, regions.mouth);
    ctx.fill('evenodd');
  };
  apply(effects.lipstick, 0.68, 'color', () => {
    ctx.filter = `blur(${Math.max(0.35, width * 0.001)}px)`;
    fillLips();
  });
  apply(effects.lipstick, 0.3, 'multiply', () => {
    ctx.filter = `blur(${Math.max(0.35, width * 0.001)}px)`;
    fillLips();
  });

  const mouthCenter = average(regions.mouth);
  const lowerLip = mouthCenter ? average(regions.lips.filter(point => point.y > mouthCenter.y)) : null;
  const shine = effects.lipstick.finish === 'gloss' ? .45 : effects.lipstick.finish === 'satin' ? .22 : 0;
  if (effects.lipstick.enabled && lowerLip && shine > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(0.42, effects.lipstick.intensity * boost * shine);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(lowerLip.x, lowerLip.y + height * 0.002, width * 0.008, height * 0.0028, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.filter = 'none';
  return complexion;
}
