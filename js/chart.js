// Bar chart of the coming hours: above the line airing helps the focus, below it hurts.

// Drawn close to its real size, so that the labels stay readable on phones and don't balloon on desktops.
export const NARROW = { width: 336, height: 132 };
export const WIDE = { width: 608, height: 220 };

const LEFT = 26;
const TOP = 12;
const GAP = 2;

function shape(name, attributes, text) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  if (text !== undefined) element.textContent = text;
  return element;
}

/** A bar with rounded corners at its value end and a straight edge on the zero line. */
function barPath(x, width, zero, end) {
  const height = Math.abs(end - zero);
  const r = Math.min(3, height, width / 2);
  const s = end < zero ? -1 : 1;
  return `M${x} ${zero}V${end - s * r}Q${x} ${end} ${x + r} ${end}H${x + width - r}Q${x + width} ${end} ${x + width} ${end - s * r}V${zero}Z`;
}

let drawn = '';

export function drawChart(svg, { judged, periods, selected, formatHour, size }) {
  const { width: WIDTH, height } = size;
  const BOTTOM = height - 20;
  const signature = JSON.stringify([
    WIDTH,
    judged.map((h) => [h.at, h.effect, h.verdict]),
    periods.map((p) => [p.start, p.end]),
    selected?.at,
    formatHour(judged[0].at),
  ]);
  if (signature === drawn) return;
  drawn = signature;
  svg.setAttribute('viewBox', `0 0 ${WIDTH} ${height}`);

  const effects = judged.map((hour) => hour.effect);
  // At least ±1, so that tiny differences don't look dramatic.
  const max = Math.max(1, ...effects);
  const min = Math.min(0, ...effects);
  const y = (value) => TOP + ((max - value) / (max - min)) * (BOTTOM - TOP);
  const step = (WIDTH - LEFT) / judged.length;
  const width = Math.min(24, step - GAP);
  const x = (i) => LEFT + i * step;
  const zero = y(0);
  const label = (value) => (Math.abs(value) < 10 ? value.toFixed(1) : value.toFixed(0)).replace('-', '−');
  const parts = [];

  for (const { start, end } of periods) {
    const inside = judged.flatMap((hour, i) => (hour.at >= start && hour.at < end ? [i] : []));
    parts.push(
      shape('rect', {
        class: 'best',
        x: x(inside[0]) - GAP / 2,
        y: TOP - 8,
        width: inside.length * step,
        height: BOTTOM - TOP + 12,
        rx: 4,
      }),
    );
  }

  parts.push(shape('line', { class: 'grid', x1: LEFT, x2: WIDTH, y1: y(max), y2: y(max) }));
  parts.push(shape('text', { x: LEFT - 5, y: y(max) + 4, 'text-anchor': 'end' }, label(max)));
  if (BOTTOM - zero > 14) {
    parts.push(shape('line', { class: 'grid', x1: LEFT, x2: WIDTH, y1: BOTTOM, y2: BOTTOM }));
    parts.push(shape('text', { x: LEFT - 5, y: BOTTOM + 4, 'text-anchor': 'end' }, label(min)));
  }
  if (zero - y(max) > 14) {
    parts.push(shape('text', { x: LEFT - 5, y: zero + 4, 'text-anchor': 'end' }, '0'));
  }

  judged.forEach((hour, i) => {
    // Even a zero gets a visible sliver.
    const end = Math.abs(y(hour.effect) - zero) < 2 ? zero + (hour.effect < 0 ? 2 : -2) : y(hour.effect);
    const classes = ['bar', hour.verdict, hour === selected ? 'selected' : ''].join(' ').trim();
    parts.push(
      shape('path', {
        class: classes,
        d: barPath(x(i), width, zero, end),
        'data-at': hour.at,
        'data-x': x(i) + width / 2,
      }),
    );
    if (new Date(hour.at).getHours() % 6 === 0) {
      const edge = i > judged.length - 2 ? 'end' : 'middle';
      parts.push(
        shape('text', { x: edge === 'end' ? WIDTH : x(i) + width / 2, y: height - 3, 'text-anchor': edge }, formatHour(hour.at)),
      );
    }
  });
  parts.push(shape('line', { class: 'zero', x1: LEFT, x2: WIDTH, y1: zero, y2: zero }));
  svg.replaceChildren(...parts);
}
