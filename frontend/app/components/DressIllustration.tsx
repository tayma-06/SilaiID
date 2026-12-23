import { useId } from 'react';
import { designDetails, detailLabel } from '../lib/designDetails';
import { fabricPattern } from '../lib/fabricPattern';

export default function DressIllustration({ design, small = false }: { design: Record<string, any>; small?: boolean }) {
  const id = useId().replace(/[^a-z0-9_-]/gi, '');
  const d = designDetails(design), tile = fabricPattern(design);
  const ref = (name: string) => `url(#${id}-${name})`;
  const color = /^#[0-9a-f]{6}$/i.test(design.color) ? design.color : '#a6b7a5';
  const waistY = d.waist === 'empire' ? 142 : d.waist === 'dropped' ? 219 : 178;
  const hem = d.length === 'mini' ? 292 : d.length === 'knee' ? 330 : d.length === 'midi' ? 380 : 430;
  const gathered = ['gathered', 'tiered', 'pleated'].includes(d.skirt);
  const hemWidth = design.silhouette === 'Flared' ? 151 : design.silhouette === 'Straight' && !gathered ? 79 : 122;
  const waistWidth = d.bodice === 'relaxed' || d.waist === 'none' ? 64 : 49;
  const ruffle = d.hem === 'ruffle';
  const sleeveless = design.sleeves === 'Sleeveless';
  const neckline = design.neckline || 'Round';
  const neck = neckline === 'V-neck' ? 'M153 67 L180 113 L207 67' : neckline === 'Square' ? 'M153 67 V104 H207 V67' : neckline === 'Boat' ? 'M145 68 Q180 89 215 68' : neckline === 'Collar' ? 'M158 67 Q180 91 202 67' : 'M153 67 C153 111 207 111 207 67';
  const bodice = `${neck} L237 77 Q${sleeveless ? 227 : 242} 106 235 130 Q${180+waistWidth} 154 ${180+waistWidth} ${waistY} Q180 ${waistY+8} ${180-waistWidth} ${waistY} Q${180-waistWidth} 154 125 130 Q${sleeveless ? 133 : 118} 106 123 77 Z`;
  const hemHeight = (x: number) => hem + 10 * (1 - (x / hemWidth) ** 2) - (d.hem === 'high_low' ? 37 * (1 - Math.abs(x / hemWidth)) : d.hem === 'asymmetric' ? (x / hemWidth + 1) * 23 : 0) + (ruffle ? Math.sin(x / 5) * 2.4 : 0);
  const edge = Array.from({ length: 81 }, (_, i) => { const x = hemWidth - i / 80 * 2 * hemWidth; return `L${180+x} ${hemHeight(x)}`; }).join(' ');
  const skirt = `M${180-waistWidth} ${waistY} Q180 ${waistY+7} ${180+waistWidth} ${waistY} C${180+waistWidth+14} ${waistY+45} ${180+hemWidth-22} ${hem-52} ${180+hemWidth} ${hemHeight(hemWidth)} ${edge} C${180-hemWidth+22} ${hem-52} ${180-waistWidth-14} ${waistY+45} ${180-waistWidth} ${waistY} Z`;
  const sleeveLength = design.sleeves === 'Full' ? 174 : design.sleeves === 'Three-quarter' ? 128 : 64;
  const flutter = design.sleeve_style === 'Flutter' || design.sleeve_style === 'Cape';
  const puff = design.sleeve_style === 'Puff' || design.sleeve_style === 'Gathered';
  const cuff = design.sleeve_style === 'Bell' ? 31 : puff ? 12 : 17;
  const sleeve = flutter ? 'M123 77 C107 70 91 87 87 105 Q80 124 64 133 Q67 147 78 141 Q88 156 98 145 Q109 154 115 140 Q126 144 127 130 Q132 103 123 77Z'
    : `M123 77 ${puff ? 'C101 67 86 96 96 124' : 'Q105 80 102 110'} L${100-cuff} ${77+sleeveLength} Q100 ${86+sleeveLength} ${100+cuff} ${77+sleeveLength} L127 123 Q134 97 123 77Z`;
  const print = (shape: string, region?: string) => <>
    <path d={shape} fill={color}/>
    {design.pattern !== 'Plain' && <path d={shape} fill={ref('fabric')} clipPath={region ? ref(region) : undefined}/>}
    <path d={shape} fill={ref('light')} stroke="#392b35" strokeOpacity=".38" strokeWidth=".8"/>
  </>;
  const tiers = d.skirt === 'tiered' ? Math.max(2, d.tiers) : ruffle ? Math.max(2, d.tiers) : 1;
  const seamLevels = Array.from({ length: tiers - 1 }, (_, i) => waistY + (hem - waistY) * (ruffle && tiers === 2 ? .77 : (i + 1) / tiers));
  const widthAt = (y: number) => waistWidth + (hemWidth - waistWidth) * ((y - waistY) / (hem - waistY));
  return <svg viewBox="0 0 360 460" className={small ? 'garment small' : 'garment'} role="img" aria-label={`${color} ${design.silhouette} Dress with ${neckline} neckline, ${design.sleeve_style || 'straight'} sleeves, ${detailLabel(d.length)} length, ${detailLabel(d.skirt)} skirt and ${detailLabel(d.hem)} hem`} strokeLinecap="round" strokeLinejoin="round">
    <defs>
      <pattern id={`${id}-fabric`} width={tile.size} height={tile.size * 4 / 3} viewBox="0 0 120 160" patternUnits="userSpaceOnUse">{tile.shapes.map((shape, i) => <path key={i} d={shape.d} fill={shape.fill} stroke={shape.stroke} strokeWidth={shape.width} opacity={shape.opacity}/>)}</pattern>
      <linearGradient id={`${id}-light`}><stop stopColor="#302032" stopOpacity=".23"/><stop offset=".19" stopColor="#fff" stopOpacity=".16"/><stop offset=".46" stopColor="#fff" stopOpacity=".03"/><stop offset=".78" stopColor="#302032" stopOpacity=".12"/><stop offset="1" stopColor="#302032" stopOpacity=".26"/></linearGradient>
      <clipPath id={`${id}-skirt`}><path d={skirt}/></clipPath>
      <clipPath id={`${id}-bodice`}><path d={bodice}/></clipPath>
      <clipPath id={`${id}-print-region`}>{d.print_layout === 'border' ? <rect x="0" y={hem-70} width="360" height="90"/> : <ellipse cx="180" cy="245" rx="55" ry="110"/>}</clipPath>
      <g id={`${id}-sleeve`}>{print(sleeve)}{flutter && <path d="M117 84 Q107 108 78 140 M121 96 Q119 126 99 145 M108 86 Q96 111 88 143" stroke="#463440" strokeOpacity=".22" fill="none"/>}{puff && <path d={`M90 ${75+sleeveLength}q10 6 22 0`} stroke="#fff0da" strokeOpacity=".65" fill="none"/>}</g>
    </defs>
    <path d="M167 39 C167 17 195 18 193 35 Q191 44 180 47 V55 L124 77 M180 55 L236 77" stroke="#b29162" strokeWidth="2" fill="none"/>
    {!sleeveless && <g data-detail={flutter ? 'flutter-sleeves' : 'sleeves'}><use href={`#${id}-sleeve`}/><use href={`#${id}-sleeve`} transform="translate(360 0) scale(-1 1)"/></g>}
    <g data-detail="skirt">{print(skirt, ['border','placement'].includes(d.print_layout) ? 'print-region' : undefined)}</g>
    <g clipPath={ref('skirt')}>
      {Array.from({ length: gathered ? 19 : 9 }, (_, i) => {
        const t = (i / (gathered ? 18 : 8) - .5) * 2, x = 180 + t * waistWidth, end = 180 + t * hemWidth;
        return <path key={i} d={`M${x} ${waistY+3} C${x+t*8} ${waistY+50} ${end-t*12} ${hem-44} ${end} ${hemHeight(end-180)} l${-4-t*2} 0 Q${x+t*8-5} ${waistY+65} ${x} ${waistY+3}`} fill={i%2 ? '#fff8ea' : '#332231'} opacity={d.skirt === 'pleated' ? .18 : .10}/>;
      })}
      {seamLevels.map((y, index) => {
        const w = widthAt(y);
        return <g key={y} data-detail={ruffle && index === seamLevels.length-1 ? 'ruffle-hem' : 'tier-seam'}><path d={`M${180-w-9} ${y}Q180 ${y+16} ${180+w+9} ${y}`} fill="none" stroke="#392b35" strokeOpacity=".36" strokeWidth="1.5"/>{Array.from({length: 36}, (_, n) => {const x = 180-w + n / 35 * w * 2, yy = y+8*(1-((x-180)/w)**2); return <path key={n} d={`M${x-2} ${yy-3}q-3 7 1 11l3 -8`} fill={color} stroke="#ffe7d4" strokeOpacity=".55" strokeWidth=".7"/>;})}</g>;
      })}
      {d.skirt === 'wrap' && <path d={`M202 ${waistY}Q174 ${waistY+90} 112 ${hem}`} fill="none" stroke="#382934" strokeOpacity=".45"/>}
    </g>
    <g data-detail="bodice">{print(bodice, ['border','placement'].includes(d.print_layout) ? 'print-region' : undefined)}</g>
    <g clipPath={ref('bodice')} fill="none" stroke="#392b35" strokeOpacity=".25">
      {d.bodice === 'wrap' ? <path d={`M151 77L${180+waistWidth} ${waistY}M209 77L${180-waistWidth} ${waistY}`}/> : <path d={`M145 124Q159 148 ${180-waistWidth+17} ${waistY}M215 124Q201 148 ${180+waistWidth-17} ${waistY}`}/>}
      {d.bodice === 'smocked' && Array.from({length: 9}, (_, n) => <path key={n} d={`M120 ${126+n*5}h120`} strokeDasharray="2 2"/>)}
    </g>
    {d.waist !== 'none' && <path data-detail="waist-seam" d={`M${180-waistWidth} ${waistY}Q180 ${waistY+8} ${180+waistWidth} ${waistY}`} fill="none" stroke="#382934" strokeOpacity=".55" strokeWidth="1.2"/>}
    <path d={neck} fill="none" stroke={color} strokeWidth="3"/><path d={neck} fill="none" stroke="#fff0d9" strokeOpacity=".6" strokeWidth=".65"/>
    {design.decoration?.includes('lace') && <path d={`M${180-hemWidth} ${hem}Q180 ${hem+20} ${180+hemWidth} ${hem}`} fill="none" stroke="#f4e7d6" strokeWidth="5" strokeDasharray="1 4"/>}
    {neckline === 'Collar' && <path d="M158 67L180 82 163 98 151 72ZM202 67L180 82 197 98 209 72Z" fill={color} stroke="#392b35" strokeOpacity=".4"/>}
  </svg>;
}
