'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, type Departure, type Disruption, type Line } from '@/lib/api';
import type { Favorite } from '@/lib/favorites';
import { delayLabel, waitLabel } from '@xlivemetro/shared';
import {
  geolocationMessage,
  nearbyStations,
  type NearbyStation,
  type StationPoint,
} from '@xlivemetro/shared';
import { placeName, type PlaceSlot, type PlaceTarget, type Places } from '@/lib/places';
import LineBadge from './LineBadge';
import Panel from './Panel';

type Near =
  | { status: 'idle' }
  | { status: 'locating' }
  | { status: 'error'; message: string }
  | { status: 'ready'; stations: NearbyStation[]; station: NearbyStation | null };

/**
 * Accueil (F19, ADR 0024) : « Où allez-vous ? », heure de départ, gares favorites, état du
 * réseau en une ligne, gare la plus proche et ses départs. La position n'est demandée que sur
 * un geste, ou d'office si le visiteur l'a déjà autorisée ; elle reste sur l'appareil.
 */
export default function HomePanel({
  favorites,
  places,
  onPlace,
  onEditSlot,
  lines,
  stationPoints,
  onSearch,
  onNetwork,
  onStation,
  onPosition,
}: {
  favorites: Favorite[];
  places: Places;
  /** Itinéraire vers un lieu enregistré (F21) */
  onPlace: (t: PlaceTarget) => void;
  onEditSlot: (slot: PlaceSlot) => void;
  lines: Map<string, Line>;
  stationPoints: () => StationPoint[];
  onSearch: () => void;
  /** État du réseau (F24) */
  onNetwork: () => void;
  onStation: (id: string) => void;
  onPosition: (p: { lat: number; lon: number; accuracy: number } | null) => void;
}) {
  const [near, setNear] = useState<Near>({ status: 'idle' });
  const [departures, setDepartures] = useState<Departure[] | null>(null);
  const [disruptions, setDisruptions] = useState<Disruption[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [durations, setDurations] = useState<Partial<Record<PlaceSlot, number>>>({});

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
        const stations = nearbyStations(stationPoints(), lat, lon);
        setNear({ status: 'ready', stations, station: stations[0] ?? null });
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

  // Durée vers Maison et Travail, seulement si la position est déjà connue : seuls des
  // identifiants de gares et des temps de marche partent au serveur (PRD)
  const originsKey =
    near.status === 'ready' ? near.stations.map((s) => `${s.id}~${s.walkMin}`).join(',') : '';
  const { home, work } = places;
  useEffect(() => {
    if (!originsKey) return;
    let active = true;
    const origins = originsKey.split(',').map((o) => {
      const [id, min] = o.split('~');
      return { id, walkSec: Number(min) * 60 };
    });
    const targets = (t: PlaceTarget) =>
      t.type === 'station'
        ? [{ id: t.id, walkSec: 0 }]
        : nearbyStations(stationPoints(), t.lat, t.lon).map((s) => ({
            id: s.id,
            walkSec: s.walkMin * 60,
          }));
    for (const [slot, t] of [
      ['home', home],
      ['work', work],
    ] as const) {
      if (!t) continue;
      const dest = targets(t);
      if (dest.length === 0) continue;
      api.journeys(origins, dest).then(
        (js) => active && js[0] && setDurations((d) => ({ ...d, [slot]: js[0].durationMin })),
        () => {},
      );
    }
    return () => {
      active = false;
    };
  }, [originsKey, home, work, stationPoints]);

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

        {/* Lieux : Maison, Travail, favoris (F21) */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="label-caps">Vos lieux</h2>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['home', 'Maison', home],
                ['work', 'Travail', work],
              ] as const
            ).map(([slot, name, t]) =>
              t ? (
                <div key={slot} className="flex items-center rounded-[16px] bg-accent-soft">
                  <button
                    type="button"
                    onClick={() => onPlace(t)}
                    className="flex h-[60px] min-w-0 flex-1 items-center gap-3 pl-3.5 text-left"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-accent text-on-accent">
                      {slot === 'home' ? <HomeIcon /> : <WorkIcon />}
                    </span>
                    <span className="flex min-w-0 flex-col leading-tight">
                      <span className="text-base font-bold">{name}</span>
                      <span className="truncate font-mono text-sm text-accent-text">
                        {durations[slot] !== undefined ? `${durations[slot]} min` : 'Y aller'}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditSlot(slot)}
                    aria-label={`Modifier ${name} (${placeName(t)})`}
                    className="flex size-11 shrink-0 items-center justify-center text-muted hover:text-text"
                  >
                    <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
                      <path
                        d="M4 14.5V16h1.5L14 7.5 12.5 6zM13.5 5l1.5 1.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              ) : (
                <button
                  key={slot}
                  type="button"
                  onClick={() => onEditSlot(slot)}
                  className="flex h-[60px] items-center gap-3 rounded-[16px] border-[1.5px] border-dashed border-border px-3.5 text-left"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-surface-2 text-muted">
                    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
                      <path
                        d="M10 4v12M4 10h12"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                  <span className="flex flex-col leading-tight">
                    <span className="text-base font-bold">{name}</span>
                    <span className="text-sm text-muted">Ajouter</span>
                  </span>
                </button>
              ),
            )}
          </div>
          {(favorites.length > 0 || places.saved.length > 0) && (
            <ul
              className="flex gap-2 overflow-x-auto pb-1"
              aria-label="Gares et adresses favorites"
            >
              {favorites.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => onStation(f.id)}
                    className="flex h-11 items-center gap-2 rounded-full bg-surface-2 px-4 text-[15px] font-semibold whitespace-nowrap"
                  >
                    <StarIcon />
                    {f.name}
                  </button>
                </li>
              ))}
              {places.saved.map((t) => (
                <li key={placeName(t)}>
                  <button
                    type="button"
                    onClick={() => onPlace(t)}
                    className="flex h-11 max-w-[240px] items-center gap-2 rounded-full bg-surface-2 px-4 text-[15px] font-semibold"
                  >
                    <StarIcon />
                    <span className="truncate">{placeName(t)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* État du réseau */}
        {disruptions && (
          <button
            type="button"
            onClick={onNetwork}
            className={`flex min-h-[52px] items-center gap-2.5 rounded-[16px] px-4 py-2 text-left ${disrupted.length ? 'bg-warm-soft' : 'bg-ok-soft'}`}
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
            <span className="ml-auto text-sm text-muted">Voir</span>
          </button>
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

function HomeIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M3.5 9.5 L10 4 L16.5 9.5 V16 H3.5 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function WorkIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <rect
        x="3"
        y="6.5"
        width="14"
        height="10"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path d="M7.5 6.5V4.5h5v2" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M10 2.5l2.3 4.8 5.2.7-3.8 3.6.9 5.2L10 14.3 5.4 16.8l.9-5.2L2.5 8l5.2-.7z"
        fill="var(--accent)"
      />
    </svg>
  );
}
