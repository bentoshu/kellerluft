import test from 'node:test';
import assert from 'node:assert/strict';
import { adviseLaundry, dryOutside, judgeIndoors, nextOutside } from '../js/laundry.js';
import { HOUR_MS } from '../js/forecast.js';

const at = (hour, day = 1) => new Date(2027, 5, day, hour).getTime();
/** 48 equal hours from midnight; `change` alters single hours by index. */
const day = (base = {}, change = {}) =>
  Array.from({ length: 48 }, (_, i) => ({
    at: at(i), t: 20, rh: 50, wind: 2, rain: 0, rainProbability: 0, ...base, ...change[i],
  }));
const rain = { rain: 1, rainProbability: 80 };
const hoursToDry = (base) => (dryOutside(day(base), at(8), false).dryAt - at(8)) / HOUR_MS;

test('drying time follows temperature, humidity and wind', () => {
  assert.equal(hoursToDry({}).toFixed(2), '4.00');
  assert.ok(hoursToDry({ t: 28, rh: 40 }) < 2.5);
  assert.ok(hoursToDry({ wind: 6 }) < hoursToDry({}) && hoursToDry({ wind: 0 }) > hoursToDry({}));
  assert.equal(hoursToDry({ wind: null }), hoursToDry({ wind: 0 }));
  assert.deepEqual(dryOutside(day({ rh: 95 }), at(8), false), { reason: 'slow' });
  assert.deepEqual(dryOutside(day({ rh: 100 }), at(8), false), { reason: 'slow' });
  assert.deepEqual(dryOutside(day({ t: -2, rh: 80 }), at(8), false), { reason: 'slow' });
});

test('starting within an hour counts only the rest of it', () => {
  assert.equal(dryOutside(day(), at(8) + HOUR_MS / 2, false).dryAt, at(12) + HOUR_MS / 2);
});

test('rain only counts without cover and until the laundry is dry', () => {
  assert.deepEqual(dryOutside(day({}, { 10: rain }), at(8), false), { reason: 'rain', at: at(10) });
  assert.ok(dryOutside(day({}, { 10: rain }), at(8), true).dryAt);
  assert.ok(dryOutside(day({}, { 13: rain }), at(8), false).dryAt);
  assert.equal(dryOutside(day({ rainProbability: 30 }), at(8), false).reason, 'rain');
  assert.ok(dryOutside(day({ rainProbability: 29 }), at(8), false).dryAt);
  assert.equal(dryOutside(day({ rain: 0.1 }), at(8), false).reason, 'rain');
});

test('only between 6:00 and 22:00', () => {
  assert.deepEqual(dryOutside(day(), at(5), false), { reason: 'night' });
  assert.deepEqual(dryOutside(day(), at(22), false), { reason: 'night' });
  assert.ok(dryOutside(day(), at(6), false).dryAt);
  assert.ok(dryOutside(day(), at(17) + HOUR_MS / 2, false).dryAt);
  assert.deepEqual(dryOutside(day(), at(19), false), { reason: 'late' });
});

test('never outside without a rain forecast, unless covered', () => {
  const unknown = day({ rain: null, rainProbability: null });
  assert.deepEqual(dryOutside(unknown, at(8), false), { reason: 'unknown' });
  assert.ok(dryOutside(unknown, at(8), true).dryAt);
  assert.deepEqual(dryOutside(day().slice(0, 10), at(8), false), { reason: 'unknown' });
});

test('next good time outside, also tomorrow', () => {
  assert.equal(nextOutside(day({}, { 10: rain }), false, at(8)).start, at(11));
  const tomorrow = nextOutside(day(), false, at(20));
  assert.equal(tomorrow.start, at(6, 2));
  assert.equal(tomorrow.dryAt, at(10, 2));
  assert.equal(nextOutside(day(rain), false, at(8)), null);
});

test('indoors: below the mildew limit, and airing has to remove moisture', () => {
  assert.equal(judgeIndoors({ indoorRh: 69.9, difference: 0.5 }), 'fine');
  assert.equal(judgeIndoors({ indoorRh: 69.9, difference: 0.49 }), 'airing');
  assert.equal(judgeIndoors({ indoorRh: 70, difference: 3 }), 'damp');
  assert.equal(judgeIndoors({ indoorRh: 70 }), 'damp');
  assert.equal(judgeIndoors({ indoorRh: 60 }), null);
  assert.equal(judgeIndoors({}), null);
});

test('order: outside, indoors, tumble dryer; gaps are named', () => {
  const where = (change) =>
    adviseLaundry({ hours: day(rain), covered: false, indoorRh: 60, difference: 2, now: at(8), ...change }).where;
  assert.equal(where({ hours: day() }), 'outside');
  assert.equal(where({}), 'indoors');
  assert.equal(where({ indoorRh: 72 }), 'dryer');
  assert.equal(where({ difference: 0 }), 'dryer');
  assert.equal(where({ indoorRh: undefined, difference: undefined }), 'notOutside');
  assert.equal(where({ hours: [] }), 'indoors');
  assert.equal(where({ hours: [], indoorRh: 72 }), 'notIndoors');
  assert.equal(where({ hours: [], indoorRh: undefined, difference: undefined }), 'unknown');
});
