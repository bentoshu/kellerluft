// Builds the info page. Limits and examples come from rules.js, so they always match the app.
import * as rules from './rules.js';
import * as laundry from './laundry.js';
import { DAY_UNTIL } from './forecast.js';
import { store } from './store.js';
import { LOCALES, pickLanguage } from './i18n.js';
import { INFO, SOURCES } from './info-texts.js';

let language = pickLanguage(store.read('language'), navigator.language);

const number = (value, digits = 0) => value.toFixed(digits).replace('-', '−');

/** Outdoor air of `t` °C and `rh`% brought into a room of 15 °C and 70%. */
function example(prefix, t, rh) {
  const result = rules.assess({ indoorT: 15, indoorRh: 70, outdoorT: t, outdoorRh: rh });
  return {
    [`${prefix}Rh`]: number(result.outdoorRhInside),
    [`${prefix}Water`]: number(result.outdoorAh, 1),
    roomWater: number(result.indoorAh, 1),
  };
}

/** Humidity at a wall that is 2 °C colder than room air of 15 °C at the mildew limit. */
const wallRh = rules.broughtInside(15, rules.MILDEW_FROM, 13).rh;

const VALUES = {
  open: number(rules.OPEN_FROM, 1),
  brief: number(rules.BRIEF_FROM, 1),
  closed: number(rules.CLOSED_FROM, 1),
  coolOpen: number(rules.COOL_OPEN_FROM),
  coolBrief: number(rules.COOL_BRIEF_FROM),
  coolClosed: number(-rules.COOL_CLOSED_FROM),
  muggy: number(rules.MUGGY_FROM),
  mildew: number(rules.MILDEW_FROM),
  usualHours: number(laundry.USUAL_HOURS),
  usualT: number(laundry.USUAL_DAY.t),
  usualRh: number(laundry.USUAL_DAY.rh),
  longest: number(laundry.LONGEST_HOURS),
  evening: number(DAY_UNTIL),
  rainProbability: number(laundry.RAIN_PROBABILITY_FROM),
  rain: number(laundry.RAIN_FROM, 1),
  coldRoom: number(rules.COLD_ROOM_BELOW),
  shortAiring: number(rules.SHORT_AIRING_BELOW),
  frost: number(rules.FROST_BELOW),
  wall: number(wallRh),
  ...example('good', 5, 95),
  ...example('bad', 12, 95),
};

const fill = (text) => text.replace(/\{(\w+)\}/g, (_, name) => VALUES[name]);

function make(tag, content, className) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...[content].flat().map((part) => (typeof part === 'string' ? fill(part) : part)));
  return element;
}

const makeLimits = (rows) =>
  make('dl', rows.map(({ limit, meaning, basis }) =>
    make('div', [make('dt', limit), make('dd', [make('span', meaning), make('small', basis)])])), 'limits');

function makeSection({ heading, paragraphs = [], formula, limits, points }) {
  const parts = [make('h2', heading), ...paragraphs.map((text) => make('p', text))];
  if (formula) parts.push(make('p', formula, 'formula'));
  if (limits) parts.push(makeLimits(limits));
  if (points) parts.push(make('ul', points.map((text) => make('li', text)), 'points'));
  return make('section', parts);
}

function makeSources({ heading, note }) {
  const items = SOURCES.map(({ title, url }) => {
    const link = make('a', title);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener';
    return make('li', link);
  });
  return make('section', [make('h2', heading), make('p', note), make('ol', items, 'sources')]);
}

function render() {
  const texts = INFO[language];
  document.documentElement.lang = LOCALES[language];
  document.getElementById('title').textContent = texts.title;
  document.getElementById('languages').setAttribute('aria-label', texts.language);
  for (const link of document.querySelectorAll('.back')) link.textContent = texts.back;
  for (const button of document.querySelectorAll('[data-language]')) {
    button.setAttribute('aria-pressed', String(button.dataset.language === language));
  }
  document.getElementById('content').replaceChildren(
    ...texts.sections.map(makeSection),
    makeSources(texts.sources),
  );
}

for (const button of document.querySelectorAll('[data-language]')) {
  button.addEventListener('click', () => {
    language = button.dataset.language;
    store.write('language', language);
    render();
  });
}
render();
