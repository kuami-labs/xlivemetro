import type { ReactNode } from 'react';

/** Étiquette colorée par sens (labels d'itinéraire, états) ; le texte porte l'information. */
export type TagTone = 'accent' | 'violet' | 'ok' | 'warm' | 'neutral';

const TONES: Record<TagTone, string> = {
  accent: 'bg-accent-soft text-accent-text',
  violet: 'bg-violet-soft text-violet',
  ok: 'bg-ok-soft text-ok-text',
  warm: 'bg-warm-soft text-warm-text',
  neutral: 'bg-bg text-muted',
};

export default function Tag({
  tone = 'neutral',
  children,
}: {
  tone?: TagTone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex h-[26px] items-center rounded-full px-2.5 text-[13px] font-bold whitespace-nowrap ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}
