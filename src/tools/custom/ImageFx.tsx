import { useEffect, useRef, useState } from 'react';
import FileDrop from '../../components/FileDrop';
import { EXT, loadImage, saveZip, toBlob, type Cv } from '../../lib/image';
import { baseName, download, fmtBytes } from '../../lib/util';
import { FX } from './fxDefs';

export default function ImageFx({ fx, init }: { fx: string; init?: Record<string, unknown> }) {
  const def = FX[fx];
  const [files, setFiles] = useState<File[]>([]);
  const [p, setP] = useState<Record<string, any>>(() => ({ ...Object.fromEntries(def.params.map((x) => [x.key, x.default])), ...init }));
  const [type, setType] = useState('image/png');
  const [preview, setPreview] = useState<{ url: string; blob: Blob; w: number; h: number } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const first = useRef<{ file: File; cv: Cv } | null>(null);
  const out = def.alpha ? 'image/png' : type;

  useEffect(() => {
    let dead = false;
    if (!files.length) { setPreview(null); return; }
    setBusy(true);
    const id = setTimeout(async () => {
      try {
        if (first.current?.file !== files[0]) first.current = { file: files[0], cv: await loadImage(files[0]) };
        const cv = def.apply(first.current.cv, p), blob = await toBlob(cv, out);
        if (dead) return;
        setPreview((old) => { if (old) URL.revokeObjectURL(old.url); return { url: URL.createObjectURL(blob), blob, w: cv.width, h: cv.height }; });
        setError('');
      } catch (e) { if (!dead) setError((e as Error).message || 'Could not process that image'); }
      if (!dead) setBusy(false);
    }, 160);
    return () => { dead = true; clearTimeout(id); };
  }, [files, p, out, def]);

  const nameOf = (f: File) => `${baseName(f.name)}-${fx}.${EXT[out]}`;
  const save = async () => {
    if (files.length === 1 && preview) return download(preview.blob, nameOf(files[0]));
    setBusy(true);
    try {
      const done: { name: string; blob: Blob }[] = [];
      for (const f of files) done.push({ name: nameOf(f), blob: await toBlob(def.apply(await loadImage(f), p), out) });
      await saveZip(done, `${fx}.zip`);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  return (
    <div className="stack">
      <FileDrop multiple accept="image/*" label="Drop images here" onFiles={(f) => { const ok = f.filter((x) => x.type.startsWith('image/') || /\.(svg|avif|heic)$/i.test(x.name)); if (ok.length) setFiles(ok); else setError('Those are not images'); }} />
      {(def.params.length > 0 || !def.alpha) && (
        <div className="opts">
          {def.params.map((x) => (
            <label key={x.key} className={x.type === 'text' ? 'grow' : undefined}>{x.label}{x.type === 'range' ? ` ${p[x.key]}` : ''}
              {x.type === 'range' ? <input type="range" min={x.min} max={x.max} step={x.step} value={p[x.key]} onChange={(e) => setP({ ...p, [x.key]: +e.target.value })} />
                : x.type === 'select' ? <select value={p[x.key]} onChange={(e) => setP({ ...p, [x.key]: e.target.value })}>{x.choices!.map((c) => <option key={c}>{c}</option>)}</select>
                : x.type === 'color' ? <input type="color" className="colorbox" value={p[x.key]} onChange={(e) => setP({ ...p, [x.key]: e.target.value })} />
                : <input type="text" value={p[x.key]} onChange={(e) => setP({ ...p, [x.key]: e.target.value })} />}
            </label>
          ))}
          {!def.alpha && (
            <label>Save as
              <select value={type} onChange={(e) => setType(e.target.value)}><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option></select>
            </label>
          )}
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {preview && (
        <>
          <div className="stagebox"><img src={preview.url} alt="Result preview" /></div>
          <div className="bar">
            <button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Working...' : files.length > 1 ? `Save all ${files.length} as ZIP` : 'Save image'}</button>
            <span className="note">{preview.w} x {preview.h} · {fmtBytes(preview.blob.size)}{files.length > 1 ? ` · preview shows ${files[0].name}` : ''}</span>
          </div>
        </>
      )}
    </div>
  );
}
