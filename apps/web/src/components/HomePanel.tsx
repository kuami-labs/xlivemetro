'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, type Departure, type Disruption, type Line } from '@/lib/api';
import type { Favorite } from '@/lib/favorites';
import { delayLabel, waitLabel } from '@/lib/format';
import {
  geolocationMessage,
  nearbyStations,
  type NearbyStation,
  type StationPoint,
} from '@/lib/nearby';
import LineBadge from './LineBadge';
import Panel from './Panel';

type Near =
  | { status: 'idle' }
  | { status: 'locating' }
  | { status: 'error'; message: string }
  | { status: 'ready'; station: NearbyStation | null };

/**
 * Accueil (F19, ADR 0024) : « Où allez-vous ? », heure de départ, gares favorites, état du
 * réseau en une ligne, gare la plus proche et ses départs. La position n'est demandée que sur
 * un geste, ou d'office si le visiteur l'a déjà autorisée ; elle reste sur l'appareil.
 */
export default function HomePanel({
  favorites,
  lines,
  stationPoints,
  onSearch,
  onStation,
  onPosition,
}: {
  favorites: Favorite[];
  lines: Map<string, Line>;
  stationPoints: () => StationPoint[];
  onSearch: () => void;
  onStation: (id: string) => void;
  onPosition: (p: { lat: number; lon: number; accuracy: number } | null) => void;
}) {
  const [near, setNear] = useState<Near>({ status: 'idle' });
  const [departures, setDepartures] = useState<Departure[] | null>(null);
  const [disruptions, setDisruptions] = useState<Disruption[] | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setNear({ status: 'error', message: geolocationMessage(0) });
      return;
    }
    setNear({ status: 'locating' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lon, accuracy } = pos.coords;
        onPosition({ lat, lon, accuracy });
        setNear({ status: 'ready', station: nearbyStations(stationPoints(), lat, lon)[0] ?? null });
      },
      (err) => {
        onPosition(null);
        setNear({ status: 'error', message: geolocationMessage(err.code) });
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  }, [onPosition, stationPoints]);

  // Position déjà autorisée : on l'utilise sans redemander (jamais de demande à l'ouverture)
  useEffect(() => {
    let active = true;
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((p) => {
        if (active && p.state === 'granted') locate();
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [locate]);

  // État du réseau : une ligne, rafraîchie toutes les 2 minutes
  useEffect(() => {
    let active = true;
    const load = () =>
      api.disruptions().then(
        (d) => active && setDisruptions(d),
        () => active && setDisruptions(null),
      );
    void load();
    const timer = setInterval(load, 120_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const stationId = near.status === 'ready' ? near.station?.id : undefined;
  useEffect(() => {
    if (!stationId) return;
    let active = true;
    const load = () =>
      api.departures(stationId).then(
        (d) => {
          if (!active) return;
          setDepartures(d.slice(0, 3));
          setNow(Date.now());
        },
        () => active && setDepartures([]),
      );
    void load();
    const timer = setInterval(load, 30_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [stationId]);

  const disrupted = disruptions
    ? [...new Map(disruptions.flatMap((d) => d.lines).map((l) => [l.id, l])).values()]
    : [];

  return (
    <Panel label="Accueil" initialSize="half">
      <div className="flex flex-col gap-4">
        {/* Recherche et heure de départ */}
        <div className="flex flex-col overflow-hidden rounded-[16px] bg-surface-2">
          <button
            type="button"
            onClick={onSearch}
            className="flex h-14 items-center gap-3 px-4 text-left focus-visible:outline-2 focus-visible:outline-accent"
          >
            <svg width="22" height="22" viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="9" cy="9" r="6" fill="none" stroke="var(--accent)" strokeWidth="2.2" />
              <path
                d="M13.5 13.5 L18 18"
                stroke="var(--accent)"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
            <span className="text-lg font-bold">Où allez-vous ?</span>
          </button>
          <button
            type="button"
            onClick={onSearch}
            className="flex h-12 items-center gap-2.5 border-t border-divider px-4 text-left text-[15px]"
          >
            <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="10" cy="10" r="7.5" fill="none" stroke="var(--muted)" strokeWidth="1.8" />
              <path
                d="M10 6v4l2.5 2"
                fill="none"
                stroke="var(--muted)"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <span className="text-muted">Départ</span>
            <span className="font-semibold">Maintenant</span>
            <span className="text-muted">· aujourd’hui</span>
          </button>
        </div>

        {/* Gares favorites */}
        {favorites.length > 0 && (
          <div className="flex flex-col gap-2">
            <h2 className="label-caps">Vos gares</h2>
            <ul className="flex gap-2 overflow-x-auto pb-1">
              {favorites.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => onStation(f.id)}
                    className="flex h-12 items-center gap-2 rounded-[14px] bg-surface-2 px-4 text-[15px] font-semibold whitespace-nowrap"
                  >
                    <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
                      <path
                        d="M10 2.5l2.3 4.8 5.2.7-3.8 3.6.9 5.2L10 14.3 5.4 16.8l.9-5.2L2.5 8l5.2-.7z"
                        fill="var(--accent)"
                      />
                    </svg>
                    {f.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* État du réseau */}
        {disruptions && (
          <div
            className={`flex min-h-[52px] items-center gap-2.5 rounded-[16px] px-4 py-2 ${disrupted.length ? 'bg-warm-soft' : 'bg-ok-soft'}`}
          >
            <span
              className={`size-2.5 shrink-0 rounded-full ${disrupted.length ? 'bg-warm' : 'bg-ok'}`}
              aria-hidden="true"
            />
            <span
              className={`text-[15px] font-bold ${disrupted.length ? 'text-warm-text' : 'text-ok-text'}`}
            >
              {disrupted.length === 0
                ? 'Trafic normal sur le réseau'
                : `${disrupted.length} ligne${disrupted.length > 1 ? 's' : ''} perturbée${disrupted.length > 1 ? 's' : ''}`}
            </span>
            <span className="flex flex-wrap gap-1">
              {disrupted.slice(0, 4).map((l) => (
                <LineBadge key={l.id} line={l} size={24} />
              ))}
            </span>
          </div>
        )}

        {/* À proximité */}
        <div className="flex flex-col gap-2">
          <h2 className="label-caps">À proximité</h2>
          {(near.status === 'idle' || near.status === 'error') && (
            <div className="flex flex-col gap-2">
              {near.status === 'error' && <p className="text-sm text-alert">{near.message}</p>}
              <button
                type="button"
                onClick={locate}
                className="flex h-[52px] items-center justify-center gap-2.5 rounded-[14px] border border-border text-base font-bold"
              >
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                  <circle cx="10" cy="10" r="5" fill="none" stroke="currentColor" strokeWidth="2" />
                  <circle cx="10" cy="10" r="1.8" fill="currentColor" />
                  <path
                    d="M10 1V4M10 16V19M1 10H4M16 10H19"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                Voir les gares autour de moi
              </button>
              <p className="text-[13px] text-muted">Votre position reste sur cet appareil.</p>
            </div>
          )}
          {near.status === 'locating' && <p className="text-sm text-muted">Localisation…</p>}
          {near.status === 'ready' && !near.station && (
            <p className="text-sm text-muted">
              Aucune gare de métro, RER ou tram à moins de 1,5 km.
            </p>
          )}
          {near.status === 'ready' && near.station && (
            <div className="flex flex-col rounded-[16px] bg-surface-2">
              <button
                type="button"
                onClick={() => onStation(near.station!.id)}
                className="flex h-[52px] items-center justify-between gap-3 border-b border-divider px-4 text-left"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-base font-bold">{near.station.name}</span>
                  <span className="flex gap-1">
                    {near.station.lines.slice(0, 5).flatMap((n) => {
                      const l = lines.get(n);
                      return l ? [<LineBadge key={n} line={l} size={22} />] : [];
                    })}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[13px] text-muted">
                  {near.station.walkMin} min à pied
                </span>
              </button>
              <ul>
                {(departures ?? []).map((d) => (
                  <li
                    key={d.tripId + d.aimed}
                    className="flex h-[52px] items-center gap-3 border-b border-divider px-4 last:border-0"
                  >
                    <LineBadge line={d.line} size={26} />
                    <span className="min-w-0 flex-1 truncate text-base">{d.headsign}</span>
                    <span className="font-mono text-lg font-bold text-accent-text">
                      {waitLabel(d.expected, now)}
                    </span>
                    <span className="sr-only">{delayLabel(d.delaySeconds, d.theoretical)}</span>
                  </li>
                ))}
                {departures?.length === 0 && (
                  <li className="px-4 py-3 text-sm text-muted">
                    Aucun départ dans les 90 minutes.
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
