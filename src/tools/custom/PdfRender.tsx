import { useEffect, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import FileDrop from '../../components/FileDrop';
import { EXT, saveZip, toBlob } from '../../lib/image';
import { baseName, download, fmtBytes } from '../../lib/util';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

type Mode = 'images' | 'viewer' | 'text';
interface Page { n: number; url: string; blob: Blob; w: number; h: number }
const CAP = 200;

export default function PdfRender({ mode, format = 'image/png' }: { mode: Mode; format?: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [type, setType] = useState(format);
  const [scale, setScale] = useState(mode === 'viewer' ? 1.5 : 2);
  const [pages, setPages] = useState<Page[]>([]);
  const [text, setText] = useState('');
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let dead = false;
    const made: string[] = [];
    if (!file) return;
    setBusy(true); setError(''); setPages([]); setText('');
    (async () => {
      try {
        const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
        setTotal(doc.numPages);
        const parts: string[] = [];
        for (let i = 1; i <= Math.min(doc.numPages, CAP) && !dead; i++) {
          const page = await doc.getPage(i);
          if (mode === 'text') {
            const tc = await page.getTextContent();
            parts.push(tc.items.map((it: any) => ('str' in it ? it.str + (it.hasEOL ? '\n' : '') : '')).join(''));
            continue;
          }
          const vp = page.getViewport({ scale }), c = document.createElement('canvas');
          c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
          const x = c.getContext('2d')!;
          x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: x, viewport: vp, canvas: c } as any).promise;
          const blob = await toBlob(c, mode === 'viewer' ? 'image/jpeg' : type, 0.9), url = URL.createObjectURL(blob);
          made.push(url);
          if (!dead) setPages((cur) => [...cur, { n: i, url, blob, w: c.width, h: c.height }]);
        }
        if (!dead && mode === 'text') setText(parts.join('\n\n').replace(/[ \t]+\n/g, '\n').trim());
        await (doc as any).destroy?.();
      } catch (e) {
        if (!dead) setError(/password/i.test(String(e)) ? 'This PDF is password protected' : 'Could not open that PDF. It may be damaged.');
      }
      if (!dead) setBusy(false);
    })();
    return () => { dead = true; made.forEach((u) => URL.revokeObjectURL(u)); };
  }, [file, type, scale, mode]);

  const name = (p: Page) => `${baseName(file!.name)}-page-${String(p.n).padStart(3, '0')}.${EXT[type]}`;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return (
    <div className="stack">
      <FileDrop accept="application/pdf,.pdf" label="Drop a PDF here" onFiles={([f]) => (f.type === 'application/pdf' || /\.pdf$/i.test(f.name) ? setFile(f) : setError('That is not a PDF file'))} />
      {mode !== 'text' && (
        <div className="opts">
          {mode === 'images' && <label>Format<select value={type} onChange={(e) => setType(e.target.value)}><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option></select></label>}
          <label>{mode === 'viewer' ? 'Zoom' : 'Resolution'}
            <select value={scale} onChange={(e) => setScale(+e.target.value)}>
              <option value={1}>{mode === 'viewer' ? '100%' : '72 DPI'}</option><option value={1.5}>{mode === 'viewer' ? '150%' : '108 DPI'}</option><option value={2}>{mode === 'viewer' ? '200%' : '144 DPI'}</option><option value={3}>{mode === 'viewer' ? '300%' : '216 DPI'}</option>{mode === 'images' && <option value={4.17}>300 DPI</option>}
            </select>
          </label>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {file && <p className="note">{file.name} · {fmtBytes(file.size)} · {total} pages{busy ? ' · working...' : ''}{total > CAP ? ` · only the first ${CAP} pages are processed` : ''}</p>}
      {mode === 'text' && text && (
        <>
          <p className="note">{words.toLocaleString()} words · {text.length.toLocaleString()} characters · about {Math.max(1, Math.round(words / 230))} min to read</p>
          <textarea className="io tall" readOnly value={text} aria-label="Extracted text" />
          <div className="bar">
            <button className="btn primary" onClick={() => download(text, `${baseName(file!.name)}.txt`)}>Save as .txt</button>
            <button className="btn" onClick={() => navigator.clipboard.writeText(text)}>Copy text</button>
          </div>
        </>
      )}
      {mode === 'text' && file && !busy && !text && !error && <p className="note">No selectable text found. This PDF is probably a scan, which needs OCR.</p>}
      {mode === 'viewer' && <div className="pdfpages">{pages.map((p) => <img key={p.n} src={p.url} alt={`Page ${p.n}`} style={{ aspectRatio: `${p.w} / ${p.h}` }} />)}</div>}
      {mode === 'images' && pages.length > 0 && (
        <>
          <div className="bar">
            <button className="btn primary" disabled={busy} onClick={() => (pages.length === 1 ? download(pages[0].blob, name(pages[0])) : saveZip(pages.map((p) => ({ name: name(p), blob: p.blob })), `${baseName(file!.name)}-pages.zip`))}>{pages.length === 1 ? 'Save image' : `Save all ${pages.length} as ZIP`}</button>
          </div>
          <ul className="files">
            {pages.map((p) => (
              <li key={p.n}><img src={p.url} alt="" /><div><strong>Page {p.n}</strong><span>{p.w} x {p.h} · {fmtBytes(p.blob.size)}</span></div><button className="btn" onClick={() => download(p.blob, name(p))}>Save</button></li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
