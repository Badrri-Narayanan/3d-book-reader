import gsap from 'gsap';
import type { Animator, TweenSpec } from '../book/PageTurnController';

const EASES: Record<TweenSpec['ease'], string> = {
  inOut: 'power2.inOut',
  out: 'power3.out',
  in: 'power2.in',
  linear: 'none',
};

/** GSAP-backed animator for page turns. Killing a tween resolves its promise. */
export const gsapAnimator: Animator = ({ from, to, duration, ease, delay = 0, onUpdate }) => {
  const state = { v: from };
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  const tween = gsap.to(state, {
    v: to,
    duration: Math.max(0.001, duration),
    delay,
    ease: EASES[ease],
    onUpdate: () => onUpdate(state.v),
    onComplete: () => {
      onUpdate(to);
      resolve();
    },
  });
  return {
    promise,
    kill: () => {
      tween.kill();
      resolve();
    },
  };
};

/** Instant animator used when the user prefers reduced motion. */
export const instantAnimator: Animator = ({ to, onUpdate }) => {
  onUpdate(to);
  return { promise: Promise.resolve(), kill: () => undefined };
};
