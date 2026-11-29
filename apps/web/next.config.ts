import type { NextConfig } from 'next';

// Origine de l'API publique : le service worker doit pouvoir la joindre (référentiel en cache)
const apiOrigin = new URL(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').origin;

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Service worker (guide officiel « Progressive Web Apps ») : jamais en cache HTTP, script de
  // la même origine seulement ; connect-src ouvre l'API, sinon le worker ne peut pas la
  // joindre (la CSP du script s'applique à ses propres requêtes, ADR 0022)
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          {
            key: 'Content-Security-Policy',
            value: `default-src 'self'; script-src 'self'; connect-src 'self' ${apiOrigin}`,
          },
        ],
      },
    ];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
