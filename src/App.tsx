import { Suspense, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, House as Home_, Menu, Moon, Search, Star as StarIcon, Sun, Upload } from 'lucide-react';
import { APP_NAME, categories, search, toolById, toolForFiles, tools, toolsIn } from './tools/registry';
import type { CategoryId, Tool } from './tools/types';
import { CalcRunner, TransformRunner, UnitRunner } from './components/Runners';
import FileDrop from './components/FileDrop';
import ErrorBoundary from './components/ErrorBoundary';
import { Chip, catIcon, tint, toolIcon } from './components/icons';
import { FAVS, RECENT, pushRecent, toggleFav, useList } from './lib/store';
import { setPendingFiles } from './lib/util';

const POPULAR = ['image-compressor', 'merge-pdf', 'image-converter', 'json-formatter', 'password-generator', 'qr-code-generator', 'word-counter', 'color-picker'];
const pick = (ids: string[]) => ids.map((id) => toolById.get(id)).filter(Boolean) as Tool[];

function Star({ id }: { id: string }) {
  const on = useList(FAVS).includes(id);
  return (
    <button className={`star${on ? ' on' : ''}`} aria-pressed={on} aria-label={on ? 'Remove from favourites' : 'Add to favourites'} onClick={() => toggleFav(id)}>
      <StarIcon size={18} />
    </button>
  );
}

function Cards({ items, compact }: { items: Tool[]; compact?: boolean }) {
  return (
    <div className={`grid${compact ? ' small' : ''}`}>
      {items.map((t) => (
        <div className="card" key={t.id} style={tint(t.category)}>
          <Chip icon={toolIcon(t)} size={compact ? 'sm' : ''} />
          <Link to={`/t/${t.id}`} title={t.desc}><strong>{t.name}</strong>{!compact && <span>{t.desc}</span>}</Link>
          {!compact && <Star id={t.id} />}
        </div>
      ))}
    </div>
  );
}

function Palette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const nav = useNavigate();
  const hits = useMemo(() => (q.trim() ? search(q, 10) : pick(POPULAR)), [q]);
  const go = (t?: Tool) => { if (t) { nav(`/t/${t.id}`); onClose(); } };
  return (
    <div className="scrim" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-label="Search tools" onMouseDown={(e) => e.stopPropagation()}>
        <input autoFocus value={q} placeholder={`Search ${tools.length} tools`} onChange={(e) => { setQ(e.target.value); setAt(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setAt((a) => Math.min(a + 1, hits.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setAt((a) => Math.max(a - 1, 0)); }
            if (e.key === 'Enter') go(hits[at]);
          }} />
        <ul>
          {hits.map((t, i) => (
            <li key={t.id} className={i === at ? 'at' : undefined} style={tint(t.category)} onMouseEnter={() => setAt(i)} onClick={() => go(t)}>
              <Chip icon={toolIcon(t)} size="sm" /><strong>{t.name}</strong><em>{t.category}</em>
            </li>
          ))}
          {!hits.length && <li className="none">Nothing matches "{q}"</li>}
        </ul>
      </div>
    </div>
  );
}

function Home() {
  const nav = useNavigate();
  const favs = pick(useList(FAVS));
  const recent = pick(useList(RECENT));
  return (
    <>
      <section className="hero">
        <div>
          <h1>Every tool you need, <em>on your device.</em></h1>
          <p className="lede">{tools.length} free tools. No account, no upload.</p>
        </div>
        <FileDrop multiple noPending icon={<Upload size={30} />} label="Drop any file" onFiles={(f) => { setPendingFiles(f); nav(`/t/${toolForFiles(f)}`); }} />
      </section>


      {favs.length > 0 && <section className="sec"><h2>Favourites</h2><Cards items={favs} compact /></section>}
      {recent.length > 0 && <section className="sec"><h2>Recently used</h2><Cards items={recent.slice(0, 4)} compact /></section>}

      <section className="sec"><h2>Popular</h2><Cards items={pick(POPULAR)} compact /></section>

      {categories.map((c) => {
        const items = toolsIn(c.id);
        return (
          <section className="sec" key={c.id} id={c.id} style={tint(c.id)}>
            <div className="sechead">
              <Chip icon={catIcon[c.id]} size="sm" />
              <h2>{c.name}</h2>
              <span>{items.length}</span>
              {items.length > 6 && <Link to={'/c/' + c.id}>View all <ArrowRight size={15} /></Link>}
            </div>
            <Cards items={items.slice(0, 6)} />
          </section>
        );
      })}
    </>
  );
}

function Category() {
  const { id } = useParams();
  const cat = categories.find((c) => c.id === id);
  if (!cat) return <Missing />;
  const items = toolsIn(cat.id as CategoryId);
  return (
    <section className="page" style={tint(cat.id)}>
      <p className="crumbs"><Link to="/">Home</Link> / {cat.name}</p>
      <div className="head"><Chip icon={catIcon[cat.id]} size="lg" /><div><h1>{cat.name}</h1><p>{cat.blurb}</p></div></div>
      <Cards items={items} />
    </section>
  );
}

function ToolPage() {
  const { id } = useParams();
  const tool = id ? toolById.get(id) : undefined;
  useEffect(() => {
    if (tool) { pushRecent(tool.id); document.title = `${tool.name} · ${APP_NAME}`; }
    return () => { document.title = APP_NAME; };
  }, [tool]);
  if (!tool) return <Missing />;
  const cat = categories.find((c) => c.id === tool.category)!;
  const related = toolsIn(tool.category).filter((t) => t.id !== tool.id).slice(0, 4);
  return (
    <section className="page tool" style={tint(tool.category)}>
      <p className="crumbs"><Link to="/">Home</Link> / <Link to={`/c/${cat.id}`}>{cat.name}</Link></p>
      <div className="head"><Chip icon={toolIcon(tool)} size="lg" /><div><h1>{tool.name}</h1><p>{tool.desc}</p></div><Star id={tool.id} /></div>
      <div className="panel" key={tool.id}>
        <ErrorBoundary label={tool.name}>
        <Suspense fallback={<p className="note">Loading tool...</p>}>
          {tool.kind === 'transform' ? <TransformRunner tool={tool} />
            : tool.kind === 'calc' ? <CalcRunner tool={tool} />
            : tool.kind === 'unit' ? <UnitRunner tool={tool} />
            : <tool.component {...tool.props} />}
        </Suspense>
        </ErrorBoundary>
      </div>
      {related.length > 0 && <section className="sec"><h2>More in {cat.name}</h2><Cards items={related} compact /></section>}
    </section>
  );
}

function Missing() {
  return <section className="page"><div className="head"><div><h1>Not found</h1><p>That page does not exist. <Link to="/">Back home</Link>.</p></div></div></section>;
}

function Shell() {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [pathname]);
  const [dark, setDark] = useState(() => localStorage.getItem('tr.theme') === 'dark');
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('tr.theme', dark ? 'dark' : 'light');
  }, [dark]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  return (
    <div className={`layout${menu ? ' menu-open' : ''}`}>
      <aside className="side">
        <Link to="/" className="mark">{APP_NAME}<i>.</i></Link>
        <nav aria-label="Categories">
          <NavLink to="/" end><Home_ size={18} /><span>Home</span></NavLink>
          <p>Categories</p>
          {categories.map((c) => {
            const I = catIcon[c.id];
            return <NavLink key={c.id} to={`/c/${c.id}`} style={tint(c.id)}><I size={18} /><span>{c.name}</span><em>{toolsIn(c.id).length}</em></NavLink>;
          })}
        </nav>
        <button className="theme" onClick={() => setDark((d) => !d)}>{dark ? <Sun size={18} /> : <Moon size={18} />}<span>{dark ? 'Light mode' : 'Dark mode'}</span></button>
      </aside>
      {menu && <div className="side-scrim" onClick={() => setMenu(false)} />}
      <div className="content">
        <header className="top">
          <button className="icon-btn menu-btn" onClick={() => setMenu(true)} aria-label="Open menu"><Menu size={18} /></button>
          <button className="find" onClick={() => setOpen(true)}><Search size={18} /><span>Search {tools.length} tools</span><kbd>Ctrl K</kbd></button>
        </header>
        <main>
          <ErrorBoundary label="This page" key={pathname}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/c/:id" element={<Category />} />
            <Route path="/t/:id" element={<ToolPage />} />
            <Route path="*" element={<Missing />} />
          </Routes>
          </ErrorBoundary>
        </main>
        <footer className="foot">Files are processed on this device and never uploaded.</footer>
      </div>
      {open && <Palette onClose={() => setOpen(false)} />}
    </div>
  );
}

export default function App() {
  // BASE_URL is "/" locally and "/<repo>/" on GitHub Pages, so links work in both places.
  return <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}><Shell /></BrowserRouter>;
}
