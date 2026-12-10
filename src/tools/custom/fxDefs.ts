import { canvas, ctx2d, type Cv } from '../../lib/image';
import { hexToRgb, type RGB } from '../../lib/color';

export interface Param {
  key: string;
  label: string;
  type: 'range' | 'color' | 'text' | 'select';
  default: number | string;
  min?: number;
  max?: number;
  step?: number;
  choices?: string[];
}
export interface Fx { params: Param[]; apply: (src: Cv, p: Record<string, any>) => Cv; alpha?: boolean }

const R = (key: string, label: string, def: number, min: number, max: number, step = 1): Param => ({ key, label, type: 'range', default: def, min, max, step });
const C = (key: string, label: string, def: string): Param => ({ key, label, type: 'color', default: def });
const T = (key: string, label: string, def: string): Param => ({ key, label, type: 'text', default: def });
const S = (key: string, label: string, choices: string[], def = choices[0]): Param => ({ key, label, type: 'select', default: def, choices });

const rgbOf = (hex: string): RGB => hexToRgb(hex) || [0, 0, 0];
const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
const copy = (s: Cv) => { const c = canvas(s.width, s.height); ctx2d(c).drawImage(s, 0, 0); return c; };
const css = (s: Cv, filter: string) => { const c = canvas(s.width, s.height), x = ctx2d(c); x.filter = filter; x.drawImage(s, 0, 0); return c; };
const px = (s: Cv, fn: (d: Uint8ClampedArray, w: number, h: number) => void) => {
  const c = copy(s), x = ctx2d(c), im = x.getImageData(0, 0, c.width, c.height);
  fn(im.data, c.width, c.height);
  x.putImageData(im, 0, 0);
  return c;
};
const lut = (s: Cv, f: (v: number) => number) => {
  const t = Uint8ClampedArray.from({ length: 256 }, (_, v) => f(v));
  return px(s, (d) => { for (let i = 0; i < d.length; i += 4) { d[i] = t[d[i]]; d[i + 1] = t[d[i + 1]]; d[i + 2] = t[d[i + 2]]; } });
};
const conv = (s: Cv, k: number[], bias = 0) => px(s, (d, w, h) => {
  const src = d.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let ch = 0; ch < 3; ch++) {
    let acc = 0;
    for (let j = -1; j <= 1; j++) {
      const yy = Math.min(h - 1, Math.max(0, y + j)) * w;
      for (let i = -1; i <= 1; i++) acc += src[(yy + Math.min(w - 1, Math.max(0, x + i))) * 4 + ch] * k[(j + 1) * 3 + i + 1];
    }
    d[(y * w + x) * 4 + ch] = acc + bias;
  }
});
const matrix = (s: Cv, m: number[]) => px(s, (d) => {
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    d[i] = m[0] * r + m[1] * g + m[2] * b; d[i + 1] = m[3] * r + m[4] * g + m[5] * b; d[i + 2] = m[6] * r + m[7] * g + m[8] * b;
  }
});
const pixelate = (s: Cv, block: number) => {
  const small = canvas(s.width / block, s.height / block);
  ctx2d(small).drawImage(s, 0, 0, small.width, small.height);
  const c = canvas(s.width, s.height), x = ctx2d(c);
  x.imageSmoothingEnabled = false;
  x.drawImage(small, 0, 0, c.width, c.height);
  return c;
};
const rounded = (s: Cv, radius: number) => {
  const c = canvas(s.width, s.height), x = ctx2d(c);
  x.beginPath();
  x.roundRect(0, 0, c.width, c.height, radius);
  x.clip();
  x.drawImage(s, 0, 0);
  return c;
};
/** Wraps text to a width and draws it centred on (cx, y), growing downward or upward. */
function drawLines(x: CanvasRenderingContext2D, text: string, cx: number, y: number, maxW: number, lh: number, up = false, stroke = false) {
  const out: string[] = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      if (line && x.measureText(line + ' ' + w).width > maxW) { out.push(line); line = w; } else line = line ? line + ' ' + w : w;
    }
    out.push(line);
  }
  out.forEach((l, i) => {
    const yy = up ? y - (out.length - 1 - i) * lh : y + i * lh;
    if (stroke) x.strokeText(l, cx, yy);
    x.fillText(l, cx, yy);
  });
  return out.length;
}
const FONT = '"Inter Variable", system-ui, sans-serif';

/** Draws the screenshot inside a window or device frame. */
function frame(s: Cv, kind: string, p: Record<string, any>) {
  const u = Math.max(8, Math.round(s.width / 60));
  const pad = Math.round((s.width * Number(p.pad)) / 100);
  const phone = kind === 'phone';
  const bar = phone ? 0 : u * 3;
  const bezel = phone ? u * 1.4 : 0;
  const w = s.width + bezel * 2, h = s.height + bar + bezel * 2;
  const c = canvas(w + pad * 2, h + pad * 2), x = ctx2d(c);
  if (pad) { x.fillStyle = p.bg; x.fillRect(0, 0, c.width, c.height); }
  const radius = phone ? u * 4 : kind === 'windows' ? u * 0.6 : u;
  x.save();
  x.shadowColor = 'rgb(0 0 0 / 0.35)'; x.shadowBlur = pad ? u * 3 : 0; x.shadowOffsetY = pad ? u : 0;
  x.fillStyle = phone ? '#111' : p.theme === 'Dark' ? '#2a2a2e' : '#eceef1';
  x.beginPath(); x.roundRect(pad, pad, w, h, radius); x.fill();
  x.restore();
  x.save();
  x.beginPath(); x.roundRect(pad + bezel, pad + bezel + bar, s.width, s.height, phone ? u * 2.8 : [0, 0, radius, radius]); x.clip();
  x.drawImage(s, pad + bezel, pad + bezel + bar);
  x.restore();
  const cy = pad + bar / 2, ink = p.theme === 'Dark' ? '#d0d0d4' : '#55585e';
  if (kind === 'macos' || kind === 'browser') ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { x.fillStyle = col; x.beginPath(); x.arc(pad + u * 1.6 + i * u * 1.5, cy, u * 0.45, 0, Math.PI * 2); x.fill(); });
  if (kind === 'browser') {
    x.fillStyle = p.theme === 'Dark' ? '#1c1c1f' : '#fff';
    x.beginPath(); x.roundRect(pad + u * 7, cy - u * 0.9, w - u * 9, u * 1.8, u * 0.9); x.fill();
    x.fillStyle = ink; x.font = `${u * 0.95}px ${FONT}`; x.textBaseline = 'middle';
    x.fillText(String(p.url), pad + u * 8, cy + 1, w - u * 11);
  }
  if (kind === 'macos' && p.url) { x.fillStyle = ink; x.font = `600 ${u}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(p.url), pad + w / 2, cy + 1, w - u * 14); }
  if (kind === 'windows') {
    x.fillStyle = ink; x.font = `${u}px ${FONT}`; x.textBaseline = 'middle';
    x.fillText(String(p.url), pad + u * 1.2, cy + 1, w - u * 12);
    x.strokeStyle = ink; x.lineWidth = Math.max(1, u / 10);
    const gx = pad + w - u * 1.8, k = u * 0.4;
    x.beginPath(); x.moveTo(gx - k, cy - k); x.lineTo(gx + k, cy + k); x.moveTo(gx + k, cy - k); x.lineTo(gx - k, cy + k);
    x.strokeRect(gx - u * 3 - k, cy - k, k * 2, k * 2);
    x.moveTo(gx - u * 6 - k, cy); x.lineTo(gx - u * 6 + k, cy); x.stroke();
  }
  if (phone) { x.fillStyle = '#111'; x.beginPath(); x.roundRect(pad + w / 2 - u * 4, pad + bezel + u * 0.8, u * 8, u * 1.6, u); x.fill(); }
  return c;
}
const frameParams = (label: string, def: string) => [T('url', label, def), S('theme', 'Theme', ['Light', 'Dark']), R('pad', 'Padding %', 6, 0, 25), C('bg', 'Background', '#dfe6f1')];
const BLIND: Record<string, number[]> = {
  Protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  Deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  Tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  Achromatopsia: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114],
};
const LOOKS: Record<string, string> = {
  Vintage: 'sepia(45%) contrast(108%) brightness(104%) saturate(85%)', Cool: 'hue-rotate(-14deg) saturate(112%) brightness(102%)',
  Warm: 'sepia(22%) saturate(125%) brightness(103%)', Dramatic: 'contrast(140%) saturate(115%) brightness(94%)',
  Faded: 'contrast(82%) brightness(110%) saturate(78%)', 'Black and white': 'grayscale(100%) contrast(118%)', Vivid: 'saturate(165%) contrast(108%)',
};
const ASPECT: Record<string, number> = { Original: 0, '1:1': 1, '4:3': 4 / 3, '3:2': 1.5, '16:9': 16 / 9, '9:16': 9 / 16, '4:5': 0.8, '2:3': 2 / 3, '21:9': 21 / 9 };

const SOCIAL = ['Instagram post 1080x1080', 'Instagram portrait 1080x1350', 'Instagram story 1080x1920', 'X post 1600x900', 'X header 1500x500', 'LinkedIn post 1200x627', 'LinkedIn banner 1584x396', 'YouTube thumbnail 1280x720', 'YouTube banner 2560x1440', 'Facebook post 1200x630', 'Pinterest pin 1000x1500'];

export const FX: Record<string, Fx> = {
  bgremove: { alpha: true, params: [R('t', 'Tolerance', 28, 0, 150), R('f', 'Edge softness', 18, 0, 80), S('mode', 'Remove', ['Background touching the edges', 'That colour everywhere'])], apply: (s, p) => px(s, (d, w, h) => {
    // The background is taken to be the most common colour around the border of the picture.
    const counts = new Map<number, number[]>();
    const tally = (i: number) => { const k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3), c = counts.get(k) || [0, 0, 0, 0]; c[0] += d[i]; c[1] += d[i + 1]; c[2] += d[i + 2]; c[3]++; counts.set(k, c); };
    for (let x = 0; x < w; x++) { tally(x * 4); tally(((h - 1) * w + x) * 4); }
    for (let y = 0; y < h; y++) { tally(y * w * 4); tally((y * w + w - 1) * 4); }
    const top = [...counts.values()].sort((a, b) => b[3] - a[3])[0], bg = [top[0] / top[3], top[1] / top[3], top[2] / top[3]], t = Number(p.t), f = Number(p.f);
    const dist = (i: number) => Math.hypot(d[i] - bg[0], d[i + 1] - bg[1], d[i + 2] - bg[2]);
    if (p.mode !== 'Background touching the edges') { for (let i = 0; i < d.length; i += 4) { const ds = dist(i); if (ds <= t) d[i + 3] = 0; else if (ds < t + f) d[i + 3] *= (ds - t) / f; } return; }
    const seen = new Uint8Array(w * h), stack = new Int32Array(w * h);
    let n = 0;
    const visit = (q: number) => { if (seen[q]) return; seen[q] = 1; const ds = dist(q * 4); if (ds <= t) { d[q * 4 + 3] = 0; stack[n++] = q; } else if (ds < t + f) d[q * 4 + 3] *= (ds - t) / f; };
    for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
    while (n) { const q = stack[--n], x = q % w, y = (q - x) / w; if (x > 0) visit(q - 1); if (x < w - 1) visit(q + 1); if (y > 0) visit(q - w); if (y < h - 1) visit(q + w); }
  }) },
  laptop: { alpha: true, params: [S('theme', 'Body', ['Silver', 'Dark']), R('pad', 'Padding %', 6, 0, 25), C('bg', 'Background', '#dfe6f1')], apply: (s, p) => {
    const u = Math.max(8, Math.round(s.width / 60)), pad = Math.round((s.width * p.pad) / 100), bz = u * 1.3, lidW = s.width + bz * 2, lidH = s.height + bz * 2, baseW = lidW * 1.18, baseH = u * 1.7;
    const c = canvas(baseW + pad * 2, lidH + baseH + pad * 2), x = ctx2d(c), lx = pad + (baseW - lidW) / 2, dark = p.theme === 'Dark';
    if (pad) { x.fillStyle = p.bg; x.fillRect(0, 0, c.width, c.height); }
    x.fillStyle = '#17171a'; x.beginPath(); x.roundRect(lx, pad, lidW, lidH, [u * 1.3, u * 1.3, 0, 0]); x.fill();
    x.drawImage(s, lx + bz, pad + bz);
    x.fillStyle = dark ? '#3a3a40' : '#c9ccd1'; x.beginPath(); x.roundRect(pad, pad + lidH, baseW, baseH, [0, 0, u * 1.4, u * 1.4]); x.fill();
    x.fillStyle = dark ? '#232327' : '#a4a8ae'; x.beginPath(); x.roundRect(pad + baseW / 2 - u * 5, pad + lidH, u * 10, u * 0.6, [0, 0, u * 0.5, u * 0.5]); x.fill();
    return c;
  } },
  redact: { params: [S('style', 'Cover with', ['Black box', 'Pixelate', 'Blur']), R('x', 'Left %', 30, 0, 100), R('y', 'Top %', 40, 0, 100), R('w', 'Width %', 40, 1, 100), R('h', 'Height %', 15, 1, 100)], apply: (s, p) => {
    const c = copy(s), x = ctx2d(c), rx = (s.width * p.x) / 100, ry = (s.height * p.y) / 100, rw = Math.min(s.width - rx, (s.width * p.w) / 100), rh = Math.min(s.height - ry, (s.height * p.h) / 100);
    if (rw <= 0 || rh <= 0) return c;
    if (p.style === 'Black box') { x.fillStyle = '#000'; x.fillRect(rx, ry, rw, rh); return c; }
    const cover = p.style === 'Pixelate' ? pixelate(s, Math.max(8, Math.round(Math.min(rw, rh) / 6))) : css(s, `blur(${Math.max(8, Math.round(Math.min(rw, rh) / 4))}px)`);
    x.drawImage(cover, rx, ry, rw, rh, rx, ry, rw, rh);
    return c;
  } },
  social: { params: [S('size', 'Size', SOCIAL), R('z', 'Zoom %', 100, 100, 400), R('x', 'Horizontal position', 50, 0, 100), R('y', 'Vertical position', 50, 0, 100)], apply: (s, p) => {
    const [tw, th] = String(p.size).match(/(\d+)x(\d+)$/)!.slice(1).map(Number), k = Math.max(tw / s.width, th / s.height) * (p.z / 100), w = tw / k, h = th / k;
    const c = canvas(tw, th), x = ctx2d(c);
    x.imageSmoothingQuality = 'high';
    x.drawImage(s, ((s.width - w) * p.x) / 100, ((s.height - h) * p.y) / 100, w, h, 0, 0, tw, th);
    return c;
  } },
  grayscale: { params: [R('a', 'Amount', 100, 0, 100)], apply: (s, p) => css(s, `grayscale(${p.a}%)`) },
  sepia: { params: [R('a', 'Amount', 100, 0, 100)], apply: (s, p) => css(s, `sepia(${p.a}%)`) },
  invert: { params: [R('a', 'Amount', 100, 0, 100)], apply: (s, p) => css(s, `invert(${p.a}%)`) },
  adjust: { params: [R('b', 'Brightness', 100, 0, 200), R('c', 'Contrast', 100, 0, 200), R('s', 'Saturation', 100, 0, 300), R('h', 'Hue', 0, -180, 180)], apply: (s, p) => css(s, `brightness(${p.b}%) contrast(${p.c}%) saturate(${p.s}%) hue-rotate(${p.h}deg)`) },
  looks: { params: [S('look', 'Look', Object.keys(LOOKS))], apply: (s, p) => css(s, LOOKS[p.look]) },
  blur: { params: [R('r', 'Radius', 6, 0, 60)], apply: (s, p) => css(s, `blur(${p.r}px)`) },
  hue: { params: [R('h', 'Degrees', 90, -180, 180)], apply: (s, p) => css(s, `hue-rotate(${p.h}deg)`) },
  gamma: { params: [R('g', 'Gamma', 1.6, 0.2, 4, 0.05)], apply: (s, p) => lut(s, (v) => 255 * (v / 255) ** (1 / p.g)) },
  posterize: { params: [R('n', 'Levels', 4, 2, 16)], apply: (s, p) => lut(s, (v) => (Math.round((v / 255) * (p.n - 1)) / (p.n - 1)) * 255) },
  solarize: { params: [R('t', 'Threshold', 128, 0, 255)], apply: (s, p) => lut(s, (v) => (v > p.t ? 255 - v : v)) },
  threshold: { params: [R('t', 'Threshold', 128, 0, 255)], apply: (s, p) => px(s, (d) => { for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = lum(d[i], d[i + 1], d[i + 2]) >= p.t ? 255 : 0; }) },
  duotone: { params: [C('dark', 'Shadows', '#1b1464'), C('light', 'Highlights', '#ffd27a')], apply: (s, p) => { const a = rgbOf(p.dark), b = rgbOf(p.light); return px(s, (d) => { for (let i = 0; i < d.length; i += 4) { const t = lum(d[i], d[i + 1], d[i + 2]) / 255; d[i] = a[0] + (b[0] - a[0]) * t; d[i + 1] = a[1] + (b[1] - a[1]) * t; d[i + 2] = a[2] + (b[2] - a[2]) * t; } }); } },
  colorize: { params: [C('c', 'Colour', '#2f6fde'), R('k', 'Strength', 70, 0, 100)], apply: (s, p) => { const c = rgbOf(p.c), k = p.k / 100; return px(s, (d) => { for (let i = 0; i < d.length; i += 4) { const t = lum(d[i], d[i + 1], d[i + 2]) / 255; for (let j = 0; j < 3; j++) d[i + j] = d[i + j] * (1 - k) + c[j] * t * 1.6 * k; } }); } },
  emboss: { params: [], apply: (s) => conv(s, [-2, -1, 0, -1, 1, 1, 0, 1, 2]) },
  sharpen: { params: [R('a', 'Amount', 1, 0.1, 3, 0.1)], apply: (s, p) => conv(s, [0, -p.a, 0, -p.a, 1 + 4 * p.a, -p.a, 0, -p.a, 0]) },
  edges: { params: [S('on', 'Lines', ['White on black', 'Black on white'])], apply: (s, p) => px(s, (d, w, h) => {
    const g = new Float32Array(w * h);
    for (let i = 0; i < g.length; i++) g[i] = lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    const at = (x: number, y: number) => g[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const gx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
      const gy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
      const m = Math.min(255, Math.hypot(gx, gy)), i = (y * w + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = p.on === 'White on black' ? m : 255 - m;
    }
  }) },
  sketch: { params: [R('r', 'Detail', 6, 1, 30)], apply: (s, p) => {
    const blurred = ctx2d(css(s, `grayscale(100%) invert(100%) blur(${p.r}px)`)).getImageData(0, 0, s.width, s.height).data;
    return px(s, (d) => { for (let i = 0; i < d.length; i += 4) { const g = lum(d[i], d[i + 1], d[i + 2]); d[i] = d[i + 1] = d[i + 2] = Math.min(255, (g * 255) / Math.max(1, 255 - blurred[i])); } });
  } },
  halftone: { params: [R('n', 'Dot size', 8, 3, 40), C('ink', 'Ink', '#111111'), C('paper', 'Paper', '#ffffff')], apply: (s, p) => {
    const n = Number(p.n), small = canvas(s.width / n, s.height / n);
    ctx2d(small).drawImage(s, 0, 0, small.width, small.height);
    const d = ctx2d(small).getImageData(0, 0, small.width, small.height).data, c = canvas(s.width, s.height), x = ctx2d(c);
    x.fillStyle = p.paper; x.fillRect(0, 0, c.width, c.height); x.fillStyle = p.ink;
    for (let j = 0; j < small.height; j++) for (let i = 0; i < small.width; i++) {
      const k = (j * small.width + i) * 4, r = (n / 1.5) * Math.sqrt(1 - lum(d[k], d[k + 1], d[k + 2]) / 255);
      if (r > 0.3) { x.beginPath(); x.arc(i * n + n / 2, j * n + n / 2, r, 0, Math.PI * 2); x.fill(); }
    }
    return c;
  } },
  pixelate: { params: [R('n', 'Block size', 12, 2, 80)], apply: (s, p) => pixelate(s, p.n) },
  pixelart: { params: [R('n', 'Pixel size', 10, 2, 60), R('l', 'Colours per channel', 5, 2, 12)], apply: (s, p) => lut(pixelate(s, p.n), (v) => (Math.round((v / 255) * (p.l - 1)) / (p.l - 1)) * 255) },
  vignette: { params: [R('k', 'Strength', 60, 0, 100), R('r', 'Size', 55, 10, 100)], apply: (s, p) => {
    const c = copy(s), x = ctx2d(c), far = Math.hypot(c.width, c.height) / 2;
    const g = x.createRadialGradient(c.width / 2, c.height / 2, (far * p.r) / 100, c.width / 2, c.height / 2, far);
    g.addColorStop(0, 'rgb(0 0 0 / 0)'); g.addColorStop(1, `rgb(0 0 0 / ${p.k / 100})`);
    x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    return c;
  } },
  grain: { params: [R('k', 'Amount', 30, 0, 100)], apply: (s, p) => px(s, (d) => { for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * p.k * 2; d[i] += n; d[i + 1] += n; d[i + 2] += n; } }) },
  blind: { params: [S('t', 'Type', Object.keys(BLIND))], apply: (s, p) => matrix(s, BLIND[p.t]) },

  rotate: { alpha: true, params: [R('a', 'Angle', 90, -180, 180)], apply: (s, p) => {
    const rad = (p.a * Math.PI) / 180, sin = Math.abs(Math.sin(rad)), cos = Math.abs(Math.cos(rad));
    const c = canvas(s.width * cos + s.height * sin, s.width * sin + s.height * cos), x = ctx2d(c);
    x.translate(c.width / 2, c.height / 2); x.rotate(rad); x.drawImage(s, -s.width / 2, -s.height / 2);
    return c;
  } },
  flip: { params: [S('d', 'Direction', ['Horizontal', 'Vertical', 'Both'])], apply: (s, p) => {
    const c = canvas(s.width, s.height), x = ctx2d(c), fx = p.d !== 'Vertical', fy = p.d !== 'Horizontal';
    x.translate(fx ? c.width : 0, fy ? c.height : 0); x.scale(fx ? -1 : 1, fy ? -1 : 1); x.drawImage(s, 0, 0);
    return c;
  } },
  crop: { params: [S('r', 'Aspect ratio', Object.keys(ASPECT), '1:1'), R('z', 'Zoom %', 100, 100, 400), R('x', 'Horizontal position', 50, 0, 100), R('y', 'Vertical position', 50, 0, 100)], apply: (s, p) => {
    const ratio = ASPECT[p.r] || s.width / s.height;
    let w = s.width, h = w / ratio;
    if (h > s.height) { h = s.height; w = h * ratio; }
    w /= p.z / 100; h /= p.z / 100;
    const c = canvas(w, h);
    ctx2d(c).drawImage(s, ((s.width - w) * p.x) / 100, ((s.height - h) * p.y) / 100, w, h, 0, 0, c.width, c.height);
    return c;
  } },
  border: { params: [R('n', 'Width %', 4, 0, 30, 0.5), C('c', 'Colour', '#ffffff')], apply: (s, p) => {
    const b = Math.round((Math.max(s.width, s.height) * p.n) / 100), c = canvas(s.width + b * 2, s.height + b * 2), x = ctx2d(c);
    x.fillStyle = p.c; x.fillRect(0, 0, c.width, c.height); x.drawImage(s, b, b);
    return c;
  } },
  rounded: { alpha: true, params: [R('r', 'Radius %', 8, 0, 50)], apply: (s, p) => rounded(s, (Math.min(s.width, s.height) * p.r) / 100) },
  circle: { alpha: true, params: [], apply: (s) => { const n = Math.min(s.width, s.height), sq = canvas(n, n); ctx2d(sq).drawImage(s, (s.width - n) / 2, (s.height - n) / 2, n, n, 0, 0, n, n); return rounded(sq, n / 2); } },

  watermark: { params: [T('t', 'Text', '© Your Name'), R('z', 'Size %', 5, 1, 20, 0.5), R('o', 'Opacity', 45, 5, 100), C('c', 'Colour', '#ffffff'), S('pos', 'Position', ['Bottom right', 'Bottom left', 'Top right', 'Top left', 'Centre', 'Tiled'])], apply: (s, p) => {
    const c = copy(s), x = ctx2d(c), size = (s.width * p.z) / 100, m = size * 0.8;
    x.font = `600 ${size}px ${FONT}`; x.fillStyle = p.c; x.globalAlpha = p.o / 100; x.textBaseline = 'middle';
    if (p.pos === 'Tiled') {
      const tw = x.measureText(p.t).width + size * 3;
      x.rotate(-Math.PI / 6);
      for (let y = -c.height; y < c.height * 2; y += size * 4) for (let i = -c.width; i < c.width * 2; i += tw) x.fillText(p.t, i, y);
    } else {
      const right = p.pos.includes('right'), centre = p.pos === 'Centre';
      x.textAlign = centre ? 'center' : right ? 'right' : 'left';
      x.fillText(p.t, centre ? c.width / 2 : right ? c.width - m : m, centre ? c.height / 2 : p.pos.startsWith('Top') ? m + size / 2 : c.height - m - size / 2);
    }
    return c;
  } },
  text: { params: [T('t', 'Text', 'Your text here'), R('z', 'Size %', 8, 1, 30, 0.5), C('c', 'Colour', '#ffffff'), S('o', 'Outline', ['Dark outline', 'Light outline', 'None']), R('x', 'Horizontal position', 50, 0, 100), R('y', 'Vertical position', 50, 0, 100)], apply: (s, p) => {
    const c = copy(s), x = ctx2d(c), size = (s.width * p.z) / 100;
    x.font = `700 ${size}px ${FONT}`; x.fillStyle = p.c; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.lineWidth = size / 7; x.strokeStyle = p.o === 'Light outline' ? '#fff' : '#000';
    drawLines(x, p.t, (c.width * p.x) / 100, (c.height * p.y) / 100, c.width * 0.92, size * 1.15, false, p.o !== 'None');
    return c;
  } },
  caption: { params: [T('t', 'Caption', 'Write a caption'), S('pos', 'Position', ['Below', 'Above']), R('z', 'Size %', 4, 1.5, 12, 0.5), C('bg', 'Bar colour', '#ffffff'), C('c', 'Text colour', '#111111')], apply: (s, p) => {
    const size = (s.width * p.z) / 100, probe = ctx2d(canvas(1, 1));
    probe.font = `500 ${size}px ${FONT}`;
    const n = drawLines(probe, p.t, 0, 0, s.width * 0.9, size * 1.3), bar = Math.round(n * size * 1.3 + size * 1.4);
    const c = canvas(s.width, s.height + bar), x = ctx2d(c), top = p.pos === 'Above';
    x.fillStyle = p.bg; x.fillRect(0, 0, c.width, c.height); x.drawImage(s, 0, top ? bar : 0);
    x.font = probe.font; x.fillStyle = p.c; x.textAlign = 'center'; x.textBaseline = 'middle';
    drawLines(x, p.t, c.width / 2, (top ? 0 : s.height) + size * 0.7 + size * 0.65, s.width * 0.9, size * 1.3);
    return c;
  } },
  meme: { params: [T('top', 'Top text', 'TOP TEXT'), T('bottom', 'Bottom text', 'BOTTOM TEXT'), R('z', 'Size %', 9, 3, 20, 0.5)], apply: (s, p) => {
    const c = copy(s), x = ctx2d(c), size = (s.width * p.z) / 100;
    x.font = `900 ${size}px Impact, "Arial Black", ${FONT}`; x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = size / 6; x.lineJoin = 'round'; x.textAlign = 'center';
    x.textBaseline = 'top'; drawLines(x, String(p.top).toUpperCase(), c.width / 2, size * 0.3, c.width * 0.94, size * 1.1, false, true);
    x.textBaseline = 'bottom'; drawLines(x, String(p.bottom).toUpperCase(), c.width / 2, c.height - size * 0.3, c.width * 0.94, size * 1.1, true, true);
    return c;
  } },

  nowhite: { alpha: true, params: [R('t', 'Tolerance', 20, 0, 120), R('f', 'Edge softness', 20, 0, 80)], apply: (s, p) => px(s, (d) => { for (let i = 0; i < d.length; i += 4) { const dist = 255 - Math.min(d[i], d[i + 1], d[i + 2]); if (dist <= p.t) d[i + 3] = 0; else if (dist < p.t + p.f) d[i + 3] *= (dist - p.t) / p.f; } }) },
  chroma: { alpha: true, params: [C('c', 'Key colour', '#00ff00'), R('t', 'Tolerance', 90, 0, 255), R('f', 'Edge softness', 40, 0, 120)], apply: (s, p) => { const k = rgbOf(p.c); return px(s, (d) => { for (let i = 0; i < d.length; i += 4) { const dist = Math.hypot(d[i] - k[0], d[i + 1] - k[1], d[i + 2] - k[2]); if (dist <= p.t) d[i + 3] = 0; else if (dist < p.t + p.f) d[i + 3] *= (dist - p.t) / p.f; } }); } },

  browser: { alpha: true, params: frameParams('Address', 'example.com'), apply: (s, p) => frame(s, 'browser', p) },
  macos: { alpha: true, params: frameParams('Window title', ''), apply: (s, p) => frame(s, 'macos', p) },
  windows: { alpha: true, params: frameParams('Window title', 'Window'), apply: (s, p) => frame(s, 'windows', p) },
  phone: { alpha: true, params: frameParams('Unused', '').slice(2), apply: (s, p) => frame(s, 'phone', p) },
};
