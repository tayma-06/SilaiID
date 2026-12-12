import type { CSSProperties } from 'react';

export type MascotVariant = 'maker' | 'avatar' | 'color' | 'bird';

const ink = '#211b1d';

function Face({ x = 100, y = 82 }: { x?: number; y?: number }) {
  return <g fill={ink}><circle cx={x - 13} cy={y} r="3.2"/><circle cx={x + 13} cy={y} r="3.2"/><path d={`M${x - 10} ${y + 13}q10 12 20 0`} fill="none" stroke={ink} strokeWidth="3.5" strokeLinecap="round"/></g>;
}

export default function Mascot({ variant = 'maker', className = '', style }: { variant?: MascotVariant; className?: string; style?: CSSProperties }) {
  if (variant === 'bird') return <svg className={className} style={style} viewBox="0 0 180 180" role="img" aria-label="Pip, a cheerful tailoring bird holding a needle">
    <path d="M43 132q-20 3-25-12 17 3 26-8" fill="#83cef6" stroke={ink} strokeWidth="4" strokeLinejoin="round"/>
    <ellipse cx="91" cy="105" rx="47" ry="42" fill="#e2fc91" stroke={ink} strokeWidth="4"/>
    <circle cx="97" cy="65" r="37" fill="#e2fc91" stroke={ink} strokeWidth="4"/>
    <path d="M63 46q5-24 20-27-2 13 4 23M91 31q13-18 24-11-11 8-9 19" fill="#ba9eff" stroke={ink} strokeWidth="4" strokeLinejoin="round"/>
    <path d="M130 65l28 10-27 11z" fill="#ffcf4a" stroke={ink} strokeWidth="4" strokeLinejoin="round"/>
    <circle cx="105" cy="59" r="4" fill={ink}/><path d="M113 49q8-5 14 1" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round"/>
    <path d="M53 100q27-15 47 14-25 19-47-14" fill="#83cef6" stroke={ink} strokeWidth="4"/>
    <path d="M69 145l-4 17m37-17 5 17m-48 0h17m23 0h18" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round"/>
    <path d="M133 120l24-33m-3-7 7 7" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round"/>
    <path d="M151 84q19 12 3 27" fill="none" stroke="#d9533f" strokeWidth="3" strokeDasharray="4 5"/>
  </svg>;

  if (variant === 'color') return <svg className={className} style={style} viewBox="0 0 200 220" role="img" aria-label="Rang, a playful color palette character">
    <path d="M103 25c54-2 87 37 77 84-7 34-34 28-45 45-12 19-17 41-48 39-45-3-70-40-65-83C28 63 57 27 103 25z" fill="#ba9eff" stroke={ink} strokeWidth="5"/>
    <circle cx="65" cy="70" r="14" fill="#ffcf4a" stroke={ink} strokeWidth="4"/><circle cx="106" cy="55" r="14" fill="#83cef6" stroke={ink} strokeWidth="4"/><circle cx="145" cy="79" r="14" fill="#e2fc91" stroke={ink} strokeWidth="4"/><circle cx="55" cy="118" r="14" fill="#d9533f" stroke={ink} strokeWidth="4"/>
    <path d="M126 130q-15-20-32-2-12 14-27 1-8 34 25 39 37 4 34-38z" fill="#fff5ee" stroke={ink} strokeWidth="4"/>
    <Face x={101} y={139}/>
    <path d="M30 180q-5 18 8 25m122-37q15 9 10 24" fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round"/>
  </svg>;

  if (variant === 'avatar') return <svg className={className} style={style} viewBox="0 0 200 240" role="img" aria-label="Mitu, a cartoon dress form character">
    <path d="M99 16v19" stroke={ink} strokeWidth="5" strokeLinecap="round"/><circle cx="99" cy="13" r="7" fill="#ffcf4a" stroke={ink} strokeWidth="4"/>
    <path d="M73 42q26-19 53 0l-8 30q34 25 30 71l-20 63H72l-20-63q-4-46 30-71z" fill="#83cef6" stroke={ink} strokeWidth="5" strokeLinejoin="round"/>
    <path d="M82 72q18 20 36 0M62 139h75M72 206v12m56-12v12m-65 0h19m37 0h19" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round"/>
    <Face x={100} y={111}/>
    <path d="M49 99q-27 15-24 44m125-44q27 15 24 44" fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round"/>
    <path d="M19 142l12 3m138-3 12-3" stroke="#d9533f" strokeWidth="7" strokeLinecap="round"/>
    <path d="M147 52l12-14m-3 24 18-4M39 49 28 35" fill="none" stroke="#d9533f" strokeWidth="5" strokeLinecap="round"/>
  </svg>;

  return <svg className={className} style={style} viewBox="0 0 220 250" role="img" aria-label="Mina, a cartoon designer with a measuring tape">
    <path d="M57 91q-7-67 53-67 61 0 54 67l-14 34H71z" fill="#34262c" stroke={ink} strokeWidth="5"/>
    <circle cx="110" cy="83" r="42" fill="#c98262" stroke={ink} strokeWidth="5"/>
    <path d="M68 74q9-44 44-34 37-3 43 38-24-2-42-25-15 22-45 21" fill="#34262c" stroke={ink} strokeWidth="4" strokeLinejoin="round"/>
    <Face x={110} y={84}/>
    <path d="M85 120v18h50v-18" fill="#c98262" stroke={ink} strokeWidth="5"/>
    <path d="M55 231l9-77q17-20 46-20 31 0 49 20l10 77z" fill="#d9533f" stroke={ink} strokeWidth="5" strokeLinejoin="round"/>
    <path d="M90 137l20 24 20-24M110 161v70" fill="none" stroke={ink} strokeWidth="4"/>
    <path d="M66 154q-35 22-33 57m126-57q29 18 30 45" fill="none" stroke="#c98262" strokeWidth="17" strokeLinecap="round"/>
    <path d="M29 206q17-9 26 4m132-14q-13-5-20 7" fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round"/>
    <path d="M45 176q20 8 29-5M46 188q20 8 29-5M162 166q12 13 27 9" fill="none" stroke="#ffcf4a" strokeWidth="12" strokeLinecap="round"/>
    <path d="M45 176q20 8 29-5M46 188q20 8 29-5M162 166q12 13 27 9" fill="none" stroke={ink} strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round"/>
    <path d="M179 61l7-15m4 24 16-5M38 70l-14-8" fill="none" stroke="#ba9eff" strokeWidth="6" strokeLinecap="round"/>
  </svg>;
}
