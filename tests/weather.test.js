import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastUrl, isOutdated, locate, parseForecast, parsePlaces, roundCoordinate, searchUrl } from '../js/weather.js';

test('coordinates are rounded to 3 decimals', () => {
  assert.equal(roundCoordinate(46.61834), 46.618);
  assert.equal(roundCoordinate(-13.8506), -13.851);
});

test('request addresses', () => {
  assert.equal(
    forecastUrl({ lat: 46.618, lon: 13.851 }),
    'https://api.open-meteo.com/v1/forecast?latitude=46.618&longitude=13.851&current=temperature_2m,relative_humidity_2m&hourly=temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,wind_speed_10m&wind_speed_unit=ms&forecast_hours=48&timezone=auto',
  );
  assert.match(searchUrl('Zürich & Co', 'de'), /name=Z%C3%BCrich\+%26\+Co&count=6&language=de&format=json$/);
});

test('weather time is converted with the offset of the place', () => {
  const weather = parseForecast({
    utc_offset_seconds: 3600,
    current: { time: '2026-12-30T19:45', temperature_2m: -1.5, relative_humidity_2m: 88 },
  });
  assert.deepEqual(weather, { t: -1.5, rh: 88, at: Date.UTC(2026, 11, 30, 18, 45), hours: [] });
});

test('hourly values: gaps are skipped, a broken list never blocks the current values', () => {
  const current = { time: '2026-12-30T19:45', temperature_2m: -1.5, relative_humidity_2m: 88 };
  const hours = (hourly) => parseForecast({ utc_offset_seconds: 3600, current, hourly }).hours;
  assert.deepEqual(
    hours({ time: ['2026-12-30T19:00', '2026-12-30T20:00'], temperature_2m: [-1, null], relative_humidity_2m: [87, 88] }),
    [{ t: -1, rh: 87, at: Date.UTC(2026, 11, 30, 18), rain: null, rainProbability: null, wind: null }],
  );
  assert.deepEqual(hours(null), []);
  assert.deepEqual(hours({ time: ['2026-12-30T19:00'] }), []);
});

test('rain is given for the hour before each time, wind for the time itself', () => {
  const { hours } = parseForecast({
    utc_offset_seconds: 0,
    current: { time: '2027-06-01T10:00', temperature_2m: 20, relative_humidity_2m: 50 },
    hourly: {
      time: ['2027-06-01T10:00', '2027-06-01T11:00'],
      temperature_2m: [20, 21],
      relative_humidity_2m: [50, 51],
      precipitation: [0, 1.2],
      precipitation_probability: [5, 80],
      wind_speed_10m: [2, 3],
    },
  });
  assert.deepEqual(hours.map((h) => [h.rain, h.rainProbability, h.wind]), [[1.2, 80, 2], [null, null, 3]]);
});

test('incomplete weather answers are refused', () => {
  assert.throws(() => parseForecast({}));
  assert.throws(() =>
    parseForecast({ utc_offset_seconds: 0, current: { time: '2026-12-30T19:45', temperature_2m: null, relative_humidity_2m: 88 } }),
  );
});

test('values are outdated after more than 60 minutes', () => {
  assert.equal(isOutdated(0, 60 * 60_000), false);
  assert.equal(isOutdated(0, 60 * 60_000 + 1), true);
});

test('place search without results', () => assert.deepEqual(parsePlaces({ generationtime_ms: 1 }), []));

test('location errors', async () => {
  const failing = (code) => ({ getCurrentPosition: (_, fail) => fail({ code }) });
  await assert.rejects(locate(failing(1)), /denied/);
  await assert.rejects(locate(failing(2)), /noPosition/);
  await assert.rejects(locate(failing(3)), /noPosition/);
  await assert.rejects(locate(null), /noPosition/);
});
