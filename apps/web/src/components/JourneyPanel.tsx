'use client';

import { useEffect, useRef, useState } from 'react';
import {
  api,
  type Journey,
  type Line,
  type Place,
  type Station,
  type StationWalk,
} from '@/lib/api';
import { timeLabel } from '@xlivemetro/shared';
import {
  extraMinutes,
  fareLabel,
  firstRide,
  byLeastWalk,
  leaveIn,
  journeyTags,
  TAG_LABELS,
  type JourneyTag,
} from '@xlivemetro/shared';
import { geolocationMessage, nearbyStations, type StationPoint } from '@xlivemetro/shared';
import { isSaved, type PlaceTarget, type Places } from '@/lib/places';
import {
  dayLabel,
  HORIZON_DAYS,
  nextQuarter,
  parseTime,
  shift,
  timeText,
  whenLabel,
  whenUnix,
  type When,
} from '@xlivemetro/shared';
import AddressPicker from './AddressPicker';
import JourneyBar from './JourneyBar';
import Button from './Button';
import Chip from './Chip';
import IconButton from './IconButton';
import LineBadge from './LineBadge';
import Panel from './Panel';
import StationPicker from './StationPicker';
import Tag, { type TagTone } from './Tag';

// Couleur par sens (DESIGN.md v0.2)
const TAG_TONES: Record<JourneyTag, TagTone> = {
  fastest: 'accent',
  fewestTransfers: 'violet',
  leastWalk: 'ok',
  cheapest: 'warm',
  longest: 'neutral',
};

type From = { kind: 'position' } | { kind: 'station'; station: Station | null };
type To = { kind: 'station'; station: Station | null } | { kind: 'address'; place: Place | null };

/**
 * Itinéraire métro/RER/tram (F12, F13). Depuis « ma position », les gares proches sont
 * calculées ici : seuls des identifiants de gares et des durées de marche sont envoyés.
 */
function initialTarget(t?: PlaceTarget): To {
  if (!t) return { kind: 'station', station: null };
  return t.type === 'station'
    ? { kind: 'station', station: { id: t.id, name: t.name, lat: t.lat, lon: t.lon, lines: [] } }
    : { kind: 'address', place: { label: t.label, lat: t.lat, lon: t.lon } };
}

export default function JourneyPanel({
  stationPoints,
  initialTo,
  places,
  onToggleSaved,
  onPreview,
  onStart,
  onPosition,
  onClose,
}: {
  stationPoints: () => StationPoint[];
  /** Destination choisie depuis un lieu enregistré : la recherche part d'office (F21) */
  initialTo?: PlaceTarget;
  places?: Places;
  onToggleSaved?: (t: PlaceTarget) => void;
  /** Itinéraire à tracer ; destination = adresse choisie (marche finale tracée) */
  onPreview: (j: Journey | null, destination: Place | null) => void;
  /** Démarrer le guidage pas à pas de l'itinéraire choisi (F23) */
  onStart: (j: Journey, destination: string) => void;
  /** Position obtenue (affichée sur la carte, jamais envoyée) */
  onPosition: (p: { lat: number; lon: number; accuracy: number } | null) => void;
  onClose: () => void;
}) {
  const [from, setFrom] = useState<From>({ kind: 'position' });
  const [to, setTo] = useState<To>(() => initialTarget(initialTo));
  // Heure du trajet (F20) : maintenant, partir à, arriver avant
  const [when, setWhen] = useState<When>({ mode: 'now' });
  const [searchedWhen, setSearchedWhen] = useState<When>({ mode: 'now' });
  const whenRef = useRef<When>({ mode: 'now' });
  // Filtres (F22, ADR 0027) : tri local, ou lignes exclues par le moteur
  const [lessWalk, setLessWalk] = useState(false);
  const [noTram, setNoTram] = useState(false);
  const [avoid, setAvoid] = useState<Line[]>([]);
  const [avoidOpen, setAvoidOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const pickMode = (mode: When['mode']) =>
    setWhen((w) =>
      mode === 'now'
        ? { mode: 'now' }
        : w.mode === 'now'
          ? { mode, ...nextQuarter() }
          : { ...w, mode },
    );
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [selected, setSelected] = useState(0);

  const show = (js: Journey[]) => {
    setJourneys(js);
    setSelected(0);
    onPreview(js[0] ?? null, destination);
    setStatus('done');
    setMessage(
      js.length === 0
        ? `Aucun trajet en métro, RER ou tram ${whenRef.current.mode === 'now' ? 'pour le moment' : 'à cette heure'} (bus et Transilien non couverts).`
        : '',
    );
  };

  const destination = to.kind === 'address' ? to.place : null;
  const destName = to.kind === 'station' ? to.station?.name : to.place?.label;

  // Gares d'arrivée : la gare choisie, ou celles à moins de 1,5 km de l'adresse (calculées ici)
  const targets = (): StationWalk[] => {
    if (to.kind === 'station') return to.station ? [{ id: to.station.id, walkSec: 0 }] : [];
    if (!to.place) return [];
    return nearbyStations(stationPoints(), to.place.lat, to.place.lon).map((s) => ({
      id: s.id,
      walkSec: s.walkMin * 60,
    }));
  };

  const search = async (origins: StationWalk[]) => {
    const dest = targets();
    if (dest.length === 0) {
      setStatus('error');
      setMessage('Aucune gare de métro, RER ou tram à moins de 1,5 km de cette adresse.');
      return;
    }
    try {
      const at = whenUnix(when);
      show(
        await api.journeys(origins, dest, {
          at,
          by: when.mode === 'arrive' ? 'arrive' : 'depart',
          without: noTram ? ['tram'] : [],
          avoid: avoid.map((l) => l.id),
        }),
      );
    } catch {
      setStatus('error');
      setMessage('Calcul impossible pour le moment. Réessayez.');
    }
  };

  const run = () => {
    if (!canSearch) return;
    setSearchedWhen(when);
    whenRef.current = when;
    setStatus('loading');
    setMessage('');
    if (from.kind === 'station') {
      if (from.station) void search([{ id: from.station.id, walkSec: 0 }]);
      return;
    }
    if (!('geolocation' in navigator)) {
      setStatus('error');
      setMessage(geolocationMessage(0));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lon, accuracy } = pos.coords;
        onPosition({ lat, lon, accuracy });
        const near = nearbyStations(stationPoints(), lat, lon);
        if (near.length === 0) {
          setStatus('error');
          setMessage('Aucune gare à moins de 1,5 km : choisissez une gare de départ.');
          return;
        }
        void search(near.map((s) => ({ id: s.id, walkSec: s.walkMin * 60 })));
      },
      (err) => {
        onPosition(null);
        setStatus('error');
        setMessage(geolocationMessage(err.code));
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  };

  const choose = (i: number) => {
    setSelected(i);
    onPreview(journeys[i] ?? null, destination);
  };

  const hasTo = to.kind === 'station' ? to.station !== null : to.place !== null;
  const canSearch = hasTo && (from.kind === 'position' || from.station !== null);

  // Lieu enregistré choisi à l'accueil : la recherche part tout de suite (geste du visiteur)
  const autoRun = useRef(initialTo !== undefined);
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });
  useEffect(() => {
    if (!autoRun.current) return;
    autoRun.current = false;
    runRef.current();
  }, []);

  // Filtre changé après une recherche : on relance avec les mêmes choix
  const filtersKey = `${noTram}|${avoid.map((l) => l.id).join(',')}`;
  const lastFilters = useRef(filtersKey);
  useEffect(() => {
    if (lastFilters.current === filtersKey) return;
    lastFilters.current = filtersKey;
    if (status === 'done' || status === 'error') runRef.current();
  }, [filtersKey, status]);

  const shown = (lessWalk ? byLeastWalk(journeys) : journeys).map((j) => ({
    j,
    i: journeys.indexOf(j),
  }));
  // Lignes proposées pour « éviter une ligne » : celles des itinéraires trouvés
  const linesInResults = [
    ...new Map(
      [...journeys.flatMap((j) => j.legs.flatMap((l) => (l.line ? [l.line] : []))), ...avoid].map(
        (l) => [l.id, l],
      ),
    ).values(),
  ];

  const addressTarget: PlaceTarget | null =
    to.kind === 'address' && to.place ? { type: 'address', ...to.place } : null;
  const current = journeys[selected];
  const tags = journeyTags(journeys);
  const ride = current ? firstRide(current) : null;

  return (
    <Panel
      onClose={onClose}
      title={<h2 className="text-[22px] leading-tight font-bold tracking-tight">Itinéraire</h2>}
    >
      <div className="flex flex-col gap-3.5">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs text-muted">Départ</legend>
          <div className="flex gap-1.5">
            {(
              [
                ['position', 'Ma position'],
                ['station', 'Une gare'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={from.kind === k}
                onClick={() =>
                  setFrom(
                    k === 'position' ? { kind: 'position' } : { kind: 'station', station: null },
                  )
                }
                className={`h-9 flex-1 rounded-lg text-sm font-semibold ${from.kind === k ? 'bg-accent text-on-accent' : 'border border-border text-muted hover:text-text'}`}
              >
                {label}
              </button>
            ))}
          </div>
          {from.kind === 'position' ? (
            <p className="text-xs text-muted">
              Votre position reste sur cet appareil : seules les gares proches et les temps de
              marche sont envoyés.
            </p>
          ) : (
            <StationPicker
              label="Gare de départ"
              placeholder="Rechercher une gare"
              value={from.station}
              onChange={(s) => setFrom({ kind: 'station', station: s })}
            />
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs text-muted">Arrivée</legend>
          <div className="flex gap-1.5">
            {(
              [
                ['station', 'Une gare'],
                ['address', 'Une adresse'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={to.kind === k}
                onClick={() =>
                  setTo(
                    k === 'station'
                      ? { kind: 'station', station: null }
                      : { kind: 'address', place: null },
                  )
                }
                className={`h-9 flex-1 rounded-lg text-sm font-semibold ${to.kind === k ? 'bg-accent text-on-accent' : 'border border-border text-muted hover:text-text'}`}
              >
                {label}
              </button>
            ))}
          </div>
          {to.kind === 'station' ? (
            <StationPicker
              label="Gare d’arrivée"
              placeholder="Rechercher une gare"
              value={to.station}
              onChange={(s) => setTo({ kind: 'station', station: s })}
            />
          ) : (
            <AddressPicker
              label="Adresse d’arrivée"
              value={to.place}
              onChange={(p) => setTo({ kind: 'address', place: p })}
              saved={addressTarget && places ? isSaved(places, addressTarget) : false}
              onToggleSave={
                addressTarget && onToggleSaved ? () => onToggleSaved(addressTarget) : undefined
              }
            />
          )}
        </fieldset>

        <fieldset className="flex min-w-0 flex-col gap-3 rounded-[16px] bg-surface-2 p-3.5">
          <legend className="sr-only">Quand</legend>
          <div
            role="group"
            aria-label="Heure du trajet"
            className="flex gap-1 rounded-[14px] bg-bg p-1"
          >
            {(
              [
                ['now', 'Maintenant'],
                ['depart', 'Partir à'],
                ['arrive', 'Arriver avant'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                aria-pressed={when.mode === m}
                onClick={() => pickMode(m)}
                className={`h-10 flex-1 rounded-[10px] text-[15px] ${when.mode === m ? 'bg-surface font-bold text-text shadow-sm' : 'font-semibold text-text-2'}`}
              >
                {label}
              </button>
            ))}
          </div>
          {when.mode !== 'now' && (
            <>
              <div
                role="group"
                aria-label="Jour"
                className="flex gap-2 overflow-x-auto [scrollbar-width:none]"
              >
                {Array.from({ length: HORIZON_DAYS }, (_, d) => (
                  <Chip
                    key={d}
                    pressed={when.day === d}
                    onClick={() => setWhen({ ...when, day: d })}
                  >
                    {dayLabel(d)}
                  </Chip>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <IconButton label="15 minutes plus tôt" onClick={() => setWhen(shift(when, -1))}>
                  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                    <path
                      d="M4 10h12"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </IconButton>
                <label className="flex flex-1 flex-col items-center">
                  <span className="text-[13px] text-muted">
                    {when.mode === 'depart' ? 'Heure de départ' : 'Heure d’arrivée'}
                  </span>
                  <input
                    type="time"
                    step={300}
                    value={timeText(when.minutes)}
                    onChange={(e) => {
                      const m = parseTime(e.target.value);
                      if (m !== null) setWhen({ ...when, minutes: m });
                    }}
                    className="w-32 bg-transparent text-center font-mono text-[28px] font-bold text-text outline-none"
                  />
                </label>
                <IconButton label="15 minutes plus tard" onClick={() => setWhen(shift(when, 1))}>
                  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                    <path
                      d="M4 10h12M10 4v12"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </IconButton>
              </div>
              {when.day > 0 && (
                <p className="text-[13px] text-muted">
                  Horaires théoriques : les retards ne sont connus que pour aujourd’hui.
                </p>
              )}
            </>
          )}
        </fieldset>

        <Button disabled={!canSearch || status === 'loading'} onClick={run}>
          {status === 'loading' ? 'Calcul…' : 'Voir les itinéraires'}
        </Button>

        {message && (
          <p className={`text-sm ${status === 'error' ? 'text-alert' : 'text-muted'}`}>{message}</p>
        )}

        {journeys.length > 0 && searchedWhen.mode !== 'now' && (
          <p className="font-mono text-sm font-semibold text-text-2">{whenLabel(searchedWhen)}</p>
        )}
        {journeys.length > 0 && (
          <>
            <div className="flex flex-col gap-2">
              <div
                role="group"
                aria-label="Préférences"
                className="flex gap-2 overflow-x-auto [scrollbar-width:none]"
              >
                <Chip pressed={lessWalk} onClick={() => setLessWalk(!lessWalk)}>
                  Moins de marche
                </Chip>
                <Chip pressed={noTram} onClick={() => setNoTram(!noTram)}>
                  Sans tram
                </Chip>
                <Chip
                  pressed={avoid.length > 0 || avoidOpen}
                  onClick={() => setAvoidOpen(!avoidOpen)}
                >
                  {avoid.length > 0 ? `Éviter (${avoid.length})` : 'Éviter une ligne'}
                </Chip>
              </div>
              {avoidOpen && (
                <div role="group" aria-label="Lignes à éviter" className="flex flex-wrap gap-2">
                  {linesInResults.map((l) => {
                    const on = avoid.some((a) => a.id === l.id);
                    return (
                      <button
                        key={l.id}
                        type="button"
                        aria-pressed={on}
                        aria-label={`Éviter la ligne ${l.mode === 'metro' ? 'métro' : l.mode === 'rer' ? 'RER' : 'tram'} ${l.shortName}`}
                        onClick={() =>
                          setAvoid(on ? avoid.filter((a) => a.id !== l.id) : [...avoid, l])
                        }
                        className={`flex h-11 items-center gap-2 rounded-full px-3 text-[15px] font-semibold ${on ? 'bg-warm-soft text-warm-text line-through' : 'border border-border'}`}
                      >
                        <LineBadge line={l} size={24} />
                        {on ? 'Évitée' : 'Éviter'}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <ul className="flex flex-col gap-2.5" aria-label="Itinéraires proposés">
              {shown.map(({ j, i }) => (
                <li key={j.depart + j.arrive + i}>
                  <button
                    type="button"
                    aria-pressed={i === selected}
                    onClick={() => choose(i)}
                    className={`flex w-full flex-col gap-2.5 rounded-[18px] bg-surface-2 p-3.5 text-left ${i === selected ? 'shadow-[inset_0_0_0_2px_var(--accent)]' : ''}`}
                  >
                    {tags[i].length > 0 && (
                      <span className="flex flex-wrap gap-1.5">
                        {tags[i].map((t) => (
                          <Tag key={t} tone={TAG_TONES[t]}>
                            {TAG_LABELS[t]}
                          </Tag>
                        ))}
                      </span>
                    )}
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-mono text-base font-semibold">
                        {timeLabel(j.depart)} → {timeLabel(j.arrive)}
                      </span>
                      <span className="font-mono text-2xl font-bold">
                        {j.durationMin}
                        <span className="text-[15px] text-muted"> min</span>
                      </span>
                    </span>
                    <JourneyBar journey={j} />
                    <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                      <span>
                        Départ <b className="font-mono text-accent-text">{leaveIn(j, now)}</b>
                        {j.next.length > 0 && (
                          <span className="text-muted">
                            {' '}
                            · puis {j.next.map((n) => timeLabel(n)).join(', ')}
                          </span>
                        )}
                      </span>
                      <span className="font-mono font-semibold text-text-2">
                        {extraMinutes(j, journeys) && `${extraMinutes(j, journeys)} · `}
                        {fareLabel(j.fare.amount)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {current && (
          <ol className="flex flex-col" aria-label="Détail de l’itinéraire">
            {current.walkStartMin > 0 && (
              <li className="border-b border-divider py-2 text-sm text-text-2">
                {current.walkStartMin} min à pied jusqu’à {current.legs[0]?.from.name}
              </li>
            )}
            {current.legs.map((l, k) =>
              l.walk ? (
                <li key={k} className="border-b border-divider py-2 text-sm text-text-2">
                  Correspondance à pied jusqu’à {l.to.name} (
                  {Math.max(
                    1,
                    Math.round((Date.parse(l.arrival) - Date.parse(l.departure)) / 60_000),
                  )}{' '}
                  min)
                </li>
              ) : (
                <li key={k} className="flex flex-col gap-1 border-b border-divider py-2.5">
                  <span className="flex items-center gap-2">
                    {l.line && <LineBadge line={l.line} size={22} />}
                    <span className="truncate text-sm font-semibold">vers {l.headsign}</span>
                  </span>
                  <span className="font-mono text-xs text-text-2">
                    {timeLabel(l.departure)} {l.from.name} → {timeLabel(l.arrival)} {l.to.name} ·{' '}
                    {l.stops} arrêt{l.stops > 1 ? 's' : ''}
                    {l.theoretical ? ' · horaire théorique' : ''}
                  </span>
                </li>
              ),
            )}
            {current.walkEndMin > 0 && (
              <li className="border-b border-divider py-2 text-sm text-text-2">
                {current.walkEndMin} min à pied jusqu’à {destName}
              </li>
            )}
            <li className="py-2 text-sm font-semibold">
              Arrivée {timeLabel(current.arrive)} à {destName}
            </li>
            <li className="text-xs text-muted">
              Prix estimé : {fareLabel(current.fare.amount)}
              {current.fare.tickets.length > 0 &&
                ` (ticket ${current.fare.tickets.join(' + ticket ')})`}
              , plein tarif à l’unité ; forfaits Navigo non pris en compte.
            </li>
          </ol>
        )}

        {current && ride && (
          <Button
            onClick={() => onStart(current, destName ?? current.legs.at(-1)?.to.name ?? '')}
            icon={
              <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
                <path d="M6 4 L15 10 L6 16 Z" fill="currentColor" />
              </svg>
            }
          >
            Démarrer
          </Button>
        )}
        <p className="text-xs text-muted">
          Métro, RER et tram uniquement. Horaires et positions estimés.
        </p>
      </div>
    </Panel>
  );
}
