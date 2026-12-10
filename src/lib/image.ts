import { download } from './util';

export type Cv = HTMLCanvasElement;

export const canvas = (w: number, h: number): Cv => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

export const ctx2d = (c: Cv) => c.getContext('2d', { willReadFrequently: true })!;

/** Decodes anything the browser can show, SVG and the first GIF frame included. */
export async function loadImage(file: Blob): Promise<Cv> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = canvas(img.naturalWidth || 300, img.naturalHeight || 150);
    ctx2d(c).drawImage(img, 0, 0, c.width, c.height);
    return c;
  } catch {
    throw new Error('Could not read that image');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const toBlob = (c: Cv, type = 'image/png', quality = 0.92) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('This browser cannot encode ' + type))), type, quality));

export const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

export async function saveZip(files: { name: string; blob: Blob }[], name: string) {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  const seen = new Map<string, number>();
  for (const f of files) {
    const n = seen.get(f.name) || 0;
    seen.set(f.name, n + 1);
    zip.file(n ? f.name.replace(/(\.[^.]+)?$/, `-${n}$1`) : f.name, f.blob);
  }
  download(await zip.generateAsync({ type: 'blob' }), name);
}
