import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import FileDrop from '../../components/FileDrop';
import { canvas, saveZip, toBlob } from '../../lib/image';
import { diffLines, type DiffLine } from '../../lib/diff';
import { baseName, download, fmtBytes } from '../../lib/util';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

type Mode = 'compare' | 'html' | 'present' | 'blank' | 'images';
const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
const open = async (f: File) => { try { return await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise; } catch (e) { throw new Error(/password/i.test(String(e)) ? `${f.name} is password protected` : `${f.name} could not be opened`); } };
async function texts(f: File): Promise<string[]> {
  const doc = await open(f), out: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, 300); i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    out.push(tc.items.map((it: any) => ('str' in it ? it.str + (it.hasEOL ? '\n' : '') : '')).join('').replace(/[ \t]+\n/g, '\n').trim());
  }
  return out;
}
async function render(page: any, scale: number) {
  const vp = page.getViewport({ scale }), c = document.createElement('canvas');
  c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: x, viewport: vp, canvas: c } as any).promise;
  return c;
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function Compare() {
  const [files, setFiles] = useState<File[]>([]);
  const [diff, setDiff] = useState<DiffLine[] | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let dead = false;
    setDiff(null); setError('');
    if (files.length < 2) return;
    (async () => {
      try {
        const [a, b] = await Promise.all(files.slice(0, 2).map(texts)), join = (p: string[]) => p.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join('\n');
        const ta = join(a), tb = join(b);
        if (ta.split('\n').length * tb.split('\n').length > 16_000_000) throw new Error('These documents are too long to compare in the browser');
        const d = diffLines(ta, tb);
        if (!dead) { setDiff(d); setNote(`${files[0].name}: ${a.length} pages · ${files[1].name}: ${b.length} pages · ${d.filter((x) => x.type === 'add').length} lines added, ${d.filter((x) => x.type === 'del').length} removed`); }
      } catch (e) { if (!dead) setError((e as Error).message); }
    })();
    return () => { dead = true; };
  }, [files]);
  return (
    <div className="stack">
      <FileDrop multiple accept="application/pdf,.pdf" label="Drop two PDFs here" onFiles={(f) => setFiles((cur) => [...cur, ...f.filter(isPdf)].slice(-2))} />
      {files.length > 0 && <div className="bar"><span className="note">{files.map((f, i) => `${i ? 'New' : 'Old'}: ${f.name}`).join(' · ')}</span><button className="btn" onClick={() => setFiles([])}>Clear</button></div>}
      <p className="note">Compares the text of the two documents. Changes to images, layout or fonts are not detected.</p>
      {error && <p className="error">{error}</p>}
      {diff && <>
        <p className="note">{note}</p>
        {diff.every((l) => l.type === 'same') ? <p className="note">The text of both documents is identical.</p> : <pre className="out diff">{diff.map((l, i) => <div key={i} className={l.type}>{l.type === 'add' ? '+ ' : l.type === 'del' ? '- ' : '  '}{l.text}</div>)}</pre>}
      </>}
    </div>
  );
}

function ToHtml() {
  const [file, setFile] = useState<File | null>(null);
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let dead = false;
    setHtml(''); setError('');
    if (!file) return;
    texts(file).then((pages) => {
      if (dead) return;
      const body = pages.map((t, i) => `<section data-page="${i + 1}">\n${t.split(/\n\s*\n|\n(?=[A-Z0-9•\-])/).map((p) => p.trim()).filter(Boolean).map((p) => `  <p>${esc(p).replace(/\n/g, ' ')}</p>`).join('\n')}\n</section>`).join('\n');
      setHtml(`<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>${esc(baseName(file.name))}</title>\n<style>body{font:16px/1.6 Georgia,serif;max-width:44em;margin:2em auto;padding:0 1em}section{border-bottom:1px solid #ddd;padding:1em 0}</style>\n</head>\n<body>\n${body}\n</body>\n</html>`);
    }).catch((e) => { if (!dead) setError(e.message); });
    return () => { dead = true; };
  }, [file]);
  return (
    <div className="stack">
      <FileDrop accept="application/pdf,.pdf" label="Drop a PDF here" onFiles={([f]) => (isPdf(f) ? setFile(f) : setError('That is not a PDF file'))} />
      <p className="note">Produces simple HTML from the text of each page. Layout, images and tables are not reproduced.</p>
      {error && <p className="error">{error}</p>}
      {html && <>
        <textarea className="io tall" readOnly value={html} aria-label="HTML" />
        <div className="bar"><button className="btn primary" onClick={() => download(html, `${baseName(file!.name)}.html`, 'text/html')}>Save .html</button><button className="btn" onClick={() => navigator.clipboard.writeText(html)}>Copy</button></div>
      </>}
    </div>
  );
}

function Present() {
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<any>(null);
  const [n, setN] = useState(1);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!file) return; let dead = false; setError(''); open(file).then((d) => { if (!dead) { setDoc(d); setN(1); } }).catch((e) => { if (!dead) setError(e.message); }); return () => { dead = true; }; }, [file]);
  useEffect(() => {
    if (!doc) return;
    let dead = false;
    doc.getPage(n).then((p: any) => render(p, 2.2)).then((c: HTMLCanvasElement) => c.toBlob((b) => { if (b && !dead) setUrl((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(b); }); }, 'image/jpeg', 0.92));
    return () => { dead = true; };
  }, [doc, n]);
  useEffect(() => {
    if (!doc) return;
    const h = (e: KeyboardEvent) => {
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); setN((k) => Math.min(doc.numPages, k + 1)); }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); setN((k) => Math.max(1, k - 1)); }
      if (e.key === 'Home') setN(1);
      if (e.key === 'End') setN(doc.numPages);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [doc]);
  return (
    <div className="stack">
      <FileDrop accept="application/pdf,.pdf" label="Drop a PDF to present" onFiles={([f]) => (isPdf(f) ? setFile(f) : setError('That is not a PDF file'))} />
      {error && <p className="error">{error}</p>}
      {doc && <>
        <div className="bar">
          <button className="btn" disabled={n <= 1} onClick={() => setN(n - 1)}>Previous</button>
          <span className="note">Slide {n} of {doc.numPages}</span>
          <button className="btn" disabled={n >= doc.numPages} onClick={() => setN(n + 1)}>Next</button>
          <button className="btn primary" onClick={() => stage.current?.requestFullscreen?.()}>Full screen</button>
          <span className="note">Arrow keys and Space change slides. Esc leaves full screen.</span>
        </div>
        <div ref={stage} className="slide" onClick={() => setN((k) => Math.min(doc.numPages, k + 1))}>{url && <img src={url} alt={`Slide ${n}`} />}</div>
      </>}
    </div>
  );
}

function Blank() {
  const [file, setFile] = useState<File | null>(null);
  const [ink, setInk] = useState<number[] | null>(null);
  const [limit, setLimit] = useState(0.05);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let dead = false;
    setInk(null); setError('');
    if (!file) return;
    setBusy(true);
    (async () => {
      try {
        const doc = await open(file), out: number[] = [];
        for (let i = 1; i <= doc.numPages && !dead; i++) {
          const c = await render(await doc.getPage(i), 0.35), d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
          let dark = 0;
          for (let k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] < 690) dark++;
          out.push((dark / (d.length / 4)) * 100);
        }
        if (!dead) setInk(out);
      } catch (e) { if (!dead) setError((e as Error).message); }
      if (!dead) setBusy(false);
    })();
    return () => { dead = true; };
  }, [file]);
  const blanks = ink ? ink.map((v, i) => (v <= limit ? i : -1)).filter((i) => i >= 0) : [];
  const remove = async () => {
    const { PDFDocument } = await import('pdf-lib'), src = await PDFDocument.load(await file!.arrayBuffer()), out = await PDFDocument.create();
    (await out.copyPages(src, src.getPageIndices().filter((i) => !blanks.includes(i)))).forEach((p) => out.addPage(p));
    download(new Blob([(await out.save()) as BlobPart], { type: 'application/pdf' }), `${baseName(file!.name)}-no-blanks.pdf`);
  };
  return (
    <div className="stack">
      <FileDrop accept="application/pdf,.pdf" label="Drop a PDF here" onFiles={([f]) => (isPdf(f) ? setFile(f) : setError('That is not a PDF file'))} />
      {error && <p className="error">{error}</p>}
      {busy && <p className="note">Checking each page...</p>}
      {ink && file && <>
        <div className="opts"><label>Treat a page as blank below {limit}% ink<input type="range" className="long" min={0} max={1} step={0.01} value={limit} onChange={(e) => setLimit(+e.target.value)} /></label></div>
        <p className="note">{file.name} · {fmtBytes(file.size)} · {ink.length} pages · {blanks.length ? `blank: ${blanks.map((i) => i + 1).join(', ')}` : 'no blank pages found'}</p>
        <p className="note">Raise the limit for scans with specks or faint show-through. Check the page list before saving.</p>
        <div className="bar"><button className="btn primary" disabled={!blanks.length || blanks.length === ink.length} onClick={remove}>Remove {blanks.length} blank page{blanks.length === 1 ? '' : 's'}</button></div>
      </>}
    </div>
  );
}

/* ---------- embedded images ---------- */
interface Found { name: string; blob: Blob; url: string; w: number; h: number }

/** Undoes the PNG or TIFF row prediction that PDF writers apply before compressing pixel data. */
export function unpredict(data: Uint8Array, predictor: number, colors: number, bpc: number, columns: number): Uint8Array {
  if (predictor < 2) return data;
  const bpp = Math.max(1, (colors * bpc) >> 3), rowLen = Math.ceil((columns * colors * bpc) / 8);
  if (predictor === 2) {
    const out = data.slice();
    for (let r = 0; r * rowLen < out.length; r++) for (let i = r * rowLen + bpp; i < Math.min(out.length, (r + 1) * rowLen); i++) out[i] = (out[i] + out[i - bpp]) & 255;
    return out;
  }
  const rows = Math.floor(data.length / (rowLen + 1)), out = new Uint8Array(rows * rowLen);
  for (let r = 0; r < rows; r++) {
    const ft = data[r * (rowLen + 1)], src = r * (rowLen + 1) + 1, dst = r * rowLen;
    for (let i = 0; i < rowLen; i++) {
      const a = i >= bpp ? out[dst + i - bpp] : 0, b = r ? out[dst - rowLen + i] : 0, c = r && i >= bpp ? out[dst - rowLen + i - bpp] : 0, x = data[src + i];
      let v = x;
      if (ft === 1) v = x + a;
      else if (ft === 2) v = x + b;
      else if (ft === 3) v = x + ((a + b) >> 1);
      else if (ft === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      out[dst + i] = v & 255;
    }
  }
  return out;
}

async function pdfImages(file: File) {
  let doc: PDFDocument;
  try { doc = await PDFDocument.load(await file.arrayBuffer()); } catch (e) { throw new Error(/encrypt|password/i.test(String(e)) ? `${file.name} is password protected. Unlock it first.` : `${file.name} could not be opened`); }
  const found: Found[] = [], skipped: string[] = [];
  const num = (d: PDFDict, k: string) => { const v = d.lookup(PDFName.of(k)); return v instanceof PDFNumber ? v.asNumber() : 0; };
  const csName = (cs: unknown) => (cs instanceof PDFArray ? cs.get(0).toString() : cs ? String(cs) : '/DeviceGray');
  const compsOf = (cs: unknown): number => { const k = csName(cs); if (/Gray/.test(k)) return 1; if (/CMYK/.test(k)) return 4; if (k === '/ICCBased' && cs instanceof PDFArray) { const s = cs.lookup(1); return s instanceof PDFRawStream ? num(s.dict, 'N') || 3 : 3; } return 3; };
  let n = 0;
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream) || o.dict.get(PDFName.of('Subtype'))?.toString() !== '/Image') continue;
    if (++n > 500) { skipped.push('Stopped after 500 images'); break; }
    const d = o.dict, w = num(d, 'Width'), h = num(d, 'Height'), bpc = num(d, 'BitsPerComponent') || 1, fl = d.lookup(PDFName.of('Filter'));
    const filters = fl instanceof PDFArray ? fl.asArray().map(String) : fl ? [String(fl)] : [], label = `Image ${n} (${w} x ${h})`, base = `${baseName(file.name)}-image-${String(n).padStart(3, '0')}`;
    const add = (blob: Blob, ext: string) => found.push({ name: `${base}.${ext}`, blob, url: URL.createObjectURL(blob), w, h });
    try {
      if (filters.length === 1 && filters[0] === '/DCTDecode') { add(new Blob([o.contents as BlobPart], { type: 'image/jpeg' }), 'jpg'); continue; }
      if (filters.some((f) => /DCT|JPX|CCITT|JBIG2/.test(f))) { skipped.push(`${label}: stored as ${filters.join(' + ').replace(/\//g, '')}, which this tool cannot convert`); continue; }
      if (!w || !h || w * h > 50_000_000 || ![1, 2, 4, 8].includes(bpc)) { skipped.push(`${label}: unsupported size or bit depth`); continue; }
      let data: Uint8Array = decodePDFRawStream(o).decode();
      const cs = d.lookup(PDFName.of('ColorSpace')), kind = csName(cs), indexed = kind === '/Indexed' && cs instanceof PDFArray;
      let palette: Uint8Array | null = null, palComps = 3;
      if (indexed) { const lk = cs.lookup(3) as any; palette = lk instanceof PDFRawStream ? decodePDFRawStream(lk).decode() : lk.asBytes(); palComps = compsOf(cs.lookup(1)); }
      const comps = indexed ? 1 : compsOf(cs);
      let dp = d.lookup(PDFName.of('DecodeParms'));
      if (dp instanceof PDFArray) dp = dp.lookup(dp.size() - 1);
      if (dp instanceof PDFDict) data = unpredict(data, num(dp, 'Predictor'), num(dp, 'Colors') || 1, num(dp, 'BitsPerComponent') || 8, num(dp, 'Columns') || w);
      const rowBytes = Math.ceil((w * comps * bpc) / 8);
      if (data.length < rowBytes * h) { skipped.push(`${label}: pixel data is shorter than expected`); continue; }
      const c = canvas(w, h), x = c.getContext('2d')!, img = x.createImageData(w, h), max = (1 << bpc) - 1;
      const sample = (row: number, k: number) => { if (bpc === 8) return data[row + k]; const bit = k * bpc; return (data[row + (bit >> 3)] >> (8 - bpc - (bit & 7))) & max; };
      const rgb = (v: number[], count: number, scale: number) => (count === 1 ? [v[0] * scale, v[0] * scale, v[0] * scale] : count === 4 ? [255 - Math.min(255, (v[0] + v[3]) * scale), 255 - Math.min(255, (v[1] + v[3]) * scale), 255 - Math.min(255, (v[2] + v[3]) * scale)] : [v[0] * scale, v[1] * scale, v[2] * scale]);
      for (let y = 0; y < h; y++) for (let px = 0; px < w; px++) {
        const row = y * rowBytes, at = (y * w + px) * 4;
        let out: number[];
        if (palette) { const i = sample(row, px) * palComps; out = rgb([palette[i], palette[i + 1], palette[i + 2], palette[i + 3]], palComps, 1); }
        else out = rgb(Array.from({ length: comps }, (_, k) => sample(row, px * comps + k)), comps, 255 / max);
        img.data[at] = out[0]; img.data[at + 1] = out[1]; img.data[at + 2] = out[2]; img.data[at + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      add(await toBlob(c, 'image/png'), 'png');
    } catch { skipped.push(`${label}: could not be decoded`); }
  }
  return { found, skipped, total: n };
}

function ImagesOut() {
  const [file, setFile] = useState<File | null>(null);
  const [res, setRes] = useState<Awaited<ReturnType<typeof pdfImages>> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!file) return;
    let dead = false;
    setRes(null); setError(''); setBusy(true);
    pdfImages(file).then((r) => { if (!dead) setRes(r); else r.found.forEach((f) => URL.revokeObjectURL(f.url)); }).catch((e) => { if (!dead) setError(e.message); }).finally(() => { if (!dead) setBusy(false); });
    return () => { dead = true; };
  }, [file]);
  return (
    <div className="stack">
      <FileDrop accept="application/pdf,.pdf" label="Drop a PDF here" onFiles={([f]) => (isPdf(f) ? setFile(f) : setError('That is not a PDF file'))} />
      <p className="note">Saves the pictures stored inside the PDF at their original resolution. Text and vector drawings are not images and are not extracted.</p>
      {error && <p className="error">{error}</p>}
      {busy && <p className="note">Reading images...</p>}
      {res && file && (
        <>
          <p className="note">{file.name} · {res.total} image{res.total === 1 ? '' : 's'} found, {res.found.length} extracted{res.skipped.length ? `, ${res.skipped.length} skipped` : ''}</p>
          {res.found.length > 0 && <div className="bar"><button className="btn primary" onClick={() => (res.found.length === 1 ? download(res.found[0].blob, res.found[0].name) : saveZip(res.found, `${baseName(file.name)}-images.zip`))}>{res.found.length === 1 ? 'Save image' : `Save all ${res.found.length} as ZIP`}</button></div>}
          <ul className="files">
            {res.found.map((f) => <li key={f.url}>{/\.(png|jpg)$/.test(f.name) && <img src={f.url} alt="" />}<div><strong>{f.name}</strong><span>{f.w} x {f.h} · {fmtBytes(f.blob.size)}</span></div><button className="btn" onClick={() => download(f.blob, f.name)}>Save</button></li>)}
          </ul>
          {res.skipped.length > 0 && <pre className="out">{res.skipped.join('\n')}</pre>}
          {!res.total && <p className="note">This PDF contains no embedded images.</p>}
        </>
      )}
    </div>
  );
}

export default function PdfExtra({ mode }: { mode: Mode }) {
  if (mode === 'images') return <ImagesOut />;
  return mode === 'compare' ? <Compare /> : mode === 'html' ? <ToHtml /> : mode === 'present' ? <Present /> : <Blank />;
}
