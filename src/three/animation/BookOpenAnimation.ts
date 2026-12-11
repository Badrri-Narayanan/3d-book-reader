import gsap from 'gsap';

/** Mutable animation state read by the render loop (never stored in React state). */
export interface BookMotion {
  /** 0 = closed, 1 = fully open. */
  openness: number;
  /** Vertical lift used by the stylized theme ("the book rises when selected"). */
  lift: number;
}

export function animateOpen(motion: BookMotion, opts: { duration: number; stylized: boolean; onUpdate: () => void }): Promise<void> {
  return new Promise((resolve) => {
    const tl = gsap.timeline({ onUpdate: opts.onUpdate, onComplete: () => resolve() });
    if (opts.stylized) tl.to(motion, { lift: 0.25, duration: opts.duration * 0.35, ease: 'power2.out' });
    tl.to(motion, { openness: 1, duration: opts.duration, ease: 'power3.inOut' }, opts.stylized ? '-=0.1' : 0);
    if (opts.stylized) tl.to(motion, { lift: 0, duration: opts.duration * 0.5, ease: 'power2.inOut' }, '-=0.35');
  });
}
