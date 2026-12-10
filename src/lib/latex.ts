/**
 * Converts a practical subset of LaTeX to HTML, with maths as MathML.
 * This is not a TeX engine: packages, custom macros and fine typesetting are out of scope.
 */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* =============================== maths =============================== */
type Tok = { k: 'cmd' | 'chr' | 'txt' | 'open' | 'close' | 'sup' | 'sub' | 'amp' | 'row'; v: string };

const GREEK: Record<string, string> = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ', rho: 'ρ', varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω', infty: '∞', partial: '∂', nabla: '∇', ell: 'ℓ', hbar: 'ℏ', emptyset: '∅', varnothing: '∅', aleph: 'ℵ', Re: 'ℜ', Im: 'ℑ', imath: 'ı', jmath: 'ȷ' };
const SYM: Record<string, string> = { cdot: '⋅', times: '×', div: '÷', pm: '±', mp: '∓', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝', ll: '≪', gg: '≫', to: '→', rightarrow: '→', leftarrow: '←', gets: '←', Rightarrow: '⇒', Leftarrow: '⇐', leftrightarrow: '↔', Leftrightarrow: '⇔', iff: '⟺', implies: '⟹', mapsto: '↦', longrightarrow: '⟶', uparrow: '↑', downarrow: '↓', in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩', setminus: '∖', forall: '∀', exists: '∃', nexists: '∄', neg: '¬', lnot: '¬', land: '∧', wedge: '∧', lor: '∨', vee: '∨', ldots: '…', dots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱', angle: '∠', perp: '⊥', parallel: '∥', mid: '∣', circ: '∘', bullet: '∙', star: '⋆', ast: '∗', oplus: '⊕', otimes: '⊗', odot: '⊙', langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉', prime: '′', degree: '°', therefore: '∴', because: '∵', top: '⊤', bot: '⊥', vdash: '⊢', models: '⊨', triangle: '△', square: '□', dagger: '†', colon: ':', lbrace: '{', rbrace: '}', vert: '|', Vert: '‖', backslash: '\\' };
const BIG: Record<string, string> = { sum: '∑', prod: '∏', coprod: '∐', int: '∫', iint: '∬', iiint: '∭', oint: '∮', bigcup: '⋃', bigcap: '⋂', bigoplus: '⨁', bigotimes: '⨂', bigvee: '⋁', bigwedge: '⋀' };
const LIMIT = new Set(['lim', 'max', 'min', 'sup', 'inf', 'limsup', 'liminf', 'argmax', 'argmin']);
const FUNC = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'coth', 'log', 'ln', 'lg', 'exp', 'det', 'dim', 'ker', 'deg', 'gcd', 'arg', 'Pr', 'hom', 'mod', ...LIMIT]);
const ACCENT: Record<string, string> = { hat: '^', widehat: '^', bar: '¯', overline: '¯', vec: '→', overrightarrow: '→', tilde: '~', widetilde: '~', dot: '˙', ddot: '¨', check: 'ˇ', breve: '˘' };
const SPACE: Record<string, string> = { ',': '0.167em', ':': '0.222em', ';': '0.278em', '!': '0', ' ': '0.33em', quad: '1em', qquad: '2em', enspace: '0.5em' };
const IGNORE = new Set(['displaystyle', 'textstyle', 'scriptstyle', 'limits', 'nolimits', 'nonumber', 'notag', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr', 'biggl', 'biggr', 'Biggl', 'Biggr', 'bigm', 'middle', 'hline', 'allowbreak']);
const TEXTY = new Set(['text', 'mbox', 'textrm', 'textbf', 'textit', 'textnormal', 'operatorname', 'mathrm', 'textsf', 'texttt']);
const DSTRUCK: Record<string, string> = { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' };
const SCRIPT: Record<string, string> = { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ' };
const alpha = (s: string, upper: number, lower: number, digit: number, special: Record<string, string> = {}) =>
  [...s].map((c) => special[c] ?? (c >= 'A' && c <= 'Z' ? String.fromCodePoint(upper + c.charCodeAt(0) - 65) : lower && c >= 'a' && c <= 'z' ? String.fromCodePoint(lower + c.charCodeAt(0) - 97) : digit && c >= '0' && c <= '9' ? String.fromCodePoint(digit + +c) : c)).join('');

function lex(s: string): Tok[] {
  const out: Tok[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') {
      const m = /^[a-zA-Z]+/.exec(s.slice(i + 1));
      if (m) {
        i += m[0].length;
        if (s[i + 1] === '*') i++;
        out.push({ k: 'cmd', v: m[0] });
        if (TEXTY.has(m[0])) {
          let j = i + 1;
          while (s[j] === ' ') j++;
          if (s[j] === '{') { let depth = 1, e = j + 1; for (; e < s.length && depth; e++) { if (s[e] === '{') depth++; else if (s[e] === '}') depth--; } out.push({ k: 'txt', v: s.slice(j + 1, e - 1) }); i = e - 1; }
        }
      } else if (s[i + 1] === '\\') { out.push({ k: 'row', v: '' }); i++; if (s[i + 1] === '[') { const e = s.indexOf(']', i); if (e > 0) i = e; } }
      else { out.push({ k: 'cmd', v: s[i + 1] ?? '' }); i++; }
    } else if (c === '{') out.push({ k: 'open', v: c });
    else if (c === '}') out.push({ k: 'close', v: c });
    else if (c === '^') out.push({ k: 'sup', v: c });
    else if (c === '_') out.push({ k: 'sub', v: c });
    else if (c === '&') out.push({ k: 'amp', v: c });
    else if (!/\s/.test(c)) out.push({ k: 'chr', v: c });
  }
  return out;
}

export function mathml(tex: string, display: boolean, warn: (s: string) => void = () => {}, asTable = false): string {
  const t = lex(tex);
  let p = 0, big = false;
  const isEnd = (x: Tok) => x.k === 'cmd' && x.v === 'end';
  const row = (stop: (x: Tok) => boolean): string => { let out = ''; while (p < t.length && !stop(t[p])) out += scripted(); return out; };
  const group = (): string => {
    const x = t[p];
    if (!x) return '<mrow></mrow>';
    if (x.k === 'open') { p++; const inner = row((y) => y.k === 'close'); p++; return `<mrow>${inner}</mrow>`; }
    return atom();
  };
  const raw = (): string => {
    const x = t[p];
    if (!x) return '';
    if (x.k !== 'open') { p++; return x.k === 'chr' || x.k === 'txt' ? x.v : GREEK[x.v] ?? ''; }
    p++;
    let s = '', depth = 1;
    while (p < t.length) { const y = t[p++]; if (y.k === 'open') depth++; else if (y.k === 'close') { if (--depth === 0) break; } else if (y.k === 'chr' || y.k === 'txt') s += y.v; else if (y.k === 'cmd') s += GREEK[y.v] ?? ''; }
    return s;
  };
  const delim = (): string => { const x = t[p++]; if (!x) return ''; if (x.k === 'chr') return x.v === '.' ? '' : esc(x.v); return x.k === 'cmd' ? ({ '{': '{', '}': '}', '|': '‖' } as Record<string, string>)[x.v] ?? SYM[x.v] ?? '' : ''; };
  const rows = (end: (x: Tok) => boolean): string => {
    let all = '', cells = '', cur = '';
    const cell = () => { cells += `<mtd>${cur}</mtd>`; cur = ''; }, line = () => { cell(); all += `<mtr>${cells}</mtr>`; cells = ''; };
    while (p < t.length && !end(t[p])) { const x = t[p]; if (x.k === 'amp') { p++; cell(); } else if (x.k === 'row') { p++; line(); } else cur += scripted(); }
    if (cur || cells) line();
    return all;
  };
  const atom = (): string => {
    big = false;
    const x = t[p++];
    if (!x) return '';
    if (x.k === 'open') { const inner = row((y) => y.k === 'close'); p++; return `<mrow>${inner}</mrow>`; }
    if (x.k === 'txt') return `<mtext>${esc(x.v)}</mtext>`;
    if (x.k === 'sup' || x.k === 'sub') { p--; return '<mrow></mrow>'; }
    if (x.k !== 'chr' && x.k !== 'cmd') return '';
    if (x.k === 'chr') {
      if (/[0-9.]/.test(x.v) && (x.v !== '.' || /[0-9]/.test(t[p]?.v ?? ''))) { let n = x.v; while (t[p]?.k === 'chr' && /[0-9.]/.test(t[p].v) && !(t[p].v === '.' && !/[0-9]/.test(t[p + 1]?.v ?? ''))) n += t[p++].v; return `<mn>${n}</mn>`; }
      if (/[a-zA-Z]/.test(x.v)) return `<mi>${x.v}</mi>`;
      const stretchy = '()[]|'.includes(x.v) ? ' stretchy="false"' : '';
      return `<mo${stretchy}>${({ '-': '−', '*': '∗', "'": '′', '<': '&lt;', '>': '&gt;' } as Record<string, string>)[x.v] ?? esc(x.v)}</mo>`;
    }
    const v = x.v;
    if (v === 'frac' || v === 'dfrac' || v === 'tfrac') { const a = group(), b = group(); return `<mfrac>${a}${b}</mfrac>`; }
    if (v === 'binom' || v === 'dbinom' || v === 'tbinom') { const a = group(), b = group(); return `<mrow><mo>(</mo><mfrac linethickness="0">${a}${b}</mfrac><mo>)</mo></mrow>`; }
    if (v === 'sqrt') {
      if (t[p]?.k === 'chr' && t[p].v === '[') { p++; const idx = row((y) => y.k === 'chr' && y.v === ']'); p++; return `<mroot>${group()}<mrow>${idx}</mrow></mroot>`; }
      return `<msqrt>${group()}</msqrt>`;
    }
    if (v === 'left') { const l = delim(), inner = row((y) => y.k === 'cmd' && y.v === 'right'); p++; const r = delim(); return `<mrow><mo fence="true">${l}</mo>${inner}<mo fence="true">${r}</mo></mrow>`; }
    if (v === 'right') { delim(); return ''; }
    if (TEXTY.has(v)) { const body = t[p]?.k === 'txt' ? t[p++].v : raw(); return v === 'operatorname' || v === 'mathrm' ? `<mi mathvariant="normal">${esc(body)}</mi>` : `<mtext>${esc(body)}</mtext>`; }
    if (v === 'mathbf' || v === 'boldsymbol' || v === 'bm' || v === 'mathbfit') return `<mi mathvariant="normal">${esc(alpha(raw(), 0x1d400, 0x1d41a, 0x1d7ce))}</mi>`;
    if (v === 'mathbb') return `<mi mathvariant="normal">${esc(alpha(raw(), 0x1d538, 0x1d552, 0x1d7d8, DSTRUCK))}</mi>`;
    if (v === 'mathcal' || v === 'mathscr') return `<mi mathvariant="normal">${esc(alpha(raw(), 0x1d49c, 0, 0, SCRIPT))}</mi>`;
    if (v === 'mathit' || v === 'mathsf' || v === 'mathtt' || v === 'mathnormal') return group();
    if (ACCENT[v]) return `<mover accent="true">${group()}<mo${v.startsWith('wide') || v.startsWith('over') ? '' : ' stretchy="false"'}>${ACCENT[v]}</mo></mover>`;
    if (v === 'underline') return `<munder>${group()}<mo>_</mo></munder>`;
    if (v === 'overbrace' || v === 'underbrace') { const g = group(); return v === 'overbrace' ? `<mover>${g}<mo>⏞</mo></mover>` : `<munder>${g}<mo>⏟</mo></munder>`; }
    if (v === 'begin') {
      const name = raw().replace(/\*$/, '');
      if (name === 'array') raw();
      const body = rows(isEnd);
      p++; raw();
      const fence: Record<string, [string, string]> = { pmatrix: ['(', ')'], bmatrix: ['[', ']'], Bmatrix: ['{', '}'], vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'], cases: ['{', ''] };
      const align = name === 'cases' ? ' columnalign="left"' : /align|split|eqnarray/.test(name) ? ' columnalign="right left"' : '';
      const table = `<mtable${align}>${body}</mtable>`, f = fence[name];
      return f ? `<mrow><mo fence="true">${f[0]}</mo>${table}<mo fence="true">${f[1]}</mo></mrow>` : table;
    }
    if (v === 'end') { raw(); return ''; }
    if (v === 'label' || v === 'tag') { raw(); return ''; }
    if (IGNORE.has(v)) return '';
    if (SPACE[v]) return `<mspace width="${SPACE[v]}"></mspace>`;
    if (GREEK[v]) return `<mi>${GREEK[v]}</mi>`;
    if (BIG[v]) { big = true; return `<mo${display ? '' : ' largeop="false"'}>${BIG[v]}</mo>`; }
    if (FUNC.has(v)) { big = LIMIT.has(v); return `<mi mathvariant="normal">${v}</mi>`; }
    if (SYM[v]) return `<mo>${esc(SYM[v])}</mo>`;
    if ('{}%&#_$'.includes(v) && v) return `<mo>${esc(v)}</mo>`;
    warn(`\\${v} (maths)`);
    return `<mtext>\\${esc(v)}</mtext>`;
  };
  const scripted = (): string => {
    const start = p, base = atom(), wasBig = big;
    if (p === start) { p++; return ''; }
    let sub = '', sup = '';
    while (p < t.length && (t[p].k === 'sup' || t[p].k === 'sub')) { const k = t[p++].k, a = group(); if (k === 'sup') sup = a; else sub = a; }
    if (!sub && !sup) return base;
    const under = wasBig && display;
    if (sub && sup) return under ? `<munderover>${base}${sub}${sup}</munderover>` : `<msubsup>${base}${sub}${sup}</msubsup>`;
    return sub ? (under ? `<munder>${base}${sub}</munder>` : `<msub>${base}${sub}</msub>`) : under ? `<mover>${base}${sup}</mover>` : `<msup>${base}${sup}</msup>`;
  };
  const body = asTable ? `<mtable columnalign="right left" displaystyle="true">${rows(() => false)}</mtable>` : row(() => false);
  return `<math${display ? ' display="block"' : ''}><mrow>${body}</mrow></math>`;
}

/* =============================== document =============================== */
const PAR = '\u0000', BL = '\u0001', BR = '\u0002', VERB = '\u0003', REF = '\u0005';
interface St { sec: number[]; eq: number; fig: number; tab: number; float: string; current: string; notes: string[]; labels: Map<string, string>; toc: [number, string, string][]; warnings: Set<string>; verb: string[]; meta: Record<string, string>; bib: number }

function readGroup(s: string, i: number): [string, number] | null {
  while (s[i] === ' ' || s[i] === '\n') i++;
  if (s[i] !== '{') return null;
  let depth = 1, j = i + 1;
  for (; j < s.length && depth; j++) { if (s[j] === '\\') j++; else if (s[j] === '{') depth++; else if (s[j] === '}') depth--; }
  return [s.slice(i + 1, j - 1), j];
}
function readOpt(s: string, i: number): [string, number] | null {
  if (s[i] !== '[') return null;
  const e = s.indexOf(']', i);
  return e < 0 ? null : [s.slice(i + 1, e), e + 1];
}
function findEnd(s: string, from: number, env: string): number {
  const re = new RegExp(`\\\\(begin|end)\\{${env.replace(/[*]/g, '\\*')}\\}`, 'g');
  re.lastIndex = from;
  let depth = 1, m: RegExpExecArray | null;
  while ((m = re.exec(s))) { depth += m[1] === 'begin' ? 1 : -1; if (!depth) return m.index; }
  return -1;
}
/** Splits on a separator that sits outside braces and outside nested environments. */
function splitTop(s: string, sep: RegExp): string[] {
  const out: string[] = [];
  let depth = 0, env = 0, last = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') {
      const rest = s.slice(i);
      if (rest.startsWith('\\begin{')) env++;
      else if (rest.startsWith('\\end{')) env--;
      if (!depth && !env) { const m = sep.exec(rest); if (m && m.index === 0) { out.push(s.slice(last, i)); i += m[0].length - 1; last = i + 1; continue; } }
      if (!/^\\(begin|end)\{/.test(rest)) i++;
    } else if (s[i] === '{') depth++;
    else if (s[i] === '}') depth--;
    else if (!depth && !env && s[i] === '&' && sep.source === '&') { out.push(s.slice(last, i)); last = i + 1; }
  }
  out.push(s.slice(last));
  return out;
}
const inl = (s: string) => s.replace(/[\u0000\u0001\u0002]/g, ' ').trim();
function flow(s: string): string {
  return s.split(/(\u0001[\s\S]*?\u0002)/).map((part) => (part.startsWith(BL) ? part.slice(1, -1) : part.split(PAR).map((x) => x.trim()).filter(Boolean).map((x) => `<p>${x}</p>`).join(''))).join('');
}
const block = (html: string) => BL + html + BR;

const SKIP_ARGS: Record<string, number> = { vspace: 1, hspace: 1, setlength: 2, setcounter: 2, addtocounter: 2, pagestyle: 1, thispagestyle: 1, pagenumbering: 1, bibliographystyle: 1, bibliography: 1, usepackage: 1, documentclass: 1, input: 1, include: 1, graphicspath: 1, hypersetup: 1, geometry: 1, linespread: 1, definecolor: 3, addcontentsline: 3, phantom: 1, vphantom: 1, hphantom: 1, color: 1, pagecolor: 1, fontsize: 2, rule: 2, newcommand: 2, renewcommand: 2, providecommand: 2, DeclareMathOperator: 2, newtheorem: 2, theoremstyle: 1, captionsetup: 1, lhead: 1, rhead: 1, chead: 1, lfoot: 1, rfoot: 1, cfoot: 1, fancyhf: 1, renewenvironment: 3, newenvironment: 3, enlargethispage: 1, bibitem: 1, index: 1, markboth: 2, markright: 1 };
const SWITCH = new Set(['noindent', 'indent', 'centering', 'raggedright', 'raggedleft', 'normalsize', 'small', 'footnotesize', 'scriptsize', 'tiny', 'large', 'Large', 'LARGE', 'huge', 'Huge', 'bfseries', 'itshape', 'rmfamily', 'sffamily', 'ttfamily', 'upshape', 'mdseries', 'selectfont', 'protect', 'relax', 'hfill', 'vfill', 'null', 'sloppy', 'frenchspacing', 'appendix', 'frontmatter', 'mainmatter', 'backmatter', 'flushbottom', 'raggedbottom', 'linebreak', 'nolinebreak', 'allowbreak', 'smallskip', 'medskip', 'bigskip', 'hline', 'toprule', 'midrule', 'bottomrule', 'normalfont', 'onecolumn', 'twocolumn', 'makeatletter', 'makeatother', 'printbibliography', 'listoffigures', 'listoftables', 'displaystyle', 'bf', 'it', 'em', 'tt', 'rm', 'sc', 'sl', 'sf', 'doublespacing', 'singlespacing', 'onehalfspacing', 'nopagebreak', 'samepage', 'strut', 'leavevmode', 'ignorespaces']);
const WORDS: Record<string, string> = { LaTeX: 'LaTeX', TeX: 'TeX', LaTeXe: 'LaTeX2e', ldots: '…', dots: '…', textellipsis: '…', quad: '&emsp;', qquad: '&emsp;&emsp;', textbackslash: '\\', textasciitilde: '~', textasciicircum: '^', textbar: '|', textless: '&lt;', textgreater: '&gt;', textbullet: '•', copyright: '©', textcopyright: '©', textregistered: '®', texttrademark: '™', pounds: '£', euro: '€', S: '§', P: '¶', dag: '†', ddag: '‡', ss: 'ß', aa: 'å', AA: 'Å', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', o: 'ø', O: 'Ø', l: 'ł', L: 'Ł', i: 'ı', textendash: '–', textemdash: '—', textquoteleft: '‘', textquoteright: '’', textquotedblleft: '“', textquotedblright: '”', slash: '/', textdegree: '°', textperiodcentered: '·', newline: '<br>', textdollar: '$', textunderscore: '_' };
const WRAP: Record<string, [string, string]> = { textbf: ['<b>', '</b>'], textit: ['<em>', '</em>'], emph: ['<em>', '</em>'], textsl: ['<em>', '</em>'], underline: ['<u>', '</u>'], uline: ['<u>', '</u>'], texttt: ['<code>', '</code>'], textsc: ['<span style="font-variant:small-caps">', '</span>'], textrm: ['', ''], textsf: ['', ''], textnormal: ['', ''], mbox: ['', ''], text: ['', ''], textup: ['', ''], textmd: ['', ''], textsuperscript: ['<sup>', '</sup>'], textsubscript: ['<sub>', '</sub>'], sout: ['<s>', '</s>'], centerline: ['<span style="display:block;text-align:center">', '</span>'], fbox: ['<span style="border:1px solid;padding:0 3px">', '</span>'], hl: ['<mark>', '</mark>'] };
const COMBINING: Record<string, string> = { "'": '́', '`': '̀', '^': '̂', '"': '̈', '~': '̃', '=': '̄', '.': '̇', c: '̧', v: '̌', u: '̆', H: '̋', r: '̊' };
const SECTION: Record<string, number> = { chapter: 0, section: 1, subsection: 2, subsubsection: 3 };
const MATH_ENV = /^(equation|align|alignat|flalign|gather|multline|eqnarray|displaymath|math)\*?$/;

function conv(s: string, st: St): string {
  let out = '', i = 0;
  const n = s.length;
  const arg = () => { const g = readGroup(s, i); if (!g) return ''; i = g[1]; return g[0]; };
  const opt = () => { const o = readOpt(s, i); if (!o) return ''; i = o[1]; return o[0]; };
  const warn = (w: string) => st.warnings.add(w);
  while (i < n) {
    const c = s[i];
    if (c === VERB) { const e = s.indexOf(VERB, i + 1), v = st.verb[+s.slice(i + 1, e)] || ''; out += v.includes('\n') ? block(`<pre>${esc(v.replace(/^\n|\n\s*$/g, ''))}</pre>`) : `<code>${esc(v)}</code>`; i = e + 1; continue; }
    if (c === '$') {
      const dbl = s[i + 1] === '$', from = i + (dbl ? 2 : 1);
      let e = from;
      while (e < n && !(s[e] === '$' && s[e - 1] !== '\\' && (!dbl || s[e + 1] === '$'))) e++;
      const m = mathml(s.slice(from, e), dbl, warn);
      out += dbl ? block(`<div class="eq">${m}</div>`) : m;
      i = e + (dbl ? 2 : 1);
      continue;
    }
    if (c === '{') {
      const g = readGroup(s, i)!;
      i = g[1];
      const sw = /^\s*\\(bfseries|bf|itshape|it|em|slshape|ttfamily|tt|scshape|sc)\b\s*/.exec(g[0]);
      if (!sw) { out += conv(g[0], st); continue; }
      const w = sw[1].startsWith('b') ? WRAP.textbf : sw[1].startsWith('t') ? WRAP.texttt : sw[1].startsWith('sc') ? WRAP.textsc : WRAP.emph;
      out += w[0] + inl(conv(g[0].slice(sw[0].length), st)) + w[1];
      continue;
    }
    if (c === '}') { i++; continue; }
    if (c === '~') { out += '&nbsp;'; i++; continue; }
    if (c === '-' && s[i + 1] === '-') { const three = s[i + 2] === '-'; out += three ? '—' : '–'; i += three ? 3 : 2; continue; }
    if (c === '`') { const two = s[i + 1] === '`'; out += two ? '“' : '‘'; i += two ? 2 : 1; continue; }
    if (c === "'") { const two = s[i + 1] === "'"; out += two ? '”' : '’'; i += two ? 2 : 1; continue; }
    if (c === '\n') { const m = /^\n[ \t]*\n\s*/.exec(s.slice(i)); if (m) { out += PAR; i += m[0].length; } else { out += ' '; i++; } continue; }
    if (c !== '\\') { out += c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c; i++; continue; }

    // from here: a backslash
    if (s[i + 1] === '\\') { i += 2; if (s[i] === '*') i++; opt(); out += '<br>'; continue; }
    if (s[i + 1] === '[') { let e = s.indexOf('\\]', i + 2); if (e < 0) e = n; out += block(`<div class="eq">${mathml(s.slice(i + 2, e), true, warn)}</div>`); i = e + 2; continue; }
    if (s[i + 1] === '(') { let e = s.indexOf('\\)', i + 2); if (e < 0) e = n; out += mathml(s.slice(i + 2, e), false, warn); i = e + 2; continue; }
    const m = /^[a-zA-Z]+/.exec(s.slice(i + 1));
    if (!m) {
      const ch = s[i + 1] ?? '';
      i += 2;
      if (COMBINING[ch] && /[{a-zA-Z\\]/.test(s[i] ?? '')) { const base = s[i] === '{' ? arg() : s[i++]; out += esc((base.replace(/^\\([ij])$/, '$1') + COMBINING[ch]).normalize('NFC')); continue; }
      out += ({ '&': '&amp;', ',': ' ', ' ': ' ', '\n': ' ', '-': '', '/': '', '!': '', ';': ' ', ':': ' ', '@': '' } as Record<string, string>)[ch] ?? esc(ch);
      continue;
    }
    const name = m[0];
    i += 1 + name.length;
    const star = s[i] === '*';
    if (star) i++;
    while (s[i] === ' ') i++;

    if (name === 'begin') {
      const env = arg(), end = findEnd(s, i, env);
      const inner = end < 0 ? s.slice(i) : s.slice(i, end);
      i = end < 0 ? n : end + `\\end{${env}}`.length;
      out += environment(env, inner, st);
      continue;
    }
    if (name === 'end') { arg(); continue; }
    if (name in SECTION) {
      opt();
      const level = SECTION[name], title = inl(conv(arg(), st));
      let num = '';
      if (!star) { st.sec[level]++; for (let k = level + 1; k < 4; k++) st.sec[k] = 0; num = st.sec.slice(st.sec[0] ? 0 : 1, level + 1).join('.'); st.current = num; }
      const id = `s${st.toc.length + 1}`;
      st.toc.push([level, `${num ? num + ' ' : ''}${title}`, id]);
      out += block(`<h${level + 1} id="${id}">${num ? `<span class="num">${num}</span> ` : ''}${title}</h${level + 1}>`);
      continue;
    }
    if (name === 'paragraph' || name === 'subparagraph') { out += PAR + `<b>${inl(conv(arg(), st))}</b>&ensp;`; continue; }
    if (name === 'title' || name === 'author' || name === 'date') { st.meta[name] = inl(conv(arg(), st)); continue; }
    if (name === 'maketitle') { out += block(`<header class="title"><h1>${st.meta.title || ''}</h1>${st.meta.author ? `<p class="author">${st.meta.author.replace(/\\and/g, ' · ')}</p>` : ''}<p class="date">${st.meta.date ?? new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p></header>`); continue; }
    if (WRAP[name]) { const w = WRAP[name]; out += w[0] + inl(conv(arg(), st)) + w[1]; continue; }
    if (name === 'footnote') { opt(); st.notes.push(inl(conv(arg(), st))); out += `<sup class="fn">${st.notes.length}</sup>`; continue; }
    if (name === 'href') { const url = arg().trim(), label = inl(conv(arg(), st)); out += /^(https?:|mailto:)/i.test(url) ? `<a href="${esc(url).replace(/"/g, '&quot;')}">${label}</a>` : label; continue; }
    if (name === 'url') { const url = arg().trim(); out += /^https?:/i.test(url) ? `<a href="${esc(url).replace(/"/g, '&quot;')}">${esc(url)}</a>` : `<code>${esc(url)}</code>`; continue; }
    if (name === 'label') { st.labels.set(arg().trim(), st.current); continue; }
    if (name === 'ref' || name === 'eqref' || name === 'autoref' || name === 'pageref' || name === 'cref' || name === 'Cref') { const k = arg().trim(); out += name === 'eqref' ? `(${REF}${k}${REF})` : `${REF}${k}${REF}`; continue; }
    if (/^cite[a-z]*$/.test(name)) { opt(); opt(); out += `[${arg().split(',').map((k) => `${REF}cite:${k.trim()}${REF}`).join(', ')}]`; continue; }
    if (name === 'caption') { opt(); const table = st.float === 'Table', k = table ? ++st.tab : ++st.fig; st.current = String(k); out += block(`<figcaption><b>${table ? 'Table' : 'Figure'} ${k}:</b> ${inl(conv(arg(), st))}</figcaption>`); continue; }
    if (name === 'includegraphics') { opt(); const f = arg(); warn('Images (\\includegraphics) are shown as placeholders'); out += block(`<div class="img">${esc(f)}</div>`); continue; }
    if (name === 'newpage' || name === 'clearpage' || name === 'pagebreak' || name === 'cleardoublepage') { opt(); out += block('<div class="pb"></div>'); continue; }
    if (name === 'par') { out += PAR; continue; }
    if (name === 'item') { opt(); out += '<br>• '; continue; }
    if (name === 'textcolor' || name === 'colorbox') { opt(); const col = arg().trim(), body = inl(conv(arg(), st)); out += /^[a-zA-Z]+$/.test(col) ? `<span style="${name === 'colorbox' ? 'background' : 'color'}:${col}">${body}</span>` : body; continue; }
    if (name === 'today') { out += new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); continue; }
    if (name === 'tableofcontents') { out += block(`${REF}toc${REF}`); continue; }
    if (name === 'verb') { continue; }
    if (name === 'multicolumn') { arg(); arg(); out += inl(conv(arg(), st)); continue; }
    if (name === 'raisebox') { arg(); opt(); opt(); out += inl(conv(arg(), st)); continue; }
    if (name in WORDS) { out += WORDS[name]; continue; }
    if (name in SKIP_ARGS) { if (/command|environment|theorem|Operator/.test(name)) warn(`Custom definitions (\\${name}) are not supported`); opt(); for (let k = 0; k < SKIP_ARGS[name]; k++) { opt(); arg(); } continue; }
    if (SWITCH.has(name)) continue;
    warn(`\\${name}`);
    if (s[i] === '[') opt();
    if (s[i] === '{') out += inl(conv(arg(), st));
  }
  return out;
}

function environment(env: string, inner: string, st: St): string {
  const base = env.replace(/\*$/, ''), starred = env.endsWith('*');
  if (base === 'document') return conv(inner, st);
  if (MATH_ENV.test(env)) {
    let body = inner;
    const labels = [...body.matchAll(/\\label\{([^}]*)\}/g)].map((m) => m[1].trim());
    body = body.replace(/\\label\{[^}]*\}/g, '');
    if (base === 'alignat') body = body.replace(/^\s*\{[^}]*\}/, '');
    const numbered = !starred && base !== 'displaymath' && base !== 'math', table = /align|eqnarray|flalign|gather|multline/.test(base);
    if (numbered) { st.eq++; st.current = String(st.eq); labels.forEach((l) => st.labels.set(l, String(st.eq))); }
    const m = mathml(body, base !== 'math', (w) => st.warnings.add(w), table);
    return base === 'math' ? m : block(`<div class="eq">${m}${numbered ? `<span class="eqno">(${st.eq})</span>` : ''}</div>`);
  }
  if (base === 'itemize' || base === 'enumerate' || base === 'description') {
    const body = readOpt(inner, inner.search(/\S/)) ? inner.slice(inner.indexOf(']') + 1) : inner;
    const items = splitTop(body, /^\\item(?![a-zA-Z])/).slice(1), tag = base === 'enumerate' ? 'ol' : base === 'itemize' ? 'ul' : 'dl';
    return block(`<${tag}>${items.map((it) => {
      const o = readOpt(it, it.search(/\S/)), rest = o ? it.slice(o[1]) : it, label = o ? inl(conv(o[0], st)) : '';
      return tag === 'dl' ? `<dt>${label}</dt><dd>${flow(conv(rest, st))}</dd>` : `<li${label ? ' style="list-style:none"' : ''}>${label ? `<b>${label}</b> ` : ''}${flow(conv(rest, st))}</li>`;
    }).join('')}</${tag}>`);
  }
  if (base === 'tabular' || base === 'tabularx' || base === 'array' || base === 'longtable') {
    let rest = inner;
    if (base === 'tabularx' || starred) { const w = readGroup(rest, 0); if (w) rest = rest.slice(w[1]); }
    const o = readOpt(rest, rest.search(/\S/));
    if (o) rest = rest.slice(o[1]);
    const spec = readGroup(rest, 0), cols = (spec?.[0] || '').replace(/[pmbX@!><]\{[^}]*\}|\|/g, (m) => (/^[pmbX]/.test(m) ? 'l' : '')).replace(/[^lcrX]/g, '');
    const lined = /\|/.test(spec?.[0] || '') || /\\hline/.test(rest);
    const rows = splitTop(spec ? rest.slice(spec[1]) : rest, /^\\\\(\[[^\]]*\])?/).map((r) => r.replace(/\\(hline|toprule|midrule|bottomrule|cline\{[^}]*\}|endhead|endfoot|endfirsthead|endlastfoot)/g, '').trim()).filter(Boolean);
    return block(`<table${lined ? ' class="lined"' : ''}>${rows.map((r) => `<tr>${splitTop(r, /&/).map((cell, k) => {
      const mc = /^\s*\\multicolumn\{(\d+)\}/.exec(cell), align = { c: 'center', r: 'right' }[cols[k] as 'c' | 'r'] || 'left';
      return `<td${mc ? ` colspan="${mc[1]}"` : ''} style="text-align:${mc ? 'center' : align}">${inl(conv(cell, st))}</td>`;
    }).join('')}</tr>`).join('')}</table>`);
  }
  if (base === 'center' || base === 'flushleft' || base === 'flushright') return block(`<div style="text-align:${base === 'center' ? 'center' : base === 'flushleft' ? 'left' : 'right'}">${flow(conv(inner, st))}</div>`);
  if (base === 'quote' || base === 'quotation' || base === 'verse') return block(`<blockquote>${flow(conv(inner, st))}</blockquote>`);
  if (base === 'abstract') return block(`<div class="abstract"><h4>Abstract</h4>${flow(conv(inner, st))}</div>`);
  if (base === 'figure' || base === 'table' || base === 'wrapfigure') {
    const o = readOpt(inner, inner.search(/\S/)), prev = st.float;
    st.float = base === 'table' ? 'Table' : 'Figure';
    const html = flow(conv(o ? inner.slice(o[1]) : inner, st));
    st.float = prev;
    return block(`<figure>${html}</figure>`);
  }
  if (base === 'thebibliography') {
    const g = readGroup(inner, 0), items = (g ? inner.slice(g[1]) : inner).split(/\\bibitem(?:\[[^\]]*\])?\{([^}]*)\}/).slice(1);
    let html = '';
    for (let k = 0; k < items.length; k += 2) { st.bib++; st.labels.set(`cite:${items[k].trim()}`, String(st.bib)); html += `<li>${inl(conv(items[k + 1] || '', st))}</li>`; }
    return block(`<h2>References</h2><ol class="bib">${html}</ol>`);
  }
  if (['theorem', 'lemma', 'proposition', 'corollary', 'definition', 'remark', 'example', 'proof'].includes(base)) {
    const o = readOpt(inner, inner.search(/\S/));
    return block(`<div class="thm"><b>${base[0].toUpperCase() + base.slice(1)}${o ? ` (${inl(conv(o[0], st))})` : ''}.</b> ${flow(conv(o ? inner.slice(o[1]) : inner, st)).replace(/^<p>/, '')}${base === 'proof' ? '<span class="qed">∎</span>' : ''}</div>`);
  }
  if (['minipage', 'multicols', 'adjustbox', 'spacing'].includes(base)) { const o = readOpt(inner, 0), rest = o ? inner.slice(o[1]) : inner, g = readGroup(rest, 0); return block(flow(conv(g ? rest.slice(g[1]) : rest, st))); }
  if (!['titlepage', 'small', 'large', 'footnotesize', 'samepage', 'sloppypar', 'landscape', 'singlespace', 'doublespace', 'frame', 'block', 'columns', 'column'].includes(base)) st.warnings.add(`The "${env}" environment is shown as plain content`);
  return block(flow(conv(inner, st)));
}

export function latexToHtml(source: string): { html: string; warnings: string[]; title: string } {
  const st: St = { sec: [0, 0, 0, 0], eq: 0, fig: 0, tab: 0, float: 'Figure', current: '', notes: [], labels: new Map(), toc: [], warnings: new Set(), verb: [], meta: {}, bib: 0 };
  const keep = (v: string) => `${VERB}${st.verb.push(v) - 1}${VERB}`;
  let src = source.replace(/\r\n?/g, '\n')
    .replace(/\\begin\{(verbatim|lstlisting|minted)\*?\}(?:\[[^\]]*\])?(?:\{[^}]*\})?([\s\S]*?)\\end\{\1\*?\}/g, (_, __, body: string) => keep(body.includes('\n') ? body : body + '\n'))
    .replace(/\\verb\*?(.)(.*?)\1/g, (_, __, body: string) => keep(body))
    .replace(/(^|[^\\])%.*$/gm, '$1');
  const start = src.indexOf('\\begin{document}');
  if (start >= 0) {
    const pre = src.slice(0, start);
    for (const k of ['title', 'author', 'date']) {
      const m = new RegExp(`\\\\${k}\\s*(?=\\{)`).exec(pre), g = m ? readGroup(pre, m.index + m[0].length) : null;
      if (g) st.meta[k] = inl(conv(g[0], st));
    }
    if (/\\(re)?newcommand|\\def\\/.test(pre)) st.warnings.add('Custom definitions (\\newcommand) are not supported');
    const end = src.indexOf('\\end{document}');
    src = src.slice(start + 16, end < 0 ? undefined : end);
  }
  let html = flow(conv(src, st));
  if (st.notes.length) html += `<hr class="fnrule"><ol class="notes">${st.notes.map((x) => `<li>${x}</li>`).join('')}</ol>`;
  const toc = `<nav class="toc"><h2>Contents</h2>${st.toc.map(([level, text, id]) => `<a href="#${id}" style="margin-left:${Math.max(0, level - 1) * 1.4}em">${text}</a>`).join('')}</nav>`;
  html = html.replace(/\u0005([^\u0005]*)\u0005/g, (_, k: string) => (k === 'toc' ? toc : st.labels.get(k) ?? '<span class="missing">??</span>'));
  return { html, warnings: [...st.warnings].slice(0, 40), title: (st.meta.title || '').replace(/<[^>]+>/g, '') };
}
