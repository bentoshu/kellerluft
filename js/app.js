// The screen: reads the fields, asks for weather, shows the verdict.
import { assess, readNumber } from './rules.js';
import { fetchWeather, isOutdated, locate, searchPlaces } from './weather.js';
import { LOCALES, pickLanguage, translate } from './i18n.js';

const $ = (id) => document.getElementById(id);

// All bentoshu.github.io sites share one storage, hence the prefix.
const store = {
  read(key) {
    try {
      return JSON.parse(localStorage.getItem(`kellerluft-${key}`));
    } catch {
      return null;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem(`kellerluft-${key}`, JSON.stringify(value));
    } catch {
      // Private mode or full storage: the app works without remembering.
    }
  },
};

const FIELDS = {
  outdoorT: { group: 'outdoor', kind: 'temperature', unit: '°C' },
  outdoorRh: { group: 'outdoor', kind: 'humidity', unit: '%' },
  indoorT: { group: 'indoor', kind: 'temperature', unit: '°C' },
  indoorRh: { group: 'indoor', kind: 'humidity', unit: '%' },
};
const inputs = {};

const savedPlace = store.read('place');
const state = {
  language: pickLanguage(store.read('language'), navigator.language),
  // { kind: 'location' | 'search', name?, lat, lon }
  place: Number.isFinite(savedPlace?.lat) && Number.isFinite(savedPlace?.lon) ? savedPlace : null,
  outdoor: null, // { source: 'weather' | 'hand', at, place? }
  indoor: null, // { at, restored }
  message: null, // text key
  retry: null, // function
  places: [],
};

// Raised by every new request and every typed outdoor value, so late answers can be dropped.
let outdoorVersion = 0;

const t = (key, values) => translate(state.language, key, values);

function formatTime(at) {
  const date = new Date(at);
  const today = date.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(LOCALES[state.language], {
    ...(today ? {} : { day: 'numeric', month: 'short', year: 'numeric' }),
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatWater(value) {
  const rounded = value.toFixed(2).replace(/^-(0\.00)$/, '$1');
  return `${rounded.replace('-', '−')} g/m³`;
}

/** Only touches the page when the text changes, so screen readers stay quiet otherwise. */
function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function setList(element, texts) {
  if ([...element.children].map((li) => li.textContent).join('\n') === texts.join('\n')) return;
  element.replaceChildren(
    ...texts.map((text) => Object.assign(document.createElement('li'), { textContent: text })),
  );
}

// ---------- Drawing ----------

/** The found place's name, or the coordinates exactly as sent to Open-Meteo. */
const placeLabel = ({ name, lat, lon }) => name ?? `${lat.toFixed(3)}, ${lon.toFixed(3)}`;

const mapUrl = ({ lat, lon }) =>
  `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=15/${lat}/${lon}`;

/** Source line in which the place opens a map. Nothing is sent to the map before the tap. */
function renderSource() {
  const [text, link] = $('outdoor-source').children;
  const place = state.outdoor?.place;
  link.hidden = !place;
  if (place) {
    setText(link, placeLabel(place));
    link.href = mapUrl(place);
    link.setAttribute('aria-label', t('showOnMap', { place: placeLabel(place) }));
    setText(text, sourceText().slice(0, -placeLabel(place).length));
  } else {
    link.removeAttribute('href');
    setText(link, '');
    setText(text, sourceText());
  }
}

function sourceText() {
  if (!state.outdoor) return t('noOutdoor');
  const { source, at, place } = state.outdoor;
  if (source === 'hand') return `${t('byHand')}, ${formatTime(at)}`;
  return `Open-Meteo, ${formatTime(at)} · ${placeLabel(place)}`;
}

function renderTexts() {
  document.documentElement.lang = LOCALES[state.language];
  for (const el of document.querySelectorAll('[data-t]')) setText(el, t(el.dataset.t));
  for (const el of document.querySelectorAll('[data-t-label]')) {
    el.setAttribute('aria-label', t(el.dataset.tLabel));
  }
  for (const [name, { kind }] of Object.entries(FIELDS)) {
    setText(inputs[name].labels[0], t(kind));
  }
  for (const button of document.querySelectorAll('[data-language]')) {
    button.setAttribute('aria-pressed', String(button.dataset.language === state.language));
  }
}

function renderOutdoor() {
  const { place, outdoor } = state;
  const outdated = Boolean(outdoor && isOutdated(outdoor.at));
  $('load-last').hidden = !place || Boolean(outdoor);
  if (place) setText($('load-last'), t('loadFor', { place: placeLabel(place) }));
  setText($('message').firstElementChild, state.message ? t(state.message) : '');
  $('retry').hidden = !state.retry;
  renderSource();
  setText($('detail-source'), sourceText());
  $('outdated').hidden = !outdated;
  $('refresh').hidden = !outdated || !place;
  return outdated;
}

function renderFields() {
  const values = {};
  const missing = [];
  for (const [name, { kind }] of Object.entries(FIELDS)) {
    const input = inputs[name];
    const result = readNumber(input.value, kind);
    if ('value' in result) values[name] = result.value;
    else missing.push(name);

    // While typing, a lone "-" is not an error yet. Out of range always is.
    const typing = document.activeElement === input;
    let error = '';
    if (result.error === 'range') {
      error = t(kind === 'temperature' ? 'errorTemperature' : 'errorHumidity');
    } else if (result.error === 'format' && !typing) {
      error = t('errorFormat');
    }
    setText($(`${name}-error`), error);
    input.setAttribute('aria-invalid', String(error !== ''));
  }
  return { values, missing };
}

function renderVerdict({ values, missing }, outdated) {
  const box = $('verdict');
  if (missing.length > 0) {
    box.dataset.verdict = 'none';
    setText($('verdict-text'), t('stillNeeded'));
    setText($('verdict-temperature'), '');
    $('verdict-old').hidden = true;
    setList($('tips'), missing.map((name) => t(name)));
    for (const id of ['ah-indoor', 'ah-outdoor', 'ah-difference']) setText($(id), '–');
    return;
  }
  const result = assess({ ...values, laundry: $('laundry').checked });
  box.dataset.verdict = result.verdict;
  setText($('verdict-text'), t(`verdict_${result.verdict}`));
  setText($('verdict-temperature'), t(`temp_${result.temperature}`));
  $('verdict-old').hidden = !outdated;
  setList($('tips'), result.tips.map((tip) => t(`tip_${tip}`)));
  setText($('ah-indoor'), formatWater(result.indoorAh));
  setText($('ah-outdoor'), formatWater(result.outdoorAh));
  setText($('ah-difference'), formatWater(result.difference));
}

function render() {
  const outdated = renderOutdoor();
  const { indoor } = state;
  setText(
    $('indoor-source'),
    indoor ? t(indoor.restored ? 'restored' : 'readFrom', { time: formatTime(indoor.at) }) : '',
  );
  renderVerdict(renderFields(), outdated);
}

function renderPlaces() {
  $('places').replaceChildren(
    ...state.places.map((place) => {
      const button = document.createElement('button');
      button.type = 'button';
      const region = document.createElement('small');
      region.textContent = place.region;
      button.append(place.name, region);
      button.addEventListener('click', () => {
        showSearch(false);
        loadWeather({ kind: 'search', name: place.name, lat: place.lat, lon: place.lon });
      });
      const item = document.createElement('li');
      item.append(button);
      return item;
    }),
  );
}

// ---------- Weather ----------

function say(message, retry = null) {
  state.message = message;
  state.retry = retry;
  render();
}

async function loadWeather(place) {
  const version = ++outdoorVersion;
  state.place = place;
  store.write('place', place);
  say('loadingWeather');
  try {
    const weather = await fetchWeather(place);
    if (version !== outdoorVersion) return;
    inputs.outdoorT.value = String(weather.t);
    inputs.outdoorRh.value = String(weather.rh);
    state.outdoor = { source: 'weather', at: weather.at, place };
    say(null);
  } catch {
    if (version === outdoorVersion) say('weatherFailed', () => loadWeather(place));
  }
}

async function useLocation() {
  const version = ++outdoorVersion;
  say('locating');
  try {
    const position = await locate();
    if (version === outdoorVersion) await loadWeather({ kind: 'location', ...position });
  } catch (error) {
    if (version === outdoorVersion) say(error.message, useLocation);
  }
}

function refresh() {
  if (state.place.kind === 'location') useLocation();
  else loadWeather(state.place);
}

// ---------- Place search ----------

function showSearch(open) {
  $('search').hidden = !open;
  $('open-search').setAttribute('aria-expanded', String(open));
  state.places = [];
  renderPlaces();
  if (open) $('place').focus();
}

let searchVersion = 0;

async function search(event) {
  event.preventDefault();
  const name = $('place').value.trim();
  if (name.length < 2) return;
  const version = ++searchVersion;
  state.places = [];
  renderPlaces();
  say('searching');
  try {
    const places = await searchPlaces(name, state.language);
    if (version !== searchVersion) return;
    state.places = places;
    renderPlaces();
    say(places.length > 0 ? null : 'noPlaces');
  } catch {
    if (version === searchVersion) say('searchFailed');
  }
}

// ---------- Typing ----------

function onOutdoorInput() {
  const waiting = state.message === 'locating' || state.message === 'loadingWeather';
  outdoorVersion += 1;
  const empty = inputs.outdoorT.value.trim() === '' && inputs.outdoorRh.value.trim() === '';
  state.outdoor = empty ? null : { source: 'hand', at: Date.now() };
  if (waiting) say('keptTyped');
  else render();
}

function onIndoorInput() {
  const at = Date.now();
  state.indoor = { at, restored: false };
  const indoorT = readNumber(inputs.indoorT.value, 'temperature');
  const indoorRh = readNumber(inputs.indoorRh.value, 'humidity');
  if ('value' in indoorT && 'value' in indoorRh) {
    store.write('indoor', { t: indoorT.value, rh: indoorRh.value, at });
  } else if (inputs.indoorT.value.trim() === '' && inputs.indoorRh.value.trim() === '') {
    state.indoor = null;
  }
  render();
}

function buildField(name, { group, kind, unit }) {
  const field = $('field').content.cloneNode(true);
  const input = field.querySelector('input');
  const sign = field.querySelector('.sign');
  const error = field.querySelector('.error');
  input.id = name;
  error.id = `${name}-error`;
  input.setAttribute('aria-describedby', error.id);
  field.querySelector('label').htmlFor = name;
  field.querySelector('.unit').textContent = unit;
  input.addEventListener('input', group === 'outdoor' ? onOutdoorInput : onIndoorInput);
  input.addEventListener('focus', () => input.select());
  input.addEventListener('blur', render);

  // The iPhone number pad has no minus key.
  if (kind === 'temperature') {
    sign.addEventListener('click', () => {
      const value = input.value.trim();
      input.value = /^[-−–]/.test(value) ? value.slice(1) : `-${value.replace(/^\+/, '')}`;
      input.dispatchEvent(new Event('input'));
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    });
  } else {
    sign.remove();
  }
  $(`${group}-fields`).append(field);
  inputs[name] = input;
}

// ---------- Start ----------

for (const [name, field] of Object.entries(FIELDS)) buildField(name, field);

const savedIndoor = store.read('indoor');
if ([savedIndoor?.t, savedIndoor?.rh, savedIndoor?.at].every(Number.isFinite)) {
  inputs.indoorT.value = String(savedIndoor.t);
  inputs.indoorRh.value = String(savedIndoor.rh);
  state.indoor = { at: savedIndoor.at, restored: true };
}

$('locate').addEventListener('click', useLocation);
$('load-last').addEventListener('click', () => loadWeather(state.place));
$('refresh').addEventListener('click', refresh);
$('retry').addEventListener('click', () => state.retry());
$('open-search').addEventListener('click', () => showSearch($('search').hidden));
$('search').addEventListener('submit', search);
$('laundry').addEventListener('change', render);
for (const button of document.querySelectorAll('[data-language]')) {
  button.addEventListener('click', () => {
    state.language = button.dataset.language;
    store.write('language', state.language);
    renderTexts();
    render();
  });
}

// Values grow old while the app stays open or sits in the background.
setInterval(render, 60_000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) render();
});

renderTexts();
render();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {
    // Without it the app still works, just not offline.
  });
}
