import { beforeEach, describe, expect, it } from 'vitest';
import { nextBoundary, snapTime, timeOfDayAt } from '../../src/three/environments/clock';
import { blendPalettes } from '../../src/three/environments/paletteBlend';
import { ENVIRONMENTS, envOrDefault } from '../../src/three/environments/registry';
import { resolveEnvironment, useEnvironmentStore } from '../../src/store/environmentStore';
import type { TimeOfDay } from '../../src/three/environments/types';

const at = (h: number, m = 0, day = 14) => new Date(2026, 11, day, h, m, 0, 0);

describe('timeOfDayAt', () => {
  it.each([
    [0, 0, 'night'],
    [5, 29, 'night'],
    [5, 30, 'sunset'],
    [6, 59, 'sunset'],
    [7, 0, 'day'],
    [16, 59, 'day'],
    [17, 0, 'sunset'],
    [18, 59, 'sunset'],
    [19, 0, 'evening'],
    [21, 59, 'evening'],
    [22, 0, 'night'],
    [23, 59, 'night'],
  ] as const)('%i:%i is %s', (h, m, expected) => {
    expect(timeOfDayAt(at(h, m))).toBe(expected);
  });
});

describe('nextBoundary', () => {
  it('finds the next band start later the same day', () => {
    expect(nextBoundary(at(8, 15))).toEqual(at(17));
    expect(nextBoundary(at(2))).toEqual(at(5, 30));
    expect(nextBoundary(at(19))).toEqual(at(22));
  });

  it('wraps past midnight to the next morning', () => {
    expect(nextBoundary(at(22))).toEqual(at(5, 30, 15));
    expect(nextBoundary(at(23, 59))).toEqual(at(5, 30, 15));
  });

  it('wraps across a month end', () => {
    expect(nextBoundary(new Date(2026, 11, 31, 23, 0))).toEqual(new Date(2027, 0, 1, 5, 30));
  });
});

describe('snapTime', () => {
  it('keeps an available time and falls back to the nearest otherwise', () => {
    expect(snapTime('night', ['day', 'sunset', 'evening', 'night'])).toBe('night');
    expect(snapTime('sunset', ['day', 'evening', 'night'])).toBe('evening');
    expect(snapTime('night', ['day', 'sunset'])).toBe('sunset');
    expect(snapTime('day', ['evening', 'night'])).toBe('evening');
    expect(snapTime('evening', ['day'])).toBe('day');
  });

  it('always lands on a time each real scene offers', () => {
    const times: TimeOfDay[] = ['day', 'sunset', 'evening', 'night'];
    for (const env of ENVIRONMENTS) for (const t of times) expect(env.times).toContain(snapTime(t, env.times));
  });
});

describe('blendPalettes', () => {
  const beach = envOrDefault('beach');
  const day = beach.palette('day');
  const night = beach.palette('night');

  it('returns the end palettes at 0 and 1', () => {
    expect(blendPalettes(day, night, 0)).toBe(day);
    expect(blendPalettes(day, night, 1)).toBe(night);
  });

  it('interpolates numbers and colours in between', () => {
    const mid = blendPalettes(day, night, 0.5);
    expect(mid.key.intensity).toBeCloseTo((day.key.intensity + night.key.intensity) / 2);
    expect(mid.skyTop).toMatch(/^#[0-9a-f]{6}$/);
    expect(mid.skyTop).not.toBe(day.skyTop);
    expect(mid.skyTop).not.toBe(night.skyTop);
  });

  it('fades a sun that exists on one side only by its size', () => {
    const evening = beach.palette('evening');
    expect(evening.sun).toBeNull();
    const mid = blendPalettes(day, evening, 0.5);
    expect(mid.sun?.size).toBeCloseTo(day.sun!.size / 2);
  });
});

describe('environment store and Auto', () => {
  const base = { envId: 'forest', time: 'day' as TimeOfDay, timeMode: 'manual' as const, clockTime: 'night' as TimeOfDay, previewId: null, previewTime: null };

  beforeEach(() => {
    useEnvironmentStore.setState({ envId: 'forest', time: 'day', timeMode: 'manual', clockTime: 'night', previewId: null, previewTime: null });
  });

  it('uses the manual time, or the clock in Auto', () => {
    expect(resolveEnvironment(base)).toMatchObject({ time: 'day', auto: false });
    expect(resolveEnvironment({ ...base, timeMode: 'clock' })).toMatchObject({ time: 'night', auto: true });
  });

  it('snaps the clock time to what the scene offers and leaves single-time scenes alone', () => {
    expect(resolveEnvironment({ ...base, envId: 'rainy-window', timeMode: 'clock', clockTime: 'sunset' }).time).toBe('evening');
    expect(resolveEnvironment({ ...base, envId: 'desk', timeMode: 'clock' }).time).toBe('day');
  });

  it('previews follow the clock in Auto, unless a time is picked while previewing', () => {
    expect(resolveEnvironment({ ...base, timeMode: 'clock', previewId: 'beach' })).toMatchObject({ time: 'night', auto: true });
    expect(resolveEnvironment({ ...base, timeMode: 'clock', previewId: 'beach', previewTime: 'day' })).toMatchObject({ time: 'day', auto: false });
    expect(resolveEnvironment({ ...base, previewId: 'beach' }).time).toBe(envOrDefault('beach').defaultTime);
  });

  it('switching scene keeps Auto on; applying a given time (a mood) turns it off', () => {
    useEnvironmentStore.getState().set({ timeMode: 'clock' });
    useEnvironmentStore.getState().apply('lakeside');
    expect(useEnvironmentStore.getState().timeMode).toBe('clock');
    useEnvironmentStore.getState().apply('fireplace', 'evening');
    expect(useEnvironmentStore.getState().timeMode).toBe('manual');
  });

  it('persists the mode', () => {
    useEnvironmentStore.getState().set({ timeMode: 'clock' });
    expect(JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('environment'))!)!)).toMatchObject({ timeMode: 'clock' });
  });
});
