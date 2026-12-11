/**
 * Page-turn state machine, independent of React, Three.js and the document format.
 *
 * Model
 * -----
 * The book has `leafCount` leaves. Leaf k carries page 2k on its front (recto, shown on
 * the right) and page 2k+1 on its back (verso, shown on the left once turned).
 * `position` is the number of leaves on the left-hand side once every running animation
 * has finished — i.e. the logical spread. Animating leaves are kept in `active`, each with
 * a progress p ∈ [0,1] (0 = lying on the right, 1 = lying on the left).
 *
 * Because static pages are derived from `active` (see `staticLeaves`), several leaves can be
 * in flight at once (fast flipping, riffles) without the visible spread ever disagreeing
 * with the logical state. Opposite-direction requests are queued, never interleaved.
 */

export type TurnDirection = 1 | -1;

export interface ActiveLeaf {
  leaf: number;
  p: number;
  dir: TurnDirection;
  /** Strength of the curl along the page (0 = rigid). */
  curl: number;
  /** Which corner leads: -1 = top corner, +1 = bottom corner, 0 = straight edge. */
  corner: number;
  dragging: boolean;
}

export interface TweenHandle {
  promise: Promise<void>;
  kill(): void;
}

export interface TweenSpec {
  from: number;
  to: number;
  duration: number;
  ease: 'inOut' | 'out' | 'in' | 'linear';
  delay?: number;
  onUpdate: (value: number) => void;
}

/** Injected so the controller can be unit-tested without real time; the app uses GSAP. */
export type Animator = (spec: TweenSpec) => TweenHandle;

export interface ControllerOptions {
  leafCount: number;
  position?: number;
  animator: Animator;
  turnDuration?: number;
  maxConcurrent?: number;
}

export interface CommitEvent {
  dir: TurnDirection;
  from: number;
  to: number;
  source: 'click' | 'drag' | 'jump';
}

type Listener = () => void;
type CommitListener = (e: CommitEvent) => void;

export class PageTurnController {
  leafCount: number;
  position: number;
  readonly active: ActiveLeaf[] = [];
  turnDuration: number;
  private readonly maxConcurrent: number;
  private animator: Animator;
  private queue: TurnDirection[] = [];
  private tweens = new Map<ActiveLeaf, TweenHandle>();
  private changeListeners = new Set<Listener>();
  private commitListeners = new Set<CommitListener>();
  private enabled = true;
  private drag: ActiveLeaf | null = null;
  private dragStartPosition = 0;

  constructor(opts: ControllerOptions) {
    this.leafCount = Math.max(0, opts.leafCount);
    this.position = clampInt(opts.position ?? 0, 0, this.leafCount);
    this.animator = opts.animator;
    this.turnDuration = opts.turnDuration ?? 0.9;
    this.maxConcurrent = opts.maxConcurrent ?? 4;
  }

  onChange(fn: Listener): () => void {
    this.changeListeners.add(fn);
    return () => this.changeListeners.delete(fn);
  }

  onCommit(fn: CommitListener): () => void {
    this.commitListeners.add(fn);
    return () => this.commitListeners.delete(fn);
  }

  private emit() {
    this.changeListeners.forEach((fn) => fn());
  }

  /** Ask listeners (the scene) to redraw without changing state, e.g. while the cover opens. */
  notify(): void {
    this.emit();
  }

  private commit(e: CommitEvent) {
    this.commitListeners.forEach((fn) => fn(e));
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  get isBusy(): boolean {
    return this.active.length > 0;
  }

  get isDragging(): boolean {
    return this.drag !== null;
  }

  canTurn(dir: TurnDirection): boolean {
    return dir === 1 ? this.position < this.leafCount : this.position > 0;
  }

  /**
   * Leaves whose faces are shown flat on the left/right stacks.
   * Left shows the back of `left`, right shows the front of `right` (null = cover/endpaper).
   */
  staticLeaves(): { left: number | null; right: number | null } {
    let lo = this.position;
    let hi = this.position - 1;
    for (const a of this.active) {
      lo = Math.min(lo, a.leaf);
      hi = Math.max(hi, a.leaf);
    }
    const left = lo - 1;
    const right = hi + 1;
    return { left: left >= 0 ? left : null, right: right < this.leafCount ? right : null };
  }

  /** Fractional number of leaves on the left stack, for stack thickness. */
  leftAmount(): number {
    if (!this.active.length) return this.position;
    let lo = Infinity;
    let sum = 0;
    for (const a of this.active) {
      lo = Math.min(lo, a.leaf);
      sum += a.p;
    }
    return lo + sum;
  }

  /** Request a single page turn (click, key, button). Returns false if impossible. */
  turn(dir: TurnDirection, source: CommitEvent['source'] = 'click'): boolean {
    if (!this.enabled || this.drag) return false;
    const opposite = this.active.some((a) => a.dir !== dir);
    if (opposite) {
      if (this.queue.length < 3) this.queue.push(dir);
      return true;
    }
    if (!this.canTurn(dir)) return false;
    if (this.active.length >= this.maxConcurrent) {
      if (this.queue.length < 3) this.queue.push(dir);
      return true;
    }
    const from = this.position;
    const leaf = dir === 1 ? this.position : this.position - 1;
    this.position += dir;
    // A little variety: clicks lift from a slightly random corner like a human hand would.
    const entry: ActiveLeaf = { leaf, p: dir === 1 ? 0 : 1, dir, curl: 1, corner: 0.35 + Math.random() * 0.3, dragging: false };
    this.active.push(entry);
    this.commit({ dir, from, to: this.position, source });
    // Flipping quickly: later leaves move a bit faster so they don't stack up.
    const speedUp = 1 + 0.35 * (this.active.length - 1);
    this.animateLeaf(entry, dir === 1 ? 1 : 0, this.turnDuration / speedUp, 'inOut');
    this.emit();
    return true;
  }

  /**
   * Jump to a leaf position with a short riffle of up to `maxRiffle` leaves so the
   * jump still reads as movement through a physical book.
   */
  goTo(target: number, maxRiffle = 5): void {
    target = clampInt(target, 0, this.leafCount);
    if (!this.enabled || this.drag || target === this.position) return;
    this.killAll();
    const from = this.position;
    const dir: TurnDirection = target > from ? 1 : -1;
    const n = Math.min(Math.abs(target - from), maxRiffle);
    this.position = target;
    // Animate the leaves adjacent to the target so the final spread lands exactly.
    for (let i = 0; i < n; i++) {
      const leaf = dir === 1 ? target - n + i : target + n - 1 - i;
      const entry: ActiveLeaf = { leaf, p: dir === 1 ? 0 : 1, dir, curl: 0.8, corner: 0.2, dragging: false };
      this.active.push(entry);
      const duration = n === 1 ? this.turnDuration : this.turnDuration * 0.55;
      this.animateLeaf(entry, dir === 1 ? 1 : 0, duration, n === 1 ? 'inOut' : 'out', i * (this.turnDuration * 0.09));
    }
    this.commit({ dir, from, to: target, source: n === Math.abs(target - from) && n === 1 ? 'click' : 'jump' });
    this.emit();
  }

  /** Begin dragging a leaf. `corner` is the normalised z of the grab point (-1 top … +1 bottom). */
  beginDrag(dir: TurnDirection, corner: number): boolean {
    if (!this.enabled || this.drag || this.active.length || !this.canTurn(dir)) return false;
    const leaf = dir === 1 ? this.position : this.position - 1;
    this.dragStartPosition = this.position;
    this.drag = { leaf, p: dir === 1 ? 0 : 1, dir, curl: 1, corner: Math.max(-1, Math.min(1, corner)), dragging: true };
    this.active.push(this.drag);
    this.emit();
    return true;
  }

  updateDrag(p: number): void {
    if (!this.drag) return;
    this.drag.p = Math.max(0, Math.min(1, p));
    this.emit();
  }

  /** Release: complete the turn if past halfway (or flicked), otherwise settle back. */
  endDrag(velocity = 0): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    d.dragging = false;
    // Progress measured in the drag direction: 0 = not turned, 1 = fully turned.
    const along = d.dir === 1 ? d.p : 1 - d.p;
    const projected = along + velocity * 0.18;
    const complete = projected > 0.5;
    if (complete) {
      const from = this.dragStartPosition;
      this.position = from + d.dir;
      this.commit({ dir: d.dir, from, to: this.position, source: 'drag' });
    }
    const goal = complete === (d.dir === 1) ? 1 : 0;
    const remaining = Math.abs(goal - d.p);
    this.animateLeaf(d, goal, Math.max(0.18, this.turnDuration * 0.75 * remaining), 'out');
    this.emit();
  }

  /** Abort a drag without completing (e.g. a second finger arrives to pinch). */
  cancelDrag(): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    d.dragging = false;
    this.animateLeaf(d, d.dir === 1 ? 0 : 1, 0.25, 'out');
  }

  private animateLeaf(entry: ActiveLeaf, to: number, duration: number, ease: TweenSpec['ease'], delay = 0) {
    const handle = this.animator({
      from: entry.p,
      to,
      duration,
      ease,
      delay,
      onUpdate: (v) => {
        entry.p = v;
        this.emit();
      },
    });
    this.tweens.set(entry, handle);
    void handle.promise.then(() => {
      if (this.tweens.get(entry) !== handle) return;
      this.tweens.delete(entry);
      const i = this.active.indexOf(entry);
      if (i >= 0) this.active.splice(i, 1);
      this.emit();
      this.drainQueue();
    });
  }

  private drainQueue() {
    if (this.active.length || !this.queue.length) return;
    const dir = this.queue.shift()!;
    this.turn(dir);
  }

  private killAll() {
    this.tweens.forEach((t) => t.kill());
    this.tweens.clear();
    this.active.length = 0;
    this.queue.length = 0;
    this.drag = null;
  }

  /** Change the page count (EPUB re-pagination) and jump straight to a position. */
  reset(leafCount: number, position: number): void {
    this.killAll();
    this.leafCount = Math.max(0, leafCount);
    this.position = clampInt(position, 0, this.leafCount);
    this.emit();
  }

  dispose(): void {
    this.killAll();
    this.changeListeners.clear();
    this.commitListeners.clear();
  }
}

function clampInt(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, Math.round(v)));
}
