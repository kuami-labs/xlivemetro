/**
 * Heure d'un itinéraire (F20, ADR 0026) : maintenant, partir à ou arriver avant, un jour
 * parmi les 8 prochains. Heures de l'appareil (supposé à l'heure de Paris).
 */
export type When = { mode: 'now' } | { mode: 'depart' | 'arrive'; day: number; minutes: number };

export const HORIZON_DAYS = 8;
const STEP = 15;

/** Instant demandé en secondes Unix (undefined : maintenant). */
export function whenUnix(w: When, now: Date = new Date()): number | undefined {
  if (w.mode === 'now') return undefined;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + w.day, 0, w.minutes);
  return Math.floor(d.getTime() / 1000);
}

/** « Aujourd'hui », « Demain », puis « lun. 1 déc. ». */
export function dayLabel(offset: number, now: Date = new Date()): string {
  if (offset === 0) return 'Aujourd’hui';
  if (offset === 1) return 'Demain';
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function timeText(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** « Partir à 06:30 · demain », « Arriver avant 09:00 · aujourd'hui », « Maintenant ». */
export function whenLabel(w: When, now: Date = new Date()): string {
  if (w.mode === 'now') return 'Maintenant';
  const verb = w.mode === 'depart' ? 'Partir à' : 'Arriver avant';
  return `${verb} ${timeText(w.minutes)} · ${dayLabel(w.day, now).toLocaleLowerCase('fr-FR')}`;
}

/** Heure de départ par défaut : maintenant, arrondie au quart d'heure suivant. */
export function nextQuarter(now: Date = new Date()): { day: number; minutes: number } {
  const m = Math.ceil((now.getHours() * 60 + now.getMinutes()) / STEP) * STEP;
  return m >= 1440 ? { day: 1, minutes: 0 } : { day: 0, minutes: m };
}

/** ±15 minutes, en passant au jour voisin si besoin, dans l'horizon. */
export function shift(w: When, steps: number): When {
  if (w.mode === 'now') return w;
  let total = w.day * 1440 + w.minutes + steps * STEP;
  total = Math.max(0, Math.min(total, HORIZON_DAYS * 1440 - STEP));
  return { mode: w.mode, day: Math.floor(total / 1440), minutes: total % 1440 };
}

/** « 06:30 » saisi → minutes (null si invalide). */
export function parseTime(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}
