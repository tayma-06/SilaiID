'use client';

import AutoSize from './AutoSize';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Camera, Check, Copy, Download, LockKeyhole, Ruler,
  RotateCcw, ScanLine, Shirt, Trash2, Upload, X,
} from 'lucide-react';
import {
  cmPerUnit, displayValue, estimate, fields, girths, label, limits, scale, tailorText,
  type Field, type GuideKey, type Guides, type Mode, type Reading, type Unit, type View,
} from '../lib/photoMeasurements';
import PhotoRuler from './PhotoRuler';
import { downloadBlob } from '../lib/download';

type Props = {
  initialMode: Mode;
  initialUnit: Unit;
  onApply: (mode: Mode, reading: Reading, unit: Unit) => void;
  onExit: () => void;
};
type Images = Partial<Record<View, HTMLImageElement>>;
type Markings = Record<View, Guides>;
type Step = 'photos' | 'guides' | 'review';
const views: View[] = ['front', 'side'];
const titles = { front: 'Front', side: 'Side' };
const sample = (view: View) => '/atelier/fit-' + view + '.webp';
const empty = (): Markings => ({ front: {}, side: {} });

async function openPhoto(url: string) {
  const image = new Image();
  image.src = url;
  try { await image.decode(); }
  catch { throw new Error('This photo could not be opened. Choose a JPEG, PNG or WebP image.'); }
  if (image.naturalWidth * image.naturalHeight > 25_000_000)
    throw new Error('Choose a smaller copy up to 25 megapixels.');
  if (image.naturalHeight < 200) throw new Error('Use a larger, full-length photo.');
  return image;
}

function PhotoSlot({ view, image, disabled, select, remove }: {
  view: View; image?: HTMLImageElement; disabled: boolean;
  select: (file: File) => void; remove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="fit-slot">
      <div className="fit-sample">
        <img alt={image ? titles[view] + ' preview' : 'Example ' + view + ' pose'} src={image?.src ?? sample(view)}/>
        <span>{image ? <><Check size={13}/> Ready</> : 'Example'}</span>
        {image && <button disabled={disabled} aria-label={'Remove ' + view + ' photo'} onClick={remove}><X size={16}/></button>}
      </div>
      <h3>{titles[view]} photo</h3>
      <p>{view === 'front' ? 'Face forward. Leave a gap between your arms and waist.' : 'Optional for lengths. Turn sideways with arms forward.'}</p>
      <input hidden ref={input} type="file" accept="image/jpeg,image/png,image/webp" aria-label={titles[view] + ' photo'}
        onChange={e => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (file) select(file);
        }}/>
      <button className="secondary" disabled={disabled} onClick={() => input.current?.click()}>
        <Upload size={16}/>{image ? 'Change ' : 'Add '}{view} photo
      </button>
    </div>
  );
}

function instructions(key: GuideKey, mode: Mode, sleevePoints: number) {
  const copy = mode === 'garment';
  switch (key) {
    case 'height': return 'Mark the top of your head and the floor at your bare feet. This sets the scale for this photo.';
    case 'shoulder': return copy ? 'Mark the two shoulder seams where the sleeves begin.' : 'Mark the outer shoulder tips. Check this front view against your back width with a tape.';
    case 'length': return 'Start where your neck meets your shoulder. Mark ' + (copy ? 'the visible hem.' : 'where you want the hem.');
    case 'sleeve': return 'Mark the shoulder seam, ' + (sleevePoints === 3 ? 'then the elbow, ' : '') + 'then ' + (copy ? 'the cuff.' : 'where you want the sleeve to end.');
    default: {
      const level = { bust: 'fullest part of the chest', waist: 'natural waist', hip: 'widest part of the hips' }[key];
      return 'Mark both ' + (copy ? 'garment' : 'body') + ' edges at the ' + level + '. Match this level in both views and exclude the arms.';
    }
  }
}

export default function PhotoMeasurements({ initialMode, initialUnit, onApply, onExit }: Props) {
  const [mode, setMode] = useState(initialMode);
  const [unit, setUnit] = useState(initialUnit);
  const [height, setHeight] = useState('');
  const [photos, setPhotos] = useState<Images>({});
  const [demo, setDemo] = useState(false);
  const [step, setStep] = useState<Step>('photos');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<Partial<Record<View, string>>>({});
  const [guides, setGuides] = useState<Markings>(empty);
  const [view, setView] = useState<View>('front');
  const [active, setActive] = useState<GuideKey>('height');
  const [sleevePoints, setSleevePoints] = useState(3);
  const [edits, setEdits] = useState<Partial<Record<Field, string>>>({});
  const [copied, setCopied] = useState(false);
  const urls = useRef(new Set<string>());
  const run = useRef(0);
  const copy = mode === 'garment';
  const heightCm = Number(height) * cmPerUnit(unit);
  const canStart = !!photos.front && heightCm >= 30 && heightCm <= 250 && !busy;
  const { values, issues } = estimate(guides.front, guides.side, heightCm, sleevePoints);

  useEffect(() => {
    const allocated = urls.current;
    return () => {
      run.current++;
      allocated.forEach(url => URL.revokeObjectURL(url));
      allocated.clear();
    };
  }, []);

  function release(url?: string) {
    if (url && urls.current.delete(url)) URL.revokeObjectURL(url);
  }

  function go(next: Step) {
    setStep(next);
    setError('');
    setCopied(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function clear() {
    run.current++;
    urls.current.forEach(release);
    setBusy('');
    setPhotos({});
    setGuides(empty());
    setEdits({});
    setHeight('');
    setDemo(false);
    go('photos');
  }

  async function choose(view: View, file: File) {
    setError('');
    if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError('Choose a JPEG, PNG or WebP up to 10 MB.');
      return;
    }
    const id = ++run.current;
    setBusy('Opening photo…');
    const url = URL.createObjectURL(file);
    urls.current.add(url);
    try {
      const image = await openPhoto(url);
      if (id !== run.current) return;
      release(photos[view]?.src);
      setPhotos({ ...photos, [view]: image });
      setGuides(current => ({ ...current, [view]: {} }));
      setWarnings(current => ({ ...current, [view]: undefined }));
      setEdits({});
    } catch (err) {
      release(url);
      setError((err as Error).message);
    } finally {
      if (id === run.current) setBusy('');
    }
  }

  async function start(automatic: boolean, example = false) {
    const id = ++run.current;
    setBusy('Preparing photos…');
    setError('');
    let images = photos;
    try {
      if (example) {
        const [front, side] = await Promise.all(views.map(v => openPhoto(sample(v))));
        if (id !== run.current) return;
        images = { front, side };
        setPhotos(images);
        setDemo(true);
        setHeight(String(displayValue(165, unit)));
      }
      const next = empty();
      const messages: typeof warnings = {};
      if (automatic) {
        for (const v of views) {
          const image = images[v];
          if (!image) continue;
          if (id !== run.current) return;
          setBusy('Finding guides in the ' + v + ' photo…');
          try {
            const { detectGuides } = await import('../lib/poseGuides');
            const found = await detectGuides(image, v);
            // A pose identifies joints, not a garment's seams or coverage.
            next[v] = copy ? { height: found.height } : found;
            if (!images.side) for (const key of girths) delete next[v][key];
          } catch (err) {
            messages[v] = (err as Error).message || 'Place the guides manually.';
          }
        }
      }
      if (id !== run.current) return;
      setWarnings(messages);
      setGuides(next);
      setSleevePoints(copy ? 2 : 3);
      setView('front');
      setActive('height');
      setEdits({});
      const detected = estimate(next.front, next.side, example ? 165 : heightCm, copy ? 2 : 3);
      go(automatic && !copy && girths.every(key => detected.values[key] !== undefined) ? 'review' : 'guides');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      if (id === run.current) setBusy('');
    }
  }

  const guideKeys: GuideKey[] = ['height'];
  if (view === 'front') guideKeys.push('shoulder', 'sleeve', 'length');
  if (photos.side) guideKeys.push(...girths);
  const pointCount = active === 'sleeve' ? sleevePoints : 2;
  const count = guides[view][active]?.length ?? 0;
  const calibrated = !!scale(guides[view], heightCm);
  const resulting: Reading = { values: {}, photo_estimates: [] };
  const invalid: Field[] = [];
  for (const field of fields) {
    const input = edits[field];
    if (input !== undefined) {
      if (!input) continue;
      const cm = Number(input) * cmPerUnit(unit);
      if (!(cm >= .1 && cm <= limits[field])) invalid.push(field);
      else resulting.values[field] = cm;
    } else if (values[field] !== undefined) {
      resulting.values[field] = values[field];
      resulting.photo_estimates.push(field);
    }
  }
  const ready = !invalid.length && Object.keys(resulting.values).length > 0 && !demo;
  const text = tailorText(resulting, mode, unit);

  function download() {
    downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'silaiD-' + mode + '-measurements.txt');
  }

  return (
    <div className="photo-fit">
      <div className="fit-top">
        <button className="text-button" onClick={() => {
          if (step === 'review') go('guides');
          else if (step === 'guides') demo ? clear() : go('photos');
          else onExit();
        }} disabled={!!busy}><ArrowLeft size={16}/>{step === 'review' ? 'Adjust guides' : step === 'guides' ? 'Back to photos' : 'Back'}</button>
        <span className="fit-stage">{step === 'photos' ? '1 / 3   Photos' : step === 'guides' ? '2 / 3   Adjust' : '3 / 3   Review'}</span>
        {(photos.front || photos.side) && <button className="text-button" onClick={clear}><Trash2 size={15}/>{demo ? 'Exit example' : 'Clear photos'}</button>}
      </div>
      <div className="page-heading">
        <div>
          <h1>{step === 'photos' ? <>Measure from <em>photos.</em></> : step === 'guides' ? <>Fine-tune the <em>guides.</em></> : <>Your <em>measurements.</em></>}</h1>
          {step === 'photos' && <p>Use your height and a full-length photo to get a starting point for your tailor.</p>}
        </div>
        {step !== 'photos' && <span className="fit-tag">{demo ? 'Example · ' : ''}{copy ? 'Garment copy' : 'Body & lengths'} · {height} {unit}</span>}
      </div>
      {step === 'photos' && (
        <div className="fit-grid fit-setup">
          <div className="fit-options panel">
            <h2>What are you making?</h2>
            {(['body', 'garment'] as const).map(key => (
              <button key={key} className="fit-mode" aria-pressed={mode === key} disabled={!!busy} onClick={() => {
                if (key !== mode) { setMode(key); setGuides(empty()); setEdits({}); }
              }}>
                {key === 'body' ? <Ruler/> : <Shirt/>}
                <span><b>{key === 'body' ? 'My body & preferred lengths' : 'Copy a garment I’m wearing'}</b>
                  <small>{key === 'body' ? 'Estimate your size and choose where the sleeves and hem should end.' : 'Mark the seams, cuff and hem of a favorite outfit for your tailor.'}</small>
                </span>
                {mode === key && <Check size={17}/>}
              </button>
            ))}
            <div className="fit-height">
              <label>Your height ({unit})
                <input type="number" step="any" min={30 / cmPerUnit(unit)} max={250 / cmPerUnit(unit)} inputMode="decimal"
                  value={height} placeholder={unit === 'cm' ? 'e.g. 165' : 'e.g. 65'} disabled={!!busy}
                  onChange={e => setHeight(e.target.value)}/>
              </label>
              <div className="fit-switch">{(['cm', 'in'] as const).map(u => (
                <button key={u} aria-pressed={unit === u} disabled={!!busy} onClick={() => {
                  if (unit === u) return;
                  if (height) setHeight(String(+(heightCm / cmPerUnit(u)).toFixed(3)));
                  setUnit(u);
                  setEdits({});
                }}>{u}</button>
              ))}</div>
            </div>
            {height && (heightCm < 30 || heightCm > 250) && <p role="alert">Check your height and unit. Use a height between 30 and 250 cm.</p>}
            <p className="fit-note"><Camera size={19}/><span>Stand barefoot against a plain wall. Keep the camera level at waist height and include your head and feet. {copy ? 'Wear the garment with the seams visible.' : 'Wear close-fitting clothes.'}</span></p>
            <p className="fit-note"><LockKeyhole size={18}/><span>Your photos stay on this device. Only the measurements you choose can go into a profile or design.</span></p>
          </div>
          <div className="panel fit-files">
            <div className="fit-slots">
              {views.map(v => <PhotoSlot key={v} view={v} disabled={!!busy} image={photos[v]}
                select={file => choose(v, file)} remove={() => {
                  release(photos[v]?.src);
                  setPhotos({ ...photos, [v]: undefined });
                  const next = { ...guides, [v]: {} };
                  if (v === 'side') {
                    next.front = { ...next.front };
                    for (const k of girths) delete next.front[k];
                  }
                  setGuides(next);
                  setView('front');
                  setActive('height');
                  setEdits({});
                }}/>)}
            </div>
            <p>Use both views for bust, waist and hips. You can also enter tape measurements on the last step.</p>
            <small>JPEG, PNG or WebP · Up to 10 MB each</small>
            {busy && <p role="status">{busy}</p>}
            {Object.keys(guides.front).length > 0 && <button className="secondary full" disabled={!canStart} onClick={() => go('guides')}>Resume my guides</button>}
            <button className="primary full" disabled={!canStart} onClick={() => start(true)}>
              <ScanLine size={19}/>{Object.keys(guides.front).length ? 'Find new guides' : 'Auto-detect measurements & size'}
            </button>
            <div className="fit-links">
              {!photos.front && !photos.side && <button className="text-button" disabled={!!busy} onClick={() => start(true, true)}>Try example photos <ArrowRight size={16}/></button>}
              <button className="text-button" disabled={!canStart} onClick={() => start(false)}>Place guides manually</button>
            </div>
          </div>
        </div>
      )}
      {step === 'guides' && photos[view] && (
        <div className="fit-grid fit-mark">
          <div className="fit-canvas">
            <div className="fit-switch">{views.map(v => photos[v] && (
              <button key={v} aria-pressed={view === v} onClick={() => {
                setView(v);
                if (active !== 'height' && !girths.includes(active)) setActive('height');
              }}>{titles[v]} photo</button>
            ))}</div>
            <div className="fit-image">
              <PhotoRuler image={photos[view]} guides={guides[view]} active={active} pointCount={pointCount}
                onChange={points => setGuides({ ...guides, [view]: { ...guides[view], [active]: points } })}/>
            </div>
            <div className="fit-instruction">
              <div><strong>{label(active, mode)} · {count < pointCount ? 'Tap point ' + (count + 1) + ' of ' + pointCount : 'Drag to adjust'}</strong>
                <button className="text-button" disabled={!count} onClick={() => setGuides({ ...guides, [view]: { ...guides[view], [active]: [] } })}><RotateCcw size={14}/>Redraw</button>
              </div>
              <p>{instructions(active, mode, sleevePoints)}</p>
              {active === 'sleeve' && <div className="fit-switch">
                {[2, 3].map(n => <button key={n} aria-pressed={sleevePoints === n} onClick={() => {
                  if (n === sleevePoints) return;
                  setSleevePoints(n);
                  setGuides({ ...guides, front: { ...guides.front, sleeve: [] } });
                }}>{n === 2 ? 'Straight' : 'Via elbow'}</button>)}
              </div>}
            </div>
          </div>
          <div className="fit-measures panel">
            <h2>{titles[view]} guides</h2>
            {warnings[view] && <p role="status">{warnings[view]}</p>}
            <p>{copy ? 'Mark only what you can see on the garment. Check folds and ease with a tape.' : 'Select a line to check it. Add missing points by tapping the photo.'}</p>
            <div className="fit-rows">
              {guideKeys.map(k => {
                const value = k === 'height' ? (calibrated ? heightCm : undefined) : values[k];
                const marked = guides[view][k]?.length === (k === 'sleeve' ? sleevePoints : 2);
                const hint = k !== 'height' && issues[k] ? 'Check' : !marked ? '+ Mark' : !calibrated ? 'Set scale' : k !== 'height' && girths.includes(k) ? 'Check ' + (view === 'front' ? 'side' : 'front') : 'Check';
                return <button key={k} aria-pressed={active === k} onClick={() => setActive(k)}>
                  <span>{label(k, mode)}</span><b>{value !== undefined ? (k === 'height' ? '' : '≈ ') + displayValue(value, unit) + ' ' + unit : hint}</b>
                </button>;
              })}
            </div>
            {!calibrated && <p role="status">Mark your full height in this photo before measuring. The two points need to be at least 100 pixels apart.</p>}
            {active !== 'height' && issues[active] && <p role="status">{issues[active]}</p>}
            {photos.side ? <button className="text-button" onClick={() => {
              setView(view === 'front' ? 'side' : 'front');
              if (active !== 'height' && !girths.includes(active)) setActive('height');
            }}>Check {view === 'front' ? 'side' : 'front'} photo <ArrowRight size={15}/></button>
              : <p>Bust, waist and hips need a side photo or a tape measurement.</p>}
            <button className="primary full" onClick={() => go('review')}>Review measurements <ArrowRight size={17}/></button>
          </div>
        </div>
      )}

      {step === 'review' && (
        <div className="fit-grid fit-review">
          <div className="panel">
            <h2>{copy ? 'Finished garment' : 'Body & preferred lengths'} ({unit})</h2>
            {!copy && <AutoSize profile={{ ...resulting.values, unit: 'cm', photo_estimates: resulting.photo_estimates }}/>}
            <p>Replace estimates with tape readings, or clear a field to leave it out. Circumferences approximate an oval from the two views.</p>
            <div className="fit-numbers">
              {fields.map(k => {
                const cm = values[k];
                const photo = resulting.photo_estimates.includes(k);
                return <div key={k}>
                  <label>
                    {label(k, mode)}{girths.includes(k) ? ' around' : ''}
                    <input aria-label={label(k, mode) + ' in ' + unit} type="number" step="any" inputMode="decimal"
                      min={.1 / cmPerUnit(unit)} max={limits[k] / cmPerUnit(unit)} placeholder="Tape reading"
                      value={edits[k] ?? (cm === undefined ? '' : displayValue(cm, unit))}
                      onChange={e => {
                        setEdits({ ...edits, [k]: e.target.value });
                        setCopied(false);
                      }}/>
                  </label>
                  {invalid.includes(k) ? <small role="alert">Check the value and unit.</small>
                    : <small>{photo ? 'Photo estimate' : edits[k] ? 'Entered by hand' : 'Omitted'}</small>}
                  {cm !== undefined && !photo && <button className="text-button" onClick={() => {
                    setEdits({ ...edits, [k]: undefined });
                    setCopied(false);
                  }}>Use estimate</button>}
                </div>;
              })}
            </div>
          </div>
          <div className="fit-share panel">
            <h2>{demo ? 'Example only' : 'For your tailor'}</h2>
            {demo ? <>
              <p>These are practice measurements from generated example photos. Use your own full-length pictures for a personal result.</p>
              <button className="primary" onClick={clear}>Use my photos <ArrowRight size={17}/></button>
            </> : <>
              <p>{copy ? 'Use these as finished dimensions in your current design. Check the actual garment for hidden folds and ease.' : 'Use these in your SilaiID form. Sleeve and garment lengths are preferences. You can finish and save the form there.'}</p>
              <p>Camera angle, clothing and posture can change the estimates. Your tailor should check ease and seam allowances separately.</p>
              <p>Ask your tailor to verify photo estimates with a tape before cutting.</p>
              <button className="primary full" disabled={!ready} onClick={() => onApply(mode, resulting, unit)}>
                {copy ? 'Use in design' : 'Use in My SilaiID'} <ArrowRight size={17}/>
              </button>
              <div className="fit-links">
                <button className="secondary" disabled={!ready} onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(text);
                    setCopied(true);
                    setError('');
                  } catch { setError('Clipboard unavailable. Download your measurements instead.'); }
                }}><Copy size={16}/>{copied ? 'Copied' : 'Copy text'}</button>
                <button className="secondary" disabled={!ready} onClick={download}><Download size={16}/>Download text</button>
              </div>
              <small>Copy or download the numbers without photos. Nothing is sent to a tailor automatically.</small>
              {!Object.keys(resulting.values).length && <p role="status">Mark a measurement or enter one by hand first.</p>}
            </>}
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
