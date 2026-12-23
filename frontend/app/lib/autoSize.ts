// Catalogue reference, not a universal size system. Values are body inches.
export const sizeChartSource = 'https://www.libas.in/products/blue-printed-cotton-fit-and-flare-dress-29118o';
const chart = ['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((label, index) => ({ label, bust: 34 + index * 2, waist: 30 + index * 2, hip: 36 + index * 2 }));

export function estimateDressSize(profile?: Record<string, any>) {
  const keys = ['bust', 'waist', 'hip'] as const;
  if (!profile || keys.some(key => !Number.isFinite(Number(profile[key])) || Number(profile[key]) <= 0)) return null;
  const factor = profile.unit === 'in' ? 1 : 1 / 2.54;
  const indices = keys.map(key => chart.findIndex(row => Number(profile[key]) * factor <= row[key] + .001));
  if (indices.some(i => i < 0)) return { label: 'Custom fit', mixed: true, outside: true, estimated: !!profile.photo_estimates?.length };
  const index = Math.max(...indices);
  const below = keys.every(key => Number(profile[key]) * factor < chart[0][key] - 2);
  return { label: below ? 'Custom fit' : chart[index].label, mixed: new Set(indices).size > 1, outside: below, estimated: !!profile.photo_estimates?.length };
}
