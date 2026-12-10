import { useEffect, useRef, useState } from 'react';
import FileDrop from '../../components/FileDrop';
import * as A from '../../lib/audio';
import { toBlob } from '../../lib/image';
import { baseName, download, fmtBytes } from '../../lib/util';

type P = Record<string, any>;
type Def = [key: string, label: string, def: number | string, kind: 'range' | 'number' | 'text' | string[], min?: number, max?: number, step?: number];
interface Mode { params?: Def[]; noFile?: boolean; multi?: boolean; view?: 'info' | 'wave' | 'spec'; video?: boolean; note?: string; tag?: string; run?: (clips: A.Clip[], p: P) => A.Clip }

const MODES: Record<string, Mode> = {
  inspector: { view: 'info' },
  waveform: { view: 'wave', params: [['color', 'Colour', 'Accent', ['Accent', 'Black', 'Blue', 'Green']]] },
  spectrogram: { view: 'spec', params: [['max', 'Top frequency', '8000', ['2000', '4000', '8000', '12000', '20000']]] },
  extract: { video: true, tag: 'audio', note: 'Pulls the soundtrack out of a video and saves it as WAV.', run: ([c]) => c },
  trimmer: { tag: 'trimmed', params: [['from', 'Start (seconds)', 0, 'number'], ['to', 'End (seconds, 0 for the end)', 0, 'number'], ['fade', 'Fade edges (seconds)', 0, 'number']],
    run: ([c], p) => A.fade(A.trim(c, Math.max(0, +p.from || 0), +p.to > 0 ? +p.to : A.seconds(c)), +p.fade || 0, +p.fade || 0) },
  volume: { tag: 'volume', params: [['db', 'Gain dB', 6, 'range', -30, 30, 0.5]], note: 'Gain above the 0 dB peak will clip. Check the peak level shown below.', run: ([c], p) => A.gain(c, +p.db) },
  fade: { tag: 'faded', params: [['in', 'Fade in (seconds)', 2, 'number'], ['out', 'Fade out (seconds)', 2, 'number']], run: ([c], p) => A.fade(c, Math.max(0, +p.in || 0), Math.max(0, +p.out || 0)) },
  speed: { tag: 'speed', params: [['f', 'Speed', 1.25, 'range', 0.25, 4, 0.05]], note: 'Changes speed and pitch together, like a tape. Use Audio Tempo to keep the pitch.', run: ([c], p) => A.speed(c, +p.f) },
  tempo: { tag: 'tempo', params: [['f', 'Tempo', 1.25, 'range', 0.5, 2, 0.05]], note: 'Changes speed while keeping pitch. Extreme settings sound grainy.', run: ([c], p) => A.stretch(c, +p.f) },
  pitch: { tag: 'pitch', params: [['st', 'Semitones', 3, 'range', -12, 12, 1]], note: 'Changes pitch while keeping length. Extreme settings sound grainy.', run: ([c], p) => A.pitch(c, +p.st) },
  reverse: { tag: 'reversed', run: ([c]) => A.reverse(c) },
  normalize: { tag: 'normalized', params: [['db', 'Target peak dB', -1, 'range', -12, 0, 0.5]], run: ([c], p) => A.normalize(c, +p.db) },
  silence: { tag: 'no-silence', params: [['thr', 'Silence threshold dB', -45, 'range', -70, -15, 1], ['min', 'Shortest gap to cut (seconds)', 0.4, 'number'], ['pad', 'Keep at each edge (seconds)', 0.08, 'number']],
    run: ([c], p) => A.removeSilence(c, +p.thr, Math.max(0.05, +p.min || 0.4), Math.max(0, +p.pad || 0)) },
  mono: { tag: 'mono', run: ([c]) => A.mono(c) },
  converter: { tag: 'converted', video: true, params: [['sr', 'Sample rate', 'Keep', ['Keep', '8000', '16000', '22050', '44100', '48000']], ['ch', 'Channels', 'Keep', ['Keep', 'Mono']]], note: 'Reads MP3, M4A, OGG, FLAC, WAV and more. Output is 16-bit WAV; the browser cannot write MP3.',
    run: ([c], p) => { const m = p.ch === 'Mono' ? A.mono(c) : c; return p.sr === 'Keep' ? m : A.resample(m, +p.sr); } },
  joiner: { tag: 'joined', multi: true, note: 'Files are joined in the order shown.', run: (clips) => A.join(clips) },
  sweep: { noFile: true, tag: 'sweep', params: [['from', 'Start Hz', 20, 'number'], ['to', 'End Hz', 20000, 'number'], ['dur', 'Length (seconds)', 10, 'number'], ['curve', 'Curve', 'Logarithmic', ['Logarithmic', 'Linear']]],
    run: (_, p) => A.sweep(Math.max(1, +p.from || 20), Math.max(1, +p.to || 20000), Math.min(120, Math.max(0.2, +p.dur || 10)), p.curve === 'Logarithmic') },
  binaural: { noFile: true, tag: 'binaural', params: [['base', 'Base tone Hz', 200, 'number'], ['beat', 'Beat Hz', 10, 'number'], ['dur', 'Length (seconds)', 60, 'number']], note: 'Needs headphones: each ear gets a slightly different tone. Claims about health effects are not well supported.',
    run: (_, p) => A.binaural(Math.max(20, +p.base || 200), +p.beat || 10, Math.min(600, Math.max(1, +p.dur || 60))) },
  dtmf: { noFile: true, tag: 'dtmf', params: [['digits', 'Keys', '0123456789*#', 'text'], ['tone', 'Tone ms', 120, 'number'], ['gap', 'Gap ms', 80, 'number']], run: (_, p) => A.dtmf(String(p.digits), Math.max(20, +p.tone || 120), Math.max(0, +p.gap || 0)) },
};
const COLORS: Record<string, string> = { Accent: '#c2391a', Black: '#111111', Blue: '#2f6fde', Green: '#2e8b57' };
const hms = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
const dB = (n: number) => (Number.isFinite(n) ? n.toFixed(1) + ' dB' : 'silent');

export default function AudioTools({ mode }: { mode: string }) {
  const m = MODES[mode];
  const [files, setFiles] = useState<File[]>([]);
  const [clips, setClips] = useState<A.Clip[]>([]);
  const [p, setP] = useState<P>(() => Object.fromEntries((m.params || []).map((d) => [d[0], d[2]])));
  const [res, setRes] = useState<{ clip: A.Clip; url: string; blob: Blob; extra?: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let dead = false;
    if (!files.length) { setClips([]); return; }
    setBusy(true); setError('');
    Promise.all(files.map(A.decode)).then((c) => { if (!dead) setClips(c); }).catch((e) => { if (!dead) { setClips([]); setError(e.message); setBusy(false); } });
    return () => { dead = true; };
  }, [files]);

  useEffect(() => {
    let dead = false;
    if (!m.noFile && !clips.length) { setRes(null); return; }
    setBusy(true);
    const id = setTimeout(() => {
      try {
        const clip = m.run ? m.run(clips, p) : clips[0];
        if (!A.len(clip)) throw new Error('Nothing is left with those settings');
        const blob = A.encodeWav(clip);
        if (!dead) { setRes((old) => { if (old) URL.revokeObjectURL(old.url); return { clip, blob, url: URL.createObjectURL(blob) }; }); setError(''); }
      } catch (e) { if (!dead) { setRes(null); setError((e as Error).message || 'Could not process that audio'); } }
      if (!dead) setBusy(false);
    }, 250);
    return () => { dead = true; clearTimeout(id); };
  }, [clips, p, m]);

  useEffect(() => {
    if (!res || !cv.current) return;
    const css = getComputedStyle(document.documentElement);
    if (m.view === 'spec') { const hz = A.drawSpectrogram(cv.current, res.clip, +p.max || 8000); setRes((r) => (r && r.extra === undefined ? { ...r, extra: `Strongest frequency: ${hz.toFixed(0)} Hz` } : r)); }
    else A.drawWave(cv.current, res.clip, m.view === 'wave' ? COLORS[p.color] : css.getPropertyValue('--accent').trim() || '#c2391a', m.view === 'wave' ? '#ffffff' : css.getPropertyValue('--bg').trim() || '#fff');
  }, [res, m, p.max, p.color]);

  const st = res ? A.stats(res.clip) : null;
  const name = `${files[0] ? baseName(files[0].name) : m.tag}${files[0] && m.tag ? '-' + m.tag : ''}`;
  const original = files[0] && clips[0] && m.run ? ` (was ${hms(A.seconds(clips[0]))})` : '';
  return (
    <div className="stack">
      {!m.noFile && <FileDrop multiple={m.multi} accept={m.video ? 'audio/*,video/*' : 'audio/*,video/mp4,video/webm'} label={m.multi ? 'Drop audio files here' : m.video ? 'Drop an audio or video file here' : 'Drop an audio file here'} onFiles={(f) => setFiles((cur) => (m.multi ? [...cur, ...f] : f))} />}
      {m.multi && files.length > 0 && <div className="bar"><span className="note">{files.map((f) => f.name).join(' + ')}</span><button className="btn" onClick={() => setFiles([])}>Clear</button></div>}
      {m.params && (
        <div className="opts">
          {m.params.map(([key, label, , kind, min, max, step]) => (
            <label key={key} className={kind === 'text' ? 'grow' : undefined}>{label}{kind === 'range' ? ` ${p[key]}` : ''}
              {Array.isArray(kind) ? <select value={p[key]} onChange={(e) => setP({ ...p, [key]: e.target.value })}>{kind.map((c) => <option key={c}>{c}</option>)}</select>
                : kind === 'range' ? <input type="range" className="long" min={min} max={max} step={step} value={p[key]} onChange={(e) => setP({ ...p, [key]: +e.target.value })} />
                : <input type={kind} step="any" value={p[key]} onChange={(e) => setP({ ...p, [key]: e.target.value })} />}
            </label>
          ))}
        </div>
      )}
      {m.note && <p className="note">{m.note}</p>}
      {error && <p className="error">{error}</p>}
      {busy && <p className="note">Working...</p>}
      {res && st && (
        <>
          <canvas ref={cv} className="wave" width={1400} height={m.view === 'spec' ? 420 : res.clip.ch.length > 1 ? 260 : 170} />
          <audio controls src={res.url} className="player" />
          <dl className="results">
            <div><dt>Length</dt><dd>{hms(A.seconds(res.clip))}{original}</dd></div>
            <div><dt>Sample rate (as decoded)</dt><dd>{res.clip.sr.toLocaleString()} Hz</dd></div>
            <div><dt>Channels</dt><dd>{res.clip.ch.length === 1 ? 'Mono' : res.clip.ch.length === 2 ? 'Stereo' : res.clip.ch.length}</dd></div>
            <div><dt>Peak level</dt><dd>{dB(st.peakDb)}{st.peak > 1 ? ' (clipping)' : ''}</dd></div>
            <div><dt>Average level (RMS)</dt><dd>{dB(st.rmsDb)}</dd></div>
            {m.view === 'info' && files[0] && <><div><dt>File</dt><dd>{files[0].name}</dd></div><div><dt>File size</dt><dd>{fmtBytes(files[0].size)}</dd></div><div><dt>Type</dt><dd>{files[0].type || 'unknown'}</dd></div><div><dt>Average bitrate</dt><dd>{Math.round((files[0].size * 8) / A.seconds(res.clip) / 1000)} kbps</dd></div></>}
            {res.extra && <div><dt>Analysis</dt><dd>{res.extra.replace(/^[^:]+: /, '')}</dd></div>}
          </dl>
          <div className="bar">
            {m.view === 'wave' || m.view === 'spec' ? <button className="btn primary" onClick={async () => download(await toBlob(cv.current!), `${name}-${m.view === 'spec' ? 'spectrogram' : 'waveform'}.png`)}>Save image</button>
              : m.view !== 'info' && <button className="btn primary" onClick={() => download(res.blob, `${name}.wav`)}>Save WAV ({fmtBytes(res.blob.size)})</button>}
          </div>
        </>
      )}
    </div>
  );
}
