'use client';

import { useState, type ReactNode } from 'react';
import IconButton from './IconButton';

/** Hauteurs de la feuille du bas sur mobile : 36 %, 58 %, plein écran sous la barre du haut (ADR 0024). */
export type SheetSize = 'peek' | 'half' | 'full';

const SIZES: Record<SheetSize, string> = {
  peek: 'max-sm:h-[36dvh]',
  half: 'max-sm:h-[58dvh]',
  // Sous la barre du haut (recherche et boutons : 12 + 48 + 16 px)
  full: 'max-sm:h-[calc(100dvh-76px)]',
};
const NEXT: Record<SheetSize, SheetSize> = { peek: 'half', half: 'full', full: 'peek' };
const NAMES: Record<SheetSize, string> = {
  peek: 'réduite',
  half: 'à mi-hauteur',
  full: 'en plein écran',
};

/**
 * Feuille du bas sur mobile (3 hauteurs, poignée), panneau latéral sur grand écran
 * (DESIGN.md v0.2). Le titre et la fermeture sont facultatifs (accueil).
 */
export default function Panel({
  title,
  actions,
  onClose,
  initialSize = 'half',
  label = 'Détails',
  children,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  onClose?: () => void;
  initialSize?: SheetSize;
  label?: string;
  children: ReactNode;
}) {
  const [size, setSize] = useState<SheetSize>(initialSize);
  return (
    <aside
      className={`absolute inset-x-0 bottom-0 z-10 flex flex-col overflow-hidden rounded-t-[24px] bg-surface text-text shadow-[0_-10px_32px_rgba(0,0,0,0.28)] transition-[height] duration-200 sm:inset-x-auto sm:top-[88px] sm:bottom-auto sm:left-5 sm:max-h-[calc(100dvh-10rem)] sm:w-[400px] sm:rounded-[18px] sm:border sm:border-border ${SIZES[size]}`}
      aria-label={label}
    >
      <button
        type="button"
        onClick={() => setSize(NEXT[size])}
        className="flex h-6 shrink-0 items-center justify-center sm:hidden"
        aria-label={`Feuille ${NAMES[size]} : changer la hauteur`}
      >
        <span className="h-[5px] w-11 rounded bg-border" aria-hidden="true" />
      </button>
      {(title || onClose || actions) && (
        <header className="flex items-start justify-between gap-3 border-b border-divider px-4 pt-1 pb-3.5 sm:px-[18px] sm:pt-4">
          <div className="min-w-0">{title}</div>
          <div className="flex gap-2">
            {actions}
            {onClose && (
              <IconButton label="Fermer" onClick={onClose}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M3 3 L13 13 M13 3 L3 13"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </IconButton>
            )}
          </div>
        </header>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-4 sm:px-[18px] sm:py-4">
        {children}
      </div>
    </aside>
  );
}
