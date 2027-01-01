// Drives the real page in a browser. Needs Playwright: node tests/browser.js [screenshot folder]
// Weather and place answers are simulated here in the format of the Open-Meteo documentation.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const shots = process.argv[2];
const root = new URL('../', import.meta.url);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// Served from /kellerluft/, as on GitHub Pages.
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname.replace(/^\/kellerluft\//, '') || 'index.html';
  try {
    const body = await readFile(new URL(path, root));
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'text/plain' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, resolve));
const address = `http://localhost:${server.address().port}/kellerluft/`;

const browser = await chromium.launch();
const NOW = new Date('2026-12-30T18:50:00Z');
// 48 hours from 19:00. Mildest and dampest at first, driest tomorrow from 13:00 to 16:00.
const hourly = (() => {
  const temps = [12, 12, 12, 11, 11, 11, 11, 11, 10, 10, 10, 10, 10, 10, 9, 8, 6, 5, 1, 0, 1, 6, 8, 9].flatMap((t, i, all) => (i === 23 ? [t, ...all] : t));
  return {
    time: temps.map((_, i) => new Date(Date.UTC(2026, 11, 30, 19 + i)).toISOString().slice(0, 16)),
    temperature_2m: temps,
    relative_humidity_2m: temps.map(() => 90),
    precipitation: temps.map(() => 0),
    precipitation_probability: temps.map(() => 5),
    wind_speed_10m: temps.map(() => 2),
  };
})();
const answer = (t, rh) => ({
  hourly,
  utc_offset_seconds: 3600,
  current: { time: '2026-12-30T19:45', interval: 900, temperature_2m: t, relative_humidity_2m: rh },
});

async function open(device, options = {}, prepare = async () => {}) {
  const context = await browser.newContext({ ...devices[device], locale: 'en-GB', timezoneId: 'Europe/Zurich', serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('console', (m) => /Content Security/.test(m.text()) && page.problems.push(m.text()));
  page.requests = [];
  await context.route('https://api.open-meteo.com/**', (route) => {
    page.requests.push(route.request().url());
    return route.fulfill({ json: answer(-1.5, 88), headers: { 'access-control-allow-origin': '*' } });
  });
  page.mapRequests = [];
  page.on('request', (r) => /openstreetmap/.test(r.url()) && page.mapRequests.push(r.url()));
  await page.clock.install({ time: NOW });
  await prepare(page, context);
  await page.goto(address);
  return { page, context };
}

const verdict = (page) => page.locator('#verdict').getAttribute('data-verdict');
const text = (page, id) => page.locator(id).innerText();
async function type(page, values) {
  for (const [id, value] of Object.entries(values)) await page.fill(`#${id}`, value);
}
const here = { permissions: ['geolocation'], geolocation: { latitude: 47.05017, longitude: 8.30934 } };
const failLocation = (code) => (page) =>
  page.addInitScript((c) => {
    navigator.geolocation.getCurrentPosition = (_, fail) => fail({ code: c });
  }, code);

const checks = {
  async 'location fills both fields with one tap, and nothing is asked on load'(device) {
    const { page, context } = await open(device, here, (p) =>
      p.addInitScript(() => {
        window.asked = 0;
        const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
        navigator.geolocation.getCurrentPosition = (...a) => (window.asked++, real(...a));
      }),
    );
    assert.equal(await page.evaluate('window.asked'), 0);
    assert.equal(page.requests.length, 0);
    await type(page, { indoorT: '16', indoorRh: '71' });
    await page.click('#locate');
    await page.waitForSelector('#verdict[data-verdict=open]');
    assert.equal(await page.inputValue('#outdoorT'), '-1.5');
    assert.equal(await page.inputValue('#outdoorRh'), '88');
    assert.match(page.requests[0], /latitude=47\.05&longitude=8\.309&/);
    assert.equal(await text(page, '#outdoor-source'), 'Open-Meteo, 19:45 · 47.050, 8.309');
    assert.equal(
      await page.getAttribute('#outdoor-source a', 'href'),
      'https://www.openstreetmap.org/?mlat=47.05&mlon=8.309#map=15/47.05/8.309',
    );
    await page.click('#details summary');
    assert.equal(await text(page, '#detail-source'), 'Open-Meteo, 19:45 · 47.050, 8.309');
    assert.deepEqual(page.mapRequests, []);
    assert.match(await text(page, '#tips'), /5 to 10 minutes/);

    await page.fill('#outdoorT', '3');
    assert.match(await text(page, '#outdoor-source'), /^entered by hand, 19:50$/);
    assert.ok(await page.isHidden('#outdoor-source a'));
    await page.reload();
    assert.equal(await text(page, '#load-last'), 'Load for 47.050, 8.309');
    await context.close();
  },

  async 'permission denied and no position still allow a verdict by hand'(device) {
    for (const [code, message] of [[1, /Location access is off/], [3, /was not found/]]) {
      const { page, context } = await open(device, {}, failLocation(code));
      await page.click('#locate');
      await page.waitForFunction(() => document.querySelector('#message p').textContent.length > 40);
      assert.match(await text(page, '#message p'), message);
      assert.ok(await page.isVisible('#retry'));
      assert.ok(await page.isVisible('#open-search'));
      await type(page, { outdoorT: '16', outdoorRh: '80', indoorT: '16', indoorRh: '71' });
      assert.equal(await verdict(page), 'closed');
      await context.close();
    }
  },

  async 'weather failure keeps typed values'(device) {
    const { page, context } = await open(device, here);
    await context.route('https://api.open-meteo.com/**', (r) => r.abort());
    await type(page, { outdoorT: '2,5', outdoorRh: '90', indoorT: '8', indoorRh: '85' });
    await page.click('#locate');
    await page.waitForSelector('#retry:visible');
    assert.match(await text(page, '#message p'), /could not be loaded/);
    assert.equal(await page.inputValue('#outdoorT'), '2,5');
    assert.equal(await verdict(page), 'open');
    await context.close();
  },

  async 'a late answer does not overwrite typed values'(device) {
    const { page, context } = await open(device, here);
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    await context.route('https://api.open-meteo.com/**', async (r) => {
      await gate;
      await r.fulfill({ json: answer(20, 50), headers: { 'access-control-allow-origin': '*' } });
    });
    const asked = page.waitForRequest(/api\.open-meteo/);
    await page.click('#locate');
    await asked;
    await page.fill('#outdoorT', '7');
    const done = page.waitForResponse(/api\.open-meteo/);
    release();
    await done;
    await page.evaluate(() => new Promise(requestAnimationFrame));
    assert.equal(await page.inputValue('#outdoorT'), '7');
    assert.match(await text(page, '#outdoor-source'), /entered by hand/);
    await context.close();
  },

  async 'old values are marked and can be refreshed'(device) {
    const { page, context } = await open(device, here);
    await type(page, { indoorT: '16', indoorRh: '71' });
    await page.click('#locate');
    await page.waitForSelector('#verdict[data-verdict=open]');
    assert.ok(await page.isHidden('#outdated'));
    await page.clock.runFor(57 * 60_000);
    assert.ok(await page.isVisible('#outdated'));
    assert.ok(await page.isVisible('#verdict-old'));
    const before = page.requests.length;
    await page.click('#refresh');
    await page.waitForFunction(() => document.querySelector('#message p').textContent === '');
    assert.equal(page.requests.length, before + 1);
    await context.close();
  },

  async 'place search, stored values and language switch'(device) {
    const { page, context } = await open(device);
    let results = { results: [{ name: 'Villach', admin1: 'Carinthia', country: 'Austria', latitude: 46.61028, longitude: 13.85583 }] };
    await context.route('https://geocoding-api.open-meteo.com/**', (r) =>
      r.fulfill({ json: results, headers: { 'access-control-allow-origin': '*' } }),
    );
    await type(page, { indoorT: '16', indoorRh: '71' });
    await page.click('#open-search');
    await page.fill('#place', 'Villach');
    await page.press('#place', 'Enter');
    await page.click('#places button');
    await page.waitForSelector('#verdict[data-verdict=open]');
    assert.match(await text(page, '#outdoor-source'), /· Villach$/);
    assert.match(await page.getAttribute('#outdoor-source a', 'href'), /mlat=46\.61&mlon=13\.856/);
    assert.match(await text(page, 'footer'), /© 2026 Tobias Schürer · MIT licence\s+Weather data/);
    results = {};
    await page.click('#open-search');
    await page.fill('#place', 'xyzxyz');
    await page.press('#place', 'Enter');
    await page.waitForFunction(() => /No place found/.test(document.querySelector('#message p').textContent));

    await page.clock.runFor(26 * 60 * 60_000);
    const count = page.requests.length;
    await page.reload();
    assert.equal(await page.inputValue('#indoorT'), '16');
    assert.match(await text(page, '#indoor-source'), /Saved reading from .*30 Dec 2026.*19:50/);
    assert.equal(await page.inputValue('#outdoorT'), '');
    assert.equal(await verdict(page), 'none');
    assert.equal(page.requests.length, count);
    assert.equal(await text(page, '#load-last'), 'Load for Villach');
    await page.click('[data-language=de]');
    assert.equal(await text(page, 'h1'), 'Soll ich das Kellerfenster öffnen?');
    await page.reload();
    assert.equal(await text(page, 'h1'), 'Soll ich das Kellerfenster öffnen?');
    await context.close();
  },

  async 'entry errors, minus key and tap targets'(device) {
    const { page, context } = await open(device);
    await type(page, { outdoorT: '60', outdoorRh: '0', indoorT: 'abc' });
    await page.locator('#indoorRh').focus();
    assert.equal(await text(page, '#outdoorT-error'), '−30 to 50 °C');
    assert.equal(await text(page, '#outdoorRh-error'), '1 to 100%');
    assert.equal(await text(page, '#indoorT-error'), 'Enter a number');
    assert.equal(await verdict(page), 'none');
    await page.fill('#outdoorT', '4');
    await page.locator('.sign').first().click();
    assert.equal(await page.inputValue('#outdoorT'), '-4');
    await context.setGeolocation(here.geolocation);
    await context.grantPermissions(['geolocation']);
    await page.click('#locate');
    await page.waitForSelector('#outdoor-source a:visible');
    const small = await page.$$eval('button, summary, .switch, .entry input, footer a', (els) =>
      els.filter((e) => e.offsetParent).map((e) => [e.textContent || e.id, e.getBoundingClientRect()])
        .filter(([, r]) => r.height < 44 || r.width < 44).map(([n, r]) => `${n} ${r.width}x${r.height}`));
    assert.deepEqual(small, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling');
    await context.close();
  },

  async 'opens offline after the first visit, without stored weather'(device) {
    const { page, context } = await open(device, { ...here, serviceWorkers: 'allow' });
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
      }
    });
    await page.click('#locate');
    await page.waitForFunction(() => document.querySelector('#outdoorT').value !== '');
    const cached = await page.evaluate(async () => {
      const keys = await caches.keys();
      return (await Promise.all(keys.map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat();
    });
    assert.ok(cached.length > 5 && cached.every((url) => !url.includes('open-meteo')));
    await context.unroute('https://api.open-meteo.com/**');
    await context.setOffline(true);
    await page.reload();
    assert.equal(await page.inputValue('#outdoorT'), '');
    await page.click('#locate');
    await page.waitForSelector('#retry:visible');
    await type(page, { outdoorT: '18', outdoorRh: '54', indoorT: '16', indoorRh: '71' });
    assert.equal(await verdict(page), 'open');
    await page.click('footer a[href="info.html"]');
    await page.waitForSelector('.limits');
    await context.close();
  },
};

checks['room and focus have their own readings and rules'] = async (device) => {
  // Stored by the version before there were rooms.
  const { page, context } = await open(device, {}, (p) =>
    p.addInitScript(() => {
      if (!localStorage.length) localStorage.setItem('kellerluft-indoor', JSON.stringify({ t: 16, rh: 71, at: 1.79e12 }));
    }),
  );
  assert.equal(await page.inputValue('#indoorT'), '16');
  await page.click('[data-room=apartment]');
  assert.equal(await page.inputValue('#indoorT'), '');
  assert.equal(await text(page, 'h1'), 'Should I open the window?');
  await type(page, { indoorT: '24', indoorRh: '50', outdoorT: '19', outdoorRh: '85' });
  assert.equal(await verdict(page), 'closed');
  await page.click('[data-focus=cooling]');
  assert.equal(await verdict(page), 'open');
  assert.equal(await text(page, '#verdict-second'), 'Airing adds some moisture, but the outdoor air is not muggy.');
  await page.click('[data-room=basement]');
  assert.equal(await page.inputValue('#indoorT'), '16');
  assert.equal(await page.getAttribute('[data-focus=drying]', 'aria-pressed'), 'true');
  await type(page, { indoorT: '24', indoorRh: '50' });
  await page.click('[data-focus=cooling]');
  assert.equal(await verdict(page), 'closed');
  assert.match(await text(page, '#verdict-second'), /cool the room but make it damper/);
  await page.click('[data-focus=drying]');
  await page.click('[data-room=apartment]');
  await page.reload();
  assert.equal(await page.inputValue('#indoorT'), '24');
  assert.equal(await page.getAttribute('[data-room=apartment]', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('[data-focus=cooling]', 'aria-pressed'), 'true');
  await context.close();
};

checks['best time from the forecast'] = async (device) => {
  const { page, context } = await open(device, here);
  assert.match(await text(page, '#best-status'), /Use your location/);
  await page.click('#locate');
  await page.waitForSelector('#forecast-source:visible');
  assert.match(await text(page, '#best-status'), /Type the indoor/);
  await type(page, { indoorT: '16', indoorRh: '71' });
  assert.equal(await text(page, '#best-day'), 'Otherwise tomorrow, 13:00–16:00');
  assert.ok(await page.isVisible('#best-short'));
  assert.equal(await page.locator('#bars .bar').count(), 24);
  assert.equal(await page.locator('#hours tr').count(), 24);
  assert.match(await text(page, '#forecast-source'), /Forecast loaded 19:50 for 47\.050, 8\.309/);
  const box = await page.locator('#bars').boundingBox();
  await page.locator('#bars').tap({ position: { x: box.width - 4, y: 60 } });
  assert.equal(await text(page, '#hour'), '18:00: 9.0 °C, 90%. Open the window.');
  // The forecast survives typing over the current values, and ages with its loading time.
  await page.fill('#outdoorT', '0');
  assert.equal(await text(page, '#best-day'), 'Otherwise tomorrow, 13:00–16:00');
  assert.ok(await page.isVisible('#best-now'));
  await page.fill('#outdoorT', '30');
  assert.equal(await text(page, '#best-day'), 'Best tomorrow, 13:00–16:00');
  await page.clock.runFor(61 * 60_000);
  assert.ok(await page.isVisible('#forecast-refresh'));
  assert.equal(await page.locator('#bars .bar').count(), 23);
  await type(page, { indoorT: '-20', indoorRh: '30' });
  assert.equal(await text(page, '#best-status'), 'No good time in the next 24 hours.');
  assert.deepEqual(page.problems, []);
  await context.close();
};

checks['a missing forecast does not block the verdict'] = async (device) => {
  const { page, context } = await open(device, here);
  await context.route('https://api.open-meteo.com/**', (r) =>
    r.fulfill({ json: { ...answer(-1.5, 88), hourly: undefined }, headers: { 'access-control-allow-origin': '*' } }),
  );
  await type(page, { indoorT: '16', indoorRh: '71' });
  await page.click('#locate');
  await page.waitForSelector('#verdict[data-verdict=open]');
  assert.match(await text(page, '#best-status'), /not available right now/);
  assert.ok(await page.isHidden('#chart'));
  await context.close();
};

checks['info page, both languages'] = async (device) => {
  const { page, context } = await open(device);
  await page.click('footer a[href="info.html"]');
  await page.waitForSelector('.limits');
  assert.equal(await text(page, 'h1'), 'How the app decides');
  await page.click('[data-language=de]');
  const content = await text(page, '#content');
  assert.match(content, /5 °C und 95% hat nach dem Erwärmen nur noch 49%/);
  assert.match(content, /12 °C und 95% hat nach dem Erwärmen aber noch 78%/);
  assert.doesNotMatch(content, /[{}]|undefined|NaN/);
  assert.equal(await page.locator('.sources a').count(), 11);
  const small = await page.$$eval('a, button', (els) => els.filter((e) => e.getBoundingClientRect().height < 44).length);
  assert.equal(small, 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling');
  await page.locator('.back').first().click();
  await page.waitForSelector('#outdoorT');
  assert.equal(await text(page, 'h1'), 'Soll ich das Kellerfenster öffnen?');
  assert.deepEqual(page.problems, []);
  await context.close();
};

checks['laundry: outside, indoors or tumble dryer'] = async (device) => {
  // 31 May, 9:50. Warm and dry, but rain from 11:00 to 13:00.
  const times = Array.from({ length: 48 }, (_, i) => new Date(Date.UTC(2026, 4, 31, 9 + i)).toISOString().slice(0, 16));
  const warm = {
    utc_offset_seconds: 7200,
    current: { time: '2026-05-31T09:45', temperature_2m: 20, relative_humidity_2m: 50 },
    hourly: {
      time: times,
      temperature_2m: times.map(() => 20),
      relative_humidity_2m: times.map(() => 50),
      precipitation: times.map((_, i) => (i === 3 || i === 4 ? 1 : 0)),
      precipitation_probability: times.map((_, i) => (i === 3 || i === 4 ? 80 : 5)),
      wind_speed_10m: times.map(() => 2),
    },
  };
  const { page, context } = await open(device, here, (p) => p.clock.install({ time: new Date('2026-05-31T07:50:00Z') }));
  await context.route('https://api.open-meteo.com/**', (r) =>
    r.fulfill({ json: warm, headers: { 'access-control-allow-origin': '*' } }));
  assert.ok(await page.isHidden('#laundry-card'));
  await page.check('#laundry');
  assert.equal(await text(page, '#laundry-where'), 'More values needed');
  assert.match(await text(page, '#laundry-reasons'), /use your location/);
  await page.click('#locate');
  await page.waitForFunction(() => /Not outside/.test(document.querySelector('#laundry-where').textContent));
  assert.match(await text(page, '#laundry-reasons'), /rain is possible from 11:00/);
  assert.equal(await text(page, '#laundry-next'), 'Good outside: today from 13:00, dry by about 17:00.');
  await type(page, { indoorT: '22', indoorRh: '60' });
  assert.equal(await text(page, '#laundry-where'), 'Dry it in the basement');
  await page.click('[data-room=apartment]');
  assert.ok(await page.isVisible('#laundry-card'));
  await type(page, { indoorT: '20', indoorRh: '72' });
  assert.equal(await text(page, '#laundry-where'), 'Use the tumble dryer');
  assert.match(await text(page, '#laundry-reasons'), /Apartment: already at 72%/);
  await page.check('#covered');
  assert.equal(await text(page, '#laundry-where'), 'Hang it outside. Dry by about 14:00.');
  assert.ok(await page.isHidden('#laundry-next'));
  await page.click('[data-language=de]');
  assert.equal(await text(page, '#laundry-where'), 'Draussen aufhängen. Trocken bis etwa 14:00.');
  const small = await page.$$eval('.switch', (els) => els.filter((e) => e.getBoundingClientRect().height < 44).length);
  assert.equal(small, 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling');
  await page.clock.runFor(61 * 60_000);
  assert.ok(await page.isVisible('#laundry-old'));
  await page.uncheck('#covered');
  if (shots && device === 'iPhone 15') {
    await page.locator('#laundry-card').screenshot({ path: `${shots}/laundry-phone.png` });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({ path: `${shots}/laundry-desktop.png`, fullPage: true });
  }
  await page.check('#covered');
  await page.reload();
  assert.ok(await page.isChecked('#covered'));
  assert.ok(await page.isHidden('#laundry-card'));
  assert.deepEqual(page.problems, []);
  await context.close();
};

checks['how-to: open for new users, then out of the way'] = async (device) => {
  const { page, context } = await open(device);
  const isOpen = () => page.evaluate(() => document.querySelector('#how-to').open);
  assert.ok(await isOpen());
  assert.equal(await page.locator('#how-to li').count(), 5);
  assert.match(await text(page, '#how-to'), /Tap “Use my location”[^]*Switch on “Laundry to dry”/);
  await page.click('[data-language=de]');
  assert.match(await text(page, '#how-to'), /«Mein Standort»[^]*«Wäsche zu trocknen»[^]*Startbildschirm/);
  assert.ok((await page.locator('#how-to summary').boundingBox()).height >= 44);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling');
  await page.reload();
  assert.ok(await isOpen(), 'still a new user');
  await type(page, { indoorT: '16', indoorRh: '71' });
  assert.ok(await isOpen(), 'does not close while in use');
  await page.reload();
  assert.equal(await isOpen(), false, 'closed once there is a reading');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.click('#how-to summary');
  await page.waitForFunction(() => localStorage.getItem('kellerluft-how-to-closed') === 'true');
  await page.reload();
  assert.equal(await isOpen(), false, 'stays closed');
  assert.deepEqual(page.problems, []);
  await context.close();
};

// Runs once, because it needs a computer screen instead of a phone.
const desktopCheck = async () => {
  const { page, context } = await open('Desktop Chrome', { ...here, viewport: { width: 1280, height: 800 } });
  await type(page, { indoorT: '16', indoorRh: '71' });
  await page.click('#locate');
  await page.waitForSelector('#chart:visible');
  const box = (selector) => page.locator(selector).boundingBox();
  const [outdoor, answer] = [await box('#outdoor-fields'), await box('#verdict')];
  assert.ok(answer.x > outdoor.x + outdoor.width, 'the answer is beside the input');
  assert.ok(answer.y + answer.height < 800, 'the answer is visible without scrolling');
  const chart = await box('#bars');
  await page.mouse.move(chart.x + chart.width - 4, chart.y + 60);
  assert.match(await text(page, '#hour'), /^18:00/);
  await page.setViewportSize({ width: 959, height: 800 });
  assert.ok((await box('#verdict')).y > (await box('#indoor-fields')).y, 'one column below the limit');
  // The chart is redrawn just after the resize. Fails by timeout if it never is.
  await page.waitForSelector('#bars[viewBox="0 0 336 132"]', { timeout: 5000 });
  for (const width of [960, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling');
  }
  assert.deepEqual(page.problems, []);
  await context.close();
};

let failed = 0;
await Promise.all(
  ['iPhone 15', 'Pixel 7'].map(async (device) => {
    for (const [name, check] of Object.entries(checks)) {
      try {
        await check(device);
        console.log(`ok   ${device}: ${name}`);
      } catch (error) {
        failed += 1;
        console.log(`FAIL ${device}: ${name}\n     ${error.message}`);
      }
    }
  }),
);

try {
  await desktopCheck();
  console.log('ok   Desktop: two columns');
} catch (error) {
  failed += 1;
  console.log(`FAIL Desktop: two columns\n     ${error.message}`);
}

if (shots) {
  const scenes = [
    ['open-light-de', 'light', 'de-CH', { outdoorT: '2', outdoorRh: '90', indoorT: '8', indoorRh: '85' }],
    ['closed-dark-en', 'dark', 'en-GB', { outdoorT: '16', outdoorRh: '80', indoorT: '16', indoorRh: '71' }],
    ['brief-light-en', 'light', 'en-GB', { outdoorT: '16', outdoorRh: '66', indoorT: '16', indoorRh: '71' }],
    ['forecast-dark-en', 'dark', 'en-GB', { indoorT: '10', indoorRh: '78' }],
    ['empty-light-de', 'light', 'de-CH', {}],
  ];
  for (const [name, colorScheme, locale, values] of scenes) {
    const { page, context } = await open('iPhone 15', { colorScheme, locale });
    // The empty scene shows what a new user sees.
    if (!name.startsWith('empty')) await page.click('#how-to summary');
    await type(page, values);
    if (/open|forecast/.test(name)) {
      await context.grantPermissions(['geolocation']);
      await context.setGeolocation(here.geolocation);
      await page.click('#locate');
      await page.waitForSelector('#outdoor-source a:visible');
    }
    if (name.startsWith('forecast')) await page.click('[data-focus=cooling]');
    await page.evaluate(() => document.activeElement.blur());
    if (name.startsWith('open')) await page.click('#details summary');
    await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
    assert.deepEqual(page.problems, []);
    await context.close();
  }
}

if (shots) {
  for (const [name, colorScheme, locale] of [['info-light-de', 'light', 'de-CH'], ['info-dark-en', 'dark', 'en-GB']]) {
    const { page, context } = await open('iPhone 15', { colorScheme, locale });
    await page.goto(`${address}info.html`);
    await page.waitForSelector('.limits');
    await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
    await context.close();
  }
}

if (shots) {
  for (const [name, colorScheme, locale] of [['desktop-light-de', 'light', 'de-CH'], ['desktop-dark-en', 'dark', 'en-GB']]) {
    const { page, context } = await open('Desktop Chrome', { ...here, colorScheme, locale, viewport: { width: 1280, height: 800 } });
    await type(page, { indoorT: '16', indoorRh: '71' });
    await page.click('#locate');
    await page.waitForSelector('#chart:visible');
    await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
    await page.goto(`${address}info.html`);
    await page.waitForSelector('.limits');
    await page.screenshot({ path: `${shots}/${name}-info.png`, fullPage: true });
    await context.close();
  }
}

await browser.close();
server.close();
process.exitCode = failed ? 1 : 0;
