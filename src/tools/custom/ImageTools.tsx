import { useEffect, useState } from 'react';
import FileDrop from '../../components/FileDrop';
import { baseName, download, fmtBytes } from '../../lib/util';
import { loadImage } from '../../lib/image';

type Mode = 'convert' | 'compress' | 'resize' | 'strip';
interface Result { name: string; blob: Blob; url: string; w: number; h: number; before: number }

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

async function render(file: File, type: string, quality: number, maxW: number, maxH: number): Promise<Result> {
  const bmp = await loadImage(file);
  const k = Math.min(1, maxW ? maxW / bmp.width : 1, maxH ? maxH / bmp.height : 1);
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('This browser cannot encode ' + type))), type, quality));
  return { name: `${baseName(file.name)}.${EXT[blob.type] || 'png'}`, blob, url: URL.createObjectURL(blob), w, h, before: file.size };
}

export default function ImageTools({ mode, format }: { mode: Mode; format?: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const [type, setType] = useState(format ? format : mode === 'compress' ? 'image/webp' : mode === 'convert' ? 'image/png' : 'same');
  const [quality, setQuality] = useState(mode === 'compress' ? 0.7 : 0.9);
  const [maxW, setMaxW] = useState(mode === 'resize' ? 1280 : 0);
  const [maxH, setMaxH] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let dead = false;
    if (!files.length) { setResults([]); return; }
    setBusy(true); setError('');
    const id = setTimeout(async () => {
      try {
        const out = await Promise.all(files.map((f) => render(f, type === 'same' ? (EXT[f.type] ? f.type : 'image/png') : type, quality, maxW, maxH)));
        if (dead) return out.forEach((r) => URL.revokeObjectURL(r.url));
        setResults((old) => { old.forEach((r) => URL.revokeObjectURL(r.url)); return out; });
      } catch (e) { if (!dead) setError((e as Error).message || 'Could not read one of the images'); }
      if (!dead) setBusy(false);
    }, 200);
    return () => { dead = true; clearTimeout(id); };
  }, [files, type, quality, maxW, maxH]);

  const zipAll = async () => {
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    results.forEach((r) => zip.file(r.name, r.blob));
    download(await zip.generateAsync({ type: 'blob' }), 'images.zip');
  };

  const lossy = type !== 'image/png';
  return (
    <div className="stack">
      <FileDrop multiple accept="image/*" onFiles={(f) => setFiles(f.filter((x) => x.type.startsWith('image/') || /\.(svg|avif|bmp)$/i.test(x.name)))} label="Drop images here" />
      <div className="opts">
        <label>Format
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="same">Keep original</option>
            <option value="image/png">PNG</option>
            <option value="image/jpeg">JPEG</option>
            <option value="image/webp">WebP</option>
          </select>
        </label>
        {lossy && mode !== 'strip' && (
          <label>Quality {Math.round(quality * 100)}
            <input type="range" min={0.1} max={1} step={0.05} value={quality} onChange={(e) => setQuality(+e.target.value)} />
          </label>
        )}
        {mode !== 'strip' && <>
          <label>Max width <input type="number" min={0} value={maxW || ''} placeholder="any" onChange={(e) => setMaxW(+e.target.value || 0)} /></label>
          <label>Max height <input type="number" min={0} value={maxH || ''} placeholder="any" onChange={(e) => setMaxH(+e.target.value || 0)} /></label>
        </>}
      </div>
      {mode === 'strip' && <p className="note">The image is re-drawn and re-encoded, which drops EXIF, GPS and camera data. JPEG output is re-compressed at high quality, so it is not bit-identical to the original.</p>}
      {error && <p className="error">{error}</p>}
      {busy && <p className="note">Working...</p>}
      {results.length > 0 && <>
        <ul className="files">
          {results.map((r) => (
            <li key={r.url}>
              <img src={r.url} alt="" />
              <div><strong>{r.name}</strong><span>{r.w} x {r.h} · {fmtBytes(r.before)} to {fmtBytes(r.blob.size)} ({r.blob.size > r.before ? '+' : ''}{Math.round((r.blob.size / r.before - 1) * 100)}%)</span></div>
              <button className="btn" onClick={() => download(r.blob, r.name)}>Save</button>
            </li>
          ))}
        </ul>
        {results.length > 1 && <div><button className="btn primary" onClick={zipAll}>Save all as ZIP</button></div>}
      </>}
    </div>
  );
}
