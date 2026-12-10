import { useRef, useState } from 'react';
import JSZip from 'jszip';
import FileDrop from '../../components/FileDrop';
import { parseCsv } from '../../lib/csv';
import { fmtBytes } from '../../lib/util';

type Mode = 'docx' | 'xlsx' | 'pptx';
type El = Element | null | undefined;

/* ---------- XML helpers. Office files are ZIP archives of XML; names are matched without their namespace prefix. ---------- */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const parse = (s: string) => new DOMParser().parseFromString(s, 'application/xml');
const K = (el: El, n: string) => (el ? [...el.children].filter((c) => c.localName === n) : []);
const F = (el: El, n: string): Element | null => K(el, n)[0] || null;
const A = (el: El, n: string) => (el ? [...el.attributes].find((a) => a.localName === n)?.value ?? '' : '');
const D = (el: El, n: string) => (el ? [...el.getElementsByTagName('*')].filter((c) => c.localName === n) : []);
/** A relationship id. Elements can carry a plain id as well, so only the namespaced one counts. */
const RID = (el: El) => (el ? [...el.attributes].find((x) => x.localName === 'id' && x.prefix)?.value ?? '' : '');
const on = (el: El) => !!el && !['0', 'false', 'none'].includes(A(el, 'val'));
const read = async (zip: JSZip, path: string) => { const f = zip.file(path); return f ? parse(await f.async('string')) : null; };
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp' };

function resolve(base: string, target: string) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/').slice(0, -1);
  for (const p of target.split('/')) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); }
  return parts.join('/');
}
async function relsOf(zip: JSZip, part: string) {
  const i = part.lastIndexOf('/'), doc = await read(zip, `${part.slice(0, i)}/_rels/${part.slice(i + 1)}.rels`), map: Record<string, { target: string; type: string; external: boolean }> = {};
  for (const r of D(doc?.documentElement, 'Relationship')) map[A(r, 'Id')] = { target: A(r, 'TargetMode') === 'External' ? A(r, 'Target') : resolve(part, A(r, 'Target')), type: A(r, 'Type').split('/').pop() || '', external: A(r, 'TargetMode') === 'External' };
  return map;
}
async function dataUrl(zip: JSZip, path: string) {
  const f = zip.file(path), type = MIME[path.split('.').pop()!.toLowerCase()];
  return f && type ? `data:${type};base64,${await f.async('base64')}` : '';
}
const page = (css: string, body: string) => `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;color:#111}img{max-width:100%}${css}</style></head><body>${body}</body></html>`;

/* ---------- Word ---------- */
async function docx(zip: JSZip) {
  const doc = await read(zip, 'word/document.xml');
  if (!doc) throw new Error('This file is not a Word document (.docx)');
  const rels = await relsOf(zip, 'word/document.xml'), styles = await read(zip, 'word/styles.xml'), numbering = await read(zip, 'word/numbering.xml');
  const heading: Record<string, number> = {};
  for (const s of D(styles?.documentElement, 'style')) { const name = A(F(s, 'name'), 'val').toLowerCase(), m = name.match(/^heading (\d)/); if (m) heading[A(s, 'styleId')] = +m[1]; else if (name === 'title') heading[A(s, 'styleId')] = 1; else if (name === 'subtitle') heading[A(s, 'styleId')] = 2; }
  const abstractOf: Record<string, string> = {}, formats: Record<string, string> = {};
  for (const n of D(numbering?.documentElement, 'num')) abstractOf[A(n, 'numId')] = A(F(n, 'abstractNumId'), 'val');
  for (const a of D(numbering?.documentElement, 'abstractNum')) for (const l of K(a, 'lvl')) formats[`${A(a, 'abstractNumId')}:${A(l, 'ilvl')}`] = A(F(l, 'numFmt'), 'val');
  const images = new Map<string, string>();
  for (const b of D(doc.documentElement, 'blip')) { const id = A(b, 'embed'), r = rels[id]; if (r && !images.has(id)) images.set(id, await dataUrl(zip, r.target)); }

  const run = (r: Element): string => {
    const p = F(r, 'rPr'), css: string[] = [];
    if (on(F(p, 'b'))) css.push('font-weight:700');
    if (on(F(p, 'i'))) css.push('font-style:italic');
    const deco = [on(F(p, 'u')) && 'underline', on(F(p, 'strike')) && 'line-through'].filter(Boolean).join(' ');
    if (deco) css.push(`text-decoration:${deco}`);
    const color = A(F(p, 'color'), 'val'), size = +A(F(p, 'sz'), 'val'), hl = A(F(p, 'highlight'), 'val'), va = A(F(p, 'vertAlign'), 'val');
    if (/^[0-9a-f]{6}$/i.test(color)) css.push(`color:#${color}`);
    if (size) css.push(`font-size:${size / 2}pt`);
    if (hl && hl !== 'none') css.push(`background:${hl === 'darkYellow' ? '#b8a100' : hl}`);
    let out = '';
    for (const c of r.children) {
      if (c.localName === 't') out += esc(c.textContent || '');
      else if (c.localName === 'tab') out += '&emsp;';
      else if (c.localName === 'br' || c.localName === 'cr') out += A(c, 'type') === 'page' ? '<span class="pb"></span>' : '<br>';
      else if (c.localName === 'noBreakHyphen') out += '-';
      else if (c.localName === 'drawing' || c.localName === 'pict') {
        const src = images.get(A(D(c, 'blip')[0], 'embed')), ext = D(c, 'extent')[0];
        if (src) out += `<img src="${src}"${ext ? ` style="width:${(+A(ext, 'cx') / 914400).toFixed(3)}in"` : ''} alt="">`;
      }
    }
    if (!out) return '';
    const tag = va === 'superscript' ? 'sup' : va === 'subscript' ? 'sub' : 'span';
    return css.length || tag !== 'span' ? `<${tag} style="${css.join(';')}">${out}</${tag}>` : out;
  };
  const inline = (el: Element): string => [...el.children].map((c) => {
    if (c.localName === 'r') return run(c);
    if (c.localName === 'hyperlink') { const r = rels[RID(c)]; return r?.external && /^(https?:|mailto:)/i.test(r.target) ? `<a href="${esc(r.target)}">${inline(c)}</a>` : inline(c); }
    return ['ins', 'smartTag', 'sdt', 'sdtContent', 'fldSimple'].includes(c.localName) ? inline(c) : '';
  }).join('');
  const blocks = (parent: Element): string => {
    let out = '', list = '';
    const close = () => { if (list) { out += `</${list}>`; list = ''; } };
    for (const c of parent.children) {
      if (c.localName === 'p') {
        const pp = F(c, 'pPr'), num = F(pp, 'numPr'), h = heading[A(F(pp, 'pStyle'), 'val')], jc = A(F(pp, 'jc'), 'val');
        const css = [jc === 'center' && 'text-align:center', (jc === 'right' || jc === 'end') && 'text-align:right', jc === 'both' && 'text-align:justify', on(F(pp, 'pageBreakBefore')) && 'break-before:page'].filter(Boolean).join(';');
        const body = inline(c);
        if (num && A(F(num, 'numId'), 'val') !== '0') {
          const lvl = +A(F(num, 'ilvl'), 'val') || 0, tag = formats[`${abstractOf[A(F(num, 'numId'), 'val')]}:${lvl}`] === 'bullet' ? 'ul' : 'ol';
          if (list !== tag) { close(); out += `<${tag}>`; list = tag; }
          out += `<li style="margin-left:${lvl * 1.5}em;${css}">${body}</li>`;
        } else { close(); out += h ? `<h${h} style="${css}">${body}</h${h}>` : `<p style="${css}">${body || '&nbsp;'}</p>`; }
      } else if (c.localName === 'tbl') {
        close();
        out += `<table>${K(c, 'tr').map((tr) => `<tr>${K(tr, 'tc').map((tc) => { const span = +A(F(F(tc, 'tcPr'), 'gridSpan'), 'val') || 1, fill = A(F(F(tc, 'tcPr'), 'shd'), 'fill'); return `<td colspan="${span}"${/^[0-9a-f]{6}$/i.test(fill) ? ` style="background:#${fill}"` : ''}>${blocks(tc)}</td>`; }).join('')}</tr>`).join('')}</table>`;
      } else if (c.localName === 'sdt') { close(); const inner = F(c, 'sdtContent'); if (inner) out += blocks(inner); }
    }
    close();
    return out;
  };
  const body = D(doc.documentElement, 'body')[0], sect = D(body, 'sectPr').pop(), sz = F(sect, 'pgSz'), mar = F(sect, 'pgMar'), inch = (v: string, d: number) => ((+v || d) / 1440).toFixed(3);
  const size = sz ? `${inch(A(sz, 'w'), 11906)}in ${inch(A(sz, 'h'), 16838)}in` : 'A4';
  const margin = mar ? `${inch(A(mar, 'top'), 1440)}in ${inch(A(mar, 'right'), 1440)}in ${inch(A(mar, 'bottom'), 1440)}in ${inch(A(mar, 'left'), 1440)}in` : '1in';
  return page(`@page{size:${size};margin:${margin}}body{font:11pt/1.4 Calibri,Carlito,"Segoe UI",Arial,sans-serif}p{margin:0 0 8pt}h1{font-size:20pt;margin:14pt 0 6pt}h2{font-size:16pt;margin:12pt 0 5pt}h3{font-size:13pt;margin:10pt 0 4pt}h4,h5,h6{font-size:11pt;margin:8pt 0 4pt}table{border-collapse:collapse;margin:6pt 0;width:100%}td{border:1px solid #888;padding:3pt 5pt;vertical-align:top}td p{margin:0}ul,ol{margin:0 0 8pt;padding-left:1.6em}.pb{display:block;break-after:page}a{color:#0b57d0}@media screen{body{max-width:8.3in;margin:0 auto;padding:.6in}}`, blocks(body));
}

/* ---------- Excel and CSV ---------- */
const colIndex = (ref: string) => [...ref.replace(/\d+/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
const table = (rows: string[][]) => `<table>${rows.map((r) => `<tr>${r.map((c) => `<td${/^-?[\d,.]+%?$/.test(c) ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</table>`;
const SHEET_CSS = '@page{size:A4 landscape;margin:10mm}body{font:9pt/1.3 Calibri,Carlito,Arial,sans-serif}h2{font-size:12pt;margin:0 0 6pt}table{border-collapse:collapse;margin-bottom:14pt}td{border:1px solid #bbb;padding:2pt 5pt;white-space:nowrap;max-width:3.2in;overflow:hidden;text-overflow:ellipsis}td.n{text-align:right}tr{break-inside:avoid}section+section{break-before:page}b{font-weight:700}@media screen{body{padding:16px}}';

async function xlsx(zip: JSZip) {
  const wb = await read(zip, 'xl/workbook.xml');
  if (!wb) throw new Error('This file is not an Excel workbook (.xlsx)');
  const rels = await relsOf(zip, 'xl/workbook.xml'), shared = D((await read(zip, 'xl/sharedStrings.xml'))?.documentElement, 'si').map((si) => D(si, 't').map((t) => t.textContent).join(''));
  const st = (await read(zip, 'xl/styles.xml'))?.documentElement, custom: Record<string, string> = {};
  for (const f of D(st, 'numFmt')) custom[A(f, 'numFmtId')] = A(f, 'formatCode');
  const bold = K(F(st, 'fonts'), 'font').map((f) => !!F(f, 'b'));
  const xfs = K(F(st, 'cellXfs'), 'xf').map((x) => { const id = +A(x, 'numFmtId'), code = (custom[id] || '').replace(/"[^"]*"|\[[^\]]*\]/g, ''); return { date: DATE_IDS.has(id) || /[dmyhs]/i.test(code), pct: id === 9 || id === 10 || code.includes('%'), bold: bold[+A(x, 'fontId')] }; });
  const date1904 = A(F(wb.documentElement, 'workbookPr'), 'date1904') === '1';
  let out = '', note = '';
  for (const sh of D(wb.documentElement, 'sheet')) {
    const r = rels[RID(sh)], doc = r && (await read(zip, r.target));
    if (!doc) continue;
    const grid: string[][] = [];
    let width = 0;
    const rows = D(doc.documentElement, 'row');
    if (rows.length > 3000) note = 'Long sheets are cut at 3,000 rows.';
    for (const row of rows.slice(0, 3000)) {
      const y = (+A(row, 'r') || grid.length + 1) - 1;
      for (const c of K(row, 'c')) {
        const x = colIndex(A(c, 'r')), t = A(c, 't'), raw = F(c, 'v')?.textContent ?? '', xf = xfs[+A(c, 's')] || { date: false, pct: false, bold: false };
        if (x < 0 || x > 60) continue;
        let val = t === 's' ? shared[+raw] ?? '' : t === 'inlineStr' ? D(c, 't').map((e) => e.textContent).join('') : t === 'b' ? (raw === '1' ? 'TRUE' : 'FALSE') : raw;
        if (!t || t === 'n') {
          const n = Number(raw);
          if (raw !== '' && !isNaN(n)) {
            if (xf.date) { const d = new Date(Date.UTC(1899, 11, 30) + (n + (date1904 ? 1462 : 0)) * 864e5), iso = d.toISOString(); val = n < 1 ? iso.slice(11, 16) : n % 1 ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : iso.slice(0, 10); }
            else if (xf.pct) val = `${+(n * 100).toFixed(2)}%`;
            else val = Number.isInteger(n) ? String(n) : String(+n.toFixed(6));
          }
        }
        (grid[y] ||= [])[x] = xf.bold ? `<b>${esc(val)}</b>` : esc(val);
        width = Math.max(width, x + 1);
      }
    }
    const filled = Array.from(grid, (row) => Array.from({ length: width }, (_, i) => row?.[i] ?? ''));
    while (filled.length && filled[filled.length - 1].every((c) => !c)) filled.pop();
    out += `<section><h2>${esc(A(sh, 'name'))}</h2>${filled.length ? table(filled) : '<p>(empty sheet)</p>'}</section>`;
  }
  return { html: page(SHEET_CSS, out || '<p>No sheets found.</p>'), note };
}

/* ---------- PowerPoint ---------- */
const hex = (el: El) => { const v = A(F(el, 'srgbClr'), 'val'); return /^[0-9a-f]{6}$/i.test(v) ? `#${v}` : ''; };
const IN = (emu: number) => (emu / 914400).toFixed(4);

async function pptx(zip: JSZip) {
  const pres = await read(zip, 'ppt/presentation.xml');
  if (!pres) throw new Error('This file is not a PowerPoint presentation (.pptx)');
  const rels = await relsOf(zip, 'ppt/presentation.xml'), sz = F(pres.documentElement, 'sldSz'), W = +A(sz, 'cx') || 9144000, H = +A(sz, 'cy') || 6858000;
  let out = '';
  for (const id of D(pres.documentElement, 'sldId')) {
    const path = rels[RID(id)]?.target, slide = path ? await read(zip, path) : null;
    if (!slide || !path) continue;
    const srels = await relsOf(zip, path), layoutPath = Object.values(srels).find((r) => r.type === 'slideLayout')?.target, layout = layoutPath ? await read(zip, layoutPath) : null;
    const masterPath = layoutPath ? Object.values(await relsOf(zip, layoutPath)).find((r) => r.type === 'slideMaster')?.target : '', master = masterPath ? await read(zip, masterPath) : null;
    const inherited = (type: string, idx: string): Element | null => {
      for (const src of [layout, master]) for (const sp of D(src?.documentElement, 'sp')) {
        const ph = D(F(sp, 'nvSpPr'), 'ph')[0], x = F(F(sp, 'spPr'), 'xfrm');
        if (ph && x && ((idx && A(ph, 'idx') === idx) || (A(ph, 'type') || 'body') === (type || 'body'))) return x;
      }
      return null;
    };
    const pics = new Map<string, string>();
    for (const b of D(slide.documentElement, 'blip')) { const r = srels[A(b, 'embed')]; if (r && !pics.has(A(b, 'embed'))) pics.set(A(b, 'embed'), await dataUrl(zip, r.target)); }

    type Map4 = (x: number, y: number, w: number, h: number) => [number, number, number, number];
    const box = (xf: El, map: Map4, extra = '') => { const o = F(xf, 'off'), e = F(xf, 'ext'), [x, y, w, h] = map(+A(o, 'x') || 0, +A(o, 'y') || 0, +A(e, 'cx') || 0, +A(e, 'cy') || 0), rot = +A(xf, 'rot') / 60000; return `left:${IN(x)}in;top:${IN(y)}in;width:${IN(w)}in;height:${IN(h)}in;${rot ? `transform:rotate(${rot}deg);` : ''}${extra}`; };
    const text = (body: El, type: string) => {
      const title = /title/i.test(type), base = title ? 40 : type === 'subTitle' ? 24 : type === 'body' || type === '' ? 22 : 18, scale = (+A(F(F(body, 'bodyPr'), 'normAutofit'), 'fontScale') || 100000) / 100000;
      return K(body, 'p').map((p) => {
        const pp = F(p, 'pPr'), lvl = +A(pp, 'lvl') || 0, al = A(pp, 'algn'), bullet = !title && type !== 'subTitle' && type !== 'other' && !F(pp, 'buNone');
        const runs = [...p.children].map((r) => {
          if (r.localName === 'br') return '<br>';
          if (r.localName !== 'r' && r.localName !== 'fld') return '';
          const rp = F(r, 'rPr'), size = (+A(rp, 'sz') / 100 || Math.max(10, base - lvl * 3)) * scale, color = hex(F(rp, 'solidFill'));
          return `<span style="font-size:${size.toFixed(1)}pt;${A(rp, 'b') === '1' || title ? 'font-weight:700;' : ''}${A(rp, 'i') === '1' ? 'font-style:italic;' : ''}${A(rp, 'u') && A(rp, 'u') !== 'none' ? 'text-decoration:underline;' : ''}${color ? `color:${color};` : ''}">${esc(F(r, 't')?.textContent || '')}</span>`;
        }).join('');
        const align = al === 'ctr' ? 'center' : al === 'r' ? 'right' : al === 'just' ? 'justify' : title && !al ? 'left' : '';
        return `<p style="margin-left:${lvl * 0.35}in;${align ? `text-align:${align};` : ''}">${bullet && runs ? '<span class="bu">•</span>' : ''}${runs || '&nbsp;'}</p>`;
      }).join('');
    };
    const walk = (tree: Element, map: Map4): string => [...tree.children].map((n) => {
      if (n.localName === 'sp') {
        const ph = D(F(n, 'nvSpPr'), 'ph')[0], type = ph ? A(ph, 'type') || 'body' : 'other', pr = F(n, 'spPr'), xf = F(pr, 'xfrm') || (ph ? inherited(A(ph, 'type'), A(ph, 'idx')) : null), body = F(n, 'txBody');
        if (!xf || (!body && !hex(F(pr, 'solidFill')))) return '';
        const anchor = A(F(body, 'bodyPr'), 'anchor'), fill = hex(F(pr, 'solidFill'));
        return `<div class="box" style="${box(xf, map, `justify-content:${anchor === 'ctr' ? 'center' : anchor === 'b' ? 'flex-end' : 'flex-start'};${fill ? `background:${fill};` : ''}`)}">${body ? text(body, type) : ''}</div>`;
      }
      if (n.localName === 'pic') { const src = pics.get(A(D(n, 'blip')[0], 'embed')), xf = F(F(n, 'spPr'), 'xfrm'); return src && xf ? `<img class="box" style="${box(xf, map)}" src="${src}" alt="">` : ''; }
      if (n.localName === 'grpSp') {
        const g = F(F(n, 'grpSpPr'), 'xfrm'), o = F(g, 'off'), e = F(g, 'ext'), co = F(g, 'chOff'), ce = F(g, 'chExt');
        if (!g) return walk(n, map);
        const kx = (+A(e, 'cx') || 1) / (+A(ce, 'cx') || +A(e, 'cx') || 1), ky = (+A(e, 'cy') || 1) / (+A(ce, 'cy') || +A(e, 'cy') || 1);
        return walk(n, (x, y, w, h) => map((+A(o, 'x') || 0) + (x - (+A(co, 'x') || 0)) * kx, (+A(o, 'y') || 0) + (y - (+A(co, 'y') || 0)) * ky, w * kx, h * ky));
      }
      if (n.localName === 'graphicFrame') {
        const tbl = D(n, 'tbl')[0], xf = F(n, 'xfrm');
        return tbl && xf ? `<div class="box" style="${box(xf, map)}"><table>${K(tbl, 'tr').map((tr) => `<tr>${K(tr, 'tc').map((tc) => `<td>${text(F(tc, 'txBody'), 'other')}</td>`).join('')}</tr>`).join('')}</table></div>` : '';
      }
      return '';
    }).join('');
    const tree = D(slide.documentElement, 'spTree')[0], bg = hex(F(D(slide.documentElement, 'bgPr')[0], 'solidFill'));
    out += `<section class="slide"${bg ? ` style="background:${bg}"` : ''}>${tree ? walk(tree, (x, y, w, h) => [x, y, w, h]) : ''}</section>`;
  }
  if (!out) throw new Error('No slides found in that presentation');
  const zoom = Math.min(1, 620 / ((W / 914400) * 96)).toFixed(3);
  return page(`@page{size:${IN(W)}in ${IN(H)}in;margin:0}body{font-family:Calibri,Carlito,"Segoe UI",Arial,sans-serif;color:#222}.slide{position:relative;width:${IN(W)}in;height:${IN(H)}in;overflow:hidden;background:#fff;break-after:page}.box{position:absolute;display:flex;flex-direction:column;padding:.05in .1in;overflow:hidden}img.box{padding:0;object-fit:fill}p{margin:0 0 .06in;line-height:1.15}.bu{display:inline-block;width:.25in}table{border-collapse:collapse;width:100%}td{border:1px solid #999;padding:.04in .08in}td p{margin:0}@media screen{body{zoom:${zoom};background:#ddd;padding:16px}.slide{margin:0 auto 16px;box-shadow:0 4px 18px rgba(0,0,0,.25)}}`, out);
}

const COPY: Record<Mode, { label: string; accept: string; note: string }> = {
  docx: { label: 'Drop a Word document (.docx)', accept: '.docx', note: 'Keeps headings, text formatting, lists, tables, images and links. Headers, footers, footnotes, columns, text boxes and exact fonts are not reproduced, so page breaks may fall in different places.' },
  xlsx: { label: 'Drop an Excel workbook (.xlsx) or a CSV file', accept: '.xlsx,.csv,.tsv', note: 'Each sheet becomes a table on landscape pages. Values, dates, percentages and bold text are kept. Charts, colours, merged cells, column widths and custom number formats are not.' },
  pptx: { label: 'Drop a PowerPoint presentation (.pptx)', accept: '.pptx', note: 'One slide per page, with text boxes, pictures, solid fills and tables placed where they sit on the slide. Theme colours and fonts, gradients, charts, SmartArt and animations are not reproduced, so slides will look plainer than in PowerPoint.' },
};

export default function OfficeToPdf({ mode }: { mode: Mode }) {
  const copy = COPY[mode];
  const [file, setFile] = useState<File | null>(null);
  const [html, setHtml] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  const open = async (f: File) => {
    setFile(f); setHtml(''); setError(''); setNote(''); setBusy(true);
    try {
      if (/\.(xls|doc|ppt)$/i.test(f.name)) throw new Error(`Old ${f.name.split('.').pop()!.toUpperCase()} files are not supported. Save the file as ${mode.toUpperCase()} first.`);
      if (mode === 'xlsx' && /\.(csv|tsv)$/i.test(f.name)) {
        const rows = parseCsv(await f.text(), /\.tsv$/i.test(f.name) ? '\t' : ',');
        setHtml(page(SHEET_CSS, `<section>${table(rows.slice(0, 5000).map((r) => r.map(esc)))}</section>`));
        if (rows.length > 5000) setNote('Long files are cut at 5,000 rows.');
      } else {
        let zip: JSZip;
        try { zip = await JSZip.loadAsync(f); } catch { throw new Error('That file could not be opened. It may be damaged, password protected, or in an older format.'); }
        if (mode === 'docx') setHtml(await docx(zip));
        else if (mode === 'pptx') setHtml(await pptx(zip));
        else { const r = await xlsx(zip); setHtml(r.html); setNote(r.note); }
      }
    } catch (e) { setError((e as Error).message || 'Could not read that file'); }
    setBusy(false);
  };

  return (
    <div className="stack">
      <FileDrop accept={copy.accept} label={copy.label} onFiles={([f]) => open(f)} />
      {file && <p className="note">{file.name} · {fmtBytes(file.size)}{busy ? ' · reading...' : ''}{note ? ` · ${note}` : ''}</p>}
      {error && <p className="error">{error}</p>}
      {html && (
        <>
          <iframe ref={frame} className="playframe tallframe" title="Preview" sandbox="allow-same-origin allow-modals" srcDoc={html} />
          <div className="bar"><button className="btn primary" onClick={() => frame.current?.contentWindow?.print()}>Save as PDF</button><span className="note">Opens the print dialog. Choose "Save as PDF" as the printer. Text in the PDF stays selectable.</span></div>
        </>
      )}
      <p className="note">{copy.note}</p>
    </div>
  );
}
