import { useMemo, useState } from 'react';
import { download } from '../../lib/util';

interface Kind { title: string; to: string; from?: string; second?: string; noPrice?: boolean; simple?: boolean; sample: string }
const KINDS: Record<string, Kind> = {
  invoice: { title: 'Invoice', to: 'Bill to', second: 'Due date', sample: 'Website design | 1 | 1200\nHosting, 12 months | 12 | 15' },
  receipt: { title: 'Receipt', to: 'Received from', sample: 'Coffee | 2 | 4.50\nBagel | 1 | 3.20' },
  quote: { title: 'Quote', to: 'Prepared for', second: 'Valid until', sample: 'Discovery workshop | 1 | 800\nImplementation, per day | 10 | 450' },
  bill: { title: 'Bill', to: 'Bill to', sample: 'Service call | 1 | 60\nParts | 3 | 12.50' },
  'purchase-order': { title: 'Purchase Order', to: 'Vendor', from: 'Buyer', second: 'Deliver by', sample: 'Laptop stand | 10 | 32\nUSB-C cable, 2 m | 25 | 6.40' },
  proforma: { title: 'Proforma Invoice', to: 'Bill to', second: 'Valid until', sample: 'Machine part A-200 | 40 | 18.75\nFreight | 1 | 220' },
  'credit-note': { title: 'Credit Note', to: 'Credit to', second: 'Original invoice', sample: 'Returned item, damaged | 2 | 45' },
  'packing-slip': { title: 'Packing Slip', to: 'Ship to', noPrice: true, second: 'Order number', sample: 'Blue mug | 4\nGift box | 1' },
  'expense-report': { title: 'Expense Report', to: 'Submitted to', from: 'Employee', simple: true, second: 'Period', sample: '2026-12-01 Taxi to airport | 38\n2026-12-02 Hotel, 2 nights | 310\n2026-12-03 Client dinner | 86.40' },
};
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export default function DocGen({ kind }: { kind: string }) {
  const k = KINDS[kind];
  const [v, setV] = useState<Record<string, string>>({ number: '001', date: today(), second: '', from: 'Your Company\n123 Street\nCity', to: 'Client Name\nClient address', items: k.sample, tax: '0', discount: '0', cur: 'Rs ', notes: '' });
  const [error, setError] = useState('');
  const set = (key: string) => (e: { target: { value: string } }) => setV({ ...v, [key]: e.target.value });
  const money = (n: number) => v.cur + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const calc = useMemo(() => {
    const rows = v.items.split(/\r?\n/).filter((l) => l.trim()).map((l) => {
      const p = l.split('|').map((x) => x.trim());
      const qty = k.simple ? 1 : parseFloat(p[1]) || 0, price = k.noPrice ? 0 : parseFloat(p[k.simple ? 1 : 2]) || 0;
      return { desc: p[0], qty, price, amount: qty * price };
    });
    const sub = rows.reduce((a, r) => a + r.amount, 0), disc = (sub * (parseFloat(v.discount) || 0)) / 100, tax = ((sub - disc) * (parseFloat(v.tax) || 0)) / 100;
    return { rows, sub, disc, tax, total: sub - disc + tax, units: rows.reduce((a, r) => a + r.qty, 0) };
  }, [v.items, v.discount, v.tax, k]);

  const cols = k.noPrice ? ['Item', 'Quantity'] : k.simple ? ['Description', 'Amount'] : ['Description', 'Qty', 'Unit price', 'Amount'];
  const cells = (r: (typeof calc.rows)[number]) => (k.noPrice ? [r.desc, String(r.qty)] : k.simple ? [r.desc, money(r.amount)] : [r.desc, String(r.qty), money(r.price), money(r.amount)]);
  const totals: [string, string][] = k.noPrice ? [['Total units', String(calc.units)]] : [...(calc.disc || calc.tax ? [['Subtotal', money(calc.sub)] as [string, string]] : []), ...(calc.disc ? [[`Discount (${v.discount}%)`, '-' + money(calc.disc)] as [string, string]] : []), ...(calc.tax ? [[`Tax (${v.tax}%)`, money(calc.tax)] as [string, string]] : []), ['Total', money(calc.total)]];

  const pdf = async () => {
    setError('');
    try {
      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
      const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const W = 595.28, H = 841.89, M = 50, grey = rgb(0.42, 0.42, 0.42), ink = rgb(0.1, 0.1, 0.1);
      let page = doc.addPage([W, H]), y = H - M;
      const txt = (s: string, x: number, yy: number, size = 10, f = font, color = ink) => page.drawText(s, { x, y: yy, size, font: f, color });
      const right = (s: string, x: number, yy: number, size = 10, f = font, color = ink) => txt(s, x - f.widthOfTextAtSize(s, size), yy, size, f, color);
      const clip = (s: string, w: number, size = 10) => { let out = s; while (out.length > 1 && font.widthOfTextAtSize(out, size) > w) out = out.slice(0, -2); return out === s ? s : out.trimEnd() + '...'; };
      txt(k.title.toUpperCase(), M, y - 22, 24, bold);
      right(`No. ${v.number}`, W - M, y - 8, 11, bold); right(`Date: ${v.date}`, W - M, y - 24, 10, font, grey);
      if (k.second && v.second) right(`${k.second}: ${v.second}`, W - M, y - 38, 10, font, grey);
      y -= 70;
      const block = (label: string, body: string, x: number) => { txt(label.toUpperCase(), x, y, 8, bold, grey); body.split(/\r?\n/).slice(0, 7).forEach((l, i) => txt(clip(l, 230), x, y - 15 - i * 13, 10, i ? font : bold)); };
      block(k.from || 'From', v.from, M); block(k.to, v.to, W / 2 + 10);
      y -= 30 + Math.max(v.from.split('\n').length, v.to.split('\n').length, 2) * 13;
      const xs = k.noPrice || k.simple ? [W - M] : [W - M - 190, W - M - 95, W - M];
      const head = () => { page.drawRectangle({ x: M, y: y - 6, width: W - M * 2, height: 22, color: rgb(0.94, 0.94, 0.94) }); txt(cols[0], M + 8, y, 9, bold); cols.slice(1).forEach((c, i) => right(c, xs[i] - 8, y, 9, bold)); y -= 26; };
      head();
      for (const r of calc.rows) {
        if (y < M + 120) { page = doc.addPage([W, H]); y = H - M; head(); }
        const c = cells(r);
        txt(clip(c[0], xs[0] - M - (k.noPrice || k.simple ? 110 : 70)), M + 8, y);
        c.slice(1).forEach((s, i) => right(s, xs[i] - 8, y));
        page.drawLine({ start: { x: M, y: y - 8 }, end: { x: W - M, y: y - 8 }, thickness: 0.5, color: rgb(0.86, 0.86, 0.86) });
        y -= 22;
      }
      y -= 8;
      totals.forEach(([label, val], i) => { const last = i === totals.length - 1; right(label, W - M - 120, y, last ? 12 : 10, last ? bold : font, last ? ink : grey); right(val, W - M - 8, y, last ? 12 : 10, last ? bold : font); y -= last ? 0 : 18; });
      if (v.notes.trim()) { y -= 44; txt('NOTES', M, y, 8, bold, grey); v.notes.split(/\r?\n/).slice(0, 12).forEach((l, i) => txt(clip(l, W - M * 2), M, y - 15 - i * 13, 10, font, grey)); }
      download(new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' }), `${kind}-${v.number || 'document'}.pdf`);
    } catch (e) {
      setError(/WinAnsi cannot encode/.test(String(e)) ? 'The PDF uses standard fonts that cover Latin characters only. Remove other scripts and symbols (for example use "Rs" or "PKR" as the currency) and try again.' : 'Could not create the PDF');
    }
  };

  return (
    <div className="stack">
      <div className="opts">
        <label>Number<input type="text" value={v.number} onChange={set('number')} /></label>
        <label>Date<input type="date" value={v.date} onChange={set('date')} /></label>
        {k.second && <label>{k.second}<input type="text" value={v.second} onChange={set('second')} /></label>}
        {!k.noPrice && <>
          <label>Currency<input type="text" className="narrow" value={v.cur} onChange={set('cur')} /></label>
          <label>Tax %<input type="number" value={v.tax} onChange={set('tax')} /></label>
          <label>Discount %<input type="number" value={v.discount} onChange={set('discount')} /></label>
        </>}
      </div>
      <div className="split">
        <label className="field">{k.from || 'From'}<textarea className="io short" value={v.from} onChange={set('from')} /></label>
        <label className="field">{k.to}<textarea className="io short" value={v.to} onChange={set('to')} /></label>
      </div>
      <label className="field">Items, one per line: {k.noPrice ? 'Item | Quantity' : k.simple ? 'Description | Amount' : 'Description | Quantity | Unit price'}
        <textarea className="io short" value={v.items} onChange={set('items')} spellCheck={false} />
      </label>
      <label className="field">Notes<textarea className="io short" value={v.notes} onChange={set('notes')} placeholder="Payment terms, bank details, thank you note" /></label>

      <div className="paper">
        <header><h2>{k.title}</h2><div><strong>No. {v.number}</strong><span>Date: {v.date}</span>{k.second && v.second && <span>{k.second}: {v.second}</span>}</div></header>
        <div className="parties"><div><em>{k.from || 'From'}</em><pre>{v.from}</pre></div><div><em>{k.to}</em><pre>{v.to}</pre></div></div>
        <table>
          <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{calc.rows.map((r, i) => <tr key={i}>{cells(r).map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
        </table>
        <dl>{totals.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
        {v.notes.trim() && <div className="notes"><em>Notes</em><pre>{v.notes}</pre></div>}
      </div>
      {error && <p className="error">{error}</p>}
      <div className="bar"><button className="btn primary" disabled={!calc.rows.length} onClick={pdf}>Save as PDF</button><span className="note">Nothing you type here leaves this device.</span></div>
    </div>
  );
}
