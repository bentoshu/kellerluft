// Texts of the info page. [1] refers to SOURCES in this order, {name} to a value from rules.js.
// The sources were read in December 2026 and January 2027. Page numbers are those of the PDF file.

export const SOURCES = [
  { title: 'National Physical Laboratory (UK): Dew point and relative humidity', url: 'https://www.npl.co.uk/resources/q-a/dew-point-and-relative-humidity' },
  { title: 'Umweltbundesamt (DE): Schimmelleitfaden, 2024 (PDF, p. 25–26, 56–58, 78)', url: 'https://www.umweltbundesamt.de/system/files/medien/4031/publikationen/240513_uba_fb_schimmelleitfaden_0.pdf' },
  { title: 'Bundesamt für Energie (CH): Konditionierung von Kellerräumen in Wohngebäuden, 2020 (PDF, p. 1–5)', url: 'https://pubdb.bfe.admin.ch/de/publication/download/10366' },
  { title: 'Bundesamt für Gesundheit (CH): Vorsicht Schimmel (PDF, p. 5)', url: 'https://www.bag.admin.ch/dam/de/sd-web/wBJWq1KVfpS-/vorsicht-schimmel.pdf' },
  { title: 'Umweltbundesamt (DE): Wie lüfte ich richtig? Tipps und Tricks zur Schimmelvermeidung', url: 'https://www.umweltbundesamt.de/themen/gesundheit/umwelteinfluesse-auf-den-menschen/schimmel/richtig-lueften-schimmelbildung-vermeiden' },
  { title: 'Holzer, Stern (AIVC): Key findings of four years of research on Ventilative Cooling (PDF, p. 5–6)', url: 'https://www.aivc.org/sites/default/files/D1_S2C-01.pdf' },
  { title: 'IEA EBC Annex 62: Ventilative Cooling Design Guide, 2018 (PDF, p. 64, 104)', url: 'https://venticool.eu/wp-content/uploads/2016/11/VC-Design-Guide-EBC-Annex-62-March-2018.pdf' },
  { title: 'Verbraucherzentrale (DE): Wohnung kühlen: Was hilft gegen Hitze zu Hause?', url: 'https://www.verbraucherzentrale.de/wissen/energie/energetische-sanierung/wohnung-kuehlen-was-hilft-gegen-hitze-zu-hause-27952' },
  { title: 'Hochschule Luzern (CH): Interpretation (room temperature and humidity)', url: 'https://hslu-ige-laes.github.io/lcm/docs/modules/roomTempHum/interpretation' },
  { title: 'University of Maine: Storage Conditions, Fruits and Vegetables', url: 'https://extension.umaine.edu/publications/4135e/' },
  { title: 'Umweltbundesamt (DE): Wäschetrockner: Bei Kauf und Nutzung auf Energieeffizienz achten', url: 'https://www.umweltbundesamt.de/umwelttipps-fuer-den-alltag/waeschetrockner-bei-kauf-nutzung-auf' },
];

const FORMULA = 'g/m³ = 216.7 · RH/100 · 6.112 · e^(17.62 · T / (243.12 + T)) / (273.15 + T)';

export const INFO = {
  en: {
    title: 'How the app decides',
    language: 'Language',
    back: '← Back to the app',
    sections: [
      {
        heading: 'Can cool, humid air dry a room?',
        paragraphs: [
          'Yes, if it holds less water than the air in the room. Cold air can hold only little water. When it warms up inside, its relative humidity drops and it takes up moisture, even when it rains [2].',
          'Example for a room at 15 °C and 70%: outdoor air at 5 °C and 95% has only {goodRh}% once it is warmed up. It dries the room.',
          'But outdoor air at 12 °C and 95% still has {badRh}% after warming. It makes the same room damper.',
        ],
      },
      {
        heading: 'Calculation',
        paragraphs: [
          'The app therefore compares grams of water per m³ of air, not relative humidity. It first converts the outdoor air to room temperature, because air expands when it warms up.',
          'A Swiss study simulated basements in Zurich, Davos and Locarno. A fan that runs only when the outdoor air holds less water avoided the risk of mildew. A window left tilted all the time did not [3].',
          'The formula for water vapour is accurate to 0.6% between −45 and 60 °C [1]:',
        ],
        formula: FORMULA,
      },
      {
        heading: 'Limits for drying',
        limits: [
          { limit: '{open} g/m³ or more', meaning: 'Outdoor air is clearly drier: open.', basis: 'Our choice: usually more than the measuring error.' },
          { limit: '{brief} to {open} g/m³', meaning: 'A little drier: air briefly.', basis: 'Our choice.' },
          { limit: '{closed} to {brief} g/m³', meaning: 'Neutral.', basis: 'Our choice: typical hygrometers are off by about this much.' },
          { limit: 'Below {shortAiring} °C outside', meaning: 'Air for 5 to 10 minutes only.', basis: 'About 5 minutes per room in the cold season [5]. The {shortAiring} °C are our choice.' },
        ],
      },
      {
        heading: 'Limits for cooling',
        limits: [
          { limit: '{coolOpen} °C colder or more', meaning: 'Open.', basis: 'Recommended threshold for cooling by airing [6]. One guide uses {coolOpen} °C at night, but 3 °C in a planning tool [7].' },
          { limit: '{coolBrief} to {coolOpen} °C colder', meaning: 'Cools a little.', basis: 'Our choice.' },
          { limit: '{coolClosed} °C warmer or more', meaning: 'Keep closed.', basis: 'Our choice. Advice is to close the windows when it gets warmer outside [8].' },
          { limit: 'Several hours', meaning: 'Air between evening and early morning, so that the walls cool down too.', basis: 'Source [8].' },
          { limit: 'Basement', meaning: 'Stays closed when airing adds {brief} g/m³ or more.', basis: 'Warm, humid air gets damper on cool basement walls [2, 4]. The {brief} g/m³ are our choice.' },
          { limit: 'Apartment, from {muggy} g of water per kg of air', meaning: 'Warning: the outdoor air is muggy.', basis: 'Comfort limit [9], calculated for sea level.' },
        ],
      },
      {
        heading: 'Mildew and stored food',
        limits: [
          { limit: '40 to 60%', meaning: 'Good humidity for living spaces.', basis: 'Source [5].' },
          { limit: 'From {mildew}% in the room', meaning: 'The risk of mildew rises.', basis: 'Mildew can grow from 70% directly on a surface, and many kinds from 80% [2]. At {mildew}% in the room, a wall that is 2 °C colder already has {wall}%.' },
          { limit: 'Below {coldRoom} °C in the room', meaning: 'Dries slowly.', basis: 'The {coldRoom} °C are our choice. In the Swiss study, heating alone did not prevent mildew, but a dehumidifier did [3].' },
          { limit: 'Below {frost} °C outside', meaning: 'Protect stored food from frost.', basis: 'Potatoes freeze at −0.6 °C [10].' },
        ],
        paragraphs: [
          'Dry and good for food do not always go together. Potatoes and apples keep best at 90 to 95% humidity, onions at 65 to 70% [10]. If the basement is dry, keep potatoes and apples in crates or bags with holes (our tip, no source).',
        ],
      },
      {
        heading: 'Drying laundry',
        paragraphs: [
          'The app checks outside first, then the chosen room, then the tumble dryer. This follows the advice to dry outside or in a well-aired room if possible [11].',
          'Outside, it estimates the drying time from temperature, humidity and wind. It ignores the sun, so on a sunny day laundry is often dry earlier.',
        ],
        limits: [
          { limit: 'About {usualHours} hours', meaning: 'Drying time at {usualT} °C, {usualRh}% and light wind.', basis: 'Our choice: we found no measured drying times.' },
          { limit: '{longest} hours, until {evening}:00', meaning: 'Longest drying time outside.', basis: 'Our choice.' },
          { limit: 'From {rainProbability}% or {rain} mm', meaning: 'Rain rules out a place without cover.', basis: 'Our choice, for every hour until the laundry is dry.' },
          { limit: 'From {mildew}% in the room', meaning: 'Too damp for laundry.', basis: 'Spun laundry releases 50 to 200 g of water per hour and should not dry in humid rooms in the cold season [2]. The {mildew}% are the mildew limit above.' },
          { limit: 'Airing removes less than {brief} g/m³', meaning: 'The moisture would stay in the room.', basis: 'Our choice.' },
          { limit: '5 to 10 minutes', meaning: 'Air this long several times while laundry dries indoors.', basis: 'Source [11]. “Several times” is our choice.' },
        ],
      },
      {
        heading: 'What the app cannot know',
        points: [
          'How cold your walls are. Moisture can settle on a cold wall even when the room values look fine.',
          'How accurate your hygrometer is. Errors of 0.5 °C and 2 to 3% per device add up to about 0.5 to 0.8 g/m³.',
          'The weather at your house. The outdoor values come from a weather model.',
          'Where moisture comes from. Airing does not help against wet walls or a leak.',
        ],
      },
    ],
    sources: {
      heading: 'Sources',
      note: 'Read in December 2026 and January 2027. “Our choice” means: no source gives an exact number.',
    },
  },
  de: {
    title: 'So entscheidet die App',
    language: 'Sprache',
    back: '← Zurück zur App',
    sections: [
      {
        heading: 'Kann kühle, feuchte Luft einen Raum trocknen?',
        paragraphs: [
          'Ja, wenn sie weniger Wasser enthält als die Luft im Raum. Kalte Luft kann nur wenig Wasser aufnehmen. Erwärmt sie sich drinnen, sinkt ihre relative Feuchtigkeit und sie nimmt Wasser auf, sogar bei Regen [2].',
          'Beispiel für einen Raum mit 15 °C und 70%: Aussenluft mit 5 °C und 95% hat nach dem Erwärmen nur noch {goodRh}%. Sie trocknet den Raum.',
          'Aussenluft mit 12 °C und 95% hat nach dem Erwärmen aber noch {badRh}%. Sie macht denselben Raum feuchter.',
        ],
      },
      {
        heading: 'Berechnung',
        paragraphs: [
          'Die App vergleicht deshalb Gramm Wasser pro m³ Luft, nicht die relative Feuchtigkeit. Die Aussenluft rechnet sie zuerst auf Raumtemperatur um, weil sich Luft beim Erwärmen ausdehnt.',
          'Eine Schweizer Studie hat Keller in Zürich, Davos und Locarno simuliert. Ein Ventilator, der nur läuft, wenn die Aussenluft weniger Wasser enthält, vermied das Schimmelrisiko. Ein dauernd gekipptes Fenster nicht [3].',
          'Die Formel für den Wasserdampf ist zwischen −45 und 60 °C auf 0.6% genau [1] (RH = relative Feuchtigkeit):',
        ],
        formula: FORMULA,
      },
      {
        heading: 'Grenzwerte zum Trocknen',
        limits: [
          { limit: 'Ab {open} g/m³', meaning: 'Aussenluft ist deutlich trockener: öffnen.', basis: 'Eigene Wahl: meist mehr als der Messfehler.' },
          { limit: '{brief} bis {open} g/m³', meaning: 'Etwas trockener: kurz lüften.', basis: 'Eigene Wahl.' },
          { limit: '{closed} bis {brief} g/m³', meaning: 'Neutral.', basis: 'Eigene Wahl: Um etwa so viel liegen übliche Hygrometer daneben.' },
          { limit: 'Unter {shortAiring} °C draussen', meaning: 'Nur 5 bis 10 Minuten lüften.', basis: 'Etwa 5 Minuten pro Raum in der kalten Jahreszeit [5]. Die {shortAiring} °C sind eigene Wahl.' },
        ],
      },
      {
        heading: 'Grenzwerte zum Kühlen',
        limits: [
          { limit: 'Ab {coolOpen} °C kälter', meaning: 'Öffnen.', basis: 'Empfohlene Schwelle für das Kühlen durch Lüften [6]. Ein Leitfaden nennt {coolOpen} °C für die Nacht, aber 3 °C in einem Planungswerkzeug [7].' },
          { limit: '{coolBrief} bis {coolOpen} °C kälter', meaning: 'Kühlt ein wenig.', basis: 'Eigene Wahl.' },
          { limit: 'Ab {coolClosed} °C wärmer', meaning: 'Geschlossen halten.', basis: 'Eigene Wahl. Empfohlen wird, die Fenster zu schliessen, wenn es draussen wärmer wird [8].' },
          { limit: 'Mehrere Stunden', meaning: 'Zwischen Abend und frühem Morgen lüften, damit auch die Wände abkühlen.', basis: 'Quelle [8].' },
          { limit: 'Keller', meaning: 'Bleibt zu, wenn Lüften {brief} g/m³ oder mehr hereinbringt.', basis: 'Warme, feuchte Luft wird an kühlen Kellerwänden noch feuchter [2, 4]. Die {brief} g/m³ sind eigene Wahl.' },
          { limit: 'Wohnung, ab {muggy} g Wasser pro kg Luft', meaning: 'Warnung: Die Aussenluft ist schwül.', basis: 'Behaglichkeitsgrenze [9], gerechnet für Meereshöhe.' },
        ],
      },
      {
        heading: 'Schimmel und Lebensmittel',
        limits: [
          { limit: '40 bis 60%', meaning: 'Gute Feuchtigkeit für Wohnräume.', basis: 'Quelle [5].' },
          { limit: 'Ab {mildew}% im Raum', meaning: 'Das Schimmelrisiko steigt.', basis: 'Schimmel kann ab 70% direkt an einer Oberfläche wachsen, viele Arten ab 80% [2]. Bei {mildew}% im Raum hat eine 2 °C kältere Wand schon {wall}%.' },
          { limit: 'Unter {coldRoom} °C im Raum', meaning: 'Trocknet langsam.', basis: 'Die {coldRoom} °C sind eigene Wahl. In der Schweizer Studie verhinderte Heizen allein den Schimmel nicht, ein Entfeuchter schon [3].' },
          { limit: 'Unter {frost} °C draussen', meaning: 'Gelagerte Lebensmittel vor Frost schützen.', basis: 'Kartoffeln gefrieren bei −0.6 °C [10].' },
        ],
        paragraphs: [
          'Trocken und gut für Lebensmittel passt nicht immer zusammen. Kartoffeln und Äpfel halten am besten bei 90 bis 95% Feuchtigkeit, Zwiebeln bei 65 bis 70% [10]. Ist der Keller trocken, lagere Kartoffeln und Äpfel in Kisten oder gelochten Säcken (eigener Tipp, ohne Quelle).',
        ],
      },
      {
        heading: 'Wäsche trocknen',
        paragraphs: [
          'Die App prüft zuerst draussen, dann den gewählten Raum, dann den Tumbler. Das folgt dem Rat, Wäsche möglichst draussen oder in einem gut belüfteten Raum zu trocknen [11].',
          'Draussen schätzt sie die Trocknungszeit aus Temperatur, Feuchtigkeit und Wind. Die Sonne zählt nicht mit, an sonnigen Tagen ist die Wäsche also oft früher trocken.',
        ],
        limits: [
          { limit: 'Etwa {usualHours} Stunden', meaning: 'Trocknungszeit bei {usualT} °C, {usualRh}% und leichtem Wind.', basis: 'Eigene Wahl: Wir haben keine gemessenen Trocknungszeiten gefunden.' },
          { limit: '{longest} Stunden, bis {evening}:00', meaning: 'Längste Trocknungszeit draussen.', basis: 'Eigene Wahl.' },
          { limit: 'Ab {rainProbability}% oder {rain} mm', meaning: 'Regen schliesst einen Platz ohne Dach aus.', basis: 'Eigene Wahl, für jede Stunde, bis die Wäsche trocken ist.' },
          { limit: 'Ab {mildew}% im Raum', meaning: 'Zu feucht für Wäsche.', basis: 'Geschleuderte Wäsche gibt 50 bis 200 g Wasser pro Stunde ab und soll in der kalten Jahreszeit nicht in feuchten Räumen trocknen [2]. Die {mildew}% sind die Schimmelgrenze oben.' },
          { limit: 'Lüften entfernt weniger als {brief} g/m³', meaning: 'Die Feuchtigkeit bliebe im Raum.', basis: 'Eigene Wahl.' },
          { limit: '5 bis 10 Minuten', meaning: 'So lange mehrmals lüften, während Wäsche drinnen trocknet.', basis: 'Quelle [11]. «Mehrmals» ist eigene Wahl.' },
        ],
      },
      {
        heading: 'Was die App nicht wissen kann',
        points: [
          'Wie kalt deine Wände sind. An einer kalten Wand kann sich Feuchtigkeit niederschlagen, auch wenn die Werte im Raum gut aussehen.',
          'Wie genau dein Hygrometer ist. Fehler von 0.5 °C und 2 bis 3% pro Gerät ergeben zusammen etwa 0.5 bis 0.8 g/m³.',
          'Das Wetter bei dir am Haus. Die Aussenwerte stammen aus einem Wettermodell.',
          'Woher die Feuchtigkeit kommt. Gegen nasse Wände oder ein Leck hilft Lüften nicht.',
        ],
      },
    ],
    sources: {
      heading: 'Quellen',
      note: 'Gelesen im Dezember 2026 und Januar 2027. «Eigene Wahl» heisst: Keine Quelle nennt eine genaue Zahl.',
    },
  },
};
