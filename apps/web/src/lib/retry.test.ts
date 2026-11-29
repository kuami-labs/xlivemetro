import { describe, expect, it } from 'vitest';
import { retry } from './retry';

const noSleep = () => Promise.resolve();

describe('retry', () => {
  it('réessaie jusqu’au succès, avec un délai qui double', async () => {
    let calls = 0;
    const waits: number[] = [];
    const value = await retry(
      () => (++calls < 3 ? Promise.reject(new Error('500')) : Promise.resolve('ok')),
      { delayMs: 100 },
      (ms) => {
        waits.push(ms);
        return Promise.resolve();
      },
    );
    expect(value).toBe('ok');
    expect(waits).toEqual([100, 200]);
  });

  it('abandonne après le dernier essai ou si c’est annulé', async () => {
    let calls = 0;
    const fail = () => {
      calls++;
      return Promise.reject(new Error('500'));
    };
    await expect(retry(fail, { attempts: 3 }, noSleep)).rejects.toThrow('500');
    expect(calls).toBe(3);
    calls = 0;
    await expect(retry(fail, { isCancelled: () => true }, noSleep)).rejects.toThrow('500');
    expect(calls).toBe(1);
  });
});
