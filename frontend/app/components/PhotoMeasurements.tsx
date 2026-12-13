'use client';
import { useEffect, useRef, useState } from 'react';
import PhotoRuler from './PhotoRuler';
import { detectGuides } from '../lib/poseGuides';
import { estimate, fields, label, type Guides, type GuideKey, type Mode, type Reading, type View } from '../lib/photoMeasurements';

export default function PhotoMeasurements({ mode, onApply }: { mode: Mode; onApply: (reading: Reading) => void }) {
  const [images, setImages] = useState<Partial<Record<View, HTMLImageElement>>>({});
  const [guides, setGuides] = useState<Record<View, Guides>>({front: {}, side: {}});
  const [view, setView] = useState<View>('front');
  const [active, setActive] = useState<GuideKey>('height');
  const [height, setHeight] = useState(165);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [approved, setApproved] = useState(false);
  const urls = useRef<Partial<Record<View, string>>>({});
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => {
    mounted.current = false;
    Object.values(urls.current).forEach(url => URL.revokeObjectURL(url));
  }; }, []);
  const result = estimate(guides.front, guides.side, height, 2);
  const keys = fields.filter(key => result.values[key] !== undefined);
  async function load(file?: File) {
    if (!file) return;
    setError(''); setApproved(false);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError('Choose a JPEG, PNG or WebP image under 10 MB.'); return;
    }
    setBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const image = new Image(); image.src = url; await image.decode();
      if (image.naturalWidth * image.naturalHeight > 25_000_000) throw Error('Choose a photo under 25 megapixels.');
      if (!mounted.current) { URL.revokeObjectURL(url); return; }
      if (urls.current[view]) URL.revokeObjectURL(urls.current[view]!);
      urls.current[view] = url;
      setImages(current => ({...current, [view]: image}));
      setGuides(current => ({...current, [view]: {}}));
      setActive('height');
    } catch (cause) { URL.revokeObjectURL(url); if (mounted.current) setError(cause instanceof Error ? cause.message : 'Could not open this image.'); }
    finally { if (mounted.current) setBusy(false); }
  }
  async function automatic() {
    const image = images[view]; if (!image) return;
    setBusy(true); setError(''); setApproved(false);
    try { const next = await detectGuides(image, view); if (mounted.current) setGuides(current => ({...current, [view]: next})); }
    catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : 'Place the guides manually.'); }
    finally { if (mounted.current) setBusy(false); }
  }
  return <details className="construction-editor photo-measurements">
    <summary>Estimate {mode === 'body' ? 'body' : 'garment'} measurements from photos</summary>
    <p>Use front and side photos showing one standing person from head to floor. Photos stay on this device. These are estimates of the visible outline; verify with a tape before cutting fabric.</p>
    <label>Standing height (cm)<input type="number" min="80" max="250" value={height} onChange={e => { setHeight(Number(e.target.value)); setApproved(false); }}/></label>
    <label>Photo view<select disabled={busy} value={view} onChange={e => setView(e.target.value as View)}><option value="front">Front</option><option value="side">Side</option></select></label>
    <label>Choose {view} photo<input disabled={busy} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { void load(e.target.files?.[0]); e.target.value = ''; }}/></label>
    {images[view] && <>
      <button type="button" className="secondary" disabled={busy} onClick={() => void automatic()}>{busy ? 'Detecting guides…' : 'Detect pose guides on this device'}</button>
      <label>Measurement guide<select value={active} onChange={e => setActive(e.target.value as GuideKey)}>{(['height', ...fields] as GuideKey[]).map(key => <option key={key} value={key}>{label(key, mode)}</option>)}</select></label>
      <p>Place two points for each guide. Start with head and floor for the height scale. Drag points or use arrow keys to refine them. Circumferences require matching front and side guides.</p>
      <div style={{height: 440, maxWidth: '100%'}}><PhotoRuler image={images[view]!} guides={guides[view]} active={active} pointCount={2} onChange={points => { setGuides(current => ({...current, [view]: {...current[view], [active]: points}})); setApproved(false); }}/></div>
      <button type="button" className="text-button" onClick={() => { setGuides(current => ({...current, [view]: {...current[view], [active]: []}})); setApproved(false); }}>Reset selected guide</button>
    </>}
    {error && <p role="alert">{error}</p>}
    <ul>{keys.map(key => <li key={key}>{label(key, mode)}: {result.values[key]!.toFixed(1)} cm — photo estimate</li>)}</ul>
    {Object.entries(result.issues).map(([key, issue]) => <p key={key} role="alert">{key}: {issue}</p>)}
    <label className="consent"><input type="checkbox" checked={approved} onChange={e => setApproved(e.target.checked)}/>I reviewed these estimates and will verify them with a tape.</label>
    <button type="button" className="secondary" disabled={busy || !approved || !keys.length} onClick={() => { onApply({values: result.values, photo_estimates: keys}); setApproved(false); }}>Apply photo estimates</button>
  </details>;
}
