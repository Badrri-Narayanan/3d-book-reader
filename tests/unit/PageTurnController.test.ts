import { describe, expect, it } from 'vitest';
import { PageTurnController, type Animator, type TweenSpec } from '../../src/three/book/PageTurnController';

/** Manual animator: tweens only advance when the test says so. */
function manualAnimator() {
  const running: { spec: TweenSpec; resolve: () => void; done: boolean }[] = [];
  const animator: Animator = (spec) => {
    let resolve!: () => void;
    const promise = new Promise<void>((r) => (resolve = r));
    const entry = { spec, resolve, done: false };
    running.push(entry);
    return {
      promise,
      kill: () => {
        entry.done = true;
        resolve();
      },
    };
  };
  const finishAll = async () => {
    for (const e of running.splice(0)) {
      if (e.done) continue;
      e.spec.onUpdate(e.spec.to);
      e.done = true;
      e.resolve();
    }
    await Promise.resolve();
    await Promise.resolve();
  };
  const step = (fraction: number) => running.forEach((e) => !e.done && e.spec.onUpdate(e.spec.from + (e.spec.to - e.spec.from) * fraction));
  return { animator, finishAll, step, running };
}

describe('PageTurnController', () => {
  it('turns forward and backward, updating the logical position immediately', async () => {
    const a = manualAnimator();
    const c = new PageTurnController({ leafCount: 5, animator: a.animator });
    expect(c.turn(1)).toBe(true);
    expect(c.position).toBe(1);
    expect(c.active).toHaveLength(1);
    expect(c.active[0].leaf).toBe(0);
    await a.finishAll();
    expect(c.active).toHaveLength(0);
    expect(c.turn(-1)).toBe(true);
    expect(c.position).toBe(0);
    expect(c.active[0]).toMatchObject({ leaf: 0, dir: -1 });
    await a.finishAll();
    expect(c.position).toBe(0);
  });

  it('refuses to turn past the covers', () => {
    const a = manualAnimator();
    const c = new PageTurnController({ leafCount: 2, position: 2, animator: a.animator });
    expect(c.turn(1)).toBe(false);
    const d = new PageTurnController({ leafCount: 2, position: 0, animator: a.animator });
    expect(d.turn(-1)).toBe(false);
  });

  it('derives the static pages from in-flight leaves so the spread never disagrees', async () => {
    const a = manualAnimator();
    const c = new PageTurnController({ leafCount: 10, position: 3, animator: a.animator });
    expect(c.staticLeaves()).toEqual({ left: 2, right: 3 });
    c.turn(1);
    // Leaf 3 is turning: left still shows leaf 2's back, right shows leaf 4's front beneath.
    expect(c.staticLeaves()).toEqual({ left: 2, right: 4 });
    c.turn(1); // fast flipping: second leaf in flight
    expect(c.active.map((x) => x.leaf)).toEqual([3, 4]);
    expect(c.staticLeaves()).toEqual({ left: 2, right: 5 });
    await a.finishAll();
    expect(c.staticLeaves()).toEqual({ left: 4, right: 5 });
    expect(c.position).toBe(5);
  });

  it('queues opposite-direction requests instead of interleaving them', async () => {
    const a = manualAnimator();
    const c = new PageTurnController({ leafCount: 10, position: 3, animator: a.animator });
    c.turn(1);
    c.turn(-1);
    expect(c.active).toHaveLength(1);
    expect(c.position).toBe(4);
    await a.finishAll();
    // The queued backward turn starts once the forward one has landed.
    expect(c.active).toHaveLength(1);
    expect(c.active[0].dir).toBe(-1);
    await a.finishAll();
    expect(c.position).toBe(3);
  });

  it('completes a drag released past halfway and reverts one released early', async () => {
    const a = manualAnimator();
    const commits: number[] = [];
    const c = new PageTurnController({ leafCount: 4, position: 1, animator: a.animator });
    c.onCommit((e) => commits.push(e.to));
    expect(c.beginDrag(1, 0.8)).toBe(true);
    c.updateDrag(0.3);
    c.endDrag(0);
    await a.finishAll();
    expect(c.position).toBe(1);
    expect(commits).toEqual([]);

    c.beginDrag(1, -0.5);
    c.updateDrag(0.7);
    c.endDrag(0);
    await a.finishAll();
    expect(c.position).toBe(2);
    expect(commits).toEqual([2]);
  });

  it('treats a quick flick as a completed turn even before halfway', async () => {
    const a = manualAnimator();
    const c = new PageTurnController({ leafCount: 4, position: 2, animator: a.animator });
    c.beginDrag(-1, 0);
    c.updateDrag(0.75); // backward drag: 1 → 0, so 0.75 is only 25% along
    c.endDrag(2.5);
    await a.finishAll();
    expect(c.position).toBe(1);
  });

  it('ignores turns while a drag is in progress', () => {
    const a = manualAnimator();
    const c = new PageTurnController({ leafCount: 4, position: 1, animator: a.animator });
    c.beginDrag(1, 0);
    expect(c.turn(1)).toBe(false);
    expect(c.beginDrag(-1, 0)).toBe(false);
  });

  it('jumps with a short riffle that lands exactly on the target spread', async () => {
    const a = manualAnimator();
    const c = new PageTurnController({ leafCount: 200, position: 2, animator: a.animator });
    c.goTo(150, 5);
    expect(c.position).toBe(150);
    expect(c.active.map((x) => x.leaf)).toEqual([145, 146, 147, 148, 149]);
    expect(c.staticLeaves().right).toBe(150);
    await a.finishAll();
    expect(c.staticLeaves()).toEqual({ left: 149, right: 150 });
  });

  it('reports a fractional left amount for stack thickness', () => {
    const a = manualAnimator();
    const c = new PageTurnController({ leafCount: 10, position: 4, animator: a.animator });
    expect(c.leftAmount()).toBe(4);
    c.turn(1);
    a.step(0.5);
    expect(c.leftAmount()).toBeCloseTo(4.5);
  });

  it('resets cleanly when the page count changes (EPUB re-pagination)', () => {
    const a = manualAnimator();
    const c = new PageTurnController({ leafCount: 10, position: 4, animator: a.animator });
    c.turn(1);
    c.reset(20, 12);
    expect(c.active).toHaveLength(0);
    expect(c.leafCount).toBe(20);
    expect(c.position).toBe(12);
  });
});
