'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, ImageIcon, RotateCcw, ShieldCheck, Sparkles, Trash2, Upload } from 'lucide-react';
import { detectFace } from '../lib/faceLandmarker';
import { CATEGORIES, DEFAULT_EFFECTS, LABELS, SHADES, drawMakeup, productGuide } from '../lib/makeup';
import type { Category, Complexion, Effect, Effects, Point } from '../lib/makeup';
import { paletteUndertone, suggestedShades } from '../lib/personalColor';
import type { Subtype } from '../lib/personalColor';
import usePortraitPreview from './usePortraitPreview';

type Item = Record<string, any>;
type Api = (path: string, method?: string, data?: any, raw?: boolean) => Promise<any>;

function freshEffects(): Effects {
  return {
    lipstick: { ...DEFAULT_EFFECTS.lipstick },
    blush: { ...DEFAULT_EFFECTS.blush },
    eyeshadow: { ...DEFAULT_EFFECTS.eyeshadow },
    eyeliner: { ...DEFAULT_EFFECTS.eyeliner },
    highlighter: { ...DEFAULT_EFFECTS.highlighter },
    contour: { ...DEFAULT_EFFECTS.contour },
  };
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function previewDataUrl(canvas: HTMLCanvasElement | null): string {
  if (!canvas) return '';
  const scale = Math.min(1, 900 / canvas.width, 900 / canvas.height);
  const copy = document.createElement('canvas');
  copy.width = Math.max(1, Math.round(canvas.width * scale));
  copy.height = Math.max(1, Math.round(canvas.height * scale));
  const context = copy.getContext('2d');
  if (!context) return canvas.toDataURL('image/png');
  context.drawImage(canvas, 0, 0, copy.width, copy.height);
  return copy.toDataURL('image/png');
}

function PrivatePreview({ path, alt, load }: { path: string; alt: string; load: (path: string) => Promise<Blob> }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let alive = true;
    let object = '';
    load(path).then(blob => {
      if (!alive) return;
      object = URL.createObjectURL(blob);
      setUrl(object);
    }).catch(() => undefined);
    return () => { alive = false; if (object) URL.revokeObjectURL(object); };
  }, [path, load]);
  return url ? <img src={url} alt={alt}/> : <div className="beauty-thumb">Private preview</div>;
}

export default function BeautyStudio({ api, token, palette, onAuth, onColorStudio, onCompleteLook, initialLookId }: { api: Api; token: string; palette?: Item | null; onAuth: () => void; onColorStudio?: () => void; onCompleteLook?:(id:string)=>void;initialLookId?:string }) {
  const [photo, setPhoto] = useState<Item | null>(null);
  const [source, setSource] = useState<HTMLImageElement | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [landmarks, setLandmarks] = useState<Point[]>([]);
  const { image, points, label } = usePortraitPreview(source, landmarks);
  const [effects, setEffects] = useState<Effects>(freshEffects);
  const [complexion, setComplexion] = useState<Complexion | null>(null);
  const [category, setCategory] = useState<Category>('lipstick');
  const [view, setView] = useState<'before' | 'after'>('after');
  const [looks, setLooks] = useState<Item[]>([]);
  const [name, setName] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef(api);
  apiRef.current = api;
  const loadPreview = useCallback((path: string) => apiRef.current(path, 'GET', undefined, true) as Promise<Blob>, []);

  useEffect(() => {
    if (!token) { setLooks([]); return; }
    let alive = true;
    apiRef.current('/beauty/looks').then((items: Item[]) => { if (alive) setLooks(items.slice().reverse()); }).catch(() => undefined);
    return () => { alive = false; };
  }, [token]);

  useEffect(() => () => { if (sourceUrl) URL.revokeObjectURL(sourceUrl); }, [sourceUrl]);

  useEffect(() => {
    const element = canvas.current;
    if (!element || !image) return;
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.round(image.naturalWidth * scale);
    const height = Math.round(image.naturalHeight * scale);
    element.width = width;
    element.height = height;
    const context = element.getContext('2d', { willReadFrequently: true });
    if (!context) { setError('This browser cannot draw the makeup preview.'); return; }
    setComplexion(drawMakeup(context, image, points, effects, width, height, view === 'after'));
  }, [image, points, effects, view]);

  async function loadPhoto(record: Item, detect: boolean): Promise<HTMLImageElement> {
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    const blob = await apiRef.current(`/beauty/photos/${record.id}/image`, 'GET', undefined, true);
    const url = URL.createObjectURL(blob);
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('The saved photo could not be opened.'));
      image.src = url;
    });
    setSourceUrl(url);
    setSource(image);
    setPhoto(record);
    if (detect) {
      setLandmarks([]);
      setStatus('Detecting face landmarks in your browser…');
      const detected = await detectFace(image);
      if (detected.length < 400) {
        setError('No face was detected. Use a clear, front-facing photo with even light, then try again.');
        setStatus('');
      } else {
        setLandmarks(detected);
        setStatus(`${detected.length} facial landmarks detected on this device. Your photo was not uploaded for analysis.`);
      }
    }
    return image;
  }

  async function upload(file: File): Promise<void> {
    if (!token) { onAuth(); setError('Sign in before uploading a selfie.'); return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError('Choose a JPEG, PNG or WebP selfie under 10 MB.');
      return;
    }
    setBusy(true); setError(''); setStatus('Saving your photo privately…');
    try {
      const form = new FormData();
      form.append('file', file);
      const saved = await apiRef.current('/beauty/photos', 'POST', form);
      const previous = photo;
      await loadPhoto(saved, true);
      if (previous && !looks.some(look => look.photo_id === previous.id)) {
        await apiRef.current(`/beauty/photos/${previous.id}`, 'DELETE').catch(() => undefined);
      }
    } catch (cause) {
      setError(message(cause));
      setStatus('');
    } finally {
      setBusy(false);
    }
  }

  function update(categoryKey: Category, change: Partial<Effect>): void {
    setEffects(current => ({ ...current, [categoryKey]: { ...current[categoryKey], ...change } }));
    setView('after');
  }

  function applyPaletteSuggestions(): void {
    const subtype = palette?.subtype as Subtype | undefined;
    if (!subtype) return;
    const next = { ...effects };
    for (const key of CATEGORIES) {
      const match = suggestedShades(subtype, key, 1)[0];
      if (match) next[key] = { ...next[key], shade: match.hex, enabled: true };
    }
    setEffects(next);
    setView('after');
    setStatus(`Suggested makeup shades from ${subtype} applied. Adjust or reset any shade.`);
  }

  async function saveLook(): Promise<void> {
    if (!token) { onAuth(); return; }
    if (!photo || !source || landmarks.length < 400) { setError('Upload a selfie with a detected face before saving a look.'); return; }
    setBusy(true); setError('');
    try {
      const preview = previewDataUrl(canvas.current);
      const saved = await apiRef.current('/beauty/looks', 'POST', {
        name: name.trim() || `Beauty look ${looks.length + 1}`,
        photo_id: photo.id,
        effects,
        landmarks: landmarks.map(point => ({ x: point.x, y: point.y, z: point.z ?? 0 })),
        preview_base64: preview,
        consent: true,
      });
      setLooks(current => [saved, ...current]);
      setName('');
      setStatus('Look saved privately to your workspace.');
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function openLook(look: Item): Promise<void> {
    setBusy(true); setError('');
    try {
      if (!photo || photo.id !== look.photo_id) await loadPhoto({ id: look.photo_id }, false);
      setLandmarks(look.landmarks ?? []);
      const base = freshEffects();
      setEffects(Object.fromEntries(CATEGORIES.map(key => [key, { ...base[key], ...(look.effects?.[key] || {}) }])) as Effects);
      setView('after');
      setStatus(`Opened “${look.name}”. Landmarks and shade settings came from your saved record.`);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  useEffect(()=>{const selected=looks.find(look=>look.id===initialLookId);if(selected)void openLook(selected)},[initialLookId,looks]);

  async function deleteLook(look: Item): Promise<void> {
    setBusy(true); setError('');
    try {
      await apiRef.current(`/beauty/looks/${look.id}`, 'DELETE');
      setLooks(current => current.filter(item => item.id !== look.id));
      setStatus('Saved look deleted.');
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function deletePhoto(): Promise<void> {
    if (!photo) return;
    setBusy(true); setError('');
    try {
      await apiRef.current(`/beauty/photos/${photo.id}`, 'DELETE');
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
      setSourceUrl(''); setSource(null); setPhoto(null); setLandmarks([]);
      setLooks(current => current.filter(look => look.photo_id !== photo.id));
      setStatus('Photo and its saved looks were deleted.');
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  const active = effects[category];
  const guide = productGuide(category, active.finish);
  const paletteTone = paletteUndertone(palette?.subtype as Subtype | undefined);
  const preferredUndertone = complexion?.undertone ?? paletteTone;
  const shadeChoices = [...SHADES[category]].sort((left, right) =>
    Number(right.undertone === preferredUndertone) - Number(left.undertone === preferredUndertone));
  const applied = CATEGORIES.filter(key => effects[key].enabled).map(key =>
    `${SHADES[key].find(shade => shade.hex === effects[key].shade)?.name ?? effects[key].shade} ${LABELS[key].toLowerCase()}`
  );
  const previewLabel = view === 'after' && applied.length
    ? `${label} with ${applied.join(', ')}`
    : `${label} before makeup`;

  return <div className="beauty-view">
    <div className="page-heading"><div><div className="eyebrow">Makeup preview</div><h1>Beauty <em>Studio</em></h1><p>Try lipstick, blush, eyeshadow, eyeliner, highlighter and contour. Choose a shade, then adjust its intensity.</p></div><span className="pill"><ShieldCheck size={14}/> On-device face detection</span></div>
    <div className="beauty-grid">
      <section className="beauty-stage">
        <div className="beauty-toolbar"><span className="preview-label">{label}</span><div className="beauty-toggle" role="group" aria-label="Preview comparison"><button aria-pressed={view==='after'} onClick={()=>setView('after')}>After</button><button aria-pressed={view==='before'} onClick={()=>setView('before')}><Eye size={14}/> Before</button></div></div>
        <div className="beauty-canvas-wrap">
          {image ? <canvas key={label} ref={canvas} className="beauty-canvas" aria-label={previewLabel} role="img"/> : <div className="beauty-empty"><ImageIcon size={34}/><h3>Try a selfie</h3><p>Use a clear, front-facing photo in even light.</p></div>}
          {busy&&<div className="beauty-loading" role="status">Working…</div>}
        </div>
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event=>{const file=event.target.files?.[0];if(file)void upload(file);event.target.value='';}}/>
        <div className="beauty-actions"><button className="primary" disabled={busy} onClick={()=>token ? fileInput.current?.click() : onAuth()}><Upload size={16}/>{source?'Change selfie':'Upload selfie'}</button>{photo&&<button className="secondary" disabled={busy} onClick={()=>void deletePhoto()}><Trash2 size={15}/> Delete photo</button>}</div>
        {status&&<p className="beauty-status" role="status">{status}</p>}
        {error&&<p className="beauty-error" role="alert">{error}<button className="text-button" onClick={()=>fileInput.current?.click()}>Try another photo</button></p>}
      </section>
      <section className="panel beauty-controls">
        <div className="eyebrow">Makeup</div>
        <h2>Choose your shades</h2>
        <div className="beauty-categories" role="group" aria-label="Makeup category">{CATEGORIES.map(key=><button key={key} aria-pressed={category===key} className={category===key?'chosen':''} onClick={()=>setCategory(key)}>{LABELS[key]}</button>)}</div>
        <label className="beauty-switch"><input type="checkbox" aria-label={`Enable ${LABELS[category]}`} checked={active.enabled} onChange={event=>update(category,{enabled:event.target.checked})}/> Show {LABELS[category].toLowerCase()}</label>
        {!!palette?.subtype&&<div className="beauty-palette-context"><span>Your palette · {palette.subtype}</span><button className="text-button" onClick={applyPaletteSuggestions}>Apply suggested shades</button><div>{suggestedShades(palette.subtype as Subtype,category).map(shade=><button key={shade.hex} title={`${shade.name} ${shade.hex}`} aria-label={`Apply palette shade ${shade.name}`} style={{background:shade.hex}} onClick={()=>update(category,{shade:shade.hex,enabled:true})}/>)}</div>{onColorStudio&&<button className="text-button" onClick={onColorStudio}>Change palette</button>}</div>}
        {!!palette?.colors?.length&&<div className="beauty-palette-shades"><span>Use any palette color</span><div>{palette.colors.slice(0,12).map((color:Item)=><button key={color.hex} title={`${color.name} ${color.hex}`} aria-label={`Use palette color ${color.name} as ${LABELS[category]}`} style={{background:color.hex}} onClick={()=>update(category,{shade:color.hex,enabled:true})}/>)}</div></div>}
        {preferredUndertone&&<p className="beauty-undertone">{complexion?`Detected from this photo: ${complexion.undertone} undertone`:`Your palette leans ${preferredUndertone}`}; matching shades are shown first.</p>}
        <div className="beauty-shades" role="group" aria-label={`${LABELS[category]} shade`}>{shadeChoices.map(shade=><button key={shade.hex} title={`${shade.name} · ${shade.undertone}`} aria-label={`${LABELS[category]} shade ${shade.name}`} aria-pressed={active.shade===shade.hex} className={active.shade===shade.hex?'chosen':''} onClick={()=>update(category,{shade:shade.hex,enabled:true})}><span style={{background:shade.hex}}/><small>{shade.name}</small><em>{shade.undertone}</em></button>)}</div>
        <label className="beauty-intensity">{LABELS[category]} intensity <b>{Math.round(active.intensity*100)}%</b><input type="range" min="0" max="100" value={Math.round(active.intensity*100)} aria-label={`${LABELS[category]} intensity`} onChange={event=>update(category,{intensity:Number(event.target.value)/100,enabled:true})}/></label>
        <label>Finish<select value={active.finish} onChange={event=>update(category,{finish:event.target.value as Effect['finish']})}><option value="matte">Matte</option><option value="satin">Satin</option><option value="gloss">Gloss</option></select></label>
        <div className="beauty-product"><div className="eyebrow">REAL-WORLD PRODUCT MATCH</div><strong>{guide.product} · {guide.finish}</strong><p>{guide.coverage} coverage · {guide.tool}</p><div className="beauty-product-tags">{guide.lookFor.map(item=><span key={item}>{item}</span>)}</div><small>{guide.tip}</small></div>
        <button className="secondary full" onClick={()=>{setEffects(freshEffects());setView('after');setStatus('Makeup reset.');}}><RotateCcw size={15}/> Reset makeup</button>
        <hr/>
        <div className="eyebrow">SAVE YOUR LOOK</div>
        <label>Look name<input maxLength={100} value={name} placeholder="e.g. Eid evening" onChange={event=>setName(event.target.value)}/></label>
        <button className="primary full" disabled={busy||!photo||landmarks.length<400} onClick={()=>void saveLook()}><Sparkles size={16}/> Save beauty look</button>
        <p className="beauty-note">{!source && 'Upload your own selfie to save a look. '}Shades are illustrative and may differ from real products.</p>
      </section>
    </div>
    <section className="panel beauty-looks"><div className="section-heading"><div><h2>Your saved looks <span>{looks.length}</span></h2><p>Reopen a look to restore its exact landmark positions and shades.</p></div></div>
      {!looks.length&&<p className="beauty-note">No saved looks yet. Upload a selfie, choose your shades and save the result.</p>}
      <div className="beauty-look-grid">{looks.map(look=><article className="beauty-look-card" key={look.id}><PrivatePreview path={`/beauty/looks/${look.id}/image`} alt={look.name} load={loadPreview}/><div><h3>{look.name}</h3><small>{new Date(look.created).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</small></div><div className="beauty-look-actions"><button className="secondary" disabled={busy} onClick={()=>void openLook(look)}>Open</button><button disabled={busy} onClick={()=>onCompleteLook?.(look.id)}>Complete this makeup look</button><button aria-label={`Delete ${look.name}`} disabled={busy} onClick={()=>void deleteLook(look)}><Trash2 size={16}/></button></div></article>)}</div>
    </section>
  </div>;
}
