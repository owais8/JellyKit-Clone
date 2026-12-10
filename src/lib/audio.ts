export interface Clip { sr: number; ch: Float32Array[] }

export const len = (c: Clip) => c.ch[0]?.length || 0;
export const seconds = (c: Clip) => len(c) / c.sr;
const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
const fromDb = (d: number) => 10 ** (d / 20);
const map = (c: Clip, f: (d: Float32Array) => Float32Array): Clip => ({ sr: c.sr, ch: c.ch.map(f) });

/** Decodes any audio (or the audio track of a video) the browser supports. */
export async function decode(file: Blob): Promise<Clip> {
  const ac = new AudioContext();
  try {
    const buf = await ac.decodeAudioData(await file.arrayBuffer());
    return { sr: buf.sampleRate, ch: Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i).slice()) };
  } catch {
    throw new Error('This browser cannot decode that file, or it has no audio track');
  } finally {
    ac.close();
  }
}

export function encodeWav(c: Clip): Blob {
  const n = len(c), chans = c.ch.length, v = new DataView(new ArrayBuffer(44 + n * chans * 2));
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * chans * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, chans, true); v.setUint32(24, c.sr, true);
  v.setUint32(28, c.sr * chans * 2, true); v.setUint16(32, chans * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * chans * 2, true);
  for (let i = 0, o = 44; i < n; i++) for (let k = 0; k < chans; k++, o += 2) { const s = Math.max(-1, Math.min(1, c.ch[k][i])); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([v.buffer], { type: 'audio/wav' });
}

export function stats(c: Clip) {
  let peak = 0, sum = 0;
  for (const d of c.ch) for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sum += d[i] * d[i]; }
  return { peak, peakDb: db(peak), rmsDb: db(Math.sqrt(sum / Math.max(1, len(c) * c.ch.length))) };
}

export const trim = (c: Clip, from: number, to: number) => map(c, (d) => d.slice(Math.max(0, Math.round(from * c.sr)), Math.max(0, Math.round(to * c.sr))));
export const gain = (c: Clip, decibels: number) => { const g = fromDb(decibels); return map(c, (d) => d.map((x) => x * g)); };
export const reverse = (c: Clip) => map(c, (d) => d.slice().reverse());
export const mono = (c: Clip): Clip => ({ sr: c.sr, ch: [Float32Array.from({ length: len(c) }, (_, i) => c.ch.reduce((a, d) => a + d[i], 0) / c.ch.length)] });
export const normalize = (c: Clip, targetDb: number) => { const { peak } = stats(c); return peak ? gain(c, targetDb - db(peak)) : c; };

export function fade(c: Clip, inSec: number, outSec: number) {
  const a = Math.round(inSec * c.sr), b = Math.round(outSec * c.sr);
  return map(c, (d) => { const o = d.slice(), n = o.length; for (let i = 0; i < Math.min(a, n); i++) o[i] *= i / a; for (let i = 0; i < Math.min(b, n); i++) o[n - 1 - i] *= i / b; return o; });
}

/** Linear-interpolation resample. factor > 1 plays faster and higher. */
export function speed(c: Clip, factor: number): Clip {
  return map(c, (d) => {
    const n = Math.max(1, Math.floor(d.length / factor)), o = new Float32Array(n);
    for (let i = 0; i < n; i++) { const p = i * factor, j = Math.floor(p), t = p - j; o[i] = d[j] * (1 - t) + (d[Math.min(j + 1, d.length - 1)] || 0) * t; }
    return o;
  });
}
export const resample = (c: Clip, sr: number): Clip => (sr === c.sr ? c : { ...speed(c, c.sr / sr), sr });

/** Time-stretch without changing pitch (WSOLA). factor > 1 is faster. */
export function stretch(c: Clip, factor: number): Clip {
  const total = len(c), N = 2048, hop = N / 4, tol = 512, cmp = 256;
  if (Math.abs(factor - 1) < 0.001 || total < N * 2) return c;
  const outLen = Math.floor(total / factor), ref = mono(c).ch[0], win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const out = c.ch.map(() => new Float32Array(outLen + N)), norm = new Float32Array(outLen + N);
  let prev = 0;
  for (let o = 0; o < outLen; o += hop) {
    const ideal = Math.round(o * factor), natural = prev + hop;
    let best = ideal;
    if (o > 0 && natural + cmp < total) {
      let top = -Infinity;
      for (let cand = Math.max(0, ideal - tol); cand <= Math.min(total - N, ideal + tol); cand += 8) {
        let s = 0;
        for (let k = 0; k < cmp; k += 2) s += ref[cand + k] * ref[natural + k];
        if (s > top) { top = s; best = cand; }
      }
    }
    best = Math.max(0, Math.min(total - N, best));
    for (let k = 0; k < c.ch.length; k++) { const src = c.ch[k], dst = out[k]; for (let i = 0; i < N; i++) dst[o + i] += src[best + i] * win[i]; }
    for (let i = 0; i < N; i++) norm[o + i] += win[i];
    prev = best;
  }
  return { sr: c.sr, ch: out.map((d) => { const r = d.subarray(0, outLen).slice(); for (let i = 0; i < outLen; i++) if (norm[i] > 0.001) r[i] /= norm[i]; return r; }) };
}
export const pitch = (c: Clip, semitones: number) => { const r = 2 ** (semitones / 12); return semitones ? speed(stretch(c, 1 / r), r) : c; };

export function removeSilence(c: Clip, thresholdDb: number, minSilence: number, pad: number): Clip {
  const n = len(c), thr = fromDb(thresholdDb), block = Math.max(1, Math.round(c.sr * 0.01)), loud: boolean[] = [];
  for (let i = 0; i < n; i += block) { let p = 0; for (const d of c.ch) for (let k = i; k < Math.min(n, i + block); k++) p = Math.max(p, Math.abs(d[k])); loud.push(p >= thr); }
  const keep = new Uint8Array(loud.length).fill(1), minBlocks = Math.round(minSilence / 0.01), padBlocks = Math.round(pad / 0.01);
  for (let i = 0; i < loud.length;) {
    if (loud[i]) { i++; continue; }
    let j = i;
    while (j < loud.length && !loud[j]) j++;
    if (j - i >= minBlocks) for (let k = i + (i === 0 ? 0 : padBlocks); k < j - (j === loud.length ? 0 : padBlocks); k++) keep[k] = 0;
    i = j;
  }
  const kept = keep.reduce((a, b) => a + b, 0);
  return map(c, (d) => { const o = new Float32Array(Math.min(n, kept * block)); let w = 0; for (let b = 0; b < keep.length; b++) if (keep[b]) { const part = d.subarray(b * block, Math.min(n, (b + 1) * block)); o.set(part.subarray(0, Math.min(part.length, o.length - w)), w); w += part.length; } return o; });
}

export function join(clips: Clip[]): Clip {
  const sr = clips[0].sr, chans = Math.max(...clips.map((c) => c.ch.length)), same = clips.map((c) => resample(c, sr));
  const out = Array.from({ length: chans }, () => new Float32Array(same.reduce((a, c) => a + len(c), 0)));
  let at = 0;
  for (const c of same) { for (let k = 0; k < chans; k++) out[k].set(c.ch[Math.min(k, c.ch.length - 1)], at); at += len(c); }
  return { sr, ch: out };
}

/* ---------- generators ---------- */
const SR = 44100;
const edge = (i: number, n: number) => Math.min(1, i / 441, (n - i) / 441);
export function sweep(from: number, to: number, dur: number, log: boolean): Clip {
  const n = Math.round(dur * SR), d = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) { const t = i / n, f = log ? from * (to / from) ** t : from + (to - from) * t; phase += (2 * Math.PI * f) / SR; d[i] = Math.sin(phase) * 0.5 * edge(i, n); }
  return { sr: SR, ch: [d] };
}
export function binaural(base: number, beat: number, dur: number): Clip {
  const n = Math.round(dur * SR), mk = (f: number) => Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * f * i) / SR) * 0.4 * edge(i, n));
  return { sr: SR, ch: [mk(base), mk(base + beat)] };
}
const DTMF: Record<string, [number, number]> = { 1: [697, 1209], 2: [697, 1336], 3: [697, 1477], A: [697, 1633], 4: [770, 1209], 5: [770, 1336], 6: [770, 1477], B: [770, 1633], 7: [852, 1209], 8: [852, 1336], 9: [852, 1477], C: [852, 1633], '*': [941, 1209], 0: [941, 1336], '#': [941, 1477], D: [941, 1633] };
export function dtmf(digits: string, toneMs: number, gapMs: number): Clip {
  const keys = [...digits.toUpperCase()].filter((k) => DTMF[k]);
  if (!keys.length) throw new Error('Enter digits 0 to 9, *, # or A to D');
  const tn = Math.round((toneMs / 1000) * SR), gn = Math.round((gapMs / 1000) * SR), d = new Float32Array(keys.length * (tn + gn));
  keys.forEach((k, j) => { const [a, b] = DTMF[k]; for (let i = 0; i < tn; i++) d[j * (tn + gn) + i] = (Math.sin((2 * Math.PI * a * i) / SR) + Math.sin((2 * Math.PI * b * i) / SR)) * 0.3 * edge(i, tn); });
  return { sr: SR, ch: [d] };
}

/* ---------- drawing ---------- */
export function drawWave(cv: HTMLCanvasElement, c: Clip, color: string, bg: string) {
  const x = cv.getContext('2d')!, w = cv.width, h = cv.height, rows = c.ch.length, rh = h / rows, n = len(c);
  x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = color;
  c.ch.forEach((d, r) => {
    const mid = rh * r + rh / 2, step = n / w;
    for (let px = 0; px < w; px++) {
      let lo = 0, hi = 0;
      for (let i = Math.floor(px * step), e = Math.min(n, Math.floor((px + 1) * step) + 1), s = Math.max(1, Math.floor((e - i) / 400)); i < e; i += s) { if (d[i] < lo) lo = d[i]; if (d[i] > hi) hi = d[i]; }
      x.fillRect(px, mid - hi * rh * 0.48, 1, Math.max(1, (hi - lo) * rh * 0.48));
    }
  });
}

function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let size = 2; size <= n; size <<= 1) {
    const ang = (-2 * Math.PI) / size, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += size) {
      let cr = 1, ci = 0;
      for (let k = 0; k < size / 2; k++) {
        const a = i + k, b = a + size / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
}

/** Draws a spectrogram and returns the strongest frequency in the clip. */
export function drawSpectrogram(cv: HTMLCanvasElement, c: Clip, maxHz: number): number {
  const N = 2048, d = mono(c).ch[0], x = cv.getContext('2d')!, w = cv.width, h = cv.height, img = x.createImageData(w, h);
  const bins = Math.min(N / 2, Math.floor((maxHz / (c.sr / 2)) * (N / 2))), win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const re = new Float32Array(N), im = new Float32Array(N), total = new Float64Array(N / 2);
  for (let px = 0; px < w; px++) {
    const at = Math.floor((px / w) * Math.max(1, d.length - N));
    for (let i = 0; i < N; i++) { re[i] = (d[at + i] || 0) * win[i]; im[i] = 0; }
    fft(re, im);
    for (let py = 0; py < h; py++) {
      const b = Math.floor(((h - 1 - py) / h) * bins), mag = Math.hypot(re[b], im[b]) / (N / 4), v = Math.max(0, Math.min(1, (20 * Math.log10(mag + 1e-9) + 90) / 90)), o = (py * w + px) * 4;
      img.data[o] = 255 * Math.min(1, v * 2.2); img.data[o + 1] = 255 * Math.max(0, v * 2 - 0.7); img.data[o + 2] = 255 * (v < 0.5 ? v * 1.2 : Math.max(0, 1.6 - v * 1.6)); img.data[o + 3] = 255;
    }
    for (let b = 1; b < N / 2; b++) total[b] += re[b] * re[b] + im[b] * im[b];
  }
  x.putImageData(img, 0, 0);
  let best = 1;
  for (let b = 2; b < N / 2; b++) if (total[b] > total[best]) best = b;
  return (best * c.sr) / N;
}
