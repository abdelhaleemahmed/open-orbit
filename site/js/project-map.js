// The project page's contribution map: one lane, every contribution sent to this project on it.
// Its own file because it is the project page's only drawing. Its shape is craft-watch's version map
// (site/app-page.js drawMap: one straight lane in the app's colour, labels kept 70 px apart, the time
// labels under it), Copyright (c) 2026 Overprivileged, MIT License: see LICENSES/craft-watch-MIT.txt.
// What changed: the marks are contributions (the same marks as the landing map), and the time axis is
// collapsed days - one equal column per day on which something happened, with the real date above it.
import { svgEl as el } from './dom.js';
import { LIGHT } from './sky-map.js';
import { isChange, ref } from './items.js';
import { dayScale } from './time-scales.js';

const MONO = 'JetBrains Mono, ui-monospace, monospace';
const X0 = 60;
const X1 = 1140;
const Y = 160;
const DAY = 24 * 3600e3;
const fmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const yearFmt = new Intl.DateTimeFormat(undefined, { year: 'numeric' });

function arc(x1, x2, lift) {
  const dx = (x2 - x1) / 4;
  return `M${x1.toFixed(1)},${Y} C${(x1 + dx).toFixed(1)},${Y - lift} ${(x2 - dx).toFixed(1)},${Y - lift} ${x2.toFixed(1)},${Y}`;
}

export function drawProjectMap(svg, items, colour, end) {
  const scale = dayScale(items, end, X0, X1 - 30);
  svg.replaceChildren();
  svg.append(el('line', { x1: X0, y1: Y, x2: X1, y2: Y, stroke: colour, 'stroke-width': 3, 'stroke-opacity': 0.7, 'stroke-linecap': 'round' }));

  // Columns: a faint line at each day, its date above where there is room, the days skipped below.
  let last = -Infinity;
  scale.days.forEach((d, k) => {
    const x = X0 + k * scale.w;
    const gap = k ? Math.round((d - scale.days[k - 1]) / DAY) - 1 : 0;
    svg.append(el('line', { x1: x, y1: 70, x2: x, y2: 236, stroke: '#FFFFFF', 'stroke-opacity': gap ? 0.14 : 0.06, 'stroke-dasharray': gap ? '6 4' : '2 6' }));
    if (x - last >= 70) {
      const year = k === 0 || yearFmt.format(d) !== yearFmt.format(scale.days[k - 1]) ? ` ${yearFmt.format(d)}` : '';
      svg.append(el('text', { x: x + 3, y: 60, fill: '#C9D1DC', 'font-size': 12, 'font-weight': 600, 'font-family': MONO }, fmt.format(d) + year));
      last = x;
    }
    if (gap > 0 && scale.w >= 50) {
      svg.append(el('text', { x, y: 262, 'text-anchor': 'middle', fill: '#6B7585', 'font-size': 11, 'font-family': MONO }, `${gap} d skipped`));
    }
  });
  svg.append(el('text', { x: X1, y: 60, 'text-anchor': 'end', fill: '#6B7585', 'font-size': 12, 'font-weight': 600 }, 'now'));

  // Contributions sent on the same day share its column evenly, in the order they were sent, so each
  // one shows (twelve pull requests sent within minutes would otherwise be one dot); still in their day.
  const sorted = [...items].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const byDay = new Map();
  for (const i of sorted) {
    const k = Math.min(scale.days.length - 1, Math.floor((scale.x(Date.parse(i.created_at)) - X0) / scale.w));
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(i);
  }
  const sentX = new Map();
  for (const [k, list] of byDay) list.forEach((i, r) => sentX.set(i.id, X0 + (k + (r + 0.5) / list.length * 0.8) * scale.w));

  // Each contribution: sent, then merged (an arc landing on a white ring), closed (fading below) or still open.
  sorted.forEach((item, k) => {
    const from = sentX.get(item.id);
    const endIso = item.merged_at ?? item.closed_at;
    const to = endIso ? Math.max(from, scale.x(Date.parse(endIso))) : X1;
    const lift = (k % 2 ? 46 : 34);
    const g = el('g', { class: 'mark', 'data-id': item.id });
    g.append(el('title', {}, `${item.title} · ${ref(item)} · ${item.state}`));
    if (to - from >= 8) {
      const closed = item.state === 'closed';
      g.append(el('path', { d: arc(from, to, closed ? -lift : lift), fill: 'none', stroke: colour, 'stroke-width': 1.4,
        'stroke-opacity': item.state === 'open' ? 0.45 : closed ? 0.5 : 0.9, 'stroke-dasharray': '1.5 4', 'stroke-linecap': 'round' }));
    }
    g.append(el('circle', { cx: from, cy: Y, r: 4.5, fill: isChange(item) ? colour : '#FFFFFF', stroke: colour, 'stroke-width': 1.5 }));
    if (item.state === 'merged') {
      g.append(el('circle', { cx: to, cy: Y, r: 9, fill: 'none', stroke: '#FFFFFF', 'stroke-opacity': 0.45 }),
        el('circle', { cx: to, cy: Y, r: 4, fill: '#FFFFFF' }));
    }
    if (item.state === 'open' && item.waiting_on === 'author') {
      g.append(el('circle', { cx: from, cy: Y, r: 11, fill: 'none', stroke: LIGHT.red, 'stroke-width': 3 }),
        el('text', { x: from, y: Y + 34, 'text-anchor': 'middle', fill: '#FCA5A5', 'font-size': 12, 'font-weight': 700 }, `waiting on me · #${item.number}`));
    }
    svg.append(g);
  });
  return scale;
}
