import * as yaml from 'js-yaml';
import { maker, type Tool } from '../types';
import { parseCsv, toCsv } from '../../lib/csv';

const d = maker('developer');
const dt = maker('data');

const enc = new TextEncoder();
const bytesToB64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); };
const b64ToBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '')), (c) => c.charCodeAt(0));
const utf8 = (b: Uint8Array) => new TextDecoder('utf-8', { fatal: true }).decode(b);
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const json = (s: string) => JSON.parse(s);
const indentOpt = { key: 'indent', label: 'Indent', type: 'select' as const, default: '2', choices: ['2', '4', 'Tab'] };
const ind = (o: Record<string, any>) => (o.indent === 'Tab' ? '\t' : Number(o.indent) || 2);

const sortKeys = (v: any): any =>
  Array.isArray(v) ? v.map(sortKeys)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]))
    : v;

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function rowsToObjects(rows: string[][]) {
  const [head, ...body] = rows;
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

function objectsToRows(v: any): string[][] {
  const arr = Array.isArray(v) ? v : [v];
  const keys = [...new Set(arr.flatMap((o) => (o && typeof o === 'object' ? Object.keys(o) : [])))];
  if (!keys.length) throw new Error('Expected an array of objects');
  return [keys, ...arr.map((o) => keys.map((k) => { const x = o?.[k]; return x == null ? '' : typeof x === 'object' ? JSON.stringify(x) : String(x); }))];
}

function timestamp(s: string) {
  const raw = s.trim();
  let date: Date;
  if (!raw) date = new Date();
  else if (/^-?\d+(\.\d+)?$/.test(raw)) { const n = Number(raw); date = new Date(Math.abs(n) >= 1e12 ? n : n * 1000); }
  else date = new Date(raw);
  if (isNaN(date.getTime())) throw new Error('Could not read that as a date or a Unix timestamp');
  return [
    `Unix (seconds): ${Math.floor(date.getTime() / 1000)}`,
    `Unix (milliseconds): ${date.getTime()}`,
    `ISO 8601 (UTC): ${date.toISOString()}`,
    `UTC: ${date.toUTCString()}`,
    `Local: ${date.toString()}`,
  ].join('\n');
}

function jwt(s: string) {
  const p = s.trim().split('.');
  if (p.length < 2) throw new Error('A JWT has three parts separated by dots');
  const [h, c] = [p[0], p[1]].map((x) => JSON.parse(utf8(b64ToBytes(x))));
  const when = (k: string) => (typeof c[k] === 'number' ? `\n${k}: ${new Date(c[k] * 1000).toISOString()}` : '');
  const expired = typeof c.exp === 'number' ? `\nStatus: ${c.exp * 1000 < Date.now() ? 'EXPIRED' : 'not expired'}` : '';
  return `Header\n${JSON.stringify(h, null, 2)}\n\nPayload\n${JSON.stringify(c, null, 2)}\n${when('iat')}${when('nbf')}${when('exp')}${expired}\n\nSignature is not verified here.`;
}

export const developerTools: Tool[] = [
  d('json-formatter', 'JSON Formatter', 'Format and validate JSON', (s, o) => JSON.stringify(json(s), null, ind(o)), { options: [indentOpt], keywords: ['pretty', 'beautify', 'validate'] }),
  d('json-minifier', 'JSON Minifier', 'Strip whitespace from JSON', (s) => JSON.stringify(json(s))),
  d('json-sort-keys', 'JSON Sort Keys', 'Sort object keys alphabetically at every level', (s, o) => JSON.stringify(sortKeys(json(s)), null, ind(o)), { options: [indentOpt] }),
  d('json-escape', 'JSON String Escape', 'Escape text for use inside a JSON string', (s) => JSON.stringify(s)),
  d('json-unescape', 'JSON String Unescape', 'Turn an escaped JSON string back into text', (s) => {
    const v = json(s.trim().startsWith('"') ? s : `"${s}"`);
    if (typeof v !== 'string') throw new Error('Input is not a JSON string');
    return v;
  }),
  d('yaml-to-json', 'YAML to JSON', 'Convert YAML into JSON', (s, o) => JSON.stringify(yaml.load(s), null, ind(o)), { options: [indentOpt] }),
  d('json-to-yaml', 'JSON to YAML', 'Convert JSON into YAML', (s) => yaml.dump(json(s))),
  d('yaml-formatter', 'YAML Formatter', 'Validate and re-format YAML', (s) => yaml.dump(yaml.load(s))),
  d('base64-encode', 'Base64 Encoder', 'Encode text as Base64 (UTF-8)', (s, o) => {
    const b = bytesToB64(enc.encode(s));
    return o.urlSafe ? b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b;
  }, { options: [{ key: 'urlSafe', label: 'URL-safe', type: 'boolean', default: false }] }),
  d('base64-decode', 'Base64 Decoder', 'Decode Base64 or Base64URL back to text', (s) => utf8(b64ToBytes(s))),
  d('url-encode', 'URL Encoder', 'Percent-encode text', (s) => encodeURIComponent(s)),
  d('url-decode', 'URL Decoder', 'Decode percent-encoded text', (s) => decodeURIComponent(s.replace(/\+/g, ' '))),
  d('query-string-parser', 'Query String Parser', 'Break a URL into its parts and parameters', (s) => {
    const raw = s.trim();
    let search = raw, head = '';
    try { const u = new URL(raw); search = u.search; head = `Protocol: ${u.protocol}\nHost: ${u.host}\nPath: ${u.pathname}\nHash: ${u.hash || '(none)'}\n\n`; } catch { /* treat as bare query string */ }
    const p = [...new URLSearchParams(search.replace(/^[^?]*\?/, ''))];
    return head + (p.length ? p.map(([k, v]) => `${k} = ${v}`).join('\n') : 'No parameters found');
  }),
  d('html-encode', 'HTML Encoder', 'Make text safe to paste into HTML source', (s) =>
    s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))),
  d('html-decode', 'HTML Decoder', 'Turn HTML entities back into characters', (s) =>
    s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
      e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()] ?? m)),
  d('hex-encode', 'Text to Hex', 'Encode text as hexadecimal bytes', (s) => hex(enc.encode(s))),
  d('hex-decode', 'Hex to Text', 'Decode hexadecimal bytes to text', (s) => {
    const h = s.replace(/0x|[\s,:]/gi, '');
    if (!/^([0-9a-f]{2})*$/i.test(h)) throw new Error('Expected an even number of hex digits');
    return utf8(Uint8Array.from(h.match(/../g) || [], (x) => parseInt(x, 16)));
  }),
  d('hash-generator', 'Hash Generator', 'SHA-1, SHA-256, SHA-384 and SHA-512 of text', async (s, o) =>
    hex(new Uint8Array(await crypto.subtle.digest(o.algorithm, enc.encode(s)))), {
    options: [{ key: 'algorithm', label: 'Algorithm', type: 'select', default: 'SHA-256', choices: ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] }],
    keywords: ['sha', 'checksum', 'digest'],
  }),
  d('jwt-decoder', 'JWT Decoder', 'Read the header and claims of a JSON Web Token', jwt, { placeholder: 'eyJhbGciOi...' }),
  d('uuid-generator', 'UUID Generator', 'Random version 4 UUIDs', (_, o) =>
    Array.from({ length: Math.min(Number(o.count) || 1, 1000) }, () => crypto.randomUUID()).join('\n'), {
    input: false, options: [{ key: 'count', label: 'How many', type: 'number', default: 5, min: 1, max: 1000 }], keywords: ['guid'],
  }),
  d('timestamp-converter', 'Timestamp Converter', 'Unix time to dates and back. Leave empty for now', timestamp, { placeholder: '1765324800 or 2026-12-10T00:00:00Z', keywords: ['unix', 'epoch'] }),
  d('number-base-converter', 'Number Base Converter', 'Binary, octal, decimal and hexadecimal', (s, o) => {
    const base = ({ Binary: 2, Octal: 8, Decimal: 10, Hex: 16 } as Record<string, number>)[o.from];
    const digits = '0123456789abcdef'.slice(0, base);
    const raw = s.trim().toLowerCase().replace(/^0[xbo]/, '').replace(/[_\s]/g, '');
    if (!raw || [...raw].some((c) => !digits.includes(c))) throw new Error(`Not a valid ${o.from.toLowerCase()} whole number`);
    const n = [...raw].reduce((a, c) => a * BigInt(base) + BigInt(digits.indexOf(c)), 0n);
    return `Binary: ${n.toString(2)}\nOctal: ${n.toString(8)}\nDecimal: ${n.toString(10)}\nHex: ${n.toString(16).toUpperCase()}`;
  }, { options: [{ key: 'from', label: 'Input is', type: 'select', default: 'Decimal', choices: ['Binary', 'Octal', 'Decimal', 'Hex'] }] }),
  d('sql-minifier', 'SQL Minifier', 'Collapse SQL onto one line and drop comments', (s) =>
    s.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim()),
  d('css-minifier', 'CSS Minifier', 'Remove comments and whitespace from CSS', (s) =>
    s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{}:;,>])\s*/g, '$1').replace(/;}/g, '}').trim()),
  d('unicode-escape', 'Unicode Escape', 'Escape non-ASCII characters as \\u sequences', (s) =>
    s.replace(/[^\x00-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))),
];

export const dataTools: Tool[] = [
  dt('csv-to-json', 'CSV to JSON', 'First row becomes the keys', (s) => JSON.stringify(rowsToObjects(parseCsv(s)), null, 2)),
  dt('json-to-csv', 'JSON to CSV', 'Turn an array of objects into CSV', (s) => toCsv(objectsToRows(json(s)))),
  dt('csv-to-tsv', 'CSV to TSV', 'Switch commas for tabs, quoting handled', (s) => toCsv(parseCsv(s), '\t')),
  dt('tsv-to-csv', 'TSV to CSV', 'Switch tabs for commas, quoting handled', (s) => toCsv(parseCsv(s, '\t'))),
  dt('csv-to-markdown', 'CSV to Markdown Table', 'Make a Markdown table from CSV', (s) => {
    const [head, ...body] = parseCsv(s);
    if (!head) return '';
    const row = (r: string[]) => `| ${head.map((_, i) => (r[i] ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ')} |`;
    return [row(head), `| ${head.map(() => '---').join(' | ')} |`, ...body.map(row)].join('\n');
  }),
  dt('duplicate-row-remover', 'Duplicate Row Remover', 'Drop exact duplicate rows from CSV', (s) => {
    const seen = new Set<string>();
    return toCsv(parseCsv(s).filter((r) => { const k = JSON.stringify(r); return seen.has(k) ? false : (seen.add(k), true); }));
  }),
  dt('csv-column-extractor', 'CSV Column Extractor', 'Keep only the columns you name', (s, o) => {
    const rows = parseCsv(s);
    const want = String(o.columns).split(',').map((c) => c.trim()).filter(Boolean);
    const idx = want.map((c) => { const i = rows[0]?.indexOf(c) ?? -1; if (i < 0) throw new Error(`No column named "${c}"`); return i; });
    return idx.length ? toCsv(rows.map((r) => idx.map((i) => r[i] ?? ''))) : 'Name one or more columns, separated by commas';
  }, { options: [{ key: 'columns', label: 'Columns (comma separated)', type: 'text', default: '' }] }),
  dt('csv-summary', 'CSV Summary', 'Row count, columns, empty cells and numeric ranges', (s) => {
    const [head, ...body] = parseCsv(s);
    if (!head) return '';
    return [`Rows: ${body.length}`, `Columns: ${head.length}`, '', ...head.map((h, i) => {
      const col = body.map((r) => r[i] ?? '');
      const filled = col.filter((v) => v.trim() !== '');
      const nums = filled.map(Number).filter((n) => !isNaN(n));
      const numeric = filled.length > 0 && nums.length === filled.length;
      const range = numeric ? `, min ${Math.min(...nums)}, max ${Math.max(...nums)}, mean ${(nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2)}` : '';
      return `${h}: ${numeric ? 'number' : 'text'}, ${col.length - filled.length} empty, ${new Set(filled).size} distinct${range}`;
    })].join('\n');
  }),
];
