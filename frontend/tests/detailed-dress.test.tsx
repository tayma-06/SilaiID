import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import Garment from '../app/components/Garment';
import VisionAnalysis from '../app/components/VisionAnalysis';
import { dressPresets } from '../app/lib/designDetails';
import { estimateDressSize } from '../app/lib/autoSize';

afterEach(cleanup);

test('the reference style renders flutter sleeves, a gathered maxi skirt, ruffled hem and every print color', () => {
  const { container } = render(<Garment design={dressPresets[0]}/>);
  expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/Flutter.*Maxi.*Gathered.*Ruffle/);
  expect(container.querySelector('[data-detail="flutter-sleeves"]')).toBeTruthy();
  expect(container.querySelector('[data-detail="ruffle-hem"]')).toBeTruthy();
  for (const color of dressPresets[0].print_colors) expect(container.querySelector(`path[fill="${color}"]`)).toBeTruthy();
});

test('hem length, tier count and waist placement change the actual drawing', () => {
  const { container, rerender } = render(<Garment design={dressPresets[1]}/>);
  expect(container.querySelectorAll('[data-detail="tier-seam"]')).toHaveLength(2);
  const original = container.querySelector('[data-detail="skirt"] path')!.getAttribute('d');
  const waist = container.querySelector('[data-detail="waist-seam"]')!.getAttribute('d');
  rerender(<Garment design={{ ...dressPresets[1], details: { ...dressPresets[1].details, length: 'mini', waist: 'empire', tiers: 4 } }}/>);
  expect(container.querySelectorAll('[data-detail="tier-seam"]')).toHaveLength(3);
  expect(container.querySelector('[data-detail="skirt"] path')!.getAttribute('d')).not.toBe(original);
  expect(container.querySelector('[data-detail="waist-seam"]')!.getAttribute('d')).not.toBe(waist);
});

test('automatic size uses all three body measurements, supports inches and never guesses missing values', () => {
  expect(estimateDressSize({ bust: 36, waist: 32, hip: 38, unit: 'in' })?.label).toBe('S');
  expect(estimateDressSize({ bust: 91.44, waist: 81.28, hip: 96.52 })?.label).toBe('S');
  expect(estimateDressSize({ bust: 86.36, waist: 81.28, hip: 106.68 })).toMatchObject({ label: 'L', mixed: true });
  expect(estimateDressSize({ bust: 140, waist: 115, hip: 145 })).toMatchObject({ label: 'Custom fit', outside: true });
  expect(estimateDressSize({ bust: 90, waist: 75 })).toBeNull();
  expect(estimateDressSize({ bust: Infinity, waist: 75, hip: 90 })).toBeNull();
});

test('reviewed extraction preserves construction and all five colors instead of collapsing to a generic dress', async () => {
  const preset = dressPresets[0];
  const attributes = { garment_category: 'dress', silhouette: 'flared', neckline: 'v_neck', sleeve_length: 'short', sleeve_style: 'flutter', visible_pattern: 'botanical', decoration: ['print'], uncertain_fields: [], main_colors: preset.print_colors.map((hex, i) => ({ hex, name: `Color ${i}` })), design_details: preset.details };
  const api = vi.fn(async (path: string) => path === '/vision/status' ? { available: true, external: false, provider: 'local' } : path.endsWith('/review') ? { id: 'review-1' } : { id: 'job-1', status: 'succeeded', attributes });
  const apply = vi.fn();
  render(<VisionAnalysis inspirationId="image-1" api={api} onApply={apply}/>);
  await screen.findByText('Visible dress construction');
  const checkboxes = screen.getAllByRole('checkbox');
  fireEvent.click(checkboxes[checkboxes.length-1]);
  fireEvent.click(screen.getByRole('button', { name: 'Use reviewed suggestions' }));
  await vi.waitFor(() => expect(apply).toHaveBeenCalled());
  expect(apply.mock.calls[0][0]).toMatchObject({ garment: 'Dress', sleeve_style: 'Flutter', pattern: 'Botanical', print_colors: preset.print_colors, details: preset.details });
});
