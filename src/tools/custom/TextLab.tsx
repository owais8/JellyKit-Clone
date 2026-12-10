import { useEffect, useMemo, useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import QRCode from 'qrcode';
import { diffLines } from '../../lib/diff';
import { download } from '../../lib/util';

type Mode = 'markdown' | 'qr' | 'regex' | 'diff' | 'json-diff';
const sortKeys = (v: any): any => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
const asJson = (s: string) => { try { return JSON.stringify(sortKeys(JSON.parse(s)), null, 2); } catch { return s; } };

const MD = '# Hello\n\nWrite **Markdown** on the left. The preview is sanitized.\n\n- lists\n- `code`\n- [links](https://example.com)\n\n> Quotes too.\n';

function Markdown() {
  const [src, setSrc] = useState(MD);
  const html = useMemo(() => DOMPurify.sanitize(marked.parse(src, { async: false }) as string), [src]);
  return (
    <div className="stack">
      <div className="split">
        <textarea className="io tall" value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} aria-label="Markdown source" />
        <div className="prose io tall" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
      <div className="bar">
        <button className="btn" onClick={() => download(src, 'document.md', 'text/markdown')}>Save .md</button>
        <button className="btn" onClick={() => download(`<!doctype html><meta charset="utf-8">${html}`, 'document.html', 'text/html')}>Save .html</button>
        <button className="btn" onClick={() => navigator.clipboard.writeText(html)}>Copy HTML</button>
      </div>
    </div>
  );
}

function Qr() {
  const [text, setText] = useState('https://example.com');
  const [size, setSize] = useState(512);
  const [level, setLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [png, setPng] = useState('');
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!text) { setPng(''); return; }
    const o = { errorCorrectionLevel: level, width: size, margin: 2 };
    Promise.all([QRCode.toDataURL(text, o), QRCode.toString(text, { ...o, type: 'svg' })])
      .then(([p, s]) => { setPng(p); setSvg(s); setError(''); })
      .catch(() => { setPng(''); setError('That is too much data for a QR code at this error correction level'); });
  }, [text, size, level]);
  return (
    <div className="stack">
      <textarea className="io short" value={text} onChange={(e) => setText(e.target.value)} placeholder="Link or text to encode" aria-label="QR content" />
      <div className="opts">
        <label>Size {size}px<input type="range" min={128} max={1024} step={64} value={size} onChange={(e) => setSize(+e.target.value)} /></label>
        <label>Error correction
          <select value={level} onChange={(e) => setLevel(e.target.value as typeof level)}>
            <option value="L">Low (7%)</option><option value="M">Medium (15%)</option><option value="Q">Quartile (25%)</option><option value="H">High (30%)</option>
          </select>
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      {png && <>
        <img className="qr" src={png} alt="Generated QR code" />
        <div className="bar">
          <button className="btn primary" onClick={async () => download(await (await fetch(png)).blob(), 'qr.png')}>Save PNG</button>
          <button className="btn" onClick={() => download(svg, 'qr.svg', 'image/svg+xml')}>Save SVG</button>
        </div>
      </>}
    </div>
  );
}

function Regex() {
  const [pattern, setPattern] = useState('\\b(\\d{4})-(\\d{2})\\b');
  const [flags, setFlags] = useState('g');
  const [text, setText] = useState('Due 2026-03 or 2026-04, not 26-05.');
  const result = useMemo(() => {
    if (!pattern) return { matches: [] as RegExpMatchArray[], error: '' };
    try {
      const re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');
      return { matches: [...text.matchAll(re)].slice(0, 2000), error: '' };
    } catch (e) { return { matches: [], error: (e as Error).message }; }
  }, [pattern, flags, text]);
  const marked_ = useMemo(() => {
    const out: (string | { m: string })[] = [];
    let at = 0;
    for (const m of result.matches) {
      if (m.index == null || !m[0]) continue;
      out.push(text.slice(at, m.index), { m: m[0] });
      at = m.index + m[0].length;
    }
    out.push(text.slice(at));
    return out;
  }, [result, text]);
  return (
    <div className="stack">
      <div className="opts">
        <label className="grow">Pattern<input type="text" className="mono" value={pattern} onChange={(e) => setPattern(e.target.value)} spellCheck={false} /></label>
        <label>Flags<input type="text" className="mono narrow" value={flags} onChange={(e) => setFlags(e.target.value.replace(/[^dgimsuvy]/g, ''))} spellCheck={false} /></label>
      </div>
      <textarea className="io short" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} aria-label="Test text" />
      {result.error ? <p className="error">{result.error}</p> : <>
        <pre className="out">{marked_.map((p, i) => (typeof p === 'string' ? p : <mark key={i}>{p.m}</mark>))}</pre>
        <p className="note">{result.matches.length} match{result.matches.length === 1 ? '' : 'es'}</p>
        {result.matches.length > 0 && (
          <ol className="matches">
            {result.matches.slice(0, 200).map((m, i) => (
              <li key={i}><code>{m[0]}</code> at {m.index}{m.length > 1 && <span> · groups: {m.slice(1).map((g, j) => <code key={j}>{g ?? 'undefined'}</code>)}</span>}</li>
            ))}
          </ol>
        )}
      </>}
    </div>
  );
}

function Diff({ json }: { json?: boolean }) {
  const [a, setA] = useState(json ? '{"name":"Ada","tags":["a","b"],"age":36}' : 'one\ntwo\nthree\nfour');
  const [b, setB] = useState(json ? '{"age":37,"name":"Ada","tags":["a","c"]}' : 'one\n2\nthree\nfour\nfive');
  const tooBig = a.split('\n').length * b.split('\n').length > 16_000_000;
  const d = useMemo(() => (tooBig ? [] : json ? diffLines(asJson(a), asJson(b)) : diffLines(a, b)), [a, b, tooBig, json]);
  const added = d.filter((x) => x.type === 'add').length, removed = d.filter((x) => x.type === 'del').length;
  return (
    <div className="stack">
      <div className="split">
        <textarea className="io" value={a} onChange={(e) => setA(e.target.value)} spellCheck={false} aria-label="Original text" />
        <textarea className="io" value={b} onChange={(e) => setB(e.target.value)} spellCheck={false} aria-label="Changed text" />
      </div>
      {tooBig ? <p className="error">These texts are too long to compare line by line in the browser.</p> : <>
        <p className="note">{added} added, {removed} removed</p>
        <pre className="out diff">{d.map((l, i) => <div key={i} className={l.type}>{l.type === 'add' ? '+ ' : l.type === 'del' ? '- ' : '  '}{l.text}</div>)}</pre>
      </>}
    </div>
  );
}

export default function TextLab({ mode }: { mode: Mode }) {
  return mode === 'markdown' ? <Markdown /> : mode === 'qr' ? <Qr /> : mode === 'regex' ? <Regex /> : <Diff json={mode === 'json-diff'} />;
}
