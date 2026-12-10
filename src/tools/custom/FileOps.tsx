import { useState } from 'react';
import FileDrop from '../../components/FileDrop';
import { saveZip } from '../../lib/image';
import { download, fmtBytes } from '../../lib/util';

type Mode = 'folder' | 'hash' | 'sizes' | 'rename' | 'duplicates' | 'compare' | 'encrypt' | 'decrypt';
type V = Record<string, string>;
interface Res { text?: string; files?: { name: string; blob: Blob }[]; zip?: string }

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (f: Blob, algo = 'SHA-256') => hex(await crypto.subtle.digest(algo, await f.arrayBuffer()));
const MAGIC = new TextEncoder().encode('TRENC1');
async function key(pass: string, salt: Uint8Array) {
  if (!pass) throw new Error('Enter a password first');
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export const CFG: Record<Mode, { multi?: boolean; folder?: boolean; min?: number; action: string; fields?: [key: string, label: string, def: string, kind?: 'password'][]; note?: string; run: (files: File[], v: V) => Promise<Res> }> = {
  folder: { action: 'Inspect folder', multi: true, folder: true, note: 'The browser reads the file list and sizes only. Nothing is uploaded.', run: async (files) => {
    const total = files.reduce((a, f) => a + f.size, 0) || 1, by = (key: (f: File) => string) => { const m = new Map<string, [number, number]>(); files.forEach((f) => { const k = key(f), c = m.get(k) || [0, 0]; m.set(k, [c[0] + f.size, c[1] + 1]); }); return [...m].sort((a, b) => b[1][0] - a[1][0]); };
    const path = (f: File) => (f as any).webkitRelativePath || f.name, row = ([k, [bytes, count]]: [string, [number, number]]) => `  ${fmtBytes(bytes).padStart(10)}  ${((bytes / total) * 100).toFixed(1).padStart(5)}%  ${String(count).padStart(5)} files  ${k}`;
    return { text: [`${path(files[0]).split('/')[0]}: ${files.length.toLocaleString()} files, ${fmtBytes(total)}`, '', 'By subfolder', ...by((f) => { const p = path(f).split('/'); return p.length > 2 ? p[1] + '/' : '(top level)'; }).slice(0, 40).map(row), '', 'By type', ...by((f) => '.' + (f.name.match(/\.([^.]+)$/)?.[1] || '(none)').toLowerCase()).slice(0, 30).map(row), '', 'Largest files', ...[...files].sort((a, b) => b.size - a.size).slice(0, 25).map((f) => `  ${fmtBytes(f.size).padStart(10)}  ${path(f)}`)].join('\n') };
  } },
  hash: { action: 'Calculate hashes', multi: true, run: async (files) => ({ text: (await Promise.all(files.map(async (f) => `${f.name} (${fmtBytes(f.size)})\n${(await Promise.all(['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'].map(async (a) => `  ${a}: ${await sha(f, a)}`))).join('\n')}`))).join('\n\n') }) },
  sizes: { action: 'Analyze sizes', multi: true, run: async (files) => {
    const total = files.reduce((a, f) => a + f.size, 0) || 1, byExt = new Map<string, number>();
    files.forEach((f) => { const e = (f.name.match(/\.([^.]+)$/)?.[1] || '(none)').toLowerCase(); byExt.set(e, (byExt.get(e) || 0) + f.size); });
    return { text: [`${files.length} files, ${fmtBytes(total)} in total`, `Average: ${fmtBytes(Math.round(total / files.length))}`, '', 'Largest first', ...[...files].sort((a, b) => b.size - a.size).map((f) => `  ${fmtBytes(f.size).padStart(10)}  ${((f.size / total) * 100).toFixed(1).padStart(5)}%  ${f.name}`), '', 'By type', ...[...byExt].sort((a, b) => b[1] - a[1]).map(([e, n]) => `  ${fmtBytes(n).padStart(10)}  ${((n / total) * 100).toFixed(1).padStart(5)}%  .${e}`)].join('\n') };
  } },
  rename: { action: 'Rename and save ZIP', multi: true, fields: [['pattern', 'New name pattern', '{name}-{n}'], ['start', 'Start number', '1'], ['find', 'Find in name', ''], ['replace', 'Replace with', '']], note: 'Use {name} for the original name, {n} for a counter and {date} for today. The extension is kept.', run: async (files, v) => {
    const digits = String(files.length + (+v.start || 1) - 1).length, today = new Date().toISOString().slice(0, 10);
    const out = files.map((f, i) => {
      const ext = f.name.match(/\.[^.]+$/)?.[0] || '', base = f.name.slice(0, f.name.length - ext.length), renamed = v.find ? base.split(v.find).join(v.replace) : base;
      return { name: (v.pattern || '{name}').replace(/\{name\}/g, renamed).replace(/\{n\}/g, String(i + (+v.start || 1)).padStart(digits, '0')).replace(/\{date\}/g, today).replace(/[\\/:*?"<>|]/g, '_') + ext, blob: f as Blob, from: f.name };
    });
    return { files: out, zip: 'renamed.zip', text: out.map((o) => `${o.from}  ->  ${o.name}`).join('\n') };
  } },
  duplicates: { action: 'Find duplicates', multi: true, min: 2, run: async (files) => {
    const groups = new Map<string, File[]>();
    for (const f of files) { const h = `${f.size}:${await sha(f)}`; groups.set(h, [...(groups.get(h) || []), f]); }
    const dup = [...groups.values()].filter((g) => g.length > 1), waste = dup.reduce((a, g) => a + g[0].size * (g.length - 1), 0);
    return { text: dup.length ? [`${dup.length} sets of identical files. Removing the copies would free ${fmtBytes(waste)}.`, '', ...dup.map((g) => `${fmtBytes(g[0].size)} each\n${g.map((f) => '  ' + f.name).join('\n')}`)].join('\n') : `No duplicates among ${files.length} files. Contents were compared, not names.` };
  } },
  compare: { action: 'Compare files', multi: true, min: 2, note: 'Compares the first two files byte by byte.', run: async ([fa, fb]) => {
    const [a, b] = await Promise.all([fa, fb].map(async (f) => new Uint8Array(await f.arrayBuffer())));
    let first = -1, diff = 0;
    for (let i = 0, n = Math.min(a.length, b.length); i < n; i++) if (a[i] !== b[i]) { diff++; if (first < 0) first = i; }
    const same = a.length === b.length && diff === 0;
    return { text: [`A: ${fa.name} (${a.length.toLocaleString()} bytes)`, `B: ${fb.name} (${b.length.toLocaleString()} bytes)`, '', same ? 'The files are identical.' : 'The files differ.', ...(same ? [] : [`Size difference: ${Math.abs(a.length - b.length).toLocaleString()} bytes`, `Differing bytes in the shared length: ${diff.toLocaleString()}`, first >= 0 ? `First difference at byte ${first.toLocaleString()} (0x${first.toString(16)})` : 'One file is a prefix of the other']), '', `SHA-256 A: ${await sha(fa)}`, `SHA-256 B: ${await sha(fb)}`].join('\n') };
  } },
  encrypt: { action: 'Encrypt and save', fields: [['pass', 'Password', '', 'password']], note: 'AES-256-GCM with a key derived from your password. There is no recovery if you forget the password.', run: async ([f], v) => {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(v.pass, salt), await f.arrayBuffer());
    return { files: [{ name: f.name + '.enc', blob: new Blob([MAGIC as BlobPart, salt as BlobPart, iv as BlobPart, ct]) }], text: `Encrypted ${f.name} (${fmtBytes(f.size)})` };
  } },
  decrypt: { action: 'Decrypt and save', fields: [['pass', 'Password', '', 'password']], note: 'Opens files made with Encrypt File in this app.', run: async ([f], v) => {
    const all = new Uint8Array(await f.arrayBuffer());
    if (all.length < 34 || MAGIC.some((b, i) => all[i] !== b)) throw new Error('This file was not made with Encrypt File');
    try {
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(22, 34) }, await key(v.pass, all.slice(6, 22)), all.slice(34));
      return { files: [{ name: f.name.replace(/\.enc$/i, '') || 'decrypted', blob: new Blob([pt]) }], text: `Decrypted ${fmtBytes(pt.byteLength)}` };
    } catch (e) { throw new Error((e as Error).message === 'Enter a password first' ? 'Enter a password first' : 'Wrong password, or the file is damaged'); }
  } },
};

export default function FileOps({ mode }: { mode: Mode }) {
  const cfg = CFG[mode];
  const [files, setFiles] = useState<File[]>([]);
  const [v, setV] = useState<V>(() => Object.fromEntries((cfg.fields || []).map((f) => [f[0], f[2]])));
  const [res, setRes] = useState<Res | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true); setError(''); setRes(null);
    try {
      const out = await cfg.run(files, v);
      setRes(out);
      if (out.files) { if (out.zip) await saveZip(out.files, out.zip); else out.files.forEach((f) => download(f.blob, f.name)); }
    } catch (e) { setError((e as Error).message || 'Could not process those files'); }
    setBusy(false);
  };
  return (
    <div className="stack">
      <FileDrop multiple={cfg.multi} folder={cfg.folder} label={cfg.folder ? 'Click to choose a folder' : undefined} onFiles={(f) => { setRes(null); setError(''); setFiles((cur) => (cfg.multi ? [...cur, ...f] : f)); }} />
      {files.length > 0 && <div className="bar"><span className="note">{files.length} file{files.length > 1 ? 's' : ''}: {files.slice(0, 6).map((f) => f.name).join(', ')}{files.length > 6 ? ', ...' : ''}</span><button className="btn" onClick={() => { setFiles([]); setRes(null); }}>Clear</button></div>}
      {cfg.fields && (
        <div className="opts">
          {cfg.fields.map(([k, label, , kind]) => <label key={k} className="grow">{label}<input type={kind === 'password' ? 'password' : 'text'} value={v[k]} autoComplete="new-password" onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>)}
        </div>
      )}
      {cfg.note && <p className="note">{cfg.note}</p>}
      {error && <p className="error">{error}</p>}
      <div className="bar">
        <button className="btn primary" disabled={busy || files.length < (cfg.min || 1)} onClick={run}>{busy ? 'Working...' : cfg.action}</button>
        {res?.text && <button className="btn" onClick={() => navigator.clipboard.writeText(res.text!)}>Copy result</button>}
      </div>
      {res?.text && <pre className="out">{res.text}</pre>}
    </div>
  );
}
