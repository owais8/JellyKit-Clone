import { lazy } from 'react';
import type { CategoryId, CustomTool, Tool } from '../types';

const Css = lazy(() => import('../custom/CssGen'));
const Widget = lazy(() => import('../custom/Widgets'));
const Files = lazy(() => import('../custom/FileOps'));
const Doc = lazy(() => import('../custom/DocGen'));
const Fx = lazy(() => import('../custom/ImageFx'));
const Kit = lazy(() => import('../custom/ImageKit'));
const Lab = lazy(() => import('../custom/TextLab'));
const Codes = lazy(() => import('../custom/Codes'));
const Misc = lazy(() => import('../custom/Misc'));
const PdfX = lazy(() => import('../custom/PdfExtra'));
const Secure = lazy(() => import('../custom/PdfSecure'));
const Office = lazy(() => import('../custom/OfficeToPdf'));
const Latex = lazy(() => import('../custom/LatexEditor'));
const Photo = lazy(() => import('../custom/PhotoEditor'));
const PdfEdit = lazy(() => import('../custom/PdfEditor'));
const Studio = lazy(() => import('../custom/PdfStudio'));
const Data = lazy(() => import('../custom/DataStudio'));
const Pdf = lazy(() => import('../custom/PdfTools'));

const mk = (component: CustomTool['component'], category: CategoryId, id: string, name: string, desc: string, props: Record<string, unknown>, keywords?: string[]): CustomTool =>
  ({ kind: 'custom', category, id, name, desc, component, props, keywords });
const css = (id: string, name: string, desc: string, gen: string) => mk(Css, 'design', id, name, desc, { gen }, ['css']);
const w = (category: CategoryId, id: string, name: string, desc: string, mode: string, extra: Record<string, unknown> = {}) => mk(Widget, category, id, name, desc, { mode, ...extra });
const file = (category: CategoryId, id: string, name: string, desc: string, mode: string, keywords?: string[]) => mk(Files, category, id, name, desc, { mode }, keywords);
const doc = (id: string, name: string, desc: string, kind: string) => mk(Doc, 'business', id, name, desc, { kind }, ['pdf']);
const social = (id: string, name: string, desc: string, size?: string) => mk(Fx, 'social', id, name, desc, { fx: 'social', init: size ? { size } : undefined }, ['resize', 'crop']);

export const extraTools: Tool[] = [
  css('border-radius', 'Border Radius', 'Round each corner separately and copy the CSS', 'border-radius'),
  css('text-shadow-generator', 'Text Shadow Generator', 'CSS text-shadow with a live preview', 'text-shadow'),
  css('glassmorphism-generator', 'Glassmorphism Generator', 'Frosted glass panels in CSS', 'glass'),
  css('neumorphism-generator', 'Neumorphism Generator', 'Soft raised and pressed surfaces in CSS', 'neumorphism'),
  css('neo-brutalism-generator', 'Neo-brutalism Generator', 'Hard borders and solid offset shadows', 'brutalism'),
  css('css-button-generator', 'CSS Button Generator', 'Style a button and copy the CSS', 'button'),
  css('css-blob-generator', 'CSS Blob Generator', 'Organic blob shapes with border-radius', 'blob'),
  css('css-pattern-generator', 'CSS Pattern Generator', 'Stripes, dots, grids and checks from gradients', 'pattern'),
  css('mesh-gradient-generator', 'Mesh Gradient Generator', 'Soft multi-colour gradient backgrounds', 'mesh'),
  css('css-noise-generator', 'CSS Noise Generator', 'Grainy texture over a gradient, in pure CSS', 'noise'),

  w('utilities', 'stopwatch', 'Stopwatch', 'Time anything, with laps', 'stopwatch'),
  w('utilities', 'timer', 'Timer', 'Count down from a set time with an alert', 'timer'),
  w('utilities', 'countdown-timer', 'Countdown Timer', 'Days, hours and minutes until a date', 'countdown'),
  w('utilities', 'pomodoro-timer', 'Pomodoro Timer', 'Focus and break cycles', 'pomodoro'),
  w('utilities', 'tone-generator', 'Tone Generator', 'Play a pure tone at any frequency', 'tone'),
  w('utilities', 'noise-generator', 'Noise Generator', 'Steady background noise in three colours', 'noise'),
  w('utilities', 'metronome', 'Metronome', 'Steady click at any tempo', 'metronome'),
  w('utilities', 'wifi-qr', 'Wi-Fi QR Code', 'Let guests join your network by scanning', 'wifi-qr'),
  w('utilities', 'vcard-qr', 'vCard QR Code', 'Share contact details as a scannable code', 'vcard-qr'),
  w('developer', 'keyboard-tester', 'Keyboard Tester', 'See the key, code and modifiers for any key press', 'keyboard'),
  w('developer', 'html-playground', 'HTML Playground', 'Write HTML and see it render live', 'playground', { focus: 'html' }),
  w('developer', 'css-playground', 'CSS Playground', 'Try CSS against live markup', 'playground', { focus: 'css' }),
  w('developer', 'javascript-playground', 'JavaScript Playground', 'Run JavaScript in a sandbox with console output', 'playground', { focus: 'js' }),

  file('developer', 'file-hash', 'File Hash', 'SHA-1, SHA-256, SHA-384 and SHA-512 of any file', 'hash', ['checksum']),
  file('files', 'file-size-analyzer', 'File Size Analyzer', 'See which files and types take the most space', 'sizes'),
  file('files', 'batch-rename', 'Batch Rename', 'Rename many files with a pattern and save as ZIP', 'rename'),
  file('files', 'duplicate-files', 'Duplicate File Finder', 'Find identical files by content', 'duplicates'),
  file('files', 'file-compare', 'File Compare', 'Find out if two files hold exactly the same bytes', 'compare'),
  file('security', 'encrypt-file', 'Encrypt File', 'Password-protect any file with AES-256', 'encrypt'),
  file('security', 'decrypt-file', 'Decrypt File', 'Open a file made with Encrypt File', 'decrypt'),

  doc('invoice-generator', 'Invoice Generator', 'Invoices with line items, tax and discount, saved as PDF', 'invoice'),
  doc('receipt-generator', 'Receipt Generator', 'Proof-of-payment documents you can save as PDF', 'receipt'),
  doc('quote-generator', 'Quote Generator', 'Price quotes and estimates as PDF', 'quote'),
  doc('bill-generator', 'Simple Bill Generator', 'A plain bill with items and a total', 'bill'),
  doc('purchase-order', 'Purchase Order', 'Order goods from a vendor', 'purchase-order'),
  doc('proforma-invoice', 'Proforma Invoice', 'Advance invoice before goods ship', 'proforma'),
  doc('credit-note', 'Credit Note', 'Record a refund or correction against an invoice', 'credit-note'),
  doc('packing-slip', 'Packing Slip', 'A list of what is in the box, with no prices', 'packing-slip'),
  doc('expense-report', 'Expense Report', 'List costs with amounts and total them for a claim', 'expense-report'),

  social('social-image-resizer', 'Social Image Resizer', 'Fit a photo to any platform size'),
  social('instagram-post-image', 'Instagram Post (1080 x 1080)', 'Square posts', 'Instagram post 1080x1080'),
  social('instagram-story-image', 'Instagram Story (1080 x 1920)', 'Stories and Reels covers', 'Instagram story 1080x1920'),
  social('x-post-image', 'X Post Image (1600 x 900)', 'In-feed images that do not get cropped', 'X post 1600x900'),
  social('x-header-image', 'X Header (1500 x 500)', 'Profile header', 'X header 1500x500'),
  social('linkedin-post-image', 'LinkedIn Post (1200 x 627)', 'Sized for the LinkedIn feed', 'LinkedIn post 1200x627'),
  social('linkedin-banner-image', 'LinkedIn Banner (1584 x 396)', 'Sized for the strip behind a LinkedIn profile', 'LinkedIn banner 1584x396'),
  social('youtube-thumbnail-image', 'YouTube Thumbnail (1280 x 720)', 'Sized for the preview shown before a video plays', 'YouTube thumbnail 1280x720'),
  social('youtube-banner-image', 'YouTube Banner (2560 x 1440)', 'Channel art', 'YouTube banner 2560x1440'),

  mk(Kit, 'developer', 'app-icon-generator', 'App Icon Generator', 'Every common app icon size from one image', { mode: 'app-icon' }),
  mk(Kit, 'developer', 'sprite-sheet-generator', 'Sprite Sheet Generator', 'Pack images into one grid sheet', { mode: 'grid' }),
  mk(Kit, 'design', 'text-favicon', 'Text Favicon', 'Make an icon from a letter or emoji', { mode: 'text-favicon' }),
  mk(Kit, 'design', 'noise-texture-generator', 'Noise Texture Generator', 'Grain textures as PNG', { mode: 'noise' }),
  mk(Codes, 'utilities', 'barcode-generator', 'Barcode Generator', 'Code 128, Code 39, EAN, UPC and more as PNG or SVG', { mode: 'barcode' }, ['code128', 'code39']),
  mk(Codes, 'utilities', 'ean-barcode', 'EAN-13 Barcode', 'Retail barcodes with the check digit worked out', { mode: 'barcode', format: 'EAN13' }),
  mk(Codes, 'utilities', 'upc-barcode', 'UPC-A Barcode', 'North American retail barcodes', { mode: 'barcode', format: 'UPC' }),
  mk(Codes, 'utilities', 'qr-scanner', 'QR Scanner', 'Read a QR code from a photo or screenshot', { mode: 'scan' }, ['decode', 'reader']),
  mk(Misc, 'data', 'csv-chart', 'CSV Charts', 'Bar, line and scatter charts from CSV', { mode: 'csv-chart' }, ['graph', 'plot']),
  mk(Misc, 'developer', 'json-viewer', 'JSON Viewer', 'Browse JSON as a collapsible tree and copy paths', { mode: 'json-viewer' }, ['tree']),
  mk(Misc, 'developer', 'http-client', 'HTTP Client', 'Send a request and read the response', { mode: 'http-client' }, ['api', 'rest']),
  mk(Misc, 'design', 'font-inspector', 'Font Inspector', 'Names, glyph count and a live preview of a font file', { mode: 'font-inspector' }),
  mk(Misc, 'design', 'font-pairing', 'Font Pairing', 'Preview a headline font next to a paragraph font', { mode: 'font-pairing' }),
  mk(Misc, 'developer', 'html-to-pdf', 'HTML to PDF', 'Turn HTML into a printable PDF', { mode: 'print-html' }),
  mk(Misc, 'text', 'markdown-to-pdf', 'Markdown to PDF', 'Turn Markdown into a printable PDF', { mode: 'print-markdown' }),
  mk(Misc, 'utilities', 'unit-converter', 'Unit Converter', 'Length, mass, temperature, data, speed and more in one place', { mode: 'unit-converter' }),
  mk(Kit, 'images', 'image-viewer', 'Image Viewer', 'View any image with its size and details', { mode: 'viewer' }),
  mk(Kit, 'developer', 'code-to-image', 'Code to Image', 'Share code as a styled picture', { mode: 'code-image' }, ['snippet', 'screenshot']),
  mk(Kit, 'developer', 'og-image-maker', 'OG Image Maker', 'Link-preview images with a title and brand', { mode: 'og-image' }, ['open graph']),
  mk(Fx, 'images', 'laptop-mockup', 'Laptop Mockup', 'Put a screenshot on a laptop screen', { fx: 'laptop' }, ['device frame']),
  mk(Fx, 'security', 'image-redact', 'Image Redact', 'Cover part of an image with a black box, blur or pixels', { fx: 'redact' }, ['censor', 'hide']),
  file('files', 'folder-inspector', 'Folder Inspector', 'Size of a folder by subfolder and file type', 'folder'),
  mk(Pdf, 'pdf', 'pdf-sign', 'Sign PDF', 'Draw or type a signature and place it on a page', { mode: 'sign' }),
  mk(Pdf, 'pdf', 'pdf-size-analyzer', 'PDF Size Analyzer', 'See which pages make a PDF large', { mode: 'sizes' }),
  mk(Pdf, 'pdf', 'pdf-booklet', 'PDF Booklet', 'Arrange pages for folded booklet printing', { mode: 'booklet' }, ['imposition']),
  mk(Pdf, 'pdf', 'pdf-structure', 'PDF Structure', 'Count the objects inside a PDF by type', { mode: 'structure' }),
  mk(Pdf, 'pdf', 'pdf-fonts', 'PDF Fonts', 'List the fonts a PDF uses and whether they are embedded', { mode: 'fonts' }),
  mk(Pdf, 'pdf', 'pdf-attachments', 'PDF Attachments', 'List files embedded inside a PDF', { mode: 'attachments' }),
  mk(Pdf, 'pdf', 'pdf-color-space', 'PDF Colour Spaces', 'RGB, CMYK or grey: what the images in a PDF use', { mode: 'colors' }, ['cmyk', 'print']),
  mk(Photo, 'images', 'photo-editor', 'Photo Editor', 'Adjust, crop, rotate and draw on a photo, then export it', { mode: 'photo' }, ['edit image']),
  mk(Photo, 'images', 'screenshot-studio', 'Screenshot Studio', 'Give a screenshot a backdrop, window frame and callouts', { mode: 'screenshot' }, ['beautify']),
  mk(PdfEdit, 'pdf', 'pdf-editor', 'PDF Editor', 'Add text, images and signatures, fill forms, rotate and delete pages', { mode: 'edit' }, ['fill form']),
  mk(PdfEdit, 'pdf', 'pdf-annotate', 'Annotate PDF', 'Draw, highlight and write on PDF pages', { mode: 'annotate' }, ['markup', 'highlight']),
  mk(PdfEdit, 'security', 'pdf-redact', 'Redact PDF', 'Black out content so it is removed from the file', { mode: 'redact' }, ['censor', 'hide']),
  mk(Studio, 'pdf', 'pdf-studio', 'PDF Studio', 'Combine, reorder, rotate and watermark pages in one workspace', {}, ['organize', 'merge']),
  mk(Data, 'data', 'csv-studio', 'CSV Studio', 'Explore, profile, clean, sort and export tabular data', { mode: 'csv' }, ['spreadsheet', 'table']),
  mk(Data, 'developer', 'json-studio', 'JSON Studio', 'One workspace to tidy JSON and view it as a tree, YAML or types', { mode: 'json' }),
  mk(Fx, 'images', 'remove-background', 'Remove Background', 'Erase a plain backdrop behind a logo, product or signature', { fx: 'bgremove' }, ['transparent', 'cut out', 'remove solid background']),
  mk(PdfX, 'pdf', 'pdf-images', 'Extract PDF Images', 'Pull out the pictures stored inside a PDF at full resolution', { mode: 'images' }, ['save images']),
  mk(Office, 'pdf', 'docx-to-pdf', 'Word to PDF', 'Turn a Word file into a printable PDF with selectable text', { mode: 'docx' }, ['docx', 'doc']),
  mk(Office, 'pdf', 'pptx-to-pdf', 'PowerPoint to PDF', 'Put each PowerPoint slide on its own PDF page', { mode: 'pptx' }, ['pptx', 'slides']),
  mk(Office, 'pdf', 'xlsx-to-pdf', 'Excel to PDF', 'Print spreadsheet sheets or CSV data as PDF tables', { mode: 'xlsx' }, ['xlsx', 'csv', 'spreadsheet']),
  mk(Latex, 'text', 'latex-editor', 'LaTeX Editor', 'Write LaTeX with maths and export a printable page', {}, ['tex', 'equation', 'math']),
  mk(Secure, 'security', 'pdf-protect', 'Protect PDF', 'Add a password with AES-256 encryption', { mode: 'protect' }, ['encrypt', 'lock']),
  mk(Secure, 'security', 'pdf-unlock', 'Unlock PDF', 'Remove the password from a PDF you can open', { mode: 'unlock' }, ['decrypt', 'remove password']),
  mk(Secure, 'security', 'pdf-change-password', 'Change PDF Password', 'Swap the password on a protected PDF', { mode: 'change' }),
  mk(Secure, 'security', 'pdf-restrict', 'Restrict PDF', 'Ask readers to block printing, copying or editing', { mode: 'restrict' }, ['permissions']),
  mk(PdfX, 'pdf', 'pdf-compare', 'Compare PDFs', 'Find text changes between two versions', { mode: 'compare' }, ['diff']),
  mk(PdfX, 'pdf', 'pdf-to-html', 'PDF to HTML', 'Simple HTML from the text of a PDF', { mode: 'html' }),
  mk(PdfX, 'pdf', 'pdf-presentation', 'PDF Presentation', 'Present a PDF full screen, one page at a time', { mode: 'present' }, ['slides']),
  mk(PdfX, 'pdf', 'pdf-delete-blank', 'Delete Blank Pages', 'Find and remove empty pages from a PDF', { mode: 'blank' }),
  mk(Lab, 'developer', 'json-diff', 'JSON Diff', 'Compare two JSON documents, ignoring key order and spacing', { mode: 'json-diff' }),
];

/** Extra names people search for. Each opens an existing tool that does the same job. */
export const SAME_AS: [id: string, name: string, desc: string, of: string, category?: CategoryId][] = [
  ['url-parser', 'URL Parser', 'Break a URL into protocol, host, path and parameters', 'query-string-parser'],
  ['utm-cleaner', 'UTM Cleaner', 'Remove campaign tracking from links', 'url-cleaner'],
  ['sql-insert-generator', 'SQL Insert Generator', 'INSERT statements from rows of data', 'csv-to-sql'],
  ['mock-json', 'Mock JSON', 'Fake JSON records for testing', 'mock-data-generator'],
  ['mock-csv', 'Mock CSV', 'Fake CSV rows for testing', 'mock-data-generator'],
  ['unix-timestamp', 'Unix Timestamp', 'Epoch seconds to dates and back', 'timestamp-converter', 'utilities'],
  ['hex-viewer', 'Hex Viewer', 'Look at the raw bytes of a file', 'file-inspector', 'developer'],
  ['file-type-detector', 'File Type Detector', 'Read the signature bytes to learn what a file really is', 'file-inspector'],
  ['zip-tool', 'ZIP Tool', 'Create ZIP archives from files', 'zip-creator'],
  ['batch-images', 'Batch Image Processor', 'Convert and resize many images to a ZIP', 'image-converter', 'files'],
  ['batch-resize', 'Batch Resize', 'Resize many images at once', 'image-resizer'],
  ['batch-convert', 'Batch Convert', 'Convert many images at once', 'image-converter'],
  ['batch-compress', 'Batch Compress', 'Compress many images at once', 'image-compressor'],
  ['batch-rotate', 'Batch Rotate', 'Rotate many images at once', 'image-rotate'],
  ['batch-crop', 'Batch Crop', 'Crop many images to one ratio', 'image-crop'],
  ['pdf-to-images', 'PDF to Images', 'Save every PDF page as an image', 'pdf-to-png'],
  ['pdf-page-counter', 'PDF Page Counter', 'Count pages in one or many PDFs', 'pdf-inspector'],
  ['pdf-page-dimensions', 'PDF Page Dimensions', 'Page sizes in points and millimetres', 'pdf-inspector'],
  ['pdf-version', 'PDF Version', 'Which PDF version a file uses', 'pdf-inspector'],
  ['pdf-word-counter', 'PDF Word Counter', 'Count the words in a PDF', 'pdf-to-text'],
  ['pdf-add-date', 'Add Date to PDF', 'Stamp the date on every page using {date}', 'pdf-header-footer'],
  ['pdf-organizer', 'PDF Organizer', 'Reorder, repeat or drop pages', 'reorder-pdf-pages'],
  ['exif-remover', 'EXIF Remover', 'Wipe camera and GPS details from a picture', 'remove-image-metadata', 'security'],
  ['image-metadata', 'Image Metadata', 'Inspect EXIF, camera and GPS data', 'exif-viewer', 'images'],
  ['jwt-inspect', 'Token Inspector', "Read what a token says and whether it has expired", 'jwt-decoder', 'security'],
  ['text-analyzer', 'Text Analyzer', 'Counts and timing for a piece of writing', 'word-counter'],
  ['text-diff', 'Text Diff', 'Compare two texts line by line', 'diff-checker'],
  ['markdown-diff', 'Markdown Diff', 'Compare two Markdown documents', 'diff-checker'],
  ['markdown-preview', 'Markdown Preview', 'Render Markdown as you type', 'markdown-editor'],
  ['color-extractor', 'Color Extractor', 'Pull the main colours out of an image', 'image-palette'],
  ['color-blindness-simulator', 'Color Blindness Simulator', 'See a design as colour-blind users do', 'image-color-blindness', 'design'],
  ['responsive-font-calculator', 'Responsive Font Calculator', 'Fluid type sizes with clamp()', 'clamp-generator'],
  ['profile-picture-maker', 'Profile Picture Maker', 'Round avatars from any photo', 'circle-crop', 'social'],
  ['scientific-calculator-pro', 'Scientific Calculator Pro', 'Multi-line calculator with variables and functions', 'scientific-calculator'],
  ['gif-maker-media', 'GIF Maker (Media)', 'Animated GIF from a set of images', 'gif-maker', 'media'],
  ['signature-extractor', 'Signature Extractor', 'Lift a signature off white paper onto a transparent background', 'remove-white-background', 'business'],
  ['svg-tools', 'SVG Tools', 'Clean up and shrink SVG files', 'svg-optimizer'],
  ['image-transform', 'Image Transform', 'Rotate an image by any angle', 'image-rotate'],
  ['pdf-screenshot', 'PDF Screenshot', 'Save PDF pages as images', 'pdf-to-png'],
  ['social-image-maker', 'Social Image Maker', 'Post images with a headline and background', 'og-image-maker', 'social'],
  ['pattern-generator', 'Pattern Generator', 'Repeating background patterns', 'css-pattern-generator'],
  ['background-generator', 'Background Generator', 'Gradient backgrounds for sections and cards', 'mesh-gradient-generator'],
];
