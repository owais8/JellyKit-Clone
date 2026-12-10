/** Animated GIF encoder: one shared 256-colour palette (median cut) and LZW compression. */

function palette(frames: ImageData[]): number[][] {
  const counts = new Uint32Array(32768), totalPx = frames.reduce((a, f) => a + f.data.length / 4, 0), step = Math.max(1, Math.floor(totalPx / 400000));
  for (const f of frames) for (let i = 0; i < f.data.length; i += 4 * step) counts[((f.data[i] >> 3) << 10) | ((f.data[i + 1] >> 3) << 5) | (f.data[i + 2] >> 3)]++;
  type Entry = [r: number, g: number, b: number, n: number];
  const all: Entry[] = [];
  for (let k = 0; k < 32768; k++) if (counts[k]) all.push([((k >> 10) & 31) << 3, ((k >> 5) & 31) << 3, (k & 31) << 3, counts[k]]);
  let boxes: Entry[][] = [all];
  while (boxes.length < 256) {
    let pick = -1, score = 0, axis = 0;
    boxes.forEach((box, i) => {
      if (box.length < 2) return;
      for (let a = 0; a < 3; a++) {
        let lo = 255, hi = 0, n = 0;
        for (const e of box) { if (e[a] < lo) lo = e[a]; if (e[a] > hi) hi = e[a]; n += e[3]; }
        const s = (hi - lo) * Math.sqrt(n);
        if (s > score) { score = s; pick = i; axis = a; }
      }
    });
    if (pick < 0) break;
    const box = boxes[pick].sort((p, q) => p[axis] - q[axis]), half = box.reduce((a, e) => a + e[3], 0) / 2;
    let acc = 0, cut = 1;
    for (let i = 0; i < box.length - 1; i++) { acc += box[i][3]; if (acc >= half) { cut = i + 1; break; } cut = i + 1; }
    boxes = [...boxes.slice(0, pick), box.slice(0, cut), box.slice(cut), ...boxes.slice(pick + 1)];
  }
  return boxes.filter((b) => b.length).map((box) => { const n = box.reduce((a, e) => a + e[3], 0); return [0, 1, 2].map((a) => Math.round(box.reduce((s, e) => s + e[a] * e[3], 0) / n) + 4); });
}

function lzw(px: Uint8Array, out: number[]) {
  const min = 8, clear = 1 << min, eoi = clear + 1, bytes: number[] = [];
  let size = min + 1, next = eoi + 1, cur = 0, bits = 0, table = new Map<number, number>();
  const emit = (code: number) => { cur |= code << bits; bits += size; while (bits >= 8) { bytes.push(cur & 255); cur >>>= 8; bits -= 8; } };
  emit(clear);
  let prefix = px[0];
  for (let i = 1; i < px.length; i++) {
    const k = px[i], key = (prefix << 8) | k, hit = table.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    emit(prefix);
    if (next === 4096) { emit(clear); next = eoi + 1; size = min + 1; table = new Map(); }
    else { if (next >= 1 << size) size++; table.set(key, next++); }
    prefix = k;
  }
  emit(prefix); emit(eoi);
  if (bits > 0) bytes.push(cur & 255);
  out.push(min);
  for (let i = 0; i < bytes.length; i += 255) { const chunk = bytes.slice(i, i + 255); out.push(chunk.length, ...chunk); }
  out.push(0);
}

export function encodeGif(frames: ImageData[], delayMs: number): Blob {
  if (!frames.length) throw new Error('No frames to encode');
  const w = frames[0].width, h = frames[0].height, pal = palette(frames), cache = new Int16Array(32768).fill(-1);
  const nearest = (r: number, g: number, b: number) => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    if (cache[key] >= 0) return cache[key];
    let best = 0, dist = Infinity;
    for (let i = 0; i < pal.length; i++) { const d = (pal[i][0] - r) ** 2 + (pal[i][1] - g) ** 2 + (pal[i][2] - b) ** 2; if (d < dist) { dist = d; best = i; } }
    return (cache[key] = best);
  };
  const u16 = (n: number) => [n & 255, (n >> 8) & 255], out: number[] = [...'GIF89a'].map((c) => c.charCodeAt(0));
  out.push(...u16(w), ...u16(h), 0xf7, 0, 0);
  for (let i = 0; i < 256; i++) out.push(...(pal[i] ? pal[i].map((v) => Math.min(255, v)) : [0, 0, 0]));
  out.push(0x21, 0xff, 0x0b, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  const delay = Math.max(2, Math.round(delayMs / 10)), parts: BlobPart[] = [];
  let buf = out;
  for (const f of frames) {
    const idx = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < idx.length; i++, p += 4) idx[i] = nearest(f.data[p], f.data[p + 1], f.data[p + 2]);
    buf.push(0x21, 0xf9, 4, 0, ...u16(delay), 0, 0, 0x2c, 0, 0, 0, 0, ...u16(w), ...u16(h), 0);
    lzw(idx, buf);
    parts.push(new Uint8Array(buf));
    buf = [];
  }
  parts.push(new Uint8Array([0x3b]));
  return new Blob(parts, { type: 'image/gif' });
}
