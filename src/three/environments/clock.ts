import type { TimeOfDay } from './types';

/**
 * Local-clock bands, in minutes after midnight. Early morning uses the sunset palette,
 * whose low warm sun reads as sunrise.
 */
const BANDS: { from: number; time: TimeOfDay }[] = [
  { from: 5 * 60 + 30, time: 'sunset' },
  { from: 7 * 60, time: 'day' },
  { from: 17 * 60, time: 'sunset' },
  { from: 19 * 60, time: 'evening' },
  { from: 22 * 60, time: 'night' },
];

const minutesOf = (date: Date) => date.getHours() * 60 + date.getMinutes();

/** The time-of-day variant for a moment in the device's local time. */
export function timeOfDayAt(date: Date): TimeOfDay {
  const m = minutesOf(date);
  let current: TimeOfDay = 'night';
  for (const band of BANDS) if (m >= band.from) current = band.time;
  return current;
}

/** The next moment the variant changes (start of the next band). */
export function nextBoundary(date: Date): Date {
  const m = minutesOf(date);
  const next = BANDS.find((b) => b.from > m) ?? BANDS[0];
  const out = new Date(date);
  if (next === BANDS[0] && m >= BANDS[0].from) out.setDate(out.getDate() + 1);
  out.setHours(Math.floor(next.from / 60), next.from % 60, 0, 0);
  return out;
}

/** Nearest available variant, for scenes that offer only some times of day. */
const FALLBACK: Record<TimeOfDay, TimeOfDay[]> = {
  day: ['sunset', 'evening', 'night'],
  sunset: ['evening', 'day', 'night'],
  evening: ['night', 'sunset', 'day'],
  night: ['evening', 'sunset', 'day'],
};

export function snapTime(wanted: TimeOfDay, available: TimeOfDay[]): TimeOfDay {
  if (available.includes(wanted)) return wanted;
  return FALLBACK[wanted].find((t) => available.includes(t)) ?? available[0] ?? wanted;
}
