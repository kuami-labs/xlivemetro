/**
 * Relance une opération qui a échoué, avec un délai qui double à chaque essai
 * (référentiel de la carte : une API momentanément en erreur ne doit pas laisser une carte vide).
 */
export async function retry<T>(
  fn: () => Promise<T>,
  {
    attempts = 5,
    delayMs = 2000,
    isCancelled = () => false,
  }: { attempts?: number; delayMs?: number; isCancelled?: () => boolean } = {},
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<T> {
  let wait = delayMs;
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i >= attempts || isCancelled()) throw err;
      await sleep(wait);
      wait *= 2;
    }
  }
}
