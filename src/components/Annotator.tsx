import { useEffect, useRef, useState } from 'react';

type Img = HTMLCanvasElement | HTMLImageElement;
export type Shape =
  | { t: 'pen' | 'hl'; pts: number[]; color: string; size: number }
  | { t: 'line' | 'arrow' | 'rect' | 'ellipse' | 'box'; x: number; y: number; w: number; h: number; color: string; size: number }
  | { t: 'text'; x: number; y: number; text: string; color: string; size: number }
  | { t: 'img'; x: number; y: number; w: number; h: number; src: Img };
export type Tool = Shape['t'];
export const TOOL_NAMES: Record<Tool, string> = { pen: 'Pen', hl: 'Highlighter', line: 'Line', arrow: 'Arrow', rect: 'Rectangle', ellipse: 'Ellipse', box: 'Filled box', text: 'Text', img: 'Stamp' };

/** Draws shapes in the coordinate space they were made in. Scale the context first to draw larger. */
export function drawShapes(x: CanvasRenderingContext2D, shapes: Shape[]) {
  for (const s of shapes) {
    x.save();
    x.lineCap = 'round'; x.lineJoin = 'round';
    if (s.t === 'img') x.drawImage(s.src, s.x, s.y, s.w, s.h);
    else if (s.t === 'text') {
      x.fillStyle = s.color; x.font = `600 ${s.size * 4 + 10}px "Inter Variable", system-ui, sans-serif`; x.textBaseline = 'top';
      s.text.split('\n').forEach((l, i) => x.fillText(l, s.x, s.y + i * (s.size * 4 + 10) * 1.2));
    } else if ('pts' in s) {
      x.strokeStyle = s.color; x.lineWidth = s.t === 'hl' ? s.size * 5 : s.size;
      if (s.t === 'hl') { x.globalAlpha = 0.35; x.lineCap = 'butt'; }
      x.beginPath(); x.moveTo(s.pts[0], s.pts[1]);
      for (let i = 2; i < s.pts.length; i += 2) x.lineTo(s.pts[i], s.pts[i + 1]);
      if (s.pts.length === 2) x.lineTo(s.pts[0] + 0.1, s.pts[1] + 0.1);
      x.stroke();
    } else {
      x.strokeStyle = x.fillStyle = s.color; x.lineWidth = s.size;
      if (s.t === 'box') x.fillRect(s.x, s.y, s.w, s.h);
      else if (s.t === 'rect') x.strokeRect(s.x, s.y, s.w, s.h);
      else if (s.t === 'ellipse') { x.beginPath(); x.ellipse(s.x + s.w / 2, s.y + s.h / 2, Math.abs(s.w / 2), Math.abs(s.h / 2), 0, 0, Math.PI * 2); x.stroke(); }
      else {
        const ex = s.x + s.w, ey = s.y + s.h;
        x.beginPath(); x.moveTo(s.x, s.y); x.lineTo(ex, ey); x.stroke();
        if (s.t === 'arrow') { const a = Math.atan2(s.h, s.w), n = Math.max(10, s.size * 4); x.beginPath(); x.moveTo(ex, ey); x.lineTo(ex - n * Math.cos(a - 0.45), ey - n * Math.sin(a - 0.45)); x.lineTo(ex - n * Math.cos(a + 0.45), ey - n * Math.sin(a + 0.45)); x.closePath(); x.fill(); }
      }
    }
    x.restore();
  }
}

interface Props {
  base: HTMLCanvasElement | null;
  shapes: Shape[];
  onChange: (s: Shape[]) => void;
  tool: Tool | null;
  color: string;
  size: number;
  text?: string;
  stamp?: Img | null;
  stampWidth?: number;
}

export default function Annotator({ base, shapes, onChange, tool, color, size, text, stamp, stampWidth = 180 }: Props) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [draft, setDraft] = useState<Shape | null>(null);
  const start = useRef<[number, number] | null>(null);

  useEffect(() => {
    const c = cv.current;
    if (!c || !base) return;
    if (c.width !== base.width || c.height !== base.height) { c.width = base.width; c.height = base.height; }
    const x = c.getContext('2d')!;
    x.clearRect(0, 0, c.width, c.height);
    x.drawImage(base, 0, 0);
    drawShapes(x, draft ? [...shapes, draft] : shapes);
  }, [base, shapes, draft]);

  const at = (e: React.PointerEvent): [number, number] => { const c = cv.current!, r = c.getBoundingClientRect(); return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height]; };
  const down = (e: React.PointerEvent) => {
    if (!tool || !base) return;
    const [px, py] = at(e);
    if (tool === 'text') { if (text?.trim()) onChange([...shapes, { t: 'text', x: px, y: py, text, color, size }]); return; }
    if (tool === 'img') { if (stamp) { const sw = 'naturalWidth' in stamp ? stamp.naturalWidth : stamp.width, sh = 'naturalHeight' in stamp ? stamp.naturalHeight : stamp.height, h = (stampWidth * sh) / sw; onChange([...shapes, { t: 'img', x: px - stampWidth / 2, y: py - h / 2, w: stampWidth, h, src: stamp }]); } return; }
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* capture is a nicety; drawing works without it */ }
    start.current = [px, py];
    setDraft(tool === 'pen' || tool === 'hl' ? { t: tool, pts: [px, py], color, size } : { t: tool, x: px, y: py, w: 0, h: 0, color, size });
  };
  const move = (e: React.PointerEvent) => {
    if (!start.current || !draft) return;
    const [px, py] = at(e);
    if ('pts' in draft) setDraft({ ...draft, pts: [...draft.pts, px, py] });
    else if ('w' in draft && draft.t !== 'img') setDraft({ ...draft, w: px - start.current[0], h: py - start.current[1] });
  };
  const up = () => {
    if (draft) {
      const tiny = 'w' in draft && draft.t !== 'img' && Math.abs(draft.w) < 3 && Math.abs(draft.h) < 3;
      if (!tiny) onChange([...shapes, draft.t === 'box' || draft.t === 'rect' ? { ...draft, x: Math.min(draft.x, draft.x + draft.w), y: Math.min(draft.y, draft.y + draft.h), w: Math.abs(draft.w), h: Math.abs(draft.h) } : draft]);
    }
    start.current = null; setDraft(null);
  };
  return <canvas ref={cv} className="annot" style={{ cursor: tool ? 'crosshair' : 'default' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />;
}

/** Toolbar shared by every editor that uses the annotation layer. */
export function AnnotBar({ tools, tool, setTool, color, setColor, size, setSize, text, setText, shapes, onChange }: {
  tools: Tool[]; tool: Tool | null; setTool: (t: Tool | null) => void; color: string; setColor: (c: string) => void; size: number; setSize: (n: number) => void;
  text?: string; setText?: (s: string) => void; shapes: Shape[]; onChange: (s: Shape[]) => void;
}) {
  return (
    <div className="toolbar">
      <div className="seg">{tools.map((t) => <button key={t} className={t === tool ? 'on' : undefined} onClick={() => setTool(t === tool ? null : t)}>{TOOL_NAMES[t]}</button>)}</div>
      <input type="color" className="colorbox" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Colour" />
      <label className="inline">Size<input type="range" min={1} max={16} value={size} onChange={(e) => setSize(+e.target.value)} /></label>
      {tool === 'text' && setText && <input type="text" value={text} placeholder="Type, then click on the page" onChange={(e) => setText(e.target.value)} />}
      <button className="btn" disabled={!shapes.length} onClick={() => onChange(shapes.slice(0, -1))}>Undo</button>
      <button className="btn" disabled={!shapes.length} onClick={() => onChange([])}>Clear</button>
    </div>
  );
}
