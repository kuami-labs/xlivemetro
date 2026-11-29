/** Types de l'API publique partagés par le web, le MCP et la future application (ADR 0023). */
import type { Mode } from './index.js';

export interface Line {
  id: string;
  shortName: string;
  longName: string;
  mode: Mode;
  color: string;
  textColor: string;
}

export interface JourneyLeg {
  walk: boolean;
  tripId: string | null;
  line: Line | null;
  headsign: string | null;
  from: { id: string | null; name: string };
  to: { id: string | null; name: string };
  departure: string;
  arrival: string;
  stops: number;
  theoretical: boolean;
  path: [number, number][];
}

export interface Journey {
  depart: string;
  arrive: string;
  durationMin: number;
  walkStartMin: number;
  walkEndMin: number;
  /** Marche totale : départ, correspondances, arrivée */
  walkMin: number;
  /** Prix estimé en tickets à l'unité, plein tarif (ADR 0019) */
  fare: { amount: number; currency: 'EUR'; tickets: string[] };
  transfers: number;
  legs: JourneyLeg[];
  /** Départs suivants du premier train, même ligne et même sens (F22) */
  next: string[];
}

/** Une gare avec un temps de marche (secondes) : seul ce qui part au serveur (PRD). */
export interface StationWalk {
  id: string;
  walkSec: number;
}

/** Adresse géocodée (F17) */
export interface Place {
  label: string;
  lat: number;
  lon: number;
}
