// Finds the best airing time in the coming hours. No interface code.
import { assess, isGood } from './rules.js';

export const HOUR_MS = 60 * 60_000;
export const AIRING_HOURS = 24; // the forecast reaches further, for laundry hung up tomorrow
export const DAY_FROM = 6; // o'clock
export const DAY_UNTIL = 22;
export const PERIOD_SHARE = 0.8; // neighbouring hours with this share of the best effect belong to the period
export const NIGHT_BETTER_BY = 1.3; // the night is only mentioned when it is this much better
export const NOW_SHARE = 0.9; // "now" is as good as the best hour from this share on

export function isDaytime(at) {
  const hour = new Date(at).getHours();
  return hour >= DAY_FROM && hour < DAY_UNTIL;
}

/** Judges every hour that is not over yet with the same rules as the current verdict. */
export const judgeHours = (hours, indoor, now = Date.now()) =>
  hours
    .slice(0, AIRING_HOURS)
    .filter((hour) => hour.at + HOUR_MS > now)
    .map((hour) => ({
      ...hour,
      ...assess({ ...indoor, outdoorT: hour.t, outdoorRh: hour.rh }),
    }));

/** The strongest hour of day or night with its similar neighbours, or null. */
export function bestPeriod(judged, daytime) {
  const fits = (hour) => isGood(hour.verdict) && isDaytime(hour.at) === daytime;
  let best = -1;
  judged.forEach((hour, i) => {
    if (fits(hour) && (best < 0 || hour.effect > judged[best].effect)) best = i;
  });
  if (best < 0) return null;

  const peak = judged[best];
  const similar = (a, b) =>
    b !== undefined &&
    Math.abs(a.at - b.at) === HOUR_MS &&
    fits(b) &&
    b.verdict === peak.verdict &&
    b.effect >= PERIOD_SHARE * peak.effect;
  let first = best;
  let last = best;
  while (similar(judged[first], judged[first - 1])) first -= 1;
  while (similar(judged[last], judged[last + 1])) last += 1;
  return { start: judged[first].at, end: judged[last].at + HOUR_MS, peak };
}

/**
 * `current` is the verdict of this moment, or null without valid outdoor values.
 * Returns { day, night, nowIsGood }. `night` is only set when it is worth mentioning.
 */
export function advise(judged, current) {
  const day = bestPeriod(judged, true);
  const night = bestPeriod(judged, false);
  const best = day ?? night;
  return {
    day,
    night: night && (!day || night.peak.effect >= NIGHT_BETTER_BY * day.peak.effect) ? night : null,
    nowIsGood: Boolean(
      current && isGood(current.verdict) && (!best || current.effect >= NOW_SHARE * best.peak.effect),
    ),
  };
}
