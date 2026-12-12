import { useEffect, useState } from 'react';
import {
  ArrowRight, Bookmark, ChevronRight, Heart, History, Images, LayoutGrid,
  LogOut, Menu, Palette, PanelLeft, Ruler, Scissors, Search, Shirt, Sparkles, UserRound, Layers,
} from 'lucide-react';
import AtelierDialog from './AtelierDialog';

type Item = Record<string, any>;
type Props = {
  view: string;
  nav: (view: string) => void;
  designs: Item[];
  onOpen: (design: Item) => void;
  onAccount: () => void;
  onLogout: () => void;
  name: string;
  signedIn: boolean;
  tryOn: boolean;
  profileCount: number;
  savedCount: number;
  collapsed: boolean;
  onCollapse: () => void;
};

export const studios = [
  { id: 'studio', name: 'Design Studio', icon: Scissors, keywords: 'inspiration upload customize garment design' },
  { id: 'beauty', name: 'Beauty Studio', icon: Sparkles, keywords: 'makeup lipstick blush' },
  { id: 'color', name: 'Personal Color', icon: Palette, keywords: 'palette shades drape' },
  { id: 'look', name: 'Complete My Look', icon: Layers, keywords: 'outfit accessories styling' },
];

export function Wordmark() {
  return (
    <span className="wordmark" aria-label="silaiD">
      <svg width="40" height="44" viewBox="0 0 48 50" fill="none" aria-hidden="true">
        <g stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 33c-3-12 10-16 17-9s9 18 1 21c-7 2-11-6-7-12C20 24 33 29 41 17c4-6 5-16-2-14-5 2-4 9 1 9 3 0 6-3 6-3"/>
          <path d="M10 40 29 9c3-5 7-3 4 2L10 40Z" fill="var(--accent)"/>
          <path d="m31 10-3 4" stroke="#fff" strokeWidth="1.1"/>
          <path d="M31 11c-5-4-14-6-17 0s2 11 10 8c7-3 10-8 15-8M27 32c5-2 14-1 14 5s-7 7-10 2"/>
        </g>
      </svg>
      <span>silai<i>D</i></span>
    </span>
  );
}

export default function AtelierNavigation({
  view, nav, designs, onOpen, onAccount, onLogout, name, signedIn, tryOn, profileCount,
  savedCount, collapsed, onCollapse,
}: Props) {
  const [panel, setPanel] = useState<'nav' | 'search' | null>(null);
  const [query, setQuery] = useState('');
  const groups = [
    { label: '', links: [
      { id: 'home', name: 'My workspace', icon: LayoutGrid, keywords: 'home atelier' },
      { id: 'ideas', name: 'Inspiration', icon: Images, keywords: 'gallery saved hearts favorites templates' },
    ] },
    { label: 'Studios', links: [
      ...studios,
      ...(tryOn ? [{ id: 'tryon', name: 'Virtual Try-On', icon: Shirt, keywords: 'research' }] : []),
    ] },
    { label: 'My library', links: [
      { id: 'designs', name: 'My designs', icon: Bookmark, keywords: 'saved drafts tailoring card PDF' },
      { id: 'profile', name: 'My SilaiID', icon: Ruler, keywords: 'measurements profile fit size avatar' },
      { id: 'history', name: 'Fit history', icon: History, keywords: 'feedback notes' },
    ] },
  ];
  const pages = groups.flatMap(group => group.links);
  const page = pages.find(item => item.id === view);
  const go = (destination: string) => {
    setPanel(null);
    nav(destination);
  };

  useEffect(() => {
    function search(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return;
      event.preventDefault();
      setQuery('');
      setPanel('search');
    }
    window.addEventListener('keydown', search);
    return () => window.removeEventListener('keydown', search);
  }, []);

  const menu = (
    <>
      <button className="brand-home" aria-label="silaiD home" onClick={() => go('home')}><Wordmark/></button>
      <nav aria-label="Atelier">
        {groups.map(({ label, links }) => (
          <div key={label} className="nav-group">
            {label && <div className="nav-caption">{label}</div>}
            {links.map(({ id, name: title, icon: Icon }) => (
              <button
                key={id}
                onClick={() => go(id)}
                aria-current={view === id || (id === 'ideas' && view === 'saved') ? 'page' : undefined}
                title={title}
                aria-label={title}
                className="nav-item"
              >
                <Icon size={19}/><span>{title}</span>
                {id === 'designs' && designs.length > 0 && <small>{designs.length}</small>}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="nav-end">
        <button className="fit-prompt" onClick={() => go('profile')} aria-label="Open measurements">
          <Ruler size={24}/>
          <strong>{profileCount ? 'Your fit is saved' : 'Make it your fit'}</strong>
          <span>{profileCount ? 'Review your measurements or save a new version.' : 'Save your measurements once for every design.'}</span>
          <b>{profileCount ? 'View SilaiID' : 'Set up SilaiID'} <ArrowRight size={15}/></b>
        </button>
        {signedIn && <button className="nav-item signout" onClick={() => { setPanel(null); onLogout(); }} aria-label="Sign out" title="Sign out">
          <LogOut size={18}/><span>Sign out</span><small>Private workspace</small>
        </button>}
      </div>
    </>
  );

  const needle = query.trim().toLowerCase();
  const results = [
    ...pages.map(item => ({
      label: item.name, key: item.id, icon: item.icon, terms: item.keywords, select: () => go(item.id),
    })),
    ...designs.map(item => ({
      label: String(item.name), key: item.id, icon: Shirt, terms: [item.garment, item.fabric, item.pattern].join(' '),
      select: () => { setPanel(null); onOpen(item); },
    })),
  ].filter(item => (item.label + ' ' + item.terms).toLowerCase().includes(needle));

  return (
    <>
      <aside className="atelier-sidebar">{menu}</aside>
      <header className="atelier-bar">
        <button className="rail-toggle" onClick={onCollapse} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}><PanelLeft size={20}/></button>
        <button className="menu-toggle" onClick={() => setPanel('nav')} aria-label="Open navigation"><Menu size={23}/></button>
        {view === 'home' && <span className="mobile-brand"><Wordmark/></span>}
        <strong className="view-name">{view === 'saved' ? 'Saved ideas' : page?.name}</strong>
        <button className="quick-search" onClick={() => { setQuery(''); setPanel('search'); }} aria-label="Search workspace">
          <Search size={17}/><span>Search workspace</span><kbd>Ctrl K</kbd>
        </button>
        <button className="saved-ideas" onClick={() => go('saved')} aria-label="Saved ideas" title="Saved ideas">
          <Heart size={21} fill={view === 'saved' ? 'currentColor' : 'none'}/>{savedCount > 0 && <i/>}
        </button>
        <button className="header-avatar" onClick={onAccount} aria-label={signedIn ? 'Open my profile' : 'Sign in'}>
          <span>{name ? name[0].toUpperCase() : <UserRound size={17}/>}</span>
          <b>{signedIn ? name : 'Sign in'}</b>
        </button>
      </header>
      {panel === 'nav' &&
        <AtelierDialog title="navigation" className="drawer" onClose={() => setPanel(null)}>
          {menu}
        </AtelierDialog>}
      {panel === 'search' &&
        <AtelierDialog title="search" className="search-dialog" onClose={() => setPanel(null)}>
          <h2>Search workspace</h2>
          <form onSubmit={e => { e.preventDefault(); results[0]?.select(); }}>
            <Search size={19}/>
            <input data-initial-focus
              aria-label="Search pages and designs" placeholder="Find a studio, page or design"
              value={query} onChange={e => setQuery(e.target.value)}/>
          </form>
          <div className="search-results">
            {results.map(({ label, key, icon: Icon, select }) => (
              <button key={key} onClick={select}><Icon size={18}/>{label}<ChevronRight size={17}/></button>
            ))}
            {!results.length && <p>No matches. Try “measurements” or a design name.</p>}
          </div>
        </AtelierDialog>}
    </>
  );
}
