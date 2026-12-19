'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { Box, Check, Download, ImageIcon, Info, LoaderCircle, LockKeyhole, Palette, Rotate3D, RotateCcw, ShieldCheck, Shirt, Upload } from 'lucide-react';
import { detectFace } from '../lib/faceLandmarker';
import { downloadBlob } from '../lib/download';
import { createMannequin, disposeMannequin, fitWarnings, resolveMeasurements } from '../lib/mannequin';
import Mascot from './Mascots';

type Item = Record<string, any>;
type Api = (path: string, method?: string, data?: any, raw?: boolean) => Promise<any>;
type View = 'front' | 'side' | 'back';

type AvatarStudioProps = {
  api: Api;
  token: string;
  profiles: Item[];
  designs: Item[];
  design: Item;
  colorProfile: Item | null;
  onAuth: () => void;
  onOpenDesign: (id: string) => void;
  onOpenProfile: () => void;
  onColorStudio: () => void;
  onTryOn: () => void;
};

type SceneHandle = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  renderer: THREE.WebGLRenderer;
  model: THREE.Group;
  container: HTMLDivElement;
  render: () => void;
  frame: (view: View) => void;
};

const DEFAULT_DESIGN: Item = {
  name: 'Everyday Kameez', garment: 'Kameez', neckline: 'Round', sleeves: 'Three-quarter',
  silhouette: 'A-line', color: '#d9533f', pattern: 'Plain', finished_dimensions: {},
};
const DEFAULT_PROFILE = { bust: 90, waist: 76, hip: 98, shoulder: 38, length: 105 };
const BODY_TONES = ['#efe4d8', '#f2cfb3', '#dca17e', '#b97658', '#85513e', '#54382f'];
const FALLBACK_COLORS = ['#d9533f', '#83cef6', '#ba9eff', '#e2fc91', '#ffcf4a', '#40584d', '#cfaaa1', '#8d9fb7'];

function clamp(value: number, min: number, max: number) { return Math.min(max, Math.max(min, value)); }
function color(value: unknown, fallback = '#d9533f') { return /^#[0-9a-f]{6}$/i.test(String(value)) ? String(value) : fallback; }
function message(error: unknown) { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }

function fabricTexture(design: Item): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const context = canvas.getContext('2d')!;
  context.fillStyle = color(design.color); context.fillRect(0, 0, 256, 256);
  context.strokeStyle = 'rgba(255,255,255,.38)'; context.fillStyle = 'rgba(255,255,255,.28)'; context.lineWidth = 3;
  const pattern = design.pattern || 'Plain';
  if (pattern === 'Striped') for (let x = 0; x <= 256; x += 32) { context.beginPath(); context.moveTo(x, 0); context.lineTo(x, 256); context.stroke(); }
  if (pattern === 'Geometric') for (let y = 16; y < 256; y += 48) for (let x = 16; x < 256; x += 48) { context.beginPath(); context.moveTo(x, y - 12); context.lineTo(x + 12, y); context.lineTo(x, y + 12); context.lineTo(x - 12, y); context.closePath(); context.stroke(); }
  if (pattern === 'Floral' || pattern === 'Embroidery') for (let y = 24; y < 256; y += 56) for (let x = 24; x < 256; x += 56) {
    for (let petal = 0; petal < 5; petal++) { const angle = petal * Math.PI * .4; context.beginPath(); context.ellipse(x + Math.cos(angle) * 7, y + Math.sin(angle) * 7, 5, 3, angle, 0, Math.PI * 2); context.fill(); }
    context.fillStyle = 'rgba(255,207,74,.7)'; context.beginPath(); context.arc(x, y, 3, 0, Math.PI * 2); context.fill(); context.fillStyle = 'rgba(255,255,255,.28)';
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(2.5, 2.5);
  return texture;
}

function AvatarCanvas({ design, profile, height, bodyTone, photoUrl, withGarment, view, autoRotate, onError, onStats, registerExport }: {
  design: Item; profile: Item; height: number; bodyTone: string; photoUrl: string; withGarment: boolean; view: View; autoRotate: boolean;
  onError: (message: string) => void; onStats: (triangles: number) => void; registerExport: (exporter: (() => void) | null) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const handle = useRef<SceneHandle | null>(null);
  const latest = useRef({ view, autoRotate }); latest.current = { view, autoRotate };

  useEffect(() => {
    const element = container.current; if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); }
    catch { element.dataset.ready = 'unavailable'; onError('WebGL is unavailable in this browser. The 3D preview cannot start. Try a current browser with hardware acceleration enabled.'); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; element.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, .01, 30);
    const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = .07; controls.minDistance = 1.2; controls.maxDistance = 5; controls.enablePan = false; controls.maxPolarAngle = Math.PI * .78; controls.minPolarAngle = Math.PI * .16;
    const model = new THREE.Group(); scene.add(model);
    scene.add(new THREE.HemisphereLight('#fff7f0', '#cdbcd8', 1.9));
    const key = new THREE.DirectionalLight('#fff4e9', 3.2); key.position.set(-3, 7, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -1.5; key.shadow.camera.right = 1.5; key.shadow.camera.top = 2.5; key.shadow.camera.bottom = -1; key.shadow.normalBias = .012; key.shadow.bias = -.0002; key.shadow.radius = 3; scene.add(key);
    const fill = new THREE.DirectionalLight('#dce8f5', 1.3); fill.position.set(3, 2, 2); scene.add(fill);
    const rim = new THREE.DirectionalLight('#ffffff', 2.1); rim.position.set(1, 3, -3); scene.add(rim);
    const baseMat = new THREE.MeshStandardMaterial({ color: '#f1e9df', roughness: .92 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.48, .49, .018, 96), baseMat); base.position.y = -.011; base.receiveShadow = true; scene.add(base);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(4, 96), new THREE.ShadowMaterial({ opacity: .15 })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = -.022; shadow.receiveShadow = true; scene.add(shadow);
    const render = () => renderer.render(scene, camera);
    const frameModel = (view: View) => {
      if (!model.children.length) return;
      const bounds = new THREE.Box3().setFromObject(model), size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const distance = Math.max(size.y / (2 * tangent), Math.max(size.x, size.z) / (2 * tangent * camera.aspect)) * 1.22 + size.z / 2;
      const direction = view === 'side' ? new THREE.Vector3(1, .035, 0) : new THREE.Vector3(0, .035, view === 'back' ? -1 : 1);
      controls.minDistance = size.y * .65; controls.maxDistance = distance * 2;
      controls.target.copy(center); camera.position.copy(center).addScaledVector(direction, distance); controls.update(); render();
    };
    handle.current = { scene, camera, controls, renderer, model, container: element, render, frame: frameModel };
    const resize = () => { const width = Math.max(1, element.clientWidth), height = Math.max(1, element.clientHeight); renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); frameModel(latest.current.view); render(); };
    const observer = new ResizeObserver(resize); observer.observe(element); resize();
    let frame = 0;
    const animate = () => { controls.autoRotate = latest.current.autoRotate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches; controls.update(); render(); frame = requestAnimationFrame(animate); };
    animate();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); controls.dispose(); disposeMannequin(model); base.geometry.dispose(); baseMat.dispose(); shadow.geometry.dispose(); (shadow.material as THREE.Material).dispose(); renderer.dispose(); renderer.domElement.remove(); handle.current = null; };
  }, [onError]);

  useEffect(() => {
    const current = handle.current; if (!current) return;
    current.container.dataset.ready = 'false';
    disposeMannequin(current.model);
    const avatar = createMannequin(design, profile, height, bodyTone, withGarment, withGarment ? fabricTexture(design) : undefined); current.model.add(avatar);
    current.frame(latest.current.view);
    let alive = true;
    const ready = () => { if (!alive) return; current.render(); current.container.dataset.ready = 'true'; onStats(current.renderer.info.render.triangles); };
    if (photoUrl) {
      const head = avatar.getObjectByName('mannequin-head') as THREE.Mesh;
      const faceGeometry = head.geometry.clone();
      const position = faceGeometry.getAttribute('position'), uv = faceGeometry.getAttribute('uv');
      const modelHeight = resolveMeasurements(profile, height).height;
      const faceIndices: number[] = [];
      const sourceIndices = faceGeometry.index!;
      for (let i = 0; i < sourceIndices.count; i += 3) {
        const triangle = [sourceIndices.getX(i), sourceIndices.getX(i + 1), sourceIndices.getX(i + 2)];
        if (triangle.every(index => position.getZ(index) > .015 && position.getY(index) > modelHeight * .886 && position.getY(index) < modelHeight * .973)) faceIndices.push(...triangle);
      }
      faceGeometry.setIndex(faceIndices);
      for (let i = 0; i < position.count; i++) {
        uv.setXY(i, .5 + position.getX(i) / (modelHeight * .085), (position.getY(i) / modelHeight - .886) / .087);
        position.setZ(i, position.getZ(i) + .0008);
      }
      const faceMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .65 });
      const face = new THREE.Mesh(faceGeometry, faceMaterial); face.name = 'portrait-overlay'; avatar.add(face);
      new THREE.TextureLoader().load(photoUrl, texture => { if (!alive) { texture.dispose(); return; } texture.colorSpace = THREE.SRGBColorSpace; faceMaterial.map = texture; faceMaterial.needsUpdate = true; ready(); }, undefined, () => { if (alive) { onError('The face image could not be placed on the mannequin. The sculpted face is still available.'); ready(); } });
    } else ready();
    registerExport(() => {
      const exporter = new GLTFExporter();
      exporter.parse(avatar, result => {
        const blob = new Blob([result instanceof ArrayBuffer ? result : JSON.stringify(result)], { type: 'model/gltf-binary' });
        downloadBlob(blob, `silaiD-${(design.name || 'avatar').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.glb`);
      }, error => onError(message(error)), { binary: true });
    });
    return () => { alive = false; registerExport(null); };
  }, [design, profile, height, bodyTone, photoUrl, withGarment, onError, onStats, registerExport]);

  useEffect(() => {
    const current = handle.current; if (!current) return;
    current.frame(view);
  }, [view, height, profile]);

  return <div ref={container} className="avatar-canvas" role="img" aria-label="Interactive measurement-based 3D mannequin. Drag to rotate and scroll to zoom." data-testid="avatar-canvas"/>;
}

async function imageFromBlob(blob: Blob): Promise<{ image: HTMLImageElement; url: string }> {
  const url = URL.createObjectURL(blob); const image = new Image();
  await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('This photo could not be opened.')); image.src = url; });
  return { image, url };
}

async function cropFace(image: HTMLImageElement): Promise<{ dataUrl: string; detected: boolean }> {
  let points: { x: number; y: number }[] = [];
  let detected = true;
  try { points = await detectFace(image); } catch { detected = false; }
  if (points.length < 10) detected = false;
  let left = .2, right = .8, top = .02, bottom = .48;
  if (detected) {
    const xs = points.map(point => point.x), ys = points.map(point => point.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const width = maxX - minX, height = maxY - minY, size = Math.max(width * 1.65, height * 1.55);
    const centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2;
    left = clamp(centerX - size / 2, 0, 1); right = clamp(centerX + size / 2, 0, 1); top = clamp(centerY - size / 2, 0, 1); bottom = clamp(centerY + size / 2, 0, 1);
  }
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 512;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, left * image.naturalWidth, top * image.naturalHeight, (right - left) * image.naturalWidth, (bottom - top) * image.naturalHeight, 0, 0, 512, 512);
  return { dataUrl: canvas.toDataURL('image/jpeg', .9), detected };
}

export default function AvatarStudio({ api, token, profiles, designs, design: activeDesign, colorProfile, onAuth, onOpenDesign, onOpenProfile, onColorStudio, onTryOn }: AvatarStudioProps) {
  const [photos, setPhotos] = useState<Item[]>([]);
  const [photoId, setPhotoId] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [profileId, setProfileId] = useState('');
  const [height, setHeight] = useState('165');
  const [bodyTone, setBodyTone] = useState(BODY_TONES[0]);
  const [design, setDesign] = useState<Item>({ ...DEFAULT_DESIGN, ...activeDesign });
  const [designId, setDesignId] = useState(activeDesign?.id || '');
  const [withGarment, setWithGarment] = useState(true);
  const [view, setView] = useState<View>('front');
  const [autoRotate, setAutoRotate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Add a clear portrait to personalize the face, or keep the sculpted mannequin face.');
  const [error, setError] = useState('');
  const [triangles, setTriangles] = useState(0);
  const [exporting, setExporting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const exportAction = useRef<(() => void) | null>(null);
  const sourceUrl = useRef('');
  const apiRef = useRef(api); apiRef.current = api;
  const profile = profiles.find(item => item.id === profileId) || profiles[0] || DEFAULT_PROFILE;
  const tightAreas = fitWarnings(design, profile);
  const palette = colorProfile?.favorites?.length ? colorProfile.favorites : colorProfile?.colors?.slice(0, 8) || [];
  const onCanvasError = useCallback((text: string) => setError(text), []);
  const onStats = useCallback((count: number) => setTriangles(count), []);
  const registerExport = useCallback((exporter: (() => void) | null) => { exportAction.current = exporter; }, []);

  useEffect(() => { if (!profiles.some(item => item.id === profileId)) setProfileId(profiles[0]?.id || ''); }, [profiles, profileId]);
  useEffect(() => { setDesign({ ...DEFAULT_DESIGN, ...activeDesign }); setDesignId(activeDesign?.id || ''); }, [activeDesign]);
  useEffect(() => { const saved = sessionStorage.getItem('silai-avatar-height'); if (saved) setHeight(saved); }, []);
  useEffect(() => { sessionStorage.setItem('silai-avatar-height', height); }, [height]);
  useEffect(() => {
    if (!token) { setPhotos([]); setPhotoId(''); setPhotoUrl(''); return; }
    let alive = true;
    apiRef.current('/beauty/photos').then((items: Item[]) => { if (alive) setPhotos(items.slice().reverse()); }).catch(() => undefined);
    return () => { alive = false; };
  }, [token]);
  useEffect(() => () => { if (sourceUrl.current) URL.revokeObjectURL(sourceUrl.current); }, []);

  async function applyPhoto(record: Item) {
    setBusy(true); setError(''); setStatus('Detecting your face in this browser…');
    try {
      const blob = await apiRef.current(`/beauty/photos/${record.id}/image`, 'GET', undefined, true) as Blob;
      const { image, url } = await imageFromBlob(blob);
      if (sourceUrl.current) URL.revokeObjectURL(sourceUrl.current); sourceUrl.current = url;
      const cropped = await cropFace(image); setPhotoUrl(cropped.dataUrl); setPhotoId(record.id);
      setStatus(cropped.detected ? 'Face mapped onto your 3D mannequin. Only the face crop is used; body proportions come from your measurements.' : 'Face detection was unavailable, so a centered crop is shown. A closer, front-facing portrait will give a better result.');
    } catch (cause) { setError(message(cause)); setStatus('Choose another clear, front-facing portrait.'); }
    finally { setBusy(false); }
  }

  async function upload(file?: File) {
    if (!file) return;
    if (!token) { onAuth(); return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) { setError('Choose a JPEG, PNG or WebP portrait under 10 MB.'); return; }
    setBusy(true); setError('');
    try {
      const form = new FormData(); form.append('file', file);
      const saved = await apiRef.current('/beauty/photos', 'POST', form);
      setPhotos(current => [saved, ...current]); await applyPhoto(saved);
    } catch (cause) { setError(message(cause)); setBusy(false); }
  }

  function chooseDesign(id: string) {
    setDesignId(id);
    if (!id) { setDesign({ ...DEFAULT_DESIGN, ...activeDesign }); return; }
    const selected = designs.find(item => item.id === id); if (selected) setDesign({ ...DEFAULT_DESIGN, ...selected });
  }

  function download() {
    if (!exportAction.current) { setError('The 3D model is still loading. Try again in a moment.'); return; }
    setExporting(true); setError(''); exportAction.current(); setStatus('Your GLB download includes the current avatar, outfit geometry, colors and face texture.'); setTimeout(() => setExporting(false), 700);
  }

  const canvas = <AvatarCanvas design={design} profile={profile} height={clamp(Number(height) || 165, 80, 230)} bodyTone={bodyTone} photoUrl={photoUrl} withGarment={withGarment} view={view} autoRotate={autoRotate} onError={onCanvasError} onStats={onStats} registerExport={registerExport}/>;
  const webglFallback = error.includes('WebGL') && <div className="avatar-webgl-fallback" role="alert"><Mascot variant="avatar"/><strong>3D preview unavailable</strong><p>This browser could not start WebGL. Try a current browser with hardware acceleration enabled.</p></div>;

  if (!token) return <section className="fitting-room view">
    <div className="page-heading"><div><div className="eyebrow">3D FITTING ROOM</div><h1>Your look, <em>in every angle.</em></h1><p>Explore a fashion mannequin shaped by your measurements, dressed in your designs.</p></div><span className="pill"><Box size={15}/> Interactive 3D</span></div>
    <div className="fitting-grid"><section className="avatar-stage">{canvas}{webglFallback}<div className="avatar-stage-note"><Rotate3D size={16}/> Drag to rotate · Scroll to zoom</div></section><aside className="fitting-signin panel"><Mascot variant="avatar"/><div className="eyebrow">MAKE IT YOURS</div><h2>A fitting room with your photo and proportions.</h2><p>Sign in to use private photos, saved SilaiID measurements and your garment collection. The basic avatar above is a generic preview.</p><button className="primary full" onClick={onAuth}><LockKeyhole size={17}/> Sign in to create my avatar</button><p className="small-text">Stylized visualization only—not a body scan, size recommendation or fitting guarantee.</p></aside></div>
  </section>;

  return <section className="fitting-room view">
    <div className="page-heading"><div><div className="eyebrow">3D FITTING ROOM</div><h1>Your look, <em>in every angle.</em></h1><p>Your measurements, your silhouette. Explore your designs on a sculpted fashion mannequin.</p></div><span className="pill"><ShieldCheck size={14}/> Private photo storage</span></div>
    <div className="fitting-truth"><Info size={18}/><p><strong>A mannequin shaped by your measurements.</strong> Your photo supplies the face texture. Bust, waist, hip and shoulder measurements shape the model. Anatomy and fabric drape are estimated; this is a visual preview, not a fit guarantee.</p></div>
    <div className="fitting-grid">
      <section className="avatar-stage">
        <div className="avatar-stage-top"><span className="preview-label"><span>{design.name || 'Your avatar'}</span><span>3D preview</span></span><span className="model-stat">{triangles ? (profiles.length ? 'Your measurements' : 'Sample proportions') : 'Preparing preview…'}</span></div>
        {canvas}{webglFallback}
        <div className="avatar-stage-note"><Rotate3D size={16}/> Drag to rotate · Scroll or pinch to zoom</div>
        <div className="avatar-view-controls" role="group" aria-label="Avatar view">{(['front', 'side', 'back'] as View[]).map(item => <button key={item} aria-pressed={view === item} onClick={() => { setView(item); setAutoRotate(false); }}>{item}</button>)}<button aria-pressed={autoRotate} onClick={() => setAutoRotate(current => !current)}><RotateCcw size={14}/> Auto-spin</button></div>
        <div className="avatar-actions"><button className="secondary" aria-pressed={withGarment} onClick={() => setWithGarment(current => !current)}><Shirt size={16}/> {withGarment ? 'Hide outfit' : 'Show outfit'}</button><button className="primary" disabled={exporting} onClick={download}><Download size={17}/> {exporting ? 'Preparing GLB…' : 'Download 3D model'}</button></div>
      </section>
      <aside className="fitting-controls">
        <section className="fitting-control"><div className="control-title"><span>01</span><div><h2>Add your photo</h2><p>Use a clear, front-facing portrait in even light.</p></div></div>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event => { void upload(event.target.files?.[0]); event.target.value = ''; }}/>
          <button className="secondary full" disabled={busy} onClick={() => input.current?.click()}>{busy ? <LoaderCircle className="spinning" size={17}/> : <Upload size={17}/>} {photoUrl ? 'Change portrait' : 'Upload portrait'}</button>
          {!!photos.length && <div className="avatar-photo-list" role="group" aria-label="Saved private portraits">{photos.slice(0, 6).map(item => <button key={item.id} className={photoId === item.id ? 'chosen' : ''} onClick={() => void applyPhoto(item)}>{item.name || `Portrait ${item.id.slice(0, 4)}`}<Check size={13}/></button>)}</div>}
          <button className="text-button" onClick={() => { setPhotoUrl(''); setPhotoId(''); setStatus('Sculpted mannequin face restored. Your private photo was not deleted.'); }}><ImageIcon size={14}/> Use sculpted mannequin face instead</button>
        </section>
        <section className="fitting-control"><div className="control-title"><span>02</span><div><h2>Set your proportions</h2><p>Choose a saved SilaiID measurement version.</p></div></div>
          {profiles.length ? <><label>Measurement version<select value={profile.id} onChange={event => setProfileId(event.target.value)}>{profiles.map(item => <option key={item.id} value={item.id}>{item.name} · v{item.version}</option>)}</select></label><label>Height (cm)<input type="number" min="80" max="230" step="any" value={height} onChange={event => setHeight(event.target.value)}/></label></> : <div className="info"><p>No saved measurements yet. A generic body shape is shown.</p><button className="text-button" onClick={onOpenProfile}>Create my SilaiID</button></div>}
          <dl className="avatar-measurements" aria-label="Model measurements">{(['bust', 'waist', 'hip', 'shoulder'] as const).map(key => <div key={key}><dt>{key}</dt><dd>{Math.round(resolveMeasurements(profile, Number(height))[key] * 1000) / 10}<span> cm</span></dd></div>)}</dl>
          <label>Mannequin finish<select value={bodyTone} onChange={event => setBodyTone(event.target.value)}>{BODY_TONES.map((tone, index) => <option key={tone} value={tone}>{index === 0 ? 'Porcelain' : `Skin tone ${index}`}</option>)}</select></label><div className="tone-swatches">{BODY_TONES.map((tone, index) => <button key={tone} aria-label={`Use mannequin finish ${index + 1}`} aria-pressed={bodyTone === tone} style={{ background: tone }} onClick={() => setBodyTone(tone)}>{bodyTone === tone && <Check size={14}/>}</button>)}</div>
        </section>
        <section className="fitting-control"><div className="control-title"><span>03</span><div><h2>Dress your avatar</h2><p>Preview a saved garment or your current draft.</p></div></div>
          <label>Outfit<select value={designId} onChange={event => chooseDesign(event.target.value)}><option value="">Current design draft</option>{designs.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          {!!tightAreas.length && <p className="info" role="status">The saved outfit is smaller than your {tightAreas.join(', ')} measurements. The preview maintains body clearance; review the finished dimensions with your tailor.</p>}
          <div className="outfit-facts"><span>{design.garment || 'Kameez'}</span><span>{design.silhouette || 'A-line'}</span><span>{design.sleeves || 'Three-quarter'} sleeves</span></div>
          {designId && <button className="text-button" onClick={() => onOpenDesign(designId)}>Edit this design in Design Studio</button>}
          <label>Preview color<input type="color" aria-label="3D garment preview color" value={color(design.color)} onChange={event => setDesign(current => ({ ...current, color: event.target.value }))}/></label>
          <div className="avatar-shades" role="group" aria-label="Preferred garment shades">{(palette.length ? palette : FALLBACK_COLORS).map((item: Item | string) => { const hex = typeof item === 'string' ? item : item.hex; const name = typeof item === 'string' ? item : item.name; return <button key={hex} title={`${name} ${hex}`} aria-label={`Preview ${name}`} aria-pressed={design.color === hex} style={{ background: hex }} onClick={() => setDesign(current => ({ ...current, color: hex }))}>{design.color === hex && <Check size={15}/>}</button>; })}</div>
          <p className="small-text">Color changes here are previews. Save the design in Design Studio to keep them.</p><button className="text-button" onClick={onColorStudio}><Palette size={14}/> Compare shades on my selfie</button>
        </section>
        {status && <p className="beauty-status" role="status">{status}</p>}{error && <p className="beauty-error" role="alert">{error}</p>}
      </aside>
    </div>
    <section className="photo-tryon-callout"><Mascot variant="bird"/><div><div className="eyebrow">WANT A PHOTO REALISTIC RESULT?</div><h2>Try the original garment on your photo.</h2><p>The separate local Photo Try-On lab uses real inference when its offline worker is configured. It accepts the original inspiration image, not this stylized 3D outfit.</p></div><button className="secondary" onClick={onTryOn}>Open Photo Try-On</button></section>
  </section>;
}
