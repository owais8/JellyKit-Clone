import { useEffect, useRef, useState, type ReactNode } from 'react';
import { takePendingFiles } from '../lib/util';

interface Props {
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  label?: string;
  icon?: ReactNode;
  /** Pick a whole folder instead of files. */
  folder?: boolean;
  /** Skip picking up files handed over from the home page. */
  noPending?: boolean;
}

export default function FileDrop({ onFiles, accept, multiple, label, icon, noPending, folder }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const cb = useRef(onFiles);
  cb.current = onFiles;

  useEffect(() => {
    if (noPending) return;
    const f = takePendingFiles();
    if (f.length) cb.current(multiple ? f : f.slice(0, 1));
  }, [multiple, noPending]);

  const give = (list: FileList | null) => {
    const f = Array.from(list || []);
    if (f.length) onFiles(multiple ? f : f.slice(0, 1));
  };

  return (
    <div
      className={`drop${over ? ' over' : ''}`}
      role="button"
      tabIndex={0}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current?.click(); } }}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); give(e.dataTransfer.files); }}
    >
      <input ref={input} type="file" hidden accept={accept} multiple={multiple} {...(folder ? ({ webkitdirectory: '' } as object) : {})} onChange={(e) => { give(e.target.files); e.target.value = ''; }} />
      {icon}
      <strong>{label || (multiple ? 'Drop files here' : 'Drop a file here')}</strong>
      <span>or click to choose. Nothing leaves this device.</span>
    </div>
  );
}
