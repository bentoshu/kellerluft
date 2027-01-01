# Kellerluft

A phone web app that answers one question: should I open the window now, and if not, when?

You choose the room (basement or apartment) and the focus (drying or cooling), then type the indoor temperature and humidity. The app loads the outdoor values for your location from [Open-Meteo](https://open-meteo.com/) and compares how much water the air holds on each side (g/m³) and how warm it is. It also finds the best airing time in the next 24 hours. In the basement, protection from mildew always wins over cooling. With laundry to dry, it says whether to hang it outside, in the room or to use the tumble dryer, from rain, wind and humidity. It works in English and German, and offline with typed values.

**App:** https://bentoshu.github.io/kellerluft/

## Privacy

No account, analytics or own server. Coordinates (rounded to about 100 m) and place searches go to Open-Meteo only. Tapping the shown location opens it in OpenStreetMap, which then receives the coordinates too. The last reading per room, the chosen room and focus, whether the place for laundry is covered, whether the how-to was closed, place and language are stored on the phone.

## Files

- `js/rules.js`: calculation, limits and tips
- `js/forecast.js`: best airing time
- `js/laundry.js`: where to dry laundry
- `info.html`, `js/info.js`, `js/info-texts.js`: how the app decides, limits and sources
- `js/chart.js`: the 24-hour chart
- `js/weather.js`: location, weather and place search
- `js/i18n.js`: all texts
- `js/app.js`: the screen
- `js/store.js`: values remembered on the phone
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
