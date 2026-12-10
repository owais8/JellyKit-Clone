import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import jsQR from 'jsqr';
import FileDrop from '../../components/FileDrop';
import { canvas, ctx2d, loadImage, toBlob } from '../../lib/image';
import { download } from '../../lib/util';

const FORMATS: Record<string, { label: string; sample: string; hint: string }> = {
  CODE128: { label: 'Code 128', sample: 'SAMPLE-12345', hint: 'Letters, digits and symbols' },
  CODE39: { label: 'Code 39', sample: 'ABC-1234', hint: 'Capital letters, digits and - . $ / + % space' },
  EAN13: { label: 'EAN-13', sample: '590123412345', hint: '12 digits (check digit is added) or 13 digits' },
  EAN8: { label: 'EAN-8', sample: '9638507', hint: '7 digits (check digit is added) or 8 digits' },
  UPC: { label: 'UPC-A', sample: '03600029145', hint: '11 digits (check digit is added) or 12 digits' },
  ITF14: { label: 'ITF-14', sample: '1540014128876', hint: '13 digits (check digit is added) or 14 digits' },
  codabar: { label: 'Codabar', sample: 'A12345B', hint: 'Digits and - $ : / . +, with A to D as start and stop' },
};

function Barcode({ format, lock }: { format: string; lock?: boolean }) {
  const [fmt, setFmt] = useState(format);
  const [value, setValue] = useState(FORMATS[format].sample);
  const [o, setO] = useState({ width: 2, height: 100, text: true });
  const [error, setError] = useState('');
  const svg = useRef<SVGSVGElement>(null);
  const opts = { format: fmt, width: o.width, height: o.height, displayValue: o.text, margin: 12, background: '#ffffff', lineColor: '#000000' };

  useEffect(() => {
    if (!svg.current) return;
    try { JsBarcode(svg.current, value, opts); setError(''); }
    catch { svg.current.innerHTML = ''; setError(`That value is not valid for ${FORMATS[fmt].label}. ${FORMATS[fmt].hint}.`); }
  }, [value, fmt, o]); // eslint-disable-line react-hooks/exhaustive-deps

  const savePng = async () => {
    const c = document.createElement('canvas');
    JsBarcode(c, value, { ...opts, width: o.width * 2, height: o.height * 2, fontSize: 40, margin: 24 });
    download(await toBlob(c), `barcode-${value}.png`);
  };
  return (
    <div className="stack">
      <div className="opts">
        {!lock && <label>Type<select value={fmt} onChange={(e) => { setFmt(e.target.value); setValue(FORMATS[e.target.value].sample); }}>{Object.entries(FORMATS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}</select></label>}
        <label className="grow">Value<input type="text" className="mono" value={value} onChange={(e) => setValue(e.target.value)} spellCheck={false} /></label>
        <label>Bar width {o.width}<input type="range" min={1} max={4} value={o.width} onChange={(e) => setO({ ...o, width: +e.target.value })} /></label>
        <label>Height {o.height}<input type="range" min={30} max={200} value={o.height} onChange={(e) => setO({ ...o, height: +e.target.value })} /></label>
        <label className="check"><input type="checkbox" checked={o.text} onChange={(e) => setO({ ...o, text: e.target.checked })} />Show text</label>
      </div>
      <p className="note">{FORMATS[fmt].hint}.</p>
      {error && <p className="error">{error}</p>}
      <div className="stagebox" style={{ display: error ? 'none' : undefined }}><svg ref={svg} /></div>
      <div className="bar">
        <button className="btn primary" disabled={!!error} onClick={savePng}>Save PNG</button>
        <button className="btn" disabled={!!error} onClick={() => download(new XMLSerializer().serializeToString(svg.current!), `barcode-${value}.svg`, 'image/svg+xml')}>Save SVG</button>
        <span className="note">Test-scan a printed copy before using it on products.</span>
      </div>
    </div>
  );
}

function Scanner() {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState('');
  const scan = async (f: File) => {
    setError(''); setText(null);
    try {
      const img = await loadImage(f);
      setPreview(img.toDataURL());
      for (const max of [1600, 1000, 600, 2400]) {
        const k = Math.min(1, max / Math.max(img.width, img.height)), c = canvas(img.width * k, img.height * k), x = ctx2d(c);
        x.drawImage(img, 0, 0, c.width, c.height);
        const hit = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
        if (hit) return setText(hit.data);
      }
      setError('No QR code found in that image. Try a sharper, straighter or more tightly cropped photo.');
    } catch (e) { setError((e as Error).message || 'Could not read that image'); }
  };
  const isUrl = text !== null && /^https?:\/\/\S+$/i.test(text);
  return (
    <div className="stack">
      <FileDrop accept="image/*" label="Drop a photo or screenshot of a QR code" onFiles={([f]) => scan(f)} />
      {error && <p className="error">{error}</p>}
      {text !== null && (
        <>
          <pre className="out">{text || '(the code is empty)'}</pre>
          {isUrl && <p className="note">This is a link. Check the address before opening it; QR codes are a common way to hide phishing links.</p>}
          <div className="bar"><button className="btn primary" onClick={() => navigator.clipboard.writeText(text)}>Copy</button></div>
        </>
      )}
      {preview && <div className="stagebox"><img src={preview} alt="Scanned image" style={{ maxHeight: 260 }} /></div>}
    </div>
  );
}

export default function Codes({ mode, format = 'CODE128' }: { mode: 'barcode' | 'scan'; format?: string }) {
  return mode === 'scan' ? <Scanner /> : <Barcode format={format} lock={format !== 'CODE128'} />;
}
