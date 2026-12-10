import { useMemo, useState } from 'react';
import { parseCsv, toCsv } from '../../lib/csv';
import { download } from '../../lib/util';
import { toolById } from '../registry';
import type { TransformTool } from '../types';
import { Node } from './Misc';

const PAGE = 100;
const SAMPLE_CSV = 'id,name,city,qty,price\n1,Ada,Paris,12,4.50\n2,Lin,Oslo,8,12.00\n3,Mo,Rome,21,3.25\n4,Sara,Karachi,,7.80\n5,Noah,Berlin,15,9.10\n2,Lin,Oslo,8,12.00';
const isNum = (v: string) => v.trim() !== '' && !isNaN(Number(v));

function CsvStudio() {
  const [rows, setRows] = useState<string[][]>(() => parseCsv(SAMPLE_CSV));
  const [paste, setPaste] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ col: number; desc: boolean } | null>(null);
  const [past, setPast] = useState<string[][][]>([]);
  const [head = [], ...body] = rows;
  const width = Math.max(head.length, ...body.map((r) => r.length));
  const change = (next: string[][]) => { setPast((p) => [...p.slice(-20), rows]); setRows(next); };
  const load = (text: string) => { const parsed = parseCsv(text, text.split('\n')[0].includes('\t') && !text.split('\n')[0].includes(',') ? '\t' : ','); if (parsed.length) { change(parsed); setPage(0); setSort(null); setQ(''); } };

  const view = useMemo(() => {
    const k = q.toLowerCase();
    return body.map((_, i) => i).filter((i) => !k || body[i].some((c) => c.toLowerCase().includes(k)));
  }, [body, q]);
  const profile = useMemo(() => Array.from({ length: width }, (_, c) => {
    const col = body.map((r) => r[c] ?? ''), filled = col.filter((v) => v.trim() !== ''), nums = filled.filter(isNum).map(Number), numeric = filled.length > 0 && nums.length === filled.length;
    return { numeric, empty: col.length - filled.length, distinct: new Set(filled).size, min: numeric ? Math.min(...nums) : null, max: numeric ? Math.max(...nums) : null, mean: numeric ? nums.reduce((a, b) => a + b, 0) / nums.length : null };
  }), [body, width]);

  const setCell = (r: number, c: number, v: string) => change(rows.map((row, i) => (i === r ? Object.assign(Array.from({ length: width }, (_, k) => row[k] ?? ''), { [c]: v }) : row)));
  const sortBy = (c: number) => {
    const desc = sort?.col === c ? !sort.desc : false, numeric = profile[c].numeric;
    const sorted = [...body].sort((a, b) => (numeric ? Number(a[c] || 0) - Number(b[c] || 0) : (a[c] ?? '').localeCompare(b[c] ?? '', undefined, { numeric: true, sensitivity: 'base' })));
    change([head, ...(desc ? sorted.reverse() : sorted)]); setSort({ col: c, desc });
  };
  const dedupe = () => { const seen = new Set<string>(); change([head, ...body.filter((r) => { const k = JSON.stringify(r); return seen.has(k) ? false : (seen.add(k), true); })]); };
  const objects = () => body.map((r) => Object.fromEntries(head.map((h, i) => [h || `column_${i + 1}`, r[i] ?? ''])));
  const shown = view.slice(page * PAGE, page * PAGE + PAGE), pages = Math.max(1, Math.ceil(view.length / PAGE));

  return (
    <div className="stack">
      <div className="toolbar">
        <label className="btn">Open CSV file<input type="file" accept=".csv,.tsv,.txt,text/csv" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) load(await f.text()); e.target.value = ''; }} /></label>
        <input type="text" value={paste} placeholder="Or paste CSV here and press Load" onChange={(e) => setPaste(e.target.value)} />
        <button className="btn" disabled={!paste.trim()} onClick={() => { load(paste); setPaste(''); }}>Load</button>
      </div>
      <div className="toolbar">
        <input type="text" value={q} placeholder="Filter rows" onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        <button className="btn" onClick={() => change([...rows, Array(width).fill('')])}>Add row</button>
        <button className="btn" onClick={() => change(rows.map((r, i) => [...Array.from({ length: width }, (_, k) => r[k] ?? ''), i === 0 ? `column_${width + 1}` : '']))}>Add column</button>
        <button className="btn" onClick={dedupe}>Remove duplicates</button>
        <button className="btn" onClick={() => change(rows.map((r) => r.map((c) => c.trim())))}>Trim cells</button>
        <button className="btn" onClick={() => change([head, ...body.filter((r) => r.some((c) => c.trim()))])}>Drop empty rows</button>
        <button className="btn" disabled={!past.length} onClick={() => { setRows(past[past.length - 1]); setPast((p) => p.slice(0, -1)); }}>Undo</button>
      </div>
      <p className="note">{body.length.toLocaleString()} rows · {width} columns{q ? ` · ${view.length.toLocaleString()} match the filter` : ''}. Click a column name to sort. Every cell is editable.</p>
      <div className="gridwrap">
        <table className="grid-table">
          <thead>
            <tr><th />{Array.from({ length: width }, (_, c) => (
              <th key={c}>
                <input value={head[c] ?? ''} aria-label={`Column ${c + 1} name`} onChange={(e) => setCell(0, c, e.target.value)} />
                <div><button onClick={() => sortBy(c)} title="Sort">{sort?.col === c ? (sort.desc ? '▼' : '▲') : '↕'}</button><button onClick={() => change(rows.map((r) => r.filter((_, k) => k !== c)))} title="Delete column" disabled={width <= 1}>×</button></div>
              </th>
            ))}</tr>
            <tr className="profile"><th>Σ</th>{profile.map((p, c) => <th key={c}>{p.numeric ? `number · ${p.min} to ${p.max} · avg ${p.mean!.toFixed(2)}` : `text · ${p.distinct} distinct`}{p.empty ? ` · ${p.empty} empty` : ''}</th>)}</tr>
          </thead>
          <tbody>
            {shown.map((i) => (
              <tr key={i}>
                <td><button onClick={() => change(rows.filter((_, k) => k !== i + 1))} title="Delete row">×</button> {i + 1}</td>
                {Array.from({ length: width }, (_, c) => <td key={c}><input value={body[i][c] ?? ''} className={profile[c].numeric ? 'num' : undefined} onChange={(e) => setCell(i + 1, c, e.target.value)} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && <div className="bar"><button className="btn" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button><span className="note">Page {page + 1} of {pages}</span><button className="btn" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</button></div>}
      <div className="bar">
        <button className="btn primary" onClick={() => download(toCsv(rows), 'data.csv', 'text/csv')}>Save CSV</button>
        <button className="btn" onClick={() => download(JSON.stringify(objects(), null, 2), 'data.json', 'application/json')}>Save JSON</button>
        <button className="btn" onClick={() => navigator.clipboard.writeText(toCsv(rows, '\t'))}>Copy for spreadsheet</button>
      </div>
    </div>
  );
}

const SAMPLE_JSON = '{\n  "order": 1042,\n  "customer": { "name": "Ada", "email": "ada@example.com" },\n  "items": [\n    { "sku": "A-1", "qty": 2, "price": 4.5 },\n    { "sku": "B-7", "qty": 1, "price": 12 }\n  ],\n  "paid": true,\n  "notes": null\n}';
const TABS = ['Tree', 'YAML', 'TypeScript', 'Schema', 'CSV', 'Stats'] as const;
const VIA: Record<string, string> = { YAML: 'json-to-yaml', TypeScript: 'json-to-typescript', Schema: 'json-schema', CSV: 'json-to-csv', Stats: 'json-validator' };
const sortKeys = (v: any): any => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);

function JsonStudio() {
  const [src, setSrc] = useState(SAMPLE_JSON);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Tree');
  const [path, setPath] = useState('$');
  const parsed = useMemo(() => { try { return { v: JSON.parse(src) }; } catch (e) { return { err: (e as Error).message }; } }, [src]);
  const ok = !('err' in parsed);
  const derived = useMemo(() => {
    if (!ok || tab === 'Tree') return '';
    const t = toolById.get(VIA[tab]) as TransformTool;
    try { return String(t.run(src, Object.fromEntries((t.options || []).map((o) => [o.key, o.default])))); } catch (e) { return `Not available for this document: ${(e as Error).message}`; }
  }, [src, tab, ok]);
  const picked = useMemo(() => {
    if (!ok || path === '$') return '';
    try { return String((toolById.get('json-path') as TransformTool).run(src, { path })); } catch { return ''; }
  }, [src, path, ok]);
  const rewrite = (f: (v: any) => string) => { if (ok) setSrc(f((parsed as { v: any }).v)); };
  return (
    <div className="stack">
      <div className="toolbar">
        <button className="btn" disabled={!ok} onClick={() => rewrite((v) => JSON.stringify(v, null, 2))}>Format</button>
        <button className="btn" disabled={!ok} onClick={() => rewrite((v) => JSON.stringify(v))}>Minify</button>
        <button className="btn" disabled={!ok} onClick={() => rewrite((v) => JSON.stringify(sortKeys(v), null, 2))}>Sort keys</button>
        <label className="btn">Open file<input type="file" accept=".json,application/json,text/plain" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setSrc(await f.text()); e.target.value = ''; }} /></label>
        <button className="btn" onClick={() => navigator.clipboard.writeText(src)}>Copy</button>
        <button className="btn" onClick={() => download(src, 'data.json', 'application/json')}>Save</button>
        <span className={ok ? 'note' : 'error'}>{ok ? `Valid JSON · ${new TextEncoder().encode(src).length.toLocaleString()} bytes` : `Invalid: ${(parsed as { err: string }).err}`}</span>
      </div>
      <div className="split">
        <textarea className="io tall" value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} aria-label="JSON source" />
        <div className="stack">
          <div className="seg">{TABS.map((t) => <button key={t} className={t === tab ? 'on' : undefined} onClick={() => setTab(t)}>{t}</button>)}</div>
          {!ok ? <p className="note">Fix the JSON on the left to see this view.</p>
            : tab === 'Tree' ? <>
              <div className="jtree studio"><Node k="$" v={(parsed as { v: any }).v} path="$" depth={0} pick={setPath} /></div>
              <div className="bar"><input type="text" className="mono" value={path} onChange={(e) => setPath(e.target.value)} aria-label="Path" /><button className="btn" onClick={() => navigator.clipboard.writeText(path)}>Copy path</button></div>
              {picked && <pre className="out">{picked}</pre>}
            </> : <>
              <pre className="out studio">{derived}</pre>
              <div className="bar"><button className="btn" onClick={() => navigator.clipboard.writeText(derived)}>Copy</button><button className="btn" onClick={() => download(derived, `data.${{ YAML: 'yaml', TypeScript: 'ts', Schema: 'schema.json', CSV: 'csv', Stats: 'txt' }[tab]}`)}>Save</button></div>
            </>}
        </div>
      </div>
    </div>
  );
}

export default function DataStudio({ mode }: { mode: 'csv' | 'json' }) {
  return mode === 'csv' ? <CsvStudio /> : <JsonStudio />;
}
