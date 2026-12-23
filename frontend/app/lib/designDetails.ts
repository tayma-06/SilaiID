export const detailOptions = {
  length: ['unknown', 'mini', 'knee', 'midi', 'maxi', 'floor'],
  waist: ['unknown', 'empire', 'natural', 'dropped', 'none'],
  bodice: ['unknown', 'fitted', 'relaxed', 'wrap', 'smocked'],
  skirt: ['unknown', 'straight', 'a_line', 'gathered', 'pleated', 'tiered', 'wrap'],
  hem: ['unknown', 'plain', 'ruffle', 'high_low', 'asymmetric'],
  print_scale: ['unknown', 'small', 'medium', 'large'],
  print_layout: ['unknown', 'all_over', 'placement', 'border', 'patchwork', 'color_block'],
} as const;
export type DetailKey = keyof typeof detailOptions;
export type DesignDetails = { [K in DetailKey]: typeof detailOptions[K][number] } & { tiers: number; notes: string };
export const detailLabels: Record<DetailKey, string> = { length: 'Dress length', waist: 'Waist placement', bodice: 'Bodice construction', skirt: 'Skirt construction', hem: 'Hem finish', print_scale: 'Motif size', print_layout: 'Print layout' };
export const detailLabel = (value: string) => value === 'unknown' ? 'Not determined' : value.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());

export function designDetails(design: Record<string, any>): DesignDetails {
  const raw = design.details || {};
  const values = Object.fromEntries(Object.entries(detailOptions).map(([key, options]) => [key, (options as readonly string[]).includes(raw[key]) ? raw[key] : 'unknown']));
  return { ...values, tiers: Math.min(5, Math.max(0, Math.floor(Number(raw.tiers) || 0))), notes: String(raw.notes || '').slice(0, 500) } as DesignDetails;
}

export const dressPresets = [
  { name: 'Botanical ruffle maxi', garment: 'Dress', neckline: 'V-neck', sleeves: 'Short', sleeve_style: 'Flutter', silhouette: 'Flared', color: '#e88870', pattern: 'Botanical', decoration: ['print'], print_colors: ['#e88870', '#db3264', '#83b9c8', '#b1bc8d', '#f5c1a1'], details: { length: 'maxi', waist: 'natural', bodice: 'fitted', skirt: 'gathered', tiers: 2, hem: 'ruffle', print_scale: 'large', print_layout: 'patchwork', notes: 'Gathered skirt with a deep ruffled hem panel and flowing short flutter sleeves.' } },
  { name: 'Tiered floral dress', garment: 'Dress', neckline: 'Square', sleeves: 'Short', sleeve_style: 'Puff', silhouette: 'Flared', color: '#688ba8', pattern: 'Floral', decoration: ['print'], print_colors: ['#688ba8', '#e8c8bc', '#eee4d2', '#8c9c78'], details: { length: 'maxi', waist: 'natural', bodice: 'fitted', skirt: 'tiered', tiers: 3, hem: 'plain', print_scale: 'small', print_layout: 'all_over', notes: '' } },
  { name: 'Tailored midi dress', garment: 'Dress', neckline: 'Round', sleeves: 'Sleeveless', sleeve_style: 'Straight', silhouette: 'Straight', color: '#315d91', pattern: 'Plain', decoration: ['plain'], print_colors: [], details: { length: 'midi', waist: 'natural', bodice: 'fitted', skirt: 'straight', tiers: 0, hem: 'plain', print_scale: 'unknown', print_layout: 'unknown', notes: '' } },
];

export function printPalette(design: Record<string, any>) {
  const valid = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const palette = [design.color, ...(Array.isArray(design.print_colors) ? design.print_colors : []), design.accent_color].filter(valid);
  return [...new Set(palette)].slice(0, 5);
}
