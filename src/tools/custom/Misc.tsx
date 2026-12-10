import { useEffect, useMemo, useRef, useState } from 'react';
import FileDrop from '../../components/FileDrop';
import { UnitRunner } from '../../components/Runners';
import { parseCsv } from '../../lib/csv';
import { download, fmtBytes } from '../../lib/util';
import { unitTools } from '../defs/numbers';
import type { UnitTool } from '../types';

type Mode = 'csv-chart' | 'json-viewer' | 'http-client' | 'font-inspector' | 'font-pairing' | 'print-html' | 'print-markdown' | 'unit-converter';

/* ---------- CSV chart ---------- */
const PALETTE = ['#c2391a', '#2f6fde', '#2e8b57', '#7a4fd6', '#d9731a', '#0e8fb0'];
const nice = (n: number) => (Math.abs(n) >= 1000 ? n.toLocaleString(undefined, { maximumFractionDigits: 0 }) : +n.toPrecision(3) + '');
function CsvChart() {
  const [src, setSrc] = useState('month,sales,costs\nJan,120,80\nFeb,150,95\nMar,170,90\nApr,140,110\nMay,210,120\nJun,260,135');
  const [type, setType] = useState('Bar');
  const [xCol, setXCol] = useState(0);
  const [yCols, setYCols] = useState<number[]>([1, 2]);
  const svg = useRef<SVGSVGElement>(null);
  const [head = [], ...body] = useMemo(() => parseCsv(src).filter((r) => r.some((c) => c.trim())), [src]);
  const numeric = head.map((_, i) => body.length > 0 && body.every((r) => !(r[i] ?? '').trim() || !isNaN(Number(r[i]))));
  const ys = yCols.filter((i) => numeric[i]), W = 900, H = 440, L = 64, R = 20, T = 20, B = 60;
  const vals = ys.flatMap((i) => body.map((r) => Number(r[i]) || 0)), max = Math.max(1, ...vals), min = Math.min(0, ...vals);
  const sx = (k: number) => L + ((k + 0.5) / Math.max(1, body.length)) * (W - L - R), sy = (v: number) => T + (1 - (v - min) / (max - min || 1)) * (H - T - B);
  const band = (W - L - R) / Math.max(1, body.length), ticks = Array.from({ length: 6 }, (_, i) => min + ((max - min) * i) / 5), every = Math.ceil(body.length / 14);
  const save = async (png: boolean) => {
    const xml = new XMLSerializer().serializeToString(svg.current!);
    if (!png) return download(xml, 'chart.svg', 'image/svg+xml');
    const img = new Image(), url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }));
    img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    c.toBlob((b) => b && download(b, 'chart.png'));
  };
  return (
    <div className="stack">
      <textarea className="io short" value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} aria-label="CSV data" />
      <div className="opts">
        <label>Chart<select value={type} onChange={(e) => setType(e.target.value)}><option>Bar</option><option>Line</option><option>Scatter</option></select></label>
        <label>Labels from<select value={xCol} onChange={(e) => setXCol(+e.target.value)}>{head.map((h, i) => <option key={i} value={i}>{h}</option>)}</select></label>
        {head.map((h, i) => numeric[i] && i !== xCol && <label key={i} className="check"><input type="checkbox" checked={yCols.includes(i)} onChange={(e) => setYCols(e.target.checked ? [...yCols, i] : yCols.filter((k) => k !== i))} />{h}</label>)}
      </div>
      {!ys.length ? <p className="note">Tick at least one numeric column to plot.</p> : (
        <>
          <svg ref={svg} className="chart" viewBox={`0 0 ${W} ${H}`} xmlns="http://www.w3.org/2000/svg" fontFamily="system-ui, sans-serif" fontSize="12">
            <rect width={W} height={H} fill="#ffffff" />
            {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke="#e4e4e4" /><text x={L - 8} y={sy(t) + 4} textAnchor="end" fill="#555">{nice(t)}</text></g>)}
            {body.map((r, k) => k % every === 0 && <text key={k} x={sx(k)} y={H - B + 18} textAnchor="middle" fill="#555">{(r[xCol] ?? '').slice(0, 12)}</text>)}
            {ys.map((col, s) => {
              const color = PALETTE[s % PALETTE.length], pts = body.map((r, k) => [sx(k), sy(Number(r[col]) || 0)] as const);
              if (type === 'Bar') { const bw = (band * 0.76) / ys.length; return <g key={col} fill={color}>{pts.map(([x, y], k) => <rect key={k} x={x - (band * 0.76) / 2 + s * bw} y={Math.min(y, sy(0))} width={Math.max(1, bw - 1)} height={Math.abs(sy(0) - y)} />)}</g>; }
              return <g key={col}>{type === 'Line' && <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth="2.5" />}{pts.map(([x, y], k) => <circle key={k} cx={x} cy={y} r={type === 'Line' ? 3 : 4.5} fill={color} />)}</g>;
            })}
            {ys.map((col, s) => <g key={col}><rect x={L + s * 130} y={H - 22} width="12" height="12" fill={PALETTE[s % PALETTE.length]} /><text x={L + s * 130 + 18} y={H - 12} fill="#222">{(head[col] || '').slice(0, 14)}</text></g>)}
          </svg>
          <div className="bar"><button className="btn primary" onClick={() => save(true)}>Save PNG</button><button className="btn" onClick={() => save(false)}>Save SVG</button></div>
        </>
      )}
    </div>
  );
}

/* ---------- JSON viewer ---------- */
export function Node({ k, v, path, depth, pick }: { k: string; v: any; path: string; depth: number; pick: (p: string) => void }) {
  if (v === null || typeof v !== 'object') return <div className="jrow" onClick={() => pick(path)}><span className="jk">{k}</span><span className={`jv ${v === null ? 'null' : typeof v}`}>{JSON.stringify(v)}</span></div>;
  const entries = Object.entries(v);
  return (
    <details open={depth < 2}>
      <summary onClick={() => pick(path)}><span className="jk">{k}</span><span className="jmeta">{Array.isArray(v) ? `[${entries.length}]` : `{${entries.length}}`}</span></summary>
      <div className="jkids">{entries.slice(0, 500).map(([ck, cv]) => <Node key={ck} k={ck} v={cv} depth={depth + 1} pick={pick} path={Array.isArray(v) ? `${path}[${ck}]` : /^[A-Za-z_$][\w$]*$/.test(ck) ? `${path}.${ck}` : `${path}[${JSON.stringify(ck)}]`} />)}{entries.length > 500 && <div className="jrow"><span className="jmeta">... {entries.length - 500} more</span></div>}</div>
    </details>
  );
}
function JsonViewer() {
  const [src, setSrc] = useState('{"name":"Ada","tags":["math","code"],"address":{"city":"London","geo":{"lat":51.5,"lng":-0.12}},"active":true,"score":null}');
  const [path, setPath] = useState('$');
  const parsed = useMemo(() => { try { return { v: JSON.parse(src) }; } catch (e) { return { err: (e as Error).message }; } }, [src]);
  return (
    <div className="stack">
      <textarea className="io short" value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} aria-label="JSON" />
      {'err' in parsed ? <p className="error">{parsed.err}</p> : <>
        <div className="bar"><span className="note">Path: <code>{path}</code></span><button className="btn" onClick={() => navigator.clipboard.writeText(path)}>Copy path</button></div>
        <div className="jtree"><Node k="$" v={parsed.v} path="$" depth={0} pick={setPath} /></div>
      </>}
    </div>
  );
}

/* ---------- HTTP client ---------- */
function HttpClient() {
  const [v, setV] = useState({ method: 'GET', url: 'https://api.github.com/zen', headers: '', body: '' });
  const [res, setRes] = useState<{ head: string; body: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true); setError(''); setRes(null);
    try {
      const headers = Object.fromEntries(v.headers.split(/\r?\n/).map((l) => l.split(/:(.*)/).map((x) => x?.trim())).filter((p) => p[0] && p[1]) as [string, string][]);
      const t0 = performance.now(), r = await fetch(v.url, { method: v.method, headers, body: /GET|HEAD/.test(v.method) || !v.body ? undefined : v.body }), text = await r.text(), ms = Math.round(performance.now() - t0);
      let body = text;
      try { if (/json/i.test(r.headers.get('content-type') || '')) body = JSON.stringify(JSON.parse(text), null, 2); } catch { /* leave as text */ }
      setRes({ head: `${r.status} ${r.statusText} · ${ms} ms · ${fmtBytes(new TextEncoder().encode(text).length)}\n\n${[...r.headers].map(([k, x]) => `${k}: ${x}`).join('\n')}`, body: body.length > 200000 ? body.slice(0, 200000) + '\n... (truncated)' : body });
    } catch (e) {
      setError(/^https?:\/\//i.test(v.url) ? `The request did not complete (${(e as Error).message}). Browsers block cross-site requests unless the server allows them with CORS headers, so many APIs cannot be called from a web page.` : 'Enter a full address starting with https://');
    }
    setBusy(false);
  };
  return (
    <div className="stack">
      <div className="opts">
        <label>Method<select value={v.method} onChange={(e) => setV({ ...v, method: e.target.value })}>{['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="grow">URL<input type="text" className="mono" value={v.url} onChange={(e) => setV({ ...v, url: e.target.value })} spellCheck={false} /></label>
      </div>
      <div className="split">
        <label className="field">Headers, one per line (Name: value)<textarea className="io short" value={v.headers} onChange={(e) => setV({ ...v, headers: e.target.value })} spellCheck={false} /></label>
        <label className="field">Body<textarea className="io short" value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} spellCheck={false} /></label>
      </div>
      <div className="bar"><button className="btn primary" disabled={busy} onClick={send}>{busy ? 'Sending...' : 'Send request'}</button><span className="note">The request goes straight from this browser to that address.</span></div>
      {error && <p className="error">{error}</p>}
      {res && <><pre className="out">{res.head}</pre><pre className="out">{res.body || '(empty body)'}</pre></>}
    </div>
  );
}

/* ---------- fonts ---------- */
function readFont(buf: ArrayBuffer) {
  const v = new DataView(buf), tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)), sig = tag(0);
  if (sig === 'wOFF' || sig === 'wOF2') throw new Error('WOFF files are compressed. Drop the TTF or OTF version instead.');
  if (v.getUint32(0) !== 0x00010000 && sig !== 'OTTO' && sig !== 'true') throw new Error('That is not a TrueType or OpenType font');
  const tables: Record<string, number> = {};
  for (let i = 0, n = v.getUint16(4); i < n; i++) tables[tag(12 + i * 16)] = v.getUint32(12 + i * 16 + 8);
  const names: Record<number, string> = {};
  if (tables.name !== undefined) {
    const t = tables.name, count = v.getUint16(t + 2), strings = t + v.getUint16(t + 4);
    for (let i = 0; i < count; i++) {
      const r = t + 6 + i * 12, platform = v.getUint16(r), id = v.getUint16(r + 6), length = v.getUint16(r + 8), at = strings + v.getUint16(r + 10);
      if (at + length > v.byteLength || (names[id] && platform !== 3)) continue;
      let s = '';
      if (platform === 3 || platform === 0) for (let k = 0; k + 1 < length; k += 2) s += String.fromCharCode(v.getUint16(at + k)); else for (let k = 0; k < length; k++) s += String.fromCharCode(v.getUint8(at + k));
      names[id] = s;
    }
  }
  const os2 = tables['OS/2'];
  return { names, glyphs: tables.maxp !== undefined ? v.getUint16(tables.maxp + 4) : 0, upm: tables.head !== undefined ? v.getUint16(tables.head + 18) : 0, weight: os2 !== undefined ? v.getUint16(os2 + 4) : 0, kind: sig === 'OTTO' ? 'OpenType (CFF outlines)' : 'TrueType outlines', tables: Object.keys(tables) };
}
function FontInspector() {
  const [info, setInfo] = useState<(ReturnType<typeof readFont> & { file: File; family: string }) | null>(null);
  const [error, setError] = useState('');
  const [sample, setSample] = useState('The quick brown fox jumps over the lazy dog 0123456789');
  const onFile = async (f: File) => {
    setError('');
    try {
      const buf = await f.arrayBuffer(), data = readFont(buf), family = `inspect-${Date.now()}`;
      document.fonts.add(await new FontFace(family, buf).load());
      setInfo({ ...data, file: f, family });
    } catch (e) { setInfo(null); setError((e as Error).message || 'Could not read that font'); }
  };
  const n = info?.names || {};
  return (
    <div className="stack">
      <FileDrop accept=".ttf,.otf,font/ttf,font/otf" label="Drop a TTF or OTF font" onFiles={([f]) => onFile(f)} />
      {error && <p className="error">{error}</p>}
      {info && <>
        <input type="text" value={sample} onChange={(e) => setSample(e.target.value)} aria-label="Sample text" />
        <div className="fontsample" style={{ fontFamily: `"${info.family}"` }}><p style={{ fontSize: 44 }}>{sample}</p><p style={{ fontSize: 20 }}>{sample}</p><p style={{ fontSize: 13 }}>ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz !?&@#%</p></div>
        <dl className="results">
          {([['Family', n[16] || n[1]], ['Style', n[17] || n[2]], ['Full name', n[4]], ['PostScript name', n[6]], ['Version', n[5]], ['Designer', n[9]], ['Foundry', n[8]], ['Format', info.kind], ['Weight class', info.weight || ''], ['Glyphs', info.glyphs.toLocaleString()], ['Units per em', info.upm], ['File size', fmtBytes(info.file.size)], ['Tables', info.tables.join(' ')], ['Copyright', n[0]], ['License', n[13]]] as [string, unknown][])
            .filter(([, val]) => val).map(([k, val]) => <div key={k}><dt>{k}</dt><dd className="wrap">{String(val).slice(0, 400)}</dd></div>)}
        </dl>
      </>}
    </div>
  );
}
const PAIRS: [string, string, string][] = [
  ['Georgia + Verdana', 'Georgia, "Times New Roman", serif', 'Verdana, Geneva, sans-serif'], ['Palatino + Helvetica', '"Palatino Linotype", Palatino, "Book Antiqua", serif', 'Helvetica, Arial, sans-serif'],
  ['Trebuchet + Georgia', '"Trebuchet MS", "Lucida Grande", sans-serif', 'Georgia, serif'], ['Impact + Arial', 'Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif', 'Arial, Helvetica, sans-serif'],
  ['Garamond + Gill Sans', 'Garamond, "Times New Roman", serif', '"Gill Sans", "Gill Sans MT", Calibri, sans-serif'], ['System UI + Georgia', 'system-ui, -apple-system, "Segoe UI", sans-serif', 'Georgia, serif'],
  ['Courier + System UI', '"Courier New", Courier, monospace', 'system-ui, -apple-system, "Segoe UI", sans-serif'], ['Tahoma + Cambria', 'Tahoma, Geneva, sans-serif', 'Cambria, Georgia, serif'],
  ['Didot + Segoe UI', 'Didot, "Bodoni MT", "Times New Roman", serif', '"Segoe UI", Roboto, sans-serif'], ['Century Gothic + Times', '"Century Gothic", "Apple Gothic", sans-serif', '"Times New Roman", Times, serif'],
];
function FontPairing() {
  const [head, setHead] = useState('A heading that sets the tone');
  const [body, setBody] = useState('Body text carries the reading. A good pair contrasts in shape but agrees in mood, so the heading stands out and the paragraph stays easy to read at length.');
  const [done, setDone] = useState(-1);
  return (
    <div className="stack">
      <div className="opts"><label className="grow">Heading<input type="text" value={head} onChange={(e) => setHead(e.target.value)} /></label></div>
      <textarea className="io short" value={body} onChange={(e) => setBody(e.target.value)} aria-label="Body text" />
      <p className="note">These pairs use fonts already installed on most devices, so nothing is downloaded. What you see depends on the fonts this device has.</p>
      <div className="pairs">
        {PAIRS.map(([name, h, b], i) => (
          <div key={name} className="pair">
            <em>{name}</em><h3 style={{ fontFamily: h }}>{head}</h3><p style={{ fontFamily: b }}>{body}</p>
            <button className="btn" onClick={() => { navigator.clipboard.writeText(`h1, h2, h3 { font-family: ${h}; }\nbody { font-family: ${b}; }`); setDone(i); setTimeout(() => setDone(-1), 1200); }}>{done === i ? 'Copied' : 'Copy CSS'}</button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- print to PDF ---------- */
function Print({ markdown }: { markdown?: boolean }) {
  const [src, setSrc] = useState(markdown ? '# Report title\n\nWrite **Markdown** here.\n\n- One\n- Two\n\n| Item | Qty |\n| --- | --- |\n| Pens | 12 |\n' : '<h1>Report title</h1>\n<p>Write or paste <strong>HTML</strong> here.</p>\n<ul><li>One</li><li>Two</li></ul>');
  const [html, setHtml] = useState('');
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    let dead = false;
    const id = setTimeout(async () => {
      const [{ marked }, { default: purify }] = await Promise.all([import('marked'), import('dompurify')]);
      const body = purify.sanitize(markdown ? await marked.parse(src) : src);
      if (!dead) setHtml(`<!doctype html><html><head><meta charset="utf-8"><style>body{font:12pt/1.55 Georgia,serif;color:#111;max-width:46em;margin:2em auto;padding:0 1.5em}h1,h2,h3{font-family:system-ui,sans-serif;line-height:1.2}table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:4px 10px}pre{background:#f3f3f3;padding:10px;overflow:auto}code{font-size:.9em}img{max-width:100%}blockquote{border-left:3px solid #999;margin-left:0;padding-left:1em;color:#444}@page{margin:18mm}@media print{body{margin:0;max-width:none;padding:0}}</style></head><body>${body}</body></html>`);
    }, 300);
    return () => { dead = true; clearTimeout(id); };
  }, [src, markdown]);
  return (
    <div className="stack">
      <div className="split">
        <textarea className="io tall" value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} aria-label={markdown ? 'Markdown' : 'HTML'} />
        <iframe ref={frame} className="playframe tallframe" title="Preview" sandbox="allow-same-origin allow-modals" srcDoc={html} />
      </div>
      <div className="bar"><button className="btn primary" onClick={() => frame.current?.contentWindow?.print()}>Save as PDF</button><span className="note">Opens the print dialog. Choose "Save as PDF" as the printer. Scripts are removed from the content.</span></div>
    </div>
  );
}

function UnitConverter() {
  const all = unitTools as UnitTool[];
  const [id, setId] = useState(all[0].id);
  const tool = all.find((t) => t.id === id)!;
  return (
    <div className="stack">
      <div className="opts"><label>Quantity<select value={id} onChange={(e) => setId(e.target.value)}>{all.map((t) => <option key={t.id} value={t.id}>{t.name.replace(' Converter', '')}</option>)}</select></label></div>
      <UnitRunner key={id} tool={tool} />
    </div>
  );
}

export default function Misc({ mode }: { mode: Mode }) {
  switch (mode) {
    case 'csv-chart': return <CsvChart />;
    case 'json-viewer': return <JsonViewer />;
    case 'http-client': return <HttpClient />;
    case 'font-inspector': return <FontInspector />;
    case 'font-pairing': return <FontPairing />;
    case 'print-html': return <Print />;
    case 'print-markdown': return <Print markdown />;
    default: return <UnitConverter />;
  }
}
