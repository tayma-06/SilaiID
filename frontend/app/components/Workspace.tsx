import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Check, CirclePlay, Heart, Plus, Scissors, Sparkles } from 'lucide-react';
import AtelierDialog from './AtelierDialog';
import { studios } from './AtelierNavigation';
import Garment from './Garment';
import { sampleColors } from './DesignEditor';

const looks = [
  { id: 'sage', name: 'Sage Garden', garment: 'Kameez', neckline: 'Round', sleeves: 'Three-quarter',
    silhouette: 'A-line', pattern: 'Embroidery', fabric: 'Cotton silk', color: '#98a58a' },
  { id: 'marigold', name: 'Marigold Block Print', garment: 'Kurti', neckline: 'V-neck', sleeves: 'Three-quarter',
    silhouette: 'Straight', pattern: 'Geometric', fabric: 'Cotton', color: '#d48a19' },
  { id: 'indigo', name: 'Midnight Indigo', garment: 'Kameez', neckline: 'Square', sleeves: 'Full',
    silhouette: 'A-line', pattern: 'Embroidery', fabric: 'Silk', color: '#25345b' },
  { id: 'rose', name: 'Rose Bloom', garment: 'Kurti', neckline: 'Round', sleeves: 'Short',
    silhouette: 'Flared', pattern: 'Floral', fabric: 'Cotton', color: '#b95c53' },
  { id: 'mulberry', name: 'Mulberry Zari', garment: 'Kameez', neckline: 'V-neck', sleeves: 'Full',
    silhouette: 'A-line', pattern: 'Embroidery', fabric: 'Silk', color: '#731939' },
];
type Look = typeof looks[number];
const featured = looks[4];
const garmentFilters = ['All', ...Array.from(new Set(looks.map(look => look.garment)))];
const pinKey = 'silai-inspiration-favorites';

export function useSavedIdeas() {
  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => {
    try {
      const keys = JSON.parse(localStorage.getItem(pinKey) || '[]');
      if (Array.isArray(keys)) setSaved(looks.filter(look => keys.includes(look.id)).map(look => look.id));
    } catch { /* Browsers can disable storage. Keep the list available in memory. */ }
  }, []);
  function toggle(id: string) {
    const next = saved.includes(id) ? saved.filter(key => key !== id) : [...saved, id];
    setSaved(next);
    try { localStorage.setItem(pinKey, JSON.stringify(next)); } catch { /* In-memory only. */ }
  }
  return { saved, toggle };
}

type Props = ReturnType<typeof useSavedIdeas> & {
  view: string;
  nav: (page: string) => void;
  create: (starter?: Record<string, any>) => void;
  children?: ReactNode;
  hasDraft: boolean;
};

function SaveIdea({ look, saved, toggle }: Pick<Props, 'saved' | 'toggle'> & { look: Look }) {
  const active = saved.includes(look.id);
  return (
    <button className="save-idea" onClick={() => toggle(look.id)}
      aria-label={(active ? 'Remove ' : 'Save ') + look.name} aria-pressed={active}>
      <Heart size={17} fill={active ? 'currentColor' : 'none'}/>
    </button>
  );
}

function LookDetails({ look, detail, onClose, create, ...hearts }:
  Pick<Props, 'saved' | 'toggle' | 'create'> & { look: Look; detail: string; onClose: () => void }) {
  const [color, setColor] = useState(look.color);
  const [sketch, setSketch] = useState(false);
  const { id, ...fields } = look;
  const design = {
    ...fields, color, sleeve_style: 'Straight',
    decoration: [look.pattern === 'Embroidery' ? 'embroidery' : 'print'],
  };
  return (
    <AtelierDialog title={look.name} onClose={onClose} className="look-dialog">
      <div className="idea-preview">
        {sketch ? <Garment design={design}/> : <div className={'look-photo ' + id} role="img" aria-label={look.name + ' outfit'}/>}
        <div className="compare-idea">
          <button aria-pressed={!sketch} onClick={() => setSketch(false)}>Photo</button>
          <button aria-pressed={sketch} onClick={() => setSketch(true)}>Sketch</button>
        </div>
      </div>
      <div className="look-details">
        <div className="eyebrow">{look.garment} · {look.fabric}</div>
        <h2>{look.name}</h2>
        <dl>
          {[
            ['Neckline', look.neckline], ['Sleeves', look.sleeves],
            ['Silhouette', look.silhouette], ['Surface', look.pattern],
          ].map(([name, value]) =>
            <div key={name} className={detail === name ? 'focus-detail' : ''}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
        <div className="try-colors">Try a color on the sketch</div>
        <div className="swatches">
          {sampleColors.map(c => <button key={c} aria-label={'Preview ' + c} aria-pressed={color === c}
            className={color === c ? 'chosen' : ''} style={{ backgroundColor: c }}
            onClick={() => { setColor(c); setSketch(true); }}>
            {color === c && <Check size={15}/>}
          </button>)}
        </div>
        <div className="detail-actions">
          <button className="primary" onClick={() => create(design)}>Customize this look <ArrowRight size={17}/></button>
          <SaveIdea {...hearts} look={look}/>
        </div>
      </div>
    </AtelierDialog>
  );
}

function Tour({ onClose, create }: { onClose: () => void; create: Props['create'] }) {
  const [index, setIndex] = useState(0);
  const steps = [
    ['Choose an inspiration', 'Pick an outfit from the gallery, start from scratch, or sign in to upload your own photo.'],
    ['Make it yours', 'Change the neckline, sleeves, cut and color. The sketch updates as you go. Add a note for details only your tailor can finish.'],
    ['Take it to your tailor', 'Sign in, add your measurements to My SilaiID and confirm the design. Download a PDF with the exact choices you approved.'],
  ];
  return (
    <AtelierDialog title="How it works" className="studio-tour" onClose={onClose}>
      <div className="tour-art">
        {index === 0 ? <div className="look-photo sage"/> : index === 1 ? <Garment design={featured}/> :
          <div className="sample-card"><Scissors size={20}/><strong>Mulberry Zari</strong><Garment design={featured} small/><span>Kameez · V-neck · Silk</span></div>}
      </div>
      <section>
        <div className="eyebrow">Step {index + 1} of {steps.length}</div>
        <h2>{steps[index][0]}</h2><p>{steps[index][1]}</p>
        <div className="tour-actions">
          {index > 0 && <button className="text-button" onClick={() => setIndex(index - 1)}>Back</button>}
          <button className="primary" onClick={() => index === 2 ? create() : setIndex(index + 1)}>
            {index === 2 ? 'Create a design' : 'Next'} <ArrowRight size={16}/>
          </button>
        </div>
      </section>
    </AtelierDialog>
  );
}

export default function Workspace({ view, nav, create, hasDraft, children, ...hearts }: Props) {
  const [selected, setSelected] = useState<Look | null>(null);
  const [detail, setDetail] = useState('');
  const [tour, setTour] = useState(false);
  const [filter, setFilter] = useState('All');
  const home = view === 'home';
  const favorites = view === 'saved';
  const visible = home ? looks.slice(0, 4) : looks.filter(look =>
    favorites ? hearts.saved.includes(look.id) : filter === 'All' || filter === look.garment);
  const show = (look: Look, field = '') => { setSelected(look); setDetail(field); };

  return (
    <div className="workspace">
      {home && <>
        <section className="campaign" aria-label="Featured design">
          <div className="campaign-photo">
            <img src="/atelier/hero.webp" alt="Mulberry kameez with gold floral embroidery" fetchPriority="high" width="2057" height="765"/>
            {['Neckline', 'Sleeves'].map(field => (
              <button className={'detail-pin pin-' + field} key={field} onClick={() => show(featured, field)}
                aria-label={'Explore ' + field.toLowerCase()}>
                <span><Plus size={15} strokeWidth={2.3}/></span>
                <b>{field === 'Neckline' ? 'Embroidered V-neck' : 'Full sleeves'}</b>
              </button>
            ))}
          </div>
          <div className="campaign-copy">
            <div className="eyebrow"><Sparkles size={15}/> Your personal atelier</div>
            <h1>Your style,<br/><em>made to measure.</em></h1>
            <p>Turn your inspiration into a custom outfit, from the first sketch to a card for your tailor.</p>
            <div className="campaign-actions">
              <button className="primary" onClick={() => create()}><Plus size={18}/>Create a design</button>
              <button className="guide-link" onClick={() => setTour(true)}><CirclePlay size={19}/>How it works</button>
            </div>
          </div>
          <button className="view-look" onClick={() => show(featured)}>View look <ArrowUpRight size={15}/></button>
        </section>

        <section className="dashboard-section">
          <div className="row-title">
            <h2>Explore studios</h2>
            {hasDraft && <button onClick={() => nav('studio')}>Resume draft <ArrowRight size={16}/></button>}
          </div>
          <div className="studio-shortcuts">
            {studios.map(({ id, name, icon: Icon }) => (
              <button key={id} className={'studio-shortcut to-' + id} onClick={() => nav(id)} aria-label={'Open ' + name}>
                <span className="shortcut-art"/>
                <Icon className="studio-glyph" size={22}/>
                <strong>{name}</strong>
                <ArrowRight size={20} className="studio-arrow"/>
              </button>
            ))}
          </div>
        </section>
        {children}
      </>}

      <section className={home ? 'dashboard-section' : 'inspiration-library'}>
        {home ? (
          <div className="row-title">
            <h2>Design inspiration</h2>
            <button onClick={() => nav('ideas')}>View all <ArrowRight size={16}/></button>
          </div>
        ) : (
          <>
            <div className="page-heading">
              <div>
                <h1>{favorites ? 'Saved ideas' : 'Design inspiration'}</h1>
                <p>{favorites ? 'Your favorite inspirations on this browser.' : 'Choose an outfit to see its details and try your own colors.'}</p>
              </div>
              <button className="secondary" onClick={() => nav(favorites ? 'ideas' : 'saved')}>
                <Heart size={16}/>{favorites ? 'Explore all ideas' : 'Saved ideas (' + hearts.saved.length + ')'}
              </button>
            </div>
            {!favorites && <div className="tabs">
              {garmentFilters.map(category =>
                <button key={category} className={category === filter ? 'selected' : ''}
                  aria-pressed={category === filter} onClick={() => setFilter(category)}>{category}</button>)}
            </div>}
          </>
        )}
        <div className="idea-grid">
          {visible.map(look => (
            <article key={look.id} className="idea-card">
              <button className="open-idea" onClick={() => show(look)}>
                <div className="photo-frame"><div className={'look-photo ' + look.id}/></div>
                <strong>{look.name}<ArrowUpRight size={16}/></strong>
                <span>{look.fabric} · {look.garment}</span>
              </button>
              <SaveIdea look={look} {...hearts}/>
            </article>
          ))}
        </div>
        {!visible.length && <div className="empty-ideas">
          <Heart/><h2>Save a look for later</h2><p>Tap the heart on any outfit to keep it here.</p>
          <button className="primary" onClick={() => nav('ideas')}>Browse inspiration <ArrowRight size={17}/></button>
        </div>}
      </section>
      {selected && <LookDetails {...hearts} create={create} look={selected} detail={detail} onClose={() => setSelected(null)}/>}
      {tour && <Tour create={create} onClose={() => setTour(false)}/>}
    </div>
  );
}
