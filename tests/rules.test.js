import test from 'node:test';
import assert from 'node:assert/strict';
import { assess, verdictFor, temperatureEffect, tipsFor, readNumber } from '../js/rules.js';

// The six cases from the brief:
// indoor °C, %, outdoor °C, %, indoor g/m³, outdoor g/m³, difference, verdict, temperature line
const CASES = [
  [16, 71, 18, 54, 9.65, 8.28, 1.38, 'open', 'warms'],
  [16, 71, 16, 66, 9.65, 8.97, 0.68, 'brief', 'same'],
  [16, 71, 16, 70, 9.65, 9.52, 0.14, 'neutral', 'same'],
  [16, 71, 16, 80, 9.65, 10.88, -1.22, 'closed', 'same'],
  [8, 85, 2, 90, 7.02, 5.0, 2.02, 'open', 'cools'],
  [16, 70, 28, 50, 9.52, 13.57, -4.05, 'closed', 'warms'],
];

for (const [indoorT, indoorRh, outdoorT, outdoorRh, inAh, outAh, diff, verdict, temp] of CASES) {
  test(`brief: ${indoorT} °C ${indoorRh}% / ${outdoorT} °C ${outdoorRh}% is ${verdict}`, () => {
    const r = assess({ indoorT, indoorRh, outdoorT, outdoorRh });
    assert.equal(r.indoorAh.toFixed(2), inAh.toFixed(2));
    assert.equal(r.outdoorAh.toFixed(2), outAh.toFixed(2));
    assert.equal(r.difference.toFixed(2), diff.toFixed(2));
    assert.equal(r.verdict, verdict);
    assert.equal(r.temperature, temp);
  });
}

test('verdict limits are exact and use unrounded values', () => {
  assert.equal(verdictFor(1.0), 'open');
  assert.equal(verdictFor(0.9999), 'brief');
  assert.equal(verdictFor(0.3), 'brief');
  assert.equal(verdictFor(0.2999), 'neutral');
  assert.equal(verdictFor(-0.2999), 'neutral');
  assert.equal(verdictFor(-0.3), 'closed');
});

test('temperature line', () => {
  assert.equal(temperatureEffect(16, 15, 'open'), 'cools');
  assert.equal(temperatureEffect(16, 15.1, 'open'), 'same');
  assert.equal(temperatureEffect(16, 17, 'closed'), 'warms');
  assert.equal(temperatureEffect(16, 15, 'closed'), 'coolsButDamper');
});

test('tips', () => {
  const base = { indoorT: 16, indoorRh: 60, outdoorT: 12, laundry: false, verdict: 'open' };
  const tips = (change) => tipsFor({ ...base, ...change });
  assert.deepEqual(tips({}), []);
  assert.deepEqual(tips({ indoorT: 9.9 }), ['coldRoom']);
  assert.deepEqual(tips({ indoorT: 10 }), []);
  assert.deepEqual(tips({ outdoorT: 4.9 }), ['shortAiring']);
  assert.deepEqual(tips({ outdoorT: 4.9, verdict: 'brief' }), ['shortAiring']);
  assert.deepEqual(tips({ outdoorT: 4.9, verdict: 'neutral' }), []);
  assert.deepEqual(tips({ outdoorT: 5 }), []);
  assert.deepEqual(tips({ indoorRh: 75 }), []);
  assert.deepEqual(tips({ indoorRh: 75, laundry: true }), ['laundryTooDamp']);
  assert.deepEqual(tips({ indoorRh: 74.9, laundry: true }), []);
  assert.deepEqual(tips({ laundry: true, verdict: 'closed' }), ['laundryClosed']);
});

test('number entry', () => {
  assert.deepEqual(readNumber('16,5', 'temperature'), { value: 16.5 });
  assert.deepEqual(readNumber(' 16.5 ', 'temperature'), { value: 16.5 });
  assert.deepEqual(readNumber('−4', 'temperature'), { value: -4 });
  assert.deepEqual(readNumber('-30', 'temperature'), { value: -30 });
  assert.deepEqual(readNumber('50', 'temperature'), { value: 50 });
  assert.deepEqual(readNumber('50.1', 'temperature'), { error: 'range' });
  assert.deepEqual(readNumber('1', 'humidity'), { value: 1 });
  assert.deepEqual(readNumber('0', 'humidity'), { error: 'range' });
  assert.deepEqual(readNumber('101', 'humidity'), { error: 'range' });
  assert.deepEqual(readNumber('', 'humidity'), { error: 'missing' });
  for (const bad of ['-', 'abc', '1,2,3', '1e1', '5 5']) {
    assert.deepEqual(readNumber(bad, 'temperature'), { error: 'format' });
  }
});
