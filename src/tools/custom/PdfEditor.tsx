import { useEffect, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFCheckBox, PDFDocument, PDFDropdown, PDFName, PDFRadioGroup, PDFTextField, degrees } from 'pdf-lib';
import Annotator, { AnnotBar, drawShapes, type Shape, type Tool } from '../../components/Annotator';
import FileDrop from '../../components/FileDrop';
import { canvas, loadImage, type Cv } from '../../lib/image';
import { baseName, download, fmtBytes } from '../../lib/util';
import { Pad } from './PdfTools';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

type Mode = 'edit' | 'annotate' | 'redact';
const VIEW = 1.5;
const TOOLS: Record<Mode, Tool[]> = { edit: ['text', 'img', 'pen', 'hl', 'arrow', 'rect', 'ellipse', 'box'], annotate: ['pen', 'hl', 'arrow', 'line', 'rect', 'ellipse', 'text'], redact: ['box'] };
interface Field { name: string; kind: 'text' | 'check' | 'choice'; options?: string[]; value: string }

async function renderPage(doc: any, n: number, scale: number): Promise<Cv> {
  const page = await doc.getPage(n), vp = page.getViewport({ scale }), c = canvas(vp.width, vp.height), x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: x, viewport: vp, canvas: c } as any).promise;
  return c;
}

export default function PdfEditor({ mode }: { mode: Mode }) {
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<any>(null);
  const [n, setN] = useState(1);
  const [base, setBase] = useState<Cv | null>(null);
  const [marks, setMarks] = useState<Record<number, Shape[]>>({});
  const [turn, setTurn] = useState<Record<number, number>>({});
  const [gone, setGone] = useState<number[]>([]);
  const [fields, setFields] = useState<Field[]>([]);
  const [tool, setTool] = useState<Tool | null>(mode === 'redact' ? 'box' : null);
  const [color, setColor] = useState(mode === 'redact' ? '#000000' : '#1d4ed8');
  const [size, setSize] = useState(3);
  const [text, setText] = useState('');
  const [stamp, setStamp] = useState<HTMLImageElement | Cv | null>(null);
  const [flatten, setFlatten] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!file) return;
    let dead = false;
    setError(''); setInfo(''); setMarks({}); setTurn({}); setGone([]); setN(1); setFields([]);
    (async () => {
      try {
        const bytes = await file.arrayBuffer(), d = await pdfjs.getDocument({ data: bytes.slice(0) }).promise;
        if (dead) return;
        setDoc(d);
        if (mode !== 'edit') return;
        const form = (await PDFDocument.load(bytes)).getForm();
        const list: Field[] = [];
        for (const f of form.getFields()) {
          if (f instanceof PDFTextField) list.push({ name: f.getName(), kind: 'text', value: f.getText() || '' });
          else if (f instanceof PDFCheckBox) list.push({ name: f.getName(), kind: 'check', value: f.isChecked() ? '1' : '' });
          else if (f instanceof PDFDropdown || f instanceof PDFRadioGroup) list.push({ name: f.getName(), kind: 'choice', options: f.getOptions(), value: (f instanceof PDFDropdown ? f.getSelected()[0] : f.getSelected()) || '' });
        }
        if (!dead) setFields(list);
      } catch (e) { if (!dead) setError(/password/i.test(String(e)) ? 'This PDF is password protected. Unlock it first.' : 'Could not open that PDF.'); }
    })();
    return () => { dead = true; };
  }, [file, mode]);

  useEffect(() => {
    if (!doc) return;
    let dead = false;
    renderPage(doc, n, VIEW).then((c) => { if (!dead) setBase(c); });
    return () => { dead = true; };
  }, [doc, n]);

  const shapes = marks[n] || [];
  const setShapes = (s: Shape[]) => setMarks((cur) => ({ ...cur, [n]: s }));
  const edits = Object.values(marks).reduce((a, s) => a + s.length, 0);

  const save = async () => {
    setBusy(true); setError(''); setInfo('');
    try {
      const out = await PDFDocument.load(await file!.arrayBuffer());
      if (mode === 'edit' && fields.length) {
        const form = out.getForm();
        for (const f of fields) {
          try {
            if (f.kind === 'text') form.getTextField(f.name).setText(f.value);
            else if (f.kind === 'check') { const box = form.getCheckBox(f.name); if (f.value) box.check(); else box.uncheck(); }
            else if (f.value) { try { form.getDropdown(f.name).select(f.value); } catch { form.getRadioGroup(f.name).select(f.value); } }
          } catch { /* a field this library cannot set is left as it was */ }
        }
        if (flatten) form.flatten();
      }
      let rasterized = 0;
      const count = out.getPageCount();
      const needsRaster = (p: number) => { const list = marks[p] || []; return list.length > 0 && !gone.includes(p) && (mode === 'redact' || list.some((s) => s.t === 'box') || out.getPage(p - 1).getRotation().angle % 360 !== 0); };
      const rebuild = gone.length > 0 || Array.from({ length: count }, (_, i) => i + 1).some(needsRaster);
      for (const [key, list] of Object.entries(marks)) {
        const p = +key;
        if (!list.length || gone.includes(p) || needsRaster(p)) continue;
        const page = out.getPage(p - 1), vp = (await doc.getPage(p)).getViewport({ scale: VIEW }), over = canvas(vp.width * 1.5, vp.height * 1.5), x = over.getContext('2d')!;
        x.scale(1.5, 1.5); drawShapes(x, list);
        const png = await out.embedPng(over.toDataURL('image/png')), { width, height } = page.getSize();
        page.drawImage(png, { x: 0, y: 0, width, height });
      }
      for (const [key, deg] of Object.entries(turn)) if (deg && !gone.includes(+key) && !needsRaster(+key)) { const pg = out.getPage(+key - 1); pg.setRotation(degrees((pg.getRotation().angle + deg) % 360)); }
      let final = out;
      if (rebuild) {
        // Build a fresh document. Removing or replacing a page in place would leave its old content inside the file, where it could be recovered.
        if (fields.length) try { out.getForm().flatten(); } catch { /* nothing to flatten */ }
        final = await PDFDocument.create();
        for (let p = 1; p <= count; p++) {
          if (gone.includes(p)) continue;
          if (needsRaster(p)) {
            const hi = await renderPage(doc, p, 2.2), x = hi.getContext('2d')!, vp = (await doc.getPage(p)).getViewport({ scale: 1 });
            x.scale(2.2 / VIEW, 2.2 / VIEW); drawShapes(x, marks[p]);
            const jpg = await final.embedJpg(await (await new Promise<Blob>((ok) => hi.toBlob((blob) => ok(blob!), 'image/jpeg', 0.9))).arrayBuffer());
            const pg = final.addPage([vp.width, vp.height]);
            pg.drawImage(jpg, { x: 0, y: 0, width: vp.width, height: vp.height });
            if (turn[p]) pg.setRotation(degrees(turn[p]));
            rasterized++;
          } else {
            const [cp] = await final.copyPages(out, [p - 1]);
            cp.node.delete(PDFName.of('Annots'));
            final.addPage(cp);
          }
        }
      }
      const bytes = await final.save();
      download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${baseName(file!.name)}-${mode === 'redact' ? 'redacted' : mode === 'annotate' ? 'annotated' : 'edited'}.pdf`);
      setInfo(`Saved ${fmtBytes(bytes.length)}.${rasterized ? ` ${rasterized} page${rasterized > 1 ? 's were' : ' was'} converted to an image so covered content cannot be recovered; text on ${rasterized > 1 ? 'those pages' : 'that page'} is no longer selectable.` : ''}${rebuild ? ' The file was rebuilt, so links, comments and fillable fields are not carried over.' : ''}`);
    } catch (e) { setError((e as Error).message || 'Could not save the PDF'); }
    setBusy(false);
  };

  const total = doc?.numPages || 0, removed = gone.includes(n);
  return (
    <div className="stack">
      {!doc && <FileDrop accept="application/pdf,.pdf" label="Drop a PDF here" onFiles={([f]) => (f.type === 'application/pdf' || /\.pdf$/i.test(f.name) ? setFile(f) : setError('That is not a PDF file'))} />}
      {mode === 'redact' && <p className="note">Drag a box over anything to hide. On save, each redacted page is turned into an image, so the covered text is removed from the file and cannot be copied or recovered.</p>}
      {error && <p className="error">{error}</p>}
      {doc && (
        <>
          <div className="toolbar">
            <button className="btn" disabled={n <= 1} onClick={() => setN(n - 1)}>Previous</button>
            <span className="note">Page {n} of {total}</span>
            <button className="btn" disabled={n >= total} onClick={() => setN(n + 1)}>Next</button>
            {mode === 'edit' && <>
              <button className="btn" onClick={() => setTurn((t) => ({ ...t, [n]: ((t[n] || 0) + 90) % 360 }))}>Rotate page{turn[n] ? ` (${turn[n]}°)` : ''}</button>
              <button className="btn" disabled={!removed && gone.length >= total - 1} onClick={() => setGone((g) => (removed ? g.filter((p) => p !== n) : [...g, n]))}>{removed ? 'Keep this page' : 'Delete page'}</button>
            </>}
          </div>
          <AnnotBar tools={TOOLS[mode]} tool={tool} setTool={setTool} color={color} setColor={setColor} size={size} setSize={setSize} text={text} setText={setText} shapes={shapes} onChange={setShapes} />
          {tool === 'img' && (
            <div className="stack inset">
              <p className="note">{stamp ? 'Click on the page to place it.' : 'Draw a signature below or choose an image, then click on the page to place it.'}</p>
              <Pad onChange={(url) => { if (!url) return setStamp(null); const im = new Image(); im.onload = () => setStamp(im); im.src = url; }} />
              <label className="btn">Or choose an image<input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setStamp(await loadImage(f)); }} /></label>
            </div>
          )}
          <div className={`canvaswrap page${removed ? ' removed' : ''}`} style={turn[n] ? { transform: `rotate(${turn[n]}deg)`, margin: turn[n] % 180 ? '60px 0' : undefined } : undefined}>
            <Annotator base={base} shapes={shapes} onChange={setShapes} tool={removed ? null : tool} color={color} size={size} text={text} stamp={stamp} stampWidth={220} />
          </div>
          {mode === 'edit' && fields.length > 0 && (
            <div className="stack inset">
              <h3>Form fields ({fields.length})</h3>
              <div className="opts">
                {fields.slice(0, 200).map((f, i) => {
                  const put = (value: string) => setFields((cur) => cur.map((x, j) => (j === i ? { ...x, value } : x)));
                  return f.kind === 'check' ? <label key={f.name} className="check"><input type="checkbox" checked={!!f.value} onChange={(e) => put(e.target.checked ? '1' : '')} />{f.name}</label>
                    : <label key={f.name}>{f.name}{f.kind === 'choice' ? <select value={f.value} onChange={(e) => put(e.target.value)}><option value="">(none)</option>{f.options!.map((o) => <option key={o}>{o}</option>)}</select> : <input type="text" value={f.value} onChange={(e) => put(e.target.value)} />}</label>;
                })}
                <label className="check"><input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} />Lock the form after filling</label>
              </div>
            </div>
          )}
          <div className="bar">
            <button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save PDF'}</button>
            <button className="btn" onClick={() => { setDoc(null); setFile(null); setBase(null); }}>Open another</button>
            <span className="note">{file!.name} · {edits} mark{edits === 1 ? '' : 's'}{gone.length ? ` · ${gone.length} page${gone.length > 1 ? 's' : ''} to delete` : ''}</span>
          </div>
          {mode === 'edit' && <p className="note">Adds text, images, signatures and drawings on top of the page, and fills forms. It does not change the wording of existing text. Using the filled box on a page converts that page to an image when saved.</p>}
          {info && <p className="note">{info}</p>}
        </>
      )}
    </div>
  );
}
