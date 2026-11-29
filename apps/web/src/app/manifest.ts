import type { MetadataRoute } from 'next';

/** Manifeste de la PWA (F25, ADR 0022) : installable, ouverture sur la carte. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'XLiveMetro – réseau ferré d’Île-de-France en temps réel',
    short_name: 'XLiveMetro',
    description:
      'Itinéraires métro, RER et tram, guidage pas à pas et trains en direct sur une carte 3D.',
    lang: 'fr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#10141b',
    theme_color: '#10141b',
    categories: ['travel', 'navigation'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
