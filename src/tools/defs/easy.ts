import { maker, type CalcTool, type CategoryId, type Field, type Tool, type TransformTool } from '../types';
import { bool, num, sel, text } from '../opt';
import { parseCsv, toCsv } from '../../lib/csv';
import { fmtNum as f, randInt } from '../../lib/util';
import { textTools2 } from './text2';
import { inWords } from './numbers2';

const d = maker('developer');
const t = maker('text');
const u = maker('utilities');
const dt = maker('data');
const ds = maker('design');
const sec = maker('security');
const calc = (category: CategoryId, id: string, name: string, desc: string, fields: Field[], compute: CalcTool['compute']): CalcTool => ({ kind: 'calc', category, id, name, desc, fields, compute });
const fld = (key: string, label: string, def: number, suffix?: string): Field => ({ key, label, default: def, suffix });
const r = (label: string, value: string) => ({ label, value });
const lookup = (rows: [string, string][], q: string) => {
  const k = q.trim().toLowerCase();
  const hit = rows.filter(([a, b]) => !k || a.toLowerCase().includes(k) || b.toLowerCase().includes(k));
  return hit.length ? hit.map(([a, b]) => `${a}\n    ${b}`).join('\n') : 'Nothing matches';
};

/* ---------- reference tables ---------- */
const REGEX: [string, string][] = [
  ['Email (practical)', '^[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+$'], ['URL (http or https)', '^https?:\\/\\/[^\\s/$.?#].[^\\s]*$'], ['IPv4 address', '^((25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(25[0-5]|2[0-4]\\d|1?\\d?\\d)$'],
  ['Date YYYY-MM-DD', '^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$'], ['Time HH:MM (24 hour)', '^([01]\\d|2[0-3]):[0-5]\\d$'], ['Hex colour', '^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$'],
  ['Whole number', '^-?\\d+$'], ['Decimal number', '^-?\\d*\\.?\\d+$'], ['UUID', '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'], ['Slug', '^[a-z0-9]+(-[a-z0-9]+)*$'],
  ['Username (3 to 16, letters, digits, _ and -)', '^[a-zA-Z0-9_-]{3,16}$'], ['Strong password (8+, upper, lower, digit, symbol)', '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^\\w\\s]).{8,}$'], ['International phone (E.164)', '^\\+[1-9]\\d{6,14}$'],
  ['HTML tag', '<\\/?[a-z][\\s\\S]*?>'], ['Leading and trailing whitespace', '^\\s+|\\s+$'], ['Repeated word', '\\b(\\w+)\\s+\\1\\b'], ['Blank line', '^\\s*$'], ['Semantic version', '^\\d+\\.\\d+\\.\\d+(-[0-9A-Za-z.-]+)?(\\+[0-9A-Za-z.-]+)?$'],
  ['Credit card digits (13 to 19)', '^\\d{13,19}$'], ['Hashtag', '#[\\p{L}\\p{N}_]+'], ['File extension', '\\.([a-zA-Z0-9]+)$'], ['MAC address', '^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$'],
];
const GIT: [string, string][] = [
  ['git status', 'Show changed, staged and untracked files'], ['git add -p', 'Stage changes piece by piece'], ['git commit -m "message"', 'Record staged changes'], ['git commit --amend', 'Rewrite the last commit (do not amend pushed commits)'],
  ['git switch -c name', 'Create a branch and move to it'], ['git switch name', 'Move to an existing branch'], ['git branch -d name', 'Delete a merged branch'], ['git log --oneline --graph --all', 'Compact history of every branch'],
  ['git diff', 'Unstaged changes'], ['git diff --staged', 'Changes that will be committed'], ['git restore file', 'Discard unstaged changes to a file'], ['git restore --staged file', 'Unstage a file, keep the changes'],
  ['git stash', 'Shelve uncommitted changes'], ['git stash pop', 'Bring shelved changes back'], ['git pull --rebase', 'Fetch and replay your commits on top'], ['git push -u origin name', 'Publish a branch and track it'],
  ['git fetch --prune', 'Update remotes and drop deleted branches'], ['git merge name', 'Merge a branch into the current one'], ['git rebase main', 'Replay current branch on top of main'], ['git cherry-pick sha', 'Copy one commit onto the current branch'],
  ['git revert sha', 'Undo a commit with a new commit'], ['git reset --soft HEAD~1', 'Undo the last commit, keep changes staged'], ['git reset --hard HEAD', 'Throw away all uncommitted changes (cannot be undone)'], ['git reflog', 'History of where HEAD has been, for recovery'],
  ['git blame file', 'Who last changed each line'], ['git tag v1.0.0', 'Tag the current commit'], ['git clean -fd', 'Delete untracked files and folders (cannot be undone)'], ['git remote -v', 'List remotes and their URLs'], ['git bisect start', 'Binary-search history for the commit that broke something'],
];
const HEADERS: [string, string][] = [
  ['Accept', 'Media types the client can handle'], ['Accept-Encoding', 'Compression the client supports, such as gzip or br'], ['Accept-Language', 'Preferred languages'], ['Authorization', 'Credentials, such as Bearer <token>'],
  ['Cache-Control', 'Caching rules for requests and responses'], ['Content-Type', 'Media type of the body'], ['Content-Length', 'Body size in bytes'], ['Content-Encoding', 'Compression applied to the body'], ['Content-Disposition', 'Show inline or download as a file'],
  ['Cookie', 'Cookies sent by the client'], ['Set-Cookie', 'Cookie set by the server'], ['ETag', 'Version identifier for a resource'], ['If-None-Match', 'Send the body only if the ETag changed'], ['If-Modified-Since', 'Send the body only if changed since a date'],
  ['Last-Modified', 'When the resource last changed'], ['Location', 'Redirect target or URL of a created resource'], ['Origin', 'Where a cross-origin request comes from'], ['Referer', 'Page that made the request'], ['User-Agent', 'Client software identifier'], ['Host', 'Domain the request is for'],
  ['Access-Control-Allow-Origin', 'Origins allowed to read the response (CORS)'], ['Access-Control-Allow-Methods', 'Methods allowed for cross-origin requests'], ['Access-Control-Allow-Headers', 'Request headers allowed cross-origin'],
  ['Strict-Transport-Security', 'Force HTTPS for a period'], ['Content-Security-Policy', 'Which sources may load scripts, styles and more'], ['X-Content-Type-Options', 'nosniff stops MIME type guessing'], ['X-Frame-Options', 'Whether the page may be framed'], ['Referrer-Policy', 'How much referrer information to send'],
  ['Retry-After', 'How long to wait before retrying'], ['Range', 'Ask for part of a resource'], ['Vary', 'Request headers that change the response'], ['WWW-Authenticate', 'Authentication scheme the server wants'],
];
const WORDS = [...new Set('able acid aged also area army away baby back ball band bank base bath bear beat bell belt bend best bird bite blue boat body bone book boot born boss bowl bulk burn bush busy cafe cage cake calm camp card care cart case cash cast cave chat chef chin chip city clay clip club coal coat code coin cold cook cool cope copy cord core corn cost crew crop cube cure dark dash data dawn deal dear deck deep deer desk dial diet dirt dish dock door dose down draw drop drum dual duck dune dust duty each earn east easy echo edge envy epic even exam exit face fact fade fair fall farm fast fern file film find fire firm fish flag flat flow foam fold folk food fork form fort four free frog fuel full fund gain game gate gear gift glad glow glue goal goat gold golf good gown grab gray grid grow gulf hail hair half hall hand harp hawk head heal heap heat herb hero hill hint hive hold home hood hook hope horn host hour huge hunt icon idea inch iron item jade jazz join joke jump june jury keen kelp kept kick kind king kite knee knot lace lake lamb lamp land lane last leaf lean left lens lift lime line link lion list loaf lock loft logo long loop loud luck lung made mail main make mall many mare mark mask meal mean melt menu mild mile milk mill mind mint mist moon moss moth move much myth nail name navy neat neck nest news next nine node noon nose note oath oboe once open oval oven pace pack page pair palm park part pass path peak pear pine pink plan play plot plum poem poet pole pond pool port post pure quiz race raft rain rank rare reef rest rice rich ride ring rise road rock roof room root rope rose ruby rule rush safe sage sail salt sand seal seed self ship shop silk sing site size snow soap sock soft soil song soup star stem step stop suit surf swan tail tall tank tape task team tent tide tile time tiny tone tool town tree trip tune twin unit vase vast view vine wage walk wall warm wave west wide wild wind wing wise wolf wood wool word yard yarn year zero zone'.split(' '))];

/* ---------- expression evaluator ---------- */
function evaluate(src: string, vars: Record<string, number>, deg: boolean): number {
  const s = src.replace(/([a-z0-9_)])\s+(?=[a-z_])/gi, '$1*').replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/\*\*/g, '^');
  let i = 0;
  const eat = (c: string) => (s[i] === c ? (i++, true) : false);
  const rad = (x: number) => (deg ? (x * Math.PI) / 180 : x), back = (x: number) => (deg ? (x * 180) / Math.PI : x);
  const fact = (n: number) => { if (n < 0 || !Number.isInteger(n)) throw new Error('Factorial needs a whole number, 0 or above'); let out = 1; for (let k = 2; k <= n && out !== Infinity; k++) out *= k; return out; };
  const F: Record<string, (...a: number[]) => number> = {
    sin: (x) => Math.sin(rad(x)), cos: (x) => Math.cos(rad(x)), tan: (x) => Math.tan(rad(x)), asin: (x) => back(Math.asin(x)), acos: (x) => back(Math.acos(x)), atan: (x) => back(Math.atan(x)),
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, ln: Math.log, log: (x, b) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)), log2: Math.log2, exp: Math.exp,
    floor: Math.floor, ceil: Math.ceil, round: Math.round, min: Math.min, max: Math.max, pow: Math.pow, mod: (a, b) => ((a % b) + b) % b, ncr: (n, k) => fact(n) / (fact(k) * fact(n - k)), npr: (n, k) => fact(n) / fact(n - k),
  };
  const expr = (): number => { let v = term(); for (;;) { if (eat('+')) v += term(); else if (eat('-')) v -= term(); else return v; } };
  const term = (): number => { let v = unary(); for (;;) { if (eat('*')) v *= unary(); else if (eat('/')) v /= unary(); else if (eat('%')) v %= unary(); else if (i < s.length && /[a-z(]/i.test(s[i])) v *= unary(); else return v; } };
  const unary = (): number => (eat('-') ? -unary() : eat('+') ? unary() : power());
  const power = (): number => { const b = postfix(); return eat('^') ? Math.pow(b, unary()) : b; };
  const postfix = (): number => { let v = primary(); while (eat('!')) v = fact(v); return v; };
  const primary = (): number => {
    if (eat('(')) { const v = expr(); if (!eat(')')) throw new Error('Missing closing bracket'); return v; }
    const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (m) { i += m[0].length; return parseFloat(m[0]); }
    const id = /^[a-z_][a-z0-9_]*/i.exec(s.slice(i));
    if (!id) throw new Error(i >= s.length ? 'The expression ends too soon' : `Unexpected "${s[i]}"`);
    i += id[0].length;
    const name = id[0].toLowerCase();
    if (F[name] && eat('(')) {
      const args: number[] = [];
      if (!eat(')')) { do args.push(expr()); while (eat(',')); if (!eat(')')) throw new Error('Missing closing bracket'); }
      return F[name](...args);
    }
    if (name in vars) return vars[name];
    throw new Error(`Unknown name "${id[0]}"`);
  };
  const v = expr();
  if (i < s.length) throw new Error(`Unexpected "${s[i]}"`);
  return v;
}
const scientific: TransformTool['run'] = (src, o) => {
  const vars: Record<string, number> = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, phi: (1 + Math.sqrt(5)) / 2, ans: 0 };
  return src.split(/\r?\n/).map((line) => {
    if (!line.trim() || line.trim().startsWith('#')) return line;
    const asg = line.match(/^\s*([a-z_]\w*)\s*=(?!=)(.+)$/i);
    try {
      const v = evaluate(asg ? asg[2] : line, vars, o.angle === 'Degrees');
      vars.ans = v;
      if (asg) vars[asg[1].toLowerCase()] = v;
      return `${asg ? asg[1] : line.trim()} = ${Number.isFinite(v) ? +v.toPrecision(12) : v}`;
    } catch (e) { return `${line.trim()}  ->  ${(e as Error).message}`; }
  }).join('\n');
};

/* ---------- IPv6 ---------- */
function ip6(input: string) {
  const [addr, p] = input.trim().toLowerCase().split('/'), prefix = p === undefined ? 128 : +p;
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128) throw new Error('Prefix must be between 0 and 128');
  if (!/^[0-9a-f:]+$/.test(addr) || (addr.match(/::/g) || []).length > 1) throw new Error('That is not an IPv6 address');
  const [head, tail] = addr.includes('::') ? addr.split('::') : [addr, null];
  const h = head ? head.split(':') : [], tl = tail ? tail.split(':') : [];
  const groups = tail === null ? h : [...h, ...Array(Math.max(0, 8 - h.length - tl.length)).fill('0'), ...tl];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) throw new Error('That is not an IPv6 address');
  const n = groups.reduce((a, g) => (a << 16n) | BigInt(parseInt(g, 16)), 0n), host = BigInt(128 - prefix);
  const parts = (x: bigint) => Array.from({ length: 8 }, (_, i) => Number((x >> BigInt(112 - i * 16)) & 0xffffn).toString(16));
  const short = (x: bigint) => {
    const g = parts(x);
    let best = -1, len = 0;
    for (let i = 0; i < 8;) { let j = i; while (j < 8 && g[j] === '0') j++; if (j - i > len && j - i > 1) { best = i; len = j - i; } i = j > i ? j : i + 1; }
    return best < 0 ? g.join(':') : `${g.slice(0, best).join(':')}::${g.slice(best + len).join(':')}`;
  };
  const net = (n >> host) << host, last = net | ((1n << host) - 1n);
  return [`Compressed: ${short(n)}`, `Expanded: ${parts(n).map((g) => g.padStart(4, '0')).join(':')}`, `Prefix: /${prefix}`, `Network: ${short(net)}/${prefix}`, `First address: ${short(net)}`, `Last address: ${short(last)}`, `Addresses: ${(1n << host).toLocaleString()}`,
    `Type: ${n === 1n ? 'Loopback' : (n >> 118n) === 0x3fan ? 'Link-local' : (n >> 121n) === 0x7en ? 'Unique local' : (n >> 120n) === 0xffn ? 'Multicast' : (n >> 125n) === 1n ? 'Global unicast' : 'Other'}`].join('\n');
}

/* ---------- keys ---------- */
const pem = (label: string, buf: ArrayBuffer) => {
  let bin = '';
  new Uint8Array(buf).forEach((x) => { bin += String.fromCharCode(x); });
  return `-----BEGIN ${label}-----\n${btoa(bin).match(/.{1,64}/g)!.join('\n')}\n-----END ${label}-----`;
};
const rsa = (bits: number) => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']) as Promise<CryptoKeyPair>;
const pair = async (k: CryptoKeyPair) => `${pem('PUBLIC KEY', await crypto.subtle.exportKey('spki', k.publicKey))}\n\n${pem('PRIVATE KEY', await crypto.subtle.exportKey('pkcs8', k.privateKey))}`;
const bitsOpt = sel('bits', 'Key size', ['2048', '3072', '4096']);

/* ---------- CSV ---------- */
const DELIM: Record<string, string> = { Comma: ',', Semicolon: ';', Tab: '\t', Pipe: '|' };
const colIndex = (head: string[], name: string) => { const i = head.indexOf(String(name).trim()); if (i < 0) throw new Error(`No column named "${name}". Columns: ${head.join(', ')}`); return i; };
const fancy = (id: string, s: string) => (textTools2.find((x) => x.id === id) as TransformTool).run(s, {}) as string;

export const easyTools: Tool[] = [
  d('regex-library', 'Regex Library', 'A searchable set of tested regular expressions', (s) => lookup(REGEX, s), { placeholder: 'Search, or leave empty for all' }),
  d('git-commands', 'Git Commands', 'Everyday Git commands with plain explanations', (s) => lookup(GIT, s), { placeholder: 'Search, or leave empty for all' }),
  d('http-headers-reference', 'HTTP Headers Reference', 'Common request and response headers explained', (s) => lookup(HEADERS, s), { placeholder: 'Search, or leave empty for all' }),
  d('browser-info', 'Browser Info', 'What this browser reports about itself', () => {
    const n = navigator as any, sc = screen;
    return [`User agent: ${n.userAgent}`, `Platform: ${n.userAgentData?.platform || n.platform}`, `Language: ${n.language} (${(n.languages || []).join(', ')})`, `Time zone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}`,
      `Screen: ${sc.width} x ${sc.height}, ${sc.colorDepth}-bit`, `Window: ${innerWidth} x ${innerHeight}`, `Pixel ratio: ${devicePixelRatio}`, `CPU threads: ${n.hardwareConcurrency ?? 'unknown'}`, `Memory hint: ${n.deviceMemory ? n.deviceMemory + ' GB' : 'not reported'}`,
      `Touch points: ${n.maxTouchPoints}`, `Cookies enabled: ${n.cookieEnabled}`, `Online: ${n.onLine}`, `Do Not Track: ${n.doNotTrack ?? 'not set'}`, `Dark mode preferred: ${matchMedia('(prefers-color-scheme: dark)').matches}`, `Reduced motion preferred: ${matchMedia('(prefers-reduced-motion: reduce)').matches}`].join('\n');
  }, { input: false }),
  d('curl-converter', 'cURL Converter', 'Turn a curl command into JavaScript fetch()', (s) => {
    const tk = (s.replace(/\\\r?\n/g, ' ').match(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\S+/g) || []).map((x) => (/^['"]/.test(x) ? x.slice(1, -1).replace(/\\(["'\\])/g, '$1') : x));
    let method = '', url = '', body = '';
    const headers: Record<string, string> = {};
    for (let i = 0; i < tk.length; i++) {
      const a = tk[i];
      if (a === '-X' || a === '--request') method = tk[++i];
      else if (a === '-H' || a === '--header') { const [k, ...v] = (tk[++i] || '').split(':'); headers[k.trim()] = v.join(':').trim(); }
      else if (/^(-d|--data|--data-raw|--data-binary|--data-urlencode)$/.test(a)) body = tk[++i];
      else if (a === '--json') { body = tk[++i]; headers['Content-Type'] = 'application/json'; }
      else if (a === '-u' || a === '--user') headers.Authorization = 'Basic ' + btoa(tk[++i]);
      else if (a === '--url') url = tk[++i];
      else if (/^(-A|--user-agent)$/.test(a)) headers['User-Agent'] = tk[++i];
      else if (/^(-o|--output|-b|--cookie|-e|--referer|--connect-timeout|-m|--max-time)$/.test(a)) i++;
      else if (!a.startsWith('-') && a !== 'curl' && !url) url = a;
    }
    if (!url) throw new Error('No URL found in that command');
    const opts = [`  method: '${(method || (body ? 'POST' : 'GET')).toUpperCase()}',`, ...(Object.keys(headers).length ? [`  headers: ${JSON.stringify(headers, null, 2).replace(/\n/g, '\n  ')},`] : []), ...(body ? [`  body: ${JSON.stringify(body)},`] : [])];
    return `const res = await fetch(${JSON.stringify(url)}, {\n${opts.join('\n')}\n});\nconst data = await res.${/json/i.test(headers.Accept || headers['Content-Type'] || '') ? 'json' : 'text'}();`;
  }, { placeholder: "curl -X POST https://api.example.com/items -H 'Content-Type: application/json' -d '{\"a\":1}'" }),
  d('ipv6-calculator', 'IPv6 Calculator', 'Expand, compress and find the network of an IPv6 address', ip6, { placeholder: '2001:db8::1/64' }),
  d('rsa-key-generator', 'RSA Key Generator', 'RSA key pair as PEM, generated on this device', async (_, o) => pair(await rsa(+o.bits)), { input: false, options: [bitsOpt] }),
  d('key-pair-generator', 'Key Pair Generator', 'Elliptic-curve key pair as PEM', async (_, o) =>
    pair((await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: String(o.curve) }, true, ['sign', 'verify'])) as CryptoKeyPair), { input: false, options: [sel('curve', 'Curve', ['P-256', 'P-384', 'P-521'])] }),
  d('ssh-key-generator', 'SSH Key Generator', 'RSA key pair with an OpenSSH public key line', async (_, o) => {
    const k = await rsa(+o.bits), jwk = await crypto.subtle.exportKey('jwk', k.publicKey);
    const raw = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const field = (b: Uint8Array, mpint = false) => { const body = mpint && b[0] & 0x80 ? [0, ...b] : [...b], n = body.length; return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...body]; };
    const blob = [...field(new TextEncoder().encode('ssh-rsa')), ...field(raw(jwk.e!), true), ...field(raw(jwk.n!), true)];
    let bin = '';
    for (let i = 0; i < blob.length; i += 0x8000) bin += String.fromCharCode(...blob.slice(i, i + 0x8000));
    return `# Public key, for authorized_keys\nssh-rsa ${btoa(bin)} ${String(o.comment).trim()}\n\n# Private key (PKCS#8 PEM). Save as a file with permissions 600.\n${pem('PRIVATE KEY', await crypto.subtle.exportKey('pkcs8', k.privateKey))}`;
  }, { input: false, options: [bitsOpt, text('comment', 'Comment', 'user@host')] }),
  calc('developer', 'viewport-calculator', 'Viewport Calculator', 'Convert pixels to vw and vh for a screen size', [fld('px', 'Pixels', 320), fld('w', 'Viewport width', 1440, 'px'), fld('h', 'Viewport height', 900, 'px')], ({ px, w, h }) => [r('vw', f((px / w) * 100, 4) + 'vw'), r('vh', f((px / h) * 100, 4) + 'vh'), r('Share of width', f((px / w) * 100) + '%')]),
  calc('developer', 'grid-calculator', 'Grid Calculator', 'Column width for a layout grid', [fld('w', 'Container width', 1200, 'px'), fld('cols', 'Columns', 12), fld('gap', 'Gutter', 24, 'px'), fld('m', 'Side margin', 0, 'px')], ({ w, cols, gap, m }) => {
    const col = (w - m * 2 - gap * (cols - 1)) / cols;
    return [r('Column width', f(col, 3) + 'px'), r('Column as %', f((col / w) * 100, 4) + '%'), r('Gutter as %', f((gap / w) * 100, 4) + '%'), r('Span of 4 columns', f(col * 4 + gap * 3, 2) + 'px')];
  }),

  t('markdown-formatter', 'Markdown Formatter', 'Tidy headings, lists and blank lines', (s) => {
    let code = false;
    const out: string[] = [];
    for (const raw of s.split(/\r?\n/)) {
      if (/^\s*(```|~~~)/.test(raw)) { code = !code; out.push(raw.trimEnd()); continue; }
      if (code) { out.push(raw); continue; }
      let l = raw.replace(/[ \t]+$/, '').replace(/^(\s*)[*+]\s+/, '$1- ').replace(/^(#{1,6})\s*(.+?)\s*#*$/, '$1 $2');
      if (/^#{1,6} /.test(l) && out.length && out[out.length - 1] !== '') out.push('');
      if (out.length && /^#{1,6} /.test(out[out.length - 1]) && l !== '') out.push('');
      if (l === '' && out[out.length - 1] === '') continue;
      out.push(l);
    }
    return out.join('\n').trim() + '\n';
  }),
  t('fancy-text-generator', 'Fancy Text Generator', 'Your text in every Unicode style at once', (s) =>
    [['Bold', 'bold-text-generator'], ['Italic', 'italic-text-generator'], ['Cursive', 'cursive-text-generator'], ['Bubble', 'bubble-text'], ['Small caps', 'small-caps-text'], ['Strikethrough', 'strikethrough-text'], ['Upside down', 'upside-down-text']].map(([n, id]) => `${n}\n${fancy(id, s)}`).join('\n\n')),

  u('scientific-calculator', 'Scientific Calculator', 'Trig, logs, powers, roots, factorials and variables, one expression per line', scientific, {
    options: [sel('angle', 'Angles', ['Degrees', 'Radians'])], placeholder: '2^10 + sqrt(144)\nsin(30) * 2\nr = 5\npi r^2\nans / 2\n5! + ncr(10, 3)', keywords: ['calculator pro', 'math'] }),
  u('amount-in-words', 'Amount in Words', 'Write a money amount out in words, for cheques and invoices', (s, o) => s.split(/\r?\n/).filter((l) => l.trim()).map((l) => {
    const m = l.replace(/[,\s]/g, '').match(/^(\d+)(?:\.(\d{1,2}))?$/);
    if (!m) throw new Error(`"${l.trim()}" is not an amount such as 1250.50`);
    const w = inWords(m[1]), cents = (m[2] || '').padEnd(2, '0');
    return `${w.charAt(0).toUpperCase() + w.slice(1)} ${o.unit}${+cents ? ` and ${inWords(String(+cents))} ${o.sub}` : ''} only`;
  }).join('\n'), { options: [text('unit', 'Currency', 'rupees'), text('sub', 'Sub-unit', 'paisa')], placeholder: '125000.50' }),
  calc('business', 'invoice-hours', 'Invoice Hours', 'Bill for time worked at an hourly rate', [fld('h', 'Hours', 12), fld('m', 'Minutes', 30), fld('rate', 'Hourly rate', 60), fld('tax', 'Tax', 0, '%')], ({ h, m, rate, tax }) => {
    const hours = h + m / 60, sub = hours * rate;
    return [r('Billable hours', f(hours, 2)), r('Subtotal', f(sub)), r('Tax', f((sub * tax) / 100)), r('Total', f(sub * (1 + tax / 100)))];
  }),

  dt('csv-cleaner', 'CSV Cleaner', 'Trim cells, drop empty rows and columns, remove duplicates', (s, o) => {
    let rows = parseCsv(s);
    if (o.trim) rows = rows.map((x) => x.map((c) => c.trim()));
    if (o.emptyRows) rows = rows.filter((x) => x.some((c) => c.trim()));
    if (o.emptyCols && rows.length) { const keep = rows[0].map((_, i) => rows.slice(1).some((x) => (x[i] ?? '').trim())); rows = rows.map((x) => x.filter((_, i) => keep[i])); }
    if (o.dedupe) { const seen = new Set<string>(); rows = rows.filter((x) => { const k = JSON.stringify(x); return seen.has(k) ? false : (seen.add(k), true); }); }
    if (o.headers && rows.length) rows[0] = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
    return toCsv(rows);
  }, { options: [bool('trim', 'Trim cells', true), bool('emptyRows', 'Drop empty rows', true), bool('emptyCols', 'Drop empty columns'), bool('dedupe', 'Remove duplicate rows'), bool('headers', 'snake_case headers')] }),
  dt('csv-missing', 'Missing Value Analyzer', 'Empty cells per column, at a glance', (s) => {
    const [head, ...body] = parseCsv(s);
    if (!head) return '';
    const total = body.length || 1;
    return [`Rows: ${body.length}`, `Rows with any empty cell: ${body.filter((x) => head.some((_, i) => !(x[i] ?? '').trim())).length}`, '', ...head.map((h, i) => { const n = body.filter((x) => !(x[i] ?? '').trim()).length; return `${h}: ${n} empty (${((n / total) * 100).toFixed(1)}%)`; })].join('\n');
  }),
  dt('csv-split-column', 'Column Splitter', 'Break a column apart wherever a separator appears', (s, o) => {
    const rows = parseCsv(s), i = colIndex(rows[0] || [], o.column), sep = String(o.sep) || ' ';
    const parts = rows.slice(1).map((x) => (x[i] ?? '').split(sep)), n = Math.max(1, ...parts.map((p) => p.length));
    return toCsv(rows.map((x, k) => [...x.slice(0, i), ...(k === 0 ? Array.from({ length: n }, (_, j) => `${x[i]}_${j + 1}`) : Array.from({ length: n }, (_, j) => (parts[k - 1][j] ?? '').trim())), ...x.slice(i + 1)]));
  }, { options: [text('column', 'Column name'), text('sep', 'Split on', ' ')] }),
  dt('csv-merge-columns', 'Column Merger', 'Join several columns into one', (s, o) => {
    const rows = parseCsv(s), idx = String(o.columns).split(',').map((c) => c.trim()).filter(Boolean).map((c) => colIndex(rows[0] || [], c));
    if (idx.length < 2) throw new Error('Name two or more columns, separated by commas');
    return toCsv(rows.map((x, k) => [...(o.keep ? x : x.filter((_, i) => !idx.includes(i))), k === 0 ? String(o.name) || 'merged' : idx.map((i) => x[i] ?? '').join(String(o.sep))]));
  }, { options: [text('columns', 'Columns (comma separated)'), text('sep', 'Separator', ' '), text('name', 'New column name', 'merged'), bool('keep', 'Keep originals')] }),
  dt('csv-sort-filter', 'CSV Sort and Filter', 'Sort by a column and keep rows containing some text', (s, o) => {
    const [head, ...all] = parseCsv(s);
    if (!head) return '';
    const q = String(o.filter).toLowerCase();
    let body = q ? all.filter((x) => x.some((c) => c.toLowerCase().includes(q))) : all;
    if (String(o.column).trim()) {
      const i = colIndex(head, o.column), numeric = body.every((x) => !(x[i] ?? '').trim() || !isNaN(Number(x[i])));
      body = [...body].sort((a, b) => (numeric ? Number(a[i] || 0) - Number(b[i] || 0) : (a[i] ?? '').localeCompare(b[i] ?? '', undefined, { numeric: true, sensitivity: 'base' })));
      if (o.desc) body.reverse();
    }
    return toCsv([head, ...body]);
  }, { options: [text('column', 'Sort by column'), bool('desc', 'Descending'), text('filter', 'Keep rows containing')] }),
  dt('csv-delimiter-converter', 'CSV Delimiter Converter', 'Change the character that separates CSV fields', (s, o) => toCsv(parseCsv(s, DELIM[o.from]), DELIM[o.to]), { options: [sel('from', 'From', Object.keys(DELIM)), sel('to', 'To', Object.keys(DELIM), 'Semicolon')] }),
  dt('csv-validator', 'CSV Validator', 'Check column counts, headers and quoting', (s) => {
    const rows = parseCsv(s), head = rows[0] || [], bad = rows.map((x, i) => [i + 1, x.length] as const).filter(([, n]) => n !== head.length);
    const dupes = head.filter((h, i) => head.indexOf(h) !== i), quotes = (s.match(/"/g) || []).length;
    const issues = [...(bad.length ? [`${bad.length} rows have a different number of columns: ${bad.slice(0, 20).map(([i, n]) => `row ${i} has ${n}`).join(', ')}${bad.length > 20 ? ', ...' : ''}`] : []),
      ...(head.some((h) => !h.trim()) ? ['One or more header cells are empty'] : []), ...(dupes.length ? [`Duplicate headers: ${[...new Set(dupes)].join(', ')}`] : []), ...(quotes % 2 ? ['Odd number of quote characters, so a quoted field is probably not closed'] : [])];
    return [`Rows: ${rows.length} (including header)`, `Columns: ${head.length}`, '', ...(issues.length ? issues : ['No structural problems found'])].join('\n');
  }),
  dt('csv-formatter', 'CSV Formatter', 'Line columns up for reading, or quote every field', (s, o) => {
    const rows = parseCsv(s);
    if (o.style === 'Quote every field') return rows.map((x) => x.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const w = (rows[0] || []).map((_, i) => Math.max(...rows.map((x) => (x[i] ?? '').length)));
    return rows.map((x, k) => x.map((c, i) => c.padEnd(w[i] ?? 0)).join(' | ').trimEnd() + (k === 0 ? '\n' + w.map((n) => '-'.repeat(n)).join('-+-') : '')).join('\n');
  }, { options: [sel('style', 'Style', ['Aligned table', 'Quote every field'])] }),

  ds('svg-optimizer', 'SVG Optimizer', 'Strip comments, metadata and editor leftovers from SVG', (s) => {
    const out = s.replace(/<\?xml[\s\S]*?\?>/g, '').replace(/<!DOCTYPE[\s\S]*?>/gi, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<(metadata|title|desc)[\s\S]*?<\/\1>/gi, '').replace(/\s+(inkscape|sodipodi|xmlns:(inkscape|sodipodi|dc|cc|rdf))[\w:-]*="[^"]*"/g, '')
      .replace(/<sodipodi:[\s\S]*?(\/>|<\/sodipodi:[^>]+>)/g, '').replace(/(\d+\.\d{3,})/g, (m) => String(+(+m).toFixed(2))).replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim();
    const a = new TextEncoder().encode(s).length, b = new TextEncoder().encode(out).length;
    return `${out}\n\n<!-- ${a} bytes to ${b} bytes (${a ? Math.round((b / a - 1) * 100) : 0}%). Remove this line before use. -->`;
  }),
  ds('svg-inspector', 'SVG Inspector', 'Size, viewBox and element counts of an SVG', (s) => {
    const doc = new DOMParser().parseFromString(s, 'image/svg+xml'), svg = doc.documentElement;
    if (doc.querySelector('parsererror') || svg.tagName.toLowerCase() !== 'svg') throw new Error('That is not valid SVG markup');
    const counts = new Map<string, number>();
    svg.querySelectorAll('*').forEach((e) => counts.set(e.tagName, (counts.get(e.tagName) || 0) + 1));
    return [`Width: ${svg.getAttribute('width') || '(not set)'}`, `Height: ${svg.getAttribute('height') || '(not set)'}`, `viewBox: ${svg.getAttribute('viewBox') || '(not set)'}`, `Size: ${new TextEncoder().encode(s).length} bytes`, `Elements: ${svg.querySelectorAll('*').length}`,
      `Scripts: ${svg.querySelectorAll('script').length}`, `External references: ${[...svg.querySelectorAll('[href],[xlink\\:href]')].filter((e) => /^https?:/.test(e.getAttribute('href') || e.getAttribute('xlink:href') || '')).length}`, '', ...[...counts].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: ${n}`)].join('\n');
  }),
  ds('type-scale', 'Type Scale', 'Modular typographic scale as CSS variables', (_, o) => {
    const ratio = parseFloat(String(o.ratio)), base = Number(o.base) || 16, names = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl'];
    return `:root {\n${names.map((n, i) => `  --text-${n}: ${+((base * ratio ** (i - 2)) / 16).toFixed(4)}rem; /* ${(base * ratio ** (i - 2)).toFixed(1)}px */`).join('\n')}\n}`;
  }, { input: false, options: [num('base', 'Base size px', 16, 8, 32), sel('ratio', 'Ratio', ['1.067 Minor second', '1.125 Major second', '1.2 Minor third', '1.25 Major third', '1.333 Perfect fourth', '1.414 Augmented fourth', '1.5 Perfect fifth', '1.618 Golden ratio'], '1.25 Major third')] }),
  ds('spacing-calculator', 'Spacing Calculator', 'A consistent spacing scale as CSS variables', (_, o) => {
    const base = Number(o.base) || 4, steps = [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24];
    return `:root {\n${steps.map((k) => `  --space-${String(k).replace('.', '_')}: ${+((base * k) / 16).toFixed(4)}rem; /* ${base * k}px */`).join('\n')}\n}`;
  }, { input: false, options: [num('base', 'Base unit px', 4, 1, 16)] }),

  sec('passphrase-generator', 'Passphrase Generator', 'Passwords made of random everyday words', (_, o) => {
    const n = Math.max(3, Math.min(Number(o.words) || 5, 12)), sep = String(o.sep);
    const one = () => Array.from({ length: n }, () => { const w = WORDS[randInt(WORDS.length)]; return o.caps ? w[0].toUpperCase() + w.slice(1) : w; }).join(sep) + (o.digit ? sep + randInt(100) : '');
    return `${Array.from({ length: Math.min(Number(o.count) || 1, 50) }, one).join('\n')}\n\nEntropy: about ${Math.round(n * Math.log2(WORDS.length) + (o.digit ? Math.log2(100) : 0))} bits (${n} words from a list of ${WORDS.length})`;
  }, { input: false, options: [num('words', 'Words', 6, 3, 12), text('sep', 'Separator', '-'), bool('caps', 'Capitalize'), bool('digit', 'Add a number'), num('count', 'How many', 5, 1, 50)] }),
];
