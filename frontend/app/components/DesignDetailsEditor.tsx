import { designDetails, detailOptions, detailLabels, detailLabel, dressPresets, type DetailKey } from '../lib/designDetails';
type Item = Record<string, any>;

export default function DesignDetailsEditor({ design, onChange }: { design: Item; onChange: (value: Item) => void }) {
  const details = designDetails(design);
  return <section className="design-details-editor" aria-label="Detailed dress construction">
    <h3>Shape, construction & print</h3><p className="small-text">These details change the illustration and 3D outfit. Use a starting style or refine the extracted details.</p>
    <div className="dress-presets">{dressPresets.map(preset => <button type="button" className="secondary" key={preset.name} onClick={() => onChange({ ...design, ...preset, print_colors: [...preset.print_colors], details: { ...preset.details } })}>{preset.name}</button>)}</div>
    <div className="form-pair">{(Object.keys(detailOptions) as DetailKey[]).map(key => <label key={key}>{detailLabels[key]}<select value={details[key]} onChange={e => onChange({ ...design, details: { ...details, [key]: e.target.value } })}>{detailOptions[key].map(value => <option key={value} value={value}>{detailLabel(value)}</option>)}</select></label>)}</div>
    <label>Visible skirt panels / tiers<input type="number" min="0" max="5" step="1" value={details.tiers} onChange={e => onChange({ ...design, details: { ...details, tiers: Math.max(0, Math.min(5, Math.floor(Number(e.target.value) || 0))) } })}/></label>
    <label>Visible construction notes<textarea maxLength={500} value={details.notes} onChange={e => onChange({ ...design, details: { ...details, notes: e.target.value } })}/></label>
    <div className="print-palette"><span>Print colors</span>{(design.print_colors || []).map((hex: string, index: number) => <label key={index}>Color {index + 1}<input aria-label={`Print color ${index + 1}`} type="color" value={hex} onChange={e => onChange({ ...design, print_colors: design.print_colors.map((value: string, i: number) => i === index ? e.target.value : value) })}/><button type="button" className="text-button" aria-label={`Remove print color ${index + 1}`} onClick={() => onChange({ ...design, print_colors: design.print_colors.filter((_: string, i: number) => i !== index) })}>Remove</button></label>)}</div>
    {(design.print_colors || []).length < 5 && <button type="button" className="text-button" onClick={() => onChange({ ...design, print_colors: [...(design.print_colors || []), '#e9c6a7'] })}>Add print color</button>}
  </section>;
}
