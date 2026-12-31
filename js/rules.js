// Calculation and decision rules. No interface code, so this file can be tested alone.

// The info page shows these limits and says which have a source (js/info.js).

// Difference limits in g/m³ (indoor minus outdoor water content, both at room temperature).
export const OPEN_FROM = 1.0;
export const BRIEF_FROM = 0.5;
export const CLOSED_FROM = -0.5;

// Cooling limits in °C (indoor minus outdoor temperature).
export const COOL_OPEN_FROM = 2;
export const COOL_BRIEF_FROM = 1;
export const COOL_CLOSED_FROM = -1;

// Temperature and tip limits. These are design choices for this app.
export const TEMPERATURE_STEP = 1; // °C
export const COLD_ROOM_BELOW = 10; // °C indoors
export const SHORT_AIRING_BELOW = 5; // °C outdoors
export const MUGGY_FROM = 12; // g of water per kg of outdoor air
export const FROST_BELOW = 0; // °C outdoors
export const LAUNDRY_TOO_DAMP_FROM = 75; // % indoors
export const MILDEW_FROM = 70; // % indoors

export const LIMITS = {
  temperature: { min: -30, max: 50 },
  humidity: { min: 1, max: 100 },
};

/** Vapour pressure in hPa from °C and % relative humidity (Magnus formula). */
const vapourPressure = (t, rh) => (rh / 100) * 6.112 * Math.exp((17.62 * t) / (243.12 + t));

/** Absolute humidity in g/m³ from °C and % relative humidity. */
export const absoluteHumidity = (t, rh) => (216.7 * vapourPressure(t, rh)) / (273.15 + t);

/**
 * What outdoor air is like once it has taken on the room temperature: { ah, rh }.
 * It keeps its water but expands when warmed, so g/m³ can only be compared at one temperature.
 */
export function broughtInside(outdoorT, outdoorRh, indoorT) {
  const ah = (absoluteHumidity(outdoorT, outdoorRh) * (273.15 + outdoorT)) / (273.15 + indoorT);
  return { ah, rh: (100 * ah) / absoluteHumidity(indoorT, 100) };
}

/** Grams of water per kg of dry air at sea-level pressure. */
export function waterPerKg(t, rh) {
  const e = vapourPressure(t, rh);
  return (622 * e) / (1013.25 - e);
}

/** Without the rounding, 8.2 − 5.2 would be just below 3. */
const temperatureDifference = (indoorT, outdoorT) => Math.round((indoorT - outdoorT) * 1e6) / 1e6;

export const isGood = (verdict) => verdict === 'open' || verdict === 'brief';

/** Drying: decided by the difference in water content. */
export function verdictFor(difference) {
  if (difference >= OPEN_FROM) return 'open';
  if (difference >= BRIEF_FROM) return 'brief';
  if (difference > CLOSED_FROM) return 'neutral';
  return 'closed';
}

/** Cooling: decided by how much colder it is outside. */
export function coolingVerdictFor(colder) {
  if (colder >= COOL_OPEN_FROM) return 'open';
  if (colder >= COOL_BRIEF_FROM) return 'brief';
  if (colder > COOL_CLOSED_FROM) return 'neutral';
  return 'closed';
}

export function temperatureEffect(indoorT, outdoorT, verdict) {
  const colder = temperatureDifference(indoorT, outdoorT);
  if (colder >= TEMPERATURE_STEP) return verdict === 'closed' ? 'coolsButDamper' : 'cools';
  if (colder <= -TEMPERATURE_STEP) return 'warms';
  return 'same';
}

function judgeDrying({ indoorT, outdoorT, difference }) {
  const verdict = verdictFor(difference);
  return {
    verdict,
    effect: difference,
    headline: `verdict_${verdict}`,
    second: `temp_${temperatureEffect(indoorT, outdoorT, verdict)}`,
  };
}

function judgeCooling({ indoorT, outdoorT, outdoorRh, difference, room }) {
  const effect = temperatureDifference(indoorT, outdoorT);
  const verdict = coolingVerdictFor(effect);
  const addsMoisture = difference <= CLOSED_FROM;

  // In the basement, protection from mildew wins over cooling.
  if (addsMoisture && room === 'basement' && verdict !== 'closed') {
    return {
      verdict: 'closed',
      effect,
      headline: 'verdict_closed',
      second: `temp_${temperatureEffect(indoorT, outdoorT, 'closed')}`,
    };
  }
  let second = 'moisture_same';
  if (difference >= BRIEF_FROM) second = 'moisture_less';
  else if (addsMoisture && !isGood(verdict)) second = 'moisture_more';
  else if (addsMoisture) {
    second = waterPerKg(outdoorT, outdoorRh) >= MUGGY_FROM ? 'moisture_warning' : 'moisture_fine';
  }
  return { verdict, effect, headline: `cooling_${verdict}`, second };
}

export function tipsFor({ indoorT, indoorRh, outdoorT, laundry, verdict, room = 'basement', focus = 'drying' }) {
  const tips = [];
  const drying = focus === 'drying';
  if (drying && isGood(verdict) && outdoorT < SHORT_AIRING_BELOW) tips.push('shortAiring');
  if (!drying && isGood(verdict) && outdoorT >= SHORT_AIRING_BELOW) tips.push('longAiring');
  if (room === 'basement' && isGood(verdict) && outdoorT < FROST_BELOW) tips.push('frost');
  if (indoorRh >= MILDEW_FROM) tips.push('mildew');
  if (drying && indoorT < COLD_ROOM_BELOW) tips.push('coldRoom');
  if (laundry && indoorRh >= LAUNDRY_TOO_DAMP_FROM) tips.push('laundryTooDamp');
  if (laundry && verdict === 'closed') tips.push('laundryClosed');
  return tips;
}

/**
 * Judges one moment. `room` is 'basement' or 'apartment', `focus` is 'drying' or 'cooling'.
 * `effect` is what the focus is about: g/m³ less water (drying) or °C colder (cooling) outside.
 * `headline` and `second` are text keys.
 */
export function assess({
  indoorT, indoorRh, outdoorT, outdoorRh, laundry = false, room = 'basement', focus = 'drying',
}) {
  const indoorAh = absoluteHumidity(indoorT, indoorRh);
  const inside = broughtInside(outdoorT, outdoorRh, indoorT);
  const difference = indoorAh - inside.ah;
  const judge = focus === 'cooling' ? judgeCooling : judgeDrying;
  const judged = judge({ indoorT, outdoorT, outdoorRh, difference, room });
  return {
    indoorAh,
    outdoorAh: inside.ah,
    outdoorRhInside: inside.rh,
    difference,
    colder: temperatureDifference(indoorT, outdoorT),
    ...judged,
    tips: tipsFor({ indoorT, indoorRh, outdoorT, laundry, verdict: judged.verdict, room, focus }),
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
