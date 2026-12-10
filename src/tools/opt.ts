import type { Option } from './types';

export const text = (key: string, label: string, def = ''): Option => ({ key, label, type: 'text', default: def });
export const num = (key: string, label: string, def: number, min?: number, max?: number): Option => ({ key, label, type: 'number', default: def, min, max });
export const bool = (key: string, label: string, def = false): Option => ({ key, label, type: 'boolean', default: def });
export const sel = (key: string, label: string, choices: string[], def = choices[0]): Option => ({ key, label, type: 'select', default: def, choices });
