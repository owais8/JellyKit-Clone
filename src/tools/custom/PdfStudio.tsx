import { useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import FileDrop from '../../components/FileDrop';
import { download, fmtBytes } from '../../lib/util';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

interface Item { id: number; file: number; page: number; rot: number; thumb: string; label: string }
let nextId = 1;

export default function PdfStudio() {
  const [files, setFiles] = useState<File[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [mark, setMark] = useState('');
  const [numbers, setNumbers] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const drag = useRef<number | null>(null);

  const add = async (incoming: File[]) => {
    setError(''); setInfo(''); setBusy(true);
    const start = files.length, ok = incoming.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    if (!ok.length) { setBusy(false); return setError('Those are not PDF files'); }
    setFiles((cur) => [...cur, ...ok]);
    for (const [k, f] of ok.entries()) {
      try {
        const doc = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise;
        for (let p = 1; p <= Math.min(doc.numPages, 400); p++) {
          const page = await doc.getPage(p), vp = page.getViewport({ scale: 0.3 }), c = document.createElement('canvas');
          c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
          const x = c.getContext('2d')!;
          x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: x, viewport: vp, canvas: c } as any).promise;
          const item: Item = { id: nextId++, file: start + k, page: p - 1, rot: 0, thumb: c.toDataURL('image/jpeg', 0.7), label: `${f.name.replace(/\.pdf$/i, '').slice(0, 14)} p${p}` };
          setItems((cur) => [...cur, item]);
        }
      } catch (e) { setError(/password/i.test(String(e)) ? `${f.name} is password protected. Unlock it first.` : `${f.name} could not be opened.`); }
    }
    setBusy(false);
  };

  const sel = (fn: (it: Item) => Item | Item[] | null) => setItems((cur) => cur.flatMap((it) => (picked.has(it.id) ? fn(it) ?? [] : it)));
  const shift = (by: number) => setItems((cur) => {
    const out = [...cur], idx = out.map((it, i) => (picked.has(it.id) ? i : -1)).filter((i) => i >= 0);
    for (const i of by < 0 ? idx : idx.reverse()) { const j = i + by; if (j < 0 || j >= out.length || picked.has(out[j].id)) continue; [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  });
  const drop = (onto: number) => setItems((cur) => {
    const from = cur.findIndex((it) => it.id === drag.current), to = cur.findIndex((it) => it.id === onto);
    if (from < 0 || to < 0 || from === to) return cur;
    const out = [...cur], [moved] = out.splice(from, 1);
    out.splice(to, 0, moved);
    return out;
  });

  const save = async () => {
    setBusy(true); setError(''); setInfo('');
    try {
      const out = await PDFDocument.create(), cache = new Map<number, PDFDocument>(), font = await out.embedFont(StandardFonts.Helvetica);
      for (const [i, it] of items.entries()) {
        if (!cache.has(it.file)) cache.set(it.file, await PDFDocument.load(await files[it.file].arrayBuffer()));
        const [page] = await out.copyPages(cache.get(it.file)!, [it.page]);
        if (it.rot) page.setRotation(degrees((page.getRotation().angle + it.rot) % 360));
        out.addPage(page);
        const { width, height } = page.getSize(), flat = page.getRotation().angle % 360 === 0;
        if (mark.trim() && flat) { const size = Math.min(72, (width * 1.1) / Math.max(4, mark.length)), w = font.widthOfTextAtSize(mark, size), r = Math.PI / 4; page.drawText(mark, { x: width / 2 - (w / 2) * Math.cos(r) + (size / 3) * Math.sin(r), y: height / 2 - (w / 2) * Math.sin(r) - (size / 3) * Math.cos(r), size, font, color: rgb(0.76, 0.22, 0.1), opacity: 0.18, rotate: degrees(45) }); }
        if (numbers && flat) { const t = `${i + 1} / ${items.length}`; page.drawText(t, { x: (width - font.widthOfTextAtSize(t, 10)) / 2, y: 24, size: 10, font, color: rgb(0.25, 0.25, 0.25) }); }
      }
      const bytes = await out.save();
      download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), 'studio.pdf');
      setInfo(`Saved studio.pdf: ${items.length} pages, ${fmtBytes(bytes.length)}.${mark.trim() || numbers ? ' Watermark and numbers are skipped on rotated pages.' : ''}`);
    } catch (e) { setError((e as Error).message || 'Could not build the PDF'); }
    setBusy(false);
  };

  const any = picked.size > 0;
  return (
    <div className="stack">
      <FileDrop multiple noPending={false} accept="application/pdf,.pdf" label={items.length ? 'Drop more PDFs to add their pages' : 'Drop one or more PDFs'} onFiles={add} />
      {error && <p className="error">{error}</p>}
      {items.length > 0 && (
        <>
          <div className="toolbar">
            <button className="btn" onClick={() => setPicked(new Set(any ? [] : items.map((i) => i.id)))}>{any ? 'Select none' : 'Select all'}</button>
            <button className="btn" disabled={!any} onClick={() => sel((it) => ({ ...it, rot: (it.rot + 90) % 360 }))}>Rotate</button>
            <button className="btn" disabled={!any} onClick={() => shift(-1)}>Move earlier</button>
            <button className="btn" disabled={!any} onClick={() => shift(1)}>Move later</button>
            <button className="btn" disabled={!any} onClick={() => sel((it) => [it, { ...it, id: nextId++ }])}>Duplicate</button>
            <button className="btn" disabled={!any || picked.size >= items.length} onClick={() => { sel(() => null); setPicked(new Set()); }}>Delete</button>
            <button className="btn" onClick={() => setItems((cur) => [...cur].reverse())}>Reverse all</button>
            <span className="note">{items.length} pages{any ? ` · ${picked.size} selected` : ''}{busy ? ' · working...' : ''}</span>
          </div>
          <div className="pagegrid">
            {items.map((it, i) => (
              <button key={it.id} className={picked.has(it.id) ? 'on' : undefined} draggable title={it.label}
                onClick={() => setPicked((cur) => { const s = new Set(cur); if (s.has(it.id)) s.delete(it.id); else s.add(it.id); return s; })}
                onDragStart={() => { drag.current = it.id; }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); drop(it.id); }}>
                <img src={it.thumb} alt="" style={{ transform: `rotate(${it.rot}deg)` }} draggable={false} />
                <span>{i + 1}</span>
              </button>
            ))}
          </div>
          <div className="opts">
            <label className="grow">Watermark text (optional)<input type="text" value={mark} placeholder="DRAFT" onChange={(e) => setMark(e.target.value)} /></label>
            <label className="check"><input type="checkbox" checked={numbers} onChange={(e) => setNumbers(e.target.checked)} />Add page numbers</label>
          </div>
          <div className="bar">
            <button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Working...' : 'Save PDF'}</button>
            <button className="btn" onClick={() => { setItems([]); setFiles([]); setPicked(new Set()); }}>Start over</button>
            <span className="note">Click pages to select them. Drag a page onto another to move it there.</span>
          </div>
          <p className="note">To draw, add text, sign or redact, open the saved file in PDF Editor.</p>
          {info && <p className="note">{info}</p>}
        </>
      )}
    </div>
  );
}
