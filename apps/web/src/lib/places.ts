/**
 * Lieux enregistrés gardés dans le navigateur (F21, ADR 0025) ; types et validation dans
 * @xlivemetro/shared.
 */
import {
  asTarget,
  samePlace,
  type PlaceSlot,
  type PlaceTarget,
  type Places,
} from '@xlivemetro/shared';

export {
  asTarget,
  isSaved,
  placeName,
  type PlaceSlot,
  type PlaceTarget,
  type Places,
} from '@xlivemetro/shared';

const KEY = 'xlivemetro:lieux';
const EMPTY: Places = { home: null, work: null, saved: [] };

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
  const saved = p.saved.some((s) => samePlace(s, target))
    ? p.saved.filter((s) => !samePlace(s, target))
    : [...p.saved, target].slice(-20);
  return save({ ...p, saved }, storage);
}
