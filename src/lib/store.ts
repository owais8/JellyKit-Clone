import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
const cache: Record<string, string[]> = {};

function read(key: string): string[] {
  if (!(key in cache)) {
    try { cache[key] = JSON.parse(localStorage.getItem(key) || '[]'); } catch { cache[key] = []; }
  }
  return cache[key];
}

function write(key: string, v: string[]) {
  cache[key] = v;
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full or blocked */ }
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
};

export const useList = (key: string) => useSyncExternalStore(subscribe, () => read(key));

export const FAVS = 'tr.favs';
export const RECENT = 'tr.recent';

export function toggleFav(id: string) {
  const cur = read(FAVS);
  write(FAVS, cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
}

export function pushRecent(id: string) {
  const cur = read(RECENT);
  if (cur[0] === id) return;
  write(RECENT, [id, ...cur.filter((x) => x !== id)].slice(0, 8));
}
