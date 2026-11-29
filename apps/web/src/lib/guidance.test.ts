import { describe, expect, it } from 'vitest';
import type { Journey, JourneyLeg } from '@xlivemetro/shared';
import { loadGuidance, saveGuidance } from './guidance';

const T = (hm: string) => `2026-12-01T${hm}:00Z`;
const M1 = {
  id: 'IDFM:C01371',
  shortName: '1',
  longName: '1',
  mode: 'metro',
  color: 'FFBE00',
  textColor: '000000',
} as const;

const ride = (from: string, to: string, dep: string, arr: string): JourneyLeg => ({
  walk: false,
  tripId: 'T@1',
  line: M1,
  headsign: 'La Défense',
  from: { id: from, name: from },
  to: { id: to, name: to },
  departure: T(dep),
  arrival: T(arr),
  stops: 3,
  theoretical: false,
  path: [],
});

const J: Journey = {
  depart: T('08:00'),
  arrive: T('08:30'),
  durationMin: 30,
  walkStartMin: 4,
  walkEndMin: 5,
  walkMin: 9,
  transfers: 0,
  fare: { amount: 2.55, currency: 'EUR', tickets: [] },
  next: [],
  legs: [ride('Nation', 'Étoile', '08:06', '08:25')],
};

describe('guidage gardé dans l’onglet', () => {
  it('garde le guidage dans l’onglet', () => {
    const m = new Map<string, string>();
    const s = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
    saveGuidance({ journey: J, destination: 'Ségur' }, s);
    expect(loadGuidance(s)?.destination).toBe('Ségur');
    saveGuidance(null, s);
    expect(loadGuidance(s)).toBeNull();
    m.set('xlivemetro:guidage', '{cassé');
    expect(loadGuidance(s)).toBeNull();
  });
});
