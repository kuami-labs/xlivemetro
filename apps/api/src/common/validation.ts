import { BadRequestException } from '@nestjs/common';

/** Identifiants GTFS d'IDFM : « IDFM:C01742 », « IDFM:463158 ». */
const GTFS_ID = /^IDFM:[A-Za-z0-9_-]{1,40}$/;
/** Course datée : « trip_id@AAAAMMJJ ». */
const TRIP_KEY = /^IDFM:[A-Za-z0-9_:.-]{1,120}@\d{8}$/;

export function gtfsId(value: string): string {
  if (!GTFS_ID.test(value)) throw new BadRequestException('identifiant invalide');
  return value;
}

export function tripKey(value: string): string {
  if (!TRIP_KEY.test(value)) throw new BadRequestException('identifiant de course invalide');
  return value;
}

export function searchQuery(value: unknown): string {
  const q = typeof value === 'string' ? value.trim() : '';
  if (q.length < 2 || q.length > 64) {
    throw new BadRequestException('la recherche doit faire entre 2 et 64 caractères');
  }
  return q;
}

/** Adresse saisie (F17) : 3 à 120 caractères, sans caractères de contrôle. */
export function addressQuery(value: unknown): string {
  const q = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  // eslint-disable-next-line no-control-regex
  if (q.length < 3 || q.length > 120 || /[\u0000-\u001f\u007f]/.test(q)) {
    throw new BadRequestException('l’adresse doit faire entre 3 et 120 caractères');
  }
  return q;
}

/** Heure d'un itinéraire (F20) : secondes Unix, de maintenant − 1 h à 8 jours (ADR 0026). */
export function journeyTime(value: unknown, now = Date.now()): number | undefined {
  if (value === undefined || value === '') return undefined;
  const sec = Number(value);
  const nowSec = Math.floor(now / 1000);
  if (!Number.isInteger(sec) || sec < nowSec - 3600 || sec > nowSec + 8 * 24 * 3600) {
    throw new BadRequestException('paramètre at invalide');
  }
  return sec;
}

/** Sens de l'heure : partir à (défaut) ou arriver avant. */
export function journeyMode(value: unknown): 'depart' | 'arrive' {
  if (value === undefined || value === '' || value === 'depart') return 'depart';
  if (value === 'arrive') return 'arrive';
  throw new BadRequestException('paramètre by invalide');
}

export const MODES = ['metro', 'rer', 'tram'] as const;
export type Mode = (typeof MODES)[number];

/** Modes exclus d'un itinéraire : « tram » ou « tram,rer » (F22). */
export function withoutModes(value: unknown): Mode[] {
  if (value === undefined || value === '') return [];
  if (typeof value !== 'string') throw new BadRequestException('paramètre without invalide');
  const modes = [...new Set(value.split(','))];
  if (
    modes.some((m) => !(MODES as readonly string[]).includes(m)) ||
    modes.length === MODES.length
  ) {
    throw new BadRequestException('paramètre without invalide');
  }
  return modes as Mode[];
}

/** Lignes à éviter : identifiants IDFM, 10 au plus (F22). */
export function lineIds(value: unknown): string[] {
  if (value === undefined || value === '') return [];
  if (typeof value !== 'string') throw new BadRequestException('paramètre avoid invalide');
  const ids = [...new Set(value.split(','))];
  if (ids.length > 10) throw new BadRequestException('paramètre avoid invalide');
  return ids.map(gtfsId);
}

export function optionalMode(value: unknown): Mode | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value === 'string' && (MODES as readonly string[]).includes(value)) {
    return value as Mode;
  }
  throw new BadRequestException('mode invalide');
}

/** Gares de départ ou d'arrivée avec un temps de marche : « IDFM:71673~240,IDFM:… » (5 au plus). */
export function stationPoints(value: unknown): { id: string; walkSec: number }[] {
  if (typeof value !== 'string' || value.length === 0 || value.length > 400) {
    throw new BadRequestException('liste de gares invalide');
  }
  const parts = value.split(',');
  if (parts.length > 5) throw new BadRequestException('5 gares au plus');
  return parts.map((p) => {
    const [id, sec = '0'] = p.split('~');
    const walkSec = Number(sec);
    if (!GTFS_ID.test(id) || !Number.isInteger(walkSec) || walkSec < 0 || walkSec > 3600) {
      throw new BadRequestException('gare ou temps de marche invalide');
    }
    return { id, walkSec };
  });
}
