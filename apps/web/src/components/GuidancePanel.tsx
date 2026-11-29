'use client';

import { useEffect, useRef, useState } from 'react';
import { api, type TripDetail } from '@/lib/api';
import { delayLabel, timeLabel } from '@xlivemetro/shared';
import {
  guidanceSteps,
  minutesLeft,
  stepAt,
  stepProgress,
  stepText,
  type SavedGuidance,
  type Step,
} from '@/lib/guidance';
import { tripPhase } from '@/lib/trip';
import Button from './Button';
import LineBadge from './LineBadge';
import Panel from './Panel';

/**
 * Guidage pas à pas « En route » (F23, ADR 0028) : étape en cours, compte à rebours, arrêts
 * restants du train suivi en direct, alerte de descente en grand. Rien n'est envoyé au
 * serveur à part l'identifiant de la course suivie.
 */
export default function GuidancePanel({
  guidance,
  onEnd,
}: {
  guidance: SavedGuidance;
  onEnd: () => void;
}) {
  const { journey, destination } = guidance;
  const [steps] = useState(() => guidanceSteps(journey, destination));
  const [now, setNow] = useState(() => Date.now());
  const [manual, setManual] = useState<number | null>(null);
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [stayed, setStayed] = useState<string | null>(null);
  const notified = useRef<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const auto = stepAt(steps, now);
  const index = manual ?? auto;
  const step = steps[index];
  const next = steps[index + 1];
  const tripId = step.kind === 'ride' || step.kind === 'wait' ? step.leg.tripId : null;

  // Train suivi en direct pendant l'attente et à bord (arrêts restants, retard)
  useEffect(() => {
    if (!tripId) return;
    let active = true;
    const load = () =>
      api.trip(tripId).then(
        (t) => active && setTrip(t),
        () => active && setTrip(null),
      );
    void load();
    const timer = setInterval(load, 15_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [tripId]);

  const live = step.kind === 'ride' && trip && tripId === trip.id ? trip : null;
  // Train pas encore passé à la gare de montée : on compte les arrêts à partir d'elle
  const boardId = step.kind === 'ride' ? step.leg.from.id : null;
  const boarding = live ? live.calls.findIndex((c) => c.stationId === boardId) : -1;
  const remaining = live ? (boarding >= 0 ? live.calls.slice(boarding + 1) : live.calls) : [];
  const phase =
    step.kind === 'ride' && live
      ? tripPhase(remaining, step.leg.to.id, now, true)
      : ({ phase: 'sans-destination' } as const);
  const stopsLeft =
    phase.phase === 'en-route' ? phase.stopsLeft : phase.phase === 'prochain-arret' ? 1 : null;
  const left =
    phase.phase === 'en-route' || phase.phase === 'prochain-arret'
      ? phase.minutesLeft
      : minutesLeft(step, now);

  // Alerte de descente : prochain arrêt (train suivi) ou moins d'une minute (horaire)
  const alertKey = step.kind === 'ride' ? `${index}` : null;
  const descending =
    step.kind === 'ride' &&
    stayed !== alertKey &&
    (phase.phase === 'prochain-arret' || (phase.phase !== 'en-route' && left <= 1));

  useEffect(() => {
    if (!descending || !alertKey || notified.current === alertKey) return;
    notified.current = alertKey;
    if ('Notification' in window && Notification.permission === 'granted' && step.kind === 'ride') {
      new Notification('XLiveMetro', {
        body: `Descendez au prochain arrêt : ${step.leg.to.name}`,
        tag: `guidage-${alertKey}`,
      });
    }
  }, [descending, alertKey, step]);

  const goTo = (i: number) => setManual(Math.max(0, Math.min(steps.length - 1, i)));

  return (
    <Panel
      label="Guidage"
      initialSize="half"
      title={
        <span className="flex items-center gap-2 text-[15px] font-bold">
          <span className="size-2 rounded-full bg-ok" aria-hidden="true" />
          En route · arrivée{' '}
          <span className="font-mono text-accent-text">{timeLabel(journey.arrive)}</span>
        </span>
      }
      actions={
        <Button variant="secondary" className="h-12 px-4" onClick={onEnd}>
          Terminer
        </Button>
      }
    >
      {descending && step.kind === 'ride' ? (
        <div className="flex flex-col gap-4">
          <div
            role="alert"
            className="flex flex-col gap-4 rounded-[24px] bg-accent p-5 text-on-accent"
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-extrabold tracking-[0.06em] uppercase">
                <span className="size-2.5 rounded-full bg-on-accent" aria-hidden="true" />
                Prochain arrêt
              </span>
              <span className="font-mono text-base font-bold">
                {left <= 0 ? 'maintenant' : `dans ${left} min`}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[44px] leading-none font-extrabold tracking-tight">
                Descendez
              </span>
              <span className="text-[26px] leading-tight font-bold">{step.leg.to.name}</span>
            </div>
          </div>
          {next && <NextStep step={next} />}
          <Button variant="inverse" onClick={() => goTo(index + 1)}>
            Je suis descendu
          </Button>
          <Button variant="ghost" onClick={() => setStayed(alertKey)}>
            Je reste à bord
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <Ring progress={stepProgress(step, now)} minutes={left} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="label-caps">
                Étape {index + 1} sur {steps.length}
                {manual !== null && manual !== auto ? ' · choisie' : ''}
              </span>
              {(step.kind === 'wait' || step.kind === 'ride') && step.leg.line && (
                <span className="flex items-center gap-2">
                  <LineBadge line={step.leg.line} size={30} />
                  <span className="truncate text-[15px] text-text-2">vers {step.leg.headsign}</span>
                </span>
              )}
              <span className="text-xl leading-tight font-extrabold">{stepText(step)}</span>
              {step.kind === 'wait' && (
                <span className="font-mono text-sm text-text-2">
                  Départ {timeLabel(step.leg.departure)}
                </span>
              )}
            </div>
          </div>

          {step.kind === 'ride' && (
            <div className="flex flex-col gap-2.5 rounded-[16px] bg-surface-2 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-bold">
                  {stopsLeft !== null
                    ? `Encore ${stopsLeft} arrêt${stopsLeft > 1 ? 's' : ''}`
                    : `${step.leg.stops} arrêts`}
                </span>
                {live?.vehicle && (
                  <span className="text-sm font-semibold text-warm-text">
                    {delayLabel(live.vehicle.delaySeconds, live.theoretical)}
                  </span>
                )}
              </div>
              <span className="text-sm text-muted">
                {live ? 'Train suivi en direct' : 'Horaire prévu'} · descente {step.leg.to.name}
              </span>
            </div>
          )}

          {next && <NextStep step={next} />}

          <div className="flex gap-2.5">
            <Button
              variant="secondary"
              className="flex-1"
              disabled={index === 0}
              onClick={() => goTo(index - 1)}
            >
              Étape précédente
            </Button>
            <Button
              className="flex-1"
              disabled={index >= steps.length - 1}
              onClick={() => goTo(index + 1)}
            >
              Étape suivante
            </Button>
          </div>
          {manual !== null && manual !== auto && (
            <button
              type="button"
              onClick={() => setManual(null)}
              className="h-11 text-sm font-semibold text-accent-text"
            >
              Revenir à l’étape en cours
            </button>
          )}
        </div>
      )}
    </Panel>
  );
}

function NextStep({ step }: { step: Step }) {
  return (
    <div className="flex min-h-14 items-center gap-3 rounded-[16px] border border-border px-3.5 py-2">
      <span className="text-[13px] text-muted">Ensuite</span>
      {(step.kind === 'wait' || step.kind === 'ride') && step.leg.line && (
        <LineBadge line={step.leg.line} size={26} />
      )}
      <span className="min-w-0 flex-1 text-[15px] font-semibold">{stepText(step)}</span>
    </div>
  );
}

/** Compte à rebours en anneau : minutes restantes de l'étape. */
function Ring({ progress, minutes }: { progress: number; minutes: number }) {
  const c = 2 * Math.PI * 32;
  return (
    <div className="relative size-[76px] shrink-0">
      <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true">
        <circle cx="38" cy="38" r="32" fill="none" stroke="var(--surface-2)" strokeWidth="7" />
        <circle
          cx="38"
          cy="38"
          r="32"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - progress)}
          transform="rotate(-90 38 38)"
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="font-mono text-[26px] font-bold">{minutes}</span>
        <span className="text-xs text-muted">min</span>
      </span>
    </div>
  );
}
