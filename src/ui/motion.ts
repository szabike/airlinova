import type { Transition } from 'motion/react';

/**
 * Apple Fluid Interfaces spring presets.
 *
 * Critically damped (bounce: 0 / damping ratio 1.0) is the default for all UI
 * transitions. Momentum bounce (~0.2 bounce ≈ 0.8 damping ratio) is reserved
 * for direct-manipulation gesture releases (sheet flicks, map throws).
 */
export const SPRING_UI: Transition = {
  type: 'spring',
  visualDuration: 0.34,
  bounce: 0,
};

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  visualDuration: 0.26,
  bounce: 0,
};

export const SPRING_GESTURE: Transition = {
  type: 'spring',
  visualDuration: 0.38,
  bounce: 0.18,
};

export const FADE_REDUCED: Transition = {
  duration: 0.15,
  ease: 'easeOut',
};

export function getTransition(reducedMotion: boolean, spring: Transition = SPRING_UI): Transition {
  return reducedMotion ? FADE_REDUCED : spring;
}
