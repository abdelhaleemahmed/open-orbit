// The landing page's map: the owner at the core, one glowing lane per project, each contribution on it.
// Its own file because it is the only drawing code on the site. The drawing is craft-watch's space view
// (site/app.js: lanes, bloom, lane wave, dotted arcs, landing dots, name labels, ticks, core), Copyright (c)
// 2026 Overprivileged, MIT License: see LICENSES/craft-watch-MIT.txt. What changed: a lane is a project,
// not an app; an arc is one contribution from the day it was sent to the day it was merged or closed
// (an open one runs on to "now"); time is a log scale of age, because contributions span years, not 30 days.
import { svgEl as el } from './dom.js';
import { projectHref } from './items.js';

const MONO = 'JetBrains Mono, ui-monospace, monospace';
export const CORE = { x: 230, y: 540 };
export const X0 = CORE.x + 40;  // the oldest contribution
export const END_X = 1560;       // now
const NAME_X = END_X + 18;
const DAY = 24 * 3600e3;
const SAMPLES = 400;
const MAIN_LANES = 8;            // like craft-watch's 8 main apps; the rest behind "+N more"
const ARC_MIN_WIDTH = 15;
const NAME_MAX = 26;
// craft-watch's lane colours (repos.json), in its order.
const COLOURS = ['#E879F9', '#60A5FA', '#FB923C', '#A78BFA', '#F472B6', '#2DD4BF', '#FCD34D', '#818CF8',
  '#A3E635', '#7DD3FC', '#86EFAC', '#FDA4AF', '#38BDF8', '#C084FC', '#F59E0B', '#CBD5E1', '#34D399',
  '#67E8F9', '#F87171', '#FB7185'];
// The light at a lane's end: red, something waits on me; yellow, open and waiting on others; green, nothing open.
export const LIGHT = { red: '#EF4444', yellow: '#FACC15', green: '#22C55E' };

function hash01(text) {             // FNV-1a, so each point twinkles the same way on every load
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0) / 4294967296;
}

function twinkle(key) {
  const a = hash01(key);
  const duration = 2.4 + a * 3.6;
  const flare = hash01(`${key}!`) < 0.125;
  const moving = flare || hash01(`${key}~`) < 0.35;
  return {
    class: flare ? 'twinkle' : moving ? 'twinkle-soft' : 'still',
    style: `--tw: ${duration.toFixed(2)}s; animation-delay: ${(-hash01(`${key}#`) * duration).toFixed(2)}s`,
  };
}

const waveDelay = (x) => `animation-delay: ${((x / END_X) * 4 - 4).toFixed(2)}s`;
const translate = (p) => el('g', { transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})` });

function gradient(id, colour, stops, box = false) {
  const attrs = box ? { id, x1: 0, y1: 0, x2: 1, y2: 0 }
    : { id, gradientUnits: 'userSpaceOnUse', x1: CORE.x, y1: 0, x2: END_X, y2: 0 };
  const node = el('linearGradient', attrs);
  for (const [offset, opacity] of stops) node.append(el('stop', { offset, 'stop-color': colour, 'stop-opacity': opacity }));
  return node;
}

// Age on a log scale: the last days get room, years-old items still fit at the left.
export function timeScale(items, end) {
  const times = items.map((i) => Date.parse(i.created_at)).filter((t) => !Number.isNaN(t));
  const start = Math.min(...times);
  const maxAge = Math.max(2, (end - start) / DAY);
  const span = Math.log1p(maxAge);
  return {
    start, end, maxAge,
    x: (t) => END_X - (END_X - X0) * (Math.log1p(Math.max(0, (end - t) / DAY)) / span),
    t: (x) => end - Math.expm1(((END_X - x) / (END_X - X0)) * span) * DAY,
  };
}

// "Active only": the axis holds only the days on which something was sent, each day one equal slot,
// placed within its slot by the time of day; the empty days between them take no room at all.
const dayOf = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

export function dayScale(items, end) {
  const days = [...new Set(items.map((i) => dayOf(Date.parse(i.created_at))))].sort((a, b) => a - b);
  const w = (END_X - X0) / Math.max(days.length, 1);
  const slot = (t) => {
    const d = dayOf(t);
    let k = days.findIndex((x) => x >= d);
    if (k < 0) return days.length;          // after the last active day: now
    return days[k] === d ? k + Math.min(0.999, (t - d) / DAY) : k;
  };
  return {
    days, w, start: days[0], end, maxAge: (end - days[0]) / DAY,
    x: (t) => Math.min(END_X, X0 + slot(t) * w),
    t: (x) => {
      const k = Math.floor((x - X0) / w);
      if (k < 0) return days[0];
      if (k >= days.length) return end;
      return days[k] + (((x - X0) / w) - k) * DAY;
    },
  };
}

function laneY(index, count) {
  const [top, bottom] = count <= MAIN_LANES ? [230, 760] : [170, 780];
  return count === 1 ? CORE.y : top + (index * (bottom - top)) / (count - 1);
}

function sampleLane(path) {
  const total = path.getTotalLength();
  return Array.from({ length: SAMPLES + 1 }, (_, k) => path.getPointAtLength((total * k) / SAMPLES));
}

function yOnLane(samples, x) {
  if (x <= samples[0].x) return samples[0].y;
  if (x >= samples[samples.length - 1].x) return samples[samples.length - 1].y;
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (samples[mid].x < x) lo = mid; else hi = mid; }
  return samples[lo].y;
}

function arcPath(from, to, lift) {
  const dx = (to.x - from.x) / 4;
  return `M${from.x.toFixed(1)},${from.y.toFixed(1)} C${(from.x + dx).toFixed(1)},${(from.y - lift).toFixed(1)} `
    + `${(to.x - dx).toFixed(1)},${(to.y - lift).toFixed(1)} ${to.x.toFixed(1)},${to.y.toFixed(1)}`;
}

// Taller arcs for contributions that took longer: 12 px for a day, 60 px at the cap.
const arcLift = (ms) => Math.min(60, 12 + Math.sqrt(Math.max(0, ms) / DAY) * 6);

export function shortName(project) {
  const name = project.includes(' / ') ? project : project.split('/').pop();
  return name.length > NAME_MAX ? `${name.slice(0, NAME_MAX - 1)}…` : name;
}

export function light(items) {
  const open = items.filter((i) => i.state === 'open');
  if (open.some((i) => i.waiting_on === 'author')) return 'red';
  return open.length ? 'yellow' : 'green';
}

function createLane(project, index, count, defs, group) {
  const colour = COLOURS[index % COLOURS.length];
  const y = laneY(index, count);
  const d = `M${CORE.x},${CORE.y} C620,${CORE.y} 1000,${y} ${END_X},${y}`;
  const lane = el('g', { class: 'lane', 'data-project': project.name });
  const line = el('path', { d, stroke: `url(#lane-${index})`, 'stroke-width': 1.4, fill: 'none' });
  defs.append(gradient(`lane-${index}`, colour, [[0, 0.1], [0.3, 1], [1, 0.9]]));
  lane.append(el('path', { d, stroke: colour, 'stroke-width': 12, 'stroke-opacity': 0.12, fill: 'none', filter: 'url(#bloom)' }), line);
  lane.append(el('path', {
    d, class: 'lane-wave', stroke: colour, 'stroke-width': 2.4, 'stroke-linecap': 'round', fill: 'none',
    pathLength: 1000, 'stroke-dasharray': '70 930', style: `animation-delay: ${(-(index / count) * 6).toFixed(2)}s`,
  }));
  group.append(lane);
  return { project, index, y, colour, compact: count > MAIN_LANES, samples: sampleLane(line), lane, defs };
}

// One contribution: where it starts, the arc to where it ended (or to now), and its landing.
function drawItem(l, item, k, scale, add) {
  const at = (iso) => { const x = scale.x(Date.parse(iso)); return { x, y: yOnLane(l.samples, x) }; };
  const from = at(item.created_at);
  const endIso = item.merged_at ?? item.closed_at;
  const to = endIso ? at(endIso) : { x: END_X, y: yOnLane(l.samples, END_X) };
  const lift = arcLift((endIso ? Date.parse(endIso) : scale.end) - Date.parse(item.created_at)) * (k % 2 ? 1 : 0.8);
  const title = `${item.title} · ${item.project} #${item.number}`;
  const key = item.id;
  const wide = to.x - from.x >= ARC_MIN_WIDTH;

  const start = translate(from);
  start.append(item.kind === 'pull_request'
    ? el('circle', { r: 2.6, fill: l.colour, ...twinkle(key) })
    : el('circle', { r: 3.6, fill: '#FFFFFF', stroke: l.colour, 'stroke-width': 1.2, ...twinkle(key) }));
  start.firstChild.append(el('title', {}, `Sent · ${title}`));
  add(from.x, start, l.lane, item);

  if (item.state === 'merged') {
    if (wide) {
      const arc = el('path', { d: arcPath(from, to, lift), fill: 'none', stroke: l.colour, 'stroke-width': 1.2,
        'stroke-opacity': 0.85, 'stroke-dasharray': '1.5 4', 'stroke-linecap': 'round', class: 'arc-wave', style: waveDelay(from.x) });
      arc.append(el('title', {}, `Merged · ${title}`));
      add(from.x, arc, l.lane, item);
    }
    const landing = translate(to);
    landing.append(el('circle', { r: 7, fill: 'none', stroke: '#FFFFFF', 'stroke-opacity': 0.35 }),
      el('circle', { r: 3.2, fill: '#FFFFFF', ...twinkle(`${key}|m`) }));
    landing.lastChild.append(el('title', {}, `Merged · ${title}`));
    add(to.x, landing, l.lane, item);
  } else if (item.state === 'closed') {
    if (!wide) return;  // closed: the arc fades out below the lane and never lands
    const id = `fade-${l.index}-${k}`;
    l.defs.append(gradient(id, l.colour, [[0, 0.9], [1, 0]], true));
    const arc = el('path', { d: arcPath(from, to, -lift), fill: 'none', stroke: `url(#${id})`, 'stroke-width': 1.2, class: 'arc-wave', style: waveDelay(from.x) });
    arc.append(el('title', {}, `Closed · ${title}`));
    add(from.x, arc, l.lane, item);
  } else {
    if (wide) {  // open: a faint arc runs on to now and does not land
      const arc = el('path', { d: arcPath(from, to, lift), fill: 'none', stroke: l.colour, 'stroke-width': 1,
        'stroke-opacity': 0.45, 'stroke-dasharray': '1.5 4', 'stroke-linecap': 'round', class: 'arc-wave', style: waveDelay(from.x) });
      arc.append(el('title', {}, `Open · ${title}`));
      add(from.x, arc, l.lane, item);
    }
    if (item.waiting_on === 'author') {  // craft-watch's red advisory ring, for "waiting on me"
      const ring = translate(from);
      ring.append(el('circle', { class: 'ring', r: 10, fill: 'none', stroke: LIGHT.red, 'stroke-width': 2.5 }),
        el('text', { x: 0, y: -18, 'text-anchor': 'middle', fill: '#FCA5A5', 'font-size': 13, 'font-weight': 800 }, `waiting on me · #${item.number}`));
      add(from.x, ring, l.lane, item);
    }
  }
}

function drawNameLabel(l) {
  const { project, y, colour, compact } = l;
  const items = project.items;
  const open = items.filter((i) => i.state === 'open').length;
  const merged = items.filter((i) => i.state === 'merged').length;
  const closed = items.length - open - merged;
  const done = [merged && `${merged} merged`, closed && `${closed} closed`].filter(Boolean).join(' · ');
  const textX = NAME_X + 20;
  const href = projectHref(project.name);
  const name = el('text', { x: textX, y: y + (compact ? 5 : 6), fill: colour, 'font-size': compact ? 16 : 18, 'font-weight': 800, class: 'lane-name' });
  name.append(document.createTextNode(shortName(project.name)),
    el('tspan', { dx: 8, fill: '#9AA4B2', 'font-size': 12, 'font-weight': 500, 'font-family': MONO }, String(items.length)));
  name.append(el('title', {}, project.name));
  const counts = el('text', { x: textX, y: y + (compact ? 19 : 26), fill: '#FACC15', 'font-size': compact ? 11 : 13, 'font-weight': 700 },
    open ? `${open} open${done ? ` · ${done}` : ''}` : `${done} · nothing open`);
  const state = light(items);
  const dot = el('circle', { cx: NAME_X + 7, cy: y + (compact ? -4 : -5), r: 5, fill: LIGHT[state], stroke: '#0B0D12', 'stroke-width': 1.5 });
  dot.append(el('title', {}, { red: 'Something here waits on me', yellow: 'Open, waiting on the project', green: 'Nothing open' }[state]));
  const link = el('a', { href });
  link.append(dot, name, counts);
  l.lane.append(el('circle', { cx: END_X, cy: y, r: 5, fill: colour, filter: 'url(#bloom)' }),
    el('circle', { cx: END_X, cy: y, r: 2.6, fill: '#FFFFFF' }), link);
}

function drawCore(label) {
  const g = el('g', {});
  g.append(
    el('circle', { class: 'ring', cx: CORE.x, cy: CORE.y, r: 40, fill: 'none', stroke: '#C4B5FD', 'stroke-width': 2 }),
    el('circle', { class: 'ring', cx: CORE.x, cy: CORE.y, r: 40, fill: 'none', stroke: '#C4B5FD', 'stroke-width': 2, style: 'animation-delay: -1.5s' }),
    el('circle', { class: 'core', cx: CORE.x, cy: CORE.y, r: 46, fill: '#7C3AED', 'fill-opacity': 0.5, filter: 'url(#bloom)' }),
    el('circle', { cx: CORE.x, cy: CORE.y, r: 18, fill: '#FFFFFF' }),
    el('text', { x: CORE.x, y: CORE.y + 72, fill: '#E8ECF2', 'font-size': 18, 'font-weight': 800, 'text-anchor': 'middle', 'letter-spacing': 3 }, label.toUpperCase()),
  );
  return g;
}

const TICKS = [[1, '1 d'], [7, '7 d'], [30, '1 mo'], [182, '6 mo'], [365, '1 y'], [730, '2 y'], [1825, '5 y']];

// Faint date ticks so the uneven time scale stays honest.
function drawTicks(scale) {
  return scale.days ? drawDayTicks(scale) : drawAgeTicks(scale);
}

// Active days: a date at the start of each slot where there is room, and the skipped days marked.
function drawDayTicks(scale) {
  const g = el('g', {});
  const fmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
  let last = -Infinity;
  scale.days.forEach((d, k) => {
    const x = X0 + k * scale.w;
    const gap = k ? Math.round((d - scale.days[k - 1]) / DAY) - 1 : 0;
    g.append(el('line', { x1: x, y1: 160, x2: x, y2: 790, stroke: '#FFFFFF', 'stroke-opacity': gap ? 0.16 : 0.06, 'stroke-dasharray': gap ? '6 4' : '2 6' }));
    if (x - last >= 70) {
      g.append(el('text', { x, y: 148, 'text-anchor': 'start', fill: '#9AA4B2', 'font-size': 13, 'font-family': MONO }, fmt.format(d)));
      last = x;
    }
    if (gap > 0 && scale.w >= 40) {
      g.append(el('text', { x, y: 808, 'text-anchor': 'middle', fill: '#6B7585', 'font-size': 11, 'font-family': MONO }, `${gap} d skipped`));
    }
  });
  g.append(el('text', { x: END_X, y: 148, 'text-anchor': 'end', fill: '#9AA4B2', 'font-size': 13, 'font-family': MONO }, 'now'));
  return g;
}

function drawAgeTicks(scale) {
  const g = el('g', {});
  const fmt = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' });
  const ticks = [[X0, `${fmt.format(scale.start)}`, 'start'], [END_X, 'now', 'end']];
  let last = END_X;
  for (const [days, label] of TICKS) {
    const x = scale.x(scale.end - days * DAY);
    if (days < scale.maxAge && last - x >= 90 && x - X0 >= 120) { ticks.push([x, label, 'middle']); last = x; }
  }
  for (const [x, label, anchor] of ticks) {
    g.append(el('line', { x1: x, y1: 160, x2: x, y2: 790, stroke: '#FFFFFF', 'stroke-opacity': 0.08, 'stroke-dasharray': '2 6' }),
      el('text', { x, y: 148, 'text-anchor': anchor, fill: '#9AA4B2', 'font-size': 13, 'font-family': MONO }, label));
  }
  return g;
}

function drawHeadline(count) {
  const g = el('g', { class: 'map-headline' });
  g.append(
    el('text', { x: 960, y: 868, 'text-anchor': 'middle', fill: '#E8ECF2', 'font-size': 60, 'font-weight': 800, 'letter-spacing': -1.5 }, 'Every arc is a real contribution.'),
    el('text', { x: 960, y: 918, 'text-anchor': 'middle', fill: '#C9D1DC', 'font-size': 24, 'font-weight': 600 }, `${count} projects. Public trackers. Watched.`),
  );
  return g;
}

// Draws the map into `svg`; returns the events (each part of each contribution, with its x) for replays.
export function drawMap(svg, data, groups, { showAll = false, days = false, end = Date.parse(data.generated_at) } = {}) {
  const all = groups.flatMap((g) => g.items);
  const scale = days ? dayScale(all, end) : timeScale(all, end);
  const defs = el('defs', {});
  const bloom = el('filter', { id: 'bloom', x: '-50%', y: '-50%', width: '200%', height: '200%' });
  bloom.append(el('feGaussianBlur', { stdDeviation: 5 }));
  defs.append(bloom);
  const group = el('g', {});
  const shown = showAll ? groups : groups.slice(0, MAIN_LANES);
  const events = [];
  const add = (x, node, parent, item) => {
    node.classList.add('evt');
    node.dataset.id = item.id;
    parent.append(node);
    events.push({ x, el: node });
  };
  const lanes = shown.map((p, index) => createLane(p, index, shown.length, defs, group));
  for (const l of lanes) {
    [...l.project.items].sort((a, b) => a.created_at.localeCompare(b.created_at))
      .forEach((item, k) => drawItem(l, item, k, scale, add));
    drawNameLabel(l);
  }
  events.sort((a, b) => a.x - b.x);
  const head = el('line', { y1: 150, y2: 800, stroke: '#FFFFFF', 'stroke-opacity': 0.3, 'stroke-dasharray': '4 8', class: 'head' });
  svg.setAttribute('viewBox', '0 0 1920 1080');
  svg.replaceChildren(defs, drawTicks(scale), group, drawCore(data.owner.name ?? data.owner.github), head, drawHeadline(groups.length));
  return { events, scale, head, lanes: shown.length, hidden: groups.length - shown.length };
}

// Shows the parts left of x and hides the rest; moves the play-head. Works forwards and backwards.
export function showUntil(map, x) {
  for (const e of map.events) e.el.style.display = e.x <= x ? '' : 'none';
  map.head.setAttribute('x1', x.toFixed(1));
  map.head.setAttribute('x2', x.toFixed(1));
}
