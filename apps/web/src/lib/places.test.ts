import { describe, expect, it } from 'vitest';
import { asTarget, isSaved, loadPlaces, placeName, setSlot, toggleSaved } from './places';

function memory() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
}

const HOME = {
  type: 'address',
  label: '14 rue des Pyrénées 75020 Paris',
  lat: 48.85,
  lon: 2.4,
} as const;
const GARE = {
  type: 'station',
  id: 'IDFM:71517',
  name: 'La Défense',
  lat: 48.89,
  lon: 2.24,
} as const;

describe('lieux enregistrés', () => {
  it('enregistre Maison et Travail, puis les efface', () => {
    const s = memory();
    setSlot('home', HOME, s);
    expect(setSlot('work', GARE, s)).toEqual({ home: HOME, work: GARE, saved: [] });
    expect(setSlot('home', null, s).home).toBeNull();
    expect(loadPlaces(s).work).toEqual(GARE);
  });

  it('ajoute puis retire une adresse favorite', () => {
    const s = memory();
    expect(isSaved(toggleSaved(HOME, s), HOME)).toBe(true);
    expect(toggleSaved(HOME, s).saved).toHaveLength(0);
  });

  it('ignore un contenu corrompu ou invalide', () => {
    const s = memory();
    s.setItem('xlivemetro:lieux', '{pas du json');
    expect(loadPlaces(s)).toEqual({ home: null, work: null, saved: [] });
    expect(asTarget({ type: 'address', label: 'X', lat: 200, lon: 2 })).toBeNull();
    expect(asTarget({ type: 'station', id: 'IDFM:1', lat: 48, lon: 2 })).toBeNull();
    s.setItem('xlivemetro:lieux', JSON.stringify({ home: { type: 'x' }, saved: [HOME, 3] }));
    expect(loadPlaces(s)).toEqual({ home: null, work: null, saved: [HOME] });
  });

  it('nomme un lieu', () => {
    expect(placeName(GARE)).toBe('La Défense');
    expect(placeName(HOME)).toMatch(/Pyrénées/);
  });
});
