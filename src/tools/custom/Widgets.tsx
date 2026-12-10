import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { download } from '../../lib/util';

type Mode = 'stopwatch' | 'timer' | 'countdown' | 'pomodoro' | 'tone' | 'noise' | 'metronome' | 'keyboard' | 'playground' | 'wifi-qr' | 'vcard-qr';

let shared: AudioContext | null = null;
const audio = () => (shared ??= new AudioContext());
function beep(freq = 880, at = 0, len = 0.25, vol = 0.25) {
  const ac = audio(), o = ac.createOscillator(), g = ac.createGain(), t = at || ac.currentTime;
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ac.destination);
  o.start(t); o.stop(t + len);
}
const pad = (n: number) => String(Math.floor(n)).padStart(2, '0');
const clock = (ms: number, tenths = false) => { const s = Math.max(0, ms) / 1000; return `${s >= 3600 ? pad(s / 3600) + ':' : ''}${pad((s / 60) % 60)}:${pad(s % 60)}${tenths ? '.' + Math.floor((s % 1) * 100).toString().padStart(2, '0') : ''}`; };
/** Re-renders on an interval while active, so displays stay current. */
function useTick(active: boolean, every = 100) {
  const [, set] = useState(0);
  useEffect(() => { if (!active) return; const id = setInterval(() => set((n) => n + 1), every); return () => clearInterval(id); }, [active, every]);
}

function Stopwatch() {
  const [start, setStart] = useState<number | null>(null);
  const [banked, setBanked] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  useTick(start !== null, 40);
  const now = banked + (start !== null ? performance.now() - start : 0);
  return (
    <div className="stack">
      <p className="answer mono">{clock(now, true)}</p>
      <div className="bar">
        <button className="btn primary" onClick={() => (start === null ? setStart(performance.now()) : (setBanked(now), setStart(null)))}>{start === null ? (banked ? 'Resume' : 'Start') : 'Pause'}</button>
        <button className="btn" disabled={start === null} onClick={() => setLaps([now, ...laps])}>Lap</button>
        <button className="btn" disabled={!now} onClick={() => { setStart(null); setBanked(0); setLaps([]); }}>Reset</button>
      </div>
      {laps.length > 0 && <dl className="results">{laps.map((l, i) => <div key={l}><dt>Lap {laps.length - i}</dt><dd>{clock(l - (laps[i + 1] || 0), true)} · {clock(l, true)}</dd></div>)}</dl>}
    </div>
  );
}

function Timer({ pomodoro }: { pomodoro?: boolean }) {
  const [mins, setMins] = useState(pomodoro ? 25 : 5);
  const [rest, setRest] = useState(5);
  const [end, setEnd] = useState<number | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [phase, setPhase] = useState<'Focus' | 'Break'>('Focus');
  const [rounds, setRounds] = useState(0);
  useTick(end !== null, 200);
  const remaining = end !== null ? end - Date.now() : left ?? (phase === 'Focus' ? mins : rest) * 60000;
  useEffect(() => {
    if (end === null || remaining > 0) return;
    [0, 0.35, 0.7].forEach((d) => beep(880, audio().currentTime + d));
    if (pomodoro) { const next = phase === 'Focus' ? 'Break' : 'Focus'; if (phase === 'Focus') setRounds((r) => r + 1); setPhase(next); setEnd(Date.now() + (next === 'Focus' ? mins : rest) * 60000); }
    else { setEnd(null); setLeft(0); }
  }, [remaining, end, pomodoro, phase, mins, rest]);
  useEffect(() => { document.title = end !== null ? `${clock(remaining)} ${pomodoro ? phase : 'Timer'}` : document.title; }, [remaining, end, pomodoro, phase]);
  const idle = end === null;
  return (
    <div className="stack">
      <div className="opts">
        <label>{pomodoro ? 'Focus minutes' : 'Minutes'}<input type="number" min={0.1} step="any" value={mins} disabled={!idle} onChange={(e) => { setMins(+e.target.value || 0); setLeft(null); }} /></label>
        {pomodoro && <label>Break minutes<input type="number" min={0.1} step="any" value={rest} disabled={!idle} onChange={(e) => { setRest(+e.target.value || 0); setLeft(null); }} /></label>}
      </div>
      {pomodoro && <p className="note">{phase} · {rounds} focus session{rounds === 1 ? '' : 's'} done</p>}
      <p className="answer mono">{clock(remaining)}</p>
      <div className="bar">
        <button className="btn primary" disabled={idle && remaining <= 0} onClick={() => { audio(); if (idle) { setEnd(Date.now() + remaining); setLeft(null); } else { setLeft(remaining); setEnd(null); } }}>{idle ? (left ? 'Resume' : 'Start') : 'Pause'}</button>
        <button className="btn" onClick={() => { setEnd(null); setLeft(null); setPhase('Focus'); setRounds(0); }}>Reset</button>
      </div>
      <p className="note">A short tone plays when time is up. Keep this tab open.</p>
    </div>
  );
}

function Countdown() {
  const [target, setTarget] = useState(() => { const d = new Date(Date.now() + 7 * 864e5); d.setSeconds(0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); });
  const [title, setTitle] = useState('Launch day');
  useTick(true, 500);
  const ms = new Date(target).getTime() - Date.now(), a = Math.abs(ms) / 1000;
  return (
    <div className="stack">
      <div className="opts">
        <label className="grow">Event<input type="text" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>Date and time<input type="datetime-local" value={target} onChange={(e) => setTarget(e.target.value)} /></label>
      </div>
      {isNaN(ms) ? <p className="error">Pick a date and time</p> : <>
        <p className="note">{ms >= 0 ? `Time until ${title || 'the event'}` : `${title || 'The event'} was`}</p>
        <dl className="results big cols4">
          {[['Days', a / 86400], ['Hours', (a / 3600) % 24], ['Minutes', (a / 60) % 60], ['Seconds', a % 60]].map(([k, v]) => <div key={k as string}><dt>{k}</dt><dd>{Math.floor(v as number)}</dd></div>)}
        </dl>
        {ms < 0 && <p className="note">ago</p>}
      </>}
    </div>
  );
}

function Tone({ noise }: { noise?: boolean }) {
  const [freq, setFreq] = useState(440);
  const [wave, setWave] = useState<string>(noise ? 'White' : 'sine');
  const [vol, setVol] = useState(20);
  const [on, setOn] = useState(false);
  const gain = useRef<GainNode | null>(null);
  const src = useRef<OscillatorNode | AudioBufferSourceNode | null>(null);
  useEffect(() => {
    if (!on) return;
    const ac = audio(), g = ac.createGain();
    g.gain.value = vol / 100;
    g.connect(ac.destination);
    if (noise) {
      const buf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), d = buf.getChannelData(0);
      let last = 0, b = [0, 0, 0, 0, 0, 0, 0];
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        if (wave === 'White') d[i] = w;
        else if (wave === 'Brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
        else { b = [0.99886 * b[0] + w * 0.0555179, 0.99332 * b[1] + w * 0.0750759, 0.969 * b[2] + w * 0.153852, 0.8665 * b[3] + w * 0.3104856, 0.55 * b[4] + w * 0.5329522, -0.7616 * b[5] - w * 0.016898, w * 0.115926]; d[i] = (b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + w * 0.5362) * 0.11; }
      }
      const s = ac.createBufferSource();
      s.buffer = buf; s.loop = true; s.connect(g); s.start();
      src.current = s;
    } else {
      const o = ac.createOscillator();
      o.type = wave as OscillatorType; o.frequency.value = freq; o.connect(g); o.start();
      src.current = o;
    }
    gain.current = g;
    return () => { src.current?.stop(); g.disconnect(); src.current = null; gain.current = null; };
  }, [on, wave, noise]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (gain.current) gain.current.gain.value = vol / 100; }, [vol]);
  useEffect(() => { if (src.current && 'frequency' in src.current) src.current.frequency.value = freq; }, [freq]);
  return (
    <div className="stack">
      <div className="opts">
        {!noise && <label>Frequency {freq} Hz<input type="range" className="long" min={Math.log(20)} max={Math.log(20000)} step={0.001} value={Math.log(freq)} onChange={(e) => setFreq(Math.round(Math.exp(+e.target.value)))} /></label>}
        {!noise && <label>Exact Hz<input type="number" min={20} max={20000} value={freq} onChange={(e) => setFreq(Math.min(20000, Math.max(20, +e.target.value || 20)))} /></label>}
        <label>{noise ? 'Colour' : 'Waveform'}<select value={wave} onChange={(e) => setWave(e.target.value)}>{(noise ? ['White', 'Pink', 'Brown'] : ['sine', 'square', 'sawtooth', 'triangle']).map((w) => <option key={w}>{w}</option>)}</select></label>
        <label>Volume {vol}%<input type="range" min={0} max={100} value={vol} onChange={(e) => setVol(+e.target.value)} /></label>
      </div>
      <div className="bar"><button className="btn primary" onClick={() => setOn(!on)}>{on ? 'Stop' : 'Play'}</button><span className="note">Start at a low volume, especially with headphones.</span></div>
    </div>
  );
}

function Metronome() {
  const [bpm, setBpm] = useState(100);
  const [beats, setBeats] = useState(4);
  const [on, setOn] = useState(false);
  const [beat, setBeat] = useState(-1);
  useEffect(() => {
    if (!on) { setBeat(-1); return; }
    const ac = audio();
    let next = ac.currentTime + 0.08, n = 0;
    const id = setInterval(() => {
      while (next < ac.currentTime + 0.12) {
        const k = n % beats, at = next;
        beep(k === 0 ? 1500 : 1000, at, 0.06, k === 0 ? 0.5 : 0.3);
        setTimeout(() => setBeat(k), Math.max(0, (at - ac.currentTime) * 1000));
        next += 60 / bpm; n++;
      }
    }, 25);
    return () => clearInterval(id);
  }, [on, bpm, beats]);
  return (
    <div className="stack">
      <div className="opts">
        <label>Tempo {bpm} BPM<input type="range" className="long" min={30} max={260} value={bpm} onChange={(e) => setBpm(+e.target.value)} /></label>
        <label>Beats per bar<select value={beats} onChange={(e) => setBeats(+e.target.value)}>{[2, 3, 4, 5, 6, 7, 9, 12].map((b) => <option key={b}>{b}</option>)}</select></label>
      </div>
      <div className="beats">{Array.from({ length: beats }, (_, i) => <span key={i} className={i === beat ? 'on' : undefined} />)}</div>
      <div className="bar"><button className="btn primary" onClick={() => setOn(!on)}>{on ? 'Stop' : 'Start'}</button></div>
    </div>
  );
}

function Keyboard() {
  const [events, setEvents] = useState<KeyboardEvent[]>([]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey)) e.preventDefault(); setEvents((cur) => [e, ...cur].slice(0, 12)); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  const e = events[0];
  const mods = e ? [e.ctrlKey && 'Ctrl', e.shiftKey && 'Shift', e.altKey && 'Alt', e.metaKey && 'Meta'].filter(Boolean).join(' + ') || 'none' : '';
  return (
    <div className="stack">
      <p className="answer">{e ? (e.key === ' ' ? 'Space' : e.key) : 'Press any key'}</p>
      {e && <dl className="results">
        <div><dt>event.key</dt><dd>{JSON.stringify(e.key)}</dd></div><div><dt>event.code</dt><dd>{e.code}</dd></div><div><dt>keyCode (deprecated)</dt><dd>{e.keyCode}</dd></div>
        <div><dt>Modifiers</dt><dd>{mods}</dd></div><div><dt>Location</dt><dd>{['Standard', 'Left', 'Right', 'Numpad'][e.location] || e.location}</dd></div><div><dt>Repeat</dt><dd>{String(e.repeat)}</dd></div>
      </dl>}
      {events.length > 1 && <p className="note">Recent: {events.slice(1).map((x) => x.code).join(', ')}</p>}
    </div>
  );
}

const SAMPLE = {
  html: '<h1>Hello</h1>\n<p>Edit the HTML, CSS and JavaScript.</p>\n<button id="b">Click me</button>',
  css: 'body { font-family: system-ui; padding: 24px; }\nh1 { color: #c2391a; }\nbutton { padding: 8px 14px; border-radius: 8px; }',
  js: "document.getElementById('b').onclick = () => console.log('clicked at', new Date().toLocaleTimeString());",
};
function Playground({ focus }: { focus: 'html' | 'css' | 'js' }) {
  const [code, setCode] = useState(SAMPLE);
  const [doc, setDoc] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDoc(`<!doctype html><html><head><meta charset="utf-8"><style>${code.css}</style></head><body>${code.html}
<pre id="__log" style="margin-top:16px;padding:8px;background:#f3f3f3;font:12px monospace;white-space:pre-wrap;display:none"></pre>
<script>(function(){var el=document.getElementById('__log');function out(t,c){el.style.display='block';var d=document.createElement('div');if(c)d.style.color=c;d.textContent=t;el.appendChild(d);}
['log','info','warn','error'].forEach(function(k){var o=console[k];console[k]=function(){out([].map.call(arguments,function(a){try{return typeof a==='object'?JSON.stringify(a):String(a)}catch(e){return String(a)}}).join(' '),k==='error'?'#b00':k==='warn'?'#a60':'');o.apply(console,arguments);};});
window.onerror=function(m,s,l){out('Error: '+m+(l?' (line '+l+')':''),'#b00');};})();</script>
<script>${code.js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`), 350);
    return () => clearTimeout(id);
  }, [code]);
  const order = [focus, ...(['html', 'css', 'js'] as const).filter((k) => k !== focus)];
  return (
    <div className="stack">
      <div className="play">
        {order.map((k) => (
          <label key={k}>{k.toUpperCase()}<textarea className="io" value={code[k]} spellCheck={false} onChange={(e) => setCode({ ...code, [k]: e.target.value })} /></label>
        ))}
      </div>
      <iframe className="playframe" title="Preview" sandbox="allow-scripts" srcDoc={doc} />
      <div className="bar"><button className="btn" onClick={() => download(doc, 'playground.html', 'text/html')}>Save as HTML</button><span className="note">Runs in a sandboxed frame with no access to this page.</span></div>
    </div>
  );
}

const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
function QrPreset({ kind }: { kind: 'wifi' | 'vcard' }) {
  const fields = kind === 'wifi' ? [['ssid', 'Network name'], ['pass', 'Password']] : [['first', 'First name'], ['last', 'Last name'], ['phone', 'Phone'], ['email', 'Email'], ['org', 'Company'], ['title', 'Job title'], ['url', 'Website']];
  const [v, setV] = useState<Record<string, string>>({ sec: 'WPA' });
  const [png, setPng] = useState('');
  const data = useMemo(() => {
    const g = (k: string) => (v[k] || '').trim();
    if (kind === 'wifi') return g('ssid') ? `WIFI:T:${v.sec};S:${esc(g('ssid'))};${v.sec === 'nopass' ? '' : `P:${esc(g('pass'))};`}${v.hidden ? 'H:true;' : ''};` : '';
    if (!g('first') && !g('last')) return '';
    return ['BEGIN:VCARD', 'VERSION:3.0', `N:${g('last')};${g('first')}`, `FN:${`${g('first')} ${g('last')}`.trim()}`, g('org') && `ORG:${g('org')}`, g('title') && `TITLE:${g('title')}`, g('phone') && `TEL;TYPE=CELL:${g('phone')}`, g('email') && `EMAIL:${g('email')}`, g('url') && `URL:${g('url')}`, 'END:VCARD'].filter(Boolean).join('\n');
  }, [v, kind]);
  useEffect(() => { if (!data) { setPng(''); return; } QRCode.toDataURL(data, { width: 640, margin: 2, errorCorrectionLevel: 'M' }).then(setPng).catch(() => setPng('')); }, [data]);
  return (
    <div className="stack">
      <div className="opts">
        {fields.map(([k, label]) => <label key={k}>{label}<input type="text" value={v[k] || ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} autoComplete="off" /></label>)}
        {kind === 'wifi' && <>
          <label>Security<select value={v.sec} onChange={(e) => setV({ ...v, sec: e.target.value })}><option value="WPA">WPA / WPA2 / WPA3</option><option value="WEP">WEP</option><option value="nopass">None</option></select></label>
          <label className="check"><input type="checkbox" checked={!!v.hidden} onChange={(e) => setV({ ...v, hidden: e.target.checked ? '1' : '' })} />Hidden network</label>
        </>}
      </div>
      {png ? <>
        <img className="qr" src={png} alt="Generated QR code" />
        <div className="bar"><button className="btn primary" onClick={async () => download(await (await fetch(png)).blob(), `${kind}-qr.png`)}>Save PNG</button><span className="note">The code is made on this device. Anyone who scans it gets these details.</span></div>
      </> : <p className="note">{kind === 'wifi' ? 'Enter the network name to make a code.' : 'Enter a name to make a code.'}</p>}
    </div>
  );
}

export default function Widgets({ mode, focus = 'html' }: { mode: Mode; focus?: 'html' | 'css' | 'js' }) {
  switch (mode) {
    case 'stopwatch': return <Stopwatch />;
    case 'timer': return <Timer />;
    case 'pomodoro': return <Timer pomodoro />;
    case 'countdown': return <Countdown />;
    case 'tone': return <Tone />;
    case 'noise': return <Tone noise />;
    case 'metronome': return <Metronome />;
    case 'keyboard': return <Keyboard />;
    case 'playground': return <Playground focus={focus} />;
    case 'wifi-qr': return <QrPreset kind="wifi" />;
    default: return <QrPreset kind="vcard" />;
  }
}
