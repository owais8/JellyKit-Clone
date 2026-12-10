import { useEffect, useMemo, useRef, useState } from 'react';
import FileDrop from '../../components/FileDrop';
import { encodeGif } from '../../lib/gif';
import { canvas, ctx2d, loadImage, saveZip, toBlob, type Cv } from '../../lib/image';
import { baseName, download, fmtBytes } from '../../lib/util';

type P = Record<string, any>;
type Def = [key: string, label: string, def: number | string, kind: 'number' | 'range' | string[], min?: number, max?: number, step?: number];
const MP4 = 'video/mp4;codecs=avc1.42E01E,mp4a.40.2';
const canMp4 = () => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(MP4);
const RATIOS: Record<string, number> = { '1:1': 1, '9:16': 9 / 16, '4:5': 0.8, '16:9': 16 / 9, '4:3': 4 / 3 };

const MODES: Record<string, { params?: Def[]; kind: 'info' | 'frames' | 'sheet' | 'gif' | 'images' | 'encode'; note?: string; action?: string }> = {
  inspector: { kind: 'info' },
  frames: { kind: 'frames', action: 'Extract frames', params: [['every', 'One frame every (seconds)', 1, 'number'], ['max', 'At most', 60, 'number']] },
  thumbnails: { kind: 'sheet', action: 'Make thumbnail sheet', params: [['cols', 'Columns', 4, 'number'], ['rows', 'Rows', 4, 'number'], ['w', 'Thumbnail width', 320, 'number']] },
  gif: { kind: 'gif', action: 'Make GIF', params: [['from', 'Start (seconds)', 0, 'number'], ['len', 'Length (seconds)', 3, 'number'], ['fps', 'Frames per second', 10, 'range', 4, 20, 1], ['w', 'Width', 420, 'number']], note: 'Keep it short and small. GIF files grow quickly.' },
  images: { kind: 'images', action: 'Make GIF', params: [['delay', 'Time per image (ms)', 500, 'number'], ['w', 'Width', 480, 'number']] },
  trim: { kind: 'encode', action: 'Trim video', params: [['from', 'Start (seconds)', 0, 'number'], ['to', 'End (seconds, 0 for the end)', 0, 'number']] },
  crop: { kind: 'encode', action: 'Crop video', params: [['ratio', 'Aspect ratio', '1:1', Object.keys(RATIOS)], ['x', 'Horizontal position', 50, 'range', 0, 100, 1], ['y', 'Vertical position', 50, 'range', 0, 100, 1]] },
  resize: { kind: 'encode', action: 'Resize video', params: [['width', 'Width', '854', ['1920', '1280', '854', '640', '480', '320']]] },
  compress: { kind: 'encode', action: 'Compress video', params: [['scale', 'Resolution', '75%', ['100%', '75%', '50%', '33%']], ['kbps', 'Video bitrate (kbps)', 900, 'number']] },
  mute: { kind: 'encode', action: 'Remove audio' },
  rotate: { kind: 'encode', action: 'Rotate video', params: [['angle', 'Rotate', '90° clockwise', ['90° clockwise', '180°', '90° anticlockwise']]] },
  speed: { kind: 'encode', action: 'Change speed', params: [['rate', 'Speed', 2, 'range', 0.25, 4, 0.25]] },
  convert: { kind: 'encode', action: 'Convert video', params: [['fmt', 'Format', 'WebM', ['WebM', 'MP4']]], note: 'MP4 output depends on the browser. If it is not supported here, the file is saved as WebM.' },
};

async function openVideo(file: File): Promise<HTMLVideoElement> {
  const v = document.createElement('video');
  v.preload = 'auto'; v.muted = true; v.playsInline = true; v.src = URL.createObjectURL(file);
  await new Promise<void>((ok, no) => { v.onloadeddata = () => ok(); v.onerror = () => no(new Error('This browser cannot play that video')); });
  if (!v.videoWidth) throw new Error('That file has no video track');
  return v;
}
const seek = (v: HTMLVideoElement, t: number) => new Promise<void>((ok) => {
  const target = Math.min(Math.max(0, t), Math.max(0, (v.duration || 0) - 0.04));
  if (Math.abs(v.currentTime - target) < 0.001 && v.readyState >= 2) return ok();
  const done = () => { v.removeEventListener('seeked', done); clearTimeout(id); ok(); };
  const id = setTimeout(done, 3000);
  v.addEventListener('seeked', done);
  v.currentTime = target;
});
const grab = (v: HTMLVideoElement, width?: number): Cv => {
  const k = width ? Math.min(1, width / v.videoWidth) : 1, c = canvas(v.videoWidth * k, v.videoHeight * k);
  ctx2d(c).drawImage(v, 0, 0, c.width, c.height);
  return c;
};
const stamp = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

async function encode(file: File, mode: string, p: P, onProgress: (f: number) => void): Promise<{ blob: Blob; ext: string }> {
  const v = await openVideo(file), sw = v.videoWidth, sh = v.videoHeight;
  let sx = 0, sy = 0, cw = sw, ch = sh;
  if (mode === 'crop') { const r = RATIOS[p.ratio]; cw = Math.min(sw, sh * r); ch = cw / r; sx = ((sw - cw) * p.x) / 100; sy = ((sh - ch) * p.y) / 100; }
  const k = mode === 'resize' ? Math.min(1, +p.width / cw) : mode === 'compress' ? parseInt(p.scale) / 100 : 1;
  const ow = even(cw * k), oh = even(ch * k), rot = mode === 'rotate' ? (String(p.angle).startsWith('180') ? 180 : String(p.angle).includes('anti') ? 270 : 90) : 0;
  const [W, H] = rot === 90 || rot === 270 ? [oh, ow] : [ow, oh], c = canvas(W, H), x = c.getContext('2d')!;
  const draw = () => { x.save(); x.translate(W / 2, H / 2); x.rotate((rot * Math.PI) / 180); x.drawImage(v, sx, sy, cw, ch, -ow / 2, -oh / 2, ow, oh); x.restore(); };
  const from = mode === 'trim' ? Math.max(0, +p.from || 0) : 0, to = mode === 'trim' && +p.to > 0 ? Math.min(+p.to, v.duration) : v.duration;
  if (!(to > from)) throw new Error('The end must be after the start');
  const stream = c.captureStream(30);
  let ac: AudioContext | undefined;
  if (mode === 'mute') v.muted = true;
  else try {
    ac = new AudioContext();
    const dest = ac.createMediaStreamDestination();
    ac.createMediaElementSource(v).connect(dest);
    v.muted = false;
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  } catch { v.muted = true; }
  const mp4 = mode === 'convert' && p.fmt === 'MP4' && canMp4();
  const mime = mp4 ? MP4 : MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus' : 'video/webm';
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: mode === 'compress' ? Math.max(100, +p.kbps || 900) * 1000 : Math.round(W * H * 30 * 0.11) });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  await seek(v, from);
  draw();
  v.playbackRate = mode === 'speed' ? +p.rate || 1 : 1;
  return new Promise((ok, no) => {
    const stop = () => { if (rec.state !== 'inactive') rec.stop(); };
    rec.onstop = () => { v.pause(); stream.getTracks().forEach((t) => t.stop()); ac?.close(); URL.revokeObjectURL(v.src); ok({ blob: new Blob(chunks, { type: mime.split(';')[0] }), ext: mp4 ? 'mp4' : 'webm' }); };
    rec.onerror = () => no(new Error('The browser stopped recording'));
    const next = (f: () => void) => ('requestVideoFrameCallback' in v ? (v as any).requestVideoFrameCallback(f) : requestAnimationFrame(f));
    const tick = () => { draw(); onProgress(Math.min(1, (v.currentTime - from) / (to - from))); if (v.currentTime >= to || v.ended) { v.pause(); stop(); } else next(tick); };
    v.onended = stop;
    rec.start(500);
    v.play().then(() => next(tick)).catch(() => no(new Error('Playback was blocked. Click the button again.')));
  });
}

export default function VideoTools({ mode }: { mode: string }) {
  const m = MODES[mode];
  const [files, setFiles] = useState<File[]>([]);
  const [p, setP] = useState<P>(() => Object.fromEntries((m.params || []).map((d) => [d[0], d[2]])));
  const [meta, setMeta] = useState<{ dur: number; w: number; h: number } | null>(null);
  const [frames, setFrames] = useState<{ name: string; blob: Blob; url: string }[]>([]);
  const [out, setOut] = useState<{ url: string; blob: Blob; name: string; video?: boolean } | null>(null);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const player = useRef<HTMLVideoElement>(null);
  const file = files[0];
  const src = useMemo(() => (file && m.kind !== 'images' ? URL.createObjectURL(file) : ''), [file, m.kind]);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  useEffect(() => { setMeta(null); setFrames([]); setOut(null); setError(''); }, [file]);

  const finish = (blob: Blob, name: string, video = false) => setOut((old) => { if (old) URL.revokeObjectURL(old.url); return { blob, name, video, url: URL.createObjectURL(blob) }; });
  const addFrame = async (c: Cv, t: number) => { const blob = await toBlob(c, 'image/png'); setFrames((cur) => [...cur, { blob, url: URL.createObjectURL(blob), name: `${baseName(file.name)}-${t.toFixed(2).replace('.', '_')}s.png` }]); };

  const run = async () => {
    setError(''); setProgress(0);
    try {
      if (m.kind === 'images') {
        const imgs = await Promise.all(files.map(loadImage)), w = Math.max(16, Math.min(+p.w || 480, 1200)), h = Math.round((w * imgs[0].height) / imgs[0].width);
        finish(encodeGif(imgs.map((im) => { const c = canvas(w, h), x = ctx2d(c), k = Math.min(w / im.width, h / im.height); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k); return x.getImageData(0, 0, w, h); }), Math.max(20, +p.delay || 500)), 'animation.gif');
      } else if (m.kind === 'encode') {
        const r = await encode(file, mode, p, setProgress);
        finish(r.blob, `${baseName(file.name)}-${mode}.${r.ext}`, true);
      } else {
        const v = await openVideo(file);
        if (m.kind === 'frames') {
          setFrames([]);
          const every = Math.max(0.04, +p.every || 1), n = Math.min(Math.max(1, +p.max || 60), 300, Math.ceil(v.duration / every));
          for (let i = 0; i < n; i++) { await seek(v, i * every); await addFrame(grab(v), i * every); setProgress((i + 1) / n); }
        } else if (m.kind === 'sheet') {
          const cols = Math.max(1, Math.min(+p.cols || 4, 12)), rows = Math.max(1, Math.min(+p.rows || 4, 12)), tw = Math.max(80, Math.min(+p.w || 320, 800)), th = Math.round((tw * v.videoHeight) / v.videoWidth), gap = 8;
          const c = canvas(cols * tw + (cols + 1) * gap, rows * th + (rows + 1) * gap), x = ctx2d(c);
          x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height); x.font = '13px system-ui, sans-serif';
          for (let i = 0; i < cols * rows; i++) {
            const t = (v.duration * (i + 0.5)) / (cols * rows), cx = gap + (i % cols) * (tw + gap), cy = gap + Math.floor(i / cols) * (th + gap);
            await seek(v, t);
            x.drawImage(v, cx, cy, tw, th);
            x.fillStyle = 'rgb(0 0 0 / 0.65)'; x.fillRect(cx, cy + th - 20, 52, 20); x.fillStyle = '#fff'; x.fillText(stamp(t), cx + 6, cy + th - 6);
            setProgress((i + 1) / (cols * rows));
          }
          finish(await toBlob(c, 'image/jpeg', 0.9), `${baseName(file.name)}-thumbnails.jpg`);
        } else {
          const fps = +p.fps || 10, from = Math.max(0, +p.from || 0), n = Math.max(1, Math.min(Math.round(Math.min(+p.len || 3, 20, v.duration - from) * fps), 300)), w = Math.max(40, Math.min(+p.w || 420, 800)), list: ImageData[] = [];
          for (let i = 0; i < n; i++) { await seek(v, from + i / fps); const c = grab(v, w); list.push(ctx2d(c).getImageData(0, 0, c.width, c.height)); setProgress(((i + 1) / n) * 0.8); }
          finish(encodeGif(list, 1000 / fps), `${baseName(file.name)}.gif`);
        }
        URL.revokeObjectURL(v.src);
      }
    } catch (e) { setError((e as Error).message || 'Could not process that video'); }
    setProgress(null);
  };

  const ready = m.kind === 'images' ? files.length > 0 : !!file;
  return (
    <div className="stack">
      <FileDrop multiple={m.kind === 'images'} accept={m.kind === 'images' ? 'image/*' : 'video/*'} label={m.kind === 'images' ? 'Drop images here, in order' : 'Drop a video here'} onFiles={(f) => setFiles((cur) => (m.kind === 'images' ? [...cur, ...f] : f))} />
      {m.kind === 'images' && files.length > 0 && <div className="bar"><span className="note">{files.length} images</span><button className="btn" onClick={() => setFiles([])}>Clear</button></div>}
      {src && <video ref={player} className="player video" src={src} controls playsInline onLoadedMetadata={(e) => setMeta({ dur: e.currentTarget.duration, w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })} onError={() => setError('This browser cannot play that video')} />}
      {meta && file && (m.kind === 'info' ? (
        <dl className="results">
          <div><dt>File</dt><dd>{file.name}</dd></div><div><dt>Size</dt><dd>{fmtBytes(file.size)}</dd></div><div><dt>Type</dt><dd>{file.type || 'unknown'}</dd></div>
          <div><dt>Duration</dt><dd>{stamp(meta.dur)} ({meta.dur.toFixed(2)} s)</dd></div><div><dt>Resolution</dt><dd>{meta.w} x {meta.h}</dd></div>
          <div><dt>Aspect ratio</dt><dd>{(meta.w / meta.h).toFixed(3)} ({meta.w > meta.h ? 'landscape' : meta.w < meta.h ? 'portrait' : 'square'})</dd></div>
          <div><dt>Average bitrate</dt><dd>{Math.round((file.size * 8) / meta.dur / 1000).toLocaleString()} kbps</dd></div><div><dt>Megapixels per frame</dt><dd>{((meta.w * meta.h) / 1e6).toFixed(2)}</dd></div>
        </dl>
      ) : <p className="note">{meta.w} x {meta.h} · {stamp(meta.dur)} · {fmtBytes(file.size)}</p>)}
      {m.params && (
        <div className="opts">
          {m.params.map(([key, label, , kind, min, max, step]) => (
            <label key={key}>{label}{kind === 'range' ? ` ${p[key]}` : ''}
              {Array.isArray(kind) ? <select value={p[key]} onChange={(e) => setP({ ...p, [key]: e.target.value })}>{kind.map((c) => <option key={c}>{c}</option>)}</select>
                : <input type={kind} min={min} max={max} step={step ?? 'any'} value={p[key]} onChange={(e) => setP({ ...p, [key]: kind === 'range' ? +e.target.value : e.target.value })} />}
            </label>
          ))}
        </div>
      )}
      {m.kind === 'encode' && <p className="note">The video is re-encoded in real time, so a one-minute clip takes about a minute. Keep this tab in front while it runs. {m.note}</p>}
      {m.kind !== 'encode' && m.note && <p className="note">{m.note}</p>}
      {error && <p className="error">{error}</p>}
      {m.action && (
        <div className="bar">
          <button className="btn primary" disabled={!ready || progress !== null} onClick={run}>{progress !== null ? `Working ${Math.round(progress * 100)}%` : m.action}</button>
          {m.kind === 'frames' && <button className="btn" disabled={!meta} onClick={() => player.current && addFrame(grab(player.current), player.current.currentTime)}>Capture the frame showing above</button>}
        </div>
      )}
      {progress !== null && <progress value={progress} max={1} />}
      {out && (
        <>
          {out.video ? <video className="player video" src={out.url} controls playsInline /> : <div className="stagebox"><img src={out.url} alt="Result" /></div>}
          <div className="bar"><button className="btn primary" onClick={() => download(out.blob, out.name)}>Save {out.name.split('.').pop()!.toUpperCase()} ({fmtBytes(out.blob.size)})</button>{file && out.video && <span className="note">Original was {fmtBytes(file.size)}</span>}</div>
        </>
      )}
      {frames.length > 0 && (
        <>
          <div className="bar"><button className="btn primary" onClick={() => (frames.length === 1 ? download(frames[0].blob, frames[0].name) : saveZip(frames, `${baseName(file.name)}-frames.zip`))}>{frames.length === 1 ? 'Save frame' : `Save all ${frames.length} as ZIP`}</button><button className="btn" onClick={() => setFrames([])}>Clear</button></div>
          <div className="thumbs">{frames.map((f) => <button key={f.url} title={`Save ${f.name}`} onClick={() => download(f.blob, f.name)}><img src={f.url} alt="" /></button>)}</div>
        </>
      )}
    </div>
  );
}
