'use client';
import {useState} from 'react';

export default function CustomerStatusSms({id, api, canSend}: {
  id: string; api: (path: string, method?: string, body?: any) => Promise<any>; canSend: boolean;
}) {
  const [data, setData] = useState<any>(null);
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const url = `/tailoring-requests/${id}/customer-updates`;
  async function act(send = false) {
    setBusy(true); setError('');
    try {
      if (send) await api(url + '/send', 'POST', {phone, consent, approved: consent, message: data.preview.message});
      setData(await api(url)); setConsent(false);
    } catch (e) {setError(e instanceof Error ? e.message : 'Request failed.');}
    finally {setBusy(false);}
  }
  return <details><summary>Customer status SMS</summary>
    <button className="text-button" disabled={busy} onClick={() => void act()}>Review customer update</button>
    {data?.preview && <>
      <p>{data.preview.message}</p>
      <label>Customer mobile number<input type="tel" value={phone} placeholder="+8801XXXXXXXXX" onChange={e => {setPhone(e.target.value); setConsent(false);}}/></label>
      <label className="checkbox"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/>I have the customer's consent and approve this exact status SMS and recipient.</label>
      <button className="secondary" disabled={busy || !consent || !canSend || data.history.some((item: any) => item.phase === data.preview.phase)} onClick={() => void act(true)}>Send approved customer update</button>
    </>}
    {data && !data.preview && <p>A tailor response is needed before sending a status update.</p>}
    {data?.history.map((item: any) => <p key={item.id}>{item.phase}: SMS {item.status}{item.status === 'unknown' ? ' — do not resend; reconcile with AppLink.' : ''}</p>)}
    {!canSend && <p>Live sending is disabled or unconfigured.</p>}
    {error && <p role="alert">{error}</p>}
  </details>;
}
