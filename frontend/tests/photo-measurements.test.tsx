import { expect, test } from 'vitest';
import {
  circumference, cmPerUnit, displayValue, editValue, estimate, label, mergeReading, scale, tailorText,
  type Guides, type Reading,
} from '../app/lib/photoMeasurements';

const point = (x: number, y: number) => ({ x, y });
const row = (width: number, y: number) => [point(10, y), point(10 + width, y)];
// The same 160 cm person occupies 800 front pixels and 400 side pixels.
const front = { height: [point(100, 50), point(100, 850)] };
const side = { height: [point(80, 430), point(80, 30)] };

test('height calibration uses vertical pixels and rejects incomplete or unusable scales', () => {
  expect(scale(front, 160)).toBe(.2);
  expect(scale(side, 160)).toBe(.4);
  expect(scale({ height: [point(10, 10), point(90, 110)] }, 160)).toBe(1.6);
  expect(scale({ height: [point(10, 10), point(90, 109)] }, 160)).toBe(0);
  expect(scale({ height: [point(0, 0)] }, 160)).toBe(0);
  for (const height of [0, -1, 251, NaN]) expect(scale(front, height)).toBe(0);
  expect(estimate({ shoulder: row(190, 200) }, side, 160, 2).values).toEqual({});
});

test('front geometry measures across shoulders, along a bent sleeve and vertically to the hem', () => {
  const guides: Guides = {
    ...front,
    shoulder: [point(10, 200), point(170, 320)],
    sleeve: [point(10, 200), point(100, 320), point(10, 440)],
    length: [point(20, 200), point(150, 700)],
  };
  expect(estimate(guides, {}, 160, 3)).toEqual({
    values: { shoulder: 40, sleeve: 60, length: 100 }, issues: {},
  });
  const straight = { ...front, sleeve: [point(10, 200), point(10, 440)] };
  expect(estimate(straight, {}, 160, 2).values).toEqual({ sleeve: 48 });
  expect(estimate(straight, {}, 160, 3).values).toEqual({});
});

test('girth combines independently scaled diameters at matching levels', () => {
  expect(circumference(30, 30)).toBeCloseTo(30 * Math.PI, 8);
  expect(circumference(40, 20)).toBeCloseTo(96.884, 2);
  const across = { ...front, bust: row(200, 290).reverse(), waist: row(150, 370), hip: row(210, 450) };
  const depth = { ...side, bust: row(50, 150), waist: row(75, 190), hip: row(60, 230) };
  const { values, issues } = estimate(across, depth, 160, 3);
  expect(issues).toEqual({});
  expect(values.bust).toBeCloseTo(circumference(40, 20));
  expect(values.waist).toBeCloseTo(30 * Math.PI);
  expect(values.hip).toBeCloseTo(circumference(42, 24));
});

test('missing views, partial points and rows outside the height scale leave measurements blank', () => {
  const across = {
    ...front, shoulder: row(180, 180), length: [point(20, 200)],
    bust: row(200, 290), waist: row(150, 370), hip: row(210, 450),
  };
  const partial = { ...side, bust: [point(30, 150)], waist: row(60, 20), hip: row(0, 230) };
  for (const depth of [{}, { bust: row(50, 150) }, partial]) {
    expect(estimate(across, depth, 160, 2).values).toEqual({ shoulder: 36 });
  }
});

test('invalid spans and mismatched rows report issues without discarding a valid dimension', () => {
  const across = {
    ...front, shoulder: row(800, 180), sleeve: row(0, 180),
    length: [point(15, 200), point(15, 700)], waist: row(150, 370), hip: row(500, 450),
  };
  const depth = { ...side, waist: row(60, 230), hip: row(250, 230) };
  const { values, issues } = estimate(across, depth, 160, 2);
  expect(values).toEqual({ length: 100 });
  expect(issues.waist).toMatch(/match the line height/i);
  for (const key of ['shoulder', 'sleeve', 'hip'] as const) expect(issues[key]).toMatch(/scale and points/i);
});

test('merging converts units, preserves untouched data and tracks only photo-derived fields', () => {
  expect(cmPerUnit('cm')).toBe(1);
  expect(cmPerUnit('in')).toBe(2.54);
  expect(displayValue(38, 'in')).toBe(15);
  expect(displayValue(38.06, 'cm')).toBe(38.1);
  const current = { name: 'Fit', waist: 30, shoulder: 14, sleeve: '', photo_estimates: ['waist', 'shoulder'] };
  const reading: Reading = { values: { shoulder: 38, sleeve: 50.8 }, photo_estimates: ['sleeve'] };
  const merged = mergeReading(current, reading, 'in');
  expect(merged).toMatchObject({ name: 'Fit', waist: 30, shoulder: 14.96, sleeve: 20, photo_estimates: ['waist', 'sleeve'] });
  expect(mergeReading({}, reading, 'cm')).toMatchObject({ shoulder: 38, sleeve: 50.8, photo_estimates: ['sleeve'] });
  expect(current.shoulder).toBe(14);
  expect(current.photo_estimates).toEqual(['waist', 'shoulder']);
  expect(editValue(merged, 'sleeve', '21')).toMatchObject({ sleeve: '21', photo_estimates: ['waist'] });
  expect(editValue(merged, 'waist', null)).toMatchObject({ waist: null, photo_estimates: ['sleeve'] });
  expect(merged.photo_estimates).toEqual(['waist', 'sleeve']);
});

test('tailor notes identify estimated and manual values, preferred lengths and garment measurements', () => {
  const reading: Reading = { values: { shoulder: 38.1, sleeve: 50.8, length: 101.6, bust: 91.44 }, photo_estimates: ['shoulder', 'bust'] };
  expect(label('height', 'body')).toBe('Height scale');
  const body = tailorText(reading, 'body', 'in');
  expect(body).toContain('Shoulder width – 15 in (photo estimate)');
  expect(body).toContain('Sleeve length (preferred) – 20 in (entered by hand)');
  expect(body).toContain('Garment length (preferred) – 40 in');
  expect(body).toContain('Bust around – 36 in (photo estimate)');
  expect(body).not.toMatch(/waist|hip/i);
  expect(body).toMatch(/verify all dimensions with a tape/i);
  const garment = tailorText(reading, 'garment', 'cm');
  expect(garment).toContain('Shoulder seams – 38.1 cm');
  expect(garment).not.toContain('(preferred)');
});
