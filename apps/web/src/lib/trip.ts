/** Trajet en cours gardé dans l'onglet (F15) ; la logique est dans @xlivemetro/shared. */
export { reminderText, tripPhase, type TripCall, type TripPhase } from '@xlivemetro/shared';

const KEY = 'xlivemetro:trajet';

export interface SavedTrip {
  tripId: string;
  destinationId: string | null;
}

/** Trajet en cours, gardé pour l'onglet (sessionStorage) : survit à un rechargement. */
export function loadTrip(storage: Pick<Storage, 'getItem'> = sessionStorage): SavedTrip | null {
  try {
    const v = JSON.parse(storage.getItem(KEY) ?? 'null') as unknown;
    if (
      v &&
      typeof v === 'object' &&
      typeof (v as SavedTrip).tripId === 'string' &&
      ((v as SavedTrip).destinationId === null ||
        typeof (v as SavedTrip).destinationId === 'string')
    ) {
      return v as SavedTrip;
    }
  } catch {
    // contenu illisible : ignoré
  }
  return null;
}

export function saveTrip(
  trip: SavedTrip | null,
  storage: Pick<Storage, 'setItem' | 'removeItem'> = sessionStorage,
) {
  if (trip) storage.setItem(KEY, JSON.stringify(trip));
  else storage.removeItem(KEY);
}
