export function download(data: Blob | string, name: string, type = 'text/plain') {
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  const u = ['KB', 'MB', 'GB'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return `${n.toFixed(n < 10 ? 2 : 1)} ${u[i]}`;
}

export const fmtNum = (n: number, digits = 2) =>
  Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: digits }) : '-';

export const baseName = (name: string) => name.replace(/\.[^.]+$/, '');

/** Unbiased random integer in [0, n) from the platform CSPRNG. */
export function randInt(n: number) {
  const max = Math.floor(0x100000000 / n) * n;
  const b = new Uint32Array(1);
  do crypto.getRandomValues(b); while (b[0] >= max);
  return b[0] % n;
}

/** Files handed over from the home page drop zone to the tool that opens next. */
let pending: File[] = [];
export const setPendingFiles = (f: File[]) => { pending = f; };
export const takePendingFiles = () => { const f = pending; pending = []; return f; };
