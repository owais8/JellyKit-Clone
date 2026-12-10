import { useState, type CSSProperties } from 'react';
import { hexToRgb, mix, rgbToHex, type RGB } from '../../lib/color';
import type { Param } from './fxDefs';

type P = Record<string, any>;
interface Gen { params: Param[]; css: (p: P) => Record<string, string>; stage?: (p: P) => string; label?: string; selector?: string; box?: [number, number] }

const R = (key: string, label: string, def: number, min: number, max: number, step = 1): Param => ({ key, label, type: 'range', default: def, min, max, step });
const C = (key: string, label: string, def: string): Param => ({ key, label, type: 'color', default: def });
const S = (key: string, label: string, choices: string[]): Param => ({ key, label, type: 'select', default: choices[0], choices });
const T = (key: string, label: string, def: string): Param => ({ key, label, type: 'text', default: def });
const rgb = (hex: string): RGB => hexToRgb(hex) || [0, 0, 0];
const rgba = (hex: string, a: number) => `rgb(${rgb(hex).join(' ')} / ${a}%)`;
const shade = (hex: string, t: number) => rgbToHex(mix(rgb(hex), t < 0 ? [0, 0, 0] : [255, 255, 255], Math.abs(t)));
/** Small deterministic generator so a seed always gives the same shape. */
const rand = (seed: number) => { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };

const GENS: Record<string, Gen> = {
  'border-radius': { params: [R('tl', 'Top left', 24, 0, 150), R('tr', 'Top right', 24, 0, 150), R('br', 'Bottom right', 24, 0, 150), R('bl', 'Bottom left', 24, 0, 150), S('unit', 'Unit', ['px', '%'])], css: (p) => ({ 'border-radius': [p.tl, p.tr, p.br, p.bl].map((v) => v + p.unit).join(' ') }) },
  'text-shadow': { label: 'Shadow', selector: '.title', params: [R('x', 'X', 3, -30, 30), R('y', 'Y', 3, -30, 30), R('b', 'Blur', 6, 0, 60), C('c', 'Shadow colour', '#c2391a'), R('o', 'Opacity', 60, 0, 100), C('t', 'Text colour', '#1d1b16')],
    css: (p) => ({ color: p.t, 'text-shadow': `${p.x}px ${p.y}px ${p.b}px ${rgba(p.c, p.o)}` }) },
  glass: { label: 'Glass', selector: '.glass', params: [R('b', 'Blur', 14, 0, 40), R('o', 'Fill opacity', 22, 0, 100), C('c', 'Tint', '#ffffff'), R('r', 'Radius', 20, 0, 60), R('e', 'Edge opacity', 35, 0, 100)],
    css: (p) => ({ background: rgba(p.c, p.o), 'backdrop-filter': `blur(${p.b}px)`, '-webkit-backdrop-filter': `blur(${p.b}px)`, border: `1px solid ${rgba(p.c, p.e)}`, 'border-radius': `${p.r}px`, 'box-shadow': '0 8px 32px rgb(0 0 0 / 12%)' }),
    stage: () => 'radial-gradient(circle at 20% 25%, #ff8fc7 0 18%, transparent 19%), radial-gradient(circle at 78% 70%, #6ea8ff 0 22%, transparent 23%), linear-gradient(135deg, #5b3fd6, #f0714c)' },
  neumorphism: { selector: '.soft', params: [C('c', 'Surface colour', '#e3e7ee'), R('d', 'Distance', 10, 2, 40), R('b', 'Blur', 24, 0, 80), R('k', 'Intensity', 16, 2, 40), R('r', 'Radius', 28, 0, 80), S('shape', 'Shape', ['Raised', 'Pressed'])],
    css: (p) => { const dark = shade(p.c, -p.k / 100), light = shade(p.c, p.k / 100), inset = p.shape === 'Pressed' ? 'inset ' : ''; return { background: p.c, 'border-radius': `${p.r}px`, 'box-shadow': `${inset}${p.d}px ${p.d}px ${p.b}px ${dark}, ${inset}-${p.d}px -${p.d}px ${p.b}px ${light}` }; },
    stage: (p) => p.c },
  brutalism: { label: 'Click me', selector: '.card', params: [C('c', 'Fill', '#ffd84d'), C('i', 'Ink', '#111111'), R('w', 'Border width', 3, 1, 10), R('s', 'Shadow offset', 6, 0, 24), R('r', 'Radius', 0, 0, 30)],
    css: (p) => ({ background: p.c, color: p.i, border: `${p.w}px solid ${p.i}`, 'border-radius': `${p.r}px`, 'box-shadow': `${p.s}px ${p.s}px 0 ${p.i}`, 'font-weight': '800' }) },
  button: { label: 'Get started', selector: '.button', box: [0, 0], params: [T('label', 'Label', 'Get started'), C('c', 'Background', '#c2391a'), C('t', 'Text', '#ffffff'), R('r', 'Radius', 10, 0, 40), R('px', 'Padding X', 22, 4, 60), R('py', 'Padding Y', 12, 2, 40), R('f', 'Font size', 16, 10, 32), S('w', 'Weight', ['600', '400', '500', '700', '800']), R('sh', 'Shadow', 30, 0, 100)],
    css: (p) => ({ background: p.c, color: p.t, border: '0', 'border-radius': `${p.r}px`, padding: `${p.py}px ${p.px}px`, 'font-size': `${p.f}px`, 'font-weight': p.w, cursor: 'pointer', 'box-shadow': `0 8px 20px -8px ${rgba(p.c, p.sh)}` }) },
  blob: { selector: '.blob', params: [R('seed', 'Shape', 7, 1, 200), R('k', 'Wobble', 30, 5, 45), C('a', 'Colour 1', '#c2391a'), C('b', 'Colour 2', '#7a4fd6')],
    css: (p) => { const rnd = rand(p.seed), v = () => Math.round(50 - p.k + rnd() * p.k * 2), x = [v(), v()], y = [v(), v()]; return { background: `linear-gradient(135deg, ${p.a}, ${p.b})`, 'border-radius': `${x[0]}% ${100 - x[0]}% ${x[1]}% ${100 - x[1]}% / ${y[0]}% ${y[1]}% ${100 - y[1]}% ${100 - y[0]}%` }; } },
  pattern: { selector: '.pattern', box: [100, 220], params: [S('t', 'Pattern', ['Stripes', 'Diagonal', 'Dots', 'Grid', 'Checkerboard', 'Zigzag']), R('s', 'Size', 24, 6, 120), C('a', 'Colour', '#c2391a'), C('b', 'Background', '#fff5e9')],
    css: (p) => {
      const s = p.s, img: Record<string, [string, string?]> = {
        Stripes: [`linear-gradient(90deg, ${p.a} 50%, transparent 50%)`, `${s}px ${s}px`], Diagonal: [`repeating-linear-gradient(45deg, ${p.a} 0 ${s / 4}px, transparent ${s / 4}px ${s / 2}px)`],
        Dots: [`radial-gradient(${p.a} ${s / 6}px, transparent ${s / 6 + 0.5}px)`, `${s}px ${s}px`], Grid: [`linear-gradient(${p.a} 1.5px, transparent 1.5px), linear-gradient(90deg, ${p.a} 1.5px, transparent 1.5px)`, `${s}px ${s}px`],
        Checkerboard: [`conic-gradient(${p.a} 25%, transparent 0 50%, ${p.a} 0 75%, transparent 0)`, `${s}px ${s}px`], Zigzag: [`linear-gradient(135deg, ${p.a} 25%, transparent 25%), linear-gradient(225deg, ${p.a} 25%, transparent 25%)`, `${s}px ${s}px`],
      };
      const [image, size] = img[p.t];
      return { 'background-color': p.b, 'background-image': image, ...(size ? { 'background-size': size } : {}) };
    } },
  mesh: { selector: '.mesh', box: [100, 240], params: [R('seed', 'Layout', 3, 1, 200), C('a', 'Colour 1', '#ff8fc7'), C('b', 'Colour 2', '#6ea8ff'), C('c', 'Colour 3', '#ffd27a'), C('d', 'Colour 4', '#7a4fd6'), C('bg', 'Base', '#1b1464')],
    css: (p) => { const rnd = rand(p.seed); return { 'background-color': p.bg, 'background-image': [p.a, p.b, p.c, p.d].map((c) => `radial-gradient(at ${Math.round(rnd() * 100)}% ${Math.round(rnd() * 100)}%, ${c} 0, transparent ${Math.round(40 + rnd() * 25)}%)`).join(', ') }; } },
  noise: { selector: '.noisy', box: [100, 220], params: [R('f', 'Grain size', 80, 10, 200), R('o', 'Strength', 35, 0, 100), C('a', 'Colour 1', '#c2391a'), C('b', 'Colour 2', '#7a4fd6')],
    css: (p) => ({ 'background-image': `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='${(p.f / 100).toFixed(2)}' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='${(p.o / 100).toFixed(2)}'/%3E%3C/svg%3E"), linear-gradient(135deg, ${p.a}, ${p.b})` }) },
};

const camel = (k: string) => k.replace(/^-webkit-/, 'Webkit-').replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

export default function CssGen({ gen }: { gen: string }) {
  const g = GENS[gen];
  const [p, setP] = useState<P>(() => Object.fromEntries(g.params.map((x) => [x.key, x.default])));
  const [copied, setCopied] = useState(false);
  const css = g.css(p);
  const code = `${g.selector || '.box'} {\n${Object.entries(css).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}`;
  const style = Object.fromEntries(Object.entries(css).map(([k, v]) => [camel(k), v])) as CSSProperties;
  const [w, h] = g.box || [220, 140];
  const isText = gen === 'text-shadow';
  return (
    <div className="stack">
      <div className="opts">
        {g.params.map((x) => (
          <label key={x.key}>{x.label}{x.type === 'range' ? ` ${p[x.key]}` : ''}
            {x.type === 'range' ? <input type="range" min={x.min} max={x.max} step={x.step} value={p[x.key]} onChange={(e) => setP({ ...p, [x.key]: +e.target.value })} />
              : x.type === 'select' ? <select value={p[x.key]} onChange={(e) => setP({ ...p, [x.key]: e.target.value })}>{x.choices!.map((c) => <option key={c}>{c}</option>)}</select>
              : x.type === 'color' ? <input type="color" className="colorbox" value={p[x.key]} onChange={(e) => setP({ ...p, [x.key]: e.target.value })} />
              : <input type="text" value={p[x.key]} onChange={(e) => setP({ ...p, [x.key]: e.target.value })} />}
          </label>
        ))}
      </div>
      <div className="cssstage" style={g.stage ? { background: g.stage(p) } : undefined}>
        <div style={{ ...(isText ? { fontSize: 56, fontWeight: 800 } : { width: w ? w : undefined, height: h ? h : undefined, minWidth: w === 100 ? '100%' : undefined, display: 'grid', placeItems: 'center' }), ...style }}>{p.label ?? g.label ?? ''}</div>
      </div>
      <pre className="out">{code}</pre>
      <div className="bar"><button className="btn primary" onClick={() => { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>{copied ? 'Copied' : 'Copy CSS'}</button></div>
    </div>
  );
}
