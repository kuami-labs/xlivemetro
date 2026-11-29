import { describe, expect, it } from 'vitest';
import { dayLabel, nextQuarter, parseTime, shift, whenLabel, whenUnix } from './when.js';

const NOW = new Date(2026, 11, 8, 7, 52); // mardi 8 décembre 2026, 07:52

describe('heure du trajet', () => {
  it('convertit en secondes Unix', () => {
    expect(whenUnix({ mode: 'now' }, NOW)).toBeUndefined();
    expect(whenUnix({ mode: 'depart', day: 1, minutes: 390 }, NOW)).toBe(
      new Date(2026, 11, 9, 6, 30).getTime() / 1000,
    );
  });

  it('nomme les jours et les heures', () => {
    expect(dayLabel(0, NOW)).toBe('Aujourd’hui');
    expect(dayLabel(1, NOW)).toBe('Demain');
    expect(dayLabel(6, NOW)).toMatch(/lun\. 14 déc\./);
    expect(whenLabel({ mode: 'arrive', day: 1, minutes: 540 }, NOW)).toBe(
      'Arriver avant 09:00 · demain',
    );
    expect(whenLabel({ mode: 'now' }, NOW)).toBe('Maintenant');
  });

  it('avance par quarts d’heure dans l’horizon', () => {
    expect(nextQuarter(NOW)).toEqual({ day: 0, minutes: 480 });
    expect(nextQuarter(new Date(2026, 11, 8, 23, 50))).toEqual({ day: 1, minutes: 0 });
    expect(shift({ mode: 'depart', day: 0, minutes: 1435 }, 1)).toEqual({
      mode: 'depart',
      day: 1,
      minutes: 10,
    });
    expect(shift({ mode: 'depart', day: 0, minutes: 5 }, -1)).toEqual({
      mode: 'depart',
      day: 0,
      minutes: 0,
    });
    expect(shift({ mode: 'arrive', day: 7, minutes: 1430 }, 4)).toMatchObject({ day: 7 });
  });

  it('lit une heure saisie', () => {
    expect(parseTime('6:30')).toBe(390);
    expect(parseTime('24:00')).toBeNull();
    expect(parseTime('midi')).toBeNull();
  });
});
