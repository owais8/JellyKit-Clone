import { useEffect, useMemo, useState } from 'react';
import Annotator, { AnnotBar, drawShapes, type Shape, type Tool } from '../../components/Annotator';
import FileDrop from '../../components/FileDrop';
import { canvas, ctx2d, EXT, loadImage, toBlob, type Cv } from '../../lib/image';
import { baseName, download, fmtBytes } from '../../lib/util';
import { FX } from './fxDefs';

const LOOKS: Record<string, string> = { None: '', Vintage: 'sepia(45%) contrast(108%) saturate(85%)', Cool: 'hue-rotate(-14deg) saturate(112%)', Warm: 'sepia(22%) saturate(125%)', Dramatic: 'contrast(140%) saturate(115%) brightness(94%)', Faded: 'contrast(82%) brightness(110%) saturate(78%)', 'Black and white': 'grayscale(100%) contrast(118%)', Vivid: 'saturate(165%) contrast(108%)' };
const BACKDROPS: Record<string, [string, string]> = { Violet: ['#7a4fd6', '#f0714c'], Sunset: ['#ff7e5f', '#feb47b'], Ocean: ['#2193b0', '#6dd5ed'], Mint: ['#11998e', '#38ef7d'], Night: ['#141e30', '#243b55'], Rose: ['#ee9ca7', '#ffdde1'], Paper: ['#f4efe4', '#e6dfd0'], White: ['#ffffff', '#ffffff'] };
const FRAMES: Record<string, string> = { None: '', Browser: 'browser', macOS: 'macos', Windows: 'windows', Phone: 'phone', Laptop: 'laptop' };
const RATIOS: Record<string, number> = { Auto: 0, '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1, '4:5': 0.8, '9:16': 9 / 16 };
const INIT = { rot: 0, fh: false, fv: false, ratio: 'Original', zoom: 100, cx: 50, cy: 50, b: 100, c: 100, s: 100, h: 0, blur: 0, look: 'None',
  frame: 'None', title: 'example.com', theme: 'Light', pad: 8, radius: 3, shadow: 35, a: '#7a4fd6', bg2: '#f0714c', canvasRatio: 'Auto' };
type O = typeof INIT;

function build(src: Cv, o: O, screenshot: boolean): Cv {
  let c = src;
  if (o.rot || o.fh || o.fv) {
    const turned = o.rot % 180 !== 0, t = canvas(turned ? c.height : c.width, turned ? c.width : c.height), x = ctx2d(t);
    x.translate(t.width / 2, t.height / 2); x.rotate((o.rot * Math.PI) / 180); x.scale(o.fh ? -1 : 1, o.fv ? -1 : 1); x.drawImage(c, -c.width / 2, -c.height / 2);
    c = t;
  }
  if (o.ratio !== 'Original' || o.zoom !== 100) c = FX.crop.apply(c, { r: o.ratio, z: o.zoom, x: o.cx, y: o.cy });
  const filter = `brightness(${o.b}%) contrast(${o.c}%) saturate(${o.s}%) hue-rotate(${o.h}deg)${o.blur ? ` blur(${o.blur}px)` : ''} ${LOOKS[o.look]}`.trim();
  if (filter !== 'brightness(100%) contrast(100%) saturate(100%) hue-rotate(0deg)') { const t = canvas(c.width, c.height), x = ctx2d(t); x.filter = filter; x.drawImage(c, 0, 0); c = t; }
  if (!screenshot) return c;
  const inner = FRAMES[o.frame] ? FX[FRAMES[o.frame]].apply(c, { url: o.title, theme: o.frame === 'Laptop' ? (o.theme === 'Dark' ? 'Dark' : 'Silver') : o.theme, pad: 0, bg: '#000000' }) : o.radius ? FX.rounded.apply(c, { r: o.radius }) : c;
  const pad = (inner.width * o.pad) / 100, r = RATIOS[o.canvasRatio];
  let W = inner.width + pad * 2, H = inner.height + pad * 2;
  if (r) { if (W / H < r) W = H * r; else H = W / r; }
  const out = canvas(W, H), x = ctx2d(out), g = x.createLinearGradient(0, 0, out.width, out.height);
  g.addColorStop(0, o.a); g.addColorStop(1, o.bg2); x.fillStyle = g; x.fillRect(0, 0, out.width, out.height);
  x.shadowColor = `rgb(0 0 0 / ${o.shadow / 100})`; x.shadowBlur = o.shadow ? inner.width * 0.045 : 0; x.shadowOffsetY = o.shadow ? inner.width * 0.016 : 0;
  x.drawImage(inner, (out.width - inner.width) / 2, (out.height - inner.height) / 2);
  return out;
}

export default function PhotoEditor({ mode }: { mode: 'photo' | 'screenshot' }) {
  const shot = mode === 'screenshot';
  const [file, setFile] = useState<{ name: string; cv: Cv } | null>(null);
  const [o, setO] = useState<O>(INIT);
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [tool, setTool] = useState<Tool | null>(null);
  const [color, setColor] = useState('#e5322d');
  const [size, setSize] = useState(4);
  const [text, setText] = useState('');
  const [stamp, setStamp] = useState<Cv | null>(null);
  const [type, setType] = useState('image/png');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const open = async (f: Blob, name = 'image.png') => { try { setFile({ name, cv: await loadImage(f) }); setShapes([]); setO(INIT); setError(''); } catch (e) { setError((e as Error).message); } };
  useEffect(() => {
    const paste = (e: ClipboardEvent) => { const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/')); const f = item?.getAsFile(); if (f) { e.preventDefault(); open(f, 'pasted.png'); } };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, []);

  const base = useMemo(() => (file ? build(file.cv, o, shot) : null), [file, o, shot]);
  const set = <K extends keyof O>(k: K, v: O[K]) => { setO((cur) => ({ ...cur, [k]: v })); if (['rot', 'fh', 'fv', 'ratio', 'zoom', 'cx', 'cy', 'frame', 'pad', 'canvasRatio'].includes(k) && shapes.length) setShapes([]); };
  const slider = (k: keyof O, label: string, min: number, max: number) => <label>{label} {o[k] as number}<input type="range" min={min} max={max} value={o[k] as number} onChange={(e) => set(k, +e.target.value as never)} /></label>;
  const select = (k: keyof O, label: string, choices: string[]) => <label>{label}<select value={o[k] as string} onChange={(e) => set(k, e.target.value as never)}>{choices.map((c) => <option key={c}>{c}</option>)}</select></label>;
  const flat = () => { const c = canvas(base!.width, base!.height), x = ctx2d(c); if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(base!, 0, 0); drawShapes(x, shapes); return c; };
  const save = async () => { const b = await toBlob(flat(), type, 0.93); download(b, `${baseName(file!.name)}-${shot ? 'shot' : 'edited'}.${EXT[type]}`); setMsg(`Saved ${fmtBytes(b.size)}`); };
  const copy = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': await toBlob(flat(), 'image/png') })]); setMsg('Copied to the clipboard'); } catch { setMsg('This browser did not allow copying the image'); } };

  return (
    <div className="stack">
      {!file && <FileDrop accept="image/*" label={shot ? 'Drop a screenshot, or paste one with Ctrl V' : 'Drop a photo, or paste one with Ctrl V'} onFiles={([f]) => open(f, f.name)} />}
      {error && <p className="error">{error}</p>}
      {file && base && (
        <>
          <div className="editor">
            <div className="canvaswrap"><Annotator base={base} shapes={shapes} onChange={setShapes} tool={tool} color={color} size={size} text={text} stamp={stamp} stampWidth={base.width * 0.25} /></div>
            <aside className="side-panel">
              {shot && <>
                <h3>Backdrop</h3>
                <div className="opts">
                  <label>Preset<select value="" onChange={(e) => { const p = BACKDROPS[e.target.value]; if (p) setO((cur) => ({ ...cur, a: p[0], bg2: p[1] })); }}><option value="">Choose</option>{Object.keys(BACKDROPS).map((k) => <option key={k}>{k}</option>)}</select></label>
                  <label>From<input type="color" className="colorbox" value={o.a} onChange={(e) => set('a', e.target.value)} /></label>
                  <label>To<input type="color" className="colorbox" value={o.bg2} onChange={(e) => set('bg2', e.target.value)} /></label>
                  {slider('pad', 'Padding', 0, 30)}{slider('shadow', 'Shadow', 0, 80)}{select('canvasRatio', 'Canvas', Object.keys(RATIOS))}
                </div>
                <h3>Frame</h3>
                <div className="opts">
                  {select('frame', 'Style', Object.keys(FRAMES))}
                  {o.frame === 'None' ? slider('radius', 'Corner radius', 0, 20) : <>{select('theme', 'Theme', ['Light', 'Dark'])}{['Browser', 'macOS', 'Windows'].includes(o.frame) && <label>Title<input type="text" value={o.title} onChange={(e) => set('title', e.target.value)} /></label>}</>}
                </div>
              </>}
              <h3>Adjust</h3>
              <div className="opts">{slider('b', 'Brightness', 0, 200)}{slider('c', 'Contrast', 0, 200)}{slider('s', 'Saturation', 0, 300)}{slider('h', 'Hue', -180, 180)}{slider('blur', 'Blur', 0, 30)}{select('look', 'Look', Object.keys(LOOKS))}</div>
              <h3>Crop and rotate</h3>
              <div className="opts">
                {select('ratio', 'Aspect', ['Original', '1:1', '4:3', '3:2', '16:9', '9:16', '4:5', '2:3', '21:9'])}{slider('zoom', 'Zoom', 100, 400)}{slider('cx', 'Left to right', 0, 100)}{slider('cy', 'Top to bottom', 0, 100)}
                <div className="seg"><button onClick={() => set('rot', (o.rot + 270) % 360)}>Rotate left</button><button onClick={() => set('rot', (o.rot + 90) % 360)}>Rotate right</button><button className={o.fh ? 'on' : undefined} onClick={() => set('fh', !o.fh)}>Flip H</button><button className={o.fv ? 'on' : undefined} onClick={() => set('fv', !o.fv)}>Flip V</button></div>
              </div>
            </aside>
          </div>
          <AnnotBar tools={['pen', 'hl', 'arrow', 'line', 'rect', 'ellipse', 'box', 'text', 'img']} tool={tool} setTool={setTool} color={color} setColor={setColor} size={size} setSize={setSize} text={text} setText={setText} shapes={shapes} onChange={setShapes} />
          {tool === 'img' && <div className="bar"><label className="btn">Choose an image to stamp<input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setStamp(await loadImage(f)); }} /></label><span className="note">{stamp ? 'Click on the picture to place it. Each click adds a layer.' : 'Pick a logo, sticker or second photo, then click to place it.'}</span></div>}
          <div className="bar">
            <label className="inline">Format<select value={type} onChange={(e) => setType(e.target.value)}><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option></select></label>
            <button className="btn primary" onClick={save}>Save image</button>
            <button className="btn" onClick={copy}>Copy</button>
            <button className="btn" onClick={() => { setO(INIT); setShapes([]); }}>Reset</button>
            <button className="btn" onClick={() => setFile(null)}>Open another</button>
            <span className="note">{base.width} x {base.height}{msg ? ` · ${msg}` : ''}</span>
          </div>
          <p className="note">Changing the crop, rotation or frame clears drawings, because they would no longer line up.</p>
        </>
      )}
    </div>
  );
}
