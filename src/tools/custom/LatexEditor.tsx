import { useMemo, useRef, useState } from 'react';
import { latexToHtml } from '../../lib/latex';
import { download } from '../../lib/util';

const SAMPLE = String.raw`\documentclass{article}
\title{A Short Example}
\author{Your Name}
\date{\today}

\begin{document}
\maketitle

\begin{abstract}
This editor turns common LaTeX into a printable page. Edit the text on the left.
\end{abstract}

\section{Introduction}
Write text with \textbf{bold}, \emph{emphasis} and \texttt{code}.
Maths can sit in a line, like $E = mc^2$, or stand alone:
\begin{equation}
  \int_0^\infty e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}
  \label{eq:gauss}
\end{equation}
Equation~\ref{eq:gauss} is the Gaussian integral.

\section{Lists and tables}
\begin{itemize}
  \item First point
  \item Second point with a footnote\footnote{Footnotes collect at the end.}
\end{itemize}

\begin{tabular}{l|r}
\hline
Item & Price \\
\hline
Pens & 12.50 \\
Paper & 4.00 \\
\hline
\end{tabular}

\section{A matrix}
\[
  A = \begin{pmatrix} a & b \\ c & d \end{pmatrix}, \qquad
  \det A = ad - bc
\]
\end{document}
`;

const CSS = `@page{size:A4;margin:25mm}
body{font:11pt/1.45 "Latin Modern Roman","CMU Serif","Computer Modern",Georgia,"Times New Roman",serif;color:#111;margin:0;text-align:justify;hyphens:auto}
h1,h2,h3,h4{font-weight:700;line-height:1.2;text-align:left;margin:1.3em 0 .5em}h1{font-size:17pt}h2{font-size:14pt}h3{font-size:12pt}h4{font-size:11pt}
.num{margin-right:.6em}p{margin:0 0 .7em}.title{text-align:center;margin-bottom:2em}.title h1{font-size:18pt;font-weight:400;text-align:center;margin:0 0 .6em}.title p{margin:.2em 0;font-size:12pt}
.abstract{margin:0 3em 1.5em;font-size:10pt}.abstract h4{text-align:center;margin:0 0 .4em;font-size:10pt}
.eq{display:flex;align-items:center;justify-content:center;margin:.9em 0;position:relative}.eqno{position:absolute;right:0}
math{font-family:"Latin Modern Math","STIX Two Math","Cambria Math",math;font-size:1.05em}
ul,ol{margin:0 0 .7em;padding-left:2em}li p{margin:0 0 .2em}dt{font-weight:700}dd{margin:0 0 .5em 2em}
table{border-collapse:collapse;margin:.8em auto}td{padding:.2em .8em}table.lined td{border:1px solid #333}
blockquote{margin:.8em 2.5em}pre{font:9.5pt/1.35 "Latin Modern Mono",Consolas,monospace;background:#f4f4f4;padding:.6em .8em;white-space:pre-wrap;text-align:left}code{font-family:"Latin Modern Mono",Consolas,monospace;font-size:.92em}
figure{margin:1em 0;text-align:center}figcaption{font-size:10pt;margin-top:.4em}.img{border:1px dashed #999;color:#777;padding:2em 1em;font:10pt sans-serif}
.fn{font-size:.7em}.fnrule{width:30%;margin:2em 0 .5em;border:0;border-top:1px solid #333}.notes{font-size:9.5pt;padding-left:1.5em}
.toc a{display:block;color:inherit;text-decoration:none;margin:.15em 0}.toc h2{margin-top:0}.bib{font-size:10pt}.thm{margin:.8em 0}.qed{float:right}.missing{color:#b00}.pb{break-after:page}a{color:#0b57d0}
@media screen{body{padding:28px 34px}.pb{border-top:1px dashed #bbb;margin:1.5em 0}}`;

export default function LatexEditor() {
  const [src, setSrc] = useState(SAMPLE);
  const frame = useRef<HTMLIFrameElement>(null);
  const out = useMemo(() => { try { return latexToHtml(src); } catch (e) { return { html: '', warnings: [`Could not read the document: ${(e as Error).message}`], title: '' }; } }, [src]);
  const doc = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${out.title.replace(/</g, '') || 'document'}</title><style>${CSS}</style></head><body>${out.html}</body></html>`;
  return (
    <div className="stack">
      <p className="note">This converts common LaTeX to a printable page. It is not a full TeX engine: packages, custom commands, images, TikZ and bibliography files are not supported, and spacing will differ from a real LaTeX build.</p>
      <div className="split">
        <textarea className="io tall" value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} aria-label="LaTeX source" />
        <iframe ref={frame} className="playframe tallframe" title="Preview" sandbox="allow-same-origin allow-modals" srcDoc={doc} />
      </div>
      {out.warnings.length > 0 && <pre className="out">{`Not supported, so shown as plain text or skipped:\n${out.warnings.map((w) => `  ${w}`).join('\n')}`}</pre>}
      <div className="bar">
        <button className="btn primary" onClick={() => frame.current?.contentWindow?.print()}>Save as PDF</button>
        <button className="btn" onClick={() => download(src, 'document.tex', 'application/x-tex')}>Save .tex</button>
        <label className="btn">Open .tex<input type="file" accept=".tex,text/plain" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setSrc(await f.text()); e.target.value = ''; }} /></label>
        <button className="btn" onClick={() => download(doc, 'document.html', 'text/html')}>Save HTML</button>
        <span className="note">"Save as PDF" opens the print dialog. Choose "Save as PDF" as the printer.</span>
      </div>
    </div>
  );
}
