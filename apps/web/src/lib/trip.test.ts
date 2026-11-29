import { describe, expect, it } from 'vitest';
import { loadTrip, saveTrip } from './trip';

describe('trajet enregistré', () => {
  function memory() {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
  }
  it('enregistre, relit et efface', () => {
    const s = memory();
    saveTrip({ tripId: 'IDFM:T1@20261201', destinationId: 'C' }, s);
    expect(loadTrip(s)).toEqual({ tripId: 'IDFM:T1@20261201', destinationId: 'C' });
    saveTrip(null, s);
    expect(loadTrip(s)).toBeNull();
    s.setItem('xlivemetro:trajet', '{"tripId":3}');
    expect(loadTrip(s)).toBeNull();
    s.setItem('xlivemetro:trajet', 'pas du json');
    expect(loadTrip(s)).toBeNull();
  });
});
