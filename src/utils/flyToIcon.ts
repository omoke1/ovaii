export type FlyTarget = 'bag' | 'saved';
export type FlyDirection = 'to-icon' | 'from-icon';

export interface FlyToIconDetail {
  target: FlyTarget;
  direction?: FlyDirection;
  imageSrc?: string;
  imagePosition?: string;
  delayMs?: number;
}

export const FLY_TO_ICON_EVENT = 'ovaii:fly-to-icon';
export const FLY_DURATION_MS = 620;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function triggerFlyToIcon(detail: FlyToIconDetail): void {
  if (typeof window === 'undefined' || prefersReducedMotion()) return;
  window.dispatchEvent(new CustomEvent<FlyToIconDetail>(FLY_TO_ICON_EVENT, { detail }));
}
