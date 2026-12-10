import { maker, type Tool } from '../types';
import { randInt } from '../../lib/util';

const s = maker('security');
const pick = (set: string, n: number) => Array.from({ length: n }, () => set[randInt(set.length)]).join('');
const count = (o: Record<string, any>, max = 200) => Math.max(1, Math.min(Number(o.count) || 1, max));
const len = (o: Record<string, any>, max = 512) => Math.max(1, Math.min(Number(o.length) || 1, max));
const countOpt = { key: 'count', label: 'How many', type: 'number' as const, default: 5, min: 1, max: 200 };

function strength(p: string) {
  if (!p) return '';
  let pool = 0;
  if (/[a-z]/.test(p)) pool += 26;
  if (/[A-Z]/.test(p)) pool += 26;
  if (/\d/.test(p)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(p)) pool += 33;
  const bits = Math.round(p.length * Math.log2(pool || 1));
  const verdict = bits < 40 ? 'Weak' : bits < 60 ? 'Fair' : bits < 80 ? 'Strong' : 'Very strong';
  return [
    `Length: ${p.length}`,
    `Character pool: ${pool}`,
    `Entropy (upper bound): ${bits} bits`,
    `Verdict: ${verdict}`,
    '',
    'This estimate assumes random characters. Dictionary words, names and reused passwords are far weaker than the number suggests.',
  ].join('\n');
}

export const securityTools: Tool[] = [
  s('password-generator', 'Password Generator', 'Strong random passwords from the system CSPRNG', (_, o) => {
    const set = (o.lower ? 'abcdefghijklmnopqrstuvwxyz' : '') + (o.upper ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : '') + (o.digits ? '0123456789' : '') + (o.symbols ? '!@#$%^&*()-_=+[]{};:,.?' : '');
    if (!set) throw new Error('Turn on at least one character set');
    const n = len(o, 128);
    return Array.from({ length: count(o) }, () => pick(set, n)).join('\n') + `\n\nEntropy per password: ${Math.round(n * Math.log2(set.length))} bits`;
  }, { input: false, options: [
    { key: 'length', label: 'Length', type: 'number', default: 20, min: 4, max: 128 },
    countOpt,
    { key: 'lower', label: 'a-z', type: 'boolean', default: true },
    { key: 'upper', label: 'A-Z', type: 'boolean', default: true },
    { key: 'digits', label: '0-9', type: 'boolean', default: true },
    { key: 'symbols', label: 'Symbols', type: 'boolean', default: true },
  ] }),
  s('random-string', 'Random String Generator', 'Generate strings from an alphabet you define', (_, o) => {
    const set = [...new Set(String(o.alphabet))].join('');
    if (set.length < 2) throw new Error('The alphabet needs at least two different characters');
    return Array.from({ length: count(o) }, () => pick(set, len(o))).join('\n');
  }, { input: false, options: [
    { key: 'alphabet', label: 'Alphabet', type: 'text', default: 'abcdefghijklmnopqrstuvwxyz0123456789' },
    { key: 'length', label: 'Length', type: 'number', default: 16, min: 1, max: 512 },
    countOpt,
  ] }),
  s('nanoid-generator', 'Nano ID Generator', 'Short URL-safe random IDs', (_, o) =>
    Array.from({ length: count(o) }, () => pick('useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict', len(o, 64))).join('\n'), {
    input: false, options: [{ key: 'length', label: 'Length', type: 'number', default: 21, min: 2, max: 64 }, countOpt],
  }),
  s('secret-key-generator', 'Secret Key Generator', 'Random keys as hex, Base64 or Base64URL', (_, o) => {
    const b = crypto.getRandomValues(new Uint8Array(Number(o.bits) / 8));
    if (o.format === 'Hex') return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    const b64 = btoa(String.fromCharCode(...b));
    return o.format === 'Base64' ? b64 : b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }, { input: false, options: [
    { key: 'bits', label: 'Bits', type: 'select', default: '256', choices: ['128', '192', '256', '512'] },
    { key: 'format', label: 'Format', type: 'select', default: 'Hex', choices: ['Hex', 'Base64', 'Base64URL'] },
  ] }),
  s('pin-generator', 'PIN Generator', 'Generate digit-only codes of any length', (_, o) =>
    Array.from({ length: count(o) }, () => pick('0123456789', len(o, 32))).join('\n'), {
    input: false, options: [{ key: 'length', label: 'Digits', type: 'number', default: 6, min: 3, max: 32 }, countOpt],
  }),
  s('password-strength', 'Password Strength', 'Entropy estimate for a password. Nothing is sent anywhere', strength, { placeholder: 'Type a password to estimate it' }),
  s('text-redactor', 'Text Redactor', 'Black out emails, phone numbers and card numbers', (x, o) => {
    let out = x;
    if (o.emails) out = out.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[EMAIL]');
    if (o.cards) out = out.replace(/\b(?:\d[ -]?){13,19}\b/g, '[CARD]');
    if (o.phones) out = out.replace(/(?<!\w)\+?\d[\d\s().-]{7,}\d(?!\w)/g, '[PHONE]');
    if (o.ips) out = out.replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[IP]');
    return out;
  }, { options: [
    { key: 'emails', label: 'Emails', type: 'boolean', default: true },
    { key: 'cards', label: 'Card numbers', type: 'boolean', default: true },
    { key: 'phones', label: 'Phone numbers', type: 'boolean', default: true },
    { key: 'ips', label: 'IP addresses', type: 'boolean', default: false },
  ] }),
];
