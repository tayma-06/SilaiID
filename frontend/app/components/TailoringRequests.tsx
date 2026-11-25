'use client';
import {useEffect,useState} from 'react';

type Item=Record<string,any>;
type Api=(path:string,method?:string,body?:any)=>Promise<any>;

export default function TailoringRequests({design,token,api}:{design:Item;token:string;api:Api}){
 const [phone,setPhone]=useState(''),[consent,setConsent]=useState(false),[approved,setApproved]=useState(false);
 const [status,setStatus]=useState<Item|null>(null),[requests,setRequests]=useState<Item[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function refresh(){
  const [s,r]=await Promise.all([api('/sms/status'),api('/tailoring-requests')]);
  setStatus(s);setRequests(r.filter((x:Item)=>x.design_id===design.id));
 }
 useEffect(()=>{setRequests([]);setApproved(false);setConsent(false);setStatus(null);if(token)refresh().catch(e=>setError(e.message));},[token,design.id]); // eslint-disable-line react-hooks/exhaustive-deps
 async function act(action:()=>Promise<void>){setBusy(true);setError('');try{await action()}catch(e){setError(e instanceof Error?e.message:'Request failed.')}finally{setBusy(false)}}
 const pending=requests.find(r=>r.status==='awaiting_approval'&&r.version===design.versions?.length);
 return <section aria-label="Tailoring SMS request">
  <h3>Send a tailoring request</h3>
  <p className="small-text">Share a garment summary and request reference through Applink. Measurements, photographs and personal notes are excluded. Gateway acceptance does not mean delivery.</p>
  <p role="status">{status?.reason||'Sign in to check Applink availability.'}</p>
  <label>Tailor phone number<input type="tel" placeholder="+8801XXXXXXXXX" value={phone} onChange={e=>{setPhone(e.target.value);setConsent(false)}}/></label>
  <label className="checkbox"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>I approve sharing this confirmed garment summary and reference with this tailor through Applink.</label>
  <button className="secondary full" disabled={busy||!token||!consent||design.status!=='Ready'} onClick={()=>act(async()=>{
   await api(`/designs/${design.id}/tailoring-requests`,'POST',{phone,consent:true,version:design.versions.length,request_id:crypto.randomUUID()});setApproved(false);await refresh();
  })}>Create tailoring request (no SMS yet)</button>
  {pending&&<div className="info"><strong>SMS preview · {pending.phone}</strong><p>{pending.message}</p>
   <label className="checkbox"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>I approve this exact SMS and recipient. Carrier charges may apply.</label>
   <button className="secondary full" disabled={busy||!approved||!status?.can_send} onClick={()=>act(async()=>{
    await api(`/tailoring-requests/${pending.id}/send`,'POST',{approved:true});setApproved(false);await refresh();
   })}>Send approved Applink SMS</button>
   {!status?.can_send&&<p>Live sending is disabled until operator approval, credentials and provisioning are complete.</p>}
  </div>}
  {error&&<p role="alert">{error}</p>}
  <button className="text-button" disabled={busy||!token} onClick={()=>act(refresh)}>Refresh tailoring request status</button>
  {requests.map(r=><div className="feedback-item" key={r.id}><strong>Request {r.reference} · Design v{r.version}</strong><p>SMS: {r.status}{r.provider_code?` (${r.provider_code})`:''}</p><p>Tailor response: {r.tailor_response||'Not received'}</p>
   {r.status==='unknown'&&<p>Outcome unknown. Do not resend automatically; reconcile with Applink first.</p>}
   <small>{new Date(r.created).toLocaleString()}</small>
  </div>)}
 </section>;
}

export function PhoneVerification({token,api}:{token:string;api:Api}){
 const [status,setStatus]=useState<Item|null>(null),[error,setError]=useState('');
 useEffect(()=>{if(token)api('/phone-verification/status').then(setStatus).catch(e=>setError(e.message));},[token]); // eslint-disable-line react-hooks/exhaustive-deps
 return <section className="panel"><h3>Phone verification</h3><p>{status?.reason||error||'Phone verification is not enabled.'}</p><label>Your phone number<input type="tel" placeholder="+8801XXXXXXXXX" disabled/></label><button className="secondary" disabled>Request verification code (disabled)</button><p className="small-text">No OTP is sent and no subscription is activated.</p></section>;
}
