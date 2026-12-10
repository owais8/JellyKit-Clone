import { useEffect, useState } from 'react';
import FileDrop from '../../components/FileDrop';
import { canvas, ctx2d, loadImage, saveZip, toBlob, type Cv } from '../../lib/image';
import { baseName, download, fmtBytes } from '../../lib/util';

type Mode = 'stitch-v' | 'stitch-h' | 'grid' | 'sheet' | 'compare' | 'split' | 'dimensions' | 'palette' | 'base64' | 'ascii' | 'exif' | 'ico' | 'favicon' | 'gif-frames' | 'placeholder' | 'app-icon' | 'text-favicon' | 'noise' | 'viewer' | 'code-image' | 'og-image';
interface Out { cv?: Cv; text?: string; files?: { name: string; blob: Blob }[]; zip?: string; name?: string; colors?: string[]; pair?: string[] }
type O = Record<string, any>;
type Field = [key: string, label: string, def: number | string, kind?: 'color' | 'text' | 'area' | string[]];

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const fit = (src: Cv, size: number) => {
  const c = canvas(size, size), k = Math.min(size / src.width, size / src.height), x = ctx2d(c);
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, (size - src.width * k) / 2, (size - src.height * k) / 2, src.width * k, src.height * k);
  return c;
};

async function ico(src: Cv, sizes: number[]) {
  const pngs = await Promise.all(sizes.map(async (s) => new Uint8Array(await (await toBlob(fit(src, s))).arrayBuffer())));
  const head = new DataView(new ArrayBuffer(6 + 16 * sizes.length));
  head.setUint16(2, 1, true); head.setUint16(4, sizes.length, true);
  let at = head.byteLength;
  sizes.forEach((s, i) => {
    const e = 6 + i * 16;
    head.setUint8(e, s % 256); head.setUint8(e + 1, s % 256); head.setUint16(e + 4, 1, true); head.setUint16(e + 6, 32, true);
    head.setUint32(e + 8, pngs[i].length, true); head.setUint32(e + 12, at, true);
    at += pngs[i].length;
  });
  return new Blob([head.buffer, ...pngs.map((p) => p as BlobPart)], { type: 'image/x-icon' });
}

function exif(buf: ArrayBuffer): string {
  const v = new DataView(buf);
  if (v.byteLength < 12 || v.getUint16(0) !== 0xffd8) return 'EXIF is read from JPEG files. This file is not a JPEG.';
  let base = 0;
  for (let o = 2; o + 10 < v.byteLength;) {
    const marker = v.getUint16(o);
    if ((marker & 0xff00) !== 0xff00) break;
    if (marker === 0xffe1 && v.getUint32(o + 4) === 0x45786966) { base = o + 10; break; }
    o += 2 + v.getUint16(o + 2);
  }
  if (!base) return 'No EXIF data found in this file.';
  const le = v.getUint16(base) === 0x4949, u16 = (p: number) => v.getUint16(p, le), u32 = (p: number) => v.getUint32(p, le);
  const vals: Record<string, any> = {};
  const NAMES: Record<number, string> = { 0x010f: 'Make', 0x0110: 'Model', 0x0112: 'Orientation', 0x0131: 'Software', 0x0132: 'Modified', 0x013b: 'Artist', 0x8298: 'Copyright', 0x829a: 'Exposure', 0x829d: 'Aperture', 0x8827: 'ISO', 0x9003: 'Taken', 0x920a: 'Focal length', 0xa002: 'Width', 0xa003: 'Height', 0xa434: 'Lens' };
  const GPS: Record<number, string> = { 1: 'latRef', 2: 'lat', 3: 'lonRef', 4: 'lon', 6: 'alt' };
  const read = (ifd: number, names: Record<number, string>) => {
    const ptr: Record<number, number> = {};
    if (ifd + 2 > v.byteLength) return ptr;
    for (let i = 0, n = u16(ifd); i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (e + 12 > v.byteLength) break;
      const tag = u16(e), type = u16(e + 2), count = u32(e + 4), len = ([0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8][type] || 1) * count;
      const at = len > 4 ? base + u32(e + 8) : e + 8;
      if (at + len > v.byteLength) continue;
      let val: any;
      if (type === 2) val = new TextDecoder().decode(new Uint8Array(buf, at, Math.max(0, count - 1))).trim();
      else if (type === 5) val = Array.from({ length: count }, (_, k) => u32(at + k * 8) / (u32(at + k * 8 + 4) || 1));
      else if (type === 10) val = Array.from({ length: count }, (_, k) => v.getInt32(at + k * 8, le) / (v.getInt32(at + k * 8 + 4, le) || 1));
      else if (type === 3) val = u16(at);
      else if (type === 4) val = u32(at);
      else continue;
      if (tag === 0x8769 || tag === 0x8825) ptr[tag] = val;
      else if (names[tag]) vals[names[tag]] = val;
    }
    return ptr;
  };
  const p = read(base + u32(base + 4), NAMES);
  if (p[0x8769]) read(base + p[0x8769], NAMES);
  if (p[0x8825]) read(base + p[0x8825], GPS);
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);
  const rows: string[] = [];
  for (const k of ['Make', 'Model', 'Lens', 'Taken', 'Modified', 'Software', 'Artist', 'Copyright', 'Width', 'Height', 'Orientation', 'ISO']) if (vals[k] !== undefined && vals[k] !== '') rows.push(`${k}: ${one(vals[k])}`);
  if (vals.Exposure) { const t = one(vals.Exposure); rows.push(`Exposure: ${t >= 1 ? t + ' s' : `1/${Math.round(1 / t)} s`}`); }
  if (vals.Aperture) rows.push(`Aperture: f/${one(vals.Aperture).toFixed(1)}`);
  if (vals['Focal length']) rows.push(`Focal length: ${one(vals['Focal length']).toFixed(0)} mm`);
  if (Array.isArray(vals.lat) && Array.isArray(vals.lon)) {
    const deg = (a: number[], ref: string) => (a[0] + a[1] / 60 + a[2] / 3600) * (/[SW]/.test(ref || '') ? -1 : 1);
    rows.push(`GPS: ${deg(vals.lat, vals.latRef).toFixed(6)}, ${deg(vals.lon, vals.lonRef).toFixed(6)}`, 'This photo reveals where it was taken.');
    if (vals.alt) rows.push(`Altitude: ${one(vals.alt).toFixed(1)} m`);
  }
  return rows.length ? rows.join('\n') : 'EXIF block is present but holds none of the common fields.';
}

function palette(src: Cv, n: number) {
  const s = canvas(80, 80);
  ctx2d(s).drawImage(src, 0, 0, 80, 80);
  const d = ctx2d(s).getImageData(0, 0, 80, 80).data, buckets = new Map<number, number[]>();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    const k = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4), b = buckets.get(k) || [0, 0, 0, 0];
    b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++;
    buckets.set(k, b);
  }
  const picked: number[][] = [];
  for (const b of [...buckets.values()].sort((a, b) => b[3] - a[3]).map((b) => [b[0] / b[3], b[1] / b[3], b[2] / b[3]])) {
    if (picked.every((q) => Math.hypot(q[0] - b[0], q[1] - b[1], q[2] - b[2]) > 42)) picked.push(b);
    if (picked.length >= n) break;
  }
  return picked.map((c) => '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join(''));
}

function layout(imgs: Cv[], names: string[], o: O, labels: boolean) {
  const cols = Math.max(1, Math.min(Number(o.cols) || 1, imgs.length)), rows = Math.ceil(imgs.length / cols), gap = Number(o.gap) || 0;
  const cw = Number(o.cell) || 400, ch = Math.round(cw / (imgs[0].width / imgs[0].height)), lab = labels ? 26 : 0;
  const c = canvas(cols * cw + (cols + 1) * gap, rows * (ch + lab) + (rows + 1) * gap), x = ctx2d(c);
  x.fillStyle = o.bg; x.fillRect(0, 0, c.width, c.height);
  x.font = '13px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  imgs.forEach((im, i) => {
    const cx = gap + (i % cols) * (cw + gap), cy = gap + Math.floor(i / cols) * (ch + lab + gap), k = Math.min(cw / im.width, ch / im.height);
    x.drawImage(im, cx + (cw - im.width * k) / 2, cy + (ch - im.height * k) / 2, im.width * k, im.height * k);
    if (labels) { x.fillStyle = '#444'; x.fillText(names[i], cx + cw / 2, cy + ch + lab / 2, cw); }
  });
  return c;
}

export const CFG: Record<Mode, { multi?: boolean; noFile?: boolean; fields?: Field[]; action?: string; run: (imgs: Cv[], files: File[], o: O) => Promise<Out> | Out }> = {
  'stitch-v': { multi: true, fields: [['gap', 'Gap px', 0], ['bg', 'Background', '#ffffff', 'color']], run: (imgs, _, o) => {
    const w = Math.max(...imgs.map((i) => i.width)), hs = imgs.map((i) => Math.round((i.height * w) / i.width)), gap = Number(o.gap) || 0;
    const c = canvas(w, hs.reduce((a, b) => a + b, 0) + gap * (imgs.length - 1)), x = ctx2d(c);
    x.fillStyle = o.bg; x.fillRect(0, 0, c.width, c.height);
    let y = 0;
    imgs.forEach((im, i) => { x.drawImage(im, 0, y, w, hs[i]); y += hs[i] + gap; });
    return { cv: c, name: 'stitched.png' };
  } },
  'stitch-h': { multi: true, fields: [['gap', 'Gap px', 0], ['bg', 'Background', '#ffffff', 'color']], run: (imgs, _, o) => {
    const h = Math.max(...imgs.map((i) => i.height)), ws = imgs.map((i) => Math.round((i.width * h) / i.height)), gap = Number(o.gap) || 0;
    const c = canvas(ws.reduce((a, b) => a + b, 0) + gap * (imgs.length - 1), h), x = ctx2d(c);
    x.fillStyle = o.bg; x.fillRect(0, 0, c.width, c.height);
    let at = 0;
    imgs.forEach((im, i) => { x.drawImage(im, at, 0, ws[i], h); at += ws[i] + gap; });
    return { cv: c, name: 'stitched.png' };
  } },
  grid: { multi: true, fields: [['cols', 'Columns', 2], ['cell', 'Cell width px', 600], ['gap', 'Gap px', 12], ['bg', 'Background', '#ffffff', 'color']], run: (imgs, f, o) => ({ cv: layout(imgs, f.map((x) => x.name), o, false), name: 'combined.png' }) },
  sheet: { multi: true, fields: [['cols', 'Columns', 4], ['cell', 'Thumbnail width px', 300], ['gap', 'Gap px', 16], ['bg', 'Background', '#ffffff', 'color']], run: (imgs, f, o) => ({ cv: layout(imgs, f.map((x) => x.name), o, true), name: 'contact-sheet.png' }) },
  compare: { multi: true, run: async (imgs) => {
    if (imgs.length < 2) throw new Error('Add two images to compare');
    const same = imgs[0].width === imgs[1].width && imgs[0].height === imgs[1].height;
    let diff = '';
    if (same) {
      const a = ctx2d(imgs[0]).getImageData(0, 0, imgs[0].width, imgs[0].height).data, b = ctx2d(imgs[1]).getImageData(0, 0, imgs[1].width, imgs[1].height).data;
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++;
      diff = `\nPixels that differ: ${n.toLocaleString()} (${((n / (a.length / 4)) * 100).toFixed(2)}%)`;
    }
    return { pair: [imgs[0].toDataURL(), imgs[1].toDataURL()], text: `A: ${imgs[0].width} x ${imgs[0].height}\nB: ${imgs[1].width} x ${imgs[1].height}${same ? diff : '\nSizes differ, so pixels are not compared.'}` };
  } },
  split: { fields: [['rows', 'Rows', 2], ['cols', 'Columns', 2]], action: 'Split and save ZIP', run: async ([im], [f], o) => {
    const rows = Math.max(1, Math.min(+o.rows || 1, 50)), cols = Math.max(1, Math.min(+o.cols || 1, 50)), w = im.width / cols, h = im.height / rows, files = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const t = canvas(w, h);
      ctx2d(t).drawImage(im, c * w, r * h, w, h, 0, 0, t.width, t.height);
      files.push({ name: `${baseName(f.name)}-r${r + 1}-c${c + 1}.png`, blob: await toBlob(t) });
    }
    return { files, zip: `${baseName(f.name)}-tiles.zip`, text: `${files.length} tiles of ${Math.round(w)} x ${Math.round(h)} px` };
  } },
  dimensions: { multi: true, run: (imgs, files) => ({ text: imgs.map((im, i) => { const g = gcd(im.width, im.height); return `${files[i].name}\n  ${im.width} x ${im.height} px · ${((im.width * im.height) / 1e6).toFixed(2)} MP · ${im.width / g}:${im.height / g} · ${fmtBytes(files[i].size)}`; }).join('\n') }) },
  palette: { fields: [['n', 'Colours', 6]], run: ([im], _, o) => { const colors = palette(im, Math.max(2, Math.min(+o.n || 6, 16))); return { colors, text: colors.join('\n') }; } },
  base64: { run: async (_, [f]) => {
    const b = new Uint8Array(await f.arrayBuffer());
    let bin = '';
    for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return { text: `data:${f.type || 'application/octet-stream'};base64,${btoa(bin)}` };
  } },
  ascii: { fields: [['w', 'Width in characters', 100], ['ramp', 'Characters, dark to light', '@%#*+=-:. ', 'text']], run: ([im], _, o) => {
    const w = Math.max(10, Math.min(+o.w || 100, 400)), h = Math.max(1, Math.round((im.height / im.width) * w * 0.5)), s = canvas(w, h), ramp = String(o.ramp) || '@ ';
    ctx2d(s).fillStyle = '#fff'; ctx2d(s).fillRect(0, 0, w, h); ctx2d(s).drawImage(im, 0, 0, w, h);
    const d = ctx2d(s).getImageData(0, 0, w, h).data;
    let out = '';
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; out += ramp[Math.min(ramp.length - 1, Math.floor(((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 256) * ramp.length))]; } out += '\n'; }
    return { text: out };
  } },
  exif: { run: async (_, [f]) => ({ text: exif(await f.arrayBuffer()) }) },
  ico: { action: 'Save .ico', run: async ([im], [f]) => ({ files: [{ name: `${baseName(f.name)}.ico`, blob: await ico(im, [16, 32, 48, 64, 128, 256]) }], text: 'One .ico holding 16, 32, 48, 64, 128 and 256 px versions.' }) },
  favicon: { action: 'Save favicon ZIP', run: async ([im]) => {
    const png = async (s: number, name: string) => ({ name, blob: await toBlob(fit(im, s)) });
    return {
      files: [{ name: 'favicon.ico', blob: await ico(im, [16, 32, 48]) }, await png(16, 'favicon-16x16.png'), await png(32, 'favicon-32x32.png'), await png(180, 'apple-touch-icon.png'), await png(192, 'android-chrome-192x192.png'), await png(512, 'android-chrome-512x512.png')],
      zip: 'favicons.zip',
      text: '<link rel="icon" href="/favicon.ico" sizes="48x48">\n<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    };
  } },
  'gif-frames': { action: 'Save frames as ZIP', run: async (_, [f]) => {
    const Dec = (window as any).ImageDecoder;
    if (!Dec) throw new Error('This browser cannot split GIF frames. Chrome, Edge and recent Firefox can.');
    const dec = new Dec({ data: await f.arrayBuffer(), type: f.type || 'image/gif' });
    await dec.tracks.ready;
    const n = Math.min(dec.tracks.selectedTrack.frameCount, 500), files = [];
    for (let i = 0; i < n; i++) {
      const { image } = await dec.decode({ frameIndex: i }), c = canvas(image.displayWidth, image.displayHeight);
      ctx2d(c).drawImage(image, 0, 0);
      image.close();
      files.push({ name: `${baseName(f.name)}-${String(i + 1).padStart(3, '0')}.png`, blob: await toBlob(c) });
    }
    return { files, zip: `${baseName(f.name)}-frames.zip`, text: `${n} frames` };
  } },
  'app-icon': { action: 'Save icons as ZIP', run: async ([im]) => {
    const sizes = [1024, 512, 256, 192, 180, 167, 152, 144, 120, 96, 72, 48, 32, 16], files = [];
    for (const s of sizes) files.push({ name: `icon-${s}.png`, blob: await toBlob(fit(im, s)) });
    return { files, zip: 'app-icons.zip', text: `${sizes.length} PNG icons: ${sizes.join(', ')} px` };
  } },
  'text-favicon': { noFile: true, fields: [['t', 'Letter or emoji', 'T', 'text'], ['bg', 'Background', '#c2391a', 'color'], ['fg', 'Text colour', '#ffffff', 'color'], ['r', 'Corner radius %', 22]], run: (_, __, o) => {
    const c = canvas(512, 512), x = ctx2d(c), label = [...String(o.t)].slice(0, 3).join('') || '?';
    x.fillStyle = o.bg; x.beginPath(); x.roundRect(0, 0, 512, 512, (512 * Math.max(0, Math.min(+o.r || 0, 50))) / 100); x.fill();
    x.fillStyle = o.fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${[...label].length > 1 ? 230 : 330}px system-ui, sans-serif`;
    x.fillText(label, 256, 276, 460);
    return { cv: c, name: 'favicon-512.png' };
  } },
  noise: { noFile: true, fields: [['w', 'Width', 512], ['h', 'Height', 512], ['k', 'Strength %', 40], ['bg', 'Base colour', '#808080', 'color'], ['m', 'Grain', 'Mono', 'text']], run: (_, __, o) => {
    const w = Math.max(1, Math.min(+o.w || 1, 4096)), h = Math.max(1, Math.min(+o.h || 1, 4096)), c = canvas(w, h), x = ctx2d(c), k = (Math.max(0, Math.min(+o.k || 0, 100)) / 100) * 255, mono = !/col/i.test(String(o.m));
    x.fillStyle = o.bg; x.fillRect(0, 0, w, h);
    const im = x.getImageData(0, 0, w, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * k; d[i] += n; d[i + 1] += mono ? n : (Math.random() - 0.5) * k; d[i + 2] += mono ? n : (Math.random() - 0.5) * k; }
    x.putImageData(im, 0, 0);
    return { cv: c, name: `noise-${w}x${h}.png` };
  } },
  viewer: { run: ([im], [f]) => { const g = gcd(im.width, im.height); return { cv: im, name: f.name.replace(/\.[^.]+$/, '') + '.png', text: `${f.name}\n${im.width} x ${im.height} px · ${((im.width * im.height) / 1e6).toFixed(2)} MP · ${im.width / g}:${im.height / g} · ${fmtBytes(f.size)} · ${f.type || 'unknown type'}` }; } },
  'code-image': { noFile: true, fields: [['code', 'Code', 'function greet(name) {\n  // say hello\n  return `Hello, ${name}!`;\n}\n\ngreet("world");', 'area'], ['theme', 'Theme', 'Dark', ['Dark', 'Light']], ['a', 'Background 1', '#7a4fd6', 'color'], ['b', 'Background 2', '#f0714c', 'color'], ['title', 'Window title', 'example.js', 'text']], run: (_, __, o) => {
    const lines = String(o.code).replace(/\t/g, '  ').split('\n').slice(0, 200), fs = 26, lh = fs * 1.5, pad = 44, top = 52, m = 64, font = `${fs}px ui-monospace, "Cascadia Code", Consolas, Menlo, monospace`, probe = ctx2d(canvas(1, 1));
    probe.font = font;
    const cardW = Math.max(420, ...lines.map((l) => probe.measureText(l).width)) + pad * 2, cardH = lines.length * lh + pad + top + 20, c = canvas(cardW + m * 2, cardH + m * 2), x = ctx2d(c), dark = o.theme !== 'Light';
    const g = x.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, o.a); g.addColorStop(1, o.b); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    x.save(); x.shadowColor = 'rgb(0 0 0 / 0.4)'; x.shadowBlur = 40; x.shadowOffsetY = 18; x.fillStyle = dark ? '#1e1e2e' : '#ffffff'; x.beginPath(); x.roundRect(m, m, cardW, cardH, 18); x.fill(); x.restore();
    ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { x.fillStyle = col; x.beginPath(); x.arc(m + 28 + i * 24, m + 28, 7.5, 0, Math.PI * 2); x.fill(); });
    x.fillStyle = dark ? '#8a8aa0' : '#777'; x.font = '16px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(o.title), m + cardW / 2, m + 28, cardW - 200);
    x.font = font; x.textAlign = 'left'; x.textBaseline = 'top';
    const col = dark ? { base: '#cdd6f4', com: '#6c7086', str: '#a6e3a1', key: '#cba6f7', num: '#fab387' } : { base: '#24292f', com: '#8a9199', str: '#0a7a3d', key: '#8250df', num: '#b35900' };
    const re = /(\/\/.*$|#.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`)|\b(const|let|var|function|return|if|else|for|while|import|from|export|default|class|new|async|await|def|public|private|static|void|int|string|true|false|null|undefined|try|catch|throw)\b|\b(\d+(?:\.\d+)?)\b/g;
    lines.forEach((line, i) => {
      let at = m + pad, last = 0;
      const y = m + top + i * lh, put = (t: string, color: string) => { x.fillStyle = color; x.fillText(t, at, y); at += x.measureText(t).width; };
      for (const hit of line.matchAll(re)) { put(line.slice(last, hit.index), col.base); put(hit[0], hit[1] ? col.com : hit[2] ? col.str : hit[3] ? col.key : col.num); last = hit.index! + hit[0].length; }
      put(line.slice(last), col.base);
    });
    return { cv: c, name: 'code.png' };
  } },
  'og-image': { noFile: true, fields: [['t', 'Title', 'A clear headline for your link preview', 'text'], ['s', 'Subtitle', 'One supporting line that says what this is', 'text'], ['brand', 'Brand', 'yoursite.com', 'text'], ['size', 'Size', '1200x630 Link preview', ['1200x630 Link preview', '1080x1080 Square post', '1080x1920 Story', '1600x900 Wide post']], ['a', 'Background 1', '#1b1464', 'color'], ['b', 'Background 2', '#c2391a', 'color'], ['fg', 'Text', '#ffffff', 'color']], run: (_, __, o) => {
    const [w, h] = String(o.size).match(/^(\d+)x(\d+)/)!.slice(1).map(Number), c = canvas(w, h), x = ctx2d(c), u = Math.min(w, h) / 630, mx = 80 * u, g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, o.a); g.addColorStop(1, o.b); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const wrap = (t: string, size: number, weight: number, y: number, max: number) => {
      x.font = `${weight} ${size}px "Inter Variable", system-ui, sans-serif`;
      const out: string[] = [];
      let line = '';
      for (const word of t.split(' ')) { if (line && x.measureText(line + ' ' + word).width > w - mx * 2) { out.push(line); line = word; } else line = line ? line + ' ' + word : word; }
      out.push(line);
      out.slice(0, max).forEach((l, i) => x.fillText(l, mx, y + i * size * 1.14));
      return y + Math.min(out.length, max) * size * 1.14;
    };
    x.fillStyle = o.fg; x.textBaseline = 'top';
    const end = wrap(String(o.t), 68 * u, 800, h * 0.24, 4);
    x.globalAlpha = 0.82; wrap(String(o.s), 30 * u, 400, end + 22 * u, 3);
    x.globalAlpha = 1; x.font = `600 ${26 * u}px "Inter Variable", system-ui, sans-serif`; x.textBaseline = 'bottom'; x.fillText(String(o.brand), mx, h - 60 * u);
    return { cv: c, name: `social-${w}x${h}.png` };
  } },
  placeholder: { noFile: true, fields: [['w', 'Width', 1200], ['h', 'Height', 630], ['bg', 'Background', '#d8dde6', 'color'], ['fg', 'Text colour', '#5b6472', 'color'], ['t', 'Text (empty for size)', '', 'text']], run: (_, __, o) => {
    const w = Math.max(1, Math.min(+o.w || 1, 8000)), h = Math.max(1, Math.min(+o.h || 1, 8000)), c = canvas(w, h), x = ctx2d(c), label = String(o.t) || `${w} x ${h}`;
    x.fillStyle = o.bg; x.fillRect(0, 0, w, h);
    x.fillStyle = o.fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `600 ${Math.max(10, Math.min(h / 4, (w / label.length) * 1.3))}px system-ui, sans-serif`;
    x.fillText(label, w / 2, h / 2, w * 0.92);
    return { cv: c, name: `placeholder-${w}x${h}.png` };
  } },
};

export default function ImageKit({ mode }: { mode: Mode }) {
  const cfg = CFG[mode];
  const [files, setFiles] = useState<File[]>([]);
  const [o, setO] = useState<O>(() => Object.fromEntries((cfg.fields || []).map((f) => [f[0], f[2]])));
  const [out, setOut] = useState<(Out & { url?: string; blob?: Blob }) | null>(null);
  const [error, setError] = useState('');
  const [split, setSplit] = useState(50);

  useEffect(() => {
    let dead = false;
    if (!cfg.noFile && !files.length) { setOut(null); return; }
    const id = setTimeout(async () => {
      try {
        const imgs = mode === 'base64' || mode === 'exif' || mode === 'gif-frames' ? [] : await Promise.all(files.map(loadImage));
        const res: Out & { url?: string; blob?: Blob } = await cfg.run(imgs, files, o);
        if (res.cv) { res.blob = await toBlob(res.cv); res.url = URL.createObjectURL(res.blob); }
        if (!dead) { setOut((old) => { if (old?.url) URL.revokeObjectURL(old.url); return res; }); setError(''); }
      } catch (e) { if (!dead) { setOut(null); setError((e as Error).message || 'Could not process that file'); } }
    }, 200);
    return () => { dead = true; clearTimeout(id); };
  }, [files, o, cfg, mode]);

  const saveFiles = () => out?.files && (out.zip ? saveZip(out.files, out.zip) : out.files.forEach((f) => download(f.blob, f.name)));
  return (
    <div className="stack">
      {!cfg.noFile && <FileDrop multiple={cfg.multi} accept={mode === 'gif-frames' ? 'image/gif,image/webp,image/apng' : 'image/*'} label={cfg.multi ? 'Drop images here' : 'Drop an image here'} onFiles={(f) => setFiles((cur) => (cfg.multi ? [...cur, ...f] : f))} />}
      {cfg.multi && files.length > 0 && <div className="bar"><span className="note">{files.length} image{files.length > 1 ? 's' : ''}: {files.map((f) => f.name).join(', ')}</span><button className="btn" onClick={() => setFiles([])}>Clear</button></div>}
      {cfg.fields && (
        <div className="opts">
          {cfg.fields.map(([key, label, def, kind]) => (
            <label key={key} className={kind === 'text' ? 'grow' : kind === 'area' ? 'full' : undefined}>{label}
              {kind === 'area' ? <textarea className="io short" value={o[key]} spellCheck={false} onChange={(e) => setO({ ...o, [key]: e.target.value })} />
                : Array.isArray(kind) ? <select value={o[key]} onChange={(e) => setO({ ...o, [key]: e.target.value })}>{kind.map((c) => <option key={c}>{c}</option>)}</select>
                : kind === 'color' ? <input type="color" className="colorbox" value={o[key]} onChange={(e) => setO({ ...o, [key]: e.target.value })} />
                : <input type={typeof def === 'number' ? 'number' : 'text'} value={o[key]} onChange={(e) => setO({ ...o, [key]: e.target.value })} />}
            </label>
          ))}
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {out?.pair && (
        <>
          <div className="compare" style={{ ['--split' as any]: `${split}%` }}><img src={out.pair[1]} alt="Image B" /><img src={out.pair[0]} alt="Image A" /></div>
          <input type="range" className="wide" min={0} max={100} value={split} onChange={(e) => setSplit(+e.target.value)} aria-label="Comparison position" />
        </>
      )}
      {out?.colors && <div className="chips">{out.colors.map((c) => <button key={c} style={{ background: c }} title={`Copy ${c}`} onClick={() => navigator.clipboard.writeText(c)}><span>{c}</span></button>)}</div>}
      {out?.url && <div className="stagebox"><img src={out.url} alt="Result preview" /></div>}
      {out?.text && <pre className={`out${mode === 'ascii' ? ' ascii' : ''}`}>{out.text.length > 20000 && mode === 'base64' ? out.text.slice(0, 20000) + '\n... (truncated here, copy gives all of it)' : out.text}</pre>}
      <div className="bar">
        {out?.blob && <button className="btn primary" onClick={() => download(out.blob!, out.name || 'image.png')}>Save image</button>}
        {out?.files && <button className="btn primary" onClick={saveFiles}>{cfg.action || 'Save'}</button>}
        {out?.text && <button className="btn" onClick={() => navigator.clipboard.writeText(out.text!)}>Copy text</button>}
        {out?.cv && <span className="note">{out.cv.width} x {out.cv.height}{out.blob ? ` · ${fmtBytes(out.blob.size)}` : ''}</span>}
      </div>
    </div>
  );
}
