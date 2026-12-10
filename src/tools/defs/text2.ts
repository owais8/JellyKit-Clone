import { maker, type Tool } from '../types';
import { bool, num, sel, text } from '../opt';

const t = maker('text');
const so = maker('social');
const sec = maker('security');
const lines = (s: string) => s.split(/\r?\n/);
const words = (s: string) => (s.trim() ? s.trim().split(/\s+/) : []);
const uniq = (a: string[]) => [...new Set(a)];
const parts = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const mins = (n: number) => (n < 1 ? `${Math.round(n * 60)} sec` : `${Math.floor(n)} min ${Math.round((n % 1) * 60)} sec`);

/* ---------- Unicode styles ---------- */
const shift = (s: string, up: number, lo: number, dg = 0, ex: Record<string, string> = {}) =>
  [...s].map((c) => ex[c] ?? (c >= 'A' && c <= 'Z' ? String.fromCodePoint(up + c.charCodeAt(0) - 65) : c >= 'a' && c <= 'z' ? String.fromCodePoint(lo + c.charCodeAt(0) - 97) : dg && c >= '0' && c <= '9' ? String.fromCodePoint(dg + +c) : c)).join('');
const SMALL = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ';
const FLIP: Record<string, string> = { a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ', k: 'ʞ', m: 'ɯ', n: 'u', p: 'd', q: 'b', r: 'ɹ', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', y: 'ʎ', '.': '˙', ',': "'", '?': '¿', '!': '¡', '(': ')', ')': '(', '[': ']', ']': '[', '<': '>', '>': '<', _: '‾' };
const BUBBLE_DIGITS = Object.fromEntries(['⓪', '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨'].map((c, i) => [String(i), c]));

/* ---------- Markdown ---------- */
function toMd(n: Node): string {
  if (n.nodeType === 3) return n.textContent!.replace(/\s+/g, ' ');
  if (n.nodeType !== 1) return '';
  const el = n as Element;
  const inner = () => [...el.childNodes].map(toMd).join('');
  const tag = el.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) return `\n\n${'#'.repeat(+tag[1])} ${inner().trim()}\n\n`;
  switch (tag) {
    case 'p': case 'div': case 'section': case 'article': return `\n\n${inner().trim()}\n\n`;
    case 'br': return '  \n';
    case 'strong': case 'b': return `**${inner()}**`;
    case 'em': case 'i': return `*${inner()}*`;
    case 'code': return '`' + inner() + '`';
    case 'pre': return '\n\n```\n' + el.textContent + '\n```\n\n';
    case 'a': return `[${inner()}](${el.getAttribute('href') || ''})`;
    case 'img': return `![${el.getAttribute('alt') || ''}](${el.getAttribute('src') || ''})`;
    case 'li': return `\n${el.parentElement?.tagName === 'OL' ? [...el.parentElement.children].indexOf(el) + 1 + '.' : '-'} ${inner().trim()}`;
    case 'ul': case 'ol': return `\n${inner()}\n\n`;
    case 'blockquote': return '\n\n' + inner().trim().split('\n').map((l) => '> ' + l).join('\n') + '\n\n';
    case 'hr': return '\n\n---\n\n';
    case 'script': case 'style': case 'head': return '';
    default: return inner();
  }
}
const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');

/* ---------- password encryption ---------- */
const enc = new TextEncoder();
async function aesKey(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const needPass = (o: Record<string, any>) => { if (!String(o.password)) throw new Error('Enter a password first'); return String(o.password); };

const LIMITS: [string, number][] = [['X post', 280], ['Instagram caption', 2200], ['LinkedIn post', 3000], ['TikTok caption', 2200], ['YouTube title', 100], ['YouTube description', 5000], ['SMS (single)', 160], ['SEO title', 60], ['SEO meta description', 160]];

export const textTools2: Tool[] = [
  t('case-converter', 'Case Converter', 'See your text in every common case at once', (s) => {
    const p = parts(s);
    return [`UPPER: ${s.toUpperCase()}`, `lower: ${s.toLowerCase()}`, `Title: ${s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase())}`, `camelCase: ${p.map((w, i) => (i ? cap(w) : w)).join('')}`, `PascalCase: ${p.map(cap).join('')}`, `snake_case: ${p.join('_')}`, `kebab-case: ${p.join('-')}`, `CONSTANT_CASE: ${p.join('_').toUpperCase()}`].join('\n');
  }),
  t('character-counter', 'Character Counter', 'Count letters, digits, spaces and bytes', (s) =>
    `Characters: ${[...s].length}\nWithout spaces: ${[...s.replace(/\s/g, '')].length}\nLetters: ${(s.match(/\p{L}/gu) || []).length}\nDigits: ${(s.match(/\p{N}/gu) || []).length}\nBytes (UTF-8): ${enc.encode(s).length}`),
  t('reading-time', 'Reading Time', 'How long a text takes to read silently and aloud', (s) => { const w = words(s).length; return `Words: ${w}\nSilent reading (230 wpm): ${mins(w / 230)}\nSpeaking aloud (130 wpm): ${mins(w / 130)}`; }),
  t('sentence-counter', 'Sentence Counter', 'Count sentences and average sentence length', (s) => {
    const n = (s.match(/[^.!?\s][^.!?]*[.!?]+/g) || []).length;
    return `Sentences: ${n}\nAverage words per sentence: ${n ? (words(s).length / n).toFixed(1) : '0'}`;
  }),
  t('paragraph-counter', 'Paragraph Counter', 'Count paragraphs separated by blank lines', (s) => `Paragraphs: ${s.split(/\n\s*\n/).filter((p) => p.trim()).length}`),
  t('line-counter', 'Line Counter', 'Count lines, blank lines and the longest line', (s) => {
    const l = lines(s);
    return `Lines: ${l.length}\nNon-empty: ${l.filter((x) => x.trim()).length}\nBlank: ${l.filter((x) => !x.trim()).length}\nLongest line: ${Math.max(...l.map((x) => x.length))} characters`;
  }),
  t('extract-mentions', 'Extract Mentions', 'Collect @mentions from text', (s) => uniq(s.match(/(?<![\w.])@[A-Za-z0-9_]{1,30}/g) || []).join('\n')),
  t('extract-phone-numbers', 'Extract Phone Numbers', 'List the phone numbers found in a block of text', (s) => uniq((s.match(/(?<!\w)\+?\d[\d\s().-]{7,}\d(?!\w)/g) || []).map((p) => p.trim())).join('\n')),
  t('strip-html-tags', 'Strip HTML Tags', 'Remove markup and keep the text', (s) => new DOMParser().parseFromString(s.replace(/<(br|\/p|\/div|\/li|\/h\d)\s*\/?>/gi, '$&\n'), 'text/html').body.textContent!.replace(/\n{3,}/g, '\n\n').trim()),
  t('smart-quotes', 'Smart Quotes', 'Switch between straight and curly quotes', (s, o) =>
    o.dir === 'Curly to straight' ? s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
      : s.replace(/(^|[\s([{])"/g, '$1“').replace(/"/g, '”').replace(/(^|[\s([{])'/g, '$1‘').replace(/'/g, '’'), { options: [sel('dir', 'Direction', ['Straight to curly', 'Curly to straight'])] }),
  t('text-cleaner', 'Text Cleaner', 'Trim, collapse spaces, drop blank lines and odd characters', (s, o) => {
    let out = s;
    if (o.invisible) out = out.replace(/[​-‍﻿­]/g, '').replace(/ /g, ' ');
    if (o.quotes) out = out.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
    let l = lines(out);
    if (o.trim) l = l.map((x) => x.trim());
    if (o.spaces) l = l.map((x) => x.replace(/[ \t]{2,}/g, ' '));
    if (o.blank) l = l.filter((x) => x.trim());
    if (o.dedupe) l = uniq(l);
    return l.join('\n');
  }, { options: [bool('trim', 'Trim lines', true), bool('spaces', 'Collapse spaces', true), bool('blank', 'Remove blank lines'), bool('dedupe', 'Remove duplicate lines'), bool('quotes', 'Straighten quotes'), bool('invisible', 'Remove invisible characters', true)] }),
  t('duplicate-word-finder', 'Duplicate Word Finder', 'Catch doubled words like "the the"', (s) => {
    const hits = [...s.matchAll(/\b([\p{L}']+)\s+\1\b/giu)].map((m) => `"${m[0]}" at character ${m.index}`);
    return hits.length ? hits.join('\n') : 'No doubled words found';
  }),
  t('repeated-phrase-finder', 'Repeated Phrase Finder', 'Find phrases you have used more than once', (s, o) => {
    const w = s.toLowerCase().match(/[\p{L}\p{N}']+/gu) || [], n = Number(o.words) || 3, c = new Map<string, number>();
    for (let i = 0; i + n <= w.length; i++) { const k = w.slice(i, i + n).join(' '); c.set(k, (c.get(k) || 0) + 1); }
    const hits = [...c].filter(([, v]) => v > 1).sort((a, b) => b[1] - a[1]).slice(0, 200);
    return hits.length ? hits.map(([k, v]) => `${v}x\t${k}`).join('\n') : 'No repeated phrases of that length';
  }, { options: [num('words', 'Words per phrase', 3, 2, 8)] }),
  t('markdown-to-html', 'Markdown to HTML', 'Convert Markdown to sanitized HTML', async (s) => {
    const [{ marked }, { default: purify }] = await Promise.all([import('marked'), import('dompurify')]);
    return purify.sanitize(await marked.parse(s)).trim();
  }),
  t('html-to-markdown', 'HTML to Markdown', 'Convert HTML back to Markdown', (s) => toMd(new DOMParser().parseFromString(s, 'text/html').body).replace(/[ \t]+\n/g, (m) => (m.startsWith('  ') ? '  \n' : '\n')).replace(/\n{3,}/g, '\n\n').trim()),
  t('markdown-toc', 'Markdown Table of Contents', 'Build a linked contents list from headings', (s) => {
    const heads = [...s.replace(/```[\s\S]*?```/g, '').matchAll(/^(#{1,6})\s+(.+?)\s*#*$/gm)];
    if (!heads.length) return 'No headings found';
    const top = Math.min(...heads.map((h) => h[1].length));
    return heads.map((h) => `${'  '.repeat(h[1].length - top)}- [${h[2]}](#${slug(h[2])})`).join('\n');
  }),
  t('markdown-link-extractor', 'Markdown Link Extractor', 'List every link and image in a Markdown file', (s) =>
    [...s.matchAll(/(!?)\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g)].map((m) => `${m[1] ? 'image' : 'link'}\t${m[2] || '(no text)'}\t${m[3]}`).join('\n') || 'No links found'),
  t('bold-text-generator', 'Bold Text Generator', 'Unicode bold letters that paste anywhere', (s) => shift(s, 0x1d400, 0x1d41a, 0x1d7ce)),
  t('italic-text-generator', 'Italic Text Generator', 'Unicode italic letters that paste anywhere', (s) => shift(s, 0x1d434, 0x1d44e, 0, { h: 'ℎ' })),
  t('cursive-text-generator', 'Cursive Text Generator', 'Unicode script letters that paste anywhere', (s) => shift(s, 0x1d4d0, 0x1d4ea)),
  t('bubble-text', 'Bubble Text', 'Circled letters and digits', (s) => shift(s, 0x24b6, 0x24d0, 0, BUBBLE_DIGITS)),
  t('small-caps-text', 'Small Caps Text', 'Unicode small capitals', (s) => [...s].map((c) => (c >= 'a' && c <= 'z' ? [...SMALL][c.charCodeAt(0) - 97] : c)).join('')),
  t('strikethrough-text', 'Strikethrough Text', 'Strike through text with combining characters', (s) => [...s].map((c) => (c === '\n' ? c : c + '̶')).join('')),
  t('upside-down-text', 'Upside Down Text', 'Flip text upside down', (s) => lines(s).map((l) => [...l.toLowerCase()].reverse().map((c) => FLIP[c] ?? c).join('')).join('\n')),
  t('fancy-to-plain-text', 'Fancy to Plain Text', 'Convert decorative Unicode lettering to ordinary characters', (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, ''), { keywords: ['fancy text generator', 'unstyle'] }),

  so('social-character-counter', 'Social Character Counter', 'Check a post against common platform limits', (s) => {
    const n = [...s].length;
    return [`Characters: ${n}`, '', ...LIMITS.map(([name, max]) => `${n <= max ? 'OK  ' : 'OVER'}  ${name}: ${n}/${max}${n > max ? ` (${n - max} too many)` : ''}`), '', 'Limits change. Check the platform before relying on these.'].join('\n');
  }),
  so('hashtag-formatter', 'Hashtag Formatter', 'Turn words or phrases into clean hashtags', (s) =>
    uniq(s.split(/[\n,]+/).map((x) => x.replace(/^#/, '').trim()).filter(Boolean).map((x) => '#' + (x.match(/[\p{L}\p{N}]+/gu) || []).map((w, i) => (i ? cap(w) : w)).join(''))).join(' ')),
  so('line-break-formatter', 'Line Break Formatter', 'Stop social apps from collapsing your paragraph spacing', (s) => lines(s).map((l) => (l.trim() ? l.trimEnd() : '⠀')).join('\n')),
  so('caption-formatter', 'Caption Formatter', 'Tidy a caption and move hashtags to the end', (s) => {
    const tags = uniq(s.match(/#[\p{L}\p{N}_]+/gu) || []);
    const body = lines(s.replace(/#[\p{L}\p{N}_]+/gu, '')).map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return body.split('\n').map((l) => l || '⠀').join('\n') + (tags.length ? '\n⠀\n' + tags.join(' ') : '');
  }),
  so('thread-splitter', 'Thread Splitter', 'Split long text into numbered posts', (s, o) => {
    const limit = Math.max(40, Number(o.limit) || 280) - (o.numbering ? 8 : 0);
    const chunks: string[] = [];
    let cur = '';
    for (const sentence of s.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]*\s*|.+$/g) || []) {
      for (const w of (cur + sentence).length <= limit ? [sentence] : sentence.split(/(?<=\s)/)) {
        if ((cur + w).length > limit && cur) { chunks.push(cur.trim()); cur = ''; }
        cur += w;
      }
    }
    if (cur.trim()) chunks.push(cur.trim());
    return chunks.map((c, i) => (o.numbering ? `${c} ${i + 1}/${chunks.length}` : c)).join('\n\n---\n\n');
  }, { options: [num('limit', 'Characters per post', 280, 40, 5000), bool('numbering', 'Number the posts', true)] }),

  sec('encrypt-text', 'Encrypt Text', 'Password-encrypt text with AES-256-GCM', async (s, o) => {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(needPass(o), salt), enc.encode(s)));
    const all = new Uint8Array([...salt, ...iv, ...ct]);
    let bin = '';
    all.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }, { options: [text('password', 'Password')] }),
  sec('decrypt-text', 'Decrypt Text', 'Decrypt text made with Encrypt Text', async (s, o) => {
    const pass = needPass(o);
    const all = Uint8Array.from(atob(s.replace(/\s+/g, '')), (c) => c.charCodeAt(0));
    if (all.length < 29) throw new Error('That is too short to be an encrypted message');
    try {
      return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(16, 28) }, await aesKey(pass, all.slice(0, 16)), all.slice(28)));
    } catch { throw new Error('Wrong password, or the message was changed'); }
  }, { options: [text('password', 'Password')] }),
];
