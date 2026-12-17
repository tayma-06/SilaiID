'use client';
import {useEffect, useState} from 'react';

type Api = (path: string, method?: string, body?: any) => Promise<any>;
export default function SubscriptionPreferences({token, api}: {token: string; api: Api}) {
  const [state, setState] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    setState(null); setNotice('');
    if (token) api('/applink/subscription/preferences').then(value => {if (active) setState(value);})
      .catch(error => {if (active) setNotice(error.message);});
    return () => {active = false;};
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const prefs = state?.preferences;
  function change(key: string, value: boolean | string) {
    setState({...state, preferences: {...prefs, [key]: value, ...(key !== 'consent' ? {consent: false} : {})}});
    setNotice('');
  }
  return <section className="panel" aria-label="Notification preferences">
    <h3>Notification preferences</h3>
    <p>Save your interests for future fashion and tailoring notifications. This does not subscribe you or charge your mobile balance.</p>
    {state && <>
      <p>Operator subscription: {state.operator_status || 'Not verified'}{state.phone_suffix ? ` · number ending ${state.phone_suffix}` : ''}</p>
      <label className="checkbox"><input type="checkbox" checked={prefs.fashion_notifications} onChange={e => change('fashion_notifications', e.target.checked)}/>Fashion notifications</label>
      <label className="checkbox"><input type="checkbox" checked={prefs.tailoring_updates} onChange={e => change('tailoring_updates', e.target.checked)}/>Tailoring updates</label>
      <label>Preferred frequency<select value={prefs.frequency} onChange={e => change('frequency', e.target.value)}>
        {['daily','weekly','monthly','yearly'].map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label className="checkbox"><input type="checkbox" checked={prefs.consent} onChange={e => change('consent', e.target.checked)}/>I consent to these notification preferences.</label>
      <button className="secondary" disabled={busy || ((prefs.fashion_notifications || prefs.tailoring_updates) && !prefs.consent)} onClick={async () => {
        setBusy(true); setNotice('');
        try {setState(await api('/applink/subscription/preferences', 'PUT', {
          fashion_notifications: prefs.fashion_notifications, tailoring_updates: prefs.tailoring_updates,
          consent: prefs.consent, frequency: prefs.frequency,
        })); setNotice('Preferences saved. No subscription was activated.');}
        catch (error) {setNotice(error instanceof Error ? error.message : 'Could not save preferences.');}
        finally {setBusy(false);}
      }}>Save notification preferences</button>
      <p className="small-text">{state.reason}</p>
    </>}
    {!token && <p>Sign in to manage preferences.</p>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
