/**
 * Guidage pas à pas (F23, ADR 0028) : étapes d'un itinéraire et étape en cours selon l'heure.
 * Logique pure, testée ; l'interface y ajoute le suivi en direct du train (arrêts restants).
 */
import type { Journey, JourneyLeg } from './api';

export type Step =
  | { kind: 'walk'; to: string; start: number; end: number }
  | { kind: 'wait'; leg: JourneyLeg; start: number; end: number }
  | { kind: 'ride'; leg: JourneyLeg; start: number; end: number }
  | { kind: 'arrive'; to: string; start: number; end: number };

/** Étapes : marche vers la gare, attente du train, à bord, correspondances, marche finale. */
export function guidanceSteps(j: Journey, destination: string): Step[] {
  const steps: Step[] = [];
  let t = Date.parse(j.depart);
  const first = j.legs[0];
  if (j.walkStartMin > 0 && first) {
    const end = t + j.walkStartMin * 60_000;
    steps.push({ kind: 'walk', to: first.from.name, start: t, end });
    t = end;
  }
  for (const l of j.legs) {
    const dep = Date.parse(l.departure);
    const arr = Date.parse(l.arrival);
    if (l.walk) {
      steps.push({ kind: 'walk', to: l.to.name, start: t, end: arr });
    } else {
      steps.push({ kind: 'wait', leg: l, start: Math.min(t, dep), end: dep });
      steps.push({ kind: 'ride', leg: l, start: dep, end: arr });
    }
    t = arr;
  }
  const arrive = Date.parse(j.arrive);
  if (j.walkEndMin > 0) steps.push({ kind: 'walk', to: destination, start: t, end: arrive });
  steps.push({ kind: 'arrive', to: destination, start: arrive, end: arrive });
  return steps;
}

/** Étape en cours à l'heure `now` : la première qui n'est pas terminée. */
export function stepAt(steps: Step[], now: number): number {
  const i = steps.findIndex((s) => now < s.end);
  return i === -1 ? steps.length - 1 : i;
}

/** Minutes restantes jusqu'à la fin de l'étape (0 au plus tôt). */
export function minutesLeft(step: Step, now: number): number {
  return Math.max(0, Math.round((step.end - now) / 60_000));
}

/** Progression dans l'étape, de 0 à 1 (anneau du compte à rebours). */
export function stepProgress(step: Step, now: number): number {
  const span = step.end - step.start;
  if (span <= 0) return 1;
  return Math.min(1, Math.max(0, (now - step.start) / span));
}

/** Phrase de l'étape, pour l'écran et les lecteurs d'écran. */
export function stepText(step: Step): string {
  switch (step.kind) {
    case 'walk':
      return `Marchez jusqu’à ${step.to}`;
    case 'wait':
      return `Attendez ${lineName(step.leg)} vers ${step.leg.headsign ?? '…'} à ${step.leg.from.name}`;
    case 'ride':
      return `Descendez à ${step.leg.to.name}`;
    case 'arrive':
      return `Vous êtes arrivé : ${step.to}`;
  }
}

function lineName(l: JourneyLeg): string {
  if (!l.line) return 'le train';
  return `${l.line.mode === 'metro' ? 'le métro' : l.line.mode === 'rer' ? 'le RER' : 'le tram'} ${l.line.shortName}`;
}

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
