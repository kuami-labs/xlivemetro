import type { ReactNode } from 'react';

/** Puce v0.2 : 40 px, rayon 20 ; pressée = accent plein (filtres, jour, mode). */
export default function Chip({
  pressed,
  onClick,
  icon,
  children,
}: {
  pressed?: boolean;
  onClick?: () => void;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[15px] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
        pressed
          ? 'bg-accent font-bold text-on-accent'
          : 'border border-border font-semibold text-text'
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
