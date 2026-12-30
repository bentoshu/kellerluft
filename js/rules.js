// Calculation and decision rules. No interface code, so this file can be tested alone.

// Difference limits in g/m³ (indoor minus outdoor absolute humidity).
export const OPEN_FROM = 1.0;
export const BRIEF_FROM = 0.3;
export const CLOSED_FROM = -0.3;

// Temperature and tip limits. These are design choices for this app.
export const TEMPERATURE_STEP = 1; // °C
export const COLD_ROOM_BELOW = 10; // °C indoors
export const SHORT_AIRING_BELOW = 5; // °C outdoors
export const LAUNDRY_TOO_DAMP_FROM = 75; // % indoors

export const LIMITS = {
  temperature: { min: -30, max: 50 },
  humidity: { min: 1, max: 100 },
};

/** Absolute humidity in g/m³ from °C and % relative humidity. */
export function absoluteHumidity(t, rh) {
  const vapourPressure = (rh / 100) * 6.112 * Math.exp((17.62 * t) / (243.12 + t));
  return (216.7 * vapourPressure) / (273.15 + t);
}

export function verdictFor(difference) {
  if (difference >= OPEN_FROM) return 'open';
  if (difference >= BRIEF_FROM) return 'brief';
  if (difference > CLOSED_FROM) return 'neutral';
  return 'closed';
}

export function temperatureEffect(indoorT, outdoorT, verdict) {
  if (indoorT - outdoorT >= TEMPERATURE_STEP) {
    return verdict === 'closed' ? 'coolsButDamper' : 'cools';
  }
  if (outdoorT - indoorT >= TEMPERATURE_STEP) return 'warms';
  return 'same';
}

export function tipsFor({ indoorT, indoorRh, outdoorT, laundry, verdict }) {
  const tips = [];
  if ((verdict === 'open' || verdict === 'brief') && outdoorT < SHORT_AIRING_BELOW) {
    tips.push('shortAiring');
  }
  if (indoorT < COLD_ROOM_BELOW) tips.push('coldRoom');
  if (laundry && indoorRh >= LAUNDRY_TOO_DAMP_FROM) tips.push('laundryTooDamp');
  if (laundry && verdict === 'closed') tips.push('laundryClosed');
  return tips;
}

/** Everything the screen needs, from four valid numbers and the laundry switch. */
export function assess({ indoorT, indoorRh, outdoorT, outdoorRh, laundry = false }) {
  const indoorAh = absoluteHumidity(indoorT, indoorRh);
  const outdoorAh = absoluteHumidity(outdoorT, outdoorRh);
  const difference = indoorAh - outdoorAh;
  const verdict = verdictFor(difference);
  return {
    indoorAh,
    outdoorAh,
    difference,
    verdict,
    temperature: temperatureEffect(indoorT, outdoorT, verdict),
    tips: tipsFor({ indoorT, indoorRh, outdoorT, laundry, verdict }),
  };
}

/**
 * Reads a typed number with comma or point.
 * Returns { value } when valid, otherwise { error: 'missing' | 'format' | 'range' }.
 */
export function readNumber(text, kind) {
  const clean = String(text).trim().replace(/[−–]/g, '-').replace(',', '.');
  if (clean === '') return { error: 'missing' };
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(clean)) return { error: 'format' };
  const value = Number(clean);
  const { min, max } = LIMITS[kind];
  if (value < min || value > max) return { error: 'range' };
  return { value };
}
