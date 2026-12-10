import { useState } from 'react';
import JSZip from 'jszip';
import FileDrop from '../../components/FileDrop';
import { download, fmtBytes } from '../../lib/util';

type Mode = 'inspect' | 'zip' | 'unzip';

const SIGS: [string, string][] = [
  ['89504e47', 'PNG image'], ['ffd8ff', 'JPEG image'], ['47494638', 'GIF image'], ['25504446', 'PDF document'],
  ['504b0304', 'ZIP archive (also DOCX, XLSX, PPTX, JAR, APK)'], ['52494646', 'RIFF container (WebP, WAV or AVI)'],
  ['1f8b', 'GZIP archive'], ['377abcaf271c', '7-Zip archive'], ['526172211a07', 'RAR archive'], ['494433', 'MP3 audio (ID3)'],
  ['4f676753', 'OGG media'], ['664c6143', 'FLAC audio'], ['1a45dfa3', 'Matroska / WebM video'], ['7f454c46', 'ELF executable'],
  ['4d5a', 'Windows executable (PE)'], ['d0cf11e0', 'Legacy Office document (OLE)'], ['424d', 'BMP image'], ['00000100', 'ICO icon'],
];

interface Info { file: File; sha: string; sig: string; dump: string }

async function inspect(file: File): Promise<Info> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const head = buf.slice(0, 256);
  const hx = [...head].map((b) => b.toString(16).padStart(2, '0'));
  const start = hx.join('');
  let sig = SIGS.find(([s]) => start.startsWith(s))?.[1];
  if (!sig && start.slice(8, 16) === '66747970') sig = 'ISO media (MP4, MOV, HEIC or AVIF)';
  if (!sig) sig = head.every((b) => b === 9 || b === 10 || b === 13 || (b >= 32 && b !== 127)) ? 'Looks like plain text' : 'Unknown binary';
  const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const rows: string[] = [];
  for (let i = 0; i < head.length; i += 16) {
    const slice = [...head.slice(i, i + 16)];
    rows.push(`${i.toString(16).padStart(6, '0')}  ${hx.slice(i, i + 16).join(' ').padEnd(47)}  ${slice.map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join('')}`);
  }
  return { file, sha, sig, dump: rows.join('\n') };
}

export default function FileTools({ mode }: { mode: Mode }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [zip, setZip] = useState<JSZip | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onFiles = async (f: File[]) => {
    setError('');
    try {
      if (mode === 'inspect') setInfo(await inspect(f[0]));
      else if (mode === 'zip') setFiles((cur) => [...cur, ...f]);
      else setZip(await JSZip.loadAsync(f[0]));
    } catch { setError(mode === 'unzip' ? 'That file is not a readable ZIP archive' : 'Could not read that file'); }
  };

  const build = async () => {
    setBusy(true);
    const z = new JSZip();
    files.forEach((f) => z.file(f.name, f));
    download(await z.generateAsync({ type: 'blob', compression: 'DEFLATE' }), 'archive.zip');
    setBusy(false);
  };

  const entries = zip ? Object.values(zip.files).filter((e) => !e.dir) : [];
  return (
    <div className="stack">
      <FileDrop multiple={mode === 'zip'} accept={mode === 'unzip' ? '.zip,application/zip' : undefined} onFiles={onFiles} />
      {error && <p className="error">{error}</p>}
      {mode === 'inspect' && info && (
        <>
          <dl className="results">
            <div><dt>Name</dt><dd>{info.file.name}</dd></div>
            <div><dt>Size</dt><dd>{fmtBytes(info.file.size)} ({info.file.size.toLocaleString()} bytes)</dd></div>
            <div><dt>Type by content</dt><dd>{info.sig}</dd></div>
            <div><dt>Type reported by system</dt><dd>{info.file.type || 'none'}</dd></div>
            <div><dt>Modified</dt><dd>{new Date(info.file.lastModified).toLocaleString()}</dd></div>
            <div><dt>SHA-256</dt><dd className="mono wrap">{info.sha}</dd></div>
          </dl>
          <pre className="out">{info.dump}</pre>
        </>
      )}
      {mode === 'zip' && files.length > 0 && (
        <>
          <ul className="files">
            {files.map((f, i) => (
              <li key={i + f.name}>
                <div><strong>{f.name}</strong><span>{fmtBytes(f.size)}</span></div>
                <button className="btn" onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}>Remove</button>
              </li>
            ))}
          </ul>
          <div><button className="btn primary" disabled={busy} onClick={build}>{busy ? 'Compressing...' : `Create ZIP (${files.length} files)`}</button></div>
        </>
      )}
      {mode === 'unzip' && zip && (
        <ul className="files">
          {entries.map((e) => (
            <li key={e.name}>
              <div><strong>{e.name}</strong><span>{e.date.toLocaleDateString()}</span></div>
              <button className="btn" onClick={async () => download(await e.async('blob'), e.name.split('/').pop() || 'file')}>Save</button>
            </li>
          ))}
          {!entries.length && <li><div><span>This archive is empty</span></div></li>}
        </ul>
      )}
    </div>
  );
}
