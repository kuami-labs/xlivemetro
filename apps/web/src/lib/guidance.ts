/** Guidage en cours gardé dans l'onglet (F23) ; la logique des étapes est dans @xlivemetro/shared. */
import type { Journey } from '@xlivemetro/shared';

export {
  guidanceSteps,
  minutesLeft,
  stepAt,
  stepProgress,
  stepText,
  type Step,
} from '@xlivemetro/shared';

const KEY = 'xlivemetro:guidage';

export interface SavedGuidance {
  journey: Journey;
  destination: string;
}

/** Guidage en cours, gardé pour l'onglet (sessionStorage) : survit à un rechargement. */
export function loadGuidance(
  storage: Pick<Storage, 'getItem'> = sessionStorage,
): SavedGuidance | null {
  try {
    const v = JSON.parse(storage.getItem(KEY) ?? 'null') as Partial<SavedGuidance> | null;
    if (v && typeof v.destination === 'string' && v.journey && Array.isArray(v.journey.legs)) {
      return v as SavedGuidance;
    }
  } catch {
    // illisible : ignoré
  }
  return null;
}

export function saveGuidance(
  g: SavedGuidance | null,
  storage: Pick<Storage, 'setItem' | 'removeItem'> = sessionStorage,
) {
  if (g) storage.setItem(KEY, JSON.stringify(g));
  else storage.removeItem(KEY);
}
