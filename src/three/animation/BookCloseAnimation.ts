import gsap from 'gsap';
import type { BookMotion } from './BookOpenAnimation';

export function animateClose(motion: BookMotion, opts: { duration: number; onUpdate: () => void }): Promise<void> {
  return new Promise((resolve) => {
    gsap.to(motion, { openness: 0, duration: opts.duration, ease: 'power3.inOut', onUpdate: opts.onUpdate, onComplete: () => resolve() });
  });
}
