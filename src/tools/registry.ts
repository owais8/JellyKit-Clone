import { lazy } from 'react';
import type { CategoryId, CustomTool, Tool } from './types';
import { textTools } from './defs/text';
import { dataTools, developerTools } from './defs/developer';
import { securityTools } from './defs/security';
import { calcTools, unitTools } from './defs/numbers';
import { developerTools2 } from './defs/developer2';
import { textTools2 } from './defs/text2';
import { numberTools2 } from './defs/numbers2';
import { visualTools } from './defs/visual';
import { easyTools } from './defs/easy';
import { extraTools, SAME_AS } from './defs/extra';
import { mediaTools } from './defs/media';

/** No brand name has been chosen yet. Change this one line when there is one. */
export const APP_NAME = 'Tools';

const Image = lazy(() => import('./custom/ImageTools'));
const Pdf = lazy(() => import('./custom/PdfTools'));
const Files = lazy(() => import('./custom/FileTools'));
const Color = lazy(() => import('./custom/ColorTools'));
const Lab = lazy(() => import('./custom/TextLab'));

const c = (category: CategoryId, id: string, name: string, desc: string, component: CustomTool['component'], mode: string, keywords?: string[]): CustomTool =>
  ({ kind: 'custom', category, id, name, desc, component, props: { mode }, keywords });

const customTools: Tool[] = [
  c('images', 'image-converter', 'Image Converter', 'Convert between PNG, JPEG and WebP', Image, 'convert', ['jpg to png', 'png to jpg', 'webp']),
  c('images', 'image-compressor', 'Image Compressor', 'Make images smaller with a quality control', Image, 'compress', ['optimize', 'reduce size']),
  c('images', 'image-resizer', 'Image Resizer', 'Resize to a maximum width or height, aspect kept', Image, 'resize', ['scale', 'batch resize']),
  c('images', 'remove-image-metadata', 'Remove Image Metadata', 'Strip EXIF, GPS and camera data from photos', Image, 'strip', ['exif', 'gps', 'privacy']),
  c('pdf', 'merge-pdf', 'Merge PDF', 'Combine several PDFs into one, in the order you set', Pdf, 'merge', ['combine', 'join']),
  c('pdf', 'extract-pdf-pages', 'Split PDF / Extract Pages', 'Pick pages or ranges and save them as a new PDF', Pdf, 'extract', ['split']),
  c('pdf', 'delete-pdf-pages', 'Delete PDF Pages', 'Drop the pages you name and keep the rest', Pdf, 'delete'),
  c('pdf', 'rotate-pdf-pages', 'Rotate PDF Pages', 'Turn some pages or all of them', Pdf, 'rotate'),
  c('pdf', 'images-to-pdf', 'Images to PDF', 'Combine images into a single PDF, one per page', Pdf, 'images', ['jpg to pdf', 'png to pdf']),
  c('files', 'file-inspector', 'File Inspector', 'Real type, SHA-256 checksum and hex view of any file', Files, 'inspect', ['hash', 'checksum', 'file type', 'hex']),
  c('files', 'zip-creator', 'ZIP Creator', 'Bundle files into a ZIP archive', Files, 'zip', ['compress', 'archive']),
  c('files', 'zip-extractor', 'ZIP Extractor', 'Browse a ZIP and save the files you need', Files, 'unzip', ['unzip', 'extract']),
  c('design', 'color-picker', 'Color Picker', 'Pick a colour and get HEX, RGB, HSL and HSV', Color, 'picker', ['colour', 'hex', 'rgb']),
  c('design', 'gradient-generator', 'Gradient Generator', 'Build a two-colour gradient and copy the CSS', Color, 'gradient', ['css']),
  c('design', 'contrast-checker', 'Contrast Checker', 'Test whether two colours pass accessibility contrast rules', Color, 'contrast', ['accessibility', 'a11y']),
  c('design', 'palette-generator', 'Palette Generator', 'Tints, shades and colour harmonies from one colour', Color, 'palette', ['scheme']),
  c('design', 'shadow-generator', 'Shadow Generator', 'CSS box-shadow with a live preview', Color, 'shadow', ['box-shadow', 'css']),
  c('text', 'markdown-editor', 'Markdown Editor', 'Type Markdown on one side and read the rendered result on the other', Lab, 'markdown', ['md', 'preview']),
  c('text', 'diff-checker', 'Diff Checker', 'Compare two texts line by line', Lab, 'diff', ['compare']),
  c('developer', 'regex-tester', 'Regex Tester', 'Live matching with capture groups', Lab, 'regex', ['regular expression']),
  c('utilities', 'qr-code-generator', 'QR Code Generator', 'Links and text as PNG or SVG', Lab, 'qr', ['qrcode']),
];

export const categories: { id: CategoryId; name: string; blurb: string }[] = [
  { id: 'images', name: 'Images', blurb: 'Convert, compress, resize and clean photos.' },
  { id: 'pdf', name: 'PDF', blurb: 'Merge, split, rotate and build PDFs.' },
  { id: 'text', name: 'Text', blurb: 'Count, clean, sort and reshape writing.' },
  { id: 'developer', name: 'Developer', blurb: 'Formatters, encoders, decoders and generators.' },
  { id: 'data', name: 'Data', blurb: 'Convert and tidy CSV and JSON.' },
  { id: 'design', name: 'Design', blurb: 'Colour, gradients, contrast and shadows.' },
  { id: 'files', name: 'Files', blurb: 'Inspect, archive and unpack files.' },
  { id: 'security', name: 'Security', blurb: 'Passwords, keys and redaction.' },
  { id: 'utilities', name: 'Utilities', blurb: 'Unit converters and everyday calculators.' },
  { id: 'business', name: 'Business', blurb: 'The numbers behind pricing and profit.' },
  { id: 'media', name: 'Media', blurb: 'Trim, convert and record audio and video.' },
  { id: 'social', name: 'Social', blurb: 'Captions, hashtags, threads and character limits.' },
];

const base: Tool[] = [...customTools, ...visualTools, ...textTools, ...developerTools, ...dataTools, ...securityTools, ...unitTools, ...calcTools, ...developerTools2, ...textTools2, ...numberTools2, ...easyTools, ...extraTools, ...mediaTools];
export const tools: Tool[] = [...base, ...SAME_AS.map(([id, name, desc, of, category]) => {
  const t = base.find((x) => x.id === of);
  if (!t) throw new Error(`Unknown tool ${of}`);
  return { ...t, id, name, desc, category: category ?? t.category, keywords: undefined } as Tool;
})];
export const toolById = new Map(tools.map((t) => [t.id, t]));
export const toolsIn = (cat: CategoryId) => tools.filter((t) => t.category === cat);

export function search(q: string, limit = 30): Tool[] {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return tools
    .map((t) => {
      const name = t.name.toLowerCase();
      const rest = `${t.desc} ${t.category} ${(t.keywords || []).join(' ')}`.toLowerCase();
      let score = 0;
      for (const term of terms) {
        if (name.startsWith(term)) score += 5;
        else if (name.includes(term)) score += 3;
        else if (rest.includes(term)) score += 1;
        else return { t, score: 0 };
      }
      return { t, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.t);
}

/** Which tool should open for files dropped on the home page. */
export function toolForFiles(files: File[]): string {
  const f = files[0];
  const isPdf = (x: File) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name);
  if (files.every((x) => x.type.startsWith('image/'))) return 'image-converter';
  if (files.every(isPdf)) return files.length > 1 ? 'merge-pdf' : 'extract-pdf-pages';
  if (files.length > 1) return 'zip-creator';
  if (/\.zip$/i.test(f.name) || f.type.includes('zip')) return 'zip-extractor';
  return 'file-inspector';
}
