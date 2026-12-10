import { useRef, useState } from 'react';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFStream, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import FileDrop from '../../components/FileDrop';
import { hexToRgb } from '../../lib/color';
import { saveZip } from '../../lib/image';
import { baseName, download, fmtBytes } from '../../lib/util';

/** "1-3, 5, 8-" -> zero-based page indexes, in the order written. */
export function parseRanges(spec: string, total: number): number[] {
  const out: number[] = [];
  for (const part of spec.split(',').map((p) => p.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)?\s*(-)?\s*(\d+)?$/);
    if (!m || (!m[1] && !m[3])) throw new Error(`Cannot read "${part}". Use page numbers like 1-3, 5, 8-`);
    const a = m[1] ? +m[1] : 1;
    const b = m[2] ? (m[3] ? +m[3] : total) : a;
    if (a < 1 || b > total || a > b) throw new Error(`"${part}" is outside this document (1-${total})`);
    for (let i = a; i <= b; i++) out.push(i - 1);
  }
  if (!out.length) throw new Error('Enter at least one page or range');
  return out;
}

type V = Record<string, string>;
interface Res { name?: string; bytes?: Uint8Array; files?: { name: string; bytes: Uint8Array }[]; zip?: string; text?: string }
interface F { key: string; label: string; def: string; kind?: 'number' | 'textarea' | 'color' | 'pad' | string[]; hint?: string; grow?: boolean }
interface Cfg { action: string; multi?: boolean; images?: boolean; noFile?: boolean; min?: number; fields?: F[]; note?: string; run: (files: File[], v: V) => Promise<Res> }

const SIZES: Record<string, [number, number]> = { A4: [595.28, 841.89], Letter: [612, 792], A3: [841.89, 1190.55], A5: [419.53, 595.28], Legal: [612, 1008] };
const POS = ['Bottom centre', 'Bottom right', 'Bottom left', 'Top centre', 'Top right', 'Top left'];
const pdfBlob = (bytes: Uint8Array) => new Blob([bytes as BlobPart], { type: 'application/pdf' });
const named = (f: File, tag: string) => `${baseName(f.name)}-${tag}.pdf`;
const done = async (doc: PDFDocument, name: string): Promise<Res> => ({ name, bytes: await doc.save() });
const col = (hex: string) => { const c = hexToRgb(hex) || [0, 0, 0]; return rgb(c[0] / 255, c[1] / 255, c[2] / 255); };
const n = (s: string, fallback = 0) => (Number.isFinite(parseFloat(s)) ? parseFloat(s) : fallback);
const mm = (pt: number) => Math.round((pt / 72) * 25.4);

async function open(f: File) {
  try { return await PDFDocument.load(await f.arrayBuffer()); }
  catch (e) { throw new Error(/encrypt/i.test(String(e)) ? `${f.name} is password protected` : `${f.name} could not be opened as a PDF`); }
}
async function take(src: PDFDocument, idx: number[]) {
  if (!idx.length) throw new Error('That would leave no pages');
  const out = await PDFDocument.create();
  (await out.copyPages(src, idx)).forEach((p) => out.addPage(p));
  return out;
}
async function stamp(f: File, tag: string, draw: (page: PDFPage, i: number, total: number, font: PDFFont) => void) {
  const doc = await open(f), font = await doc.embedFont(StandardFonts.Helvetica), pages = doc.getPages();
  pages.forEach((p, i) => draw(p, i, pages.length, font));
  return done(doc, named(f, tag));
}
function put(page: PDFPage, font: PDFFont, text: string, size: number, pos: string, color = rgb(0.2, 0.2, 0.2)) {
  if (!text) return;
  const { width, height } = page.getSize(), w = font.widthOfTextAtSize(text, size), m = 28;
  page.drawText(text, { x: pos.includes('left') ? m : pos.includes('right') ? width - m - w : (width - w) / 2, y: pos.startsWith('Top') ? height - m - size * 0.75 : m, size, font, color });
}
async function toPng(file: File): Promise<Uint8Array> {
  const bmp = await createImageBitmap(file), c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  c.getContext('2d')!.drawImage(bmp, 0, 0);
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Could not convert image'))), 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}
const dicts = (doc: PDFDocument) => doc.context.enumerateIndirectObjects().map(([, o]) => (o instanceof PDFDict ? o : o instanceof PDFStream ? o.dict : null)).filter(Boolean) as PDFDict[];
const nm = (d: PDFDict, k: string) => d.get(PDFName.of(k))?.toString() ?? '';

export function Pad({ onChange }: { onChange: (v: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), down = useRef(false);
  const at = (e: React.PointerEvent) => { const c = ref.current!, r = c.getBoundingClientRect(); return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height] as const; };
  const ctx = () => { const x = ref.current!.getContext('2d')!; x.lineWidth = 3.2; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#0b1f6b'; return x; };
  return (
    <div className="pad">
      <canvas ref={ref} width={640} height={200} aria-label="Signature pad"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); down.current = true; const x = ctx(), [px, py] = at(e); x.beginPath(); x.moveTo(px, py); x.lineTo(px + 0.1, py + 0.1); x.stroke(); }}
        onPointerMove={(e) => { if (!down.current) return; const [px, py] = at(e), x = ctx(); x.lineTo(px, py); x.stroke(); }}
        onPointerUp={() => { down.current = false; onChange(ref.current!.toDataURL('image/png')); }} />
      <button className="btn" onClick={() => { const c = ref.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); onChange(''); }}>Clear signature</button>
    </div>
  );
}

const RANGES: F = { key: 'ranges', label: 'Pages', def: '', hint: '1-3, 5, 8-', grow: true };
const SIZE: F = { key: 'size', label: 'Text size', def: '10', kind: 'number' };

export const CFG: Record<string, Cfg> = {
  merge: { action: 'Merge PDFs', multi: true, min: 2, run: async (files) => {
    const out = await PDFDocument.create();
    for (const f of files) { const src = await open(f); (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p)); }
    return done(out, 'merged.pdf');
  } },
  images: { action: 'Create PDF', multi: true, images: true, run: async (files) => {
    const out = await PDFDocument.create();
    for (const f of files) {
      const img = f.type === 'image/jpeg' ? await out.embedJpg(await f.arrayBuffer()) : await out.embedPng(await toPng(f));
      out.addPage([img.width, img.height]).drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    }
    return done(out, 'images.pdf');
  } },
  extract: { action: 'Extract pages', fields: [{ ...RANGES, label: 'Pages to keep' }], run: async ([f], v) => { const src = await open(f); return done(await take(src, parseRanges(v.ranges, src.getPageCount())), named(f, 'extracted')); } },
  delete: { action: 'Delete pages', fields: [{ ...RANGES, label: 'Pages to remove' }], run: async ([f], v) => { const src = await open(f), gone = parseRanges(v.ranges, src.getPageCount()); return done(await take(src, src.getPageIndices().filter((i) => !gone.includes(i))), named(f, 'trimmed')); } },
  reorder: { action: 'Reorder pages', fields: [{ ...RANGES, label: 'New page order', hint: '3, 1, 2, 4-' }], note: 'Pages you leave out are dropped. A page can appear more than once.', run: async ([f], v) => { const src = await open(f); return done(await take(src, parseRanges(v.ranges, src.getPageCount())), named(f, 'reordered')); } },
  reverse: { action: 'Reverse page order', run: async ([f]) => { const src = await open(f); return done(await take(src, src.getPageIndices().reverse()), named(f, 'reversed')); } },
  duplicate: { action: 'Duplicate pages', fields: [{ ...RANGES, label: 'Pages to duplicate (empty for all)' }, { key: 'copies', label: 'Extra copies', def: '1', kind: 'number' }], run: async ([f], v) => {
    const src = await open(f), all = src.getPageIndices(), hit = v.ranges.trim() ? parseRanges(v.ranges, all.length) : all, k = Math.max(1, Math.min(n(v.copies, 1), 50));
    return done(await take(src, all.flatMap((i) => (hit.includes(i) ? Array(k + 1).fill(i) : [i]))), named(f, 'duplicated'));
  } },
  'odd-even': { action: 'Extract pages', fields: [{ key: 'which', label: 'Keep', def: 'Odd pages', kind: ['Odd pages', 'Even pages'] }], run: async ([f], v) => { const src = await open(f), odd = v.which === 'Odd pages'; return done(await take(src, src.getPageIndices().filter((i) => (i % 2 === 0) === odd)), named(f, odd ? 'odd' : 'even')); } },
  rotate: { action: 'Rotate pages', fields: [{ ...RANGES, label: 'Pages to rotate (empty for all)' }, { key: 'angle', label: 'Rotate by', def: '90° clockwise', kind: ['90° clockwise', '180°', '90° anticlockwise'] }], run: async ([f], v) => {
    const doc = await open(f), pages = doc.getPages(), hit = v.ranges.trim() ? parseRanges(v.ranges, pages.length) : doc.getPageIndices(), a = v.angle.startsWith('180') ? 180 : v.angle.includes('anti') ? 270 : 90;
    hit.forEach((i) => pages[i].setRotation(degrees((pages[i].getRotation().angle + a) % 360)));
    return done(doc, named(f, 'rotated'));
  } },
  split: { action: 'Split and save ZIP', fields: [{ key: 'every', label: 'Pages per file', def: '1', kind: 'number' }], run: async ([f], v) => {
    const src = await open(f), total = src.getPageCount(), k = Math.max(1, Math.round(n(v.every, 1))), files = [];
    if (Math.ceil(total / k) > 500) throw new Error('That would create more than 500 files');
    for (let i = 0; i < total; i += k) files.push({ name: `${baseName(f.name)}-${String(i + 1).padStart(3, '0')}${k > 1 ? `-${Math.min(i + k, total)}` : ''}.pdf`, bytes: await (await take(src, src.getPageIndices().slice(i, i + k))).save() });
    return { files, zip: `${baseName(f.name)}-split.zip`, text: `${files.length} files created` };
  } },
  interleave: { action: 'Interleave', multi: true, min: 2, fields: [{ key: 'rev', label: 'Second file order', def: 'As is', kind: ['As is', 'Reversed (back sides scanned last to first)'] }], note: 'Uses the first two files: page 1 of A, page 1 of B, page 2 of A, and so on.', run: async ([fa, fb], v) => {
    const a = await open(fa), b = await open(fb), out = await PDFDocument.create();
    const pa = await out.copyPages(a, a.getPageIndices()), pb = await out.copyPages(b, v.rev === 'As is' ? b.getPageIndices() : b.getPageIndices().reverse());
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) { if (pa[i]) out.addPage(pa[i]); if (pb[i]) out.addPage(pb[i]); }
    return done(out, 'interleaved.pdf');
  } },
  watermark: { action: 'Add watermark', fields: [{ key: 'text', label: 'Text', def: 'CONFIDENTIAL', grow: true }, { key: 'size', label: 'Size', def: '64', kind: 'number' }, { key: 'opacity', label: 'Opacity %', def: '18', kind: 'number' }, { key: 'angle', label: 'Angle', def: '45', kind: 'number' }, { key: 'color', label: 'Colour', def: '#c2391a', kind: 'color' }], run: ([f], v) =>
    stamp(f, 'watermarked', (page, _i, _t, font) => {
      const { width, height } = page.getSize(), size = n(v.size, 64), w = font.widthOfTextAtSize(v.text, size), rad = (n(v.angle, 45) * Math.PI) / 180;
      page.drawText(v.text, { x: width / 2 - (w / 2) * Math.cos(rad) + (size / 3) * Math.sin(rad), y: height / 2 - (w / 2) * Math.sin(rad) - (size / 3) * Math.cos(rad), size, font, color: col(v.color), opacity: Math.min(1, Math.max(0.02, n(v.opacity, 18) / 100)), rotate: degrees(n(v.angle, 45)) });
    }) },
  'page-numbers': { action: 'Add page numbers', fields: [{ key: 'format', label: 'Format', def: '{n} / {total}', hint: '{n} and {total}' }, { key: 'pos', label: 'Position', def: POS[0], kind: POS }, { key: 'start', label: 'First number', def: '1', kind: 'number' }, { key: 'skip', label: 'Skip first pages', def: '0', kind: 'number' }, SIZE], run: ([f], v) =>
    stamp(f, 'numbered', (page, i, total, font) => { const skip = n(v.skip); if (i >= skip) put(page, font, v.format.replace(/\{n\}/g, String(i - skip + n(v.start, 1))).replace(/\{total\}/g, String(total - skip + n(v.start, 1) - 1)), n(v.size, 10), v.pos); }) },
  'header-footer': { action: 'Add header and footer', fields: [{ key: 'head', label: 'Header', def: '', grow: true, hint: 'Report title' }, { key: 'foot', label: 'Footer', def: 'Page {page} of {pages}', grow: true }, { key: 'align', label: 'Align', def: 'centre', kind: ['centre', 'left', 'right'] }, SIZE], note: 'Use {page}, {pages}, {date} and {file} as placeholders.', run: ([f], v) =>
    stamp(f, 'header-footer', (page, i, total, font) => {
      const fill = (t: string) => t.replace(/\{page\}/g, String(i + 1)).replace(/\{pages\}/g, String(total)).replace(/\{date\}/g, new Date().toLocaleDateString()).replace(/\{file\}/g, f.name);
      put(page, font, fill(v.head), n(v.size, 10), `Top ${v.align}`); put(page, font, fill(v.foot), n(v.size, 10), `Bottom ${v.align}`);
    }) },
  bates: { action: 'Add Bates numbers', fields: [{ key: 'prefix', label: 'Prefix', def: 'ABC' }, { key: 'start', label: 'Start at', def: '1', kind: 'number' }, { key: 'digits', label: 'Digits', def: '6', kind: 'number' }, { key: 'pos', label: 'Position', def: POS[1], kind: POS }, SIZE], run: ([f], v) =>
    stamp(f, 'bates', (page, i, _t, font) => put(page, font, v.prefix + String(i + n(v.start, 1)).padStart(n(v.digits, 6), '0'), n(v.size, 10), v.pos, rgb(0, 0, 0))) },
  flatten: { action: 'Flatten forms', note: 'Turns fillable form fields into fixed page content so they can no longer be edited.', run: async ([f]) => {
    const doc = await open(f), form = doc.getForm(), count = form.getFields().length;
    if (!count) return { text: 'This PDF has no form fields to flatten.' };
    form.flatten();
    return { ...(await done(doc, named(f, 'flattened'))), text: `${count} form fields flattened` };
  } },
  'remove-metadata': { action: 'Remove metadata', note: 'Clears title, author, subject, keywords, creator and producer. Text and images on the pages are not touched.', run: async ([f]) => {
    const doc = await open(f);
    doc.setTitle(''); doc.setAuthor(''); doc.setSubject(''); doc.setKeywords([]); doc.setCreator(''); doc.setProducer('');
    doc.setCreationDate(new Date(0)); doc.setModificationDate(new Date(0));
    return done(doc, named(f, 'clean'));
  } },
  crop: { action: 'Crop pages', fields: ['Top', 'Right', 'Bottom', 'Left'].map((k) => ({ key: k, label: `${k} (pt)`, def: '36', kind: 'number' as const })), note: '72 points is one inch, about 25 mm.', run: async ([f], v) => {
    const doc = await open(f);
    for (const p of doc.getPages()) {
      const { width, height } = p.getSize(), w = width - n(v.Left) - n(v.Right), h = height - n(v.Top) - n(v.Bottom);
      if (w <= 10 || h <= 10) throw new Error('Those margins remove the whole page');
      p.setMediaBox(n(v.Left), n(v.Bottom), w, h); p.setCropBox(n(v.Left), n(v.Bottom), w, h);
    }
    return done(doc, named(f, 'cropped'));
  } },
  margins: { action: 'Add margins', fields: [{ key: 'm', label: 'Margin on each side (pt)', def: '36', kind: 'number' }], note: 'Pages get larger; content is not scaled. 72 points is one inch.', run: async ([f], v) => {
    const doc = await open(f), m = Math.max(0, n(v.m, 36));
    for (const p of doc.getPages()) { const { width, height } = p.getSize(); p.setSize(width + m * 2, height + m * 2); p.translateContent(m, m); }
    return done(doc, named(f, 'margins'));
  } },
  resize: { action: 'Resize pages', fields: [{ key: 'to', label: 'Page size', def: 'A4', kind: Object.keys(SIZES) }], note: 'Content is scaled to fit and centred. Orientation of each page is kept.', run: async ([f], v) => {
    const doc = await open(f);
    for (const p of doc.getPages()) {
      const { width, height } = p.getSize(), [a, b] = SIZES[v.to], [tw, th] = width > height ? [b, a] : [a, b], s = Math.min(tw / width, th / height);
      p.scale(s, s); p.setSize(tw, th); p.translateContent((tw - width * s) / 2, (th - height * s) / 2);
    }
    return done(doc, named(f, v.to.toLowerCase()));
  } },
  'n-up': { action: 'Create sheets', fields: [{ key: 'per', label: 'Pages per sheet', def: '2', kind: ['2', '4', '6', '9'] }, { key: 'to', label: 'Sheet size', def: 'A4', kind: Object.keys(SIZES) }], run: async ([f], v) => {
    const src = await open(f), out = await PDFDocument.create(), per = +v.per, cols = per === 2 ? 2 : per === 4 ? 2 : 3, rows = per / cols;
    const [a, b] = SIZES[v.to], [sw, sh] = per === 2 || per === 6 ? [b, a] : [a, b], cw = sw / cols, ch = sh / rows, gap = 10;
    src.getPages().forEach((p) => p.pushOperators()); // a page with no content stream cannot be embedded
    const emb = await out.embedPdf(src, src.getPageIndices());
    for (let i = 0; i < emb.length; i += per) {
      const sheet = out.addPage([sw, sh]);
      emb.slice(i, i + per).forEach((e, k) => {
        const s = Math.min((cw - gap * 2) / e.width, (ch - gap * 2) / e.height), cx = (k % cols) * cw, cy = sh - (Math.floor(k / cols) + 1) * ch;
        sheet.drawPage(e, { x: cx + (cw - e.width * s) / 2, y: cy + (ch - e.height * s) / 2, xScale: s, yScale: s });
      });
    }
    return done(out, named(f, `${per}-up`));
  } },
  compress: { action: 'Compress PDF', note: 'Re-saves the file with compressed object streams and drops unused objects. It does not re-compress images, so scans and photo-heavy PDFs shrink very little.', run: async ([f]) => {
    const bytes = await (await open(f)).save({ useObjectStreams: true });
    const smaller = bytes.length < f.size;
    return { name: named(f, 'compressed'), bytes: smaller ? bytes : undefined, text: `Before: ${fmtBytes(f.size)}\nAfter: ${fmtBytes(bytes.length)} (${Math.round((bytes.length / f.size - 1) * 100)}%)${smaller ? '' : '\nNo saving, so nothing was downloaded.'}` };
  } },
  inspect: { action: 'Inspect', multi: true, run: async (files) => ({ text: (await Promise.all(files.map(async (f) => {
    const head = new TextDecoder().decode(new Uint8Array(await f.slice(0, 12).arrayBuffer())), doc = await open(f), pages = doc.getPages(), sizes = new Map<string, number>();
    pages.forEach((p) => { const { width, height } = p.getSize(), k = `${Math.round(width)} x ${Math.round(height)} pt (${mm(width)} x ${mm(height)} mm)`; sizes.set(k, (sizes.get(k) || 0) + 1); });
    let fields = 0;
    try { fields = doc.getForm().getFields().length; } catch { /* no form */ }
    const d = (x?: Date) => (x && x.getTime() > 0 ? x.toLocaleString() : '(none)');
    return [f.name, `  Size: ${fmtBytes(f.size)}`, `  PDF version: ${head.match(/%PDF-(\d\.\d)/)?.[1] || 'unknown'}`, `  Pages: ${pages.length}`, ...[...sizes].map(([k, c]) => `  Page size: ${k}${sizes.size > 1 ? `, ${c} pages` : ''}`),
      `  Title: ${doc.getTitle() || '(none)'}`, `  Author: ${doc.getAuthor() || '(none)'}`, `  Subject: ${doc.getSubject() || '(none)'}`, `  Keywords: ${doc.getKeywords() || '(none)'}`, `  Creator: ${doc.getCreator() || '(none)'}`, `  Producer: ${doc.getProducer() || '(none)'}`,
      `  Created: ${d(doc.getCreationDate())}`, `  Modified: ${d(doc.getModificationDate())}`, `  Form fields: ${fields}`].join('\n');
  }))).join('\n\n') }) },
  sizes: { action: 'Analyze page sizes', note: 'Each page is saved on its own and measured. Fonts and images shared between pages are counted on every page that uses them, so the figures add up to more than the file.', run: async ([f]) => {
    const src = await open(f), total = src.getPageCount();
    if (total > 300) throw new Error('This tool handles up to 300 pages');
    const rows: [number, number][] = [];
    for (let i = 0; i < total; i++) rows.push([i + 1, (await (await take(src, [i])).save()).length]);
    const max = Math.max(...rows.map((r) => r[1]));
    return { text: [`${f.name}: ${fmtBytes(f.size)}, ${total} pages, ${fmtBytes(Math.round(f.size / total))} per page on average`, '', ...rows.map(([p, b]) => `Page ${String(p).padStart(3)}  ${fmtBytes(b).padStart(10)}  ${'#'.repeat(Math.max(1, Math.round((b / max) * 40)))}`), '', `Heaviest: page ${rows.reduce((a, r) => (r[1] > a[1] ? r : a))[0]}`].join('\n') };
  } },
  booklet: { action: 'Create booklet', fields: [{ key: 'to', label: 'Sheet size', def: 'A4', kind: Object.keys(SIZES) }], note: 'Print double-sided, flipping on the short edge, then fold the stack in half. Blank pages are added so the count is a multiple of four.', run: async ([f], v) => {
    const src = await open(f), n0 = src.getPageCount(), N = Math.ceil(n0 / 4) * 4, out = await PDFDocument.create();
    src.getPages().forEach((p) => p.pushOperators());
    const emb = await out.embedPdf(src, src.getPageIndices());
    const [a, b] = SIZES[v.to], sw = b, sh = a, half = sw / 2;
    const put = (sheet: PDFPage, idx: number, left: boolean) => { if (idx >= n0) return; const e = emb[idx], s = Math.min((half - 16) / e.width, (sh - 16) / e.height); sheet.drawPage(e, { x: (left ? 0 : half) + (half - e.width * s) / 2, y: (sh - e.height * s) / 2, xScale: s, yScale: s }); };
    for (let i = 0; i < N / 4; i++) { const front = out.addPage([sw, sh]); put(front, N - 1 - 2 * i, true); put(front, 2 * i, false); const back = out.addPage([sw, sh]); put(back, 2 * i + 1, true); put(back, N - 2 - 2 * i, false); }
    return done(out, named(f, 'booklet'));
  } },
  structure: { action: 'Show structure', run: async ([f]) => {
    const all = (await open(f)).context.enumerateIndirectObjects(), counts = new Map<string, number>();
    let streams = 0;
    for (const [, o] of all) { const d = o instanceof PDFDict ? o : o instanceof PDFStream ? o.dict : null; if (o instanceof PDFStream) streams++; const k = d ? nm(d, 'Type') || (o instanceof PDFStream ? `Stream${nm(d, 'Subtype') ? ' ' + nm(d, 'Subtype') : ' (untyped)'}` : 'Dictionary (untyped)') : 'Plain values and arrays'; counts.set(k, (counts.get(k) || 0) + 1); }
    return { text: [`${f.name}`, `Indirect objects: ${all.length}`, `Streams: ${streams}`, '', ...[...counts].sort((x, y) => y[1] - x[1]).map(([k, c]) => `${String(c).padStart(6)}  ${k}`)].join('\n') };
  } },
  fonts: { action: 'List fonts', run: async ([f]) => {
    const doc = await open(f), seen = new Map<string, string>();
    for (const d of dicts(doc)) {
      if (nm(d, 'Type') !== '/Font') continue;
      const base = nm(d, 'BaseFont').replace(/^\//, '') || '(unnamed)', sub = nm(d, 'Subtype').replace(/^\//, ''), fd = d.lookup(PDFName.of('FontDescriptor'));
      const embedded = fd instanceof PDFDict ? (['FontFile', 'FontFile2', 'FontFile3'].some((k) => fd.has(PDFName.of(k))) ? 'embedded' : 'not embedded') : sub === 'Type0' ? 'composite, see its descendant font' : sub === 'Type3' ? 'drawn in the file' : 'not embedded (standard font)';
      seen.set(`${base}|${sub}`, `${base.replace(/^[A-Z]{6}\+/, '')}  ·  ${sub}  ·  ${embedded}${/^[A-Z]{6}\+/.test(base) ? ', subset' : ''}`);
    }
    return { text: seen.size ? [`${seen.size} font entries in ${f.name}`, '', ...[...seen.values()].sort()].join('\n') : 'No fonts found. The PDF is probably made of scanned images.' };
  } },
  attachments: { action: 'List attachments', run: async ([f]) => {
    const names = dicts(await open(f)).filter((d) => nm(d, 'Type') === '/Filespec').map((d) => ((d.lookup(PDFName.of('UF')) ?? d.lookup(PDFName.of('F'))) as any)?.decodeText?.() || '(unnamed)');
    return { text: names.length ? [`${names.length} embedded files in ${f.name}`, '', ...names].join('\n') : 'This PDF has no embedded file attachments.' };
  } },
  colors: { action: 'Analyze colour spaces', note: 'Reports the colour space of embedded images. Colours used by text and vector drawings are not analysed.', run: async ([f]) => {
    const counts = new Map<string, number>(), filters = new Map<string, number>();
    let images = 0;
    for (const d of dicts(await open(f))) {
      if (nm(d, 'Subtype') !== '/Image') continue;
      images++;
      const cs = d.lookup(PDFName.of('ColorSpace')), k = cs instanceof PDFArray ? cs.get(0).toString() : cs ? cs.toString() : d.has(PDFName.of('ImageMask')) ? 'Mask (1-bit)' : 'Not stated';
      counts.set(k, (counts.get(k) || 0) + 1);
      const fl = d.lookup(PDFName.of('Filter')), fk = fl instanceof PDFArray ? fl.asArray().map(String).join(' + ') : fl ? fl.toString() : 'None';
      filters.set(fk, (filters.get(fk) || 0) + 1);
    }
    const list = (m: Map<string, number>) => [...m].sort((x, y) => y[1] - x[1]).map(([k, c]) => `${String(c).padStart(5)}  ${k.replace(/^\//, '')}`);
    return { text: images ? [`${images} images in ${f.name}`, '', 'Colour spaces', ...list(counts), '', 'Compression', ...list(filters), '', counts.has('/DeviceCMYK') ? 'CMYK images are present, which suits commercial printing.' : 'No CMYK images. A print shop may ask for CMYK.'].join('\n') : 'This PDF has no embedded images.' };
  } },
  sign: { action: 'Add signature', fields: [{ key: 'sig', label: 'Draw your signature', def: '', kind: 'pad' }, { key: 'name', label: 'Or type your name', def: '', grow: true }, { key: 'page', label: 'Page (0 for the last)', def: '0', kind: 'number' }, { key: 'pos', label: 'Position', def: POS[1], kind: POS }, { key: 'w', label: 'Width (pt)', def: '170', kind: 'number' }, { key: 'date', label: 'Add date', def: 'No', kind: ['No', 'Yes'] }],
    note: 'This places a visible signature on the page. It is not a cryptographic digital signature and does not prove who signed.', run: async ([f], v) => {
    if (!v.sig && !v.name.trim()) throw new Error('Draw a signature or type your name first');
    const doc = await open(f), pages = doc.getPages(), page = pages[Math.min(pages.length, Math.max(1, n(v.page) || pages.length)) - 1], { width, height } = page.getSize(), w = Math.max(40, n(v.w, 170)), m = 44;
    const font = await doc.embedFont(StandardFonts.TimesRomanItalic), png = v.sig ? await doc.embedPng(v.sig) : null, size = 26;
    const bw = png ? w : font.widthOfTextAtSize(v.name, size), bh = png ? (w * png.height) / png.width : size, x = v.pos.includes('left') ? m : v.pos.includes('right') ? width - m - bw : (width - bw) / 2, y = v.pos.startsWith('Top') ? height - m - bh : m + 14;
    if (png) page.drawImage(png, { x, y, width: bw, height: bh }); else page.drawText(v.name, { x, y, size, font, color: rgb(0.05, 0.1, 0.4) });
    if (v.date === 'Yes') page.drawText(new Date().toLocaleDateString('en-GB'), { x, y: y - 13, size: 9, font: await doc.embedFont(StandardFonts.Helvetica), color: rgb(0.3, 0.3, 0.3) });
    return done(doc, named(f, 'signed'));
  } },
  text: { action: 'Create PDF', noFile: true, fields: [{ key: 'body', label: 'Text', def: '', kind: 'textarea' }, { key: 'to', label: 'Page size', def: 'A4', kind: Object.keys(SIZES) }, { key: 'size', label: 'Font size', def: '11', kind: 'number' }, { key: 'font', label: 'Font', def: 'Helvetica', kind: ['Helvetica', 'Times', 'Courier'] }], note: 'Uses the standard PDF fonts, which cover Latin characters only.', run: async (_, v) => {
    if (!v.body.trim()) throw new Error('Type or paste some text first');
    const doc = await PDFDocument.create(), font = await doc.embedFont(v.font === 'Times' ? StandardFonts.TimesRoman : v.font === 'Courier' ? StandardFonts.Courier : StandardFonts.Helvetica);
    const [w, h] = SIZES[v.to], size = Math.max(6, Math.min(n(v.size, 11), 48)), m = 56, lh = size * 1.45, lines: string[] = [];
    for (const para of v.body.replace(/\t/g, '    ').split(/\r?\n/)) {
      let line = '';
      for (const word of para.split(' ')) {
        const next = line ? line + ' ' + word : word;
        if (line && font.widthOfTextAtSize(next, size) > w - m * 2) { lines.push(line); line = word; } else line = next;
      }
      lines.push(line);
    }
    let page = doc.addPage([w, h]), y = h - m;
    for (const l of lines) { if (y < m) { page = doc.addPage([w, h]); y = h - m; } page.drawText(l, { x: m, y: y - size, size, font }); y -= lh; }
    return done(doc, 'document.pdf');
  } },
};

export default function PdfTools({ mode }: { mode: string }) {
  const cfg = CFG[mode];
  const [files, setFiles] = useState<File[]>([]);
  const [v, setV] = useState<V>(() => Object.fromEntries((cfg.fields || []).map((f) => [f.key, f.def])));
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const add = (incoming: File[]) => {
    setError(''); setInfo('');
    const ok = incoming.filter((f) => (cfg.images ? f.type.startsWith('image/') : f.type === 'application/pdf' || /\.pdf$/i.test(f.name)));
    if (!ok.length) return setError(cfg.images ? 'Those are not images' : 'Those are not PDF files');
    setFiles((cur) => (cfg.multi ? [...cur, ...ok] : [ok[0]]));
  };
  const move = (i: number, by: number) => setFiles((cur) => {
    const next = [...cur], j = i + by;
    if (j < 0 || j >= next.length) return cur;
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
  const run = async () => {
    setError(''); setInfo(''); setBusy(true);
    try {
      const res = await cfg.run(files, v);
      if (res.bytes) download(pdfBlob(res.bytes), res.name || 'document.pdf');
      if (res.files) await saveZip(res.files.map((f) => ({ name: f.name, blob: pdfBlob(f.bytes) })), res.zip || 'pdfs.zip');
      setInfo(res.text || (res.bytes ? `Saved ${res.name} (${fmtBytes(res.bytes.length)})` : ''));
    } catch (e) {
      const msg = (e as Error).message || 'Something went wrong while building the PDF';
      setError(/WinAnsi cannot encode/.test(msg) ? 'That text has characters the standard PDF fonts cannot draw. Only Latin characters are supported here.' : msg);
    }
    setBusy(false);
  };

  const ready = cfg.noFile || files.length >= (cfg.min || 1);
  return (
    <div className="stack">
      {!cfg.noFile && <FileDrop multiple={cfg.multi} accept={cfg.images ? 'image/*' : 'application/pdf,.pdf'} onFiles={add} label={cfg.images ? 'Drop images here' : cfg.multi ? 'Drop PDFs here' : 'Drop a PDF here'} />}
      {files.length > 0 && (
        <ul className="files">
          {files.map((f, i) => (
            <li key={i + f.name}>
              <div><strong>{f.name}</strong><span>{fmtBytes(f.size)}</span></div>
              {cfg.multi && <>
                <button className="btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">Up</button>
                <button className="btn" onClick={() => move(i, 1)} disabled={i === files.length - 1} aria-label="Move down">Down</button>
              </>}
              <button className="btn" onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {cfg.fields?.filter((f) => f.kind === 'textarea').map((f) => (
        <textarea key={f.key} className="io" value={v[f.key]} placeholder="Type or paste text here" aria-label={f.label} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
      ))}
      {cfg.fields?.filter((f) => f.kind === 'pad').map((f) => <label key={f.key} className="field">{f.label}<Pad onChange={(sig) => setV((cur) => ({ ...cur, [f.key]: sig }))} /></label>)}
      {cfg.fields && (
        <div className="opts">
          {cfg.fields.filter((f) => f.kind !== 'textarea' && f.kind !== 'pad').map((f) => (
            <label key={f.key} className={f.grow ? 'grow' : undefined}>{f.label}
              {Array.isArray(f.kind) ? <select value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })}>{f.kind.map((c) => <option key={c}>{c}</option>)}</select>
                : f.kind === 'color' ? <input type="color" className="colorbox" value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
                : <input type={f.kind === 'number' ? 'number' : 'text'} value={v[f.key]} placeholder={f.hint} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />}
            </label>
          ))}
        </div>
      )}
      {cfg.note && <p className="note">{cfg.note}</p>}
      {error && <p className="error">{error}</p>}
      <div><button className="btn primary" disabled={!ready || busy} onClick={run}>{busy ? 'Working...' : cfg.action}</button></div>
      {info && <pre className="out">{info}</pre>}
    </div>
  );
}
