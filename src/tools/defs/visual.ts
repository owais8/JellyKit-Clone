import { lazy } from 'react';
import type { CategoryId, CustomTool, Tool } from '../types';

const Fx = lazy(() => import('../custom/ImageFx'));
const Kit = lazy(() => import('../custom/ImageKit'));
const Img = lazy(() => import('../custom/ImageTools'));
const Pdf = lazy(() => import('../custom/PdfTools'));
const Render = lazy(() => import('../custom/PdfRender'));

const mk = (component: CustomTool['component'], category: CategoryId, id: string, name: string, desc: string, props: Record<string, unknown>, keywords?: string[]): CustomTool =>
  ({ kind: 'custom', category, id, name, desc, component, props, keywords });
const fx = (id: string, name: string, desc: string, key: string, keywords?: string[]) => mk(Fx, 'images', id, name, desc, { fx: key }, keywords);
const kit = (category: CategoryId, id: string, name: string, desc: string, mode: string, keywords?: string[]) => mk(Kit, category, id, name, desc, { mode }, keywords);
const to = (id: string, from: string, target: 'PNG' | 'JPG' | 'WebP', category: CategoryId = 'images') =>
  mk(Img, category, id, `${from} to ${target}`, `Convert ${from} images to ${target}, one or many at once`, { mode: 'convert', format: { PNG: 'image/png', JPG: 'image/jpeg', WebP: 'image/webp' }[target] });
const pdf = (id: string, name: string, desc: string, mode: string, keywords?: string[]) => mk(Pdf, 'pdf', id, name, desc, { mode }, keywords);

export const visualTools: Tool[] = [
  fx('image-filters', 'Image Adjustments', 'Brightness, contrast, saturation and hue', 'adjust', ['filters', 'brightness', 'contrast']),
  fx('image-effects', 'Image Looks', 'One-click looks: vintage, warm, cool, dramatic and more', 'looks', ['effects', 'preset']),
  fx('image-crop', 'Image Cropper', 'Crop to any aspect ratio with zoom and position', 'crop', ['batch crop']),
  fx('image-rotate', 'Image Rotator', 'Rotate by any angle', 'rotate', ['batch rotate', 'straighten']),
  fx('image-flip', 'Flip Image', 'Mirror horizontally or vertically', 'flip', ['mirror']),
  fx('image-border', 'Image Border', 'Add a coloured border around an image', 'border', ['frame']),
  fx('rounded-corners', 'Rounded Corners', 'Round the corners with a transparent background', 'rounded'),
  fx('circle-crop', 'Circle Crop', 'Cut a centred circle, ideal for avatars', 'circle', ['avatar', 'profile picture']),
  fx('image-watermark', 'Image Watermark', 'Stamp text on photos, once or tiled', 'watermark'),
  fx('add-text-to-image', 'Add Text to Image', 'Place outlined text anywhere on an image', 'text'),
  fx('add-caption', 'Add Caption', 'Add a caption bar above or below an image', 'caption'),
  fx('meme-generator', 'Meme Generator', 'Classic top and bottom text', 'meme'),
  fx('remove-white-background', 'Remove White Background', 'Make white or near-white areas transparent', 'nowhite', ['transparent', 'logo']),
  fx('green-screen-remover', 'Green Screen Remover', 'Remove any solid key colour', 'chroma', ['chroma key', 'remove solid background']),
  fx('grayscale-image', 'Grayscale Image', 'Strip the colour from an image, fully or partly', 'grayscale', ['black and white']),
  fx('sepia-filter', 'Sepia Filter', 'Warm brown vintage tone', 'sepia'),
  fx('invert-image', 'Invert Image', 'Flip every colour to its negative', 'invert', ['negative']),
  fx('blur-image', 'Blur Image', 'Gaussian blur with adjustable radius', 'blur'),
  fx('sharpen-image', 'Sharpen Image', 'Bring out edges and detail', 'sharpen'),
  fx('hue-shift', 'Hue Shift', 'Rotate every colour around the wheel', 'hue'),
  fx('gamma-correction', 'Gamma Correction', 'Lighten or darken midtones', 'gamma'),
  fx('posterize-image', 'Posterize Image', 'Reduce the number of tones per channel', 'posterize'),
  fx('solarize-image', 'Solarize Image', 'Invert tones above a threshold', 'solarize'),
  fx('threshold-image', 'Threshold Image', 'Pure black and white at a cut-off', 'threshold'),
  fx('duotone-generator', 'Duotone Generator', 'Map shadows and highlights to two colours', 'duotone'),
  fx('colorize-image', 'Colorize Image', 'Tint a photo with one colour', 'colorize', ['tint']),
  fx('emboss-image', 'Emboss Image', 'Raised relief effect', 'emboss'),
  fx('edge-detection', 'Edge Detection', 'Outline edges with a Sobel filter', 'edges', ['sobel', 'outline']),
  fx('photo-to-sketch', 'Photo to Sketch', 'Pencil drawing effect', 'sketch', ['pencil']),
  fx('halftone-generator', 'Halftone Generator', 'Newspaper-style dots', 'halftone'),
  fx('image-pixelate', 'Pixelate Image', 'Blocky mosaic, useful for hiding details', 'pixelate', ['mosaic', 'censor']),
  fx('pixel-art-maker', 'Pixel Art Maker', 'Chunky pixels with a limited palette', 'pixelart'),
  fx('vignette-effect', 'Vignette Effect', 'Darken the corners', 'vignette'),
  fx('film-grain', 'Film Grain', 'Add analogue-style noise', 'grain', ['noise']),
  fx('image-color-blindness', 'Colour Blindness Simulator', 'Preview an image as colour-blind viewers see it', 'blind', ['accessibility', 'protanopia', 'deuteranopia']),
  fx('browser-mockup', 'Browser Mockup', 'Wrap a screenshot in a browser window', 'browser', ['screenshot frame']),
  fx('macos-window-frame', 'macOS Window Frame', 'Wrap a screenshot in a Mac-style window', 'macos', ['screenshot frame']),
  fx('windows-window-frame', 'Windows Window Frame', 'Wrap a screenshot in a Windows-style window', 'windows', ['screenshot frame']),
  fx('phone-mockup', 'Phone Mockup', 'Put a screenshot inside a phone frame', 'phone', ['device frame']),

  kit('images', 'screenshot-stitch-vertical', 'Stitch Images Vertically', 'Stack screenshots into one tall image', 'stitch-v', ['long screenshot']),
  kit('images', 'screenshot-stitch-horizontal', 'Stitch Images Horizontally', 'Join images side by side', 'stitch-h'),
  kit('images', 'image-combine', 'Combine Images', 'Arrange several images in a grid', 'grid', ['collage']),
  kit('images', 'contact-sheet', 'Contact Sheet', 'Thumbnail grid with file names', 'sheet'),
  kit('images', 'image-compare', 'Image Compare', 'Slide between two images and count changed pixels', 'compare', ['diff', 'before after']),
  kit('images', 'image-split', 'Split Image', 'Slice one picture into rows and columns of equal pieces', 'split', ['grid', 'tiles', 'instagram grid']),
  kit('images', 'image-dimensions', 'Image Dimensions', 'Pixel size, megapixels and aspect ratio', 'dimensions', ['size']),
  kit('images', 'gif-frames', 'GIF Frame Extractor', 'Split an animated GIF into PNG frames', 'gif-frames'),
  kit('images', 'image-to-ico', 'Image to ICO', 'Make a multi-size .ico file', 'ico', ['icon']),
  kit('design', 'image-palette', 'Image Palette', 'Pull the dominant colours out of an image', 'palette', ['color extractor', 'colour']),
  kit('security', 'exif-viewer', 'EXIF Viewer', 'See camera, date and GPS data hidden in a photo', 'exif', ['image metadata', 'gps']),
  kit('developer', 'image-to-base64', 'Image to Base64', 'Encode an image as a data URL', 'base64', ['data url']),
  kit('developer', 'favicon-generator', 'Favicon Generator', 'All favicon sizes plus the HTML tags', 'favicon', ['app icon']),
  kit('developer', 'placeholder-image', 'Placeholder Image', 'Blank images at any size for mock-ups', 'placeholder'),
  kit('text', 'image-to-ascii', 'Image to ASCII', 'Turn a picture into text art', 'ascii', ['ascii art']),

  to('jpg-to-png', 'JPG', 'PNG'), to('png-to-jpg', 'PNG', 'JPG'), to('jpg-to-webp', 'JPG', 'WebP'), to('png-to-webp', 'PNG', 'WebP'),
  to('webp-to-jpg', 'WebP', 'JPG'), to('webp-to-png', 'WebP', 'PNG'), to('avif-to-jpg', 'AVIF', 'JPG'), to('avif-to-png', 'AVIF', 'PNG'),
  to('bmp-to-png', 'BMP', 'PNG'), to('gif-to-png', 'GIF', 'PNG'), to('svg-to-png', 'SVG', 'PNG', 'design'),
  mk(Img, 'images', 'image-optimizer', 'Image Optimizer', 'One-step WebP optimization for the web', { mode: 'compress', format: 'image/webp' }, ['batch compress']),

  pdf('compress-pdf', 'Compress PDF', 'Re-save a PDF more compactly', 'compress', ['reduce size']),
  pdf('split-pdf', 'Split PDF', 'Split into single pages or every N pages', 'split'),
  pdf('reorder-pdf-pages', 'Reorder PDF Pages', 'Put pages in a new order', 'reorder', ['organize', 'rearrange']),
  pdf('reverse-pdf', 'Reverse PDF', 'Put the last page first and the first page last', 'reverse'),
  pdf('duplicate-pdf-pages', 'Duplicate PDF Pages', 'Repeat chosen pages one or more times', 'duplicate'),
  pdf('pdf-odd-even', 'Extract Odd or Even Pages', 'Keep only odd or only even pages', 'odd-even'),
  pdf('interleave-pdf', 'Interleave PDFs', 'Alternate pages from two PDFs, for double-sided scans', 'interleave', ['duplex']),
  pdf('pdf-watermark', 'PDF Watermark', 'Stamp diagonal text on every page', 'watermark'),
  pdf('pdf-page-numbers', 'PDF Page Numbers', 'Number the pages in any corner', 'page-numbers'),
  pdf('pdf-header-footer', 'PDF Header and Footer', 'Add text, page numbers or the date to every page', 'header-footer', ['add date']),
  pdf('pdf-bates', 'Bates Numbering', 'Sequential legal numbering with a prefix', 'bates', ['legal']),
  pdf('flatten-pdf', 'Flatten PDF', 'Lock form fields into the page', 'flatten', ['forms']),
  pdf('pdf-remove-metadata', 'Remove PDF Metadata', 'Clear author, title and other document properties', 'remove-metadata', ['privacy']),
  pdf('crop-pdf', 'Crop PDF', 'Trim margins from every page', 'crop'),
  pdf('pdf-margins', 'Add PDF Margins', 'Add white space around every page', 'margins'),
  pdf('resize-pdf', 'Resize PDF', 'Scale pages to A4, Letter and other sizes', 'resize', ['a4', 'letter']),
  pdf('pdf-n-up', 'PDF N-up', 'Put 2, 4, 6 or 9 pages on one sheet', 'n-up', ['handout']),
  pdf('pdf-inspector', 'PDF Inspector', 'Page count, page sizes, version and metadata', 'inspect', ['page counter', 'pdf version', 'page dimensions']),
  pdf('text-to-pdf', 'Text to PDF', 'Turn plain text into a paginated PDF', 'text'),
  mk(Render, 'pdf', 'pdf-to-png', 'PDF to PNG', 'Render every page as a PNG image', { mode: 'images', format: 'image/png' }, ['pdf to images']),
  mk(Render, 'pdf', 'pdf-to-jpg', 'PDF to JPG', 'Render every page as a JPEG image', { mode: 'images', format: 'image/jpeg' }, ['pdf to images']),
  mk(Render, 'pdf', 'pdf-to-webp', 'PDF to WebP', 'Render every page as a WebP image', { mode: 'images', format: 'image/webp' }),
  mk(Render, 'pdf', 'pdf-viewer', 'PDF Viewer', 'Read a PDF privately in the browser', { mode: 'viewer' }),
  mk(Render, 'pdf', 'pdf-to-text', 'PDF to Text', 'Extract the text and count the words', { mode: 'text' }, ['pdf word counter', 'extract text']),
];
