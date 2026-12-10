import { useState } from 'react';
import { contrast, hexToRgb, hslToRgb, mix, rgbToHex, rgbToHsl, rgbToHsv, type RGB } from '../../lib/color';

type Mode = 'picker' | 'gradient' | 'contrast' | 'palette' | 'shadow';

function Swatch({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label>{label}
      <span className="swatch">
        <input type="color" value={hexToRgb(value) ? rgbToHex(hexToRgb(value)!) : '#000000'} onChange={(e) => onChange(e.target.value)} />
        <input type="text" value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} />
      </span>
    </label>
  );
}

function Copyable({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button className="copyline" onClick={() => { navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1000); }}>
      <code>{text}</code><span>{done ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

export default function ColorTools({ mode }: { mode: Mode }) {
  const [a, setA] = useState('#c8401f');
  const [b, setB] = useState(mode === 'contrast' ? '#fffdf8' : '#1f4fc8');
  const [angle, setAngle] = useState(135);
  const [kind, setKind] = useState('linear');
  const [sh, setSh] = useState({ x: 0, y: 12, blur: 32, spread: -8, alpha: 25 });
  const ra: RGB = hexToRgb(a) || [0, 0, 0];
  const rb: RGB = hexToRgb(b) || [255, 255, 255];

  if (mode === 'picker') {
    const [h, s, l] = rgbToHsl(ra);
    const [, sv, v] = rgbToHsv(ra);
    return (
      <div className="stack">
        <div className="opts"><Swatch label="Colour" value={a} onChange={setA} /></div>
        <div className="preview" style={{ background: rgbToHex(ra) }} />
        <Copyable text={rgbToHex(ra)} />
        <Copyable text={`rgb(${ra.join(' ')})`} />
        <Copyable text={`hsl(${h} ${s}% ${l}%)`} />
        <Copyable text={`hsv(${h}, ${sv}%, ${v}%)`} />
      </div>
    );
  }

  if (mode === 'gradient') {
    const css = kind === 'linear' ? `linear-gradient(${angle}deg, ${a}, ${b})` : kind === 'radial' ? `radial-gradient(circle, ${a}, ${b})` : `conic-gradient(from ${angle}deg, ${a}, ${b}, ${a})`;
    return (
      <div className="stack">
        <div className="opts">
          <Swatch label="From" value={a} onChange={setA} />
          <Swatch label="To" value={b} onChange={setB} />
          <label>Type<select value={kind} onChange={(e) => setKind(e.target.value)}><option>linear</option><option>radial</option><option>conic</option></select></label>
          {kind !== 'radial' && <label>Angle {angle}°<input type="range" min={0} max={360} value={angle} onChange={(e) => setAngle(+e.target.value)} /></label>}
        </div>
        <div className="preview tall" style={{ background: css }} />
        <Copyable text={`background: ${css};`} />
      </div>
    );
  }

  if (mode === 'contrast') {
    const ratio = contrast(ra, rb);
    const pass = (min: number) => (ratio >= min ? 'Pass' : 'Fail');
    return (
      <div className="stack">
        <div className="opts"><Swatch label="Text" value={a} onChange={setA} /><Swatch label="Background" value={b} onChange={setB} /></div>
        <div className="preview tall text" style={{ background: rgbToHex(rb), color: rgbToHex(ra) }}>
          <strong>Large heading sample</strong><span>Body text sample at normal size, to judge by eye as well as by number.</span>
        </div>
        <dl className="results">
          <div><dt>Contrast ratio</dt><dd>{ratio.toFixed(2)} : 1</dd></div>
          <div><dt>AA normal text (4.5)</dt><dd>{pass(4.5)}</dd></div>
          <div><dt>AA large text and UI (3)</dt><dd>{pass(3)}</dd></div>
          <div><dt>AAA normal text (7)</dt><dd>{pass(7)}</dd></div>
          <div><dt>AAA large text (4.5)</dt><dd>{pass(4.5)}</dd></div>
        </dl>
      </div>
    );
  }

  if (mode === 'shadow') {
    const css = `${sh.x}px ${sh.y}px ${sh.blur}px ${sh.spread}px rgb(${ra.join(' ')} / ${sh.alpha}%)`;
    const slider = (key: keyof typeof sh, label: string, min: number, max: number) => (
      <label>{label} {sh[key]}<input type="range" min={min} max={max} value={sh[key]} onChange={(e) => setSh({ ...sh, [key]: +e.target.value })} /></label>
    );
    return (
      <div className="stack">
        <div className="opts">
          <Swatch label="Colour" value={a} onChange={setA} />
          {slider('x', 'X', -60, 60)}{slider('y', 'Y', -60, 60)}{slider('blur', 'Blur', 0, 120)}{slider('spread', 'Spread', -40, 40)}{slider('alpha', 'Opacity', 0, 100)}
        </div>
        <div className="preview tall stage"><div style={{ boxShadow: css }} /></div>
        <Copyable text={`box-shadow: ${css};`} />
      </div>
    );
  }

  const [h, s] = rgbToHsl(ra);
  const steps = [0.9, 0.75, 0.55, 0.3];
  const scale = [...steps.map((t) => mix(ra, [255, 255, 255], t)), ra, ...[...steps].reverse().map((t) => mix(ra, [0, 0, 0], t))];
  const harmony: [string, number[]][] = [['Complementary', [0, 180]], ['Analogous', [-30, 0, 30]], ['Triadic', [0, 120, 240]], ['Split complementary', [0, 150, 210]]];
  const l = rgbToHsl(ra)[2];
  const row = (cols: RGB[]) => (
    <div className="chips">
      {cols.map((c, i) => { const hex = rgbToHex(c); return <button key={i} style={{ background: hex }} title={`Copy ${hex}`} onClick={() => navigator.clipboard.writeText(hex)}><span>{hex}</span></button>; })}
    </div>
  );
  return (
    <div className="stack">
      <div className="opts"><Swatch label="Base colour" value={a} onChange={setA} /></div>
      <h3 className="sub">Tints and shades</h3>
      {row(scale)}
      {harmony.map(([name, offs]) => (
        <div key={name}><h3 className="sub">{name}</h3>{row(offs.map((o) => hslToRgb((h + o + 360) % 360, s, l)))}</div>
      ))}
      <p className="note">Click any colour to copy its hex value.</p>
    </div>
  );
}
