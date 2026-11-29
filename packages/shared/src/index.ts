/**
 * Logique métier partagée, sans DOM ni React (ADR 0023) : utilisée par le web aujourd'hui,
 * par la future application native demain. Tests obligatoires.
 */

/** Modes de transport couverts par la v1 (docs/01-PRD.md). */
export const MODES = ['metro', 'rer', 'tram'] as const;
export type Mode = (typeof MODES)[number];

export * from './types.js';
export * from './format.js';
export * from './nearby.js';
export * from './journeyFormat.js';
export * from './when.js';
export * from './guidance.js';
export * from './trip.js';
export * from './places.js';
