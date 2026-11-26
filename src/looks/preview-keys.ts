import type { LibraryEntry } from './looks';

/** What a preview is remembered by: a preset by its id, a show look by id and revision (an edit gives a fresh still). Videos and Camera have no render, so they keep their value. */
export function previewKey(entry: LibraryEntry): string {
  if (entry.value.startsWith('look:')) return `${entry.value}:${entry.revision ?? 0}`;
  return entry.value;
}

/** Keeps `url` under `key`, dropping the oldest entries once the cache would hold more than `limit`. */
export function remember(cache: Map<string, string>, key: string, url: string, limit: number): void {
  cache.delete(key);
  cache.set(key, url);
  while (cache.size > limit) {
    const oldest = cache.keys().next();
    if (oldest.done) break;
    cache.delete(oldest.value);
  }
}
