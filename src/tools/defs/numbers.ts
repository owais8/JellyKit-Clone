import type { CalcTool, CategoryId, Field, Tool, UnitDef, UnitTool } from '../types';
import { fmtNum as f } from '../../lib/util';

const lin = (k: number): UnitDef => ({ toBase: (n) => n * k, fromBase: (n) => n / k });
const linear = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, lin(v)]));

const unit = (id: string, name: string, units: Record<string, UnitDef>, from: string, to: string): UnitTool => ({
  kind: 'unit', category: 'utilities', id, name, desc: `Change a ${name.replace(' Converter', '').toLowerCase()} figure from one unit to another`, units, from, to, keywords: Object.keys(units),
});

const calc = (category: CategoryId, id: string, name: string, desc: string, fields: Field[], compute: CalcTool['compute']): CalcTool =>
  ({ kind: 'calc', category, id, name, desc, fields, compute });
const fld = (key: string, label: string, def: number, suffix?: string): Field => ({ key, label, default: def, suffix });
const r = (label: string, value: string) => ({ label, value });
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

export const unitTools: Tool[] = [
  unit('length-converter', 'Length Converter', linear({ Millimetre: 0.001, Centimetre: 0.01, Metre: 1, Kilometre: 1000, Inch: 0.0254, Foot: 0.3048, Yard: 0.9144, Mile: 1609.344, 'Nautical mile': 1852 }), 'Metre', 'Foot'),
  unit('weight-converter', 'Weight Converter', linear({ Milligram: 1e-6, Gram: 0.001, Kilogram: 1, Tonne: 1000, Ounce: 0.028349523125, Pound: 0.45359237, Stone: 6.35029318 }), 'Kilogram', 'Pound'),
  unit('temperature-converter', 'Temperature Converter', {
    Celsius: lin(1),
    Fahrenheit: { toBase: (n) => (n - 32) / 1.8, fromBase: (n) => n * 1.8 + 32 },
    Kelvin: { toBase: (n) => n - 273.15, fromBase: (n) => n + 273.15 },
  }, 'Celsius', 'Fahrenheit'),
  unit('speed-converter', 'Speed Converter', linear({ 'Metres per second': 1, 'Kilometres per hour': 1 / 3.6, 'Miles per hour': 0.44704, Knot: 1852 / 3600, 'Feet per second': 0.3048 }), 'Kilometres per hour', 'Miles per hour'),
  unit('area-converter', 'Area Converter', linear({ 'Square centimetre': 1e-4, 'Square metre': 1, Hectare: 1e4, 'Square kilometre': 1e6, 'Square inch': 0.00064516, 'Square foot': 0.09290304, 'Square yard': 0.83612736, Acre: 4046.8564224, 'Square mile': 2589988.110336 }), 'Square metre', 'Square foot'),
  unit('volume-converter', 'Volume Converter', linear({ Millilitre: 0.001, Litre: 1, 'Cubic metre': 1000, 'Teaspoon (US)': 0.00492892159375, 'Tablespoon (US)': 0.01478676478125, 'Fluid ounce (US)': 0.0295735295625, 'Cup (US)': 0.2365882365, 'Pint (US)': 0.473176473, 'Gallon (US)': 3.785411784, 'Gallon (UK)': 4.54609 }), 'Litre', 'Gallon (US)'),
  unit('data-size-converter', 'Data Size Converter', linear({ Bit: 0.125, Byte: 1, 'Kilobyte (KB)': 1e3, 'Megabyte (MB)': 1e6, 'Gigabyte (GB)': 1e9, 'Terabyte (TB)': 1e12, 'Kibibyte (KiB)': 1024, 'Mebibyte (MiB)': 1024 ** 2, 'Gibibyte (GiB)': 1024 ** 3, 'Tebibyte (TiB)': 1024 ** 4 }), 'Megabyte (MB)', 'Mebibyte (MiB)'),
  unit('time-converter', 'Time Converter', linear({ Millisecond: 0.001, Second: 1, Minute: 60, Hour: 3600, Day: 86400, Week: 604800, 'Year (365 days)': 31536000 }), 'Hour', 'Minute'),
  unit('pressure-converter', 'Pressure Converter', linear({ Pascal: 1, Kilopascal: 1000, Bar: 1e5, Atmosphere: 101325, PSI: 6894.757293168, mmHg: 133.322387415 }), 'Bar', 'PSI'),
  unit('energy-converter', 'Energy Converter', linear({ Joule: 1, Kilojoule: 1000, Calorie: 4.184, Kilocalorie: 4184, 'Watt hour': 3600, 'Kilowatt hour': 3.6e6, BTU: 1055.05585262 }), 'Kilocalorie', 'Kilojoule'),
  unit('angle-converter', 'Angle Converter', linear({ Degree: 1, Radian: 180 / Math.PI, Gradian: 0.9, Turn: 360 }), 'Degree', 'Radian'),
];

export const calcTools: Tool[] = [
  calc('utilities', 'percentage-calculator', 'Percentage Calculator', 'Percent of, percent share and percent change', [fld('a', 'A', 20), fld('b', 'B', 150)], ({ a, b }) => [
    r(`${f(a)}% of ${f(b)}`, f((a / 100) * b, 4)),
    r(`${f(a)} is what % of ${f(b)}`, f((a / b) * 100, 4) + '%'),
    r(`Change from ${f(a)} to ${f(b)}`, f(((b - a) / a) * 100, 4) + '%'),
  ]),
  calc('utilities', 'compound-interest', 'Compound Interest', 'Growth with monthly contributions, compounded monthly', [fld('p', 'Starting amount', 10000), fld('rate', 'Annual rate', 7, '%'), fld('years', 'Years', 10), fld('c', 'Monthly contribution', 200)], ({ p, rate, years, c }) => {
    const i = rate / 100 / 12, n = years * 12;
    const g = (1 + i) ** n;
    const fv = p * g + (i ? (c * (g - 1)) / i : c * n);
    const paid = p + c * n;
    return [r('Final balance', f(fv)), r('Total paid in', f(paid)), r('Interest earned', f(fv - paid))];
  }),
  calc('utilities', 'loan-calculator', 'Loan Calculator', 'Monthly payment and total interest on a fixed-rate loan', [fld('p', 'Loan amount', 250000), fld('rate', 'Annual rate', 6, '%'), fld('years', 'Years', 25)], ({ p, rate, years }) => {
    const i = rate / 100 / 12, n = years * 12;
    const m = i ? (p * i) / (1 - (1 + i) ** -n) : p / n;
    return [r('Monthly payment', f(m)), r('Total repaid', f(m * n)), r('Total interest', f(m * n - p))];
  }),
  calc('utilities', 'aspect-ratio-calculator', 'Aspect Ratio Calculator', 'Simplify a ratio and scale dimensions', [fld('w', 'Width', 1920), fld('h', 'Height', 1080), fld('nw', 'New width', 1280)], ({ w, h, nw }) => {
    const g = gcd(Math.round(w), Math.round(h)) || 1;
    return [r('Ratio', `${Math.round(w) / g}:${Math.round(h) / g}`), r('Decimal', f(w / h, 4)), r('New height', f((nw * h) / w))];
  }),
  calc('utilities', 'bmi-calculator', 'BMI Calculator', 'Body mass index from weight and height', [fld('kg', 'Weight', 70, 'kg'), fld('cm', 'Height', 175, 'cm')], ({ kg, cm }) => {
    const b = kg / (cm / 100) ** 2;
    return [r('BMI', f(b, 1)), r('WHO category', b < 18.5 ? 'Underweight' : b < 25 ? 'Normal weight' : b < 30 ? 'Overweight' : 'Obese')];
  }),
  calc('utilities', 'tip-calculator', 'Tip Calculator', 'Work out the tip and what each person owes', [fld('bill', 'Bill', 80), fld('tip', 'Tip', 15, '%'), fld('people', 'People', 2)], ({ bill, tip, people }) => {
    const t = (bill * tip) / 100;
    return [r('Tip', f(t)), r('Total', f(bill + t)), r('Per person', f((bill + t) / Math.max(1, people)))];
  }),
  calc('utilities', 'discount-calculator', 'Discount Calculator', 'Sale price and amount saved', [fld('price', 'Original price', 120), fld('off', 'Discount', 25, '%')], ({ price, off }) => [
    r('You pay', f(price * (1 - off / 100))), r('You save', f((price * off) / 100)),
  ]),
  calc('business', 'profit-margin-calculator', 'Profit Margin Calculator', 'See profit, margin and markup for a given cost and price', [fld('cost', 'Cost', 60), fld('price', 'Selling price', 100)], ({ cost, price }) => [
    r('Profit', f(price - cost)), r('Margin', f(((price - cost) / price) * 100) + '%'), r('Markup', f(((price - cost) / cost) * 100) + '%'),
  ]),
  calc('business', 'markup-calculator', 'Markup Calculator', 'Find the selling price that gives the markup you want', [fld('cost', 'Cost', 60), fld('markup', 'Markup', 40, '%')], ({ cost, markup }) => {
    const price = cost * (1 + markup / 100);
    return [r('Selling price', f(price)), r('Profit', f(price - cost)), r('Margin', f(((price - cost) / price) * 100) + '%')];
  }),
  calc('business', 'break-even-calculator', 'Break-even Calculator', 'How many sales it takes before costs are covered', [fld('fixed', 'Fixed costs', 50000), fld('price', 'Price per unit', 40), fld('variable', 'Variable cost per unit', 15)], ({ fixed, price, variable }) => {
    const m = price - variable;
    if (m <= 0) return [r('Break-even', 'Never: price does not cover variable cost')];
    return [r('Contribution per unit', f(m)), r('Break-even units', f(Math.ceil(fixed / m), 0)), r('Break-even revenue', f((fixed / m) * price))];
  }),
  calc('business', 'sales-tax-calculator', 'Sales Tax / VAT Calculator', 'Add tax to a net amount or back it out of a gross one', [fld('amount', 'Amount', 1000), fld('rate', 'Tax rate', 18, '%')], ({ amount, rate }) => [
    r('If amount is net: tax', f((amount * rate) / 100)), r('If amount is net: gross', f(amount * (1 + rate / 100))),
    r('If amount is gross: net', f(amount / (1 + rate / 100))), r('If amount is gross: tax', f(amount - amount / (1 + rate / 100))),
  ]),
  calc('business', 'roi-calculator', 'ROI Calculator', 'Return on investment, total and annualized', [fld('cost', 'Amount invested', 10000), fld('value', 'Amount returned', 14500), fld('years', 'Years held', 3)], ({ cost, value, years }) => [
    r('Gain', f(value - cost)), r('ROI', f(((value - cost) / cost) * 100) + '%'), r('Annualized', f(((value / cost) ** (1 / years) - 1) * 100) + '%'),
  ]),
  calc('business', 'simple-interest-calculator', 'Simple Interest Calculator', 'Interest without compounding', [fld('p', 'Principal', 5000), fld('rate', 'Annual rate', 8, '%'), fld('years', 'Years', 3)], ({ p, rate, years }) => [
    r('Interest', f((p * rate * years) / 100)), r('Total', f(p * (1 + (rate * years) / 100))),
  ]),
];
