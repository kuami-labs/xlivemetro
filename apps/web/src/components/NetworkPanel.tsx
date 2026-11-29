'use client';

import { useEffect, useState } from 'react';
import { api, type Disruption, type Line, type Mode } from '@/lib/api';
import { timeLabel } from '@xlivemetro/shared';
import Chip from './Chip';
import LineBadge from './LineBadge';
import Panel from './Panel';

const MODES: { value: Mode | 'all'; label: string }[] = [
  { value: 'all', label: 'Tout' },
  { value: 'metro', label: 'Métro' },
  { value: 'rer', label: 'RER' },
  { value: 'tram', label: 'Tram' },
];

/**
 * État du réseau (F24) : lignes perturbées avec le message officiel d'IDFM cité (texte brut,
 * jamais du HTML), puis les lignes au trafic normal ; filtre par mode.
 */
export default function NetworkPanel({ lines, onClose }: { lines: Line[]; onClose: () => void }) {
  const [disruptions, setDisruptions] = useState<Disruption[] | null>(null);
  const [error, setError] = useState(false);
  const [mode, setMode] = useState<Mode | 'all'>('all');
  const [loadedAt, setLoadedAt] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const load = () =>
      api.disruptions().then(
        (d) => {
          if (!active) return;
          setDisruptions(d);
          setError(false);
          setLoadedAt(Date.now());
        },
        () => active && setError(true),
      );
    void load();
    const timer = setInterval(load, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const keep = (l: Line) => mode === 'all' || l.mode === mode;
  const shown = (disruptions ?? []).filter((d) => d.lines.some(keep));
  const disruptedIds = new Set(shown.flatMap((d) => d.lines.map((l) => l.id)));
  const normal = lines.filter((l) => keep(l) && !disruptedIds.has(l.id));

  return (
    <Panel
      onClose={onClose}
      initialSize="full"
      title={
        <div className="flex flex-col gap-0.5">
          <h2 className="text-2xl leading-tight font-extrabold">État du réseau</h2>
          <p className="text-sm text-muted">
            Messages officiels IDFM
            {loadedAt && (
              <>
                {' '}
                · mis à jour à{' '}
                <span className="font-mono">{timeLabel(new Date(loadedAt).toISOString())}</span>
              </>
            )}
          </p>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div
          role="group"
          aria-label="Mode"
          className="flex gap-2 overflow-x-auto [scrollbar-width:none]"
        >
          {MODES.map((m) => (
            <Chip key={m.value} pressed={mode === m.value} onClick={() => setMode(m.value)}>
              {m.label}
            </Chip>
          ))}
        </div>

        {error && <p className="text-sm text-alert">État du réseau indisponible pour le moment.</p>}
        {!disruptions && !error && <p className="text-sm text-muted">Chargement…</p>}

        {disruptions && (
          <section className="flex flex-col gap-2.5" aria-label="Lignes perturbées">
            <h3 className="label-caps">
              {shown.length === 0
                ? 'Aucune perturbation'
                : `${disruptedIds.size} ligne${disruptedIds.size > 1 ? 's' : ''} perturbée${disruptedIds.size > 1 ? 's' : ''}`}
            </h3>
            {shown.map((d) => (
              <article
                key={d.id}
                className="flex flex-col gap-2 rounded-[18px] bg-warm-soft px-4 py-3.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  {d.lines.filter(keep).map((l) => (
                    <LineBadge key={l.id} line={l} size={30} />
                  ))}
                  <span className="text-[17px] font-extrabold text-warm-text">{d.channel}</span>
                  {d.validUntil && (
                    <span className="ml-auto font-mono text-sm text-muted">
                      jusqu’à {timeLabel(d.validUntil)}
                    </span>
                  )}
                </div>
                <p className="text-[15px] leading-relaxed text-text-2">« {d.text} »</p>
              </article>
            ))}
          </section>
        )}

        {disruptions && (
          <section className="flex flex-col gap-2.5" aria-label="Lignes au trafic normal">
            <h3 className="label-caps flex items-center gap-2">
              <span className="size-2 rounded-full bg-ok" aria-hidden="true" />
              {normal.length} ligne{normal.length > 1 ? 's' : ''} au trafic normal
            </h3>
            <ul className="grid grid-cols-5 gap-2">
              {normal.map((l) => (
                <li
                  key={l.id}
                  className="flex h-[60px] items-center justify-center rounded-[14px] bg-surface-2"
                  aria-label={`${l.mode === 'metro' ? 'Métro' : l.mode === 'rer' ? 'RER' : 'Tram'} ${l.shortName} : trafic normal`}
                >
                  <LineBadge line={l} size={30} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Panel>
  );
}
