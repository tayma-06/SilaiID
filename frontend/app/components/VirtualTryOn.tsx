'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Download, ImageIcon, Info, LoaderCircle, LockKeyhole, RotateCcw, ShieldCheck, Trash2, Upload } from 'lucide-react';

type Item = Record<string, any>;
type Api = (path: string, method?: string, data?: any, raw?: boolean) => Promise<any>;

function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function PrivateImage({ path, alt, load, onReady }: { path: string; alt: string; load: (path: string) => Promise<Blob>; onReady?:()=>void }) {
  const [url, setUrl] = useState('');
  const [error,setError]=useState('');
  useEffect(() => {
    setUrl('');setError('');
    let alive = true;
    let object = '';
    load(path).then(blob => {
      if (!alive) return;
      object = URL.createObjectURL(blob);
      setUrl(object);
    }).catch(() => {if(alive)setError('Could not load private image. Reopen or retry before approving.');});
    return () => { alive = false; if (object) URL.revokeObjectURL(object); };
  }, [path, load]);
  return url && !error ? <img src={url} alt={alt} onLoad={onReady} onError={()=>setError('Image could not be displayed.')}/> : <span className="tryon-placeholder" role={error?'alert':undefined}>{error||'Loading private image…'}</span>;
}

export default function VirtualTryOn({ api, token, onAuth, onOpenDesign, onCompleteLook, initialJobId }: { api: Api; token: string; onAuth: () => void; onOpenDesign: (id: string) => void;onCompleteLook?:(job:Item)=>void;initialJobId?:string }) {
  const [settings, setSettings] = useState<Item | null>(null);
  const [garments, setGarments] = useState<Item[]>([]);
  const [photos, setPhotos] = useState<Item[]>([]);
  const [jobs, setJobs] = useState<Item[]>([]);
  const [designId, setDesignId] = useState('');
  const [photoId, setPhotoId] = useState('');
  const [category, setCategory] = useState('one-pieces');
  const [basis, setBasis] = useState('');
  const [consent, setConsent] = useState(false);
  const [active, setActive] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewed,setPreviewed]=useState({person:'',garment:''});
  const apiRef = useRef(api);
  apiRef.current = api;
  const fileInput = useRef<HTMLInputElement>(null);
  const load = useCallback((path: string) => apiRef.current(path, 'GET', undefined, true) as Promise<Blob>, []);
  const selectedGarment = garments.find(item => item.id === designId);
  const selectedPhoto = photos.find(item => item.id === photoId);
  const running = active?.status === 'queued' || active?.status === 'running';
  const pairPreviewed=previewed.person===photoId&&previewed.garment===selectedGarment?.source_image_id;
  useEffect(()=>{setConsent(false);setPreviewed(p=>({...p,garment:''}))},[designId]);
  useEffect(()=>{setConsent(false);setPreviewed(p=>({...p,person:''}))},[photoId]);
  useEffect(()=>setConsent(false),[category]);

  const refreshJobs = useCallback(async () => {
    const items: Item[] = await apiRef.current('/try-on/jobs');
    setJobs(items);
    setActive(current => current ? items.find(item => item.id === current.id) ?? current : null);
  }, []);

  useEffect(() => {
    setActive(null);setConsent(false);setDesignId('');setPhotoId('');
    if (!token) { setSettings(null); setGarments([]); setPhotos([]); setJobs([]); return; }
    let alive = true;
    Promise.all([
      apiRef.current('/try-on/status'),
      apiRef.current('/try-on/garments'),
      apiRef.current('/try-on/photos'),
      apiRef.current('/try-on/jobs'),
    ]).then(([status, designs, images, history]: [Item, Item[], Item[], Item[]]) => {
      if (!alive) return;
      setSettings(status);
      setGarments(designs);
      setPhotos(images.slice().reverse());
      setJobs(history);
      const first = designs.find(item => item.available);
      setDesignId(current => current || first?.id || designs[0]?.id || '');
      setPhotoId(current => current || images[0]?.id || '');
      setActive(current => current || history.find(item=>item.id===initialJobId) || history[0] || null);
    }).catch(e => { if (alive) setError(message(e)); });
    return () => { alive = false; };
  }, [token,initialJobId]);

  useEffect(() => {
    if (!running || !active) return;
    const timer = setInterval(() => {
      apiRef.current(`/try-on/jobs/${active.id}`).then((item: Item) => {
        setActive(item);
        setJobs(current => current.map(row => row.id === item.id ? item : row));
      }).catch(e => setError(message(e)));
    }, 1500);
    return () => clearInterval(timer);
  }, [running, active?.id]);

  async function work(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await fn(); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) throw Error('Please choose an image smaller than 10 MB.');
    const form = new FormData();
    form.append('file', file);
    form.append('name', file.name.slice(0, 80) || 'Full-body photograph');
    const saved: Item = await apiRef.current('/try-on/photos', 'POST', form);
    const items: Item[] = await apiRef.current('/try-on/photos');
    setPhotos(items.slice().reverse());
    setPhotoId(saved.id);
    setActive(null);
    setNotice('Your private full-body photograph was saved for local research.');
  }

  async function create() {
    if (!token) { onAuth(); return; }
    if (!settings?.enabled || !settings.ready) throw Error('The local offline worker is not enabled or is missing verified artifacts.');
    if (!selectedGarment?.available || !selectedPhoto || !consent || !pairPreviewed || basis.trim().length < 10) {
      throw Error('Select a source garment and private photo, describe your basis and confirm local processing.');
    }
    const job: Item = await apiRef.current('/try-on/jobs', 'POST', {
      garment_design_id: selectedGarment.id,
      person_photo_id: selectedPhoto.id,
      mode: 'original',
      category,
      steps: 20,
      basis: basis.trim(),
      consent,
      person_sha256:selectedPhoto.sha256,
      garment_sha256:selectedGarment.sha256,
    });
    setActive(job);
    await apiRef.current(`/try-on/jobs/${job.id}/start`, 'POST');
    await refreshJobs();
    setNotice('Real local worker started. Progress below comes from the worker, not a simulation.');
  }

  async function cancel() {
    if (!active) return;
    await apiRef.current(`/try-on/jobs/${active.id}/cancel`, 'POST');
    await refreshJobs();
  }

  async function remove() {
    if (!active || !window.confirm('Delete this try-on result and its job input copies? The uploaded source photo remains until you delete it below.')) return;
    await apiRef.current(`/try-on/jobs/${active.id}`, 'DELETE');
    setActive(null);
    await refreshJobs();
  }

  async function deletePhoto(){
    if(!selectedPhoto||!window.confirm('Delete this uploaded photo and every try-on created from it, including generated results?'))return;
    await apiRef.current(`/try-on/photos/${selectedPhoto.id}`,'DELETE');
    setPhotos(items=>items.filter(item=>item.id!==selectedPhoto.id));setPhotoId('');setActive(null);
    await refreshJobs();setNotice('Photo and its derived try-ons deleted.');
  }

  async function saveResult(){
    if(!active)return;
    const saved=await apiRef.current(`/try-on/jobs/${active.id}/save`,'POST');setActive(saved);await refreshJobs();
    setNotice('Real generated result saved. Reopen it from Saved & recent try-ons.');
  }

  async function downloadResult() {
    if (!active) return;
    const blob = await apiRef.current(`/try-on/jobs/${active.id}/result?download=true`, 'GET', undefined, true) as Blob;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `silaiD-tryon-${active.id.slice(0, 8)}.png`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (!token) return <section className="view tryon-view"><div className="empty-state"><LockKeyhole size={34}/><h2>Sign in to open local try-on research</h2><p>Inputs and generated results stay private to your account.</p><button onClick={onAuth}>Sign in</button></div></section>;

  return <section className="view tryon-view">
    <div className="view-head"><div><span className="eyebrow">Local research only</span><h2>Virtual Clothing Try-On</h2><p>Real offline FASHN inference on a trusted loopback machine. No external image upload, paid API or model download.</p></div><span className="tryon-badge"><ShieldCheck size={14}/> Non-commercial evaluation</span></div>
    {settings && !settings.enabled && <div className="tryon-blocker"><Info size={18}/><div><strong>Local research is disabled.</strong><span>Set TRYON_RESEARCH_ENABLED=true in the backend environment. Nothing will be generated until the isolated worker is explicitly enabled.</span></div></div>}
    {error && <div className="inline-error" role="alert">{error}</div>}
    {notice && <div className="inline-success" role="status"><Check size={15}/>{notice}</div>}
    <div className="tryon-grid">
      <div className="tryon-stage">
        <div className="tryon-toolbar"><strong>{active ? 'Saved try-on' : 'Input preview'}</strong><span>{settings?.label || 'Visualization - not a fitting guarantee'}</span></div>
        {!active && <div className="tryon-compare">
          <figure><figcaption>Personal full-body photograph</figcaption>{selectedPhoto ? <PrivateImage key={photoId} path={`/try-on/photos/${selectedPhoto.id}/image`} alt="Selected full-body photograph" load={load} onReady={()=>setPreviewed(p=>({...p,person:photoId}))}/> : <span className="tryon-placeholder">Upload a photo</span>}</figure>
          <figure><figcaption>Original source garment</figcaption>{selectedGarment?.source_image_id ? <PrivateImage key={designId} path={`/inspirations/${selectedGarment.source_image_id}/image`} alt="Saved original garment" load={load} onReady={()=>setPreviewed(p=>({...p,garment:selectedGarment.source_image_id}))}/> : <span className="tryon-placeholder">Choose a saved garment</span>}</figure>
        </div>}
        {active && <div className="tryon-compare">
          <figure><figcaption>Original photograph</figcaption><PrivateImage key={`${active.id}-person`} path={`/try-on/jobs/${active.id}/input/person`} alt="Original full-body photograph" load={load}/></figure>
          <figure><figcaption>Original garment</figcaption><PrivateImage key={`${active.id}-garment`} path={`/try-on/jobs/${active.id}/input/garment`} alt="Original garment photograph" load={load}/></figure>
          <figure><figcaption>Generated result</figcaption>{active.status === 'succeeded' && active.real_inference ? <PrivateImage key={`${active.id}-result`} path={`/try-on/jobs/${active.id}/result`} alt="Generated virtual try-on result" load={load}/> : <span className="tryon-placeholder">No genuine result yet</span>}</figure>
        </div>}
        {running && <div className="tryon-progress" role="status"><div className="tryon-progress-head"><span>{active.phase || 'starting worker'}</span><span>{active.progress || 0}% · worker-reported phase</span></div><div className="tryon-progress-track" role="progressbar" aria-label="Local try-on progress" aria-valuenow={active.progress||0} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${Math.min(100, active.progress || 0)}%` }}/></div><small>Phase markers and completed sampling steps, not a time estimate. Loading and preprocessing can pause at the same percentage.</small></div>}
        {active && !running && <div className={'tryon-status ' + active.status}><strong>{active.status}</strong><span>{active.error || (active.status === 'succeeded' ? 'Genuine local inference verified.' : 'No generated result was published.')}</span></div>}
        {active && <div className="tryon-actions">{active.status==='succeeded'&&active.real_inference&&<button onClick={()=>onCompleteLook?.(active)}>Complete this try-on</button>}
          {active.status === 'succeeded' && active.real_inference && <button disabled={busy||active.saved} onClick={()=>work(saveResult)}>{active.saved?'Saved result':'Save result'}</button>}
          {active.status === 'succeeded' && active.real_inference && <button onClick={() => work(downloadResult)}><Download size={15}/> Download result</button>}
          {running && <button onClick={() => work(cancel)}>Cancel worker</button>}
          <button className="danger" onClick={() => work(remove)}><Trash2 size={15}/> Delete</button>
          {active.design_id && <button className="text-button" onClick={() => onOpenDesign(active.design_id)}><RotateCcw size={14}/> Open source design</button>}
        </div>}
        {active&&<button className="secondary" onClick={()=>{setActive(null);setConsent(false);setPreviewed({person:'',garment:''})}}>Preview new image pair</button>}
      </div>
      <div className="tryon-controls">
        <h3>1 · Choose a saved garment</h3>
        <label>Saved design<select aria-label="Saved garment" value={designId} onChange={e => {setDesignId(e.target.value);setActive(null)}}><option value="">Select a design</option>{garments.map(item => <option key={item.id} value={item.id} disabled={!item.available}>{item.name}{item.available ? '' : ' — no source photograph'}</option>)}</select></label>
        <div className="tryon-mode"><label><input type="radio" name="tryon-mode" checked readOnly/> Original source garment</label><label><input type="radio" name="tryon-mode" disabled/> Customized design</label></div>
        <p className="tryon-hint">{settings?.customized_garment?.reason || 'Original-garment try-on uses the exact saved inspiration photograph.'}</p>
        <h3>2 · Add your full-body photograph</h3>
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => work(() => upload(e.target.files?.[0]))}/>
        <div className="tryon-photo-strip">{photos.map(item => <button key={item.id} className={photoId === item.id ? 'chosen' : ''} onClick={() => {setPhotoId(item.id);setActive(null)}} aria-label={`Use ${item.name}`}><PrivateImage path={`/try-on/photos/${item.id}/image`} alt={item.name} load={load}/></button>)}<button className="tryon-add" disabled={busy||!settings?.enabled} onClick={() => fileInput.current?.click()}><Upload size={17}/> Upload</button></div>
        {selectedPhoto&&<button className="text-button" disabled={busy} onClick={()=>work(deletePhoto)}>Delete selected photo and its try-ons</button>}
        <p className="tryon-hint">Use a clear, permitted photograph showing your full body and a clean garment image. The model can alter identity, anatomy, texture or coverage. It does not assess fit or body measurements.</p>
        <h3>3 · Approve local processing</h3>
        <label>Garment category<select aria-label="Garment category" value={category} onChange={e => {setCategory(e.target.value);setActive(null)}}><option value="one-pieces">One-piece</option><option value="tops">Top</option><option value="bottoms">Bottom</option></select></label>
        <label>Why may this image be processed locally?<textarea aria-label="Processing basis" value={basis} maxLength={500} onChange={e => setBasis(e.target.value)} placeholder="Research/evaluation with my own photograph and a permitted source garment"/></label>
        <label className="tryon-consent"><input type="checkbox" disabled={!pairPreviewed||!!active} checked={consent} onChange={e => setConsent(e.target.checked)}/> I approve local-only processing of these exact images. I understand this is non-commercial research and not a fitting guarantee.</label>
        <button className="tryon-generate" disabled={busy || !!active || !settings?.enabled || !settings.ready || !selectedGarment?.available || !selectedPhoto || !pairPreviewed || !consent || basis.trim().length < 10} onClick={() => work(create)}>{busy ? <LoaderCircle className="spin" size={16}/> : <ImageIcon size={16}/>} Generate real try-on</button>
        <p className="tryon-hint">{settings?.processing || 'The server reports whether the verified offline worker is available.'}</p>
        <h3>Saved & recent try-ons</h3>
        <div className="tryon-job-grid">{jobs.length === 0 && <span className="tryon-placeholder">No saved try-ons yet.</span>}{jobs.map(item => <button key={item.id} className={active?.id === item.id ? 'chosen' : ''} onClick={() => {setActive(item);setConsent(false)}}><span>{item.design_name || 'Try-on'}</span><small>{item.saved?'Saved · ':''}{item.status}{item.real_inference ? ' · real result' : ''}</small></button>)}</div>
        <p className="tryon-hint">{settings?.licensing || 'Human-parser licensing restricts this to non-commercial research/evaluation.'}</p>
      </div>
    </div>
  </section>;
}
