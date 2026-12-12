'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
type Item=Record<string,any>;
type Api=(path:string,method?:string,body?:any,raw?:boolean)=>Promise<any>;
export type LookHandoff={design_id?:string;design_version?:number;beauty_look_id?:string;tryon_job_id?:string;palette?:boolean;sequence?:number};
const fresh=()=>({name:'My complete look',design_id:'',design_version:0,beauty_look_id:null as string|null,tryon_job_id:null as string|null,palette_action:'keep',accessories:{} as Item,occasion:'',notes:''});
const roles=['bag','shoes','jewelry','scarf','glasses'];
const labels:Item={bag:'Bag',shoes:'Shoes',jewelry:'Jewelry',scarf:'Hijab / scarf',glasses:'Glasses'};

export function accessorySuggestions(color:string,palette:Item|null){
 const choices=palette?.favorites?.length?palette.favorites:palette?.colors||[];
 const hex=/^#[a-f\d]{6}$/i.test(color)?color:'#a6b7a5';
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 const complement='#'+rgb.map(n=>(255-n).toString(16).padStart(2,'0')).join('');
 return roles.map((role,i)=>({role,enabled:role!=='scarf',family:role==='glasses'?'Outfit color':choices[i%Math.max(1,choices.length)]?.name||(i%2?'Soft neutral':'Complementary accent'),hex:role==='glasses'?hex:choices[i%Math.max(1,choices.length)]?.hex||(i%2?'#e6dfd0':complement)}));
}

function PrivateImage({path,alt,api,unavailable=false}:{path?:string|null;alt:string;api:Api;unavailable?:boolean}){
  const [url,setUrl]=useState(''),[error,setError]=useState('');const apiRef=useRef(api);apiRef.current=api;
  useEffect(()=>{let alive=true,object='';setUrl('');setError('');if(path)apiRef.current(path,'GET',undefined,true).then(blob=>{if(alive){object=URL.createObjectURL(blob);setUrl(object)}}).catch(()=>{if(alive)setError('Linked image is unavailable or was deleted.')});return()=>{alive=false;if(object)URL.revokeObjectURL(object)}},[path]);
  return url?<img src={url} alt={alt}/>:<p className="look-empty" role={error?'status':undefined}>{error||(unavailable?'Linked image is unavailable or was deleted.':'No linked image selected. No replacement image is generated.')}</p>;
}


export default function CompleteMyLook({api,token,onAuth,handoff,onSource,active=true}:{api:Api;token:string;onAuth:()=>void;active?:boolean;handoff?:LookHandoff;onSource:(source:string,id?:string)=>void}){
 const [options,setOptions]=useState<Item>({designs:[],beauty_looks:[],tryons:[],palette:null}),[looks,setLooks]=useState<Item[]>([]);
 const [draft,setDraft]=useState(fresh),[saved,setSaved]=useState<Item|null>(null),[palette,setPalette]=useState<Item|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[sheet,setSheet]=useState(false),[dirty,setDirty]=useState(false);
 const apiRef=useRef(api);apiRef.current=api;
 const generation=useRef(0);
 const edit=(value:Partial<ReturnType<typeof fresh>>)=>{setDraft(d=>({...d,...value}));setDirty(true)};
 const reload=useCallback(async()=>{const current=generation.current;const [o,l]=await Promise.all([apiRef.current('/complete-looks/options'),apiRef.current('/complete-looks')]);if(current===generation.current){setOptions(o);setLooks(l)}return o},[]);
 useEffect(()=>{generation.current++;setSaved(null);setDraft(fresh());setPalette(null);setDirty(false);setOptions({designs:[],beauty_looks:[],tryons:[],palette:null});setLooks([]);setError('');setNotice('');if(token)reload().catch(e=>setError(e.message));return()=>{generation.current++}},[token,reload]);
 useEffect(()=>{if(token&&active)reload().then(async()=>{if(saved){const current=await apiRef.current('/complete-looks/'+saved.id);setSaved(current)}}).catch(e=>setError(e.message))},[active,token,reload]);
 useEffect(()=>{if(!handoff)return;setDraft(d=>({...d,...(handoff.design_id?{design_id:handoff.design_id,design_version:handoff.design_version??(handoff.design_id===d.design_id?d.design_version:0),tryon_job_id:handoff.tryon_job_id||null}:{}),...(handoff.beauty_look_id?{beauty_look_id:handoff.beauty_look_id}:{}),...(handoff.palette?{palette_action:'current'}:{})}));setDirty(true);setNotice('Your selected source is carried into this look. Other choices are preserved.')},[handoff]);
 useEffect(()=>{if(!active)setSheet(false)},[active]);
 useEffect(()=>{if(!sheet)return;const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;document.body.style.overflow='hidden';const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setSheet(false);if(e.key==='Tab'){const items=Array.from(document.querySelectorAll<HTMLElement>('.look-controls.open button:not(:disabled),.look-controls.open input:not(:disabled),.look-controls.open select,.look-controls.open textarea'));const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}}};document.addEventListener('keydown',key);return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',key);previous?.focus()}},[sheet]);
 useEffect(()=>{if(draft.palette_action==='current')setPalette(options.palette)},[draft.palette_action,options.palette]);
 useEffect(()=>{const stop=(event:BeforeUnloadEvent)=>{if(dirty){event.preventDefault();event.returnValue=''}};window.addEventListener('beforeunload',stop);return()=>window.removeEventListener('beforeunload',stop)},[dirty]);
 const design=options.designs.find((d:Item)=>d.id===draft.design_id),version=design?.versions.find((v:Item)=>v.version===draft.design_version);
 const stable=saved&&saved.design_id===draft.design_id&&saved.design_version===draft.design_version;
 const snapshot=stable?saved.design_snapshot:version?.snapshot;
 const beauty=options.beauty_looks.find((b:Item)=>b.id===draft.beauty_look_id);
 const tryon=options.tryons.find((t:Item)=>t.id===draft.tryon_job_id);
 const compatible=options.tryons.filter((t:Item)=>t.design_id===draft.design_id&&t.source_image_id===snapshot?.inspiration_id);
 const outfitPath=stable?saved.media.outfit:version?.image;
 const beautyPath=saved&&saved.beauty_look_id===draft.beauty_look_id?saved.media.makeup:beauty?.image;
 const tryonPath=saved&&saved.tryon_job_id===draft.tryon_job_id?saved.media.tryon:tryon?.image;
 async function work(task:()=>Promise<void>){setBusy(true);setError('');try{await task()}catch(e){setError(e instanceof Error?e.message:'The look could not be saved.')}finally{setBusy(false)}}
 function load(value:Item){setSaved(value);setDraft({name:value.name,design_id:value.design_id,design_version:value.design_version,beauty_look_id:value.beauty_look_id,tryon_job_id:value.tryon_job_id,palette_action:'keep',accessories:value.accessories,occasion:value.occasion,notes:value.notes});setPalette(value.palette_snapshot);setDirty(false)}
 async function open(id:string){if(dirty&&!window.confirm('Discard unsaved styling changes and open this look?'))return;load(await apiRef.current('/complete-looks/'+id));await reload();setNotice('Saved combination reopened with its garment and palette snapshots.')}
 async function save(){const value=await apiRef.current('/complete-looks'+(saved?'/'+saved.id:''),saved?'PUT':'POST',draft);load(value);await reload();setNotice('Complete look saved privately.');setSheet(false)}
 function suggest(){const suggestions=accessorySuggestions(snapshot?.color||'#a6b7a5',palette);edit({accessories:Object.fromEntries(suggestions.filter(s=>s.role!=='scarf'||draft.accessories.scarf?.enabled).map(({role,...item})=>[role,{...item,enabled:role==='scarf'?true:item.enabled}]))});setNotice('Editable color ideas from your palette and outfit. No products or availability are implied.')}
 if(!token)return <section className="look-intro">
   <div>
     <div className="eyebrow">STYLING BOARD</div>
     <h1>Complete <em>My Look</em></h1>
     <p>Bring a saved garment, makeup shades and accessories together. Sign in to start a private styling board.</p>
     <button className="primary" onClick={onAuth}>Sign in to start</button>
   </div>
 </section>;
 const controls=<><h2 id="look-controls-title">Style the combination</h2>
 <label>Look name<input value={draft.name} maxLength={100} onChange={e=>edit({name:e.target.value})}/></label>
 <label>Saved garment design<select value={draft.design_id} onChange={e=>{edit({design_id:e.target.value,design_version:options.designs.find((d:Item)=>d.id===e.target.value)?.versions.at(-1)?.version||0,tryon_job_id:null})}}><option value="">Choose a saved garment</option>{options.designs.map((d:Item)=><option key={d.id} value={d.id}>{d.name}</option>)}{draft.design_id&&!design&&<option value={draft.design_id}>Deleted / unavailable design</option>}</select></label>
 <label>Garment version<select value={draft.design_version} onChange={e=>edit({design_version:Number(e.target.value),tryon_job_id:null})}>{design?.versions.map((v:Item)=><option value={v.version} key={v.version}>{v.version?`Confirmed v${v.version}`:'Current draft snapshot'}</option>)}{!design&&<option value={draft.design_version}>Saved snapshot</option>}</select></label>
 <label>Saved makeup look<select value={draft.beauty_look_id||''} onChange={e=>edit({beauty_look_id:e.target.value||null})}><option value="">No makeup look</option>{options.beauty_looks.map((b:Item)=><option key={b.id} value={b.id} disabled={!b.available}>{b.name}{b.available?'':' (image unavailable)'}</option>)}{draft.beauty_look_id&&!beauty&&<option value={draft.beauty_look_id}>Deleted / unavailable makeup look</option>}</select></label>
 <label>Associated try-on<select value={draft.tryon_job_id||''} onChange={e=>edit({tryon_job_id:e.target.value||null})}><option value="">No try-on attached</option>{compatible.map((t:Item)=><option key={t.id} value={t.id}>{t.name} · original garment</option>)}{draft.tryon_job_id&&!tryon&&<option value={draft.tryon_job_id}>Deleted / unavailable try-on</option>}</select></label>
 <p className="small-text">Try-on attachments depict the original garment. Customized design choices are not applied to those pixels.</p>
 <h3>Personal color palette</h3><p>{palette?.subtype||'No palette snapshot selected.'}</p><div className="look-palette">{palette?.colors?.map((c:Item)=><span key={c.hex} title={c.name} style={{background:c.hex}} aria-label={c.name}/>)}</div>
 <div className="look-buttons"><button type="button" disabled={!options.palette} onClick={()=>{edit({palette_action:'current'});setPalette(options.palette)}}>Use saved color preferences</button><button type="button" onClick={()=>{edit({palette_action:'none'});setPalette(null)}}>Remove palette</button></div><p className="small-text">Saved palettes remain snapshots until you explicitly refresh them. Seasonal colors are styling preferences, not a diagnosis.</p>
 <h3>Accessory colors</h3><button type="button" onClick={suggest} disabled={!draft.design_id}>Suggest coordinating colors</button>
 {roles.map(role=>{const item=draft.accessories[role];return <div className="look-accessory" key={role}><label><input type="checkbox" checked={!!item?.enabled} onChange={e=>edit({accessories:{...draft.accessories,[role]:{family:item?.family||'Your choice',hex:item?.hex||'#e6dfd0',enabled:e.target.checked}}})}/>{labels[role]}</label>{item?.enabled&&<div><label>Color<input aria-label={`${labels[role]} color`} type="color" value={item.hex} onChange={e=>edit({accessories:{...draft.accessories,[role]:{...item,hex:e.target.value}}})}/></label><label>Color family<input aria-label={`${labels[role]} color family`} maxLength={60} value={item.family} onChange={e=>edit({accessories:{...draft.accessories,[role]:{...item,family:e.target.value}}})}/></label></div>}</div>})}
 <label>Occasion<input value={draft.occasion} maxLength={100} onChange={e=>edit({occasion:e.target.value})} placeholder="Dinner, Eid, work, wedding…"/></label>
 <label>Look notes<textarea value={draft.notes} maxLength={2000} onChange={e=>edit({notes:e.target.value})}/></label>
 <button className="primary full" disabled={busy||!draft.design_id||!draft.name.trim()} onClick={()=>work(save)}>{busy?'Saving…':saved?'Save look changes':'Save complete look'}</button>
 </>;
 return <section className="complete-look"><div className="page-heading"><div><div className="eyebrow">ONE CONNECTED STYLING WORKSPACE</div><h1>Complete <em>My Look</em></h1><p>Combine your saved outfit, makeup and colors. A styling board, not a generated full-body beauty try-on.</p></div><button className="secondary" onClick={()=>{if(dirty&&!window.confirm('Discard unsaved styling changes?'))return;setDraft(fresh());setSaved(null);setPalette(null);setDirty(false);setNotice('New combination started.')}}>New complete look</button></div>
 {error&&<p className="inline-error" role="alert">{error}</p>}{notice&&<p role="status" className="look-notice">{notice}</p>}
 <div className="look-layout"><div><div className="look-board"><section className="panel"><h2>Outfit</h2><p>{snapshot?.name||'Select a saved garment'} · {draft.design_version?`v${draft.design_version}`:'draft snapshot'}</p><PrivateImage path={active?outfitPath:null} unavailable={!!draft.design_id&&!outfitPath} alt="Selected garment photograph" api={api}/>{snapshot&&<p className="small-text">Confirmed/saved choices: {snapshot.neckline}, {snapshot.sleeves}, {snapshot.color}. The photograph remains the original inspiration.</p>}<button className="text-button" disabled={!draft.design_id||saved?.design_available===false} onClick={()=>onSource('studio',draft.design_id)}>Return to Design Studio</button></section>
 <section className="panel"><h2>Makeup</h2><PrivateImage path={active?beautyPath:null} unavailable={!!draft.beauty_look_id&&!beautyPath} alt="Saved makeup preview" api={api}/><button className="text-button" onClick={()=>onSource('beauty',draft.beauty_look_id||undefined)}>Return to Beauty Studio</button></section>
 {draft.tryon_job_id&&<section className="panel look-tryon"><h2>Attached original-garment try-on</h2><PrivateImage path={active?tryonPath:null} unavailable={!!draft.tryon_job_id&&!tryonPath} alt="Attached existing try-on result" api={api}/><p className="small-text">Existing local research visualization — not a fitting guarantee. No new inference was run.</p><button className="text-button" onClick={()=>onSource('tryon',draft.tryon_job_id||undefined)}>Return to Try-On Studio</button></section>}</div>
 <section className="panel look-summary"><h2>{draft.name}</h2><p>{draft.occasion||'Choose your occasion'} · {palette?.subtype||'Your own colors'}</p><div className="look-summary-swatches">{roles.filter(r=>draft.accessories[r]?.enabled).map(r=><span key={r}><i style={{background:draft.accessories[r].hex}}/>{labels[r]} · {draft.accessories[r].family}</span>)}</div><p>{draft.notes||'Add the details that make this combination yours.'}</p><small>{dirty?'Unsaved styling changes':saved?'Saved privately · '+new Date(saved.updated).toLocaleString():'Choose your existing records to begin.'}</small><button className="text-button" onClick={()=>onSource('color')}>Open Personal Color Studio</button></section></div>
 <aside className={"panel look-controls"+(sheet?" open":"")} role={sheet?"dialog":undefined} aria-modal={sheet||undefined} aria-label="Complete look controls">{sheet&&<button className="secondary" autoFocus onClick={()=>setSheet(false)}>Close styling controls</button>}{controls}</aside></div>
 <button className="look-mobile-toggle primary" onClick={()=>setSheet(true)}>Style & save this look</button>
 {sheet&&<div className="look-sheet-backdrop" onClick={()=>setSheet(false)}/>}
 <section className="panel look-library"><h2>Your complete looks</h2><p>Reopen snapshots or make a copy. Deleting a board does not delete its source media.</p>{!looks.length&&<p>No complete looks saved yet.</p>}<div>{looks.map(look=><article key={look.id}><h3>{look.name}</h3><p>{look.occasion||'Any occasion'}</p><small>{look.design_version?`Garment v${look.design_version}`:'Saved draft snapshot'} · {look.palette_snapshot?.subtype||'No palette'}</small><div className="look-buttons"><button onClick={()=>work(()=>open(look.id))}>Open {look.name}</button><button aria-label={`Duplicate ${look.name}`} onClick={()=>work(async()=>{if(dirty&&!window.confirm('Discard unsaved changes and open a duplicate?'))return;load(await apiRef.current(`/complete-looks/${look.id}/duplicate`,'POST'));await reload();setNotice('Independent copy saved. Source media are shared references.');})}>Duplicate</button><button aria-label={`Delete ${look.name}`} onClick={()=>work(async()=>{if(!window.confirm('Delete this styling board? Its source photos, designs and looks will remain.'))return;await apiRef.current(`/complete-looks/${look.id}`,'DELETE');if(saved?.id===look.id){setSaved(null);setDraft(fresh());setDirty(false);setPalette(null)}await reload();setNotice('Complete look deleted; source records preserved.');})}>Delete</button></div></article>)}</div></section>
 </section>;
}
