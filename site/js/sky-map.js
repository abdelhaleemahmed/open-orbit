// The landing page's map: the owner at the centre, one lane per project, each contribution a dot in time.
// Its own file because it is the only drawing code on the site. The idea - a core, lanes, events placed
// by time, a replay - is craft-watch's space view (site/app.js, MIT); this is a new, much smaller drawing.
// Open items pulse, merged ones are green with an arc from when they were sent, closed ones are grey.
import { svgEl as el } from './dom.js';
import { projectHref } from './items.js';

const W = 1920;
const H = 1080;
const CORE = { x: 210, y: 540 };
const X0 = 420;          // where the lanes' time axis starts
const X1 = 1420;         // and ends ("now"); the names take the rest
const MAX_LANES = 12;
const COLOURS = { open: '#A78BFA', merged: '#22C55E', closed: '#94A3B8' };

function laneY(index, count) {
  const span = Math.min(760, 70 * (count - 1));
  return count === 1 ? CORE.y : CORE.y - span / 2 + (span * index) / (count - 1);
}

const DAY = 24 * 3600e3;

// Time runs left to right on a logarithmic scale of age: the last days and weeks get room,
// years-old items still fit at the left. (craft-watch stretches its 30 days for the same reason.)
function timeScale(items) {
  const end = Date.now();
  const times = items.map((i) => Date.parse(i.created_at)).filter((t) => !Number.isNaN(t));
  const maxAge = Math.max(2, (end - Math.min(...times)) / DAY);
  const f = (t) => Math.log1p(Math.max(0, (end - t) / DAY)) / Math.log1p(maxAge);
  return { start: Math.min(...times), end, maxAge, x: (t) => X1 - (X1 - X0) * f(t) };
}

const TICKS = [[1, '1 day'], [7, '1 week'], [30, '1 month'], [182, '6 months'], [365, '1 year'], [1825, '5 years']];

function ticks(svg, scale) {
  let last = Infinity;
  for (const [days, label] of TICKS) {
    if (days > scale.maxAge) continue;
    const x = scale.x(scale.end - days * DAY);
    if (last - x < 130) continue;   // labels closer than this would overlap
    last = x;
    svg.append(el('line', { x1: x, y1: 120, x2: x, y2: H - 110, stroke: 'rgba(154,164,178,0.12)', 'stroke-dasharray': '4 8' }));
    svg.append(el('text', { x, y: H - 80, class: 'map-label', 'text-anchor': 'middle' }, `${label} ago`));
  }
}

function lane(group, y, label, href, count) {
  group.append(el('path', {
    d: `M ${CORE.x} ${CORE.y} C ${CORE.x + 120} ${CORE.y}, ${X0 - 120} ${y}, ${X0} ${y} L ${X1} ${y}`,
    fill: 'none', stroke: 'rgba(201,209,220,0.22)', 'stroke-width': 1.5,
  }));
  const a = el('a', { href });
  a.append(el('text', { x: X1 + 24, y: y + 5, class: 'lane-name', fill: '#E8ECF2' }, label));
  a.append(el('text', { x: X1 + 24, y: y + 30, class: 'map-label' }, `${count} contribution${count === 1 ? '' : 's'}`));
  group.append(a);
}

// Items sent at nearly the same moment are packed in a small grid on the lane (five high, then
// a step to the right), so each stays visible without reaching the next lane.
function spread(items, scale) {
  const placed = [];
  return items.map((item) => {
    const x = scale.x(Date.parse(item.created_at));
    const k = placed.filter((px) => Math.abs(px - x) < 10).length;
    placed.push(x);
    return [Math.floor(k / 5) * 9, [0, -8, 8, -16, 16][k % 5]];   // the first stays on the lane
  });
}

function dot(group, item, laneY, scale, [dx, dy]) {
  const y = laneY + dy;
  const sent = scale.x(Date.parse(item.created_at)) + dx;
  const colour = COLOURS[item.state];
  const g = el('g', { 'data-t': Date.parse(item.created_at), class: 'evt' });
  if (item.state === 'merged' && item.merged_at) {
    const merged = scale.x(Date.parse(item.merged_at));
    const lift = Math.min(60, 8 + (merged - sent) / 6);
    g.append(el('path', {
      d: `M ${sent} ${y} Q ${(sent + merged) / 2} ${y - lift} ${merged} ${y}`,
      fill: 'none', stroke: colour, 'stroke-width': 1.5, opacity: 0.7,
    }));
    g.append(el('circle', { cx: merged, cy: y, r: 6, fill: colour }));
  }
  g.append(el('circle', {
    cx: sent, cy: y, r: item.kind === 'pull_request' ? 6 : 5,
    fill: item.state === 'merged' ? '#FFFFFF' : colour,
    class: item.state === 'open' ? 'dot-open' : null,
  }));
  g.append(el('title', {}, `${item.title} — ${item.project} #${item.number} (${item.state})`));
  group.append(g);
}

export function drawMap(svg, data, groups) {
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren();
  const shown = groups.slice(0, MAX_LANES);
  const scale = timeScale(data.items);
  const lanes = el('g');
  const events = el('g', { id: 'events' });
  shown.forEach((p, index) => {
    const y = laneY(index, shown.length);
    lane(lanes, y, p.name, projectHref(p.name), p.items.length);
    const offsets = spread(p.items, scale);
    p.items.forEach((item, i) => dot(events, item, y, scale, offsets[i]));
  });
  const rest = groups.length - shown.length;
  if (rest > 0) {
    svg.append(el('text', { x: X1 + 24, y: laneY(shown.length - 1, shown.length) + 64, class: 'map-label' },
      `+ ${rest} more project${rest === 1 ? '' : 's'} below`));
  }
  svg.append(lanes, events);
  svg.append(el('circle', { cx: CORE.x, cy: CORE.y, r: 34, fill: '#7C3AED', opacity: 0.35 }));
  svg.append(el('circle', { cx: CORE.x, cy: CORE.y, r: 16, fill: '#E8ECF2' }));
  svg.append(el('text', { x: CORE.x, y: CORE.y + 66, 'text-anchor': 'middle', class: 'lane-name', fill: '#E8ECF2' },
    data.owner.name ?? data.owner.github));
  ticks(svg, scale);
  const fmt = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' });
  svg.append(el('text', { x: X0, y: H - 50, class: 'map-label' }, `first: ${fmt.format(new Date(scale.start))}`));
  svg.append(el('text', { x: X1, y: H - 50, class: 'map-label', 'text-anchor': 'end' }, 'now'));
  return events;
}

// Replay: show the dots in the order they happened, over `seconds`.
export function replay(events, seconds = 20, done = () => {}) {
  const nodes = [...events.children].sort((a, b) => a.dataset.t - b.dataset.t);
  if (!nodes.length) return done();
  const t0 = Number(nodes[0].dataset.t);
  const t1 = Number(nodes[nodes.length - 1].dataset.t);
  nodes.forEach((n) => { n.style.opacity = 0; });
  const start = performance.now();
  function frame(now) {
    const at = t0 + ((t1 - t0) * (now - start)) / (seconds * 1000);
    nodes.forEach((n) => { if (Number(n.dataset.t) <= at) n.style.opacity = 1; });
    if (now - start < seconds * 1000) requestAnimationFrame(frame);
    else { nodes.forEach((n) => { n.style.opacity = 1; }); done(); }
  }
  requestAnimationFrame(frame);
}
