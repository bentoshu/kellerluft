import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUR_MS, advise, judgeHours } from '../js/forecast.js';

const indoor = { indoorT: 16, indoorRh: 70, room: 'basement', focus: 'cooling' };
const at = (hour) => new Date(2026, 5, 10, hour).getTime(); // 24 and more is the next day

/** 24 dry hours from `from` o'clock; `temps` sets some of them, all others are too warm. */
const day = (temps, from = 8) =>
  Array.from({ length: 24 }, (_, i) => ({ at: at(from + i), t: temps[from + i] ?? 25, rh: 40 }));
const run = (temps, options = {}) => {
  const judged = judgeHours(day(temps), { ...indoor, ...options }, at(8));
  return advise(judged, options.current ?? null);
};
const span = (period) => period && [(period.start - at(0)) / HOUR_MS, (period.end - at(0)) / HOUR_MS];

test('best daytime period includes similar neighbours only', () => {
  const advice = run({ 12: 12, 13: 8, 14: 6, 15: 7, 16: 12.5 });
  assert.deepEqual(span(advice.day), [13, 16]);
  assert.equal(advice.day.peak.t, 6);
  assert.equal(advice.night, null);
});

test('night is mentioned only when clearly better or when no daytime hour is good', () => {
  assert.equal(run({ 13: 6, 26: 4 }).night, null); // 12 against 10 °C colder
  assert.deepEqual(span(run({ 13: 6, 26: 3 }).night), [26, 27]); // 13 against 10
  const only = run({ 26: 10 });
  assert.equal(only.day, null);
  assert.deepEqual(span(only.night), [26, 27]);
});

test('a night period can cross midnight, and 6 and 22 o\'clock separate day and night', () => {
  const cold = Object.fromEntries([21, 22, 23, 24, 25, 26, 27, 28, 29, 30].map((h) => [h, 5]));
  const advice = run({ ...cold, 21: 12, 30: 12 });
  assert.deepEqual(span(advice.night), [22, 30]);
  assert.deepEqual(span(advice.day), [21, 22]);
});

test('now is as good from 90% of the best hour on', () => {
  const now = (effect, verdict = 'open') => run({ 13: 6 }, { current: { verdict, effect } }).nowIsGood;
  assert.equal(now(9), true);
  assert.equal(now(8.9), false);
  assert.equal(now(9, 'closed'), false);
  assert.equal(run({ 13: 6 }).nowIsGood, false);
});

test('no good time', () => assert.deepEqual(run({}), { day: null, night: null, nowIsGood: false }));

test('past hours drop out, the running hour stays', () => {
  assert.equal(judgeHours(day({}), indoor, at(10) + 30 * 60_000)[0].at, at(10));
});

test('a gap in the forecast ends the period', () => {
  const hours = day({ 12: 6, 13: 6, 14: 6 }).filter((hour) => hour.at !== at(13));
  assert.deepEqual(span(advise(judgeHours(hours, indoor, at(8)), null).day), [12, 13]);
});

test('room and focus are respected', () => {
  // Colder but damper outside.
  const hours = [{ at: at(12), t: 15, rh: 100 }];
  const judge = (change) => judgeHours(hours, { ...indoor, indoorT: 20, indoorRh: 50, ...change }, at(8))[0].verdict;
  assert.equal(judge({}), 'closed');
  assert.equal(judge({ room: 'apartment' }), 'open');
  assert.equal(judge({ room: 'apartment', focus: 'drying' }), 'closed');
});
