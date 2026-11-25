'use client';
import {useEffect,useState} from 'react';
type Item=Record<string,any>;

export default function FitAvatar({profiles,design,api,token}:{profiles:Item[];design:Item;token:string;api:(path:string,method?:string,body?:any)=>Promise<any>}){
 const [profile,setProfile]=useState(''),[height,setHeight]=useState(''),[view,setView]=useState('front'),[base,setBase]=useState('neutral');
 const [saved,setSaved]=useState<Item[]>([]),[showGarment,setShowGarment]=useState(false),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{if(token)api('/avatars').then(setSaved).catch(e=>setMessage(e.message));else setSaved([])},[token]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{if(!profiles.some(p=>p.id===profile))setProfile(profiles[0]?.id||'')},[profiles,profile]);
 const selected=profiles.find(p=>p.id===profile),heightCm=Number(height),usable=selected&&heightCm>0&&heightCm<=250;
 // Circumference/pi assumes a circular cross-section. Side width and vertical
 // landmarks are estimated; this is not a scan or dimensional fit prediction.
 const width=(key:string)=>Math.min(100,Math.max(15,(Number(selected?.[key])||90)/Math.PI*1.7*(view==='side'?.6:1)));
 const bust=width('bust'),waist=width('waist'),hip=width('hip'),bodyHeight=Math.min(330,Math.max(160,heightCm*1.7));
 const shoulder=Math.min(120,Math.max(30,(Number(selected?.shoulder)||38)*1.7));
 const top=55,bottom=top+bodyHeight,waistY=top+bodyHeight*.36,hipY=top+bodyHeight*.48;
 const outline=`M ${150-shoulder/2} ${top} L ${150-bust/2} ${top+bodyHeight*.2} L ${150-waist/2} ${waistY} L ${150-hip/2} ${hipY} L 130 ${bottom} L 147 ${bottom} L 150 ${hipY+30} L 153 ${bottom} L 170 ${bottom} L ${150+hip/2} ${hipY} L ${150+waist/2} ${waistY} L ${150+bust/2} ${top+bodyHeight*.2} L ${150+shoulder/2} ${top} Z`;
 const hemY=Math.min(bottom,top+(Number(design.finished_dimensions?.length)||Number(selected?.length)||105)*1.7);
 const hemWidth=hip*(design.silhouette==='Flared'?1.6:design.silhouette==='A-line'?1.25:1);
 function load(a:Item){setProfile(a.measurement_id);setHeight(String(a.height_cm));setView(a.view);setBase(a.base);setMessage('Saved settings loaded. Proportions remain approximate.')}
 return <section className="panel fit-avatar" aria-label="My fit avatar"><div className="eyebrow">SILAIID VISUALIZATION</div><h2>My fit avatar</h2>
  <p>Approximate proportions, not a body reconstruction or fitting guarantee. Circumferences alone do not determine body shape. Side/back shape, pose and vertical landmarks are estimated; height is supplied separately.</p>
  {!profiles.length?<p>Save and approve a SilaiID measurement version first.</p>:<><div className="form-pair"><label>Avatar measurement version<select value={profile} onChange={e=>setProfile(e.target.value)}>{profiles.map(p=><option value={p.id} key={p.id}>{p.name} · v{p.version}</option>)}</select></label><label>Height (cm)<input type="number" min="0.1" max="250" step="any" value={height} onChange={e=>setHeight(e.target.value)}/></label></div>
  <label>Base illustration<select value={base} onChange={e=>setBase(e.target.value)}><option value="neutral">Neutral</option><option value="rounded">Rounded outline</option></select></label>
  <div className="choices"><div>{['front','side','back'].map(v=><button type="button" key={v} aria-pressed={view===v} onClick={()=>setView(v)}>{v} view</button>)}</div></div>
  {usable?<svg viewBox="0 0 300 420" role="img" aria-label={`Approximate ${view} fit avatar using measurement version ${selected.version}`}><circle cx="150" cy="29" r={base==='rounded'?21:18} fill="#e6dfd0" stroke="#576658"/><path d={outline} fill="#e6dfd0" stroke="#576658" strokeLinejoin={base==='rounded'?'round':'miter'}/>
   {showGarment&&<path d={`M ${150-shoulder/2} ${top} L ${150-hemWidth/2} ${hemY} L ${150+hemWidth/2} ${hemY} L ${150+shoulder/2} ${top} Z`} fill={design.color} stroke="#576658" opacity=".85"/>}<text x="150" y="412" textAnchor="middle" fontSize="10">{view} · approximate / estimated proportions</text></svg>:<p>Enter your height to draw the proportion illustration. No height is inferred.</p>}
  <label className="checkbox"><input type="checkbox" checked={showGarment} onChange={e=>setShowGarment(e.target.checked)}/>Show current design silhouette (length, color and silhouette only)</label>
  <p className="small-text">This view does not render fabric drape, neckline, sleeves, stretch or ease. Front/side/back are separate 2D schematic views, not a rotatable 3D model.</p>
  <div className="form-pair"><button className="secondary" type="button" onClick={()=>{setView('front');setBase('neutral');setShowGarment(false);setMessage('View reset; saved measurements are unchanged.')}}>Reset view</button><button className="primary" type="button" disabled={!usable||busy} onClick={async()=>{setBusy(true);try{const value=await api('/avatars','POST',{measurement_id:profile,height_cm:heightCm,view,base});setSaved([...saved,value]);setMessage('Avatar settings saved with this measurement snapshot.')}catch(e){setMessage(e instanceof Error?e.message:'Save failed.')}finally{setBusy(false)}}}>Save avatar settings</button></div>
  {saved.slice(-3).reverse().map(a=><button type="button" className="text-button" key={a.id} onClick={()=>load(a)}>Load saved avatar · SilaiID v{a.measurements.version}</button>)}</>}{message&&<p role="status">{message}</p>}
 </section>;
}
