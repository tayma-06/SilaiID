import { useState } from 'react';
import { ArrowRight, Check, Redo2, Undo2 } from 'lucide-react';
import Garment from './Garment';
import { ConstructionEditor } from './DesignSpecification';

type Item = Record<string, any>;
type Props = {
  design: Item;
  onChange: (next: Item) => void;
  onReview: () => void;
  preview: string;
  palette: Item | null;
};

export const sampleColors = ['#731939', '#98a58a', '#d48a19', '#25345b', '#b95c53', '#775077'];
const colors = [...sampleColors, '#a6b7a5', '#cfaaa1', '#d7be85', '#8d9fb7', '#c3b3cc', '#e6dfd0', '#40584d', '#9b4943'];
const choices = [
  ['neckline', 'Neckline', ['Round', 'V-neck', 'Square', 'Boat', 'Collar']],
  ['sleeves', 'Sleeve length', ['Full', 'Three-quarter', 'Short', 'Sleeveless']],
  ['sleeve_style', 'Sleeve style', ['Unknown', 'Straight', 'Bell', 'Puff', 'Gathered', 'Other', 'Not visible']],
  ['decoration', 'Decoration', ['embroidery', 'lace', 'print', 'plain', 'other', 'unknown', 'not_visible']],
] as const;

// A visual edit only restores the field it changed. Names, notes and saved versions stay intact.
function previousValues(design: Item, patch: Item) {
  return Object.fromEntries(Object.keys(patch).map(field => [field, design[field]]));
}

export default function DesignEditor({ design, onChange, onReview, preview, palette }: Props) {
  const [past, setPast] = useState<Item[]>([]);
  const [future, setFuture] = useState<Item[]>([]);
  const [reference, setReference] = useState(false);

  function change(patch: Item) {
    setReference(false);
    if (Object.keys(patch).every(field => design[field] === patch[field])) return;
    setPast([...past.slice(-39), previousValues(design, patch)]);
    setFuture([]);
    onChange({ ...design, ...patch });
  }

  function move(undo: boolean) {
    const from = undo ? past : future;
    const to = undo ? future : past;
    const patch = from.at(-1);
    if (!patch) return;
    (undo ? setPast : setFuture)(from.slice(0, -1));
    (undo ? setFuture : setPast)([...to, previousValues(design, patch)]);
    setReference(false);
    onChange({ ...design, ...patch });
  }

  function applyColor(color: Item) {
    if (color.hex !== design.color && window.confirm('Replace the current garment color with ' + (color.name || color.hex) + '?')) {
      change({ color: color.hex });
    }
  }

  return (
    <div className="studio-grid">
      <section className="preview-panel" aria-label="Garment preview">
        <div className="preview-label">
          <span>{reference ? 'Inspiration' : 'Live sketch'}</span>
          {preview && <button className="text-button" onClick={() => setReference(!reference)}>
            {reference ? 'View sketch' : 'View original inspiration'}
          </button>}
          <div className="edit-history">
            <button title="Undo style change" aria-label="Undo style change" disabled={!past.length} onClick={() => move(true)}><Undo2 size={17}/></button>
            <button title="Redo style change" aria-label="Redo style change" disabled={!future.length} onClick={() => move(false)}><Redo2 size={17}/></button>
          </div>
        </div>
        {reference && preview ? <img className="reference" src={preview} alt="Uploaded garment inspiration"/> : <Garment design={design}/>}
        <div className="preview-footer">
          <span style={{background:design.color}}/>{design.color.toUpperCase()}<small>Illustrative preview · front view</small>
        </div>
      </section>
      <section className="editor panel">
        <label>Design name
          <input maxLength={100} value={design.name} onChange={e => onChange({...design, name: e.target.value})}/>
        </label>
        <div className="form-pair">
          <label>Garment
            <select value={design.garment} onChange={e => change({garment: e.target.value})}>
              <option>Kameez</option><option>Kurti</option><option>Dress</option><option>Top</option><option>Other</option>
            </select>
          </label>
          <label>Silhouette
            <select value={design.silhouette} onChange={e => change({silhouette: e.target.value})}>
              <option>Straight</option><option>A-line</option><option>Flared</option>
            </select>
          </label>
        </div>
        <fieldset className="choices palette-choices">
          <legend>Color palette</legend>
          <div className="swatches">
            {colors.map(c => <button key={c} aria-label={'Choose '+c} aria-pressed={design.color===c}
              style={{background:c}} className={design.color===c?'chosen':''} onClick={() => change({color:c})}>
              {design.color===c && <Check size={17}/>}
            </button>)}
            <input aria-label="Custom color" type="color" value={design.color} onChange={e => change({color:e.target.value})}/>
          </div>
        </fieldset>
        {!!palette?.colors?.length && <div className="design-palette-colors">
          <span>Your palette · {palette.subtype}</span>
          <div>{palette.colors.slice(0,8).map((color: Item) =>
            <button key={color.hex} title={color.name+' '+color.hex} aria-label={'Use palette color '+color.name}
              style={{background:color.hex}} className={design.color===color.hex?'chosen':''} onClick={() => applyColor(color)}>
              {design.color===color.hex && <Check size={14}/>}
            </button>)}
          </div>
          <button className="text-button" onClick={() => applyColor(palette.favorites?.[0]||palette.colors[0])}>Use my color palette</button>
        </div>}
        {choices.map(([field,title,options]) => (
          <fieldset key={field} className="choices">
            <legend>{title}</legend>
            <div>{options.map(value => {
              const list = design.decoration || [];
              const multi = field === 'decoration';
              const selected = multi ? list.includes(value) : design[field] === value;
              const toggle = () => change({ [field]: !multi ? value : selected
                ? list.filter((item:string) => item !== value) : [...list,value] });
              return <button type="button" key={value} aria-pressed={selected} className={selected ? 'chosen' : ''} onClick={toggle}>
                {value.replaceAll('_',' ')}
              </button>;
            })}</div>
          </fieldset>
        ))}
        <div className="form-pair">
          <label>Fabric preference
            <input value={design.fabric} maxLength={100} onChange={e => onChange({...design, fabric:e.target.value})}/>
          </label>
          <label>Surface detail
            <select value={design.pattern} onChange={e => change({pattern:e.target.value})}>
              {['Plain','Floral','Geometric','Striped','Embroidery'].map(v => <option key={v}>{v}</option>)}
            </select>
          </label>
        </div>
        <ConstructionEditor design={design} onChange={onChange}/>
        <label>A note for your tailor
          <textarea maxLength={2000} placeholder="Neckline depth, extra room, finishing touches…" value={design.notes}
            onChange={e => onChange({...design,notes:e.target.value})}/>
        </label>
        <button className="primary full" onClick={onReview}>Review my design <ArrowRight size={17}/></button>
      </section>
    </div>
  );
}
