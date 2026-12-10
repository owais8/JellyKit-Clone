import type { ComponentType, LazyExoticComponent } from 'react';

export type CategoryId =
  | 'images' | 'pdf' | 'data' | 'developer' | 'text'
  | 'design' | 'files' | 'utilities' | 'business' | 'security' | 'social' | 'media';

export type Opts = Record<string, any>;

export interface Option {
  key: string;
  label: string;
  type: 'number' | 'boolean' | 'select' | 'text';
  default: string | number | boolean;
  min?: number;
  max?: number;
  choices?: string[];
}

interface Base {
  id: string;
  name: string;
  desc: string;
  category: CategoryId;
  keywords?: string[];
}

/** Text in, text out. `input: false` makes it a generator with a Generate button. */
export interface TransformTool extends Base {
  kind: 'transform';
  input?: false;
  placeholder?: string;
  options?: Option[];
  run: (input: string, o: Opts) => string | Promise<string>;
}

export interface Field { key: string; label: string; default: number; suffix?: string }

export interface CalcTool extends Base {
  kind: 'calc';
  fields: Field[];
  compute: (v: Record<string, number>) => { label: string; value: string }[];
}

export interface UnitDef { toBase: (n: number) => number; fromBase: (n: number) => number }

export interface UnitTool extends Base {
  kind: 'unit';
  units: Record<string, UnitDef>;
  from: string;
  to: string;
}

export interface CustomTool extends Base {
  kind: 'custom';
  component: LazyExoticComponent<ComponentType<any>>;
  props?: Record<string, unknown>;
}

export type Tool = TransformTool | CalcTool | UnitTool | CustomTool;

export const maker = (category: CategoryId) =>
  (id: string, name: string, desc: string, run: TransformTool['run'], extra: Partial<TransformTool> = {}): TransformTool =>
    ({ kind: 'transform', category, id, name, desc, run, ...extra });
