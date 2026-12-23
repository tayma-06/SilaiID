'use client';
import {useEffect,useState} from 'react';
import {editValue, limits, fields as dimensions} from '../lib/photoMeasurements';
type Item=Record<string,any>;

export function ConstructionEditor({design,onChange}:{design:Item;onChange:(value:Item)=>void}){
 const details=design.construction||{};
 const fields=[['front_details','Front construction details',500],['back_details','Back construction details',500],
  ['closure','Closure',120],['lining','Lining',120],['pockets','Pockets',120],['sleeve_finish','Sleeve finish',120],
  ['embellishment_placement','Decoration placement',300],['garment_length_note','Length / hem instructions',120],
  ['unresolved_questions','Questions for the tailor',600]] as const;
 return <details className="construction-editor"><summary>Construction & finished dimensions</summary>
  <p className="small-text">These details are saved in your specification. Use Shape, construction & print above for details shown in the illustration; hidden construction instructions stay in the tailoring specification. Leave unknown values blank; the sheet will ask your tailor to confirm them.</p>
  {fields.map(([key,label,max])=><label key={key}>{label}<textarea maxLength={max} value={details[key]||''} onChange={e=>onChange({...design,construction:{...details,[key]:e.target.value}})}/></label>)}
  <h3>Finished garment dimensions (optional, cm)</h3><p>Enter only dimensions you know. These are separate from body measurements and do not include automatically calculated ease or seam allowance.</p>
  <div className="measurement-fields">
    {dimensions.map(key => <label key={key}>Finished {key} (cm)
      {design.finished_dimensions?.photo_estimates?.includes(key) && <span>Photo estimate</span>}
      <input type="number" min="0.1" max={limits[key]} step="any"
        value={design.finished_dimensions?.[key] ?? ''}
        onChange={e => onChange({...design, finished_dimensions: editValue(
          design.finished_dimensions || {}, key, e.target.value === '' ? null : Number(e.target.value)
        )})}/>
    </label>)}
  </div>
 </details>;
}

export function SpecificationPreview({design,api}:{design:Item;api:(path:string,method?:string,data?:any,raw?:boolean)=>Promise<any>}){
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url]);
 useEffect(()=>{setUrl('');setError('')},[design.id,design.versions?.length]);
 return <section className="specification-preview"><h3>Confirmed tailoring specification</h3>
  <p className="small-text">Visual design sheet, approved measurement snapshot, construction decisions and unresolved questions. Long instructions may add pages. Preview uses the latest confirmed version; draft edits need a new confirmation.</p>
  <button className="secondary full" disabled={busy||!design.versions?.length} onClick={async()=>{setBusy(true);setError('');try{const blob=await api(`/designs/${design.id}/brief.pdf`,'GET',undefined,true);setUrl(URL.createObjectURL(blob))}catch(e){setError(e instanceof Error?e.message:'Could not load the specification.')}finally{setBusy(false)}}}>{busy?'Loading specification…':'Preview confirmed PDF'}</button>
  {error&&<p role="alert">{error}</p>}
  {url&&<><iframe title="Confirmed tailoring specification PDF" src={url}/><a className="text-button" href={url} target="_blank" rel="noreferrer">Open PDF in a new tab</a></>}
 </section>;
}
