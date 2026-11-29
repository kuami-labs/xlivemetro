import type { ButtonHTMLAttributes, ReactNode } from 'react';

/**
 * Boutons v0.2 (DESIGN.md) : principal 56 px (un seul par écran), secondaire 52 px avec
 * bordure, discret 48 px. Libellé court, gras, centré, jamais tronqué ; icône à gauche.
 */
export type ButtonVariant = 'primary' | 'inverse' | 'secondary' | 'ghost';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'h-14 rounded-[16px] bg-accent text-[17px] font-extrabold text-on-accent',
  // Sur fond d'accent (alerte de descente) : texte sur fond inversé
  inverse: 'h-14 rounded-[16px] bg-text text-[17px] font-extrabold text-surface',
  secondary: 'h-[52px] rounded-[14px] border border-border text-base font-bold text-text',
  ghost: 'h-12 rounded-[14px] text-base font-bold text-text-2 hover:text-text',
};

export function buttonClass(variant: ButtonVariant = 'primary', extra = ''): string {
  return `inline-flex items-center justify-center gap-2.5 px-5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50 ${VARIANTS[variant]} ${extra}`;
}

export default function Button({
  variant = 'primary',
  icon,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  icon?: ReactNode;
}) {
  return (
    <button type="button" {...rest} className={buttonClass(variant, className)}>
      {icon}
      {children}
    </button>
  );
}
