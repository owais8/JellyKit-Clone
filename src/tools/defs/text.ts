import { maker, type Tool } from '../types';

const t = maker('text');
const lines = (s: string) => s.split(/\r?\n/);
const words = (s: string) => (s.trim() ? s.trim().split(/\s+/) : []);
const parts = (s: string) =>
  s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => w.toLowerCase());
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const uniq = (a: string[]) => [...new Set(a)];
const mins = (n: number) => (n < 1 ? `${Math.round(n * 60)} sec` : `${Math.floor(n)} min ${Math.round((n % 1) * 60)} sec`);

const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ');

function stats(s: string) {
  const w = words(s).length;
  return [
    `Words: ${w}`,
    `Characters: ${[...s].length}`,
    `Characters (no spaces): ${[...s.replace(/\s/g, '')].length}`,
    `Bytes (UTF-8): ${new TextEncoder().encode(s).length}`,
    `Sentences: ${(s.match(/[^.!?\s][^.!?]*[.!?]+/g) || []).length}`,
    `Paragraphs: ${s.split(/\n\s*\n/).filter((p) => p.trim()).length}`,
    `Lines: ${s ? lines(s).length : 0}`,
    `Reading time: ${mins(w / 230)}`,
    `Speaking time: ${mins(w / 130)}`,
  ].join('\n');
}

export const textTools: Tool[] = [
  t('word-counter', 'Word Counter', 'Words, characters, sentences and reading time', stats, { keywords: ['count', 'character counter', 'reading time'] }),
  t('uppercase', 'UPPERCASE', 'Convert text to upper case', (s) => s.toUpperCase()),
  t('lowercase', 'lowercase', 'Convert text to lower case', (s) => s.toLowerCase()),
  t('title-case', 'Title Case', 'Capitalize the first letter of every word', (s) =>
    s.toLowerCase().replace(/(^|[\s\-_/(])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())),
  t('sentence-case', 'Sentence case', 'Capitalize the first letter of every sentence', (s) =>
    s.toLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)(\p{L})/gu, (_, a, b) => a + b.toUpperCase())),
  t('camel-case', 'camelCase', 'Convert words to camelCase, one result per line', (s) =>
    lines(s).map((l) => parts(l).map((w, i) => (i ? cap(w) : w)).join('')).join('\n')),
  t('pascal-case', 'PascalCase', 'Convert words to PascalCase, one result per line', (s) =>
    lines(s).map((l) => parts(l).map(cap).join('')).join('\n')),
  t('snake-case', 'snake_case', 'Convert words to snake_case, one result per line', (s) =>
    lines(s).map((l) => parts(l).join('_')).join('\n')),
  t('kebab-case', 'kebab-case', 'Convert words to kebab-case, one result per line', (s) =>
    lines(s).map((l) => parts(l).join('-')).join('\n')),
  t('constant-case', 'CONSTANT_CASE', 'Convert words to CONSTANT_CASE, one result per line', (s) =>
    lines(s).map((l) => parts(l).join('_').toUpperCase()).join('\n')),
  t('slugify', 'Slug Generator', 'Turn a title into a URL-safe slug', (s) =>
    lines(s).map((l) => l.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).join('\n')),
  t('remove-duplicate-lines', 'Remove Duplicate Lines', 'Delete repeated lines, leaving one copy of each', (s) => uniq(lines(s)).join('\n')),
  t('sort-lines', 'Sort Lines', 'Put lines in order by letter, by number or by length', (s, o) => {
    const l = lines(s);
    if (o.order === 'Length') l.sort((a, b) => a.length - b.length);
    else l.sort((a, b) => a.localeCompare(b, undefined, { numeric: o.order === 'Natural', sensitivity: 'base' }));
    return (o.descending ? l.reverse() : l).join('\n');
  }, { options: [
    { key: 'order', label: 'Order', type: 'select', default: 'Alphabetical', choices: ['Alphabetical', 'Natural', 'Length'] },
    { key: 'descending', label: 'Descending', type: 'boolean', default: false },
  ] }),
  t('reverse-lines', 'Reverse Lines', 'Turn a list upside down, last line first', (s) => lines(s).reverse().join('\n')),
  t('shuffle-lines', 'Shuffle Lines', 'Put lines in a random order', (s) => {
    const l = lines(s);
    for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    return l.join('\n');
  }),
  t('remove-empty-lines', 'Remove Empty Lines', 'Strip out lines that hold nothing but spaces', (s) => lines(s).filter((l) => l.trim()).join('\n')),
  t('trim-lines', 'Trim Lines', 'Strip leading and trailing whitespace from every line', (s) => lines(s).map((l) => l.trim()).join('\n')),
  t('number-lines', 'Number Lines', 'Prefix every line with its line number', (s) => lines(s).map((l, i) => `${i + 1}. ${l}`).join('\n')),
  t('remove-extra-spaces', 'Remove Extra Spaces', 'Collapse runs of spaces and tabs into one space', (s) =>
    lines(s).map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n')),
  t('remove-line-breaks', 'Remove Line Breaks', 'Join all lines into a single paragraph', (s) => s.replace(/\s*\r?\n\s*/g, ' ').trim()),
  t('extract-urls', 'Extract URLs', 'List the web addresses found in a block of text', (s) => uniq(s.match(/https?:\/\/[^\s<>"')\]]+/g) || []).join('\n')),
  t('extract-emails', 'Extract Emails', 'List the email addresses found in a block of text', (s) => uniq(s.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || []).join('\n')),
  t('extract-hashtags', 'Extract Hashtags', 'List the #tags used in a block of text', (s) => uniq(s.match(/#[\p{L}\p{N}_]+/gu) || []).join('\n')),
  t('extract-numbers', 'Extract Numbers', 'List every number found in text', (s) => (s.match(/-?\d+(\.\d+)?/g) || []).join('\n')),
  t('reverse-text', 'Reverse Text', 'Reverse the characters in text', (s) => [...s].reverse().join('')),
  t('word-frequency', 'Word Frequency', 'Count how often each word appears', (s) => {
    const c = new Map<string, number>();
    for (const w of s.toLowerCase().match(/[\p{L}\p{N}']+/gu) || []) c.set(w, (c.get(w) || 0) + 1);
    return [...c].sort((a, b) => b[1] - a[1]).map(([w, n]) => `${n}\t${w}`).join('\n');
  }),
  t('find-replace', 'Find and Replace', 'Replace text, with optional regular expressions', (s, o) => {
    if (!o.find) return s;
    const src = o.regex ? o.find : String(o.find).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return s.replace(new RegExp(src, o.caseSensitive ? 'g' : 'gi'), o.regex ? o.replace : () => o.replace);
  }, { options: [
    { key: 'find', label: 'Find', type: 'text', default: '' },
    { key: 'replace', label: 'Replace with', type: 'text', default: '' },
    { key: 'regex', label: 'Regex', type: 'boolean', default: false },
    { key: 'caseSensitive', label: 'Case sensitive', type: 'boolean', default: false },
  ] }),
  t('repeat-text', 'Repeat Text', 'Repeat text a number of times', (s, o) => Array(Math.min(Number(o.times) || 1, 10000)).fill(s).join(o.newline ? '\n' : ''), { options: [
    { key: 'times', label: 'Times', type: 'number', default: 3, min: 1, max: 10000 },
    { key: 'newline', label: 'One per line', type: 'boolean', default: true },
  ] }),
  t('rot13', 'ROT13', 'Shift letters by 13 places, same operation both ways', (s) =>
    s.replace(/[a-z]/gi, (c) => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - b + 13) % 26) + b); })),
  t('text-to-binary', 'Text to Binary', 'Encode text as 8-bit binary (UTF-8)', (s) =>
    [...new TextEncoder().encode(s)].map((b) => b.toString(2).padStart(8, '0')).join(' ')),
  t('binary-to-text', 'Binary to Text', 'Decode space-separated 8-bit binary', (s) => {
    const bits = s.trim().split(/\s+/).filter(Boolean);
    if (bits.some((b) => !/^[01]{1,8}$/.test(b))) throw new Error('Expected groups of up to 8 binary digits');
    return new TextDecoder().decode(Uint8Array.from(bits, (b) => parseInt(b, 2)));
  }),
  t('lorem-ipsum', 'Lorem Ipsum Generator', 'Placeholder paragraphs for layouts', (_, o) =>
    Array.from({ length: Math.min(Number(o.paragraphs) || 1, 50) }, (_, p) => {
      const n = 40 + Math.floor(Math.random() * 40);
      const w = Array.from({ length: n }, (_, i) => (p === 0 && i < 5 ? LOREM[i] : LOREM[Math.floor(Math.random() * LOREM.length)]));
      return cap(w.join(' ')) + '.';
    }).join('\n\n'), { input: false, options: [{ key: 'paragraphs', label: 'Paragraphs', type: 'number', default: 3, min: 1, max: 50 }] }),
];
