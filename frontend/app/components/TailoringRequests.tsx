'use client';
import {useEffect,useState} from 'react';
import CustomerStatusSms from './CustomerStatusSms';

type Item=Record<string,any>;
type Api=(path:string,method?:string,body?:any)=>Promise<any>;

const TERMINAL=['rejected','unknown','expired','deleted','undeliverable'];
// A sent request is "live" while the tailor can still reply (accept/decline, then ready).
const awaitingTailor=(r:Item)=>['accepted','delivered'].includes(r.status)&&r.tailor_response!=='declined'&&r.fulfilment!=='ready'&&!TERMINAL.includes(r.status);
const via=(channel?:string)=>channel?` via ${channel.toUpperCase()}`:'';

export default function TailoringRequests({design,token,api,pollMs=10000}:{design:Item;token:string;api:Api;pollMs?:number}){
 const [phone,setPhone]=useState(''),[consent,setConsent]=useState(false),[approved,setApproved]=useState(false),[language,setLanguage]=useState<'en'|'bn'>('en');
 const [payer,setPayer]=useState(''),[chargeOk,setChargeOk]=useState(false),[otp,setOtp]=useState('');
 const [status,setStatus]=useState<Item|null>(null),[requests,setRequests]=useState<Item[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function refresh(){
  const [s,r]=await Promise.all([api('/sms/status'),api('/tailoring-requests')]);
  setStatus(s);setRequests(r.filter((x:Item)=>x.design_id===design.id));
 }
 useEffect(()=>{setRequests([]);setApproved(false);setConsent(false);setStatus(null);if(token)refresh().catch(e=>setError(e.message));},[token,design.id]); // eslint-disable-line react-hooks/exhaustive-deps
 const live=requests.some(awaitingTailor);
 // Poll only while a tailor reply (SMS or USSD) can still arrive, so it appears without a manual refresh.
 useEffect(()=>{if(!token||!live)return;const t=setInterval(()=>{api('/tailoring-requests').then(r=>setRequests(r.filter((x:Item)=>x.design_id===design.id))).catch(()=>{})},pollMs);return()=>clearInterval(t)},[token,live,design.id,pollMs]); // eslint-disable-line react-hooks/exhaustive-deps
 async function act(action:()=>Promise<void>){setBusy(true);setError('');try{await action()}catch(e){setError(e instanceof Error?e.message:'Request failed.')}finally{setBusy(false)}}
 const pending=requests.find(r=>r.status==='awaiting_approval'&&r.version===design.versions?.length);
 const caas=status?.caas,payment=pending?.payment;
 return <section aria-label="Tailoring SMS request">
  <h3>Send a tailoring request</h3>
  <p className="small-text">Share a garment summary and request reference through Applink. Measurements, photographs and personal notes are excluded. Gateway acceptance does not mean delivery.</p>
  <p role="status">{status?.reason||'Sign in to check Applink availability.'}</p>
  <label>Tailor phone number<input type="tel" placeholder="+8801XXXXXXXXX" value={phone} onChange={e=>{setPhone(e.target.value);setConsent(false)}}/></label>
  <label>SMS language<select value={language} onChange={e=>setLanguage(e.target.value as 'en'|'bn')}><option value="en">English</option><option value="bn" disabled={!status?.unicode_enabled}>বাংলা (Bangla){status?.unicode_enabled?'':' — not enabled'}</option></select></label>
  <label className="checkbox"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>I approve sharing this confirmed garment summary and reference with this tailor through Applink.</label>
  <button className="secondary full" disabled={busy||!token||!consent||design.status!=='Ready'} onClick={()=>act(async()=>{
   await api(`/designs/${design.id}/tailoring-requests`,'POST',{phone,consent:true,version:design.versions.length,request_id:crypto.randomUUID(),language});setApproved(false);await refresh();
  })}>Create tailoring request (no SMS yet)</button>
  {pending&&<div className="info stack"><strong>SMS preview · {pending.phone}</strong><p>{pending.message}</p>
   <small>{pending.sms_parts||1} SMS part{(pending.sms_parts||1)>1?'s':''}{(pending.sms_parts||1)>1?' — each part may be billed':''}</small>
   {caas?.brief_payments_enabled&&<div aria-label="Mobile balance payment">
    <strong>Optional brief payment · BDT {caas.price}</strong>
    {payment?.status==='paid'?<p>Payment confirmed{payment.code?` (${payment.code})`:''}.</p>:payment?.status==='otp_sent'?<>
     <label>Code sent to {payment.payer}<input inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,''))}/></label>
     {payment.otp_attempts>0&&<p role="alert">That code was not accepted. Try again.</p>}
     <button className="secondary full" disabled={busy||otp.length<4} onClick={()=>act(async()=>{await api(`/tailoring-requests/${pending.id}/payment/verify`,'POST',{otp});setOtp('');await refresh();})}>Confirm payment</button>
    </>:<>
     {payment&&<p>Payment {payment.status}{payment.code?` (${payment.code})`:''}.{payment.status==='unknown'?' Do not pay again; this will be reconciled with Applink.':''}</p>}
     {payment?.status!=='unknown'&&payment?.status!=='starting'&&payment?.status!=='verifying'&&<>
      <label>Your mobile number<input type="tel" placeholder="+8801XXXXXXXXX" value={payer} onChange={e=>{setPayer(e.target.value);setChargeOk(false)}}/></label>
      <label className="checkbox"><input type="checkbox" checked={chargeOk} onChange={e=>setChargeOk(e.target.checked)}/>I approve a charge of BDT {caas.price} to this number's mobile balance. A confirmation code will be sent.</label>
      <button className="secondary full" disabled={busy||!chargeOk||!caas.can_charge} onClick={()=>act(async()=>{await api(`/tailoring-requests/${pending.id}/payment`,'POST',{phone:payer,consent:true,amount:caas.price});setChargeOk(false);await refresh();})}>Pay BDT {caas.price} from mobile balance</button>
     </>}
    </>}
   </div>}
   <label className="checkbox"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>I approve this exact SMS and recipient. Carrier charges may apply.</label>
   <button className="secondary full" disabled={busy||!approved||!status?.can_send} onClick={()=>act(async()=>{
    await api(`/tailoring-requests/${pending.id}/send`,'POST',{approved:true});setApproved(false);await refresh();
   })}>Send approved Applink SMS</button>
   {!status?.can_send&&<p>Live sending is disabled until operator approval, credentials and provisioning are complete.</p>}
  </div>}
  {error&&<p role="alert">{error}</p>}
  <button className="text-button" disabled={busy||!token} onClick={()=>act(refresh)}>Refresh tailoring request status</button>
  {requests.map(r=><div className="feedback-item" key={r.id}><strong>Request {r.reference} · Design v{r.version}</strong><p>SMS: {r.status}{r.provider_code?` (${r.provider_code})`:''}</p><p>Tailor response: {r.tailor_response?r.tailor_response+via(r.responded_via):'Not received'}</p>
   {r.fulfilment==='ready'&&<p><strong>Ready for pickup</strong>{via(r.ready_via)}</p>}
   {r.fulfilment==='sewing'&&<p><strong>Sewing in progress</strong>{via(r.progress_via)}</p>}
   <CustomerStatusSms id={r.id} api={api} canSend={!!status?.can_send}/>
   {r.payment&&<p>Payment: {r.payment.status}</p>}
   {awaitingTailor(r)&&<small>Waiting for the tailor's reply by SMS or USSD…</small>}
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
