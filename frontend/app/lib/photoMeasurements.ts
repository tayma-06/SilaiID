export const fields = ['shoulder', 'sleeve', 'length', 'bust', 'waist', 'hip'] as const;
export type Field = typeof fields[number];
export type GuideKey = Field | 'height';
export type Point = { x: number; y: number };
export type Guides = Partial<Record<GuideKey, Point[]>>;
export type View = 'front' | 'side';
export type Mode = 'body' | 'garment';
export type Unit = 'cm' | 'in';
export type Values = Partial<Record<Field, number>>;
export type Reading = { values: Values; photo_estimates: Field[] };
export const girths: Field[] = ['bust', 'waist', 'hip'];
export const limits: Record<Field, number> = { shoulder: 150, sleeve: 150, length: 250, bust: 300, waist: 300, hip: 300 };

export function label(key: GuideKey, mode: Mode) {
  switch (key) {
    case 'height': return 'Height scale';
    case 'shoulder': return mode === 'body' ? 'Shoulder width' : 'Shoulder seams';
    case 'sleeve': return 'Sleeve length';
    case 'length': return 'Garment length';
    default: return key[0].toUpperCase() + key.slice(1);
  }
}

export const cmPerUnit = (unit: Unit) => unit === 'in' ? 2.54 : 1;
export const displayValue = (cm: number, unit: Unit) => +(cm / cmPerUnit(unit)).toFixed(1);

export function scale(guides: Guides, heightCm: number) {
  const [head, floor] = guides.height ?? [];
  if (!head || !floor || !(heightCm > 0 && heightCm <= 250)) return 0;
  const pixels = Math.abs(head.y - floor.y);
  return pixels >= 100 ? heightCm / pixels : 0;
}

function section(guides: Guides, field: Field, heightCm: number) {
  const [a, b] = guides[field] ?? [];
  const ratio = scale(guides, heightCm);
  if (!ratio || !a || !b) return;
  const width = Math.abs(a.x - b.x) * ratio;
  const top = Math.min(...guides.height!.map(point => point.y));
  const level = (a.y - top) * ratio / heightCm;
  if (width > 0 && level > 0 && level < 1) return { width, level };
}

// Ramanujan's ellipse perimeter approximation. Both inputs are diameters in cm.
// The visible clothing outline and an elliptical cross-section are approximations.
export function circumference(width: number, depth: number) {
  const a = width / 2, b = depth / 2;
  return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
}

export function estimate(front: Guides, side: Guides, heightCm: number, sleevePoints: number) {
  const values: Values = {};
  const issues: Partial<Record<Field, string>> = {};
  const ratio = scale(front, heightCm);
  if (!ratio) return { values, issues };
  function add(field: Field, cm: number) {
    if (cm >= 0.1 && cm <= limits[field]) values[field] = cm;
    else issues[field] = 'Check the scale and points.';
  }
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const { shoulder, sleeve, length } = front;
  if (shoulder?.length === 2) add('shoulder', distance(shoulder[0], shoulder[1]) * ratio);
  if (sleeve?.length === sleevePoints && sleevePoints >= 2) {
    add('sleeve', sleeve.slice(1).reduce((sum, p, i) => sum + distance(sleeve[i], p), 0) * ratio);
  }
  if (length?.length === 2) add('length', Math.abs(length[1].y - length[0].y) * ratio);
  for (const key of girths) {
    const across = section(front, key, heightCm);
    const depth = section(side, key, heightCm);
    if (!across || !depth) continue;
    // Block visibly mismatched rows, e.g. a waist paired with a hip.
    if (Math.abs(across.level - depth.level) > .05 + Number.EPSILON) {
      issues[key] = 'Match the line height in both photos.';
      continue;
    }
    add(key, circumference(across.width, depth.width));
  }
  return { values, issues };
}

export function mergeReading(current: Record<string, any>, reading: Reading, unit: Unit) {
  const next = { ...current };
  const sources = new Set<Field>(current.photo_estimates ?? []);
  for (const field of fields) {
    const value = reading.values[field];
    if (value === undefined) continue;
    next[field] = +(value / cmPerUnit(unit)).toFixed(2);
    if (reading.photo_estimates.includes(field)) sources.add(field);
    else sources.delete(field);
  }
  next.photo_estimates = [...sources];
  return next;
}

export function editValue(current: Record<string, any>, key: string, value: string | number | null) {
  return { ...current, [key]: value, photo_estimates: current.photo_estimates?.filter((k:string) => k !== key) ?? [] };
}

export function tailorText(reading: Reading, mode: Mode, unit: Unit) {
  const rows = fields.flatMap(key => {
    const cm = reading.values[key];
    if (cm === undefined) return [];
    const preferred = mode === 'body' && (key === 'sleeve' || key === 'length');
    return [label(key, mode) + (girths.includes(key) ? ' around' : '') +
      (preferred ? ' (preferred)' : '') + ' – ' + displayValue(cm, unit) + ' ' + unit +
      (reading.photo_estimates.includes(key) ? ' (photo estimate)' : ' (entered by hand)')];
  });
  return [
    'silaiD · ' + (mode === 'body' ? 'Body measurements and preferred lengths' : 'Garment worn in the photos'),
    ...rows,
    'Please verify all dimensions with a tape before cutting. Confirm ease and seam allowances separately.',
  ].join('\n');
}
