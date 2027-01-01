// Location, current weather and place search. No interface code.

export const LOCATION_TIMEOUT_MS = 10_000;
export const REQUEST_TIMEOUT_MS = 10_000;
export const OUTDATED_AFTER_MS = 60 * 60_000;

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const SEARCH_URL = 'https://geocoding-api.open-meteo.com/v1/search';

/** 3 decimals is about 100 m: coarser would distort the altitude correction. */
export const roundCoordinate = (n) => Math.round(n * 1000) / 1000;

export const isOutdated = (at, now = Date.now()) => now - at > OUTDATED_AFTER_MS;

/** Resolves to { lat, lon }. Rejects with an Error whose message is 'denied' or 'noPosition'. */
export function locate(geolocation = navigator.geolocation) {
  return new Promise((resolve, reject) => {
    if (!geolocation) {
      reject(new Error('noPosition'));
      return;
    }
    geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({ lat: roundCoordinate(coords.latitude), lon: roundCoordinate(coords.longitude) }),
      (error) => reject(new Error(error.code === 1 ? 'denied' : 'noPosition')),
      { enableHighAccuracy: false, timeout: LOCATION_TIMEOUT_MS, maximumAge: 5 * 60_000 },
    );
  });
}

async function getJson(url) {
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export function forecastUrl({ lat, lon }) {
  return `${FORECAST_URL}?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m&hourly=temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,wind_speed_10m&wind_speed_unit=ms&forecast_hours=48&timezone=auto`;
}

/**
 * Hourly values as [{ t, rh, at, rain, rainProbability, wind }]. Empty when missing: the current
 * values still count. Rain and wind are null when missing. Open-Meteo gives rain for the hour
 * before each time, so the rain of an hour stands in the next entry.
 */
function parseHours(data) {
  const { time, temperature_2m: ts, relative_humidity_2m: rhs } = data.hourly ?? {};
  if (![time, ts, rhs].every(Array.isArray)) return [];
  const number = (name, i) => {
    const value = data.hourly[name]?.[i];
    return Number.isFinite(value) ? value : null;
  };
  return time
    .map((local, i) => ({
      t: ts[i],
      rh: rhs[i],
      at: toTimestamp(local, data),
      rain: number('precipitation', i + 1),
      rainProbability: number('precipitation_probability', i + 1),
      wind: number('wind_speed_10m', i),
    }))
    .filter(({ t, rh, at }) => [t, rh, at].every(Number.isFinite));
}

/** Open-Meteo gives local time at the place without an offset; the offset comes separately. */
const toTimestamp = (local, data) => Date.parse(`${local}Z`) - data.utc_offset_seconds * 1000;

/** Turns an Open-Meteo answer into { t, rh, at, hours }, with `at` in milliseconds since 1970. */
export function parseForecast(data) {
  const t = data?.current?.temperature_2m;
  const rh = data?.current?.relative_humidity_2m;
  const at = toTimestamp(data?.current?.time, data ?? {});
  if (![t, rh, at].every(Number.isFinite)) throw new Error('Unexpected weather answer');
  return { t, rh, at, hours: parseHours(data) };
}

export const fetchWeather = async (place) => parseForecast(await getJson(forecastUrl(place)));

export function searchUrl(name, language) {
  return `${SEARCH_URL}?${new URLSearchParams({ name, count: '6', language, format: 'json' })}`;
}

/** Open-Meteo leaves `results` out when nothing is found. */
export function parsePlaces(data) {
  return (data?.results ?? []).map((r) => ({
    name: r.name,
    region: [r.admin1, r.country].filter(Boolean).join(', '),
    lat: roundCoordinate(r.latitude),
    lon: roundCoordinate(r.longitude),
  }));
}

export const searchPlaces = async (name, language) =>
  parsePlaces(await getJson(searchUrl(name, language)));
