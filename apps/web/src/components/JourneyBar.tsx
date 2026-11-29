import type { Journey } from '@/lib/api';
import { journeySegments } from '@/lib/journeyFormat';

const WALK = (
  <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="11" cy="3.5" r="2" fill="currentColor" />
    <path
      d="M10 7l-3 4 3 2-1 5M10 7l3 3 3 1"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Frise d'un itinéraire (F22, DESIGN.md v0.2) : segments proportionnels à leur durée ;
 * marche et attente en gris, chaque train à la couleur de sa ligne avec son nom.
 */
export default function JourneyBar({ journey }: { journey: Journey }) {
  const segs = journeySegments(journey);
  const label = segs
    .map((s) =>
      s.kind === 'ride'
        ? `${s.leg.line?.shortName ?? 'train'} ${s.minutes} min`
        : `${s.minutes} min ${s.kind === 'walk' ? 'à pied' : 'd’attente'}`,
    )
    .join(', ');
  return (
    <div className="flex h-[30px] gap-[3px]" role="img" aria-label={label}>
      {segs.map((s, i) =>
        s.kind === 'ride' && s.leg.line ? (
          <span
            key={i}
            className="flex min-w-[34px] basis-0 items-center rounded-[8px] pl-1.5 text-[13px] font-extrabold"
            style={{
              flexGrow: s.minutes,
              background: `#${s.leg.line.color}`,
              color: `#${s.leg.line.textColor}`,
            }}
          >
            {s.leg.line.shortName}
          </span>
        ) : (
          <span
            key={i}
            className={`flex min-w-[24px] basis-0 items-center justify-center rounded-[8px] text-muted ${s.kind === 'wait' ? 'bg-bg' : 'bg-surface-2'}`}
            style={{ flexGrow: s.minutes }}
          >
            {s.kind === 'walk' && s.minutes >= 4 ? WALK : null}
          </span>
        ),
      )}
    </div>
  );
}
