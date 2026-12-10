import { useState } from 'react';
import { PDFDocument } from '@cantoo/pdf-lib';
import FileDrop from '../../components/FileDrop';
import { baseName, download, fmtBytes } from '../../lib/util';

type Mode = 'protect' | 'unlock' | 'change' | 'restrict';
const PERMS = [['printing', 'Printing'], ['copying', 'Copying text and images'], ['modifying', 'Editing content'], ['annotating', 'Comments and annotations'], ['fillingForms', 'Filling in forms'], ['documentAssembly', 'Inserting, deleting and rotating pages']] as const;
const COPY: Record<Mode, { action: string; tag: string; note: string }> = {
  protect: { action: 'Protect PDF', tag: 'protected', note: 'Encrypts the file with AES-256. Anyone opening it needs the password. There is no way to recover a forgotten password.' },
  unlock: { action: 'Unlock PDF', tag: 'unlocked', note: 'Removes the password from a PDF you can already open. You must know the current password; this does not crack or guess passwords.' },
  change: { action: 'Change password', tag: 'new-password', note: 'Opens the file with the current password and re-encrypts it with the new one, using AES-256.' },
  restrict: { action: 'Apply restrictions', tag: 'restricted', note: 'The file opens without a password, and PDF readers are asked to block the actions you untick. This is a request, not real protection: some tools ignore it, and anyone can still retype or screenshot the content.' },
};
/** A random owner password, used when the person sets only an opening password. */
const randomSecret = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function openPdf(file: File, password?: string) {
  const bytes = await file.arrayBuffer();
  try { return await PDFDocument.load(bytes, password ? { password } : undefined); }
  catch (e) {
    const msg = String((e as Error).message || e);
    if (/password|encrypt|decrypt/i.test(msg)) throw new Error(password ? 'That password does not open this PDF.' : 'This PDF is password protected. Enter its current password.');
    throw new Error('This file could not be opened as a PDF.');
  }
}

export default function PdfSecure({ mode }: { mode: Mode }) {
  const copy = COPY[mode];
  const [file, setFile] = useState<File | null>(null);
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [allow, setAllow] = useState<Record<string, boolean>>({ printing: true, copying: false, modifying: false, annotating: false, fillingForms: true, documentAssembly: false });
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const needsNew = mode !== 'unlock', needsCur = mode === 'unlock' || mode === 'change';

  const run = async () => {
    setError(''); setInfo(''); setBusy(true);
    try {
      if (needsNew && !next) throw new Error(mode === 'restrict' ? 'Set an owner password. It is needed to lift the restrictions later.' : 'Enter a password.');
      if (needsNew && next !== again) throw new Error('The two passwords do not match.');
      if (needsCur && !cur) throw new Error('Enter the current password.');
      const doc = await openPdf(file!, cur || undefined);
      let bytes: Uint8Array;
      if (mode === 'unlock') {
        const clean = await PDFDocument.create();
        (await clean.copyPages(doc, doc.getPageIndices())).forEach((p) => clean.addPage(p));
        for (const [get, set] of [['getTitle', 'setTitle'], ['getAuthor', 'setAuthor'], ['getSubject', 'setSubject']] as const) { const v = doc[get](); if (v) clean[set](v); }
        bytes = await clean.save();
      } else {
        const fresh = doc.isEncrypted ? await PDFDocument.create() : doc;
        if (fresh !== doc) (await fresh.copyPages(doc, doc.getPageIndices())).forEach((p) => fresh.addPage(p));
        if (mode === 'restrict') fresh.encrypt({ ownerPassword: next, permissions: { ...allow, printing: allow.printing ? 'highResolution' : false, contentAccessibility: true } });
        else fresh.encrypt({ userPassword: next, ownerPassword: randomSecret(), permissions: { printing: 'highResolution', copying: true, modifying: true, annotating: true, fillingForms: true, contentAccessibility: true, documentAssembly: true } });
        bytes = await fresh.save();
      }
      download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${baseName(file!.name)}-${copy.tag}.pdf`);
      setInfo(`Saved ${baseName(file!.name)}-${copy.tag}.pdf (${fmtBytes(bytes.length)}). Open it once to confirm it behaves as expected before deleting the original.`);
    } catch (e) { setError((e as Error).message || 'Something went wrong'); }
    setBusy(false);
  };

  const type = show ? 'text' : 'password';
  return (
    <div className="stack">
      <FileDrop accept="application/pdf,.pdf" label="Drop a PDF here" onFiles={([f]) => { setInfo(''); if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) { setFile(f); setError(''); } else setError('That is not a PDF file'); }} />
      {file && <p className="note">{file.name} · {fmtBytes(file.size)}</p>}
      <div className="opts">
        {needsCur && <label className="grow">Current password<input type={type} value={cur} autoComplete="off" onChange={(e) => setCur(e.target.value)} /></label>}
        {needsNew && <label className="grow">{mode === 'restrict' ? 'Owner password' : mode === 'change' ? 'New password' : 'Password'}<input type={type} value={next} autoComplete="new-password" onChange={(e) => setNext(e.target.value)} /></label>}
        {needsNew && <label className="grow">Repeat it<input type={type} value={again} autoComplete="new-password" onChange={(e) => setAgain(e.target.value)} /></label>}
        <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Show</label>
      </div>
      {mode === 'restrict' && (
        <div className="opts">
          {PERMS.map(([k, label]) => <label key={k} className="check"><input type="checkbox" checked={!!allow[k]} onChange={(e) => setAllow({ ...allow, [k]: e.target.checked })} />Allow {label.charAt(0).toLowerCase() + label.slice(1)}</label>)}
        </div>
      )}
      <p className="note">{copy.note}</p>
      {error && <p className="error">{error}</p>}
      <div><button className="btn primary" disabled={!file || busy} onClick={run}>{busy ? 'Working...' : copy.action}</button></div>
      {info && <p className="note">{info}</p>}
    </div>
  );
}
