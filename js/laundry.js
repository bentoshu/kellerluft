// Where to dry laundry: outside, indoors or in the tumble dryer. No interface code.
import { BRIEF_FROM, MILDEW_FROM, dryingPull } from './rules.js';
import { DAY_UNTIL, HOUR_MS, isDaytime } from './forecast.js';

// Drying time outside. These are design choices for this app: no source gives measured times.
export const USUAL_DAY = { t: 20, rh: 50, wind: 2 }; // °C, %, m/s
export const USUAL_HOURS = 4; // drying time on the usual day
export const WIND_EFFECT = 0.25; // each m/s dries this much faster than calm air
export const LONGEST_HOURS = 10;
export const PLAN_HOURS = 24; // how far ahead a better time is looked for

// Rain limits for a place without cover.
export const RAIN_PROBABILITY_FROM = 30; // %
export const RAIN_FROM = 0.1; // mm in one hour

/** Drying power of one hour. Without a wind value, calm air is assumed. Sun is ignored. */
const power = ({ t, rh, wind }) => dryingPull(t, rh) * (1 + WIND_EFFECT * (wind ?? 0));
const NEEDED = USUAL_HOURS * power(USUAL_DAY);

const isRainy = ({ rain, rainProbability }) =>
  rain >= RAIN_FROM || rainProbability >= RAIN_PROBABILITY_FROM;
const hasRainForecast = ({ rain, rainProbability }) =>
  Number.isFinite(rain) && Number.isFinite(rainProbability);

/**
 * Follows laundry hung up outside at `start` until it is dry.
 * Returns { dryAt } or { reason, at? }: 'night', 'rain' (with the hour), 'late', 'slow' or 'unknown'.
 */
export function dryOutside(hours, start, covered) {
  if (!isDaytime(start)) return { reason: 'night' };
  const evening = new Date(start).setHours(DAY_UNTIL, 0, 0, 0);
  const longest = start + LONGEST_HOURS * HOUR_MS;
  let time = start;
  let left = NEEDED;
  while (time < Math.min(evening, longest)) {
    const hour = hours.find(({ at }) => at <= time && time < at + HOUR_MS);
    if (!hour || (!covered && !hasRainForecast(hour))) return { reason: 'unknown' };
    if (!covered && isRainy(hour)) return { reason: 'rain', at: Math.max(hour.at, start) };
    const perMs = power(hour) / HOUR_MS;
    const end = hour.at + HOUR_MS;
    const dryAt = perMs > 0 ? time + left / perMs : Infinity;
    if (dryAt <= end) return dryAt <= Math.min(evening, longest) ? { dryAt } : { reason: dryAt > longest ? 'slow' : 'late' };
    left -= perMs * (end - time);
    time = end;
  }
  return { reason: longest <= evening ? 'slow' : 'late' };
}

/** The first full hour after `now` from which laundry dries outside: { start, dryAt } or null. */
export function nextOutside(hours, covered, now) {
  for (const { at } of hours) {
    if (at <= now || at > now + PLAN_HOURS * HOUR_MS) continue;
    const { dryAt } = dryOutside(hours, at, covered);
    if (dryAt) return { start: at, dryAt };
  }
  return null;
}

/** Why the room is unsuitable ('damp' or 'airing'), 'fine', or null without the values to tell. */
export function judgeIndoors({ indoorRh, difference }) {
  if (indoorRh >= MILDEW_FROM) return 'damp';
  if (indoorRh === undefined || difference === undefined) return null;
  return difference >= BRIEF_FROM ? 'fine' : 'airing';
}

/**
 * `where` is 'outside', 'indoors', 'dryer', 'notIndoors' (outside not known), 'notOutside'
 * (room not known) or 'unknown'. `outside` says why not outside now, `indoors` why not in the room.
 */
export function adviseLaundry({ hours, covered, indoorRh, difference, now = Date.now() }) {
  const outside = hours.length > 0 ? dryOutside(hours, now, covered) : { reason: 'unknown' };
  if (outside.dryAt) return { where: 'outside', dryAt: outside.dryAt };
  const indoors = judgeIndoors({ indoorRh, difference });
  const unknownOutside = outside.reason === 'unknown';
  let where;
  if (indoors === 'fine') where = 'indoors';
  else if (indoors) where = unknownOutside ? 'notIndoors' : 'dryer';
  else where = unknownOutside ? 'unknown' : 'notOutside';
  return { where, outside, indoors, next: nextOutside(hours, covered, now) };
}
