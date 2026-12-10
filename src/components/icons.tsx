import type { CSSProperties } from 'react';
import {
  Activity, AlignLeft, Archive, ArrowDownAZ, Asterisk, AtSign, Beaker, Binary, Blend, Braces, Briefcase, Calculator,
  CaseSensitive, Clock, Code, Contrast, Crop, Database, Dice5, EyeOff, FileCode, FilePlus, FileSearch, FileText, Filter,
  Film, Fingerprint, Folder, Gauge, GitCompare, Hash, Image, KeyRound, Layers, Link, Lock, Maximize2, Mic, Minimize2, Music, PackageOpen,
  Palette, Pencil, Percent, Pipette, QrCode, Receipt, RefreshCw, Repeat, Replace, RotateCw, Ruler, Scale, Scissors,
  Share2, ShieldCheck, Shuffle, Sigma, Square, Table, Tag, Thermometer, Trash2, TrendingUp, Type, Video, Weight, WrapText, Zap,
  type LucideIcon,
} from 'lucide-react';
import type { CategoryId, Tool } from '../tools/types';

export const catIcon: Record<CategoryId, LucideIcon> = {
  images: Image, pdf: FileText, text: Type, developer: Code, data: Table, design: Palette,
  files: Folder, security: ShieldCheck, utilities: Calculator, business: Briefcase, social: Share2, media: Film,
};

export const catTint: Record<CategoryId, string> = {
  images: '#d6456b', pdf: '#d1432a', text: '#b7791f', developer: '#2f6fde', data: '#0f8f83',
  design: '#7a4fd6', files: '#55657a', security: '#2e8b57', utilities: '#d9731a', business: '#4553c4', social: '#c2399a', media: '#0e8fb0',
};

/** First match wins, so specific ids sit above general words. */
const rules: [RegExp, LucideIcon][] = [
  [/-to-(png|jpg|webp)$|image-optimizer/, RefreshCw], [/pdf-to-text|text-to-pdf|inspector/, FileSearch], [/watermark|bates|page-numbers|header-footer/, Pencil], [/split|crop|trim/, Scissors], [/stitch|combine|contact-sheet|n-up|interleave/, Layers], [/mockup|window-frame/, Square], [/palette|duotone|colorize|hue-shift/, Palette], [/exif/, EyeOff],
  [/timer|stopwatch|countdown|pomodoro|metronome/, Clock], [/invoice|receipt|quote-|bill-|purchase|credit-note|packing|expense/, Receipt], [/key-pair|rsa-key|ssh-key|passphrase/, KeyRound], [/file-hash/, Hash], [/playground|keyboard/, Code],
  [/barcode|qr-scanner/, QrCode],
  [/recorder|webcam/, Mic], [/^video-|mute-video|gif/, Video], [/audio|binaural|dtmf|frequency-sweep|silence|stereo/, Music],
  [/image-compressor/, Minimize2], [/image-resizer/, Maximize2], [/metadata|redact/, EyeOff], [/image-converter/, RefreshCw],
  [/images-to-pdf/, FilePlus], [/merge/, Layers], [/extract-pdf/, Scissors], [/delete-pdf/, Trash2], [/rotate/, RotateCw],
  [/inspector/, FileSearch], [/zip-creator/, Archive], [/zip-extractor/, PackageOpen],
  [/color-picker/, Pipette], [/gradient/, Blend], [/contrast/, Contrast], [/palette/, Palette], [/shadow/, Square],
  [/markdown-editor/, Pencil], [/diff/, GitCompare], [/regex/, Asterisk], [/qr/, QrCode],
  [/^date-|days|^week-|^age-|relative|duration|world-clock|timezone|iso-8601|cron/, Clock], [/random|dice/, Dice5], [/xml|html|css|markdown/, FileCode], [/^ip-|subnet|cidr/, Database], [/encrypt|decrypt|totp/, Lock],
  [/strength|speed|pressure/, Gauge], [/password|pin-/, KeyRound], [/secret/, Lock], [/random|nanoid|uuid/, Dice5],
  [/hash|number-base/, Hash], [/jwt/, Fingerprint], [/yaml/, FileCode], [/csv|tsv|row/, Table], [/json/, Braces],
  [/base64|hex|binary|unicode|rot13/, Binary], [/url|query/, Link], [/html|css|sql/, Code], [/timestamp|time-/, Clock],
  [/counter|frequency/, Sigma], [/case|slug/, CaseSensitive], [/sort/, ArrowDownAZ], [/shuffle/, Shuffle], [/repeat/, Repeat],
  [/replace/, Replace], [/email/, AtSign], [/extract/, Filter], [/lorem/, AlignLeft], [/lines|spaces|breaks|reverse/, WrapText],
  [/temperature/, Thermometer], [/weight/, Weight], [/length|area|angle/, Ruler], [/volume/, Beaker], [/data-size/, Database],
  [/energy/, Zap], [/percent|discount/, Percent], [/interest|loan|roi/, TrendingUp], [/aspect/, Crop], [/bmi/, Activity],
  [/tip|tax/, Receipt], [/margin|markup/, Tag], [/break-even/, Scale],
];

export const toolIcon = (t: Tool): LucideIcon => rules.find(([re]) => re.test(t.id))?.[1] ?? catIcon[t.category];

export const tint = (cat: CategoryId) => ({ '--tint': catTint[cat] }) as CSSProperties;

export function Chip({ icon: Icon, size = '' }: { icon: LucideIcon; size?: '' | 'sm' | 'lg' }) {
  return <span className={`chip ${size}`} aria-hidden="true"><Icon size={size === 'lg' ? 26 : size === 'sm' ? 17 : 21} strokeWidth={1.8} /></span>;
}
