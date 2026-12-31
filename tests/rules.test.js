import test from 'node:test';
import assert from 'node:assert/strict';
import { absoluteHumidity, assess, broughtInside, waterPerKg, verdictFor, coolingVerdictFor, temperatureEffect, tipsFor, readNumber } from '../js/rules.js';

// The six cases from the brief:
// indoor °C, %, outdoor °C, %, indoor g/m³, outdoor g/m³, difference, verdict, temperature line.
// The brief's difference ignores that air expands when warmed, so the app's own may deviate a little.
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
    assert.equal(absoluteHumidity(outdoorT, outdoorRh).toFixed(2), outAh.toFixed(2));
    assert.equal((r.indoorAh - absoluteHumidity(outdoorT, outdoorRh)).toFixed(2), diff.toFixed(2));
    assert.equal(r.verdict, verdict);
    assert.equal(r.second, `temp_${temp}`);
  });
}

test('verdict limits are exact and use unrounded values', () => {
  assert.equal(verdictFor(1.0), 'open');
  assert.equal(verdictFor(0.9999), 'brief');
  assert.equal(verdictFor(0.5), 'brief');
  assert.equal(verdictFor(0.4999), 'neutral');
  assert.equal(verdictFor(-0.4999), 'neutral');
  assert.equal(verdictFor(-0.5), 'closed');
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
  assert.deepEqual(tips({ indoorRh: 75 }), ['mildew']);
  assert.deepEqual(tips({ indoorRh: 75, laundry: true }), ['mildew', 'laundryTooDamp']);
  assert.deepEqual(tips({ indoorRh: 74.9, laundry: true }), ['mildew']);
  assert.deepEqual(tips({ laundry: true, verdict: 'closed' }), ['laundryClosed']);
  assert.deepEqual(tips({ indoorRh: 69.9 }), []);
  assert.deepEqual(tips({ outdoorT: -1 }), ['shortAiring', 'frost']);
  assert.deepEqual(tips({ outdoorT: -1, room: 'apartment' }), ['shortAiring']);
  assert.deepEqual(tips({ outdoorT: -1, indoorT: 8, focus: 'cooling' }), ['frost']);
  assert.deepEqual(tips({ focus: 'cooling' }), ['longAiring']);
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

test('cooling limits', () => {
  const expected = [[2, 'open'], [1.99, 'brief'], [1, 'brief'], [0.99, 'neutral'], [-0.99, 'neutral'], [-1, 'closed']];
  for (const [colder, verdict] of expected) assert.equal(coolingVerdictFor(colder), verdict);
  assert.equal(assess({ indoorT: 8.2, indoorRh: 70, outdoorT: 6.2, outdoorRh: 70, focus: 'cooling' }).verdict, 'open');
});

test('cooling when airing adds moisture: the basement stays closed, the apartment gets a warning', () => {
  const night = { indoorT: 24, indoorRh: 50, outdoorT: 21, outdoorRh: 85, focus: 'cooling' };
  const basement = assess({ ...night, room: 'basement' });
  assert.deepEqual([basement.verdict, basement.headline, basement.second], ['closed', 'verdict_closed', 'temp_coolsButDamper']);
  const apartment = assess({ ...night, room: 'apartment' });
  assert.deepEqual([apartment.verdict, apartment.headline, apartment.second], ['open', 'cooling_open', 'moisture_warning']);
  // Adds moisture too, but stays below 12 g/kg.
  assert.equal(assess({ ...night, outdoorT: 18, room: 'apartment' }).second, 'moisture_fine');
});

test('cooling: other second lines', () => {
  const judge = (outdoorT, outdoorRh) => {
    const r = assess({ indoorT: 16, indoorRh: 70, outdoorT, outdoorRh, focus: 'cooling' });
    return [r.headline, r.second];
  };
  assert.deepEqual(judge(8, 80), ['cooling_open', 'moisture_less']);
  assert.deepEqual(judge(15, 74), ['cooling_brief', 'moisture_same']);
  assert.deepEqual(judge(28, 50), ['cooling_closed', 'moisture_more']);
  assert.deepEqual(judge(28, 20), ['cooling_closed', 'moisture_less']);
  assert.deepEqual(judge(16, 80), ['verdict_closed', 'temp_same']);
});

test('drying does not depend on the room', () => {
  for (const room of ['basement', 'apartment']) {
    assert.equal(assess({ indoorT: 24, indoorRh: 50, outdoorT: 19, outdoorRh: 85, room }).verdict, 'closed');
  }
});

test('outdoor air is compared after warming to room temperature', () => {
  // Same values as in the German mould guide (UBA), table 7: 80% air warmed to 20 °C.
  assert.equal(broughtInside(0, 80, 20).rh.toFixed(0), '21');
  assert.equal(broughtInside(10, 80, 20).rh.toFixed(0), '42');
  const cool = assess({ indoorT: 15, indoorRh: 70, outdoorT: 5, outdoorRh: 95 });
  assert.equal(cool.outdoorRhInside.toFixed(0), '49');
  assert.equal(cool.verdict, 'open');
  assert.equal(assess({ indoorT: 15, indoorRh: 70, outdoorT: 12, outdoorRh: 95 }).verdict, 'closed');
  // Same temperature: nothing to convert.
  assert.equal(broughtInside(16, 66, 16).ah.toFixed(6), absoluteHumidity(16, 66).toFixed(6));
});

test('12 g of water per kg is a dew point of about 17 °C', () => {
  assert.ok(waterPerKg(16.5, 100) < 12 && waterPerKg(17, 100) > 12);
});
