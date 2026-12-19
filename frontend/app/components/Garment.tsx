import { useId } from 'react';

type Props = { design: Record<string, any>; small?: boolean };

const necklines: Record<string, [number, string, number]> = {
  // Left edge, front opening, and depth where the placket starts.
  'V-neck': [154, 'M154 62 L180 118 L206 62', 118],
  Square: [155, 'M155 62 V102 H205 V62', 102],
  Boat: [143, 'M143 62 Q180 94 217 62', 78],
  Round: [155, 'M155 62 C151 122 209 122 205 62', 107],
  Collar: [158, 'M158 62 Q180 89 202 62', 75],
};

export default function Garment({ design, small = false }: Props) {
  const prefix = useId().replace(/[^a-z0-9_-]/gi, '');
  const id = (name: string) => `${prefix}-${name}`;
  const paint = (name: string) => `url(#${id(name)})`;
  const { garment, neckline, color = '#a6b7a5', accent_color: accent = '', sleeves, silhouette, sleeve_style: style, pattern, decoration = [] } = design;
  const embroidered = pattern === 'Embroidery' || decoration.includes('embroidery');
  const lace = decoration.includes('lace');
  const print = pattern === 'Plain' && decoration.includes('print') ? 'Floral' : pattern;
  const plain = print === 'Plain' && !embroidered;
  const [red, green, blue] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  const light = red * .3 + green * .59 + blue * .11 > 153;
  const gold = light ? '#99693f' : '#eebb77';
  const silk = light ? '#fffaf0' : '#ffe6c0';
  const ink = '#2c1524';
  const seam = plain ? ink : gold;
  const [edge, neck, depth] = necklines[neckline] ?? necklines.Round;

  const hem = garment === 'Top' ? 292 : garment === 'Kurti' ? 326 : garment === 'Dress' ? 429 : 407;
  const width = garment === 'Dress'
    ? silhouette === 'Straight' ? 88 : silhouette === 'Flared' ? 158 : 122
    : garment === 'Top'
      ? silhouette === 'Straight' ? 60 : silhouette === 'Flared' ? 112 : 86
      : silhouette === 'Straight' ? 68 : silhouette === 'Flared' ? 139 : 101;
  const waist = garment === 'Dress' ? 112 : garment === 'Top' ? 104 : silhouette === 'Straight' ? 120 : 128;
  const sleeveless = sleeves === 'Sleeveless';
  const shoulder = sleeveless ? 132 : 115;
  const armhole = sleeveless ? 149 : 131;
  const base = `M${180 - width} ${hem} q${width} 29 ${width * 2} 0`;
  const body = `${neck}
    L${360 - shoulder} 74 Q${360 - armhole} 96 235 129
    Q${360 - waist - 4} 166 ${360 - waist} 192 Q${360 - waist + 9} 244 ${180 + width} ${hem}
    q${-width} 29 ${-2 * width} 0
    Q${waist - 9} 244 ${waist} 192 Q${waist + 4} 166 125 129
    Q${armhole} 96 ${shoulder} 74 Z`;

  // The cuff is perpendicular to the hanging sleeve. Its local origin is the shoulder.
  const length = sleeves === 'Short' ? 70 : sleeves === 'Full' ? 195 : 132;
  const gathered = style === 'Gathered' || style === 'Puff';
  const cuff = style === 'Bell' ? 29 : gathered ? 12 : sleeves === 'Short' ? 17 : 14;
  const top = style === 'Puff' ? 'C-24 -7 -33 24 -24 48' : 'Q-15 11 -15 48';
  const sleeve = `M0 0 ${top} ${gathered
    ? `Q-30 ${length - 14} -10 ${length - 10} V${length} h26 v-10 Q39 ${length - 20} 26 48`
    : `Q-14 ${length - 36} ${3 - cuff} ${length} h${2 * cuff} Q23 ${length - 36} 26 48`
  } Q29 22 0 0 Z`;
  const blossoms = Math.floor((width - 8) / 16);
  const vineLength = sleeves === 'Short' ? 1 : sleeves === 'Full' ? 5 : 4;

  const fabric = (path: string) => (
    <>
      <path d={path} fill={color} />
      {!plain && <path d={path} fill={paint('print')} />}
      <path d={path} fill={paint('drape')} stroke={ink} strokeOpacity=".38" />
    </>
  );
  const trim = (path: string) => (
    <g fill="none" opacity={plain ? .4 : 1}>
      <path d={path} stroke={seam} strokeWidth={embroidered ? 3 : 1} />
      <path d={path} stroke={silk} strokeWidth=".9" strokeDasharray="1.5 2" strokeLinecap="butt" />
    </g>
  );

  return (
    <svg viewBox="0 0 360 460" className={small ? 'garment small' : 'garment'} role="img"
      aria-label={`${color} ${silhouette} ${garment} with ${neckline} neckline`}
      strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <linearGradient id={id('drape')}>
          <stop stopColor={ink} stopOpacity=".25" />
          <stop offset=".17" stopColor="#fff" stopOpacity=".18" />
          <stop offset=".29" stopColor={ink} stopOpacity=".09" />
          <stop offset=".53" stopColor="#fff" stopOpacity=".08" />
          <stop offset=".78" stopColor={ink} stopOpacity=".16" />
          <stop offset=".89" stopColor="#fff" stopOpacity=".11" />
          <stop offset="1" stopColor={ink} stopOpacity=".34" />
        </linearGradient>
        <g id={id('sprig')} fill={gold} stroke={gold} strokeWidth=".7">
          <path d="M0 11 Q-3 4 0 -3 M-1 7 Q3 5 5 2" fill="none" />
          <path d="M-1 6 Q-7 6 -7 0 Q-2 1 -1 6 M0 0 Q4 0 5 -4 Q1 -4 0 0" />
          <path fill={silk} d="M0 -3 Q-8 -3 -5 -8 Q-3 -8 -2 -6 Q-3 -11 0 -11 Q3 -11 2 -6 Q3 -8 5 -8 Q8 -3 0 -3Z" />
          <circle cy="-5.5" r="1.3" />
        </g>
        <g id={id('flower')} fill={silk}>
          <circle cx="0" cy="-3" r="1.8" /><circle cx="2.8" cy="-.9" r="1.8" />
          <circle cx="1.8" cy="2.4" r="1.8" /><circle cx="-1.8" cy="2.4" r="1.8" />
          <circle cx="-2.8" cy="-.9" r="1.8" /><circle r="1" fill={gold} />
        </g>
        <g id={id('vine')} fill={gold}>
          <path d="M0 0 C-17 -11 17 -18 0 -32 M3 -16 Q-10 -18 -8 -28 M-3 -8 Q6 -6 10 -15" stroke={gold} fill="none" />
          <path d="M1 -2 Q4 -7 11 -6 Q8 -2 1 -2 M-4 -9 Q-11 -7 -10 -14 Q-5 -13 -4 -9 M-4 -18 Q-5 -24 1 -26 Q2 -20 -4 -18 M3 -22 Q6 -30 11 -29 Q10 -22 3 -22" />
          <use href={'#' + id('sprig')} transform="translate(-8 -23) rotate(-24) scale(.66)" />
          <use href={'#' + id('sprig')} transform="translate(9 -13) rotate(25) scale(.6)" />
        </g>
        <pattern id={id('print')} width="34" height="44" patternUnits="userSpaceOnUse">
          {print === 'Striped' ? (
            <path d="M4 0 V44 M8 0 V44 M21 0 V44 M25 0 V44" stroke={silk} opacity=".65" />
          ) : print === 'Geometric' ? (
            <path d="M17 6 L28 22 17 38 6 22 Z M17 15 L22 22 17 29 12 22Z M0 0 L6 8 12 0 M22 44 L28 36 34 44" fill="none" stroke={silk} opacity=".8" />
          ) : print === 'Floral' ? (
            <g>
              <use href={'#' + id('flower')} transform="translate(9 12) rotate(-18) scale(.72)" />
              <use href={'#' + id('flower')} transform="translate(25 33) rotate(24) scale(.52)" />
            </g>
          ) : (
            <path d="M8 8 l1.5 3 -1.5 3 -1.5 -3Z M25 30 l1.5 3 -1.5 3 -1.5 -3Z" fill={silk} opacity=".85" />
          )}
        </pattern>
        <clipPath id={id('bodice')}><path d={body} /></clipPath>
        <g id={id('sleeve')} transform="translate(115 74) rotate(12)">
          {fabric(sleeve)}
          <path d={`M-5 8 Q-9 25 -3 ${length - 12} L1 32 Z M19 35 L11 ${length - 10} L17 ${length / 2} Z`} fill={ink} opacity=".11" />
          {trim(`M${4 - cuff} ${length - 4} h${2 * cuff - 2}`)}
          {embroidered && Array.from({ length: vineLength }, (_, n) => (
            <use key={n} href={'#' + id('vine')} transform={`translate(3 ${length - 27 - 30 * n}) scale(.92)`} />
          ))}
          {embroidered && [-1, 0, 1].map(n => (
            <use key={n} href={'#' + id('sprig')} transform={`translate(${3 + 9 * n} ${length - 18}) rotate(${15 * n}) scale(.78)`} />
          ))}
          {lace && <path d={`M${4 - cuff} ${length} h${2 * cuff - 2}`} stroke={silk} strokeWidth="6" strokeDasharray=".5 6" />}
        </g>
        <g id={id('pleats')}>
          <path d={`M144 158 Q152 213 ${180 - width * .54} ${hem + 14} L${180 - width * .76} ${hem + 12} Q143 210 144 158`} fill={ink} opacity=".13" />
          <path d={`M157 185 L${180 - width * .32} ${hem + 15} L${180 - width * .51} ${hem + 16} Z`} fill="#fff" opacity=".11" />
          <path d={`M127 130 Q140 149 165 151 Q140 144 127 130 M128 134 L148 164 Q134 152 128 134`} fill={ink} opacity=".15" />
        </g>
      </defs>

      <path d={`M166 30 C166 10 194 11 194 29 Q194 39 180 45 V52 L${shoulder + 2} 75 M180 52 L${358 - shoulder} 75`} fill="none" stroke="#ab8051" strokeWidth="2.4" />
      {!sleeveless && <>
        <use href={'#' + id('sleeve')} />
        <use href={'#' + id('sleeve')} transform="translate(360 0) scale(-1 1)" />
      </>}
      <path d={`${neck} Q180 54 ${edge} 62Z`} fill={color} />
      <path d={`${neck} Q180 54 ${edge} 62Z`} fill={ink} opacity=".45" />
      {fabric(body)}
      <g clipPath={paint('bodice')}>
        {accent && <path d="M180 0 H360 V460 H180 Z" fill={accent} opacity=".62" />}
        <use href={'#' + id('pleats')} />
        <use href={'#' + id('pleats')} transform="translate(360 0) scale(-1 1)" />
        <path d={`M${180 - waist} 192 Q180 204 ${180 + waist} 192 L${180 + waist} 200 Q180 212 ${180 - waist} 200 Z`} fill={gold} opacity=".42" />
        <path d={`M${180 - waist} 192 Q180 204 ${180 + waist} 192`} fill="none" stroke={silk} strokeWidth="1.2" opacity=".7" />
        {embroidered && <>
          <path d={neck} fill="none" stroke={gold} strokeWidth="20" opacity=".28" />
          <path d={neck} fill="none" stroke={silk} strokeWidth="16" strokeDasharray="1 4" strokeLinecap="butt" />
          <path d={neck} fill="none" stroke={color} strokeWidth="8" />
          {['', 'translate(360 0) scale(-1 1)'].map(side => (
            <g key={side} transform={side}>
              {neckline === 'V-neck' && <g transform="translate(163 128) rotate(-23) scale(.8)">
                <use href={'#' + id('vine')} />
                <use href={'#' + id('vine')} y="-32" />
              </g>}
              <use href={'#' + id('vine')} transform={`translate(172 ${depth + 41}) rotate(-20)`} />
            </g>
          ))}
          {Array.from({ length: 2 * blossoms + 1 }, (_, n) => {
            const x = 16 * (n - blossoms);
            const y = hem - 6 - 14.5 * (x / width) ** 2;
            return <use key={x} href={'#' + id('sprig')} transform={`translate(${180 + x} ${y}) rotate(${x / width * -12})`} />;
          })}
        </>}
        {lace && <path d={neck} fill="none" stroke={silk} strokeWidth="10" strokeDasharray=".5 10" />}
        {trim(neck)}
        <g transform="translate(0 -5)">{trim(base)}</g>
        <path d={`M176 ${depth} v45 l4 5 4 -5 v-45`} fill={ink} fillOpacity=".09" stroke={seam} strokeOpacity=".6" />
        {[11, 24, 37].map(y => <circle key={y} cx="180" cy={depth + y} r="2.1" fill={silk} stroke={gold} />)}
        {embroidered && <use href={'#' + id('sprig')} transform={`translate(180 ${depth + 60}) rotate(180)`} />}
      </g>
      {neckline === 'Collar' && <>
        <path d="M157 62 V53 Q180 46 203 53 V62 L180 74 Z" fill={color} stroke={ink} strokeOpacity=".5" />
        <path d="M157 54 Q180 63 203 54 L180 75Z" fill={ink} opacity=".35" />
        <path d="M157 54 L180 75 163 90 151 67 Z M203 54 L180 75 197 90 209 67 Z" fill={color} stroke={seam} />
      </>}
      {lace && <path d={base} fill="none" stroke={silk} strokeWidth="8" strokeDasharray=".5 8" />}
    </svg>
  );
}
