import { BadRequestException } from '@nestjs/common';
import {
  addressQuery,
  gtfsId,
  journeyMode,
  journeyTime,
  lineIds,
  optionalMode,
  searchQuery,
  stationPoints,
  tripKey,
  withoutModes,
} from './validation.js';

describe('validation', () => {
  it('accepte les identifiants IDFM et refuse le reste', () => {
    expect(gtfsId('IDFM:C01742')).toBe('IDFM:C01742');
    for (const bad of ['', 'C01742', 'IDFM:', "IDFM:1' OR 1=1", 'IDFM:' + 'x'.repeat(41)]) {
      expect(() => gtfsId(bad)).toThrow(BadRequestException);
    }
  });

  it('valide les courses datées', () => {
    expect(tripKey('IDFM:RATP:COU_1-1@20261201')).toBeTruthy();
    expect(() => tripKey('IDFM:x@2026')).toThrow(BadRequestException);
  });

  it('borne la recherche', () => {
    expect(searchQuery('  Auber ')).toBe('Auber');
    for (const bad of [undefined, 'a', 'x'.repeat(65), ['ab']]) {
      expect(() => searchQuery(bad)).toThrow(BadRequestException);
    }
  });

  it('valide le mode', () => {
    expect(optionalMode(undefined)).toBeUndefined();
    expect(optionalMode('rer')).toBe('rer');
    expect(() => optionalMode('bus')).toThrow(BadRequestException);
  });

  it('lit les gares avec leur temps de marche', () => {
    expect(stationPoints('IDFM:1~120,IDFM:2')).toEqual([
      { id: 'IDFM:1', walkSec: 120 },
      { id: 'IDFM:2', walkSec: 0 },
    ]);
    for (const bad of [
      undefined,
      '',
      'IDFM:1~-5',
      'IDFM:1~4000',
      'x~1',
      'IDFM:1~1.5',
      'IDFM:1,IDFM:2,IDFM:3,IDFM:4,IDFM:5,IDFM:6',
    ]) {
      expect(() => stationPoints(bad)).toThrow(BadRequestException);
    }
  });

  it('valide une adresse', () => {
    expect(addressQuery('  20  avenue de Ségur ')).toBe('20 avenue de Ségur');
    for (const bad of [undefined, 'ab', 'x'.repeat(121), 'rue\u0000x', ['rue de Rivoli']]) {
      expect(() => addressQuery(bad)).toThrow(BadRequestException);
    }
  });

  it('valide l’heure et le sens d’un itinéraire', () => {
    const now = Date.UTC(2026, 11, 8, 7, 0);
    const sec = now / 1000;
    expect(journeyTime(undefined, now)).toBeUndefined();
    expect(journeyTime(String(sec + 3600), now)).toBe(sec + 3600);
    for (const bad of ['demain', String(sec - 7200), String(sec + 9 * 86400), '1.5']) {
      expect(() => journeyTime(bad, now)).toThrow(BadRequestException);
    }
    expect(journeyMode(undefined)).toBe('depart');
    expect(journeyMode('arrive')).toBe('arrive');
    expect(() => journeyMode('plus-tard')).toThrow(BadRequestException);
  });

  it('valide les filtres d’itinéraire', () => {
    expect(withoutModes('tram')).toEqual(['tram']);
    expect(withoutModes('tram,tram')).toEqual(['tram']);
    expect(withoutModes(undefined)).toEqual([]);
    for (const bad of ['bus', 'metro,rer,tram']) {
      expect(() => withoutModes(bad)).toThrow(BadRequestException);
    }
    expect(lineIds('IDFM:C01742')).toEqual(['IDFM:C01742']);
    expect(() => lineIds('C01742')).toThrow(BadRequestException);
    expect(() => lineIds(Array.from({ length: 11 }, (_, i) => `IDFM:L${i}`).join(','))).toThrow(
      BadRequestException,
    );
  });
});
