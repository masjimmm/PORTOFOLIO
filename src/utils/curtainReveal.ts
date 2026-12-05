import type React from 'react';

export type CurtainDirection = 'left' | 'center' | 'right';

export const CURTAIN_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Computes which horizontal third (left / center / right) of the viewport or container
 * a click/hover interaction originated from, driving Directional Curtain Reveal clip-path animations.
 */
export function detectCurtainDirection(
  clientX?: number | null,
  containerRect?: DOMRect | null
): CurtainDirection {
  if (typeof window === 'undefined') return 'center';
  const left = containerRect ? containerRect.left : 0;
  const width = containerRect && containerRect.width > 0 ? containerRect.width : window.innerWidth;
  if (!width || typeof clientX !== 'number' || !Number.isFinite(clientX)) {
    return 'center';
  }
  const ratio = (clientX - left) / width;
  if (ratio < 1 / 3) return 'left';
  if (ratio > 2 / 3) return 'right';
  return 'center';
}

export function detectCurtainDirectionFromEvent(
  event?: Pick<React.MouseEvent<HTMLElement>, 'clientX' | 'currentTarget'> | null,
  containerEl?: HTMLElement | null
): CurtainDirection {
  if (!event) return 'center';
  const rect = containerEl ? containerEl.getBoundingClientRect() : null;
  if (event.clientX && event.clientX > 0) {
    return detectCurtainDirection(event.clientX, rect);
  }
  // Keyboard activation fallback (clientX === 0): use target button center
  const targetRect = event.currentTarget?.getBoundingClientRect?.();
  if (targetRect) {
    return detectCurtainDirection(targetRect.left + targetRect.width / 2, rect);
  }
  return 'center';
}

export function getCurtainInitialClipPath(direction: CurtainDirection): string {
  switch (direction) {
    case 'left':
      return 'inset(0 100% 0 0 round 16px)';
    case 'right':
      return 'inset(0 0 0 100% round 16px)';
    case 'center':
    default:
      return 'inset(0 50% 0 50% round 16px)';
  }
}

export const CURTAIN_OPEN_CLIP_PATH = 'inset(0 0% 0 0% round 16px)';

/**
 * Updates CSS custom properties (--sheen-x, --sheen-y) for cursor-directional
 * subtle specular glass highlight on hover.
 */
export function handleGlassSpecularMove(e: React.MouseEvent<HTMLElement>): void {
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
  const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
  el.style.setProperty('--sheen-x', `${x.toFixed(1)}px`);
  el.style.setProperty('--sheen-y', `${y.toFixed(1)}px`);
}
