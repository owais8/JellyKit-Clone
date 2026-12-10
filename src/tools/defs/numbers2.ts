import { maker, type CalcTool, type CategoryId, type Field, type Tool } from '../types';
import { bool, num, sel, text } from '../opt';
import { fmtNum as f, randInt } from '../../lib/util';

const u = maker('utilities');
const dt = maker('data');
const calc = (category: CategoryId, id: string, name: string, desc: string, fields: Field[], compute: CalcTool['compute']): CalcTool => ({ kind: 'calc', category, id, name, desc, fields, compute });
const fld = (key: string, label: string, def: number, suffix?: string): Field => ({ key, label, default: def, suffix });
const r = (label: string, value: string) => ({ label, value });
const pct = (n: number) => f(n) + '%';
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
const bgcd = (a: bigint, b: bigint): bigint => (b ? bgcd(b, a % b) : a < 0n ? -a : a);

const nums = (s: string) => {
  const v = (s.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi) || []).map(Number);
  if (!v.length) throw new Error('Enter some numbers, separated by spaces, commas or new lines');
  return v;
};
const quantile = (sorted: number[], p: number) => {
  const i = (sorted.length - 1) * p, lo = Math.floor(i);
  return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (i - lo);
};
function stats(s: string) {
  const v = nums(s), n = v.length, sorted = [...v].sort((a, b) => a - b);
  const sum = v.reduce((a, b) => a + b, 0), mean = sum / n;
  const ss = v.reduce((a, b) => a + (b - mean) ** 2, 0);
  const freq = new Map<number, number>();
  v.forEach((x) => freq.set(x, (freq.get(x) || 0) + 1));
  const top = Math.max(...freq.values());
  return { v, n, sorted, sum, mean, ss, median: quantile(sorted, 0.5), mode: top > 1 ? [...freq].filter(([, c]) => c === top).map(([x]) => x) : [] };
}

/* ---------- dates ---------- */
function date(s: string) {
  const raw = String(s).trim();
  const m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const d = !raw || raw.toLowerCase() === 'today' ? new Date() : m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(raw);
  if (isNaN(d.getTime())) throw new Error(`Cannot read "${raw}" as a date. Try 2026-12-31`);
  return d;
}
const day0 = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const days = (a: Date, b: Date) => Math.round((day0(b).getTime() - day0(a).getTime()) / 864e5);
const nice = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
function ymd(a: Date, b: Date) {
  let y = b.getFullYear() - a.getFullYear(), m = b.getMonth() - a.getMonth(), d = b.getDate() - a.getDate();
  if (d < 0) { m--; d += new Date(b.getFullYear(), b.getMonth(), 0).getDate(); }
  if (m < 0) { y--; m += 12; }
  return { y, m, d };
}
function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { week: Math.ceil(((t.getTime() - y0.getTime()) / 864e5 + 1) / 7), year: t.getUTCFullYear() };
}
const span = (sec: number) => {
  const s = Math.abs(Math.round(sec));
  return [[Math.floor(s / 86400), 'd'], [Math.floor(s / 3600) % 24, 'h'], [Math.floor(s / 60) % 60, 'm'], [s % 60, 's']].filter(([n], i) => n || i === 3).map(([n, x]) => `${n}${x}`).join(' ');
};
const toSec = (s: string) => {
  const raw = s.trim();
  if (/^\d+(:\d+){1,2}$/.test(raw)) { const p = raw.split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 3600 + p[1] * 60; }
  const units: Record<string, number> = { w: 604800, d: 86400, h: 3600, m: 60, s: 1 };
  const hits = [...raw.matchAll(/(\d+(?:\.\d+)?)\s*([wdhms])/gi)];
  if (!hits.length) { if (/^\d+(\.\d+)?$/.test(raw)) return +raw; throw new Error(`Cannot read "${raw}". Try 1h 30m, 01:30:00 or seconds`); }
  return hits.reduce((a, m) => a + +m[1] * units[m[2].toLowerCase()], 0);
};
const ZONES = ['UTC', 'America/Los_Angeles', 'America/Chicago', 'America/New_York', 'America/Sao_Paulo', 'Europe/London', 'Europe/Paris', 'Europe/Istanbul', 'Africa/Lagos', 'Asia/Dubai', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Dhaka', 'Asia/Singapore', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney', 'Pacific/Auckland'];
const inZones = (d: Date) => ZONES.map((z) => `${z.split('/').pop()!.replace(/_/g, ' ').padEnd(14)} ${new Intl.DateTimeFormat(undefined, { timeZone: z, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(d)}`).join('\n');

/* ---------- words and numerals ---------- */
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALE = ['', ' thousand', ' million', ' billion', ' trillion', ' quadrillion'];
const under1000 = (n: number): string => n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '') : ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + under1000(n % 100) : '');
export function inWords(raw: string) {
  const m = raw.replace(/[,\s_]/g, '').match(/^(-?)(\d+)(?:\.(\d+))?$/);
  if (!m) throw new Error('Enter a number such as 1250 or 3.14');
  if (m[2].length > 18) throw new Error('That number is too large (limit is 18 digits)');
  const groups = m[2].replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+$)/g, ',').split(',').map(Number);
  const whole = groups.every((g) => !g) ? 'zero' : groups.map((g, i) => (g ? under1000(g) + SCALE[groups.length - 1 - i] : '')).filter(Boolean).join(' ');
  return (m[1] ? 'minus ' : '') + whole + (m[3] ? ' point ' + [...m[3]].map((c) => ONES[+c]).join(' ') : '');
}
const ROMAN: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
const toRoman = (n: number) => ROMAN.reduce((out, [v, s]) => { while (n >= v) { out += s; n -= v; } return out; }, '');

export const numberTools2: Tool[] = [
  /* ---- finance and everyday calculators ---- */
  calc('utilities', 'percentage-change', 'Percentage Change', 'How much a figure rose or fell, as a percentage', [fld('from', 'From', 80), fld('to', 'To', 100)], ({ from, to }) => [r('Change', pct(((to - from) / Math.abs(from)) * 100)), r('Difference', f(to - from)), r('Multiplier', f(to / from, 4) + 'x')]),
  calc('utilities', 'ratio-calculator', 'Ratio Calculator', 'Simplify a ratio and scale it', [fld('a', 'A', 1920), fld('b', 'B', 1080), fld('na', 'Scale A to', 1280)], ({ a, b, na }) => {
    const g = gcd(Math.round(a), Math.round(b)) || 1;
    return [r('Simplified', `${Math.round(a) / g} : ${Math.round(b) / g}`), r('A / B', f(a / b, 4)), r('Scaled B', f((na * b) / a, 4))];
  }),
  calc('utilities', 'proportion-calculator', 'Proportion Calculator', 'Solve a / b = c / x', [fld('a', 'a', 3), fld('b', 'b', 4), fld('c', 'c', 9)], ({ a, b, c }) => [r('x', f((b * c) / a, 6))]),
  calc('utilities', 'cagr-calculator', 'CAGR Calculator', 'Compound annual growth rate', [fld('start', 'Starting value', 10000), fld('end', 'Ending value', 25000), fld('years', 'Years', 5)], ({ start, end, years }) => [r('CAGR', pct(((end / start) ** (1 / years) - 1) * 100)), r('Total growth', pct((end / start - 1) * 100))]),
  calc('utilities', 'emi-calculator', 'EMI Calculator', 'Equated monthly instalment on a loan', [fld('p', 'Loan amount', 1000000), fld('rate', 'Annual rate', 12, '%'), fld('months', 'Months', 60)], ({ p, rate, months }) => {
    const i = rate / 1200, m = i ? (p * i) / (1 - (1 + i) ** -months) : p / months;
    return [r('Monthly instalment', f(m)), r('Total repaid', f(m * months)), r('Total interest', f(m * months - p))];
  }),
  calc('utilities', 'mortgage-calculator', 'Mortgage Calculator', 'Monthly payment with down payment and yearly costs', [fld('price', 'Home price', 400000), fld('down', 'Down payment', 80000), fld('rate', 'Annual rate', 6.5, '%'), fld('years', 'Years', 30), fld('extra', 'Tax and insurance per year', 6000)], ({ price, down, rate, years, extra }) => {
    const p = price - down, i = rate / 1200, n = years * 12, m = i ? (p * i) / (1 - (1 + i) ** -n) : p / n;
    return [r('Loan amount', f(p)), r('Principal and interest', f(m)), r('Total monthly', f(m + extra / 12)), r('Total interest', f(m * n - p))];
  }),
  calc('utilities', 'sip-calculator', 'SIP Calculator', 'Value of a fixed monthly investment', [fld('m', 'Monthly investment', 10000), fld('rate', 'Expected annual return', 12, '%'), fld('years', 'Years', 10)], ({ m, rate, years }) => {
    const i = rate / 1200, n = years * 12, fv = i ? m * (((1 + i) ** n - 1) / i) * (1 + i) : m * n;
    return [r('Future value', f(fv)), r('Amount invested', f(m * n)), r('Estimated gain', f(fv - m * n))];
  }),
  calc('utilities', 'inflation-calculator', 'Inflation Calculator', 'What prices and savings look like after inflation', [fld('amount', 'Amount today', 1000), fld('rate', 'Inflation per year', 6, '%'), fld('years', 'Years', 10)], ({ amount, rate, years }) => {
    const k = (1 + rate / 100) ** years;
    return [r('Future cost of the same goods', f(amount * k)), r('Buying power of the amount', f(amount / k)), r('Cumulative inflation', pct((k - 1) * 100))];
  }),
  calc('utilities', 'savings-goal', 'Savings Goal', 'Monthly saving needed to reach a target', [fld('goal', 'Goal', 50000), fld('have', 'Saved so far', 5000), fld('rate', 'Annual return', 5, '%'), fld('years', 'Years', 5)], ({ goal, have, rate, years }) => {
    const i = rate / 1200, n = years * 12, grown = have * (1 + i) ** n, need = goal - grown;
    const m = need <= 0 ? 0 : i ? (need * i) / ((1 + i) ** n - 1) : need / n;
    return [r('Save per month', f(m)), r('Current savings grow to', f(grown)), r('Total you pay in', f(m * n))];
  }),
  calc('utilities', 'rule-of-72', 'Rule of 72', 'Years for money to double at a given rate', [fld('rate', 'Annual rate', 8, '%')], ({ rate }) => [r('Rule of 72 estimate', f(72 / rate) + ' years'), r('Exact', f(Math.log(2) / Math.log(1 + rate / 100)) + ' years')]),
  calc('utilities', 'unit-price', 'Unit Price Calculator', 'Compare two pack sizes by price per unit', [fld('pa', 'Price A', 4.5), fld('qa', 'Quantity A', 500), fld('pb', 'Price B', 7.9), fld('qb', 'Quantity B', 1000)], ({ pa, qa, pb, qb }) => {
    const a = pa / qa, b = pb / qb;
    return [r('A per unit', f(a, 5)), r('B per unit', f(b, 5)), r('Cheaper', a === b ? 'Same' : a < b ? `A, by ${pct((1 - a / b) * 100)}` : `B, by ${pct((1 - b / a) * 100)}`)];
  }),
  calc('utilities', 'split-bill', 'Split Bill', 'Divide a bill with tax and tip', [fld('bill', 'Bill', 120), fld('tax', 'Tax', 0, '%'), fld('tip', 'Tip', 10, '%'), fld('people', 'People', 4)], ({ bill, tax, tip, people }) => {
    const total = bill * (1 + tax / 100) + (bill * tip) / 100;
    return [r('Total', f(total)), r('Per person', f(total / Math.max(1, people))), r('Tip', f((bill * tip) / 100))];
  }),
  calc('utilities', 'exponent-calculator', 'Exponent Calculator', 'Powers and roots', [fld('base', 'Base', 2), fld('exp', 'Exponent', 10)], ({ base, exp }) => [r('Base ^ exponent', f(base ** exp, 8)), r('Exponent-th root of base', f(base ** (1 / exp), 8))]),
  calc('utilities', 'logarithm-calculator', 'Logarithm Calculator', 'Log in any base, plus ln and log10', [fld('x', 'Value', 1000), fld('base', 'Base', 10)], ({ x, base }) => [r(`log base ${f(base)}`, f(Math.log(x) / Math.log(base), 8)), r('ln', f(Math.log(x), 8)), r('log10', f(Math.log10(x), 8)), r('log2', f(Math.log2(x), 8))]),
  calc('utilities', 'modulo-calculator', 'Modulo Calculator', 'Remainder and quotient of a division', [fld('a', 'Dividend', 17), fld('b', 'Divisor', 5)], ({ a, b }) => [r('Quotient', f(Math.floor(a / b))), r('Remainder (sign of dividend)', f(a % b, 8)), r('Modulo (always positive)', f(((a % b) + b) % b, 8))]),
  calc('utilities', 'quadratic-solver', 'Quadratic Solver', 'Roots of ax² + bx + c = 0', [fld('a', 'a', 1), fld('b', 'b', -3), fld('c', 'c', 2)], ({ a, b, c }) => {
    const disc = b * b - 4 * a * c;
    if (!a) return [r('x', f(-c / b, 8)), r('Note', 'a is 0, so this is linear')];
    if (disc < 0) { const re = f(-b / (2 * a), 6), im = f(Math.sqrt(-disc) / (2 * a), 6); return [r('x1', `${re} + ${im}i`), r('x2', `${re} - ${im}i`), r('Discriminant', f(disc, 6))]; }
    return [r('x1', f((-b + Math.sqrt(disc)) / (2 * a), 8)), r('x2', f((-b - Math.sqrt(disc)) / (2 * a), 8)), r('Discriminant', f(disc, 6)), r('Vertex', `(${f(-b / (2 * a), 4)}, ${f(c - (b * b) / (4 * a), 4)})`)];
  }),
  calc('utilities', 'dpi-calculator', 'DPI / PPI Calculator', 'Pixel density of a screen', [fld('w', 'Width', 2560, 'px'), fld('h', 'Height', 1440, 'px'), fld('d', 'Diagonal', 27, 'in')], ({ w, h, d }) => {
    const ppi = Math.hypot(w, h) / d;
    return [r('Pixels per inch', f(ppi)), r('Dot pitch', f(25.4 / ppi, 4) + ' mm'), r('Megapixels', f((w * h) / 1e6)), r('Physical size', `${f(w / ppi, 1)} x ${f(h / ppi, 1)} in`)];
  }),
  calc('utilities', 'fuel-cost-calculator', 'Fuel Cost Calculator', 'Fuel needed and cost for a trip', [fld('km', 'Distance', 350, 'km'), fld('use', 'Consumption', 7.5, 'L/100 km'), fld('price', 'Fuel price per litre', 1.8)], ({ km, use, price }) => [r('Fuel needed', f((km * use) / 100) + ' L'), r('Trip cost', f((km * use * price) / 100)), r('Cost per km', f((use * price) / 100, 3))]),
  calc('utilities', 'electricity-cost-calculator', 'Electricity Cost Calculator', 'Running cost of an appliance', [fld('w', 'Power', 1500, 'W'), fld('h', 'Hours per day', 4), fld('price', 'Price per kWh', 0.2)], ({ w, h, price }) => {
    const kwh = (w * h) / 1000;
    return [r('Energy per day', f(kwh) + ' kWh'), r('Cost per day', f(kwh * price)), r('Cost per month', f(kwh * price * 30.44)), r('Cost per year', f(kwh * price * 365))];
  }),
  calc('utilities', 'pace-calculator', 'Pace Calculator', 'Running pace and speed from distance and time', [fld('km', 'Distance', 10, 'km'), fld('min', 'Time', 55, 'min')], ({ km, min }) => {
    const p = min / km, mm = (x: number) => `${Math.floor(x)}:${String(Math.round((x % 1) * 60)).padStart(2, '0')}`;
    return [r('Pace per km', mm(p)), r('Pace per mile', mm(p * 1.609344)), r('Speed', f(km / (min / 60)) + ' km/h'), r('Marathon at this pace', span(p * 42.195 * 60))];
  }),
  calc('utilities', 'calorie-calculator', 'Calorie Calculator', 'Daily energy needs (Mifflin-St Jeor estimate)', [fld('kg', 'Weight', 70, 'kg'), fld('cm', 'Height', 175, 'cm'), fld('age', 'Age', 30), fld('act', 'Activity factor (1.2 to 1.9)', 1.55)], ({ kg, cm, age, act }) => {
    const base = 10 * kg + 6.25 * cm - 5 * age;
    return [r('BMR, male', f(base + 5, 0) + ' kcal'), r('BMR, female', f(base - 161, 0) + ' kcal'), r('Maintenance, male', f((base + 5) * act, 0) + ' kcal'), r('Maintenance, female', f((base - 161) * act, 0) + ' kcal')];
  }),
  calc('utilities', 'salary-calculator', 'Salary Calculator', 'Convert a yearly salary to monthly, weekly and hourly', [fld('year', 'Annual salary', 60000), fld('hours', 'Hours per week', 40), fld('weeks', 'Working weeks per year', 52)], ({ year, hours, weeks }) => [r('Monthly', f(year / 12)), r('Weekly', f(year / weeks)), r('Daily (5-day week)', f(year / weeks / 5)), r('Hourly', f(year / weeks / hours))]),
  calc('utilities', 'freelance-rate-calculator', 'Freelance Rate Calculator', 'Hourly rate needed to hit an income target', [fld('income', 'Target take-home per year', 80000), fld('costs', 'Business costs per year', 12000), fld('tax', 'Tax', 25, '%'), fld('hours', 'Billable hours per week', 25), fld('weeks', 'Working weeks per year', 46)], ({ income, costs, tax, hours, weeks }) => {
    const gross = income / (1 - tax / 100) + costs;
    return [r('Revenue needed', f(gross)), r('Hourly rate', f(gross / (hours * weeks))), r('Day rate (8 h)', f((gross / (hours * weeks)) * 8)), r('Billable hours per year', f(hours * weeks, 0))];
  }),
  calc('design', 'px-to-rem', 'PX to REM', 'Convert pixels to rem and back', [fld('px', 'Pixels', 24), fld('base', 'Root font size', 16, 'px')], ({ px, base }) => [r('rem', f(px / base, 4) + 'rem'), r('em (same base)', f(px / base, 4) + 'em'), r('Percent', pct((px / base) * 100)), r('Points', f(px * 0.75, 2) + 'pt')]),
  calc('design', 'golden-ratio', 'Golden Ratio', 'Split or extend a length by 1.618', [fld('x', 'Length', 1000)], ({ x }) => [r('Larger part', f(x / 1.6180339887)), r('Smaller part', f(x - x / 1.6180339887)), r('Next size up', f(x * 1.6180339887)), r('Next size down', f(x / 1.6180339887))]),
  calc('design', 'clamp-generator', 'Clamp Generator', 'Fluid font size with CSS clamp()', [fld('min', 'Min size', 16, 'px'), fld('max', 'Max size', 32, 'px'), fld('vmin', 'Min viewport', 360, 'px'), fld('vmax', 'Max viewport', 1280, 'px')], ({ min, max, vmin, vmax }) => {
    const slope = (max - min) / (vmax - vmin), inter = min - slope * vmin;
    return [r('CSS', `clamp(${f(min / 16, 4)}rem, ${f(inter / 16, 4)}rem + ${f(slope * 100, 4)}vw, ${f(max / 16, 4)}rem)`), r('Slope', f(slope * 100, 4) + 'vw')];
  }),
  calc('business', 'revenue-calculator', 'Revenue Calculator', 'Revenue, cost and profit from unit sales', [fld('units', 'Units sold', 1200), fld('price', 'Price per unit', 25), fld('cost', 'Cost per unit', 14), fld('fixed', 'Fixed costs', 6000)], ({ units, price, cost, fixed }) => [r('Revenue', f(units * price)), r('Gross profit', f(units * (price - cost))), r('Net profit', f(units * (price - cost) - fixed)), r('Net margin', pct(((units * (price - cost) - fixed) / (units * price)) * 100))]),
  calc('business', 'commission-calculator', 'Commission Calculator', 'Commission earned on sales', [fld('sales', 'Sales', 50000), fld('rate', 'Commission rate', 7.5, '%'), fld('base', 'Base pay', 2000)], ({ sales, rate, base }) => [r('Commission', f((sales * rate) / 100)), r('Total pay', f(base + (sales * rate) / 100))]),
  calc('business', 'roas-calculator', 'ROAS Calculator', 'Revenue earned for each unit of advertising money', [fld('rev', 'Revenue from ads', 12000), fld('spend', 'Ad spend', 3000)], ({ rev, spend }) => [r('ROAS', f(rev / spend) + 'x'), r('As a percentage', pct((rev / spend) * 100)), r('Profit after ad spend', f(rev - spend))]),
  calc('business', 'conversion-rate', 'Conversion Rate', 'What fraction of visitors took the action you wanted', [fld('conv', 'Conversions', 180), fld('visits', 'Visitors', 9000), fld('value', 'Value per conversion', 40)], ({ conv, visits, value }) => [r('Conversion rate', pct((conv / visits) * 100)), r('Revenue', f(conv * value)), r('Revenue per visitor', f((conv * value) / visits, 3))]),
  calc('business', 'ctr-calculator', 'CTR Calculator', 'Click-through rate', [fld('clicks', 'Clicks', 420), fld('imp', 'Impressions', 30000)], ({ clicks, imp }) => [r('CTR', pct((clicks / imp) * 100))]),
  calc('business', 'cpm-calculator', 'CPM Calculator', 'What a thousand ad views cost you', [fld('cost', 'Cost', 500), fld('imp', 'Impressions', 120000)], ({ cost, imp }) => [r('CPM', f((cost / imp) * 1000, 3))]),
  calc('business', 'cpc-calculator', 'CPC Calculator', 'What each ad click cost you', [fld('cost', 'Cost', 500), fld('clicks', 'Clicks', 640)], ({ cost, clicks }) => [r('CPC', f(cost / clicks, 3))]),

  /* ---- lists of numbers ---- */
  u('average-calculator', 'Average Calculator', 'Mean, median, mode and sum of a list', (s) => {
    const x = stats(s);
    return `Count: ${x.n}\nSum: ${f(x.sum, 6)}\nMean: ${f(x.mean, 6)}\nMedian: ${f(x.median, 6)}\nMode: ${x.mode.length ? x.mode.join(', ') : 'none'}\nMin: ${x.sorted[0]}\nMax: ${x.sorted[x.n - 1]}\nRange: ${f(x.sorted[x.n - 1] - x.sorted[0], 6)}`;
  }, { placeholder: '4, 8, 15, 16, 23, 42' }),
  u('statistics-calculator', 'Statistics Calculator', 'Full descriptive statistics for a data set', (s) => {
    const x = stats(s);
    return [`Count: ${x.n}`, `Mean: ${f(x.mean, 6)}`, `Median: ${f(x.median, 6)}`, `Q1: ${f(quantile(x.sorted, 0.25), 6)}`, `Q3: ${f(quantile(x.sorted, 0.75), 6)}`, `IQR: ${f(quantile(x.sorted, 0.75) - quantile(x.sorted, 0.25), 6)}`,
      `Variance (population): ${f(x.ss / x.n, 6)}`, `Variance (sample): ${x.n > 1 ? f(x.ss / (x.n - 1), 6) : '-'}`, `Std deviation (population): ${f(Math.sqrt(x.ss / x.n), 6)}`, `Std deviation (sample): ${x.n > 1 ? f(Math.sqrt(x.ss / (x.n - 1)), 6) : '-'}`,
      `Standard error: ${x.n > 1 ? f(Math.sqrt(x.ss / (x.n - 1)) / Math.sqrt(x.n), 6) : '-'}`, `Min: ${x.sorted[0]}`, `Max: ${x.sorted[x.n - 1]}`, `Sum: ${f(x.sum, 6)}`].join('\n');
  }, { placeholder: '4, 8, 15, 16, 23, 42' }),
  dt('standard-deviation', 'Standard Deviation', 'Population and sample standard deviation', (s) => {
    const x = stats(s);
    return `Count: ${x.n}\nMean: ${f(x.mean, 6)}\nPopulation SD: ${f(Math.sqrt(x.ss / x.n), 6)}\nSample SD: ${x.n > 1 ? f(Math.sqrt(x.ss / (x.n - 1)), 6) : '-'}\nCoefficient of variation: ${pct((Math.sqrt(x.ss / x.n) / x.mean) * 100)}`;
  }, { placeholder: '4, 8, 15, 16, 23, 42' }),
  dt('percentile-calculator', 'Percentile Calculator', 'Value at any percentile, linear interpolation', (s, o) => {
    const x = stats(s), p = Math.min(100, Math.max(0, Number(o.p)));
    return `P${p}: ${f(quantile(x.sorted, p / 100), 6)}\n\nP10: ${f(quantile(x.sorted, 0.1), 6)}\nP25: ${f(quantile(x.sorted, 0.25), 6)}\nP50: ${f(x.median, 6)}\nP75: ${f(quantile(x.sorted, 0.75), 6)}\nP90: ${f(quantile(x.sorted, 0.9), 6)}\nP99: ${f(quantile(x.sorted, 0.99), 6)}`;
  }, { options: [num('p', 'Percentile', 95, 0, 100)], placeholder: '4, 8, 15, 16, 23, 42' }),
  u('weighted-average', 'Weighted Average', 'One value and its weight per line', (s) => {
    const rows = s.split(/\r?\n/).filter((l) => l.trim()).map((l) => (l.match(/-?\d+(?:\.\d+)?/g) || []).map(Number));
    if (rows.some((x) => x.length < 2)) throw new Error('Each line needs a value and a weight, for example: 85 3');
    const w = rows.reduce((a, x) => a + x[1], 0);
    return `Weighted average: ${f(rows.reduce((a, x) => a + x[0] * x[1], 0) / w, 6)}\nTotal weight: ${f(w, 6)}\nPlain average: ${f(rows.reduce((a, x) => a + x[0], 0) / rows.length, 6)}`;
  }, { placeholder: '85 3\n92 4\n78 2' }),
  u('prime-checker', 'Prime Checker', 'Test a number and show its prime factors', (s) => {
    const n = Number(s.trim());
    if (!Number.isInteger(n) || n < 2 || n > 1e15) throw new Error('Enter a whole number between 2 and 1,000,000,000,000,000');
    const fac: number[] = [];
    let m = n;
    for (let p = 2; p * p <= m; p += p === 2 ? 1 : 2) while (m % p === 0) { fac.push(p); m /= p; }
    if (m > 1) fac.push(m);
    return fac.length === 1 ? `${n} is prime` : `${n} is not prime\nPrime factors: ${fac.join(' x ')}\nDivisor count: ${Object.values(fac.reduce((a: Record<number, number>, p) => ({ ...a, [p]: (a[p] || 0) + 1 }), {})).reduce((a, e) => a * (e + 1), 1)}`;
  }, { placeholder: '97' }),
  u('gcd-lcm', 'GCD and LCM', 'Largest shared factor and smallest shared multiple of a list', (s) => {
    const v = (s.match(/\d+/g) || []).map(BigInt);
    if (v.length < 2) throw new Error('Enter two or more whole numbers');
    const g = v.reduce(bgcd);
    return `GCD: ${g}\nLCM: ${v.reduce((a, b) => (a && b ? (a * b) / bgcd(a, b) : 0n))}`;
  }, { placeholder: '12 18 30' }),
  u('factorial-calculator', 'Factorial Calculator', 'Exact n! for large n', (s) => {
    const n = Number(s.trim());
    if (!Number.isInteger(n) || n < 0 || n > 5000) throw new Error('Enter a whole number from 0 to 5000');
    let out = 1n;
    for (let i = 2n; i <= BigInt(n); i++) out *= i;
    const str = out.toString();
    return `${n}! = ${str}\n\nDigits: ${str.length}`;
  }, { placeholder: '20' }),
  u('fraction-calculator', 'Fraction Calculator', 'Do arithmetic on fractions and get the simplified answer', (s) => {
    const m = s.trim().match(/^(-?\d+)(?:\/(\d+))?(?:\s*([+\-*x×÷:]|\s\/\s)\s*(-?\d+)(?:\/(\d+))?)?$/);
    if (!m) throw new Error('Try 1/2 + 3/4, 5/6 x 2 or 3/4 / 2/5 (spaces around the divide sign)');
    const [a, b, c, e] = [BigInt(m[1]), BigInt(m[2] || 1), BigInt(m[4] || 0), BigInt(m[5] || 1)];
    const op = (m[3] || '').trim();
    let n = a, d = b;
    if (op === '+') { n = a * e + c * b; d = b * e; }
    else if (op === '-') { n = a * e - c * b; d = b * e; }
    else if (op === '*' || op === 'x' || op === '×') { n = a * c; d = b * e; }
    else if (op) { n = a * e; d = b * c; }
    if (d === 0n) throw new Error('Division by zero');
    if (d < 0n) { n = -n; d = -d; }
    const g = bgcd(n, d) || 1n;
    n /= g; d /= g;
    const whole = n / d, rem = (n < 0n ? -n : n) % d;
    return `Result: ${d === 1n ? n : `${n}/${d}`}\nMixed: ${rem === 0n ? whole : whole === 0n ? `${n}/${d}` : `${whole} ${rem}/${d}`}\nDecimal: ${f(Number(n) / Number(d), 8)}`;
  }, { placeholder: '1/2 + 3/4' }),
  u('roman-numerals', 'Roman Numerals', 'Convert numbers to Roman numerals and back', (s) => s.split(/\r?\n/).filter((l) => l.trim()).map((l) => {
    const raw = l.trim().toUpperCase();
    if (/^\d+$/.test(raw)) { if (+raw < 1 || +raw > 3999) throw new Error('Roman numerals cover 1 to 3999'); return `${raw} = ${toRoman(+raw)}`; }
    if (!/^[MDCLXVI]+$/.test(raw)) throw new Error(`"${l.trim()}" is neither a number nor a Roman numeral`);
    const vals = [...raw].map((c) => ({ M: 1000, D: 500, C: 100, L: 50, X: 10, V: 5, I: 1 })[c]!);
    const n = vals.reduce((a, v, i) => a + (v < (vals[i + 1] || 0) ? -v : v), 0);
    if (toRoman(n) !== raw) throw new Error(`"${raw}" is not a well-formed Roman numeral`);
    return `${raw} = ${n}`;
  }).join('\n'), { placeholder: '2026 or MMXXVI' }),
  u('number-to-words', 'Number to Words', 'Spell out a number in English', (s) => s.split(/\r?\n/).filter((l) => l.trim()).map(inWords).join('\n'), { placeholder: '1250000', keywords: ['amount in words'] }),

  /* ---- random ---- */
  u('random-number', 'Random Number', 'Random whole numbers in a range', (_, o) => {
    const lo = Math.ceil(Number(o.min)), hi = Math.floor(Number(o.max)), n = Math.min(Number(o.count) || 1, 1000);
    if (!(hi >= lo)) throw new Error('Max must be at least min');
    if (o.unique && hi - lo + 1 < n) throw new Error('The range is too small for that many unique numbers');
    const out = new Set<number>(), list: number[] = [];
    while (list.length < n) { const v = lo + randInt(hi - lo + 1); if (!o.unique || !out.has(v)) { out.add(v); list.push(v); } }
    return list.join('\n');
  }, { input: false, options: [num('min', 'Min', 1), num('max', 'Max', 100), num('count', 'How many', 1, 1, 1000), bool('unique', 'No repeats')] }),
  u('dice-roller', 'Dice Roller', 'Roll any dice, such as 2d6 or 1d20+3', (_, o) => {
    const m = String(o.dice).trim().toLowerCase().match(/^(\d*)d(\d+)\s*([+-]\s*\d+)?$/);
    if (!m) throw new Error('Use dice notation such as 2d6, d20 or 3d8+2');
    const n = Math.min(+m[1] || 1, 100), sides = +m[2], mod = m[3] ? +m[3].replace(/\s/g, '') : 0;
    if (sides < 2) throw new Error('A die needs at least 2 sides');
    const rolls = Array.from({ length: n }, () => randInt(sides) + 1);
    return `Rolls: ${rolls.join(', ')}\nTotal: ${rolls.reduce((a, b) => a + b, 0) + mod}${mod ? ` (including ${mod > 0 ? '+' : ''}${mod})` : ''}`;
  }, { input: false, options: [text('dice', 'Dice', '2d6')] }),
  u('random-picker', 'Random Picker', 'Pick winners from a list, one item per line', (s, o) => {
    const items = s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (let i = items.length - 1; i > 0; i--) { const j = randInt(i + 1); [items[i], items[j]] = [items[j], items[i]]; }
    return items.slice(0, Math.max(1, Number(o.count) || 1)).join('\n');
  }, { options: [num('count', 'How many to pick', 1, 1, 1000)] }),
  u('random-color', 'Random Color', 'Random colours as HEX, RGB and HSL', (_, o) => Array.from({ length: Math.min(Number(o.count) || 1, 100) }, () => {
    const [rr, g, b] = [randInt(256), randInt(256), randInt(256)];
    return `#${[rr, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}   rgb(${rr} ${g} ${b})`;
  }).join('\n'), { input: false, options: [num('count', 'How many', 5, 1, 100)] }),
  u('random-name', 'Random Name', 'Random placeholder names for mock-ups and tests', (_, o) => {
    const first = ['Ada', 'Lin', 'Mateo', 'Sara', 'Noah', 'Yuki', 'Omar', 'Elena', 'Kofi', 'Priya', 'Lucas', 'Hana', 'Amir', 'Zoe', 'Ravi', 'Maya', 'Tariq', 'Ingrid', 'Diego', 'Aiko'];
    const last = ['Okafor', 'Chen', 'Rossi', 'Khan', 'Berg', 'Tanaka', 'Haddad', 'Petrova', 'Mensah', 'Nair', 'Silva', 'Novak', 'Rahman', 'Dubois', 'Iyer', 'Cohen', 'Aziz', 'Larsen', 'Morales', 'Sato'];
    return Array.from({ length: Math.min(Number(o.count) || 1, 500) }, () => `${first[randInt(first.length)]} ${last[randInt(last.length)]}`).join('\n');
  }, { input: false, options: [num('count', 'How many', 10, 1, 500)] }),

  /* ---- dates and time ---- */
  u('date-difference', 'Date Difference', 'Time between two dates', (_, o) => {
    const a = date(o.from), b = date(o.to), d = days(a, b), p = d >= 0 ? ymd(a, b) : ymd(b, a);
    return `From: ${nice(a)}\nTo: ${nice(b)}\n\n${p.y} years, ${p.m} months, ${p.d} days${d < 0 ? ' (end is before start)' : ''}\nTotal days: ${Math.abs(d).toLocaleString()}\nWeeks: ${f(Math.abs(d) / 7, 1)}\nHours: ${(Math.abs(d) * 24).toLocaleString()}`;
  }, { input: false, options: [text('from', 'From (YYYY-MM-DD)', '2026-01-01'), text('to', 'To (YYYY-MM-DD)', 'today')] }),
  u('add-days', 'Add Days to Date', 'Find the date a number of days from another', (_, o) => {
    const a = date(o.date), b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + Math.round(Number(o.days) || 0));
    return `${nice(b)}\nISO: ${b.getFullYear()}-${String(b.getMonth() + 1).padStart(2, '0')}-${String(b.getDate()).padStart(2, '0')}\nISO week: ${isoWeek(b).week}`;
  }, { input: false, options: [text('date', 'Start (YYYY-MM-DD)', 'today'), num('days', 'Days to add (negative to subtract)', 90)] }),
  u('working-days', 'Working Days', 'Count weekdays between two dates', (_, o) => {
    const a = day0(date(o.from)), b = day0(date(o.to));
    if (b < a) throw new Error('The end date is before the start date');
    if (days(a, b) > 73000) throw new Error('That range is too long');
    let work = 0;
    for (const t = new Date(a); t <= b; t.setDate(t.getDate() + 1)) if (t.getDay() % 6) work++;
    return `Working days (Mon to Fri, both dates included): ${work}\nWeekend days: ${days(a, b) + 1 - work}\nCalendar days: ${days(a, b) + 1}\n\nPublic holidays are not subtracted.`;
  }, { input: false, options: [text('from', 'From (YYYY-MM-DD)', '2026-01-01'), text('to', 'To (YYYY-MM-DD)', '2026-12-31')] }),
  u('age-calculator', 'Age Calculator', 'Exact age from a date of birth', (s) => {
    const b = date(s), now = new Date();
    if (b > now) throw new Error('That date is in the future');
    const p = ymd(b, now);
    let next = new Date(now.getFullYear(), b.getMonth(), b.getDate());
    if (day0(next) < day0(now)) next = new Date(now.getFullYear() + 1, b.getMonth(), b.getDate());
    return `Age: ${p.y} years, ${p.m} months, ${p.d} days\nBorn on a ${b.toLocaleDateString(undefined, { weekday: 'long' })}\nDays lived: ${days(b, now).toLocaleString()}\nNext birthday in ${days(now, next)} days`;
  }, { placeholder: '1990-05-17' }),
  u('week-number', 'Week Number', 'ISO week number for any date', (s) => {
    const d = date(s), w = isoWeek(d);
    return `${nice(d)}\nISO week: ${w.week} of ${w.year}\nISO format: ${w.year}-W${String(w.week).padStart(2, '0')}-${d.getDay() || 7}\nDay of year: ${days(new Date(d.getFullYear(), 0, 1), d) + 1}`;
  }, { placeholder: 'A date such as 2026-12-10, or leave empty for today' }),
  u('relative-time', 'Relative Time', 'How long ago or how far away a date is', (s) => {
    const d = date(s), sec = (d.getTime() - Date.now()) / 1000, a = Math.abs(sec);
    const [v, unit] = a < 60 ? [sec, 'second'] : a < 3600 ? [sec / 60, 'minute'] : a < 86400 ? [sec / 3600, 'hour'] : a < 2629800 ? [sec / 86400, 'day'] : a < 31557600 ? [sec / 2629800, 'month'] : [sec / 31557600, 'year'];
    return `${new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(Math.round(v as number), unit as Intl.RelativeTimeFormatUnit)}\n${d.toLocaleString()}\nExact gap: ${span(sec)}`;
  }, { placeholder: '2027-01-01 or 2026-12-10T09:00' }),
  u('duration-calculator', 'Duration Calculator', 'Convert a duration between units', (s) => {
    const sec = toSec(s);
    return `${span(sec)}\n\nSeconds: ${f(sec)}\nMinutes: ${f(sec / 60, 4)}\nHours: ${f(sec / 3600, 4)}\nDays: ${f(sec / 86400, 4)}\nWeeks: ${f(sec / 604800, 4)}`;
  }, { placeholder: '1h 30m, 01:30:00 or 5400' }),
  u('time-calculator', 'Time Calculator', 'Add and subtract times, one per line', (s) => {
    const total = s.split(/\r?\n/).filter((l) => l.trim()).reduce((a, l) => a + (l.trim().startsWith('-') ? -1 : 1) * toSec(l.replace(/^[+-]\s*/, '')), 0);
    const abs = Math.abs(total);
    return `Total: ${total < 0 ? '-' : ''}${Math.floor(abs / 3600)}:${String(Math.floor(abs / 60) % 60).padStart(2, '0')}:${String(Math.round(abs) % 60).padStart(2, '0')}\n${span(total)}\nDecimal hours: ${f(total / 3600, 4)}`;
  }, { placeholder: '1:45\n2h 30m\n- 0:20' }),
  u('timezone-converter', 'Time Zone Converter', 'See one moment in major time zones', (s) => inZones(s.trim() ? date(s) : new Date()), { placeholder: 'A local date and time such as 2026-12-10T15:00, or leave empty for now' }),
  u('world-clock', 'World Clock', 'Current time in major cities', () => inZones(new Date()), { input: false }),
  u('iso-8601-formatter', 'ISO 8601 Formatter', 'A date in ISO 8601 and other standard formats', (s) => {
    const d = s.trim() ? date(s) : new Date(), w = isoWeek(d);
    return `ISO 8601 (UTC): ${d.toISOString()}\nLocal date: ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}\nWeek date: ${w.year}-W${String(w.week).padStart(2, '0')}-${d.getDay() || 7}\nRFC 2822: ${d.toUTCString()}\nUnix: ${Math.floor(d.getTime() / 1000)}`;
  }, { placeholder: 'A date and time, or leave empty for now' }),
  u('bytes-converter', 'Bytes Converter', 'A byte count in every common unit', (s) => {
    const m = s.trim().match(/^([\d.,]+)\s*([kmgtp]?i?b?)?$/i);
    if (!m) throw new Error('Try 1536, 1.5 GB or 512 MiB');
    const unit = (m[2] || 'b').toLowerCase().replace(/b$/, ''), i = 'kmgtp'.indexOf(unit[0] ?? '') + 1;
    const bytes = parseFloat(m[1].replace(/,/g, '')) * (unit.endsWith('i') ? 1024 : 1000) ** i;
    return `Bytes: ${f(bytes, 0)}\nBits: ${f(bytes * 8, 0)}\n\nKB: ${f(bytes / 1e3, 4)}\nMB: ${f(bytes / 1e6, 4)}\nGB: ${f(bytes / 1e9, 4)}\nTB: ${f(bytes / 1e12, 6)}\n\nKiB: ${f(bytes / 1024, 4)}\nMiB: ${f(bytes / 1024 ** 2, 4)}\nGiB: ${f(bytes / 1024 ** 3, 4)}\nTiB: ${f(bytes / 1024 ** 4, 6)}`;
  }, { placeholder: '1.5 GB' }),
  u('resolution-calculator', 'Resolution Calculator', 'Megapixels, aspect ratio and print size from pixels', (s, o) => {
    const [w, h] = (s.match(/\d+/g) || []).map(Number);
    if (!w || !h) throw new Error('Enter width and height, for example 4000 x 3000');
    const g = gcd(w, h), dpi = Number(o.dpi) || 300;
    return `Megapixels: ${f((w * h) / 1e6)}\nAspect ratio: ${w / g}:${h / g} (${f(w / h, 3)})\nPrint size at ${dpi} DPI: ${f(w / dpi)} x ${f(h / dpi)} in (${f((w / dpi) * 2.54, 1)} x ${f((h / dpi) * 2.54, 1)} cm)\nUncompressed 24-bit: ${f((w * h * 3) / 1e6, 1)} MB`;
  }, { options: [sel('dpi', 'Print DPI', ['72', '150', '300', '600'], '300')], placeholder: '4000 x 3000' }),
];
