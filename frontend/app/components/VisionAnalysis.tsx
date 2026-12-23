'use client';
import {useEffect,useRef,useState} from 'react';
import {Check,RefreshCw,Sparkles} from 'lucide-react';
import { detailOptions, detailLabels, detailLabel, type DesignDetails, type DetailKey } from '../lib/designDetails';

type Attributes = {
  garment_category:string; silhouette:string; neckline:string; sleeve_length:string;
  sleeve_style:string; visible_pattern:string; main_colors:{name:string;hex:string}[];
  design_details?: Partial<DesignDetails>;
  decoration:string[]; uncertain_fields:{field:string;reason:string}[];
};
type Status={provider:string;model:string|null;available:boolean;external:boolean;destination:string|null;reason:string|null};
type Job={id:string;status:string;provider:string;model:string;attributes:Attributes|null;error:string|null};
type Api=(path:string,method?:string,data?:unknown)=>Promise<any>;
const options:Record<string,string[]>={
 garment_category:['kameez','kurti','top','dress','saree','pants','other','unknown','not_visible'],
 silhouette:['straight','a_line','flared','other','unknown','not_visible'],
 neckline:['round','v_neck','square','boat','collar','other','unknown','not_visible'],
 sleeve_length:['sleeveless','short','three_quarter','full','other','unknown','not_visible'],
 sleeve_style:['straight','bell','puff','gathered','flutter','cape','other','unknown','not_visible'],
 visible_pattern:['solid','floral','botanical','geometric','striped','checkered','polka_dot','paisley','color_blocked','abstract','other','unknown','not_visible']
};
const decor=['embroidery','lace','print','plain','other','unknown','not_visible'];
const label=(s:string)=>s.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());

export default function VisionAnalysis({inspirationId,api,onApply}:{inspirationId:string;api:Api;onApply:(fields:Record<string,unknown>)=>void}){
 const [info,setInfo]=useState<Status|null>(null),[job,setJob]=useState<Job|null>(null),[draft,setDraft]=useState<Attributes|null>(null);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[consent,setConsent]=useState(false),[approved,setApproved]=useState(false),[primaryHex,setPrimaryHex]=useState('');
 const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 // The owning screen remounts this component for each image. No private-image request
 // is made automatically: this effect only reads status and previously saved output.
 useEffect(()=>{let cancelled=false;Promise.all([api('/vision/status'),api(`/inspirations/${inspirationId}/analysis`)]).then(([s,j])=>{if(!cancelled){setInfo(s);setJob(j);if(j?.attributes)setDraft(j.attributes)}}).catch(e=>{if(!cancelled)setError(e.message)});return()=>{cancelled=true}},[inspirationId]);
 useEffect(()=>{
   if(!job||!['queued','running'].includes(job.status))return;
   let cancelled=false;
   const timer=setTimeout(()=>api(`/vision/jobs/${job.id}`).then(j=>{if(!cancelled){setJob(j);if(j.attributes)setDraft(j.attributes)}}).catch(e=>{if(!cancelled){setError('Could not check analysis status. Reload this inspiration to reconnect. '+e.message);setJob(null)}}),1800);
   return()=>{cancelled=true;clearTimeout(timer)};
 },[job]);
 const pending=busy||!!job&&['queued','running'].includes(job.status);
 async function analyze(){setError('');setBusy(true);setApproved(false);setDraft(null);setJob(null);try{
   const j=await api(`/inspirations/${inspirationId}/analyze`,'POST',{external_opt_in:consent,consent_destination:info?.destination||null});setJob(j);
 }catch(e){setError(e instanceof Error?e.message:'Analysis failed. Continue manually or retry.')}finally{setBusy(false)}}
 async function apply(){if(!draft||!job)return;setBusy(true);setError('');try{
   const review=await api(`/inspirations/${inspirationId}/analyses/${job.id}/review`,'POST',{attributes:draft,approved});
   const fields:Record<string,unknown>={analysis_review_id:review.id,decoration:draft.decoration,
     sleeve_style:({straight:'Straight',bell:'Bell',puff:'Puff',gathered:'Gathered',flutter:'Flutter',cape:'Cape',other:'Other',unknown:'Unknown',not_visible:'Not visible'} as Record<string,string>)[draft.sleeve_style]};
    const maps:Record<string,Record<string,string>>={garment:{kameez:'Kameez',kurti:'Kurti',dress:'Dress',top:'Top',saree:'Other',pants:'Other',other:'Other'},silhouette:{straight:'Straight',a_line:'A-line',flared:'Flared'},neckline:{round:'Round',v_neck:'V-neck',square:'Square',boat:'Boat',collar:'Collar'},sleeves:{sleeveless:'Sleeveless',short:'Short',three_quarter:'Three-quarter',full:'Full'},pattern:{solid:'Plain',floral:'Floral',botanical:'Botanical',geometric:'Geometric',striped:'Striped',checkered:'Checkered',paisley:'Paisley',color_blocked:'Color blocked',polka_dot:'Polka dot',abstract:'Abstract',other:'Other'}};
    const values:Record<string,string>={garment:draft.garment_category,silhouette:draft.silhouette,neckline:draft.neckline,sleeves:draft.sleeve_length,pattern:draft.visible_pattern};
    for(const [key,map] of Object.entries(maps)){if(map[values[key]])fields[key]=map[values[key]]}
    fields.print_colors=draft.main_colors.map(item=>item.hex);
    fields.details=draft.design_details||{};
    fields.accent_color=null;
    const chosen=draft.main_colors.find(color=>color.hex===primaryHex)??draft.main_colors[0];
    if(chosen){fields.color=chosen.hex;const secondary=draft.main_colors.find(color=>color.hex!==chosen.hex);if(secondary)fields.accent_color=secondary.hex;}
   if(draft.decoration.includes('embroidery')&&draft.visible_pattern==='solid')fields.pattern='Embroidery';
   if(mounted.current)onApply(fields);
 }catch(e){setError(e instanceof Error?e.message:'Could not save your review.')}finally{setBusy(false)}}
 function change(key:string,value:string){if(!draft)return;setDraft({...draft,[key]:value});setApproved(false)}
 return <section className="vision-analysis" aria-label="AI garment analysis"><div className="vision-heading"><Sparkles size={18}/><div><h3>Recognize the visible details</h3><p>{info?.provider==='hosted'?'Hosted AI model':info?.external?'Configured remote GPU model':'Local garment understanding'} · suggestions for you to review</p></div></div>
 {!info&&<p role="status">Checking the inference runtime…</p>}
 {info&&<><p className="vision-model">{info.model||'Manual entry'} · {info.available?(info.external?'Remote provider configured; runtime availability checked when requested.':'Local inference runtime is ready; review every suggestion.'):'Unavailable'}</p>
 {!info.available&&<div className="info" role="status"><p>{info.reason} Your photograph is saved. You can continue in the manual editor.</p></div>}
 {info.external&&<label className="checkbox"><input type="checkbox" checked={consent} disabled={pending} onChange={e=>setConsent(e.target.checked)}/>I allow this garment photo to be sent to {info.destination||'the configured provider'} for this analysis. Provider retention policies apply. This is optional.</label>}
 <button type="button" className="secondary full" disabled={!info.available||pending||(info.external&&!consent)} onClick={analyze}><RefreshCw size={15} className={pending?'spinning':''}/>{pending?'Analyzing your image…':job?'Analyze again':'Analyze garment'}</button></>}
 {pending&&<p className="vision-progress" role="status">{job?.status==='queued'?'Queued for inference.':'Reading the visible garment details.'} {info?.provider==='hosted'?'The hosted model is analyzing your photo; this can take a few seconds.':'The first local request also loads the model into GPU memory.'} You can keep editing manually.</p>}
 {(error||job?.error)&&<div role="alert" className="vision-error">{error||job?.error}</div>}
 {draft&&job?.status==='succeeded'&&<div className="vision-results"><div className="eyebrow">MODEL SUGGESTIONS · NOT YET APPLIED</div><p>Correct anything uncertain. Unknown and hidden details remain unresolved; the editor’s existing choices for those fields stay yours to check. Your full review, including sleeve style and decoration, is saved with the design reference.</p>
 <div className="form-pair">{Object.entries(options).map(([key,values])=><label key={key}>{label(key)}<select value={draft[key as keyof Attributes] as string} onChange={e=>change(key,e.target.value)}>{values.map(v=><option key={v} value={v}>{label(v)}</option>)}</select></label>)}</div>
 <fieldset className="extracted-construction"><legend>Visible dress construction</legend><div className="form-pair">{(Object.keys(detailOptions) as DetailKey[]).map(key=><label key={key}>{detailLabels[key]}<select value={draft.design_details?.[key]||'unknown'} onChange={e=>{setDraft({...draft,design_details:{...draft.design_details,[key]:e.target.value}});setApproved(false)}}>{detailOptions[key].map(value=><option key={value} value={value}>{detailLabel(value)}</option>)}</select></label>)}</div><label>Visible skirt panels / tiers<input type="number" min="0" max="5" value={draft.design_details?.tiers||0} onChange={e=>{setDraft({...draft,design_details:{...draft.design_details,tiers:Math.max(0,Math.min(5,Math.floor(Number(e.target.value)||0)))}});setApproved(false)}}/></label><label>Visible detail notes<textarea maxLength={500} value={draft.design_details?.notes||''} onChange={e=>{setDraft({...draft,design_details:{...draft.design_details,notes:e.target.value}});setApproved(false)}}/></label></fieldset>
 <fieldset className="choices"><legend>Visible decoration</legend><div>{decor.map(v=><button type="button" key={v} className={draft.decoration.includes(v)?'chosen':''} aria-pressed={draft.decoration.includes(v)} onClick={()=>{const next=draft.decoration.includes(v)?draft.decoration.filter(x=>x!==v):[...draft.decoration,v];if(next.length){setDraft({...draft,decoration:next});setApproved(false)}}}>{label(v)}</button>)}</div></fieldset>
 <label>Main garment colors (approximate)</label><p className="vision-color-note">Choose which visible color becomes the design color. Split and color-blocked garments can have more than one.</p>{draft.main_colors.map((c,i)=><div className="vision-color" key={i}><input type="radio" name="primary-garment-color" aria-label={`Use color ${i+1} as design color`} checked={(draft.main_colors.find(color=>color.hex===primaryHex)??draft.main_colors[0])?.hex===c.hex} onChange={()=>setPrimaryHex(c.hex)}/><input aria-label={`Color ${i+1} name`} value={c.name} maxLength={40} onChange={e=>{setDraft({...draft,main_colors:draft.main_colors.map((v,n)=>n===i?{...v,name:e.target.value}:v)});setApproved(false)}}/><input aria-label={`Color ${i+1} swatch`} type="color" value={c.hex} onChange={e=>{setDraft({...draft,main_colors:draft.main_colors.map((v,n)=>n===i?{...v,hex:e.target.value}:v)});setApproved(false)}}/><button type="button" className="text-button" onClick={()=>{setDraft({...draft,main_colors:draft.main_colors.filter((_,n)=>n!==i)});setApproved(false)}}>Remove</button></div>)}{draft.main_colors.length<5&&<button type="button" className="text-button" onClick={()=>{setDraft({...draft,main_colors:[...draft.main_colors,{name:'Color to confirm',hex:'#a6b7a5'}]});setApproved(false)}}>Add a visible color</button>}
 {draft.uncertain_fields.length>0&&<div className="vision-uncertain"><h4>Model uncertainty — please check</h4>{draft.uncertain_fields.map((u,i)=><p key={i}><b>{label(u.field)}:</b> {u.reason}</p>)}</div>}
 <label className="checkbox"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>I reviewed these suggestions and approve using the supported details in my design. Fabric and measurements still need my input.</label>
 <button type="button" className="primary full" disabled={!approved||busy||draft.main_colors.some(c=>!c.name.trim())} onClick={apply}><Check size={16}/>Use reviewed suggestions</button>
 </div>}
 </section>
}
