'use client';
import {useEffect, useState} from 'react';

type Api = (path: string, method?: string, body?: any) => Promise<any>;
export default function SubscriptionPreferences({token, api}: {token: string; api: Api}) {
  const [state, setState] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [changeConsent, setChangeConsent] = useState(false);
  const [charging, setCharging] = useState<any>(null);
  useEffect(() => {
    let active = true;
    setState(null); setNotice(''); setChangeConsent(false); setCharging(null);
    if (token) api('/applink/subscription/preferences').then(value => {if (active) setState(value);})
      .catch(error => {if (active) setNotice(error.message);});
    return () => {active = false;};
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const prefs = state?.preferences;
  function change(key: string, value: boolean | string) {
    setState({...state, preferences: {...prefs, [key]: value, ...(key !== 'consent' ? {consent: false} : {})}});
    setNotice('');
  }
  async function lifecycle(action: 'activate' | 'cancel') {
    setBusy(true); setNotice('');
    try {
      const result = await api(`/applink/subscription/${action}`, 'POST', {
        consent: changeConsent,
        request_id: `${action}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      });
      setNotice(`${action === 'activate' ? 'Activation' : 'Cancellation'} request: ${result.status}.`);
      setChangeConsent(false);
      setState(await api('/applink/subscription/preferences'));
      setCharging(null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not submit the subscription change.');
    } finally {setBusy(false);}
  }
  async function refreshCharging() {
    setBusy(true); setNotice('');
    try {setCharging(await api('/applink/subscription/charging-info'));}
    catch (error) {setNotice(error instanceof Error ? error.message : 'Could not read the charging record.');}
    finally {setBusy(false);}
  }
  const record = charging?.subscribers?.[0];
  return <section className="panel" aria-label="Notification preferences">
    <h3>Notification preferences</h3>
    <p>Save your interests for future fashion and tailoring notifications. Subscription changes are always explicit and consented.</p>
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
      {(state.activation_available || state.unsubscribe_available) && <>
        <p>Subscription changes use your verified number and AppLink handles recurring charging.</p>
        <label className="checkbox"><input type="checkbox" checked={changeConsent} onChange={e => setChangeConsent(e.target.checked)}/>I consent to this subscription change and its recurring charge.</label>
        <button className="secondary" disabled={busy || !changeConsent || !state.activation_available}
          onClick={() => lifecycle('activate')}>Activate subscription</button>
        <button className="secondary" disabled={busy || !changeConsent || !state.unsubscribe_available}
          onClick={() => lifecycle('cancel')}>Cancel subscription</button>
        <button className="secondary" disabled={busy} onClick={refreshCharging}>Refresh charging record</button>
        {record && <p className="small-text">Charging record: {record.subscription_status || 'unknown'}{record.last_charged_amount ? ` · last charged ${record.last_charged_amount} on ${record.last_charged_date || 'an unknown date'}` : ''}{record.number_type ? ` · ${record.number_type}` : ''}</p>}
      </>}
      <p className="small-text">{state.reason}</p>
    </>}
    {!token && <p>Sign in to manage preferences.</p>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
