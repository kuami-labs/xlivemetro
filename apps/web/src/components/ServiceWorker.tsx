'use client';

import { useEffect } from 'react';

/**
 * Enregistre le service worker en production (F25, ADR 0022). En développement, il gênerait
 * le rechargement à chaud : on ne l'installe pas, et on retire celui d'un essai en production.
 */
export default function ServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') {
      // Worker installé par un essai en production : il servirait d'anciens fichiers en dev
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())));
      return;
    }
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
      // Pas de service worker : l'application marche, sans mode hors ligne
    });
  }, []);
  return null;
}
