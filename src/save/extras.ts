/**
 * UI state that is not part of the sim but should survive a save (camera,
 * control groups, ...). A module registers a provider once; saves call
 * `save()` on each, loads hand back what was stored (or nothing for saves made
 * before the provider existed, so `load` must accept `undefined`).
 *
 *   registerSaveExtra('controlGroups', { save: () => groups, load: (v) => { ... } });
 */
export interface SaveExtra {
  save(): unknown;
  load(value: unknown): void;
}

const providers = new Map<string, SaveExtra>();

export function registerSaveExtra(key: string, p: SaveExtra): void {
  providers.set(key, p);
}

export function collectExtras(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, p] of providers) {
    try {
      out[k] = structuredClone(p.save());
    } catch {
      /* a provider failing must not block the save */
    }
  }
  return out;
}

export function applyExtras(extras: Record<string, unknown>): void {
  for (const [k, p] of providers) {
    try {
      p.load(extras[k]);
    } catch {
      /* ignore stale or malformed UI extras */
    }
  }
}
