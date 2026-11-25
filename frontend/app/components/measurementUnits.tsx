export const measurementKeys=['bust','waist','hip','shoulder','sleeve','length'] as const;

export function changeMeasurementUnit(profile:Record<string,any>,unit:string){
 if(unit===profile.unit)return profile;
 const factor=unit==='in'?1/2.54:2.54;
 const converted:Record<string,any>={...profile,unit,approved:false};
 for(const key of measurementKeys){
  if(profile[key]!==''&&profile[key]!=null)converted[key]=Number(profile[key])*factor;
 }
 return converted;
}

export function measurementWarnings(profile:Record<string,any>){
 const shoulder=Number(profile.shoulder)*(profile.unit==='in'?2.54:1);
 return shoulder>70?['Please check shoulder width and unit. Measure across the shoulders rather than around the body. Keep this value only if it is the measurement you intended.']:[];
}

export function MeasurementGuide(){
 return <div className="measurement-guide"><svg viewBox="0 0 220 240" role="img" aria-label="Measurement guide: bust, waist and hip around the body; shoulder across the back; sleeve and length are garment preferences">
  <circle cx="110" cy="25" r="17" fill="none" stroke="currentColor"/><path d="M90 46L64 60 42 145 58 150 77 98 78 137 67 215H153L142 137 143 98 162 150 178 145 156 60 130 46Z" fill="#e9eee7" stroke="currentColor"/>
  {[['Bust',85],['Waist',122],['Hip',159]].map(([text,y])=><g key={text}><path d={`M76 ${y}H144`} stroke="#9b4943" strokeDasharray="4 3"/><text x="149" y={Number(y)+3} fontSize="10">{text}</text></g>)}
  <path d="M77 58H143" stroke="#9b4943"/><text x="84" y="54" fontSize="9">Shoulder</text>
 </svg><p>Measure bust, waist and hip around the body; shoulder across the back. Sleeve and length record preferred garment dimensions. Ask a tailor if the measurement definition is unclear.</p></div>;
}
