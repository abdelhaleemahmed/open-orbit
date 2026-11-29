// The journey page's drawings below the hero: sent-and-merged bars per active day, one timeline row per
// contribution, and the day view. Their shapes are craft-watch's (site/journey.js renderSpeed, renderLanes,
// renderDayList), Copyright (c) 2026 Overprivileged, MIT License: see LICENSES/craft-watch-MIT.txt.
// Its own file because these three share one idea - time as collapsed days: every day on which something
// happened is one equal column, empty days are left out, and the dates written above are the real ones.
import { svgEl as el } from './dom.js';
import { dayScale } from './time-scales.js';

const MONO = 'JetBrains Mono, ui-monospace, monospace';
const DAY = 24 * 3600e3;
const ROW_H = 22;
export const ROWS_MAX = 40;
const X0 = 380;
const X1 = 1180;
const CHECK = { SUCCESS: '#22C55E', FAILURE: '#EF4444', ERROR: '#EF4444', PENDING: '#FDE68A', EXPECTED: '#FDE68A' };
const shortDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
const dayFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const t = (iso) => (iso ? Date.parse(iso) : null);
const ref = (i) => (i.kind === 'commit' ? i.number : `#${i.number}`);  // a commit's short hash has no '#'

// What a contribution was at time `at`: not sent yet (null), open, merged or closed.
export function stateAt(i, at) {
  if (t(i.created_at) > at) return null;
  if (i.merged_at && t(i.merged_at) <= at) return 'merged';
  if (i.closed_at && t(i.closed_at) <= at) return 'closed';
  return 'open';
}

export const eventsOf = (i) => [['sent', i.created_at], ['merged', i.merged_at], ['closed', i.state === 'closed' ? i.closed_at : null]]
  .filter(([, iso]) => iso).map(([what, iso]) => ({ what, t: Date.parse(iso), item: i }));

// words: what the two bars are called ({ sent, merged }), so the owner's projects can say commits and releases.
export function drawSpeed(svg, items, asOf, words = { sent: 'sent', merged: 'merged' }) {
  svg.replaceChildren();
  const events = items.flatMap(eventsOf).filter((e) => e.t <= asOf);
  if (!events.length) return;
  const scale = dayScale(events.map((e) => ({ created_at: new Date(e.t).toISOString() })), asOf, X0, X1);
  const slot = scale.w;
  let last = -Infinity;
  const max = Math.max(1, ...scale.days.map((d) => Math.max(...['sent', 'merged'].map((w) => events.filter((e) => e.what === w && e.t >= d && e.t < d + DAY).length))));
  scale.days.forEach((d, k) => {
    const x = X0 + k * slot;
    ['sent', 'merged'].forEach((what, j) => {
      const n = events.filter((e) => e.what === what && e.t >= d && e.t < d + DAY).length;
      const h = (n / max) * 70;
      const bx = x + slot * (0.12 + j * 0.38);
      svg.append(el('rect', { x: bx, y: 90 - h, width: slot * 0.34, height: h, rx: 2, fill: what === 'sent' ? '#E8ECF2' : '#22C55E', 'fill-opacity': n ? 0.7 : 0.12 }));
      if (n && slot >= 26) svg.append(el('text', { x: bx + slot * 0.17, y: 84 - h, 'text-anchor': 'middle', fill: '#C9D1DC', 'font-size': 11, 'font-family': MONO }, String(n)));
    });
    if (x - last >= 64) { svg.append(el('text', { x, y: 110, fill: '#9AA4B2', 'font-size': 12 }, shortDay.format(d))); last = x; }
  });
  svg.append(el('line', { x1: X0, y1: 90, x2: X1, y2: 90, stroke: 'rgba(255,255,255,0.15)' }),
    el('text', { x: 40, y: 44, fill: '#E8ECF2', 'font-size': 13 }, `▮ ${words.sent}`), el('text', { x: 40, y: 64, fill: '#22C55E', 'font-size': 13 }, `▮ ${words.merged}`),
    el('text', { x: 40, y: 84, fill: '#9AA4B2', 'font-size': 12 }, `${scale.days.length} active days`));
}

// One row per contribution; `onPick(item)` when a row is chosen (click, Enter or Space). `releases`
// ({ t, label, colour }) are drawn as stars on a row of their own, as craft-watch draws them.
export function drawLanes(svg, rows, asOf, currentId, onPick, releases = []) {
  svg.replaceChildren();
  const top = 64;
  const height = top + rows.length * ROW_H + 24;
  svg.setAttribute('viewBox', `0 0 1200 ${Math.max(height, 120)}`);
  if (!rows.length) return;
  const moments = [...rows.flatMap(eventsOf).map((e) => e.t), ...releases.map((r) => r.t)].filter((x) => x <= asOf);
  const scale = dayScale(moments.map((x) => ({ created_at: new Date(x).toISOString() })), asOf, X0, X1 - 24);
  let last = -Infinity;
  scale.days.forEach((d, k) => {
    const x = X0 + k * scale.w;
    const gap = k ? Math.round((d - scale.days[k - 1]) / DAY) - 1 : 0;
    svg.append(el('line', { x1: x, y1: 40, x2: x, y2: height - 8, stroke: 'rgba(255,255,255,0.06)', 'stroke-dasharray': gap ? '6 4' : '2 6' }));
    if (x - last >= 60) { svg.append(el('text', { x: x + 2, y: 32, fill: '#9AA4B2', 'font-size': 12 }, shortDay.format(d))); last = x; }
  });
  svg.append(el('text', { x: X1, y: 32, 'text-anchor': 'end', fill: '#6B7585', 'font-size': 12 }, 'now'),
    el('text', { x: 10, y: 48, fill: '#9AA4B2', 'font-size': 12 }, releases.length ? 'releases' : 'contribution'));
  let lastStar = -Infinity;
  for (const r of releases.filter((x) => x.t <= asOf)) {
    const x = scale.x(r.t);
    const star = el('polygon', { fill: r.colour, points: [...Array(10)].map((_, k) => {
      const rad = k % 2 === 0 ? 7 : 3;
      const a = (Math.PI / 5) * k - Math.PI / 2;
      return `${(x + rad * Math.cos(a)).toFixed(1)},${(44 + rad * Math.sin(a)).toFixed(1)}`;
    }).join(' ') });
    star.append(el('title', {}, `Release ${r.label}`));
    svg.append(star);
    if (x - lastStar >= 70) { lastStar = x; svg.append(el('text', { x: x + 10, y: 48, fill: '#E8ECF2', 'font-size': 12, 'font-family': MONO }, r.label)); }
  }
  rows.forEach((i, k) => {
    const y = top + k * ROW_H + ROW_H / 2;
    const state = stateAt(i, asOf);
    const endIso = state === 'merged' ? i.merged_at : state === 'closed' ? i.closed_at : null;
    const x1 = scale.x(t(i.created_at));
    const x2 = endIso ? scale.x(t(endIso)) : X1 - 24;
    const colour = state === 'merged' ? '#22C55E' : state === 'closed' ? '#94A3B8' : '#FACC15';
    const g = el('g', { role: 'button', tabindex: '0', style: 'cursor: pointer', 'data-id': i.id });
    if (i.id === currentId) g.append(el('rect', { x: 0, y: y - ROW_H / 2, width: 1200, height: ROW_H, fill: 'rgba(124,58,237,0.18)' }));
    g.append(el('rect', { x: 0, y: y - ROW_H / 2, width: 1200, height: ROW_H, fill: 'rgba(0,0,0,0)' }), el('title', {}, `${i.project} ${ref(i)} ${i.title}`),
      el('text', { x: 10, y: y + 4, fill: i.waiting_on === 'author' && state === 'open' ? '#FCA5A5' : '#C9D1DC', 'font-size': 12 }, `${ref(i)} ${i.title}`.slice(0, 54)));
    const bar = el('line', { x1, y1: y, x2: Math.max(x2, x1 + 1), y2: y, stroke: colour, 'stroke-width': 1.6, 'stroke-opacity': 0.8 });
    if (state === 'open') bar.setAttribute('stroke-dasharray', '4 4');
    g.append(bar, i.kind === 'pull_request' || i.kind === 'commit' ? el('circle', { cx: x1, cy: y, r: 3.5, fill: '#FFFFFF' })
      : el('circle', { cx: x1, cy: y, r: 3.5, fill: 'none', stroke: '#C9D1DC', 'stroke-width': 1.4 }));
    if (state === 'merged') g.append(el('circle', { cx: x2, cy: y, r: 4.5, fill: '#22C55E' }));
    else if (state === 'closed') g.append(el('circle', { cx: x2, cy: y, r: 4, fill: '#94A3B8' }));
    else g.append(el('circle', { cx: x2, cy: y, r: 5, fill: 'none', stroke: '#FACC15', 'stroke-width': 1.5 }));
    if (CHECK[i.checks]) g.append(el('rect', { x: x2 + 9, y: y - 4, width: 8, height: 8, fill: CHECK[i.checks] }));
    g.addEventListener('click', () => onPick(i));
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(i); } });
    svg.append(g);
  });
}

// words: a word per event, or a function of the item ("shipped in v4.0.0").
// Day view: what was sent, merged or closed on the last active day up to `asOf`, in the reader's time zone.
// dayStart: the day to show (a chosen day); without it, the last day with something on it up to asOf.
export function dayView(items, asOf, dayStart = null, words = { sent: 'sent', merged: 'merged', closed: 'closed' }) {
  const events = items.flatMap(eventsOf).filter((e) => e.t <= asOf).sort((a, b) => a.t - b.t);
  if (!events.length && dayStart === null) return { title: 'Day view', lines: ['Nothing was sent, merged or closed with these filters.'] };
  const d = new Date(dayStart ?? events[events.length - 1].t);
  d.setHours(0, 0, 0, 0);
  const lines = events.filter((e) => e.t >= d.getTime() && e.t < d.getTime() + DAY)
    .map((e) => { const w = words[e.what]; return `${timeFmt.format(e.t)} · ${e.item.project.split('/').pop()} ${ref(e.item)} ${typeof w === 'function' ? w(e.item) : w} · ${e.item.title}`; });
  return { title: `Day view · ${dayFmt.format(d)}`, lines: lines.length ? lines : ['Nothing was sent, merged or closed on this day with these filters.'] };
}
