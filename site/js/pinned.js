// The map's dates (top) and project names (right), kept on screen however far the map is zoomed or dragged.
// Its own file because these are the only parts of the map drawn in screen space: after every zoom or
// drag it redraws them where the visible part of the map puts them, at their normal size. A date sits
// above the place its day (or tick) is on screen; a name sits beside its lane where the lane meets the
// right edge of the map. The label shapes are craft-watch's (site/app.js drawNameLabel, drawTicks),
// Copyright (c) 2026 Overprivileged, MIT License: see LICENSES/craft-watch-MIT.txt.
import { svgEl as el } from './dom.js';
import { projectHref } from './items.js';
import { LIGHT, light, shortName, yOnLane } from './sky-map.js';
import { END_X } from './time-scales.js';

const MONO = 'JetBrains Mono, ui-monospace, monospace';
const NAME_X = END_X + 18;
const LABEL_GAP = 70;   // screen px between two date labels
const TOP = 130;        // names are shown only for lanes between these screen heights
const BOTTOM = 930;     // clear of the zoom buttons and the totals bar

// A lane may bring its own label (the owner's projects: latest version, commits and releases, activity light).
function ownLabel(l, y) {
  const { project, colour, compact } = l;
  const { tag, line, light: state, why, href } = project.label;
  const textX = NAME_X + 20;
  const name = el('text', { x: textX, y: y + (compact ? 5 : 6), fill: colour, 'font-size': compact ? 16 : 18, 'font-weight': 800, class: 'lane-name' });
  name.append(document.createTextNode(shortName(project.name)),
    el('tspan', { dx: 8, fill: '#9AA4B2', 'font-size': 12, 'font-weight': 500, 'font-family': MONO }, tag), el('title', {}, project.name));
  const counts = el('text', { x: textX, y: y + (compact ? 19 : 26), fill: '#FACC15', 'font-size': compact ? 11 : 13, 'font-weight': 700 }, line);
  const dot = el('circle', { cx: NAME_X + 7, cy: y + (compact ? -4 : -5), r: 5, fill: LIGHT[state], stroke: '#0B0D12', 'stroke-width': 1.5 });
  dot.append(el('title', {}, why));
  const link = el('a', { href, 'data-project': project.name, opacity: project.stale ? 0.5 : 1 });
  link.append(dot, name, counts);
  return link;
}

function nameLabel(l, y) {
  if (l.project.label) return ownLabel(l, y);
  const { project, colour, compact } = l;
  const items = project.items;
  const open = items.filter((i) => i.state === 'open').length;
  const merged = items.filter((i) => i.state === 'merged').length;
  const closed = items.length - open - merged;
  const done = [merged && `${merged} merged`, closed && `${closed} closed`].filter(Boolean).join(' · ');
  const textX = NAME_X + 20;
  const name = el('text', { x: textX, y: y + (compact ? 5 : 6), fill: colour, 'font-size': compact ? 16 : 18, 'font-weight': 800, class: 'lane-name' });
  name.append(document.createTextNode(shortName(project.name)),
    el('tspan', { dx: 8, fill: '#9AA4B2', 'font-size': 12, 'font-weight': 500, 'font-family': MONO }, String(items.length)));
  name.append(el('title', {}, project.name));
  const counts = el('text', { x: textX, y: y + (compact ? 19 : 26), fill: '#FACC15', 'font-size': compact ? 11 : 13, 'font-weight': 700 },
    open ? `${open} open${done ? ` · ${done}` : ''}` : `${done} · nothing open`);
  const state = light(items);
  const dot = el('circle', { cx: NAME_X + 7, cy: y + (compact ? -4 : -5), r: 5, fill: LIGHT[state], stroke: '#0B0D12', 'stroke-width': 1.5 });
  dot.append(el('title', {}, { red: 'Something here waits on me', yellow: 'Open, waiting on the project', green: 'Nothing open' }[state]));
  const link = el('a', { href: projectHref(project.name), 'data-project': project.name, opacity: project.stale ? 0.5 : 1 });
  link.append(dot, name, counts);
  return link;
}

// Labels along one screen row, left to right, each at least LABEL_GAP from the one before.
function row(list, toScreen, y, attrs) {
  const out = [];
  let last = -Infinity;
  for (const t of list) {
    const sx = toScreen(t.x);
    if (sx < 0 || sx > END_X + 1) continue;
    const left = t.anchor === 'end' ? sx - 30 : sx;
    if (left - last < LABEL_GAP && t.label !== 'now') continue;
    out.push(el('text', { x: sx, y, 'text-anchor': t.anchor ?? 'middle', ...attrs }, t.label));
    last = sx;
  }
  return out;
}

// vb: the part of the 1920x1080 drawing on screen now ({ x, y, w, h }).
export function drawPinned(map, vb) {
  const k = 1920 / vb.w;
  const g = map.pinned;
  g.setAttribute('transform', `translate(${vb.x.toFixed(1)} ${vb.y.toFixed(1)}) scale(${(1 / k).toFixed(5)})`);
  const toScreen = (x) => (x - vb.x) * k;
  const parts = [];
  if (k > 1) {  // zoomed: a dark band under the dates and behind the names, so the map does not show through
    parts.push(el('rect', { x: 0, y: 124, width: 1920, height: 34, fill: '#05060A', 'fill-opacity': 0.8 }),
      el('rect', { x: NAME_X - 4, y: 0, width: 1920 - NAME_X + 4, height: 1080, fill: '#05060A', 'fill-opacity': 0.8 }));
  }
  parts.push(...row(map.ticks, toScreen, 148, { class: 'tick', fill: '#9AA4B2', 'font-size': 13, 'font-family': MONO }));
  parts.push(...row(map.skips.map((s) => ({ ...s, anchor: 'middle' })), toScreen, 808,
    { class: 'skip', fill: '#6B7585', 'font-size': 11, 'font-family': MONO }));
  const atEdge = vb.x + END_X / k;  // the drawing x that is at the screen's lane end
  for (const l of map.lanes) {
    const sy = (yOnLane(l.samples, atEdge) - vb.y) * k;
    if (sy >= TOP && sy <= BOTTOM) parts.push(nameLabel(l, sy));
  }
  g.replaceChildren(...parts);
}
