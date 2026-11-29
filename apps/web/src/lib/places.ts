/**
 * Lieux enregistrés (F21, ADR 0025) : Maison, Travail et adresses favorites, dans le
 * navigateur seulement. Une adresse est gardée avec ses coordonnées : elle n'est plus
 * jamais renvoyée au géocodage. Les gares favorites restent dans `favorites.ts` (F8).
 */
export type PlaceTarget =
  | { type: 'station'; id: string; name: string; lat: number; lon: number }
  | { type: 'address'; label: string; lat: number; lon: number };

export type PlaceSlot = 'home' | 'work';

export interface Places {
  home: PlaceTarget | null;
  work: PlaceTarget | null;
  /** Adresses favorites (20 au plus) */
  saved: PlaceTarget[];
}

const KEY = 'xlivemetro:lieux';
const EMPTY: Places = { home: null, work: null, saved: [] };

function num(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Lieu valide, sinon null (contenu du stockage local non fiable). */
export function asTarget(v: unknown): PlaceTarget | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  if (!num(o.lat) || !num(o.lon) || Math.abs(o.lat) > 90 || Math.abs(o.lon) > 180) return null;
  if (o.type === 'station' && typeof o.id === 'string' && typeof o.name === 'string') {
    return { type: 'station', id: o.id, name: o.name.slice(0, 120), lat: o.lat, lon: o.lon };
  }
  if (o.type === 'address' && typeof o.label === 'string') {
    return { type: 'address', label: o.label.slice(0, 200), lat: o.lat, lon: o.lon };
  }
  return null;
}

export function placeName(t: PlaceTarget): string {
  return t.type === 'station' ? t.name : t.label;
}

function same(a: PlaceTarget, b: PlaceTarget): boolean {
  return a.type === 'station' && b.type === 'station'
    ? a.id === b.id
    : placeName(a) === placeName(b);
}

export function loadPlaces(storage: Pick<Storage, 'getItem'> = localStorage): Places {
  try {
    const v = JSON.parse(storage.getItem(KEY) ?? 'null') as Record<string, unknown> | null;
    if (!v || typeof v !== 'object') return EMPTY;
    const saved = Array.isArray(v.saved) ? v.saved.map(asTarget).filter((t) => t !== null) : [];
    return { home: asTarget(v.home), work: asTarget(v.work), saved: saved.slice(0, 20) };
  } catch {
    return EMPTY;
  }
}

function save(p: Places, storage: Pick<Storage, 'setItem'>): Places {
  storage.setItem(KEY, JSON.stringify(p));
  return p;
}

export function setSlot(
  slot: PlaceSlot,
  target: PlaceTarget | null,
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): Places {
  return save({ ...loadPlaces(storage), [slot]: target }, storage);
}

export function toggleSaved(
  target: PlaceTarget,
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): Places {
  const p = loadPlaces(storage);
  const saved = p.saved.some((s) => same(s, target))
    ? p.saved.filter((s) => !same(s, target))
    : [...p.saved, target].slice(-20);
  return save({ ...p, saved }, storage);
}

export function isSaved(p: Places, target: PlaceTarget): boolean {
  return p.saved.some((s) => same(s, target));
}
