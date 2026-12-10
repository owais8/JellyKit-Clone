import { useEffect, useMemo, useState } from 'react';
import type { CalcTool, Option, Opts, TransformTool, UnitTool } from '../tools/types';
import { download, fmtNum } from '../lib/util';

function OptionInput({ o, value, set }: { o: Option; value: any; set: (v: any) => void }) {
  if (o.type === 'boolean')
    return <label className="check"><input type="checkbox" checked={!!value} onChange={(e) => set(e.target.checked)} />{o.label}</label>;
  return (
    <label className={o.type === 'text' ? 'grow' : undefined}>{o.label}
      {o.type === 'select' ? (
        <select value={value} onChange={(e) => set(e.target.value)}>{o.choices!.map((c) => <option key={c}>{c}</option>)}</select>
      ) : o.type === 'number' ? (
        <input type="number" value={value} min={o.min} max={o.max} onChange={(e) => set(e.target.value === '' ? '' : +e.target.value)} />
      ) : (
        <input type="text" value={value} onChange={(e) => set(e.target.value)} spellCheck={false} />
      )}
    </label>
  );
}

/** Browser-internal messages mean nothing to most people, so swap them for plain ones and keep errors short. */
function friendly(e: unknown) {
  const m = String((e as Error)?.message || e || '');
  if (/Failed to construct 'URL'|Invalid URL/i.test(m)) return 'That is not a complete web address. Include https:// at the start.';
  if (/atob|not correctly encoded|encoded data was not valid/i.test(m)) return 'That is not valid encoded data for this tool.';
  if (/URI malformed/i.test(m)) return 'That text has a broken percent-escape such as a lone % sign.';
  if (/Invalid regular expression/i.test(m)) return m.replace(/^.*Invalid regular expression: /, 'The pattern is not valid: ');
  if (!m) return 'Could not process that input';
  return m.length > 240 ? m.slice(0, 240) + '...' : m;
}

export function TransformRunner({ tool }: { tool: TransformTool }) {
  const generator = tool.input === false;
  const [input, setInput] = useState('');
  const [opts, setOpts] = useState<Opts>(() => Object.fromEntries((tool.options || []).map((o) => [o.key, o.default])));
  const [nonce, setNonce] = useState(0);
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let dead = false;
    if (!generator && !input && !tool.placeholder) { setOutput(''); setError(''); return; }
    Promise.resolve()
      .then(() => tool.run(input, opts))
      .then((r) => { if (!dead) { setOutput(r); setError(''); } })
      .catch((e) => { if (!dead) { setOutput(''); setError(input || generator ? friendly(e) : ''); } });
    return () => { dead = true; };
  }, [tool, input, opts, nonce, generator]);

  return (
    <div className="stack">
      {tool.options && (
        <div className="opts">
          {tool.options.map((o) => <OptionInput key={o.key} o={o} value={opts[o.key]} set={(v) => setOpts((cur) => ({ ...cur, [o.key]: v }))} />)}
        </div>
      )}
      <div className={generator ? undefined : 'split'}>
        {!generator && (
          <textarea className="io" value={input} onChange={(e) => setInput(e.target.value)} placeholder={tool.placeholder || 'Paste or type here'} spellCheck={false} aria-label="Input" autoFocus />
        )}
        {error ? <p className="error io">{error}</p> : <textarea className="io" value={output} readOnly placeholder="Result" aria-label="Result" />}
      </div>
      <div className="bar">
        {generator && <button className="btn primary" onClick={() => setNonce((n) => n + 1)}>Generate again</button>}
        <button className="btn" disabled={!output} onClick={() => { navigator.clipboard.writeText(output); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>{copied ? 'Copied' : 'Copy result'}</button>
        <button className="btn" disabled={!output} onClick={() => download(output, `${tool.id}.txt`)}>Save as file</button>
        {!generator && <button className="btn" disabled={!input} onClick={() => setInput('')}>Clear</button>}
      </div>
    </div>
  );
}

export function CalcRunner({ tool }: { tool: CalcTool }) {
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(tool.fields.map((f) => [f.key, String(f.default)])));
  const results = useMemo(() => tool.compute(Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, parseFloat(v)]))), [tool, vals]);
  return (
    <div className="stack">
      <div className="opts">
        {tool.fields.map((f) => (
          <label key={f.key}>{f.label}{f.suffix ? ` (${f.suffix})` : ''}
            <input type="number" value={vals[f.key]} onChange={(e) => setVals((cur) => ({ ...cur, [f.key]: e.target.value }))} />
          </label>
        ))}
      </div>
      <dl className="results big">
        {results.map((r) => <div key={r.label}><dt>{r.label}</dt><dd>{/NaN|Infinity|undefined/.test(r.value) ? '-' : r.value}</dd></div>)}
      </dl>
    </div>
  );
}

export function UnitRunner({ tool }: { tool: UnitTool }) {
  const names = Object.keys(tool.units);
  const [value, setValue] = useState('1');
  const [from, setFrom] = useState(tool.from);
  const [to, setTo] = useState(tool.to);
  const base = tool.units[from].toBase(parseFloat(value));
  const conv = (u: string) => fmtNum(tool.units[u].fromBase(base), 6);
  return (
    <div className="stack">
      <div className="opts">
        <label>Value<input type="number" value={value} onChange={(e) => setValue(e.target.value)} autoFocus /></label>
        <label>From<select value={from} onChange={(e) => setFrom(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select></label>
        <button className="btn swap" onClick={() => { setFrom(to); setTo(from); }} aria-label="Swap units">Swap</button>
        <label>To<select value={to} onChange={(e) => setTo(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select></label>
      </div>
      <p className="answer">{conv(to)} <span>{to}</span></p>
      <dl className="results">
        {names.filter((n) => n !== from).map((n) => <div key={n}><dt>{n}</dt><dd>{conv(n)}</dd></div>)}
      </dl>
    </div>
  );
}
