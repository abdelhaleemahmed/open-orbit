// The journey page's hero, drawn from a description: one thing's six steps, from idea to where it ends up.
// Its own file because two pages' worth of journeys share it - a contribution (journey.js) and a commit
// in one of the owner's own projects (journey-mine.js) - and only what they say differs, not how it is
// drawn. The drawing is craft-watch's journey hero (site/journey.js: heroChips, heroTabs, heroSpeed,
// heroFlow, heroXray, heroLegend, renderHero), Copyright (c) 2026 Overprivileged, MIT License: see
// LICENSES/craft-watch-MIT.txt.
import { svgEl as el } from './dom.js';

const MONO = 'JetBrains Mono, ui-monospace, monospace';
const STATIONS_X = [560, 900, 1200, 1500];
const GREY = '#3A4252';

function chips(svg, list, start) {
  let x = start;
  for (const [label, value, colour] of list) {
    const width = (label.length + value.length) * 8.6 + 52;
    svg.append(el('rect', { x, y: 36, width, height: 34, rx: 17, fill: 'rgba(20,24,33,0.9)', stroke: '#262C38' }));
    const line = el('text', { x: x + 18, y: 58, fill: '#C9D1DC', 'font-size': 15, 'font-weight': 700 }, `${label} `);
    line.append(el('tspan', { fill: colour, 'font-family': MONO }, value));
    svg.append(line);
    x += width + 12;
  }
}

// One pill per project; the current one is filled. Returns the bottom of the last row.
function tabs(svg, list, right) {
  let x = 56;
  let y = 92;
  for (const t of list) {
    const width = t.label.length * 8.4 + 28;
    if (x + width > right) { x = 56; y += 36; }
    const a = el('a', { href: t.href });
    a.append(el('rect', { x, y, width, height: 28, rx: 14, fill: t.on ? t.colour : 'rgba(11,13,18,0.85)', stroke: t.colour, 'stroke-width': 1.2 }),
      el('text', { x: x + width / 2, y: y + 19, 'text-anchor': 'middle', fill: t.on ? '#0B0D12' : t.colour, 'font-size': 13, 'font-weight': 800 }, t.label),
      el('title', {}, t.title));
    svg.append(a);
    x += width + 8;
  }
  return y + 28;
}

function speed(svg, { bars, stats }) {
  const g = el('g', {});
  g.append(el('rect', { x: 1210, y: 92, width: 660, height: 110, rx: 12, fill: 'rgba(11,13,18,0.9)', stroke: '#262C38' }),
    el('text', { x: 1232, y: 120, fill: '#9AA4B2', 'font-size': 12, 'font-weight': 800, 'letter-spacing': 1 }, 'SPEED · 7 DAYS'));
  const max = Math.max(1, ...bars);
  bars.forEach((n, k) => {
    const h = Math.max(2, (n / max) * 40);
    g.append(el('rect', { x: 1232 + k * 14, y: 190 - h, width: 9, height: h, rx: 2, fill: '#60A5FA', 'fill-opacity': n ? 0.7 : 0.15 }));
  });
  stats.forEach(([label, value], k) => {
    const x = 1400 + (k % 3) * 160;
    const y = k < 3 ? 124 : 166;
    g.append(el('text', { x, y, fill: '#C9D1DC', 'font-size': 12 }, label),
      el('text', { x, y: y + 20, fill: '#FFFFFF', 'font-size': 15, 'font-family': MONO, 'font-weight': 700 }, String(value)));
  });
  svg.append(g);
}

function flow(svg, m, top) {
  m.mates.forEach((dashed, k) => {
    const y = 420 + (k * 330) / Math.max(m.mates.length - 1, 1);
    const line = el('path', { d: `M80,${y.toFixed(0)} C300,${y.toFixed(0)} 400,540 560,540`, stroke: dashed ? '#9AA4B2' : '#E8ECF2', 'stroke-width': 2, 'stroke-opacity': 0.35, fill: 'none' });
    if (dashed) line.setAttribute('stroke-dasharray', '6 8');
    svg.append(line);
  });
  svg.append(el('path', { d: 'M80,540 L1500,540', stroke: GREY, 'stroke-width': 3, 'stroke-opacity': 0.6, fill: 'none' }));
  // The track is lit up to the furthest step reached, as craft-watch lights it (a step can be skipped:
  // a commit pushed directly has no review, yet it is in the project).
  const xs = [80, ...STATIONS_X];
  const reached = Math.max(0, ...m.steps.slice(1, 5).map((s, k) => (s.lit ? k + 1 : 0)));
  for (let k = 1; k <= reached; k++) {
    const d = `M${xs[k - 1]},540 L${xs[k]},540`;
    const colour = k >= 4 ? '#60A5FA' : '#22C55E';
    svg.append(el('path', { d, stroke: colour, 'stroke-width': 4, fill: 'none', filter: 'url(#bloom)' }),
      el('path', { d, stroke: colour, 'stroke-width': 4, fill: 'none' }));
  }
  svg.append(el('circle', { cx: 80, cy: 540, r: 9, fill: m.hollow ? 'none' : '#FFFFFF', stroke: '#C9D1DC', 'stroke-width': 1.5 }));
  if (m.ring) svg.append(el('circle', { cx: 80, cy: 540, r: 18, fill: 'none', stroke: '#EF4444', 'stroke-width': 2.5 }));
  if (m.retried) {  // craft-watch's loop back from the robots to the start: a check failed, was retried, then passed
    svg.append(el('path', { d: 'M900,540 C840,420 690,400 600,470 C560,500 540,540 560,540', stroke: '#EF4444', 'stroke-width': 2, 'stroke-opacity': 0.8, 'stroke-dasharray': '5 7', fill: 'none' }),
      el('text', { x: 760, y: 412, fill: '#FCA5A5', 'font-size': 15, 'font-weight': 700, 'text-anchor': 'middle' }, 'a check failed → retried → passed'));
  }
  STATIONS_X.forEach((x, k) => {
    const s = m.steps[k + 1];
    svg.append(el('circle', { cx: x, cy: 540, r: 9, fill: s.red ? '#EF4444' : s.lit ? '#22C55E' : m.closed ? '#6B7585' : GREY, stroke: '#0B0D12', 'stroke-width': 2 }));
  });
  const lit = m.steps[5].lit ? '#E8ECF2' : GREY;
  if (m.badge === 'laptop') {  // step 6 as craft-watch draws it: a laptop, with a check once the change is in a version
    svg.append(el('rect', { x: 1714, y: 504, width: 96, height: 62, rx: 6, fill: 'none', stroke: lit, 'stroke-width': 3 }),
      el('path', { d: 'M1700,578 h124 l-10,12 h-104 z', fill: 'none', stroke: lit, 'stroke-width': 3, 'stroke-linejoin': 'round' }));
    if (m.steps[5].lit) svg.append(el('path', { d: 'M1748,536 l10,10 l18,-20', fill: 'none', stroke: '#22C55E', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  } else {  // a badge with a check mark when the contribution is part of the project
    svg.append(el('rect', { x: 1722, y: 500, width: 80, height: 80, rx: 18, fill: 'none', stroke: lit, 'stroke-width': 3 }));
    if (m.steps[5].lit) svg.append(el('path', { d: 'M1742,542 l14,14 l26,-30', fill: 'none', stroke: '#22C55E', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  }
  // When the pills take more rows, the title moves down; the step labels move down with it, so they never meet.
  const shift = Math.max(0, top + 50 - 262);
  const at = [[56, Math.max(300, top + 110), 'start'], [560, 262 + shift, 'middle'], [900, 262 + shift, 'middle'], [1200, 350 + shift, 'middle'], [1500, 262 + shift, 'middle'], [1762, 350 + shift, 'middle']];
  m.steps.forEach((s, k) => {
    const [x, y, anchor] = at[k];
    svg.append(el('text', { x, y, 'text-anchor': anchor, fill: '#E8ECF2', 'font-size': 20, 'font-weight': 800 }, s.title));
    const text = s.sub.length > 38 ? `${s.sub.slice(0, 37)}…` : s.sub;  // the full text is in its tooltip
    const sub = el('text', { x, y: y + 27, 'text-anchor': anchor, fill: '#8A93A3', 'font-size': 13, 'font-weight': 600, 'font-family': MONO }, text);
    sub.append(el('title', {}, s.sub));
    if (s.href) { const a = el('a', { href: s.href }); a.append(sub); svg.append(a); } else svg.append(sub);
  });
  svg.append(el('text', { x: 1200, y: 728, fill: '#9AA4B2', 'font-size': 15, 'font-weight': 700, 'text-anchor': 'middle', 'letter-spacing': 1 }, m.strip.title));
  if (!m.strip.points.length) {
    svg.append(el('text', { x: 1200, y: 770, fill: '#9AA4B2', 'font-size': 14, 'text-anchor': 'middle' }, m.strip.empty));
  } else {
    svg.append(el('line', { x1: 900, y1: 770, x2: 1500, y2: 770, stroke: GREY, 'stroke-width': 3 }));
    m.strip.points.forEach((pt, k) => {
      const cx = m.strip.points.length === 1 ? 1200 : 900 + (k * 600) / (m.strip.points.length - 1);
      const a = el('a', { href: pt.href });
      a.append(el('circle', { cx, cy: 770, r: pt.me ? 11 : 7, fill: '#0B0D12', stroke: pt.me ? '#22C55E' : '#E8ECF2', 'stroke-width': pt.me ? 4 : 3 }),
        el('text', { x: cx, y: 806, fill: pt.me ? '#86EFAC' : '#C9D1DC', 'font-size': 14, 'font-weight': 700, 'text-anchor': 'middle', 'font-family': MONO }, pt.label),
        el('title', {}, pt.title));
      svg.append(a);
    });
  }
  svg.append(el('text', { x: 56, y: 880, fill: '#FFFFFF', 'font-size': 20, 'font-weight': 800 }, m.counts[0]),
    el('text', { x: 56, y: 904, fill: '#8A93A3', 'font-size': 12, 'font-family': MONO }, m.counts[1]));
}

function xray(svg, { caption, lines }) {
  const x = 1560;
  const y = 600;
  const box = el('g', {});
  box.append(el('rect', { x, y, width: 340, height: 60 + lines.length * 22, rx: 14, fill: 'rgba(11,13,18,0.94)', stroke: '#7C3AED', 'stroke-width': 2 }),
    el('rect', { x: x + 16, y: y + 14, width: 74, height: 24, rx: 6, fill: '#7C3AED' }),
    el('text', { x: x + 53, y: y + 31, fill: '#FFFFFF', 'font-size': 12, 'font-weight': 800, 'text-anchor': 'middle' }, 'X-RAY'),
    el('text', { x: x + 100, y: y + 31, fill: '#8A93A3', 'font-size': 12 }, caption));
  let row = y + 60;
  for (const [icon, text] of lines) {
    if (icon === 'head') { row += 6; box.append(el('text', { x: x + 16, y: row, fill: '#9AA4B2', 'font-size': 11, 'font-weight': 800, 'letter-spacing': 1 }, text)); row += 20; continue; }
    const colour = icon === '✓' ? '#22C55E' : icon === '⚑' ? '#FB923C' : icon === '·' ? '#9AA4B2' : '#FACC15';
    box.append(el('text', { x: x + 16, y: row, fill: colour, 'font-size': 13, 'font-weight': 800 }, icon),
      el('text', { x: x + 34, y: row, fill: '#E8ECF2', 'font-size': 13 }, text.length > 44 ? `${text.slice(0, 43)}…` : text));
    row += 22;
  }
  svg.append(box);
}

function legend(svg, list) {
  let x = 80;
  for (const [colour, label, ring] of list) {
    svg.append(ring ? el('circle', { cx: x, cy: 1036, r: 6, fill: 'none', stroke: colour, 'stroke-width': 1.5 }) : el('circle', { cx: x, cy: 1036, r: 6, fill: colour }),
      el('text', { x: x + 14, y: 1041, fill: '#C9D1DC', 'font-size': 14, 'font-weight': 700 }, label));
    x += label.length * 8.4 + 52;
  }
}

// m: { brand, chips, tabs, speed (or null), title, titleHref (or null), reason, steps[6], mates, hollow, ring, retried, closed, badge,
//      strip { title, points, empty }, counts [line, note], xray (or null), headline, legend }
export function drawHero(svg, m) {
  svg.replaceChildren();
  const defs = el('defs', {});
  // The glow's area is the whole picture, not the shape's box: a straight line's box has no height, and a
  // filter measured on it draws nothing (craft-watch's lit track does not show for this reason).
  const bloom = el('filter', { id: 'bloom', filterUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1920, height: 1080 });
  bloom.append(el('feGaussianBlur', { stdDeviation: 7 }));
  const nebula = el('radialGradient', { id: 'nebula' });
  nebula.append(el('stop', { offset: 0, 'stop-color': '#7C3AED', 'stop-opacity': 0.18 }), el('stop', { offset: 1, 'stop-color': '#7C3AED', 'stop-opacity': 0 }));
  defs.append(bloom, nebula);
  svg.append(defs, el('ellipse', { cx: 1050, cy: 540, rx: 550, ry: 320, fill: 'url(#nebula)' }));
  const title = el('text', { x: 56, y: 70, fill: '#E8ECF2', 'font-size': 26, 'font-weight': 800, 'letter-spacing': 1 }, 'OPEN');
  title.append(el('tspan', { fill: '#A78BFA' }, ' ORBIT'));
  svg.append(title, el('circle', { cx: 262, cy: 64, r: 5, fill: '#9AA4B2' }),
    el('text', { x: 274, y: 69, fill: '#C9D1DC', 'font-size': 14, 'font-weight': 700 }, m.brand));
  chips(svg, m.chips, Math.max(470, 274 + m.brand.length * 8 + 28));
  const bottom = tabs(svg, m.tabs, m.speed ? 1160 : 1860);
  if (m.speed) speed(svg, m.speed);
  const top = Math.max(186, bottom + 34);
  // The title links to the contribution's own page on its tracker (pull request, issue, bug or commit).
  const heading = el('text', { x: 56, y: top, fill: '#FFFFFF', 'font-size': 20, 'font-weight': 800 }, m.title.length > 90 ? `${m.title.slice(0, 89)}…` : m.title);
  if (m.titleHref) { heading.append(el('title', {}, 'Open it on the tracker')); const a = el('a', { href: m.titleHref }); a.append(heading); svg.append(a); } else svg.append(heading);
  svg.append(el('text', { x: 56, y: top + 24, fill: '#9AA4B2', 'font-size': 14 }, m.reason));
  flow(svg, m, top);
  if (m.xray) xray(svg, m.xray);
  svg.append(el('text', { x: 960, y: 960, 'text-anchor': 'middle', fill: '#FFFFFF', 'font-size': 34, 'font-weight': 800, 'letter-spacing': -0.5 }, m.headline));
  legend(svg, m.legend);
}
