import { designDetails, printPalette } from './designDetails';

export type FabricShape = { d: string; fill: string; stroke?: string; width?: number; opacity?: number };
// One deterministic tile is used by the SVG illustration and the WebGL texture.
// All colors are sanitized by printPalette; no catalogue artwork is bundled.
export function fabricPattern(design: Record<string, any>) {
  const details = designDetails(design), palette = printPalette(design);
  const base = palette[0] || '#a6b7a5', contrast = palette[1] || '#f7e4ce';
  const colors = palette.length > 1 ? palette : [base, '#f3cfb4', '#e6e3cf'];
  const shapes: FabricShape[] = [];
  const rect = (x: number, y: number, w: number, h: number, fill: string, opacity = 1) => shapes.push({ d: `M${x} ${y}h${w}v${h}h${-w}Z`, fill, opacity });
  const circle = (x: number, y: number, r: number, fill: string) => shapes.push({ d: `M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0`, fill });
  rect(0, 0, 120, 160, base);
  if (details.print_layout === 'patchwork') {
    for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
      const x = col * 40, y = row * 40;
      shapes.push({ d: `M${x} ${y}h40v40q-12 -7 -20 0t-20 0Z`, fill: colors[(row * 2 + col) % colors.length] });
    }
  } else if (details.print_layout === 'color_block' || design.pattern === 'Color blocked') {
    rect(60, 0, 60, 160, contrast);
    return { shapes, size: 120 };
  }
  const pattern = design.pattern === 'Plain' && design.decoration?.includes('print') ? 'Floral' : design.pattern;
  if (pattern === 'Striped') for (let x = 8; x < 120; x += 24) rect(x, 0, 4, 160, contrast, .85);
  else if (pattern === 'Checkered') {
    for (let x = 0; x < 120; x += 30) rect(x, 0, 13, 160, contrast, .55);
    for (let y = 0; y < 160; y += 32) rect(0, y, 120, 13, contrast, .55);
  } else if (pattern === 'Polka dot') {
    for (let row = 0; row < 5; row++) for (let col = 0; col < 4; col++) circle(col * 30 + 8 + row % 2 * 10, row * 32 + 12, 3.5, contrast);
  } else if (pattern !== 'Plain' && pattern !== 'Color blocked') {
    for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
      const x = col * 40 + 18 + (row % 2 ? 6 : 0), y = row * 40 + 21;
      const ink = details.print_layout === 'patchwork' ? '#f6d0a8' : colors[1 + (row + col) % (colors.length - 1)];
      if (pattern === 'Geometric') shapes.push({ d: `M${x} ${y-12}l10 12 -10 12 -10 -12Z`, fill: 'none', stroke: ink, width: 1.4 });
      else if (pattern === 'Paisley') shapes.push({ d: `M${x} ${y-14}c18 12 12 30 -1 25c-13 -6 2 -13 1 -25Z`, fill: ink, opacity: .85 });
      else if (pattern === 'Abstract' || pattern === 'Other') shapes.push({ d: `M${x-10} ${y-12}q25 -7 21 9t-20 12q-13 -9 -1 -21Z`, fill: ink, opacity: .8 });
      else {
        shapes.push({ d: `M${x} ${y+14}q-7 -12 0 -26`, fill: 'none', stroke: ink, width: 1 });
        for (let n = 0; n < 3; n++) {
          const yy = y + 9 - n * 7;
          shapes.push({ d: `M${x-1} ${yy}q-12 0 -11 -8q9 0 11 8M${x-1} ${yy-3}q12 -1 10 -9q-9 1 -10 9`, fill: ink, opacity: .9 });
        }
        if (pattern !== 'Botanical') {
          for (let n = 0; n < 5; n++) { const a = n * Math.PI * 2 / 5; circle(x + Math.cos(a) * 4, y - 12 + Math.sin(a) * 4, 3.2, ink); }
          circle(x, y-12, 1.5, base);
        }
      }
    }
  }
  return { shapes, size: details.print_scale === 'large' ? 94 : details.print_scale === 'small' ? 36 : 60 };
}
