'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Eye, ImageIcon, Palette, Save, ShieldCheck, Star, Trash2, Upload } from 'lucide-react';
import { detectFace } from '../lib/faceLandmarker';
import { COLOR_CAVEAT, FAMILIES, PALETTES, SUBTYPES, comparisonPair, familyOf } from '../lib/personalColor';
import { drawDrape } from '../lib/personalColor';
import type { PaletteColor, Subtype } from '../lib/personalColor';
import type { Point } from '../lib/makeup';
import usePortraitPreview from './usePortraitPreview';

type Item = Record<string, any>;
type Api = (path: string, method?: string, data?: any, raw?: boolean) => Promise<any>;

function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function PrivatePhoto({ id, alt, load }: { id: string; alt: string; load: (path: string) => Promise<Blob> }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let alive = true;
    let object = '';
    load(`/beauty/photos/${id}/image`).then(blob => {
      if (!alive) return;
      object = URL.createObjectURL(blob);
      setUrl(object);
    }).catch(() => undefined);
    return () => { alive = false; if (object) URL.revokeObjectURL(object); };
  }, [id, load]);
  return url ? <img src={url} alt={alt}/> : <span className="color-thumb">Private photo</span>;
}

export default function PersonalColorStudio({ api, token, onAuth, onTryBeauty, onUsePalette, onCompleteLook }: { api: Api; token: string; onAuth: () => void; onTryBeauty: (profile: Item) => void; onUsePalette: (profile: Item) => void;onCompleteLook?:()=>void }) {
  const [subtype, setSubtype] = useState<Subtype>('Light Spring');
  const [family, setFamily] = useState<'Spring' | 'Summer' | 'Autumn' | 'Winter'>('Spring');
  const [drapeColor, setDrapeColor] = useState(PALETTES['Light Spring'].colors[0].hex);
  const [compareSubtype, setCompareSubtype] = useState<Subtype>('Light Summer');
  const [compareColor, setCompareColor] = useState(PALETTES['Light Summer'].colors[0].hex);
  const [compare, setCompare] = useState(false);
  const [showDrape, setShowDrape] = useState(true);
  const [favorites, setFavorites] = useState<string[]>([PALETTES['Light Spring'].colors[0].hex]);
  const [notes, setNotes] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [profile, setProfile] = useState<Item | null>(null);
  const [photos, setPhotos] = useState<Item[]>([]);
  const [photo, setPhoto] = useState<Item | null>(null);
  const [source, setSource] = useState<HTMLImageElement | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [landmarks, setLandmarks] = useState<Point[]>([]);
  const { image, points, label } = usePortraitPreview(source, landmarks);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const apiRef = useRef(api);
  apiRef.current = api;
  const loadPhotoBlob = useCallback((path: string) => apiRef.current(path, 'GET', undefined, true) as Promise<Blob>, []);

  useEffect(() => {
    if (!token) { setProfile(null); setPhotos([]); return; }
    let alive = true;
    apiRef.current('/color/profile').then((item: Item | null) => {
      if (!alive || !item) return;
      setProfile(item);
      if (item.subtype in PALETTES) {
        const next = item.subtype as Subtype;
        setSubtype(next);
        setFamily(familyOf(next));
        setDrapeColor(item.colors?.[0]?.hex ?? PALETTES[next].colors[0].hex);
        setFavorites((item.favorites ?? []).map((color: PaletteColor) => color.hex));
        setNotes(item.notes ?? '');
        setAcknowledged(true);
      }
    }).catch(() => undefined);
    apiRef.current('/beauty/photos').then((items: Item[]) => { if (alive) setPhotos(items.slice().reverse()); }).catch(() => undefined);
    return () => { alive = false; };
  }, [token]);

  useEffect(() => () => { if (sourceUrl) URL.revokeObjectURL(sourceUrl); }, [sourceUrl]);

  useEffect(() => {
    const element = canvas.current;
    if (!element || !image) return;
    const scale = Math.min(1, 1200 / image.naturalWidth, 900 / image.naturalHeight);
    const width = Math.round(image.naturalWidth * scale) * (compare && showDrape ? 2 : 1);
    const height = Math.round(image.naturalHeight * scale);
    element.width = width;
    element.height = height;
    const context = element.getContext('2d');
    if (!context) { setError('This browser cannot draw the drape preview.'); return; }
    drawDrape(context, image, width, height, drapeColor, compareColor, points, compare && showDrape, showDrape);
  }, [image, points, drapeColor, compareColor, compare, showDrape]);

  async function loadPhoto(record: Item, detect: boolean): Promise<void> {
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
    setLandmarks([]);
    setStatus('Photo loaded privately. Comparing colors around your face…');
    if (detect) {
      try {
        const detected = await detectFace(image);
        if (detected.length >= 10) {
          setLandmarks(detected);
          setStatus(`${detected.length} landmarks detected on this device. Drapes are aligned to your face.`);
        } else {
          setStatus('No face landmarks detected. Drapes are centered. Try a photo taken in daylight.');
        }
      } catch {
        setStatus('Landmark detection unavailable. Color drapes are centred and remain usable.');
      }
    }
  }

  async function upload(file: File): Promise<void> {
    if (!token) { onAuth(); setError('Sign in before uploading a selfie.'); return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError('Choose a JPEG, PNG or WebP selfie under 10 MB.');
      return;
    }
    setBusy(true); setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const saved = await apiRef.current('/beauty/photos', 'POST', form);
      setPhotos(current => [saved, ...current]);
      await loadPhoto(saved, true);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  function selectDrape(hex: string): void {
    setDrapeColor(hex);
    setShowDrape(true);
  }

  function selectComparison(hex: string): void {
    setCompareColor(hex);
    setCompare(true);
    setShowDrape(true);
  }

  function chooseSubtype(next: Subtype): void {
    const palette = PALETTES[next];
    const overlapping = favorites.filter(hex => palette.colors.some(color => color.hex === hex));
    setSubtype(next);
    setFamily(palette.family);
    selectDrape(palette.colors[0].hex);
    setFavorites(overlapping.length ? overlapping : [palette.colors[0].hex]);
    setStatus(`${next} selected. Tap a swatch to preview it.`);
  }

  function toggleFavorite(color: PaletteColor): void {
    setFavorites(current => current.includes(color.hex) ? current.filter(hex => hex !== color.hex) : [...current, color.hex]);
  }

  async function savePreferences(): Promise<Item | null> {
    if (!token) { onAuth(); return null; }
    if (!acknowledged) { setError('Confirm that palettes are styling frameworks before saving.'); return null; }
    const palette = PALETTES[subtype];
    const selected = palette.colors.filter(color => favorites.includes(color.hex));
    if (!selected.length) { setError('Choose at least one favorite color from this palette.'); return null; }
    setBusy(true); setError('');
    try {
      const saved = await apiRef.current('/color/profile', 'PUT', {
        subtype,
        family,
        colors: palette.colors,
        favorites: selected,
        notes,
        source: Object.keys(choices).length ? 'comparison' : 'manual',
        acknowledgement: true,
      });
      setProfile(saved);
      setAcknowledged(true);
      setStatus('Preferred palette saved privately.');
      return saved;
    } catch (cause) {
      setError(message(cause));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function deletePreferences(): Promise<void> {
    if (!profile) return;
    setBusy(true); setError('');
    try {
      await apiRef.current('/color/profile', 'DELETE');
      setProfile(null);
      setAcknowledged(false);
      setStatus('Saved color preferences deleted.');
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function tryBeauty(): Promise<void> {
    const saved = await savePreferences();
    if (saved) onTryBeauty(saved);
  }

  async function completePalette(){if(!token){onAuth();return}setError('');try{const saved=await apiRef.current('/color/profile');if(saved)onCompleteLook?.();else if(await savePreferences())onCompleteLook?.()}catch(cause){setError(message(cause))}}

  async function useInDesign(): Promise<void> {
    const saved = await savePreferences();
    if (saved) onUsePalette(saved);
  }

  const palette = PALETTES[subtype];
  const secondPalette = PALETTES[compareSubtype];
  const axes = ['warm-cool', 'light-deep', 'soft-bright'] as const;
  const selected = palette.colors.find(color => color.hex === drapeColor);
  const currentName = selected?.name ?? axes.flatMap(axis => {
    const { left, right } = comparisonPair(axis);
    return [left, right];
  }).find(color => color.hex === drapeColor)?.name ?? drapeColor;
  const secondName = secondPalette.colors.find(color => color.hex === compareColor)?.name ?? compareColor;
  const previewLabel = showDrape
    ? `${label} with ${compare ? currentName + ' and ' + secondName + ' drapes side by side' : currentName + ' drape'}`
    : `${label} without a drape`;

  return <div className="color-view">
    <div className="page-heading"><div><div className="eyebrow">Seasonal palettes</div><h1>Personal <em>Color</em></h1><p>Try a color on the sample or your own selfie. Compare two shades side by side.</p></div><span className="pill"><ShieldCheck size={14}/> No automatic classification</span></div>
    <div className="color-grid">
      <section className="color-stage">
        <div className="color-toolbar"><span className="preview-label">{label}</span><div className="beauty-toggle" role="group" aria-label="Drape comparison"><button aria-pressed={showDrape} onClick={()=>setShowDrape(true)}>Drape</button><button aria-pressed={!showDrape} onClick={()=>setShowDrape(false)}><Eye size={14}/> Plain photo</button></div></div>
        <div className="color-canvas-wrap">
          {image ? <canvas key={label} ref={canvas} className="color-canvas" role="img" aria-label={previewLabel}/> : <div className="beauty-empty"><ImageIcon size={34}/><h3>Try a selfie</h3><p>Upload a new photo or choose one from Beauty Studio.</p></div>}
          {busy&&<div className="beauty-loading" role="status">Working…</div>}
        </div>
        <div className="color-guidance"><strong>For a fairer comparison</strong><span>Daylight · bare face · hair back · neutral background · no heavy filter</span></div>
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event=>{const file=event.target.files?.[0];if(file)void upload(file);event.target.value='';}}/>
        <div className="beauty-actions"><button className="primary" disabled={busy} onClick={()=>token ? fileInput.current?.click() : onAuth()}><Upload size={16}/>{source?'Change selfie':'Upload selfie'}</button>{photo&&<button className="secondary" disabled={busy} onClick={()=>void loadPhoto({id:photo.id},true)}>Reload photo</button>}</div>
        {!!photos.length&&<div className="color-photo-strip" role="group" aria-label="Existing private selfies">{photos.map(item=><button key={item.id} title="Use this private selfie" aria-label={`Use saved selfie ${item.name||item.id}`} className={photo?.id===item.id?'chosen':''} onClick={()=>void loadPhoto({id:item.id},true)}><PrivatePhoto id={item.id} alt="Saved private selfie" load={loadPhotoBlob}/></button>)}</div>}
        {status&&<p className="beauty-status" role="status">{status}</p>}
        {error&&<p className="beauty-error" role="alert">{error}</p>}
      </section>
      <section className="panel color-controls">
        <div className="eyebrow">SEASONAL PALETTE</div>
        <h2>Find your colors.</h2>
        <div className="color-families" role="group" aria-label="Color family">{FAMILIES.map(item=><button key={item} aria-pressed={family===item} className={family===item?'chosen':''} onClick={()=>{setFamily(item);const first=SUBTYPES.find(value=>PALETTES[value].family===item)!;chooseSubtype(first);}}>{item}</button>)}</div>
        <div className="color-subtypes" role="group" aria-label="Seasonal subtype">{SUBTYPES.filter(value=>PALETTES[value].family===family).map(value=><button key={value} aria-pressed={subtype===value} className={subtype===value?'chosen':''} onClick={()=>chooseSubtype(value)}>{value}</button>)}</div>
        <div className="color-palette-meta"><b>{subtype}</b><span>{palette.traits}</span></div>
        <div className="color-swatches" role="group" aria-label={`${subtype} drape colors`}>{palette.colors.map(color=><button key={color.hex} title={`${color.name} ${color.hex}`} aria-label={`Drape color ${color.name}`} aria-pressed={drapeColor===color.hex} className={drapeColor===color.hex?'chosen':''} onClick={()=>selectDrape(color.hex)}><span style={{background:color.hex}}/><small>{color.name}</small></button>)}</div>
        <button className="secondary full" disabled={!selected} aria-pressed={favorites.includes(drapeColor)} onClick={()=>selected && toggleFavorite(selected)}><Star size={15}/> {!selected?'Choose a palette color to favorite':favorites.includes(drapeColor)?'Remove from favorites':'Add current color to favorites'}</button>
        <hr/>
        <div className="eyebrow">COMPARE TWO PALETTES</div>
        <label className="color-switch"><input type="checkbox" aria-label="Compare two palettes" checked={compare} onChange={event=>{setCompare(event.target.checked);setShowDrape(true);}}/> Show side-by-side drapes</label>
        <label>Second palette<select aria-label="Second palette" value={compareSubtype} onChange={event=>{const next=event.target.value as Subtype;setCompareSubtype(next);selectComparison(PALETTES[next].colors[0].hex);}}>{SUBTYPES.map(value=><option key={value}>{value}</option>)}</select></label>
        <div className="color-swatches compact" role="group" aria-label="Second palette drape colors">{secondPalette.colors.slice(0,6).map(color=><button key={color.hex} title={`${color.name} ${color.hex}`} aria-label={`Comparison color ${color.name}`} aria-pressed={compareColor===color.hex} className={compareColor===color.hex?'chosen':''} onClick={()=>selectComparison(color.hex)}><span style={{background:color.hex}}/></button>)}</div>
        <hr/>
        <div className="eyebrow">GUIDED COMPARISONS</div>
        <p className="color-note">Choose what you see. No score or undertone classification is calculated.</p>
        {axes.map(axis=>{const pair=comparisonPair(axis);return <div className="color-comparison" key={axis}><div className="color-comparison-pair"><button aria-label={`${axis} ${pair.left.name}`} aria-pressed={choices[axis]===pair.left.hex} className={choices[axis]===pair.left.hex?'chosen':''} onClick={()=>{setChoices(current=>({...current,[axis]:pair.left.hex}));selectDrape(pair.left.hex);}} style={{background:pair.left.hex}} title={pair.left.name}/><span>{pair.label}</span><button aria-label={`${axis} ${pair.right.name}`} aria-pressed={choices[axis]===pair.right.hex} className={choices[axis]===pair.right.hex?'chosen':''} onClick={()=>{setChoices(current=>({...current,[axis]:pair.right.hex}));selectDrape(pair.right.hex);}} style={{background:pair.right.hex}} title={pair.right.name}/></div></div>;})}
        <hr/>
        <div className="eyebrow">SAVE YOUR PREFERENCES</div>
        <label>Notes<textarea maxLength={500} value={notes} placeholder="Colors I feel confident in…" onChange={event=>setNotes(event.target.value)}/></label>
        <label className="color-ack"><input type="checkbox" aria-label="I understand these are styling frameworks, not scientific classifications" checked={acknowledged} onChange={event=>setAcknowledged(event.target.checked)}/> I understand palettes are styling frameworks, not scientific classifications.</label>
        <button className="primary full" disabled={busy} onClick={()=>void savePreferences()}><Save size={16}/> Save preferences</button>
        <button className="secondary full" disabled={busy||!profile} onClick={()=>void deletePreferences()}><Trash2 size={15}/> Delete preferences</button>
        <button className="primary full" disabled={busy} onClick={()=>void tryBeauty()}><Palette size={16}/> Try these colors in Beauty Studio <ArrowRight size={15}/></button>
        <button className="secondary full" disabled={busy} onClick={()=>void useInDesign()}>Use my color palette in Design Studio</button><button className="secondary full" disabled={busy} onClick={()=>void completePalette()}>Complete a look with saved colors</button>
        <p className="color-note">{COLOR_CAVEAT} Source: <a href={palette.sourceUrl} target="_blank" rel="noreferrer">documented palette values</a>. {profile&&<span>Saved {new Date(profile.updated).toLocaleString('en-GB')}.</span>}</p>
      </section>
    </div>
    <section className="panel color-favorites"><div className="section-heading"><div><h2>Favorite colors <span>{favorites.length}</span></h2><p>Saved with your preferred palette and available to other studios.</p></div></div>
      {!favorites.length&&<p className="color-note">Star a swatch to keep it here.</p>}
      <div className="color-favorite-grid">{favorites.map(hex=>{const color=palette.colors.find(item=>item.hex===hex)??{name:'Saved color',hex};return <article key={hex}><span style={{background:hex}}/><div><strong>{color.name}</strong><small>{hex}</small></div><button aria-label={`Remove ${color.name}`} onClick={()=>toggleFavorite(color)}><Trash2 size={15}/></button></article>;})}</div>
      {!!profile&&<p className="color-note"><Check size={13}/> Preferred palette: {profile.subtype} · source: {profile.source}</p>}
    </section>
  </div>;
}
