import { maker, type Tool } from '../types';
import { bool, num, sel, text } from '../opt';
import { parseCsv } from '../../lib/csv';
import { randInt } from '../../lib/util';

const d = maker('developer');
const s = maker('security');
const enc = new TextEncoder();
const lines = (x: string) => x.split(/\r?\n/);
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const DIR = (a: string, b: string) => sel('dir', 'Direction', [a, b]);
const fwd = (o: Record<string, any>) => o.dir === undefined || String(o.dir).startsWith('Text') || String(o.dir).startsWith('Encode');

/* ---------- XML, HTML, CSS, SQL formatting ---------- */
const xesc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function xmlParse(src: string) {
  const doc = new DOMParser().parseFromString(src, 'application/xml');
  const err = doc.querySelector('parsererror');
  if (err) throw new Error((err.textContent || 'Invalid XML').split('\n').filter(Boolean).slice(0, 2).join(' '));
  return doc;
}
function xmlFmt(n: Node, depth: number): string {
  const p = '  '.repeat(depth);
  if (n.nodeType === 3) { const t = n.textContent!.trim(); return t ? `${p}${xesc(t)}\n` : ''; }
  if (n.nodeType === 8) return `${p}<!--${n.textContent}-->\n`;
  if (n.nodeType === 4) return `${p}<![CDATA[${n.textContent}]]>\n`;
  if (n.nodeType !== 1) return '';
  const el = n as Element;
  const attrs = [...el.attributes].map((a) => ` ${a.name}="${xesc(a.value).replace(/"/g, '&quot;')}"`).join('');
  const kids = [...el.childNodes].filter((k) => k.nodeType !== 3 || k.textContent!.trim());
  if (!kids.length) return `${p}<${el.tagName}${attrs}/>\n`;
  if (kids.length === 1 && kids[0].nodeType === 3) return `${p}<${el.tagName}${attrs}>${xesc(kids[0].textContent!.trim())}</${el.tagName}>\n`;
  return `${p}<${el.tagName}${attrs}>\n${kids.map((k) => xmlFmt(k, depth + 1)).join('')}${p}</${el.tagName}>\n`;
}
function htmlFmt(src: string) {
  const VOID = /^<(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr|!doctype|!--)/i;
  let depth = 0;
  return src.replace(/>\s+</g, '><').split(/(<[^>]+>)/).filter((t) => t.trim()).map((t) => {
    if (/^<\//.test(t)) depth = Math.max(0, depth - 1);
    const line = '  '.repeat(depth) + t.trim();
    if (/^<[^/!]/.test(t) && !VOID.test(t) && !/\/>$/.test(t)) depth++;
    return line;
  }).join('\n');
}
function cssFmt(src: string) {
  const min = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{};])\s*/g, '$1').trim();
  let depth = 0, out = '';
  const ind = () => '  '.repeat(depth);
  for (const ch of min) {
    if (ch === '{') { depth++; out += ' {\n' + ind(); }
    else if (ch === '}') {
      out = out.replace(/ +$/, '');
      if (!out.endsWith('\n')) out += ';\n';
      depth = Math.max(0, depth - 1);
      out += ind() + '}\n' + (depth ? ind() : '\n');
    } else if (ch === ';') out += ';\n' + ind();
    else out += ch;
  }
  return out.replace(/^(\s+[\w-]+):(?=\S)/gm, '$1: ').trim();
}
const SQL_BREAK = /\s+(group by|order by|inner join|left join|right join|full join|cross join|union all|insert into|delete from|select|from|where|having|limit|offset|join|union|values|update|set)\b/gi;
const sqlFmt = (src: string) =>
  (' ' + src.replace(/\s+/g, ' ').trim()).replace(SQL_BREAK, (_, k: string) => '\n' + k.toUpperCase()).replace(/\s+(and|or)\b/gi, (_, k: string) => '\n  ' + k.toUpperCase()).replace(/\s+on\b/gi, ' ON').trim();

/* ---------- reference tables ---------- */
const HTTP: [number, string, string][] = [
  [100, 'Continue', 'Keep sending the request body'], [101, 'Switching Protocols', 'Protocol upgrade accepted, e.g. WebSocket'],
  [200, 'OK', 'Request succeeded'], [201, 'Created', 'A new resource was created'], [202, 'Accepted', 'Accepted for later processing'], [204, 'No Content', 'Succeeded with no body'], [206, 'Partial Content', 'Range request fulfilled'],
  [301, 'Moved Permanently', 'Use the new URL from now on'], [302, 'Found', 'Temporary redirect, method may change'], [303, 'See Other', 'Fetch the result with GET'], [304, 'Not Modified', 'Cached copy is still valid'], [307, 'Temporary Redirect', 'Temporary redirect, method kept'], [308, 'Permanent Redirect', 'Permanent redirect, method kept'],
  [400, 'Bad Request', 'Malformed request'], [401, 'Unauthorized', 'Authentication required or failed'], [403, 'Forbidden', 'Authenticated but not allowed'], [404, 'Not Found', 'No such resource'], [405, 'Method Not Allowed', 'Method not supported here'], [406, 'Not Acceptable', 'No representation matches Accept headers'], [408, 'Request Timeout', 'Client took too long'], [409, 'Conflict', 'Conflicts with current state'], [410, 'Gone', 'Removed permanently'], [411, 'Length Required', 'Content-Length missing'], [412, 'Precondition Failed', 'If-* header condition failed'], [413, 'Content Too Large', 'Body exceeds the limit'], [414, 'URI Too Long', 'URL exceeds the limit'], [415, 'Unsupported Media Type', 'Body format not supported'], [416, 'Range Not Satisfiable', 'Requested range is outside the file'], [418, "I'm a teapot", 'April Fools joke from RFC 2324'], [422, 'Unprocessable Content', 'Well-formed but semantically invalid'], [425, 'Too Early', 'Risk of replay'], [426, 'Upgrade Required', 'Switch protocol first'], [428, 'Precondition Required', 'Conditional request required'], [429, 'Too Many Requests', 'Rate limited'], [431, 'Request Header Fields Too Large', 'Headers exceed the limit'], [451, 'Unavailable For Legal Reasons', 'Blocked for legal reasons'],
  [500, 'Internal Server Error', 'Unhandled server failure'], [501, 'Not Implemented', 'Server lacks this feature'], [502, 'Bad Gateway', 'Upstream returned an invalid response'], [503, 'Service Unavailable', 'Overloaded or down for maintenance'], [504, 'Gateway Timeout', 'Upstream did not answer in time'], [505, 'HTTP Version Not Supported', 'Protocol version not supported'],
];
const MIME: [string, string][] = [
  ['html', 'text/html'], ['css', 'text/css'], ['js', 'text/javascript'], ['mjs', 'text/javascript'], ['json', 'application/json'], ['xml', 'application/xml'], ['txt', 'text/plain'], ['csv', 'text/csv'], ['md', 'text/markdown'], ['yaml', 'application/yaml'],
  ['png', 'image/png'], ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'], ['gif', 'image/gif'], ['webp', 'image/webp'], ['avif', 'image/avif'], ['svg', 'image/svg+xml'], ['ico', 'image/x-icon'], ['bmp', 'image/bmp'], ['tiff', 'image/tiff'], ['heic', 'image/heic'],
  ['mp3', 'audio/mpeg'], ['wav', 'audio/wav'], ['ogg', 'audio/ogg'], ['flac', 'audio/flac'], ['m4a', 'audio/mp4'], ['aac', 'audio/aac'], ['mp4', 'video/mp4'], ['webm', 'video/webm'], ['mov', 'video/quicktime'], ['mkv', 'video/x-matroska'], ['avi', 'video/x-msvideo'],
  ['pdf', 'application/pdf'], ['zip', 'application/zip'], ['gz', 'application/gzip'], ['tar', 'application/x-tar'], ['7z', 'application/x-7z-compressed'], ['rar', 'application/vnd.rar'], ['wasm', 'application/wasm'],
  ['doc', 'application/msword'], ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], ['xls', 'application/vnd.ms-excel'], ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], ['ppt', 'application/vnd.ms-powerpoint'], ['pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  ['woff', 'font/woff'], ['woff2', 'font/woff2'], ['ttf', 'font/ttf'], ['otf', 'font/otf'], ['epub', 'application/epub+zip'], ['ics', 'text/calendar'], ['bin', 'application/octet-stream'],
];
const MORSE: Record<string, string> = { a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....', i: '..', j: '.---', k: '-.-', l: '.-..', m: '--', n: '-.', o: '---', p: '.--.', q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-', y: '-.--', z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--', '/': '-..-.', '@': '.--.-.', '-': '-....-', ':': '---...', "'": '.----.', '=': '-...-', '+': '.-.-.' };
const UNMORSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
const IGNORE: Record<string, string> = {
  Node: 'node_modules/\ndist/\nbuild/\n.env\n.env.*\nnpm-debug.log*\ncoverage/\n.cache/',
  Python: '__pycache__/\n*.py[cod]\n.venv/\nvenv/\n*.egg-info/\n.pytest_cache/\n.mypy_cache/',
  Java: '*.class\n*.jar\ntarget/\n.gradle/\nbuild/', Go: 'bin/\n*.exe\n*.test\n*.out\nvendor/', Rust: 'target/\n**/*.rs.bk',
  macOS: '.DS_Store\n.AppleDouble\n._*', Windows: 'Thumbs.db\nDesktop.ini\n$RECYCLE.BIN/', 'VS Code': '.vscode/*\n!.vscode/settings.json\n!.vscode/extensions.json', JetBrains: '.idea/\n*.iml',
};

/* ---------- base32 / TOTP / JWT ---------- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32enc(b: Uint8Array) {
  let bits = '', out = '';
  b.forEach((x) => { bits += x.toString(2).padStart(8, '0'); });
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return out + '='.repeat((8 - (out.length % 8)) % 8);
}
function b32dec(str: string) {
  const clean = str.toUpperCase().replace(/[\s=-]/g, '');
  if (!clean || /[^A-Z2-7]/.test(clean)) throw new Error('Not valid Base32 (letters A-Z and digits 2-7)');
  const bits = [...clean].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Uint8Array.from(bits.match(/.{8}/g) || [], (x) => parseInt(x, 2));
}
const hmac = async (hash: string, key: Uint8Array, msg: Uint8Array) =>
  new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash }, false, ['sign']), msg as BufferSource));

/* ---------- IPv4 ---------- */
const ipToInt = (x: string) => {
  const p = x.trim().split('.');
  if (p.length !== 4 || p.some((y) => !/^\d+$/.test(y) || +y > 255)) throw new Error(`"${x.trim()}" is not an IPv4 address`);
  return p.reduce((a, y) => a * 256 + +y, 0);
};
const intToIp = (n: number) => [24, 16, 8, 0].map((b) => Math.floor(n / 2 ** b) % 256).join('.');
function cidr(x: string) {
  const [ip, p] = x.trim().split('/');
  const prefix = p === undefined ? 32 : +p;
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) throw new Error('Prefix must be between 0 and 32');
  const size = 2 ** (32 - prefix);
  return { ip: ipToInt(ip), net: Math.floor(ipToInt(ip) / size) * size, size, prefix };
}

/* ---------- cron ---------- */
function cronField(f: string, min: number, max: number) {
  const set = new Set<number>();
  for (const part of f.split(',')) {
    const m = part.match(/^(?:(\*)|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/);
    if (!m) throw new Error(`Cannot read "${part}"`);
    const lo = m[1] ? min : +m[2];
    const hi = m[1] ? max : m[3] ? +m[3] : m[4] ? max : lo;
    const step = +m[4] || 1;
    if (lo < min || hi > max || lo > hi) throw new Error(`"${part}" is outside ${min}-${max}`);
    for (let i = lo; i <= hi; i += step) set.add(i);
  }
  return set;
}
function cron(expr: string) {
  const f = expr.trim().split(/\s+/);
  if (f.length !== 5) throw new Error('Expected 5 fields: minute hour day-of-month month day-of-week');
  const [mi, ho, dom, mo] = [cronField(f[0], 0, 59), cronField(f[1], 0, 23), cronField(f[2], 1, 31), cronField(f[3], 1, 12)];
  const dow = new Set([...cronField(f[4], 0, 7)].map((x) => x % 7));
  const t = new Date();
  t.setSeconds(0, 0);
  const next: string[] = [];
  for (let i = 0; i < 530000 && next.length < 5; i++) {
    t.setMinutes(t.getMinutes() + 1);
    const dayOk = f[2] === '*' ? dow.has(t.getDay()) : f[4] === '*' ? dom.has(t.getDate()) : dom.has(t.getDate()) || dow.has(t.getDay());
    if (mo.has(t.getMonth() + 1) && dayOk && ho.has(t.getHours()) && mi.has(t.getMinutes())) next.push(t.toLocaleString());
  }
  const show = (set: Set<number>, all: number) => (set.size === all ? 'every' : [...set].sort((a, b) => a - b).join(', '));
  return [`Minute: ${show(mi, 60)}`, `Hour: ${show(ho, 24)}`, `Day of month: ${show(dom, 31)}`, `Month: ${show(mo, 12)}`, `Day of week (0 = Sunday): ${show(dow, 7)}`, '', 'Next runs (local time):', ...(next.length ? next : ['None in the next year'])].join('\n');
}

/* ---------- JSON helpers ---------- */
function flatten(v: any, prefix = '', out: Record<string, any> = {}) {
  if (v && typeof v === 'object' && Object.keys(v).length) for (const [k, x] of Object.entries(v)) flatten(x, prefix ? `${prefix}.${k}` : k, out);
  else out[prefix] = v;
  return out;
}
function unflatten(o: Record<string, any>) {
  const root: any = {};
  for (const [path, val] of Object.entries(o)) {
    const ks = path.split('.');
    let cur = root;
    ks.forEach((k, i) => { if (i === ks.length - 1) cur[k] = val; else cur = cur[k] ??= {}; });
  }
  const fix = (v: any): any => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    const ks = Object.keys(v);
    return ks.length && ks.every((k, i) => k === String(i)) ? ks.map((k) => fix(v[k])) : Object.fromEntries(ks.map((k) => [k, fix(v[k])]));
  };
  return fix(root);
}
function tsType(v: any, depth: number): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) {
    if (!v.length) return 'unknown[]';
    const ts = [...new Set(v.map((x) => tsType(x, depth)))];
    return ts.length === 1 ? `${ts[0]}[]` : `(${ts.join(' | ')})[]`;
  }
  if (typeof v === 'object') {
    const keys = Object.keys(v);
    if (!keys.length) return 'Record<string, unknown>';
    const pad = '  '.repeat(depth + 1);
    return `{\n${keys.map((k) => `${pad}${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${tsType(v[k], depth + 1)};`).join('\n')}\n${'  '.repeat(depth)}}`;
  }
  return typeof v;
}
function schema(v: any): any {
  if (v === null) return { type: 'null' };
  if (Array.isArray(v)) return { type: 'array', items: v.length ? schema(v[0]) : {} };
  if (typeof v === 'object') return { type: 'object', properties: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, schema(x)])), required: Object.keys(v) };
  if (typeof v === 'number') return { type: Number.isInteger(v) ? 'integer' : 'number' };
  return { type: typeof v };
}
const depthOf = (v: any): number => (v && typeof v === 'object' ? 1 + Math.max(0, ...Object.values(v).map(depthOf)) : 0);
const sqlVal = (v: any) => (v === '' || v == null ? 'NULL' : typeof v === 'number' || typeof v === 'boolean' || /^-?\d+(\.\d+)?$/.test(v) ? String(v) : `'${String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/'/g, "''")}'`);
const inserts = (table: string, cols: string[], rows: any[][]) => rows.map((r) => `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${r.map(sqlVal).join(', ')});`).join('\n');

/* ---------- HTTP request snippets ---------- */
const reqOpts = [sel('method', 'Method', ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']), text('url', 'URL', 'https://api.example.com/items'), text('headers', 'Headers (Name: value; ...)', 'Content-Type: application/json')];
function request(kind: string, body: string, o: Record<string, any>) {
  const heads = String(o.headers).split(';').map((h) => h.split(/:(.*)/).map((x) => x?.trim())).filter((h) => h[0] && h[1]) as string[][];
  const has = body.trim() && o.method !== 'GET';
  const q = (x: string) => `'${x.replace(/'/g, "'\\''")}'`;
  const hObj = `{ ${heads.map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')} }`;
  if (kind === 'curl') return [`curl -X ${o.method} ${q(o.url)}`, ...heads.map(([k, v]) => `  -H ${q(`${k}: ${v}`)}`), ...(has ? [`  -d ${q(body.trim())}`] : [])].join(' \\\n');
  if (kind === 'httpie') return [`http ${o.method} ${q(o.url)}`, ...heads.map(([k, v]) => q(`${k}:${v}`)), ...(has ? [`--raw ${q(body.trim())}`] : [])].join(' ');
  if (kind === 'axios') return `const { data } = await axios({\n  method: '${String(o.method).toLowerCase()}',\n  url: ${JSON.stringify(o.url)},\n  headers: ${hObj},${has ? `\n  data: ${body.trim()},` : ''}\n});`;
  return `const res = await fetch(${JSON.stringify(o.url)}, {\n  method: '${o.method}',\n  headers: ${hObj},${has ? `\n  body: JSON.stringify(${body.trim()}),` : ''}\n});\nconst data = await res.json();`;
}

const TRACK = /^(utm_\w+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|mc_eid|mc_cid|igshid|igsh|yclid|_ga|_gl|ref_src|ref_url|si|spm|trk|vero_id|oly_enc_id|oly_anon_id|s_cid)$/i;
const NAMES = ['Ada Okafor', 'Lin Chen', 'Mateo Rossi', 'Sara Khan', 'Noah Berg', 'Yuki Tanaka', 'Omar Haddad', 'Elena Petrova', 'Kofi Mensah', 'Priya Nair', 'Lucas Silva', 'Hana Novak'];
const CITIES = ['Lagos', 'Oslo', 'Rome', 'Karachi', 'Berlin', 'Osaka', 'Amman', 'Sofia', 'Accra', 'Kochi', 'Porto', 'Prague'];
const semver = (v: string) => {
  const m = v.trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/);
  if (!m) throw new Error('Not a semantic version. Expected something like 1.4.2 or 2.0.0-beta.1');
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] || '', build: m[5] || '' };
};

export const developerTools2: Tool[] = [
  d('xml-formatter', 'XML Formatter', 'Validate and indent XML', (x) => xmlFmt(xmlParse(x).documentElement, 0).trim()),
  d('xml-validator', 'XML Validator', 'Report whether XML parses, and where it fails', (x) => { const doc = xmlParse(x); return `Well-formed XML\nRoot element: <${doc.documentElement.tagName}>\nElements: ${doc.getElementsByTagName('*').length}`; }),
  d('html-formatter', 'HTML Formatter', 'Indent HTML one tag per line', htmlFmt),
  d('html-minifier', 'HTML Minifier', 'Remove comments and whitespace between tags', (x) => x.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim()),
  d('css-formatter', 'CSS Formatter', 'Indent CSS rules and declarations', cssFmt),
  d('sql-formatter', 'SQL Formatter', 'Uppercase keywords and break clauses onto lines', sqlFmt),
  d('cron-helper', 'Cron Helper', 'Explain a cron expression and list its next runs', cron, { placeholder: '*/15 9-17 * * 1-5' }),
  d('http-status', 'HTTP Status Codes', 'Look up any status code or search by words', (x) => {
    const q = x.trim().toLowerCase();
    const hit = HTTP.filter(([c, n, t]) => !q || String(c).startsWith(q) || n.toLowerCase().includes(q) || t.toLowerCase().includes(q));
    return hit.length ? hit.map(([c, n, t]) => `${c} ${n}: ${t}`).join('\n') : 'No status code matches';
  }, { placeholder: 'Type a code or a word, or leave empty for all' }),
  d('mime-lookup', 'MIME Type Lookup', 'Look up the content type that goes with a file extension', (x) => {
    const q = x.trim().toLowerCase().replace(/^\./, '');
    const hit = MIME.filter(([e, m]) => !q || e === q || m.includes(q) || e.includes(q));
    return hit.length ? hit.map(([e, m]) => `.${e}\t${m}`).join('\n') : 'No match in the built-in table';
  }, { placeholder: 'png, pdf, image/... or leave empty for all' }),
  d('user-agent', 'User Agent Parser', 'Browser, engine and OS from a user agent string', (x) => {
    const ua = x.trim() || navigator.userAgent;
    const pick = (re: RegExp) => ua.match(re)?.[1];
    const browser = /Edg\//.test(ua) ? `Edge ${pick(/Edg\/([\d.]+)/)}` : /OPR\//.test(ua) ? `Opera ${pick(/OPR\/([\d.]+)/)}` : /Firefox\//.test(ua) ? `Firefox ${pick(/Firefox\/([\d.]+)/)}` : /Chrome\//.test(ua) ? `Chrome ${pick(/Chrome\/([\d.]+)/)}` : /Safari\//.test(ua) ? `Safari ${pick(/Version\/([\d.]+)/) || ''}` : 'Unknown';
    const os = /Windows NT/.test(ua) ? `Windows (NT ${pick(/Windows NT ([\d.]+)/)})` : /Android/.test(ua) ? `Android ${pick(/Android ([\d.]+)/) || ''}` : /iPhone|iPad/.test(ua) ? `iOS ${(pick(/OS ([\d_]+)/) || '').replace(/_/g, '.')}` : /Mac OS X/.test(ua) ? `macOS ${(pick(/Mac OS X ([\d_.]+)/) || '').replace(/_/g, '.')}` : /Linux/.test(ua) ? 'Linux' : 'Unknown';
    const engine = /Gecko\/\d/.test(ua) ? 'Gecko' : /AppleWebKit/.test(ua) ? (/Chrome\//.test(ua) ? 'Blink' : 'WebKit') : 'Unknown';
    return `User agent: ${ua}\n\nBrowser: ${browser}\nEngine: ${engine}\nOS: ${os}\nDevice: ${/Mobi|Android|iPhone/.test(ua) ? 'Mobile' : /iPad|Tablet/.test(ua) ? 'Tablet' : 'Desktop'}`;
  }, { placeholder: 'Paste a user agent, or leave empty to read this browser' }),
  d('ascii-converter', 'ASCII Converter', 'Text to character codes and back', (x, o) =>
    fwd(o) ? [...x].map((c) => c.codePointAt(0)).join(' ') : String.fromCodePoint(...(x.match(/\d+/g) || []).map(Number)), { options: [DIR('Text to codes', 'Codes to text')] }),
  d('octal-converter', 'Octal Converter', 'Text to octal bytes and back', (x, o) =>
    fwd(o) ? [...enc.encode(x)].map((b) => b.toString(8).padStart(3, '0')).join(' ') : new TextDecoder().decode(Uint8Array.from(x.match(/[0-7]+/g) || [], (v) => parseInt(v, 8))), { options: [DIR('Text to octal', 'Octal to text')] }),
  d('code-point-converter', 'Code Point Converter', 'Text to U+ code points and back', (x, o) =>
    fwd(o) ? [...x].map((c) => 'U+' + c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')).join(' ') : String.fromCodePoint(...(x.match(/[0-9a-f]{2,6}/gi) || []).map((h) => parseInt(h, 16))), { options: [DIR('Text to code points', 'Code points to text')] }),
  d('unicode-unescape', 'Unicode Unescape', 'Turn \\u sequences back into characters', (x) =>
    x.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})/gi, (_, a, b) => String.fromCodePoint(parseInt(a || b, 16)))),
  d('unicode-inspector', 'Unicode Inspector', 'Code point, UTF-8 bytes and decimal for each character', (x) =>
    [...x].slice(0, 2000).map((c) => `${/\s/.test(c) ? JSON.stringify(c) : c}\tU+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}\t${c.codePointAt(0)}\t${[...enc.encode(c)].map((b) => b.toString(16).padStart(2, '0')).join(' ')}`).join('\n')),
  d('base32-encoder', 'Base32 Encoder / Decoder', 'RFC 4648 Base32 both ways', (x, o) => (fwd(o) ? b32enc(enc.encode(x)) : new TextDecoder().decode(b32dec(x))), { options: [DIR('Encode', 'Decode')] }),
  d('morse-code', 'Morse Code', 'Text to Morse and back', (x, o) =>
    fwd(o) ? x.toLowerCase().split(/\s+/).map((w) => [...w].map((c) => MORSE[c] || '').filter(Boolean).join(' ')).join(' / ')
      : x.trim().split(/\s*\/\s*/).map((w) => w.split(/\s+/).map((c) => UNMORSE[c] || '?').join('')).join(' '), { options: [DIR('Text to Morse', 'Morse to text')] }),
  d('whitespace-visualizer', 'Whitespace Visualizer', 'Show spaces, tabs and line endings as symbols', (x) =>
    x.replace(/\r/g, '␍').replace(/ /g, '·').replace(/\t/g, '→').replace(/ /g, '⍽').replace(/​/g, '∅').replace(/\n/g, '¶\n')),
  d('ascii-table', 'ASCII Table', 'Printable ASCII with decimal, hex and binary', (x) => {
    const q = x.trim();
    return Array.from({ length: 95 }, (_, i) => i + 32).filter((n) => !q || String.fromCharCode(n) === q || String(n) === q || n.toString(16) === q.toLowerCase())
      .map((n) => `${n}\t0x${n.toString(16).toUpperCase()}\t${n.toString(2).padStart(8, '0')}\t${n === 32 ? 'space' : String.fromCharCode(n)}`).join('\n') || 'No match';
  }, { placeholder: 'Type a character or code, or leave empty for all' }),
  d('json-validator', 'JSON Validator', 'Check JSON and report its shape', (x) => {
    const v = JSON.parse(x);
    const kind = v === null ? 'null' : Array.isArray(v) ? `array of ${v.length}` : typeof v === 'object' ? `object with ${Object.keys(v).length} keys` : typeof v;
    return `Valid JSON\nTop level: ${kind}\nNesting depth: ${depthOf(v)}\nSize: ${enc.encode(x).length} bytes (${enc.encode(JSON.stringify(v)).length} minified)`;
  }),
  d('json-flatten', 'JSON Flatten', 'Collapse nested JSON into dot-path keys', (x) => JSON.stringify(flatten(JSON.parse(x)), null, 2)),
  d('json-unflatten', 'JSON Unflatten', 'Rebuild nested JSON from dot-path keys', (x) => JSON.stringify(unflatten(JSON.parse(x)), null, 2)),
  d('json-path', 'JSON Path', 'Pull values out of JSON with a path like items[*].name', (x, o) => {
    let cur: any[] = [JSON.parse(x)];
    for (const t of String(o.path).replace(/^\$\.?/, '').match(/[^.[\]]+/g) || []) {
      const key = t.replace(/^['"]|['"]$/g, '');
      cur = cur.flatMap((c) => (c == null || typeof c !== 'object' ? [] : key === '*' ? Object.values(c) : c[key] !== undefined ? [c[key]] : []));
    }
    return cur.length ? JSON.stringify(cur.length === 1 ? cur[0] : cur, null, 2) : 'No match for that path';
  }, { options: [text('path', 'Path', '$')] }),
  d('json-to-typescript', 'JSON to TypeScript', 'Generate a TypeScript type from sample JSON', (x, o) => {
    const v = JSON.parse(x), name = String(o.name).replace(/\W/g, '') || 'Root';
    return v && typeof v === 'object' && !Array.isArray(v) ? `export interface ${name} ${tsType(v, 0)}` : `export type ${name} = ${tsType(v, 0)};`;
  }, { options: [text('name', 'Type name', 'Root')] }),
  d('json-schema', 'JSON Schema Generator', 'Draft a JSON Schema from sample JSON', (x) => JSON.stringify({ $schema: 'https://json-schema.org/draft/2020-12/schema', ...schema(JSON.parse(x)) }, null, 2)),
  d('url-cleaner', 'URL Cleaner', 'Strip tracking parameters such as utm_ and fbclid', (x) => lines(x).map((l) => {
    try { const u = new URL(l.trim()); [...u.searchParams.keys()].forEach((k) => TRACK.test(k) && u.searchParams.delete(k)); return u.toString(); } catch { return l; }
  }).join('\n'), { keywords: ['utm cleaner', 'tracking'] }),
  d('utm-builder', 'UTM Builder', 'Add campaign parameters to a link', (_, o) => {
    const u = new URL(String(o.url));
    for (const k of ['source', 'medium', 'campaign', 'term', 'content']) if (String(o[k]).trim()) u.searchParams.set('utm_' + k, String(o[k]).trim());
    return u.toString();
  }, { input: false, options: [text('url', 'URL', 'https://example.com/'), text('source', 'Source', 'newsletter'), text('medium', 'Medium', 'email'), text('campaign', 'Campaign', 'launch'), text('term', 'Term'), text('content', 'Content')] }),
  d('query-string-builder', 'Query String Builder', 'Turn key=value lines into an encoded query string', (x) =>
    '?' + new URLSearchParams(lines(x).filter((l) => l.trim()).map((l) => { const i = l.indexOf('='); return (i < 0 ? [l.trim(), ''] : [l.slice(0, i).trim(), l.slice(i + 1).trim()]) as [string, string]; })).toString(), { placeholder: 'q=red shoes\npage=2' }),
  d('curl-generator', 'cURL Generator', 'Build a curl command from a request', (x, o) => request('curl', x, o), { options: reqOpts, placeholder: 'Request body (optional)' }),
  d('fetch-generator', 'Fetch Generator', 'Build a JavaScript fetch() call', (x, o) => request('fetch', x, o), { options: reqOpts, placeholder: 'JSON request body (optional)' }),
  d('axios-generator', 'Axios Generator', 'Build an axios request', (x, o) => request('axios', x, o), { options: reqOpts, placeholder: 'JSON request body (optional)' }),
  d('httpie-generator', 'HTTPie Generator', 'Build an HTTPie command', (x, o) => request('httpie', x, o), { options: reqOpts, placeholder: 'Request body (optional)' }),
  d('gitignore-generator', '.gitignore Generator', 'Combine ignore rules for your stack', (_, o) =>
    Object.keys(IGNORE).filter((k) => o[k]).map((k) => `# ${k}\n${IGNORE[k]}`).join('\n\n') || 'Tick one or more stacks', { input: false, options: Object.keys(IGNORE).map((k) => bool(k, k, k === 'Node' || k === 'macOS')) }),
  d('conventional-commit', 'Conventional Commit', 'Format a commit message to the Conventional Commits spec', (x, o) => {
    const [subject = '', ...body] = lines(x.trim());
    return `${o.type}${String(o.scope).trim() ? `(${String(o.scope).trim()})` : ''}${o.breaking ? '!' : ''}: ${subject.replace(/\.$/, '')}${body.join('\n').trim() ? '\n\n' + body.join('\n').trim() : ''}${o.breaking ? '\n\nBREAKING CHANGE: describe what breaks' : ''}`;
  }, { options: [sel('type', 'Type', ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'build', 'ci', 'chore', 'revert']), text('scope', 'Scope'), bool('breaking', 'Breaking change')], placeholder: 'Short summary on the first line\n\nOptional longer body' }),
  d('git-branch-name', 'Git Branch Name', 'Turn a ticket title into a branch name', (x, o) => lines(x).filter((l) => l.trim()).map((l) =>
    (o.prefix === 'none' ? '' : o.prefix + '/') + l.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '')).join('\n'), { options: [sel('prefix', 'Prefix', ['feature', 'fix', 'chore', 'hotfix', 'release', 'none'])] }),
  d('semver-parser', 'Semver Parser', 'Break a semantic version into its parts', (x) => { const v = semver(x); return `Major: ${v.major}\nMinor: ${v.minor}\nPatch: ${v.patch}\nPre-release: ${v.pre || '(none)'}\nBuild: ${v.build || '(none)'}\nStable: ${v.major > 0 && !v.pre ? 'yes' : 'no'}`; }, { placeholder: '2.4.1-beta.2+build.7' }),
  d('semver-calculator', 'Semver Calculator', 'Bump a version by major, minor or patch', (x) => { const v = semver(x); return `Patch: ${v.major}.${v.minor}.${v.pre ? v.patch : v.patch + 1}\nMinor: ${v.major}.${v.minor + 1}.0\nMajor: ${v.major + 1}.0.0`; }, { placeholder: '1.4.2' }),
  d('github-url-parser', 'GitHub URL Parser', 'Owner, repo, branch and path from a GitHub link', (x) => {
    const u = new URL(x.trim().replace(/^git@github\.com:/, 'https://github.com/'));
    const [owner, repo, kind, ref, ...rest] = u.pathname.replace(/^\/|\/$/g, '').split('/');
    if (!owner || !repo) throw new Error('That does not look like a repository link');
    return `Owner: ${owner}\nRepository: ${repo.replace(/\.git$/, '')}\nType: ${kind || 'repository'}\nRef or number: ${ref || '(none)'}\nPath: ${rest.join('/') || '(none)'}\nClone (HTTPS): https://github.com/${owner}/${repo.replace(/\.git$/, '')}.git\nClone (SSH): git@github.com:${owner}/${repo.replace(/\.git$/, '')}.git`;
  }, { placeholder: 'https://github.com/owner/repo/blob/main/src/index.ts' }),
  d('csv-to-sql', 'CSV to SQL', 'INSERT statements from CSV, first row as columns', (x, o) => { const [head, ...rows] = parseCsv(x); return head ? inserts(String(o.table), head, rows) : ''; }, { options: [text('table', 'Table', 'my_table')] }),
  d('json-to-sql', 'JSON to SQL', 'INSERT statements from an array of objects', (x, o) => {
    const arr = [JSON.parse(x)].flat();
    const cols = [...new Set(arr.flatMap((r: any) => Object.keys(r || {})))];
    return inserts(String(o.table), cols, arr.map((r: any) => cols.map((c) => r?.[c])));
  }, { options: [text('table', 'Table', 'my_table')] }),
  d('sql-in-clause', 'SQL IN Clause', 'Turn a list into IN (...)', (x, o) => {
    const v = [...new Set(x.split(/[\n,]+/).map((y) => y.trim()).filter(Boolean))];
    return `IN (${v.map((y) => (o.quote ? `'${y.replace(/'/g, "''")}'` : y)).join(', ')})`;
  }, { options: [bool('quote', 'Quote values', true)] }),
  d('mock-data-generator', 'Mock Data Generator', 'Fake rows as JSON or CSV for testing', (_, o) => {
    const rows = Array.from({ length: Math.min(Number(o.rows) || 1, 1000) }, (_, i) => {
      const name = NAMES[randInt(NAMES.length)];
      return { id: i + 1, name, email: name.toLowerCase().replace(' ', '.') + '@example.com', city: CITIES[randInt(CITIES.length)], amount: (randInt(99000) + 1000) / 100, active: randInt(2) === 1, date: new Date(Date.now() - randInt(730) * 864e5).toISOString().slice(0, 10) };
    });
    return o.format === 'JSON' ? JSON.stringify(rows, null, 2) : [Object.keys(rows[0]).join(','), ...rows.map((r) => Object.values(r).join(','))].join('\n');
  }, { input: false, options: [num('rows', 'Rows', 10, 1, 1000), sel('format', 'Format', ['JSON', 'CSV'])], keywords: ['mock json', 'mock csv', 'fake data'] }),
  d('regex-escape', 'Regex Escape', 'Escape text so it matches literally in a regex', (x) => x.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')),
  d('regex-match-extractor', 'Regex Match Extractor', 'List every match of a pattern, one per line', (x, o) =>
    [...x.matchAll(new RegExp(String(o.pattern), String(o.flags).replace(/g/g, '') + 'g'))].map((m) => m[1] ?? m[0]).join('\n') || 'No matches', { options: [text('pattern', 'Pattern', '\\d+'), text('flags', 'Flags', 'i')] }),
  d('regex-splitter', 'Regex Splitter', 'Split text wherever a pattern matches', (x, o) => x.split(new RegExp(String(o.pattern))).filter((p) => p !== undefined).join('\n'), { options: [text('pattern', 'Pattern', '[,;]\\s*')] }),
  d('subnet-calculator', 'Subnet Calculator', 'Work out the address range and mask of an IPv4 subnet', (x) => {
    const c = cidr(x);
    const hosts = c.prefix >= 31 ? c.size : c.size - 2;
    return [`Address: ${intToIp(c.ip)}/${c.prefix}`, `Network: ${intToIp(c.net)}`, `Broadcast: ${intToIp(c.net + c.size - 1)}`, `Subnet mask: ${intToIp(2 ** 32 - c.size)}`, `Wildcard mask: ${intToIp(c.size - 1)}`,
      `First host: ${intToIp(c.prefix >= 31 ? c.net : c.net + 1)}`, `Last host: ${intToIp(c.prefix >= 31 ? c.net + c.size - 1 : c.net + c.size - 2)}`, `Usable hosts: ${hosts.toLocaleString()}`].join('\n');
  }, { placeholder: '192.168.1.10/24' }),
  d('cidr-splitter', 'CIDR Splitter', 'Split a network into smaller subnets', (x, o) => {
    const c = cidr(x), p = Number(o.prefix);
    if (p <= c.prefix || p > 32) throw new Error(`New prefix must be between ${c.prefix + 1} and 32`);
    const count = 2 ** (p - c.prefix), size = 2 ** (32 - p);
    return Array.from({ length: Math.min(count, 1024) }, (_, i) => `${intToIp(c.net + i * size)}/${p}`).join('\n') + (count > 1024 ? `\n... ${count - 1024} more` : '');
  }, { options: [num('prefix', 'New prefix', 26, 1, 32)], placeholder: '10.0.0.0/24' }),
  d('ip-range-to-cidr', 'IP Range to CIDR', 'Express a start and end address as the fewest CIDR blocks', (x) => {
    const [a, b] = x.split(/\s*[-,\s]\s*/).filter(Boolean).map(ipToInt);
    if (b === undefined || a > b) throw new Error('Enter a start and end address, start first');
    const out: string[] = [];
    for (let cur = a; cur <= b;) {
      let size = 1, p = 32;
      while (p > 0 && cur % (size * 2) === 0 && cur + size * 2 - 1 <= b) { size *= 2; p--; }
      out.push(`${intToIp(cur)}/${p}`);
      cur += size;
    }
    return out.join('\n');
  }, { placeholder: '192.168.0.5 - 192.168.0.130' }),
  d('ip-converter', 'IP Address Converter', 'IPv4 as dotted, decimal, hex and binary', (x) => {
    const raw = x.trim();
    const n = /^\d+$/.test(raw) ? +raw : /^0x[0-9a-f]+$/i.test(raw) ? parseInt(raw, 16) : ipToInt(raw);
    if (n > 2 ** 32 - 1) throw new Error('Too large for IPv4');
    return `Dotted: ${intToIp(n)}\nDecimal: ${n}\nHex: 0x${n.toString(16).toUpperCase().padStart(8, '0')}\nBinary: ${intToIp(n).split('.').map((o) => (+o).toString(2).padStart(8, '0')).join('.')}`;
  }, { placeholder: '192.168.1.1 or 3232235777' }),
  d('chmod-calculator', 'Chmod Calculator', 'Convert Unix permissions between 755 and rwxr-xr-x', (x) => {
    const raw = x.trim();
    let oct: string;
    if (/^[0-7]{3,4}$/.test(raw)) oct = raw.slice(-3);
    else if (/^[-dl]?([r-][w-][x-]){3}$/.test(raw)) oct = (raw.slice(-9).match(/.{3}/g) || []).map((g) => (g[0] === 'r' ? 4 : 0) + (g[1] === 'w' ? 2 : 0) + (g[2] === 'x' ? 1 : 0)).join('');
    else throw new Error('Enter something like 755 or rwxr-xr-x');
    const sym = (n: number) => (n & 4 ? 'r' : '-') + (n & 2 ? 'w' : '-') + (n & 1 ? 'x' : '-');
    const say = (n: number) => [n & 4 && 'read', n & 2 && 'write', n & 1 && 'execute'].filter(Boolean).join(', ') || 'nothing';
    return `Octal: ${oct}\nSymbolic: ${[...oct].map((c) => sym(+c)).join('')}\nCommand: chmod ${oct} file\n\nOwner: ${say(+oct[0])}\nGroup: ${say(+oct[1])}\nOthers: ${say(+oct[2])}`;
  }, { placeholder: '755' }),
  d('dot-case', 'dot.case', 'Convert words to dot.case, one result per line', (x) => lines(x).map((l) => l.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join('.') ?? '').join('\n')),
  d('path-case', 'path/case', 'Convert words to path/case, one result per line', (x) => lines(x).map((l) => l.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join('/') ?? '').join('\n')),
  d('jwt-generator', 'JWT Generator', 'Sign a JSON payload with HMAC', async (x, o) => {
    const alg = String(o.alg);
    const data = `${b64url(enc.encode(JSON.stringify({ alg, typ: 'JWT' })))}.${b64url(enc.encode(JSON.stringify(JSON.parse(x))))}`;
    return `${data}.${b64url(await hmac('SHA-' + alg.slice(2), enc.encode(String(o.secret)), enc.encode(data)))}`;
  }, { options: [text('secret', 'Secret', 'change-me'), sel('alg', 'Algorithm', ['HS256', 'HS384', 'HS512'])], placeholder: '{"sub":"123","name":"Ada"}' }),

  s('totp-generator', 'TOTP Generator', 'Current one-time code from a Base32 secret', async (_, o) => {
    const digits = Number(o.digits), period = Number(o.period) || 30;
    const msg = new Uint8Array(8);
    let c = Math.floor(Date.now() / 1000 / period);
    for (let i = 7; i >= 0; i--) { msg[i] = c % 256; c = Math.floor(c / 256); }
    const h = await hmac('SHA-1', b32dec(String(o.secret)), msg);
    const at = h[19] & 15;
    const bin = (h[at] & 127) * 2 ** 24 + h[at + 1] * 65536 + h[at + 2] * 256 + h[at + 3];
    return `${String(bin % 10 ** digits).padStart(digits, '0')}\n\nValid for ${period - (Math.floor(Date.now() / 1000) % period)} more seconds`;
  }, { input: false, options: [text('secret', 'Base32 secret', 'JBSWY3DPEHPK3PXP'), sel('digits', 'Digits', ['6', '8']), num('period', 'Period (s)', 30, 15, 120)], keywords: ['2fa', 'otp', 'authenticator'] }),
  s('random-hex', 'Random Hex', 'Random bytes as hexadecimal', (_, o) =>
    [...crypto.getRandomValues(new Uint8Array(Math.min(Number(o.bytes) || 16, 4096)))].map((b) => b.toString(16).padStart(2, '0')).join(''), { input: false, options: [num('bytes', 'Bytes', 32, 1, 4096)] }),
  s('random-base64', 'Random Base64', 'Random bytes as Base64', (_, o) =>
    btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(Math.min(Number(o.bytes) || 16, 4096))))), { input: false, options: [num('bytes', 'Bytes', 32, 1, 4096)] }),
];
