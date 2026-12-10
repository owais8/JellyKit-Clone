import { afterEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { parseCsv, toCsv } from '../lib/csv';
import { contrast, hexToRgb, rgbToHex, rgbToHsl } from '../lib/color';
import { diffLines } from '../lib/diff';
import * as A from '../lib/audio';
import { encodeGif } from '../lib/gif';
import { categories, search, toolById, tools } from '../tools/registry';
import type { CalcTool, TransformTool, UnitTool } from '../tools/types';
import { CFG as PDF, parseRanges } from '../tools/custom/PdfTools';

const defaults = (t: TransformTool) => Object.fromEntries((t.options || []).map((o) => [o.key, o.default]));
const run = async (id: string, input = '', opts: Record<string, unknown> = {}) => { const t = toolById.get(id) as TransformTool; return String(await t.run(input, { ...defaults(t), ...opts })); };
const calc = (id: string, vals?: Record<string, number>) => { const t = toolById.get(id) as CalcTool; return Object.fromEntries(t.compute(vals || Object.fromEntries(t.fields.map((f) => [f.key, f.default]))).map((r) => [r.label, r.value.replace(/,/g, '')])); };

afterEach(() => vi.restoreAllMocks());

describe('catalogue', () => {
  it('has unique ids and complete entries', () => {
    expect(new Set(tools.map((t) => t.id)).size).toBe(tools.length);
    const cats = new Set(categories.map((c) => c.id));
    for (const t of tools) { expect(t.name, t.id).toBeTruthy(); expect(t.desc.length, t.id).toBeGreaterThan(8); expect(cats.has(t.category), t.id).toBe(true); }
  });
  it('every category has tools', () => { for (const c of categories) expect(tools.some((t) => t.category === c.id), c.id).toBe(true); });
  it('search finds tools by name and keyword', () => {
    expect(search('merge pdf')[0].id).toBe('merge-pdf');
    expect(search('sha').some((t) => t.id === 'hash-generator')).toBe(true);
    expect(search('zzzz-no-such-tool')).toEqual([]);
  });
});

describe('libraries', () => {
  it('parses and writes CSV with quotes, commas and newlines', () => {
    const rows = [['name', 'note'], ['Ada, L', 'said "hi"'], ['Lin', 'two\nlines']];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
    expect(parseCsv('a\tb\n1\t2', '\t')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('converts and compares colours', () => {
    expect(hexToRgb('#fff')).toEqual([255, 255, 255]);
    expect(rgbToHex([194, 57, 26])).toBe('#c2391a');
    expect(rgbToHsl([255, 0, 0])).toEqual([0, 100, 50]);
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(hexToRgb('nope')).toBeNull();
  });
  it('diffs lines', () => {
    expect(diffLines('a\nb\nc', 'a\nx\nc').map((l) => l.type + l.text)).toEqual(['samea', 'delb', 'addx', 'samec']);
  });
  it('reads PDF page ranges', () => {
    expect(parseRanges('1-3, 5, 8-', 10)).toEqual([0, 1, 2, 4, 7, 8, 9]);
    expect(() => parseRanges('12', 10)).toThrow();
    expect(() => parseRanges('', 10)).toThrow();
  });
});

describe('text and developer tools', () => {
  it('changes case', async () => {
    expect(await run('camel-case', 'hello big world')).toBe('helloBigWorld');
    expect(await run('snake-case', 'helloBigWorld')).toBe('hello_big_world');
    expect(await run('slugify', 'Héllo, Wörld!')).toBe('hello-world');
  });
  it('handles lines', async () => {
    expect(await run('remove-duplicate-lines', 'a\nb\na')).toBe('a\nb');
    expect(await run('sort-lines', 'b10\nb9\na', { order: 'Natural' })).toBe('a\nb9\nb10');
    expect(await run('extract-emails', 'mail a@b.co or c@d.org, a@b.co')).toBe('a@b.co\nc@d.org');
  });
  it('formats and converts JSON', async () => {
    expect(await run('json-formatter', '{"a":[1,2]}')).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}');
    expect(await run('json-minifier', '{ "a" : 1 }')).toBe('{"a":1}');
    expect(JSON.parse(await run('yaml-to-json', 'a: 1\nb: [x, y]'))).toEqual({ a: 1, b: ['x', 'y'] });
    expect(JSON.parse(await run('json-unflatten', await run('json-flatten', '{"a":{"b":[1,2]},"c":3}')))).toEqual({ a: { b: [1, 2] }, c: 3 });
    expect(await run('json-path', '{"items":[{"n":1},{"n":2}]}', { path: 'items[*].n' })).toBe('[\n  1,\n  2\n]');
    expect(await run('json-to-typescript', '{"id":1,"tags":["a"]}')).toContain('tags: string[];');
    await expect(run('json-formatter', '{"a":')).rejects.toThrow();
  });
  it('encodes and decodes', async () => {
    const text = 'héllo 😊';
    expect(await run('base64-decode', await run('base64-encode', text))).toBe(text);
    expect(await run('hex-decode', await run('hex-encode', text))).toBe(text);
    expect(await run('url-decode', await run('url-encode', 'a b&c'))).toBe('a b&c');
    expect(await run('base32-encoder', 'foobar')).toBe('MZXW6YTBOI======');
    expect(await run('morse-code', 'sos')).toBe('... --- ...');
  });
  it('hashes with known answers', async () => {
    expect(await run('hash-generator', 'abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(await run('hash-generator', 'abc', { algorithm: 'SHA-1' })).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
  });
  it('works with CSV', async () => {
    expect(JSON.parse(await run('csv-to-json', 'a,b\n1,"x,y"'))).toEqual([{ a: '1', b: 'x,y' }]);
    expect(await run('json-to-csv', '[{"a":1,"b":"x,y"}]')).toBe('a,b\n1,"x,y"');
    expect(await run('duplicate-row-remover', 'a\n1\n1\n2')).toBe('a\n1\n2');
    expect(await run('csv-to-sql', "id,name\n1,O'Neil")).toBe("INSERT INTO my_table (id, name) VALUES (1, 'O''Neil');");
  });
  it('does network maths', async () => {
    const s = await run('subnet-calculator', '192.168.1.10/24');
    expect(s).toContain('Network: 192.168.1.0');
    expect(s).toContain('Broadcast: 192.168.1.255');
    expect(s).toContain('Usable hosts: 254');
    expect(await run('ip-range-to-cidr', '10.0.0.0 - 10.0.0.255')).toBe('10.0.0.0/24');
    expect(await run('cidr-splitter', '10.0.0.0/24', { prefix: 26 })).toBe('10.0.0.0/26\n10.0.0.64/26\n10.0.0.128/26\n10.0.0.192/26');
    expect(await run('ipv6-calculator', '2001:db8::1/64')).toContain('Network: 2001:db8::/64');
    expect(await run('chmod-calculator', 'rwxr-xr-x')).toContain('Octal: 755');
  });
  it('parses versions, branches and commits', async () => {
    expect(await run('semver-calculator', '1.4.2')).toBe('Patch: 1.4.3\nMinor: 1.5.0\nMajor: 2.0.0');
    expect(await run('git-branch-name', 'Fix: Login bug #42')).toBe('feature/fix-login-bug-42');
    expect(await run('conventional-commit', 'add login page.')).toBe('feat: add login page');
  });
  it('signs a JWT that its own decoder reads', async () => {
    const token = await run('jwt-generator', '{"sub":"123"}');
    expect(token.split('.')).toHaveLength(3);
    expect(await run('jwt-decoder', token)).toContain('"sub": "123"');
  });
});

describe('security tools', () => {
  it('matches the RFC 6238 one-time-code vectors', async () => {
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    vi.spyOn(Date, 'now').mockReturnValue(59_000);
    expect((await run('totp-generator', '', { secret, digits: '8' })).slice(0, 8)).toBe('94287082');
    vi.spyOn(Date, 'now').mockReturnValue(1_111_111_109_000);
    expect((await run('totp-generator', '', { secret, digits: '8' })).slice(0, 8)).toBe('07081804');
  });
  it('encrypts and decrypts text, and rejects a wrong password', async () => {
    const secret = await run('encrypt-text', 'private note ✓', { password: 'pw' });
    expect(secret).not.toContain('private');
    expect(await run('decrypt-text', secret, { password: 'pw' })).toBe('private note ✓');
    await expect(run('decrypt-text', secret, { password: 'wrong' })).rejects.toThrow(/Wrong password/);
  });
  it('generates passwords of the requested shape', async () => {
    const out = (await run('password-generator', '', { length: 24, count: 3, symbols: false })).split('\n').slice(0, 3);
    expect(out).toHaveLength(3);
    for (const p of out) expect(p).toMatch(/^[A-Za-z0-9]{24}$/);
    expect((await run('passphrase-generator', '', { words: 5, count: 1 })).split('\n')[0].split('-')).toHaveLength(5);
  });
});

describe('numbers', () => {
  it('computes loans, interest and margins', () => {
    expect(calc('loan-calculator')['Monthly payment']).toBe('1610.75');
    expect(calc('compound-interest')['Final balance']).toBe('54713.58');
    expect(calc('profit-margin-calculator').Margin).toBe('40%');
    expect(calc('break-even-calculator')['Break-even units']).toBe('2000');
    expect(calc('aspect-ratio-calculator').Ratio).toBe('16:9');
  });
  it('converts units', () => {
    const conv = (id: string, v: number, from: string, to: string) => { const t = toolById.get(id) as UnitTool; return t.units[to].fromBase(t.units[from].toBase(v)); };
    expect(conv('temperature-converter', 100, 'Celsius', 'Fahrenheit')).toBeCloseTo(212, 6);
    expect(conv('temperature-converter', 0, 'Celsius', 'Kelvin')).toBeCloseTo(273.15, 6);
    expect(conv('length-converter', 1, 'Mile', 'Kilometre')).toBeCloseTo(1.609344, 9);
    expect(conv('data-size-converter', 1, 'Gibibyte (GiB)', 'Mebibyte (MiB)')).toBe(1024);
  });
  it('does exact arithmetic', async () => {
    expect(await run('fraction-calculator', '1/2 + 3/4')).toContain('Result: 5/4');
    expect(await run('gcd-lcm', '12 18 30')).toBe('GCD: 6\nLCM: 180');
    expect(await run('prime-checker', '97')).toBe('97 is prime');
    expect(await run('prime-checker', '360')).toContain('2 x 2 x 2 x 3 x 3 x 5');
    expect(await run('factorial-calculator', '20')).toContain('2432902008176640000');
    expect(await run('roman-numerals', '2026\nMCMXCIV')).toBe('2026 = MMXXVI\nMCMXCIV = 1994');
    expect(await run('number-to-words', '1250013')).toBe('one million two hundred fifty thousand thirteen');
  });
  it('evaluates expressions', async () => {
    const out = (await run('scientific-calculator', '2^10 + sqrt(144)\n-2^2\nsin(30) * 2\nr = 5\npi r^2\n5! + ncr(10, 3)', { angle: 'Degrees' })).split('\n');
    expect(out[0]).toMatch(/= 1036$/);
    expect(out[1]).toMatch(/= -4$/);
    expect(out[2]).toMatch(/= 1$/);
    expect(out[4]).toMatch(/= 78\.539816/);
    expect(out[5]).toMatch(/= 240$/);
  });
  it('summarizes data', async () => {
    expect(await run('standard-deviation', '2 4 4 4 5 5 7 9')).toContain('Population SD: 2');
    expect(await run('average-calculator', '4, 8, 15, 16, 23, 42')).toContain('Median: 15.5');
  });
});

describe('audio and GIF', () => {
  const tone = (sec: number): A.Clip => ({ sr: 44100, ch: [Float32Array.from({ length: sec * 44100 }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / 44100) * 0.5)] });
  it('edits clips to the expected length and level', () => {
    const c = tone(2);
    expect(A.seconds(A.trim(c, 0.5, 1.5))).toBeCloseTo(1, 3);
    expect(A.seconds(A.speed(c, 2))).toBeCloseTo(1, 3);
    expect(A.seconds(A.stretch(c, 1.5))).toBeCloseTo(2 / 1.5, 2);
    expect(A.seconds(A.pitch(c, 12))).toBeCloseTo(2, 2);
    expect(A.stats(A.gain(c, 6)).peakDb).toBeCloseTo(-0.02, 1);
    expect(A.stats(A.normalize(A.gain(c, -20), -1)).peakDb).toBeCloseTo(-1, 2);
    expect(A.reverse({ sr: 8000, ch: [Float32Array.from([1, 2, 3])] }).ch[0]).toEqual(Float32Array.from([3, 2, 1]));
    expect(A.seconds(A.join([tone(1), tone(1)]))).toBeCloseTo(2, 3);
    expect(A.seconds(A.dtmf('159', 100, 50))).toBeCloseTo(0.45, 3);
  });
  it('writes a valid WAV header', async () => {
    const blob = A.encodeWav(tone(1)), head = new DataView(await blob.slice(0, 44).arrayBuffer());
    expect(blob.size).toBe(44 + 44100 * 2);
    expect(String.fromCharCode(head.getUint8(0), head.getUint8(1), head.getUint8(2), head.getUint8(3))).toBe('RIFF');
    expect(head.getUint32(24, true)).toBe(44100);
  });
  it('encodes a GIF', async () => {
    const frame = (v: number) => ({ width: 4, height: 4, data: Uint8ClampedArray.from({ length: 64 }, (_, i) => (i % 4 === 3 ? 255 : v)) }) as unknown as ImageData;
    const bytes = new Uint8Array(await encodeGif([frame(0), frame(255)], 100).arrayBuffer());
    expect(String.fromCharCode(...bytes.slice(0, 6))).toBe('GIF89a');
    expect(bytes[bytes.length - 1]).toBe(0x3b);
  });
});

describe('PDF operations', () => {
  const make = async (pages: number, name: string) => { const d = await PDFDocument.create(); for (let i = 0; i < pages; i++) d.addPage([612, 792]); d.setTitle('Secret title'); return new File([(await d.save()) as BlobPart], name, { type: 'application/pdf' }); };
  const fields = (mode: string) => Object.fromEntries((PDF[mode].fields || []).map((f) => [f.key, f.def]));
  const out = async (mode: string, files: File[], over: Record<string, string> = {}) => { const r = await PDF[mode].run(files, { ...fields(mode), ...over }); return { ...r, doc: r.bytes ? await PDFDocument.load(r.bytes) : null }; };

  it('merges, extracts, deletes, reverses and duplicates', async () => {
    const a = await make(5, 'a.pdf'), b = await make(3, 'b.pdf');
    expect((await out('merge', [a, b])).doc!.getPageCount()).toBe(8);
    expect((await out('extract', [a], { ranges: '2-3,5' })).doc!.getPageCount()).toBe(3);
    expect((await out('delete', [a], { ranges: '1' })).doc!.getPageCount()).toBe(4);
    expect((await out('duplicate', [a], { ranges: '1', copies: '2' })).doc!.getPageCount()).toBe(7);
    expect((await out('interleave', [a, b])).doc!.getPageCount()).toBe(8);
    expect((await out('odd-even', [a])).doc!.getPageCount()).toBe(3);
    await expect(out('delete', [a], { ranges: '1-5' })).rejects.toThrow();
  });
  it('rotates, resizes, crops and adds margins', async () => {
    const a = await make(2, 'a.pdf');
    expect((await out('rotate', [a])).doc!.getPage(0).getRotation().angle).toBe(90);
    const resized = (await out('resize', [a])).doc!.getPage(0).getSize();
    expect(Math.round(resized.width)).toBe(595);
    expect(Math.round((await out('margins', [a])).doc!.getPage(0).getSize().width)).toBe(684);
    expect(Math.round((await out('crop', [a])).doc!.getPage(0).getSize().width)).toBe(540);
  });
  it('splits, makes booklets and n-up sheets', async () => {
    const a = await make(5, 'a.pdf');
    expect((await out('split', [a], { every: '2' })).files).toHaveLength(3);
    expect((await out('booklet', [a])).doc!.getPageCount()).toBe(4);
    expect((await out('n-up', [a])).doc!.getPageCount()).toBe(3);
  });
  it('stamps and cleans documents', async () => {
    const a = await make(3, 'a.pdf');
    for (const mode of ['watermark', 'page-numbers', 'bates']) expect((await out(mode, [a])).doc!.getPageCount(), mode).toBe(3);
    expect((await out('remove-metadata', [a])).doc!.getTitle() || '').toBe('');
    expect((await out('inspect', [a])).text).toContain('Pages: 3');
  });
});

describe('robustness', () => {
  it('no text tool crashes with an internal error on awkward input', async () => {
    const inputs = ['', '   ', '<b>x</b>', '{"a":', 'Héllo 👩‍👩‍👧 مرحبا', '%%%((([[[', 'x\n'.repeat(2000)];
    const bad: string[] = [];
    for (const t of tools) {
      if (t.kind !== 'transform') continue;
      for (const input of t.input === false ? [''] : inputs) {
        try { await t.run(input, defaults(t)); }
        catch (e) {
          const needsBrowser = e instanceof ReferenceError && /DOMParser|navigator|document|screen|matchMedia|innerWidth|devicePixelRatio/.test(String(e)) || /purify.sanitize/.test(String(e));
          if (!needsBrowser && (e instanceof ReferenceError || e instanceof RangeError || /Cannot read prop|is not a function|is not iterable|undefined is not/.test(String(e)))) bad.push(`${t.id}: ${String(e).slice(0, 80)}`);
        }
      }
    }
    expect(bad).toEqual([]);
  }, 60_000);
  it('calculators never throw on zero or negative input', () => {
    for (const t of tools) if (t.kind === 'calc') for (const v of [0, -5, 1e12]) expect(() => t.compute(Object.fromEntries(t.fields.map((f) => [f.key, v]))), t.id).not.toThrow();
  });
});

describe('LaTeX subset', () => {
  it('converts document structure', async () => {
    const { latexToHtml } = await import('../lib/latex');
    const { html, warnings, title } = latexToHtml(String.raw`\documentclass{article}
\title{My \LaTeX{} Paper}
\begin{document}
\maketitle
\section{Intro}
Some \textbf{bold} and \emph{soft} text with 5\% and a dash -- here.

Second paragraph\footnote{A note.}.
\subsection{Deeper}
\begin{itemize}
  \item One
  \item Two
\end{itemize}
\begin{tabular}{lr}
a & 1 \\
b & 2 \\
\end{tabular}
\end{document}`);
    expect(title).toBe('My LaTeX Paper');
    expect(html).toContain('<h1>My LaTeX Paper</h1>');
    expect(html).toMatch(/<h2 id="s1"><span class="num">1<\/span> Intro<\/h2>/);
    expect(html).toMatch(/<h3 id="s2"><span class="num">1\.1<\/span> Deeper<\/h3>/);
    expect(html).toContain('<b>bold</b>');
    expect(html).toContain('<em>soft</em>');
    expect(html).toContain('5%');
    expect(html).toContain('–');
    expect(html).toContain('<ul><li><p>One</p></li><li><p>Two</p></li></ul>');
    expect((html.match(/<tr>/g) || []).length).toBe(2);
    expect(html).toContain('<ol class="notes"><li>A note.</li></ol>');
    expect(warnings).toEqual([]);
  });
  it('numbers equations and resolves references', async () => {
    const { latexToHtml } = await import('../lib/latex');
    const { html } = latexToHtml(String.raw`\begin{equation} a = b \label{eq:one} \end{equation} See \eqref{eq:one} and \ref{missing}.`);
    expect(html).toContain('<span class="eqno">(1)</span>');
    expect(html).toContain('See (1)');
    expect(html).toContain('class="missing"');
  });
  it('builds MathML for common maths', async () => {
    const { mathml } = await import('../lib/latex');
    expect(mathml(String.raw`\frac{a}{b}`, false)).toContain('<mfrac><mrow><mi>a</mi></mrow><mrow><mi>b</mi></mrow></mfrac>');
    expect(mathml('x^2_i', false)).toContain('<msubsup><mi>x</mi><mi>i</mi><mn>2</mn></msubsup>');
    expect(mathml(String.raw`\sum_{i=1}^{n} i`, true)).toContain('<munderover><mo>∑</mo>');
    expect(mathml(String.raw`\sqrt[3]{x}`, false)).toContain('<mroot>');
    expect(mathml(String.raw`\alpha \leq 3.14`, false)).toContain('<mi>α</mi><mo>≤</mo><mn>3.14</mn>');
    expect(mathml(String.raw`\begin{pmatrix} a & b \\ c & d \end{pmatrix}`, true)).toMatch(/<mtable><mtr><mtd><mi>a<\/mi><\/mtd><mtd><mi>b<\/mi><\/mtd><\/mtr><mtr>/);
    expect(mathml(String.raw`\mathbb{R}`, false)).toContain('ℝ');
    const seen: string[] = [];
    mathml(String.raw`\notacommand`, false, (w) => seen.push(w));
    expect(seen).toHaveLength(1);
  });
  it('reports what it cannot handle and survives broken input', async () => {
    const { latexToHtml } = await import('../lib/latex');
    expect(latexToHtml(String.raw`\weirdcommand{kept text}`).warnings).toContain('\\weirdcommand');
    expect(latexToHtml(String.raw`\weirdcommand{kept text}`).html).toContain('kept text');
    for (const bad of ['{', '}', '$', '$$', '\\', '\\begin{itemize}', '\\frac{', '\\begin{tabular}{l} a & ', '\\[ x^', '%']) expect(() => latexToHtml(bad), bad).not.toThrow();
  });
});

describe('PDF image prediction', () => {
  it('reverses PNG row filters', async () => {
    const { unpredict } = await import('../tools/custom/PdfExtra');
    // Two rows of three grey pixels. Row 1 uses Sub, row 2 uses Up.
    expect([...unpredict(Uint8Array.from([1, 10, 5, 5, 2, 1, 1, 1]), 15, 1, 8, 3)]).toEqual([10, 15, 20, 11, 16, 21]);
    expect([...unpredict(Uint8Array.from([10, 5, 5]), 2, 1, 8, 3)]).toEqual([10, 15, 20]);
    expect([...unpredict(Uint8Array.from([7, 8]), 1, 1, 8, 2)]).toEqual([7, 8]);
  });
});
