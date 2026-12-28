import { useEffect } from 'react';
import {
  FLY_DURATION_MS,
  FLY_TO_ICON_EVENT,
  prefersReducedMotion,
  type FlyTarget,
  type FlyToIconDetail,
} from '../utils/flyToIcon';

interface LastPointer {
  x: number;
  y: number;
  el: Element | null;
  time: number;
}

const activeTimers = new Set<number>();

function findVisibleTarget(target: FlyTarget): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(`[data-fly-target="${target}"]`);
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return el;
  }
  return null;
}

function resolveStartRect(last: LastPointer | null, imageSrc?: string): DOMRect {
  const now = performance.now();
  const isFresh = last && now - last.time < 750;

  if (isFresh && last?.el) {
    // 1. If the click happened inside a product card or Quick View modal, lift from its photo
    const cardContainer = last.el.closest('article, [role="dialog"]');
    if (cardContainer) {
      const img = cardContainer.querySelector<HTMLImageElement>('img');
      if (img) {
        const r = img.getBoundingClientRect();
        if (r.width > 24 && r.height > 24) {
          return r;
        }
      }
    }

    // 2. Try matching an image on screen by src (great for PDP / lookbooks)
    if (imageSrc) {
      const imgs = document.querySelectorAll<HTMLImageElement>('img');
      for (const img of imgs) {
        const src = img.getAttribute('src') || img.currentSrc;
        if (src && (src === imageSrc || img.currentSrc === imageSrc)) {
          const r = img.getBoundingClientRect();
          if (r.width > 40 && r.height > 40 && r.bottom > 0 && r.top < window.innerHeight) {
            return r;
          }
        }
      }
    }

    // 3. Fall back to the clicked point
    const size = 64;
    return new DOMRect(last.x - size / 2, last.y - size / 2, size, size);
  }

  const size = 64;
  return new DOMRect(window.innerWidth / 2 - size / 2, window.innerHeight / 2 - size / 2, size, size);
}

function pulseTargetIcon(targetEl: HTMLElement, target: FlyTarget, mode: 'catch' | 'release' = 'catch') {
  try {
    targetEl.animate(
      mode === 'release'
        ? [
            { transform: 'scale(1)' },
            { transform: 'scale(0.84)', offset: 0.3 },
            { transform: 'scale(1.06)', offset: 0.7 },
            { transform: 'scale(1)' },
          ]
        : [
            { transform: 'scale(1)' },
            { transform: 'scale(1.28)', offset: 0.35 },
            { transform: 'scale(0.92)', offset: 0.65 },
            { transform: 'scale(1.06)', offset: 0.85 },
            { transform: 'scale(1)' },
          ],
      {
        duration: mode === 'release' ? 320 : 420,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }
    );

    const rect = targetEl.getBoundingClientRect();
    const ring = document.createElement('div');
    const ringSize = Math.max(rect.width, rect.height);
    ring.setAttribute('aria-hidden', 'true');
    Object.assign(ring.style, {
      position: 'fixed',
      left: `${rect.left + rect.width / 2 - ringSize / 2}px`,
      top: `${rect.top + rect.height / 2 - ringSize / 2}px`,
      width: `${ringSize}px`,
      height: `${ringSize}px`,
      borderRadius: '9999px',
      border:
        mode === 'release'
          ? '1.5px solid rgba(255, 255, 255, 0.65)'
          : target === 'saved'
            ? '2px solid #018849'
            : '2px solid #ffffff',
      pointerEvents: 'none',
      zIndex: '9998',
      boxSizing: 'border-box',
    });
    document.body.appendChild(ring);
    const ringAnim = ring.animate(
      mode === 'release'
        ? [
            { transform: 'scale(1.25)', opacity: 0.6 },
            { transform: 'scale(0.7)', opacity: 0 },
          ]
        : [
            { transform: 'scale(0.75)', opacity: 0.9 },
            { transform: 'scale(1.65)', opacity: 0 },
          ],
      { duration: mode === 'release' ? 320 : 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
    ringAnim.onfinish = () => ring.remove();
    const cleanup = window.setTimeout(() => {
      activeTimers.delete(cleanup);
      ring.remove();
    }, 520);
    activeTimers.add(cleanup);
  } catch {
    // Ignore if Web Animations API is unavailable
  }
}

function createFlyerElement(
  detail: FlyToIconDetail,
  thumbW: number,
  thumbH: number,
  isReverse: boolean
): HTMLDivElement {
  const flyer = document.createElement('div');
  flyer.setAttribute('aria-hidden', 'true');
  Object.assign(flyer.style, {
    position: 'fixed',
    left: '0px',
    top: '0px',
    width: `${thumbW}px`,
    height: `${thumbH}px`,
    zIndex: '9999',
    pointerEvents: 'none',
    backgroundColor: '#f5f5f5',
    border: isReverse
      ? '1.5px solid #d4d4d4'
      : detail.target === 'saved'
        ? '2px solid #018849'
        : '2px solid #ffffff',
    boxShadow: '0 14px 32px rgba(0, 0, 0, 0.24)',
    overflow: 'hidden',
    transformOrigin: 'center center',
    willChange: 'transform, opacity',
  });

  if (detail.imageSrc) {
    const img = document.createElement('img');
    img.src = detail.imageSrc;
    img.alt = '';
    img.draggable = false;
    Object.assign(img.style, {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      objectPosition: detail.imagePosition || '50% 18%',
      display: 'block',
    });
    flyer.appendChild(img);
  } else {
    flyer.style.backgroundColor = isReverse
      ? '#404040'
      : detail.target === 'saved'
        ? '#018849'
        : '#111111';
  }
  return flyer;
}

function launchFlight(detail: FlyToIconDetail, last: LastPointer | null) {
  if (prefersReducedMotion()) return;
  const targetEl = findVisibleTarget(detail.target);
  if (!targetEl) return;

  const isReverse = detail.direction === 'from-icon';
  const itemRect = resolveStartRect(last, detail.imageSrc);
  const iconRect = targetEl.getBoundingClientRect();

  const thumbW = Math.min(76, Math.max(52, itemRect.width * 0.42));
  const thumbH = Math.round(thumbW * 1.25);

  const iconX = iconRect.left + iconRect.width / 2 - thumbW / 2;
  const iconY = iconRect.top + iconRect.height / 2 - thumbH / 2;
  let itemX = itemRect.left + itemRect.width / 2 - thumbW / 2;
  let itemY = itemRect.top + itemRect.height / 2 - thumbH / 2;

  // For reverse removals initiated very close to the header icon (e.g. mini-bag),
  // arc gently downward and inward so the exit motion stays clearly visible.
  if (isReverse && Math.hypot(itemX - iconX, itemY - iconY) < 90) {
    itemX = Math.max(24, iconX - 110);
    itemY = Math.min(window.innerHeight - thumbH - 24, iconY + 185);
  }

  const startX = isReverse ? iconX : itemX;
  const startY = isReverse ? iconY : itemY;
  const endX = isReverse ? itemX : iconX;
  const endY = isReverse ? itemY : iconY;

  const dx = endX - startX;
  const dy = endY - startY;
  const dist = Math.hypot(dx, dy);
  const arcLift = Math.min(180, Math.max(65, dist * 0.3));
  const ctrlX = startX + dx * 0.5;
  const ctrlY = isReverse
    ? Math.min(startY, endY) - arcLift * 0.45 + 30
    : Math.min(startY, endY) - arcLift;

  const flyer = createFlyerElement(detail, thumbW, thumbH, isReverse);
  document.body.appendChild(flyer);

  if (isReverse) {
    pulseTargetIcon(targetEl, detail.target, 'release');
  }

  const steps = 10;
  const keyframes: Keyframe[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const x = inv * inv * startX + 2 * inv * t * ctrlX + t * t * endX;
    const y = inv * inv * startY + 2 * inv * t * ctrlY + t * t * endY;

    let scale: number;
    let opacity: number;
    let tilt: number;
    if (isReverse) {
      // Pop out of the icon, swell gently mid-arc, then shrink and fade away at destination
      const swell = Math.sin(t * Math.PI);
      scale = 0.24 + 0.68 * swell + 0.14 * (1 - t);
      opacity = t < 0.16 ? 0.3 + (t / 0.16) * 0.7 : 1 - Math.pow((t - 0.16) / 0.84, 1.35);
      tilt = Math.sin(t * Math.PI) * (dx >= 0 ? 10 : -10);
    } else {
      scale = 1 - 0.82 * Math.pow(t, 1.15);
      opacity = t < 0.78 ? 1 : 1 - (t - 0.78) / 0.22;
      tilt = Math.sin(t * Math.PI) * (dx >= 0 ? -8 : 8);
    }

    keyframes.push({
      transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${tilt.toFixed(1)}deg)`,
      opacity: Math.max(0, Math.min(1, opacity)),
      offset: t,
    });
  }

  const duration = isReverse ? 540 : FLY_DURATION_MS;
  const cleanupFlyer = () => {
    flyer.remove();
  };

  try {
    const anim = flyer.animate(keyframes, {
      duration,
      easing: isReverse ? 'cubic-bezier(0.32, 0, 0.2, 1)' : 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'forwards',
    });
    anim.onfinish = () => {
      cleanupFlyer();
      if (!isReverse) {
        pulseTargetIcon(targetEl, detail.target, 'catch');
      }
    };
    const safety = window.setTimeout(() => {
      activeTimers.delete(safety);
      cleanupFlyer();
    }, duration + 140);
    activeTimers.add(safety);
  } catch {
    cleanupFlyer();
    if (!isReverse) {
      pulseTargetIcon(targetEl, detail.target, 'catch');
    }
  }
}

export function FlyToIconLayer() {
  useEffect(() => {
    let lastPointer: LastPointer | null = null;

    const recordPointer = (e: PointerEvent | MouseEvent) => {
      lastPointer = {
        x: e.clientX,
        y: e.clientY,
        el: e.target instanceof Element ? e.target : null,
        time: performance.now(),
      };
    };

    const handleFly = (e: Event) => {
      const detail = (e as CustomEvent<FlyToIconDetail>).detail;
      if (!detail) return;
      const snapshot = lastPointer ? { ...lastPointer } : null;
      const delay = detail.delayMs ?? 0;
      if (delay > 0) {
        const timer = window.setTimeout(() => {
          activeTimers.delete(timer);
          launchFlight(detail, snapshot);
        }, delay);
        activeTimers.add(timer);
      } else {
        launchFlight(detail, snapshot);
      }
    };

    window.addEventListener('pointerdown', recordPointer, true);
    window.addEventListener('click', recordPointer, true);
    window.addEventListener(FLY_TO_ICON_EVENT, handleFly);

    return () => {
      window.removeEventListener('pointerdown', recordPointer, true);
      window.removeEventListener('click', recordPointer, true);
      window.removeEventListener(FLY_TO_ICON_EVENT, handleFly);
      for (const id of activeTimers) {
        window.clearTimeout(id);
      }
      activeTimers.clear();
    };
  }, []);

  return null;
}
