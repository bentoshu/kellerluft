# Kellerluft

A phone web app that answers one question: should I open the basement window right now?

You type the basement temperature and humidity. The app loads the outdoor values for your location from [Open-Meteo](https://open-meteo.com/) and compares how much water the air holds on each side (g/m³). It works in English and German, and offline with typed values.

**App:** https://bentoshu.github.io/kellerluft/

## Privacy

No account, analytics or own server. Coordinates (rounded to about 100 m) and place searches go to Open-Meteo only. Tapping the shown location opens it in OpenStreetMap, which then receives the coordinates too. The last basement reading, place and language are stored on the phone.

## Files

- `js/rules.js`: calculation, limits and tips
- `js/weather.js`: location, weather and place search
- `js/i18n.js`: all texts
- `js/app.js`: the screen
- `sw.js`: offline use. After changing a file, run `npm test`; it prints the new `VERSION` to enter there.

## Test

```
npm test                 # calculation, weather answers, texts
npm run test:browser     # the screen, needs Playwright
python3 -m http.server   # try it at http://localhost:8000
```

## Licence

© 2026 Tobias Schürer. The app and its code are under the [MIT licence](LICENSE).

The weather data is not part of that licence: weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). The free service is for non-commercial use.
