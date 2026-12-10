import { useEffect, useRef, useState } from 'react';
import { decode, encodeWav } from '../../lib/audio';
import { canvas, ctx2d, toBlob } from '../../lib/image';
import { download, fmtBytes } from '../../lib/util';

type Mode = 'voice' | 'webcam' | 'screen' | 'photo';
const COPY: Record<Mode, { start: string; need: string }> = {
  voice: { start: 'Start recording', need: 'microphone' }, webcam: { start: 'Start camera', need: 'camera and microphone' },
  screen: { start: 'Choose what to record', need: 'screen' }, photo: { start: 'Start camera', need: 'camera' },
};
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export default function Recorders({ mode }: { mode: Mode }) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [clip, setClip] = useState<{ url: string; blob: Blob; ext: string } | null>(null);
  const [shots, setShots] = useState<{ url: string; blob: Blob }[]>([]);
  const [error, setError] = useState('');
  const [mirror, setMirror] = useState(true);
  const [began, setBegan] = useState(0);
  const [, tick] = useState(0);
  const live = useRef<HTMLVideoElement>(null);
  const held = useRef<MediaStream | null>(null);

  const stop = () => { held.current?.getTracks().forEach((t) => t.stop()); held.current = null; setStream(null); setRec(null); };
  useEffect(() => stop, []);
  useEffect(() => { if (live.current) live.current.srcObject = stream; }, [stream]);
  useEffect(() => { if (!rec) return; const id = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(id); }, [rec]);

  const record = (s: MediaStream) => {
    const video = mode !== 'voice', mime = ['video/webm;codecs=vp9,opus', 'video/webm', 'audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].filter((t) => t.startsWith(video ? 'video' : 'audio')).find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(s, mime ? { mimeType: mime } : undefined), chunks: Blob[] = [];
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    r.onstop = () => { const blob = new Blob(chunks, { type: (r.mimeType || 'video/webm').split(';')[0] }); setClip((old) => { if (old) URL.revokeObjectURL(old.url); return { blob, url: URL.createObjectURL(blob), ext: blob.type.includes('mp4') ? 'm4a' : 'webm' }; }); stop(); };
    s.getVideoTracks()[0]?.addEventListener('ended', () => r.state !== 'inactive' && r.stop());
    r.start(500);
    setRec(r); setBegan(Date.now());
  };
  const start = async () => {
    setError('');
    try {
      const md = navigator.mediaDevices;
      const s = mode === 'screen' ? await md.getDisplayMedia({ video: true, audio: true }) : await md.getUserMedia({ audio: mode !== 'photo', video: mode !== 'voice' ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false });
      held.current = s; setStream(s);
      if (mode === 'voice' || mode === 'screen') record(s);
    } catch (e) {
      const n = (e as Error).name;
      setError(n === 'NotAllowedError' ? `Permission for the ${COPY[mode].need} was not given. Allow it in the browser and try again.` : n === 'NotFoundError' ? `No ${COPY[mode].need} was found on this device.` : `Could not start: ${(e as Error).message}`);
    }
  };
  const snap = async () => {
    const v = live.current!, c = canvas(v.videoWidth, v.videoHeight), x = ctx2d(c);
    if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); }
    x.drawImage(v, 0, 0);
    const blob = await toBlob(c, 'image/png');
    setShots((cur) => [{ blob, url: URL.createObjectURL(blob) }, ...cur]);
  };
  const saveWav = async () => { try { download(encodeWav(await decode(clip!.blob)), 'recording.wav'); } catch (e) { setError((e as Error).message); } };

  const video = mode !== 'voice';
  return (
    <div className="stack">
      <p className="note">Your browser will ask for the {COPY[mode].need}. The recording stays on this device and is never uploaded.</p>
      {error && <p className="error">{error}</p>}
      {video && stream && <video ref={live} className="player video" autoPlay muted playsInline style={mirror && mode !== 'screen' ? { transform: 'scaleX(-1)' } : undefined} />}
      <div className="bar">
        {!stream && <button className="btn primary" onClick={start}>{COPY[mode].start}</button>}
        {stream && mode === 'webcam' && !rec && <button className="btn primary" onClick={() => record(stream)}>Start recording</button>}
        {stream && mode === 'photo' && <button className="btn primary" onClick={snap}>Take photo</button>}
        {rec && <button className="btn primary" onClick={() => rec.state !== 'inactive' && rec.stop()}>Stop and save</button>}
        {stream && !rec && <button className="btn" onClick={stop}>Turn off</button>}
        {(mode === 'webcam' || mode === 'photo') && <label className="check"><input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} />Mirror{mode === 'webcam' ? ' preview' : ''}</label>}
        {rec && <span className="rec">Recording {clock(Date.now() - began)}</span>}
      </div>
      {clip && (
        <>
          {video ? <video className="player video" src={clip.url} controls playsInline /> : <audio className="player" src={clip.url} controls />}
          <div className="bar">
            <button className="btn primary" onClick={() => download(clip.blob, `recording.${clip.ext}`)}>Save {clip.ext.toUpperCase()} ({fmtBytes(clip.blob.size)})</button>
            {!video && <button className="btn" onClick={saveWav}>Save as WAV</button>}
          </div>
        </>
      )}
      {shots.length > 0 && <div className="thumbs">{shots.map((s, i) => <button key={s.url} title="Save this photo" onClick={() => download(s.blob, `photo-${shots.length - i}.png`)}><img src={s.url} alt="" /></button>)}</div>}
      {shots.length > 0 && <p className="note">Click a photo to save it.</p>}
    </div>
  );
}
