import { describe, expect, it } from 'vitest';
import type { Journey, JourneyLeg } from './api';
import {
  guidanceSteps,
  loadGuidance,
  minutesLeft,
  saveGuidance,
  stepAt,
  stepProgress,
  stepText,
} from './guidance';

const T = (hm: string) => `2026-12-01T${hm}:00Z`;
const ms = (hm: string) => Date.parse(T(hm));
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

describe('guidage', () => {
  it('découpe l’itinéraire en étapes', () => {
    const steps = guidanceSteps(J, '20 Av. de Ségur');
    expect(steps.map((s) => s.kind)).toEqual(['walk', 'wait', 'ride', 'walk', 'arrive']);
    expect(stepText(steps[0])).toBe('Marchez jusqu’à Nation');
    expect(stepText(steps[1])).toBe('Attendez le métro 1 vers La Défense à Nation');
    expect(stepText(steps[2])).toBe('Descendez à Étoile');
  });

  it('trouve l’étape en cours selon l’heure', () => {
    const steps = guidanceSteps(J, 'Ségur');
    expect(stepAt(steps, ms('08:02'))).toBe(0);
    expect(stepAt(steps, ms('08:05'))).toBe(1);
    expect(stepAt(steps, ms('08:10'))).toBe(2);
    expect(stepAt(steps, ms('08:40'))).toBe(4);
    expect(minutesLeft(steps[2], ms('08:10'))).toBe(15);
    expect(stepProgress(steps[2], ms('08:15'))).toBeCloseTo(9 / 19);
  });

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
