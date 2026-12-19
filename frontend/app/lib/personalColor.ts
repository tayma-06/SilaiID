import { SHADES } from './makeup';
import type { Category, Point, Undertone } from './makeup';

export type Family = 'Spring' | 'Summer' | 'Autumn' | 'Winter';
export type Subtype = 'Light Spring' | 'Warm Spring' | 'Bright Spring' | 'Light Summer' | 'Cool Summer' | 'Soft Summer' | 'Soft Autumn' | 'Warm Autumn' | 'Deep Autumn' | 'Deep Winter' | 'Cool Winter' | 'Bright Winter';
export type PaletteColor = { name: string; hex: string };
export type PaletteDefinition = { subtype: Subtype; family: Family; traits: string; sourceUrl: string; colors: PaletteColor[] };

export const PALETTE_SOURCE = 'https://coloranalyzerquiz.com/seasonal-color-palettes';
export const COLOR_CAVEAT = 'Seasonal palettes are styling frameworks, not scientific undertone or skin-tone classifications. Lighting, white balance and makeup affect how colors appear.';
export const FAMILIES: Family[] = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SUBTYPES: Subtype[] = ['Light Spring', 'Warm Spring', 'Bright Spring', 'Light Summer', 'Cool Summer', 'Soft Summer', 'Soft Autumn', 'Warm Autumn', 'Deep Autumn', 'Deep Winter', 'Cool Winter', 'Bright Winter'];

export function paletteUndertone(subtype?: Subtype): Undertone | null {
  if (!subtype) return null;
  if (subtype.includes('Soft')) return 'neutral';
  const family = PALETTES[subtype]?.family;
  return family === 'Spring' || family === 'Autumn' ? 'warm' : family ? 'cool' : null;
}

export const PALETTES: Record<Subtype, PaletteDefinition> = {
  'Light Spring': {
    subtype: 'Light Spring', family: 'Spring', traits: 'Light · Warm', sourceUrl: PALETTE_SOURCE,
    colors: [
      { name: 'Peach', hex: '#FFCBA4' }, { name: 'Light coral', hex: '#F4A28C' }, { name: 'Warm pink', hex: '#F7A1A1' },
      { name: 'Buttercup yellow', hex: '#F9E07F' }, { name: 'Light aqua', hex: '#A8E0D4' }, { name: 'Light turquoise', hex: '#7FD6CB' },
      { name: 'Mint green', hex: '#B5E3B0' }, { name: 'Light warm green', hex: '#A9D18E' }, { name: 'Periwinkle', hex: '#A7B5E8' },
      { name: 'Light camel', hex: '#D9B48F' }, { name: 'Ivory', hex: '#FFF4DE' }, { name: 'Warm light grey', hex: '#D6CFC4' },
    ],
  },
  'Warm Spring': {
    subtype: 'Warm Spring', family: 'Spring', traits: 'Warm · Clear', sourceUrl: PALETTE_SOURCE,
    colors: [
      { name: 'Golden yellow', hex: '#F4B43A' }, { name: 'Coral', hex: '#F2795B' }, { name: 'Warm orange', hex: '#F58A3C' },
      { name: 'Tomato red', hex: '#E5533D' }, { name: 'Turquoise', hex: '#2EC4B6' }, { name: 'Warm aqua', hex: '#3BB8B0' },
      { name: 'Grass green', hex: '#7CB342' }, { name: 'Olive green', hex: '#8A9A3B' }, { name: 'Camel', hex: '#C9A06B' },
      { name: 'Golden brown', hex: '#A8743A' }, { name: 'Ivory', hex: '#FFF1D6' }, { name: 'Warm beige', hex: '#E6CFA7' },
    ],
  },
  'Bright Spring': {
    subtype: 'Bright Spring', family: 'Spring', traits: 'Bright · Warm', sourceUrl: PALETTE_SOURCE,
    colors: [
      { name: 'Poppy red', hex: '#E63946' }, { name: 'Vivid coral', hex: '#FF6F59' }, { name: 'Hot coral pink', hex: '#FF5C8A' },
      { name: 'Bright yellow', hex: '#FFD23F' }, { name: 'Kelly green', hex: '#2BA84A' }, { name: 'Bright teal', hex: '#00A896' },
      { name: 'Bright aqua', hex: '#00B4D8' }, { name: 'Cobalt blue', hex: '#1F5FBF' }, { name: 'Violet', hex: '#8E44AD' },
      { name: 'Bright navy', hex: '#1B3A6B' }, { name: 'Clear white', hex: '#FFFDF7' }, { name: 'Charcoal', hex: '#36454F' },
    ],
  },
  'Light Summer': {
    subtype: 'Light Summer', family: 'Summer', traits: 'Light · Cool', sourceUrl: PALETTE_SOURCE,
    colors: [
      { name: 'Powder blue', hex: '#B9D6F2' }, { name: 'Sky blue', hex: '#9CC3E6' }, { name: 'Lavender', hex: '#CDB4DB' },
      { name: 'Lilac', hex: '#C8A2C8' }, { name: 'Soft rose', hex: '#F1C0CB' }, { name: 'Light raspberry', hex: '#E89AB3' },
      { name: 'Mint', hex: '#BFE3D0' }, { name: 'Seafoam', hex: '#9FD8C8' }, { name: 'Periwinkle', hex: '#A3B4E6' },
      { name: 'Light grey', hex: '#D9D9E0' }, { name: 'Soft white', hex: '#F8F8F6' }, { name: 'Cool taupe', hex: '#BDB2AA' },
    ],
  },
  'Cool Summer': {
    subtype: 'Cool Summer', family: 'Summer', traits: 'Cool · Soft', sourceUrl: PALETTE_SOURCE,
    colors: [
      { name: 'Rose pink', hex: '#E58FAF' }, { name: 'Raspberry', hex: '#C2457A' }, { name: 'Watermelon', hex: '#E05A7A' },
      { name: 'Periwinkle', hex: '#8E9AE6' }, { name: 'Cornflower blue', hex: '#6495ED' }, { name: 'Cool blue', hex: '#5C8BC6' },
      { name: 'Soft navy', hex: '#3D4F7A' }, { name: 'Blue-green teal', hex: '#4A8C8C' }, { name: 'Spruce', hex: '#4F7A6E' },
      { name: 'Lavender', hex: '#B4A7D6' }, { name: 'Plum', hex: '#7D5A8C' }, { name: 'Blue-grey', hex: '#8C9BAB' },
    ],
  },
  'Soft Summer': {
    subtype: 'Soft Summer', family: 'Summer', traits: 'Soft · Cool', sourceUrl: PALETTE_SOURCE,
    colors: [
      { name: 'Dusty rose', hex: '#C9A0A6' }, { name: 'Rose-brown', hex: '#A47B78' }, { name: 'Muted berry', hex: '#8E5A6E' },
      { name: 'Mauve', hex: '#A88AA6' }, { name: 'Dusty lavender', hex: '#B6A6C9' }, { name: 'Slate blue', hex: '#6D8299' },
      { name: 'Denim', hex: '#5F7C9C' }, { name: 'Dusty teal', hex: '#5E8C8A' }, { name: 'Sage', hex: '#A3B18A' },
      { name: 'Eucalyptus', hex: '#8FA89A' }, { name: 'Taupe', hex: '#A39486' }, { name: 'Soft white', hex: '#F2EFEA' },
    ],
  },
  'Soft Autumn': {
    subtype: 'Soft Autumn', family: 'Autumn', traits: 'Soft · Warm', sourceUrl: PALETTE_SOURCE,
    colors: [
      { name: 'Camel', hex: '#C19A6B' }, { name: 'Warm taupe', hex: '#A68F7B' }, { name: 'Salmon', hex: '#E39B7B' },
      { name: 'Soft peach', hex: '#E8B49A' }, { name: 'Dusty coral', hex: '#D4826B' }, { name: 'Olive', hex: '#8A8B4E' },
      { name: 'Sage', hex: '#9CAF88' }, { name: 'Moss', hex: '#7E8C54' }, { name: 'Soft teal', hex: '#5F8D8B' },
      { name: 'Muted turquoise', hex: '#6FA3A0' }, { name: 'Khaki', hex: '#B5A57A' }, { name: 'Cream', hex: '#F3E9D2' },
    ],
  },
  'Warm Autumn': {
    subtype: 'Warm Autumn', family: 'Autumn', traits: 'Warm · Soft', sourceUrl: PALETTE_SOURCE,
    colors: [
      { name: 'Rust', hex: '#B7410E' }, { name: 'Pumpkin', hex: '#E07B24' }, { name: 'Burnt orange', hex: '#CC5500' },
      { name: 'Mustard', hex: '#D4A017' }, { name: 'Golden yellow', hex: '#E1AD01' }, { name: 'Olive', hex: '#708238' },
      { name: 'Moss green', hex: '#6B7D2E' }, { name: 'Teal', hex: '#2A7F7A' }, { name: 'Turquoise', hex: '#30A39A' },
      { name: 'Tomato red', hex: '#D1452B' }, { name: 'Chocolate brown', hex: '#5C3A21' }, { name: 'Camel', hex: '#C19A6B' },
    ],
  },
  'Deep Autumn': {
    subtype: 'Deep Autumn', family: 'Autumn', traits: 'Deep · Warm', sourceUrl: PALETTE_SOURCE,
    colors: [
      { name: 'Chocolate', hex: '#5C3A21' }, { name: 'Espresso', hex: '#3B2416' }, { name: 'Burgundy', hex: '#7B1E2B' },
      { name: 'Brick red', hex: '#9C3D2E' }, { name: 'Tomato red', hex: '#C1372B' }, { name: 'Burnt orange', hex: '#B8541B' },
      { name: 'Mustard', hex: '#C79A1E' }, { name: 'Forest green', hex: '#2E5939' }, { name: 'Olive', hex: '#5E6B2E' },
      { name: 'Deep teal', hex: '#145C63' }, { name: 'Aubergine', hex: '#4B2E43' }, { name: 'Warm charcoal', hex: '#3E3A36' },
    ],
  },
  'Deep Winter': {
    subtype: 'Deep Winter', family: 'Winter', traits: 'Deep · Cool', sourceUrl: PALETTE_SOURCE,
    colors: [
      { name: 'Black', hex: '#141414' }, { name: 'Charcoal', hex: '#333438' }, { name: 'Pure white', hex: '#FAFAFA' },
      { name: 'Burgundy', hex: '#6D0F2A' }, { name: 'True red', hex: '#C8102E' }, { name: 'Emerald', hex: '#00704A' },
      { name: 'Pine green', hex: '#01503F' }, { name: 'Navy', hex: '#14213D' }, { name: 'Royal purple', hex: '#4B2C82' },
      { name: 'Deep teal', hex: '#00585E' }, { name: 'Fuchsia', hex: '#C2185B' }, { name: 'Icy grey', hex: '#D8DCE3' },
    ],
  },
  'Cool Winter': {
    subtype: 'Cool Winter', family: 'Winter', traits: 'Cool · Clear', sourceUrl: PALETTE_SOURCE,
    colors: [
      { name: 'Pure white', hex: '#FAFAFA' }, { name: 'Black', hex: '#111111' }, { name: 'Icy blue', hex: '#BFE3F5' },
      { name: 'Icy pink', hex: '#F6D5E3' }, { name: 'Fuchsia', hex: '#D6177E' }, { name: 'True red', hex: '#C8102E' },
      { name: 'Royal blue', hex: '#2541B2' }, { name: 'Sapphire', hex: '#0F52BA' }, { name: 'Emerald', hex: '#009B77' },
      { name: 'Cool purple', hex: '#6A2C91' }, { name: 'Navy', hex: '#1B2A4A' }, { name: 'Silver grey', hex: '#A9AFB7' },
    ],
  },
  'Bright Winter': {
    subtype: 'Bright Winter', family: 'Winter', traits: 'Bright · Cool', sourceUrl: PALETTE_SOURCE,
    colors: [
      { name: 'Hot pink', hex: '#FF1F8E' }, { name: 'Magenta', hex: '#E0218A' }, { name: 'True red', hex: '#D7002E' },
      { name: 'Cobalt', hex: '#0047AB' }, { name: 'Electric blue', hex: '#0070FF' }, { name: 'Emerald', hex: '#009B77' },
      { name: 'Bright teal', hex: '#00A7A7' }, { name: 'Icy lemon', hex: '#F7F3A1' }, { name: 'Violet', hex: '#7F00FF' },
      { name: 'Black', hex: '#000000' }, { name: 'Optic white', hex: '#FFFFFF' }, { name: 'Charcoal', hex: '#2F3136' },
    ],
  },
};

export function familyOf(subtype: Subtype): Family {
  return PALETTES[subtype].family;
}

export function isValidHex(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

function rgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function distance(a: string, b: string): number {
  const left = rgb(a);
  const right = rgb(b);
  return Math.hypot(left[0] - right[0], left[1] - right[1], left[2] - right[2]);
}

const KEYWORDS: Record<Category, string[]> = {
  lipstick: ['red', 'coral', 'pink', 'rose', 'berry', 'raspberry', 'brick', 'tomato', 'fuchsia', 'magenta', 'mauve'],
  blush: ['pink', 'rose', 'peach', 'coral', 'apricot', 'mauve', 'warm'],
  eyeshadow: ['blue', 'green', 'teal', 'aqua', 'sage', 'olive', 'plum', 'violet', 'taupe', 'grey', 'brown', 'khaki', 'moss', 'navy', 'charcoal', 'espresso', 'chocolate'],
  eyeliner: ['brown', 'espresso', 'charcoal', 'plum', 'olive', 'navy', 'black', 'chocolate'],
  highlighter: ['champagne', 'pearl', 'gold', 'rose', 'bronze', 'cream', 'ivory'],
  contour: ['taupe', 'brown', 'bronze', 'cocoa', 'shadow', 'warm', 'cool'],
};

export function suggestedShades(subtype: Subtype, category: Category, limit = 4): { name: string; hex: string }[] {
  const palette = PALETTES[subtype];
  const candidates = palette.colors.filter(color => KEYWORDS[category].some(word => color.name.toLowerCase().includes(word)));
  const source = candidates.length >= 3 ? candidates : palette.colors;
  const preferred = paletteUndertone(subtype);
  return SHADES[category]
    .map(shade => ({
      shade,
      score: Math.min(...source.map(color => distance(shade.hex, color.hex))) + (preferred && shade.undertone !== preferred ? 24 : 0),
    }))
    .sort((left, right) => left.score - right.score)
    .slice(0, limit)
    .map(item => ({ name: item.shade.name, hex: item.shade.hex }));
}

export function comparisonPair(axis: 'warm-cool' | 'light-deep' | 'soft-bright'): { left: PaletteColor; right: PaletteColor; label: string } {
  const pairs: Record<typeof axis, { left: PaletteColor; right: PaletteColor; label: string }> = {
    'warm-cool': { left: PALETTES['Warm Spring'].colors[0], right: PALETTES['Cool Summer'].colors[0], label: 'Warmer golden yellow or cooler powder blue' },
    'light-deep': { left: PALETTES['Light Spring'].colors[10], right: PALETTES['Deep Winter'].colors[0], label: 'Light ivory or deep black' },
    'soft-bright': { left: PALETTES['Soft Summer'].colors[0], right: PALETTES['Bright Winter'].colors[0], label: 'Muted dusty rose or vivid hot pink' },
  };
  return pairs[axis];
}

function drawContained(ctx: CanvasRenderingContext2D, image: CanvasImageSource, x: number, y: number, width: number, height: number): { x: number; y: number; width: number; height: number } {
  const source = image as HTMLImageElement;
  const naturalWidth = source.naturalWidth || width;
  const naturalHeight = source.naturalHeight || height;
  const scale = Math.min(width / naturalWidth, height / naturalHeight);
  const drawnWidth = naturalWidth * scale;
  const drawnHeight = naturalHeight * scale;
  const left = x + (width - drawnWidth) / 2;
  const top = y + (height - drawnHeight) / 2;
  ctx.drawImage(image, left, top, drawnWidth, drawnHeight);
  return { x: left, y: top, width: drawnWidth, height: drawnHeight };
}

function faceBox(rect: { x: number; y: number; width: number; height: number }, landmarks: Point[]) {
  if (landmarks.length < 10) {
    return { x: rect.x + rect.width * 0.28, y: rect.y + rect.height * 0.12, width: rect.width * 0.44, height: rect.height * 0.76 };
  }
  const xs = landmarks.map(point => point.x * rect.width + rect.x);
  const ys = landmarks.map(point => point.y * rect.height + rect.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const padX = Math.max(12, (maxX - minX) * 0.12);
  const padY = Math.max(12, (maxY - minY) * 0.08);
  return { x: minX - padX, y: minY - padY, width: maxX - minX + padX * 2, height: maxY - minY + padY * 2 };
}

function drape(ctx: CanvasRenderingContext2D, rect: { x: number; y: number; width: number; height: number }, face: { x: number; y: number; width: number; height: number }, color: string): void {
  // Follow the shoulders around the padded face bounds. Keep the face itself unobstructed.
  const left = rect.x, right = rect.x + rect.width, bottom = rect.y + rect.height;
  const edge = Math.max(rect.y, Math.min(bottom, face.y + face.height * .45));
  const chin = Math.max(edge, Math.min(bottom, face.y + face.height));
  const start = Math.min(right, Math.max(left, face.x));
  const end = Math.max(left, Math.min(right, face.x + face.width));
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(left, edge);
  ctx.bezierCurveTo(start, edge, left, chin, start, chin);
  ctx.lineTo(end, chin);
  ctx.bezierCurveTo(right, chin, end, edge, right, edge);
  ctx.lineTo(right, bottom);
  ctx.lineTo(left, bottom);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(left, edge, rect.width, bottom - edge);
  const folds = ctx.createLinearGradient(left, edge, right, bottom);
  folds.addColorStop(0, '#ffffff30');
  folds.addColorStop(.15, '#300c2019');
  folds.addColorStop(.27, '#ffffff22');
  folds.addColorStop(.53, '#ffffff00');
  folds.addColorStop(.78, '#300c2014');
  folds.addColorStop(.91, '#ffffff30');
  folds.addColorStop(1, '#300c2012');
  ctx.fillStyle = folds;
  ctx.fillRect(left, edge, rect.width, bottom - edge);
  ctx.restore();
}

export function drawDrape(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  width: number,
  height: number,
  colorA: string,
  colorB: string,
  landmarks: Point[] = [],
  compare = false,
  showDrape = true,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#faf3eb';
  ctx.fillRect(0, 0, width, height);
  if (!compare) {
    const rect = drawContained(ctx, image, 0, 0, width, height);
    if (!showDrape) return;
    drape(ctx, rect, faceBox(rect, landmarks), colorA);
    return;
  }
  const half = width / 2;
  const leftRect = drawContained(ctx, image, 0, 0, half, height);
  const rightRect = drawContained(ctx, image, half, 0, half, height);
  if (!showDrape) return;
  drape(ctx, leftRect, faceBox(leftRect, landmarks), colorA);
  drape(ctx, rightRect, faceBox(rightRect, landmarks), colorB);
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(half - 1, 0, 2, height);
  ctx.restore();
}
