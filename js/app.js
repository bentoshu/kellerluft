// The screen: reads the fields, asks for weather, shows the verdict.
import { assess, readNumber } from './rules.js';
import { HOUR_MS, advise, judgeHours } from './forecast.js';
import { adviseLaundry } from './laundry.js';
import { NARROW, WIDE, drawChart } from './chart.js';
import { fetchWeather, isOutdated, locate, searchPlaces } from './weather.js';
import { store } from './store.js';
import { LOCALES, TEXTS, pickLanguage, translate } from './i18n.js';

const $ = (id) => document.getElementById(id);

const FIELDS = {
  outdoorT: { group: 'outdoor', kind: 'temperature', unit: '°C' },
  outdoorRh: { group: 'outdoor', kind: 'humidity', unit: '%' },
  indoorT: { group: 'indoor', kind: 'temperature', unit: '°C' },
  indoorRh: { group: 'indoor', kind: 'humidity', unit: '%' },
};
const inputs = {};

const ROOMS = ['basement', 'apartment'];
const FOCUSES = ['drying', 'cooling'];
const oneOf = (options, value) => (options.includes(value) ? value : options[0]);

const savedPlace = store.read('place');
const state = {
  language: pickLanguage(store.read('language'), navigator.language),
  // { kind: 'location' | 'search', name?, lat, lon }
  place: Number.isFinite(savedPlace?.lat) && Number.isFinite(savedPlace?.lon) ? savedPlace : null,
  outdoor: null, // { source: 'weather' | 'hand', at, place? }
  forecast: null, // { hours, at, place }
  room: oneOf(ROOMS, store.read('room')),
  focus: 'drying', // remembered per room
  indoor: null, // { at, restored }
  selectedHour: null, // tapped bar, as timestamp
  message: null, // text key
  retry: null, // function
  places: [],
};

// Raised by every new request and every typed outdoor value, so late answers can be dropped.
let outdoorVersion = 0;

// Same width as in style.css.
const wideScreen = window.matchMedia('(min-width: 60rem)');
const chartSize = () => (wideScreen.matches ? WIDE : NARROW);

/** Some texts have their own version for a room or focus, named like `<key>_apartment`. */
const t = (key, values) => {
  const own = [`${key}_${state.room}`, `${key}_${state.focus}`].find((k) => k in TEXTS[state.language]);
  return translate(state.language, own ?? key, values);
};

function formatTime(at) {
  const date = new Date(at);
  const today = date.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(LOCALES[state.language], {
    ...(today ? {} : { day: 'numeric', month: 'short', year: 'numeric' }),
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

const formatNumber = (value, digits) =>
  value.toFixed(digits).replace(/^-(0\.?0*)$/, '$1').replace('-', '−');

/** "today, 13:00–16:00". A date only appears for a place or day further away. */
function formatPeriod({ start, end }) {
  const date = new Date(start);
  return `${t(dayOf(date))}, ${formatHour(start)}–${formatHour(end)}`;
}

function dayOf(date) {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return date.toDateString() === tomorrow.toDateString() ? 'tomorrow' : 'today';
}

/** Drying times are estimates, so they are rounded up to the next half hour. */
const formatDry = (at) => formatHour(Math.ceil(at / (HOUR_MS / 2)) * (HOUR_MS / 2));

const formatHour = (at) =>
  new Intl.DateTimeFormat(LOCALES[state.language], { hour: '2-digit', minute: '2-digit' }).format(at);

function formatWater(value) {
  return `${formatNumber(value, 2)} g/m³`;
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
  // The steps quote the real button names.
  const names = { useLocation: t('useLocation'), laundry: t('laundry') };
  setList($('how-to-steps'), [1, 2, 3, 4, 5].map((step) => t(`howTo${step}`, names)));
  for (const [name, { kind }] of Object.entries(FIELDS)) {
    setText(inputs[name].labels[0], t(kind));
  }
  for (const button of document.querySelectorAll('[data-language]')) {
    button.setAttribute('aria-pressed', String(button.dataset.language === state.language));
  }
  for (const choice of ['room', 'focus']) {
    for (const button of document.querySelectorAll(`[data-${choice}]`)) {
      button.setAttribute('aria-pressed', String(button.dataset[choice] === state[choice]));
    }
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
    setText($('verdict-second'), '');
    $('verdict-old').hidden = true;
    setList($('tips'), missing.map((name) => t(name)));
    for (const id of ['ah-indoor', 'ah-outdoor', 'ah-difference', 'rh-inside', 'colder']) setText($(id), '–');
    return null;
  }
  const { room, focus } = state;
  const result = assess({ ...values, room, focus });
  box.dataset.verdict = result.verdict;
  setText($('verdict-text'), t(result.headline));
  setText($('verdict-second'), t(result.second));
  $('verdict-old').hidden = !outdated;
  setList($('tips'), result.tips.map((tip) => t(`tip_${tip}`)));
  setText($('ah-indoor'), formatWater(result.indoorAh));
  setText($('ah-outdoor'), formatWater(result.outdoorAh));
  setText($('ah-difference'), formatWater(result.difference));
  const rh = Math.round(result.outdoorRhInside);
  setText($('rh-inside'), rh > 100 ? t('condenses') : `${rh}%`);
  setText($('colder'), `${formatNumber(result.colder, 1)} °C`);
  return result;
}

function show(id, text) {
  $(id).hidden = !text;
  setText($(id), text || '');
}

function renderHours(judged) {
  const rows = judged.map((hour) => [
    formatHour(hour.at),
    formatNumber(hour.t, 1),
    formatNumber(hour.rh, 0),
    t(`short_${hour.verdict}`),
  ]);
  const signature = JSON.stringify(rows);
  if ($('hours').dataset.signature === signature) return;
  $('hours').dataset.signature = signature;
  $('hours').replaceChildren(
    ...rows.map((cells) => {
      const row = document.createElement('tr');
      row.append(
        ...cells.map((text) => Object.assign(document.createElement('td'), { textContent: text })),
      );
      return row;
    }),
  );
}

/** What to say instead of a best time, or null when one can be worked out. */
function forecastStatus(indoorReady, judged) {
  if (!state.forecast) return 'forecastNeedsPlace';
  if (judged.length === 0) return 'forecastMissing';
  return indoorReady ? null : 'forecastNeedsIndoor';
}

function renderForecast(values, current) {
  const { forecast, room, focus } = state;
  const { indoorT, indoorRh } = values;
  const indoorReady = indoorT !== undefined && indoorRh !== undefined;
  // Without indoor values nothing below is shown, so stand-ins are safe here.
  const indoor = { indoorT: indoorT ?? 0, indoorRh: indoorRh ?? 50, room, focus };
  const judged = forecast ? judgeHours(forecast.hours, indoor) : [];
  const status = forecastStatus(indoorReady, judged);

  const advice = status ? {} : advise(judged, current);
  const { day, night, nowIsGood } = advice;
  $('best-now').hidden = !nowIsGood;
  // A few minutes are enough when it is cold and the point is to dry, not to cool.
  const short = day && focus === 'drying' && day.peak.tips.includes('shortAiring');
  show('best-day', day && t(nowIsGood ? 'otherwise' : 'bestDay', { period: formatPeriod(day) }));
  $('best-short').hidden = !short;
  show('best-night', night && t(day ? 'nightBetter' : 'nightOnly', { period: formatPeriod(night) }));
  show('best-status', status ? t(status) : !day && !night && !nowIsGood && t('noGoodTime'));

  $('chart').hidden = $('all-hours').hidden = $('forecast-note').hidden = Boolean(status);
  if (!status) {
    setText($('chart-title'), t(`chart_${focus}`));
    const selected = judged.find((hour) => hour.at === state.selectedHour);
    drawChart($('bars'), {
      judged,
      periods: [day, night].filter(Boolean),
      selected,
      formatHour,
      size: chartSize(),
    });
    setText(
      $('hour'),
      selected
        ? `${formatHour(selected.at)}: ${formatNumber(selected.t, 1)} °C, ${formatNumber(selected.rh, 0)}%. ${t(selected.headline)}.`
        : t('tapHour'),
    );
    renderHours(judged);
  }

  const source = $('forecast-source');
  source.hidden = !forecast;
  if (forecast) {
    const outdated = isOutdated(forecast.at);
    const { at, place } = forecast;
    setText(
      source.firstElementChild,
      t('forecastSource', { time: formatTime(at), place: placeLabel(place) }),
    );
    $('forecast-outdated').hidden = $('forecast-refresh').hidden = !outdated;
  }
}

function renderLaundry({ indoorRh }, current) {
  $('laundry-card').hidden = !$('laundry').checked;
  if ($('laundry-card').hidden) return;
  const { forecast } = state;
  const { where, dryAt, outside, indoors, next } = adviseLaundry({
    hours: forecast?.hours ?? [],
    covered: $('covered').checked,
    indoorRh,
    difference: current?.difference,
  });
  setText($('laundry-where'), t(`laundry_${where}`, { time: dryAt && formatDry(dryAt) }));
  show('laundry-next', next && t('laundryNext', {
    day: t(dayOf(new Date(next.start))), start: formatHour(next.start), time: formatDry(next.dryAt),
  }));
  const reasons = [];
  if (outside) {
    const reason = outside.reason === 'unknown' && !forecast ? 'noPlace' : outside.reason;
    reasons.push(t(`outside_${reason}`, { time: outside.at && formatHour(outside.at) }));
    reasons.push(t(`indoors_${indoors ?? 'unknown'}`, { rh: indoorRh && formatNumber(indoorRh, 0) }));
  }
  setList($('laundry-reasons'), reasons);
  $('laundry-old').hidden = !forecast || !isOutdated(forecast.at);
}

function render() {
  const outdated = renderOutdoor();
  const { indoor } = state;
  setText(
    $('indoor-source'),
    indoor ? t(indoor.restored ? 'restored' : 'readFrom', { time: formatTime(indoor.at) }) : '',
  );
  const fields = renderFields();
  const result = renderVerdict(fields, outdated);
  renderForecast(fields.values, result);
  renderLaundry(fields.values, result);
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
    state.forecast = { hours: weather.hours, at: Date.now(), place };
    state.selectedHour = null;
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
    store.write(`indoor-${state.room}`, { t: indoorT.value, rh: indoorRh.value, at });
  } else if (inputs.indoorT.value.trim() === '' && inputs.indoorRh.value.trim() === '') {
    state.indoor = null;
  }
  render();
}

// ---------- Room and focus ----------

// Values typed in this session, so that switching rooms back and forth loses nothing.
const visited = {};

function openRoom(room) {
  state.room = room;
  state.focus = oneOf(FOCUSES, store.read(`focus-${room}`));
  // Before there were rooms, the basement reading was stored as plain "indoor".
  const saved = store.read(`indoor-${room}`) ?? (room === 'basement' ? store.read('indoor') : null);
  const valid = [saved?.t, saved?.rh, saved?.at].every(Number.isFinite);
  const { indoorT, indoorRh, indoor } = visited[room] ?? {
    indoorT: valid ? String(saved.t) : '',
    indoorRh: valid ? String(saved.rh) : '',
    indoor: valid ? { at: saved.at, restored: true } : null,
  };
  inputs.indoorT.value = indoorT;
  inputs.indoorRh.value = indoorRh;
  state.indoor = indoor;
}

function switchRoom(room) {
  visited[state.room] = {
    indoorT: inputs.indoorT.value,
    indoorRh: inputs.indoorRh.value,
    indoor: state.indoor,
  };
  openRoom(room);
  store.write('room', room);
}

function switchFocus(focus) {
  state.focus = focus;
  store.write(`focus-${state.room}`, focus);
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

// Open for new users only: nobody who closed it once, or has a reading or place, needs it again.
const isKnownUser = ['how-to-closed', 'place', 'indoor', ...ROOMS.map((room) => `indoor-${room}`)]
  .some((key) => store.read(key) !== null);
$('how-to').open = !isKnownUser;
$('how-to').addEventListener('toggle', () => {
  if (!$('how-to').open) store.write('how-to-closed', true);
});

openRoom(state.room);

$('locate').addEventListener('click', useLocation);
$('load-last').addEventListener('click', () => loadWeather(state.place));
$('refresh').addEventListener('click', refresh);
$('forecast-refresh').addEventListener('click', refresh);
$('retry').addEventListener('click', () => state.retry());
$('open-search').addEventListener('click', () => showSearch($('search').hidden));
$('search').addEventListener('submit', search);
$('laundry').addEventListener('change', render);
$('covered').checked = store.read('covered') === true;
$('covered').addEventListener('change', () => {
  store.write('covered', $('covered').checked);
  render();
});

function onChoice(name, choose) {
  for (const button of document.querySelectorAll(`[data-${name}]`)) {
    button.addEventListener('click', () => {
      choose(button.dataset[name]);
      renderTexts();
      render();
    });
  }
}
onChoice('room', switchRoom);
onChoice('focus', switchFocus);
onChoice('language', (language) => {
  state.language = language;
  store.write('language', language);
});

// The whole height of the chart reacts, because a single bar is too thin for a finger.
for (const type of ['pointerdown', 'pointermove']) {
  $('bars').addEventListener(type, (event) => {
    if (type === 'pointermove' && event.pointerType !== 'mouse' && event.buttons === 0) return;
    const box = $('bars').getBoundingClientRect();
    const bars = [...$('bars').querySelectorAll('[data-at]')];
    const x = ((event.clientX - box.left) / box.width) * chartSize().width;
    const distance = (bar) => Math.abs(Number(bar.dataset.x) - x);
    const nearest = bars.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    if (state.selectedHour === Number(nearest.dataset.at)) return;
    state.selectedHour = Number(nearest.dataset.at);
    render();
  });
}

// Values grow old while the app stays open or sits in the background.
setInterval(render, 60_000);
wideScreen.addEventListener('change', render);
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
