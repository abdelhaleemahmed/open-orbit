// The journey page's hero: one contribution's six steps, from being sent to being part of the project.
// Its own file because it is the page's centre piece; list.js below only chooses the contribution.
// The drawing is craft-watch's journey hero (site/journey.js: heroChips, heroTabs, heroSpeed, heroFlow,
// heroXray, heroLegend, renderHero), Copyright (c) 2026 Overprivileged, MIT License: see
// LICENSES/craft-watch-MIT.txt. Its steps are a contribution's, read from the record's own fields: a step
// the tracker says nothing about is "not reported"; nothing is guessed. Releases are not collected, so
// steps 5 and 6 are "linked to its report" and "in the project" rather than "in a version" and "installed".
import { agoText, dayText, svgEl as el } from './dom.js';
import { journeyHref, waitingText } from './items.js';
import { COLOURS, shortName } from './sky-map.js';
import { KINDS, TRACKERS } from './wording.js';
import { related } from './links.js';

const MONO = 'JetBrains Mono, ui-monospace, monospace';
const DAY = 24 * 3600e3;
const STATIONS_X = [560, 900, 1200, 1500];
const GREY = '#3A4252';
const failing = (i) => (i.checks === 'FAILURE' || i.checks === 'ERROR') && i.merge_state !== 'UNSTABLE';
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

// The six steps, plain or technical, and which of them the contribution has reached.
function steps(i, items, technical) {
  const rel = related(i, items);
  const fixes = rel.filter((r) => r.role === 'fixed by');
  const fixedBy = fixes.map((r) => r.item).filter(Boolean);
  const reportTo = rel.find((r) => r.role === 'fixes');
  const done = i.state === 'merged' ? `part of ${shortName(i.project)} since ${dayText(i.merged_at)}`
    : i.state === 'closed' ? `closed ${dayText(i.closed_at)}${i.kind === 'pull_request' ? ', not added' : ''}` : waitingText(i);
  if (i.kind === 'pull_request') {
    const reviewed = Boolean(i.approvals || i.review);
    return [
      { title: '1 · I send a change', sub: technical ? `#${i.number} · ${i.created_at}` : `sent ${dayText(i.created_at)}`, lit: true },
      { title: '2 · Checked by people', lit: reviewed && i.review !== 'CHANGES_REQUESTED', red: i.review === 'CHANGES_REQUESTED',
        sub: technical ? `review ${i.review ?? 'not reported'} · ${plural(i.approvals ?? 0, 'approval')}`
          : i.review === 'CHANGES_REQUESTED' ? 'changes asked for' : i.approvals ? `${plural(i.approvals, 'approval')} recorded` : 'no approval recorded' },
      { title: '3 · Tested by robots', lit: i.checks === 'SUCCESS' || (Boolean(i.checks) && !failing(i)), red: failing(i),
        sub: technical ? `checks ${i.checks ?? 'none'} · merge state ${i.merge_state ?? 'not reported'}`
          : i.checks === 'SUCCESS' ? 'all robot checks passed' : failing(i) ? 'robot checks failing'
            : i.checks ? (i.merge_state === 'UNSTABLE' ? 'a check that is not required failed' : 'robot checks running') : 'no robot checks reported' },
      { title: '4 · Added to the project', lit: i.state === 'merged',
        sub: i.state === 'merged' ? `added ${dayText(i.merged_at)}` : i.state === 'closed' ? 'closed, not added'
          : technical ? `mergeable ${i.mergeable ?? 'not reported'}` : 'not added yet' },
      { title: '5 · Linked to its report', lit: Boolean(reportTo), link: reportTo,
        sub: reportTo ? `fixes ${reportTo.item ? `${shortName(reportTo.item.project)} #${reportTo.item.number}` : reportTo.id}` : 'no report linked' },
      { title: '6 · In the project', lit: i.state === 'merged', sub: done },
    ];
  }
  const fixAdded = fixedBy.filter((x) => x.state === 'merged');
  return [
    { title: `1 · I report ${i.kind === 'bug' ? 'a bug' : 'an issue'}`, sub: technical ? `#${i.number} · ${i.created_at}` : `reported ${dayText(i.created_at)}`, lit: true },
    { title: '2 · Read by the team', lit: Boolean(i.comments) || Boolean(i.status_text && i.status_text !== 'New'),
      sub: i.status_text ? `status: ${i.status_text}` : i.comments ? `${plural(i.comments, 'comment')}` : 'no answer recorded' },
    { title: '3 · A fix is sent', lit: fixes.length > 0, link: fixes[0],
      sub: fixes.length ? `fix: ${fixes[0].item ? `${shortName(fixes[0].item.project)} #${fixes[0].item.number}` : fixes[0].id}` : 'no fix linked' },
    { title: '4 · The fix is added', lit: fixAdded.length > 0,
      sub: fixAdded.length ? `merged ${dayText(fixAdded[0].merged_at)}` : fixes.length ? 'not merged yet' : 'no fix linked' },
    { title: '5 · Status now', lit: i.state !== 'open', sub: technical ? `state ${i.state} · ${i.status_text ?? 'no status text'}` : (i.status_text ?? i.state) },
    { title: '6 · Closed', lit: i.state !== 'open', sub: done },
  ];
}

function chips(svg, items, end, start) {
  const week = items.filter((i) => end - Date.parse(i.updated_at) < 7 * DAY).length;
  const merge = items.filter((i) => i.merged_at).map((i) => (Date.parse(i.merged_at) - Date.parse(i.created_at)) / DAY).sort((a, b) => a - b);
  const median = merge.length ? merge[Math.floor((merge.length - 1) / 2)] : null;
  const mine = items.filter((i) => i.state === 'open' && i.waiting_on === 'author').length;
  let x = start;
  for (const [label, value, colour] of [['changes this week', String(week), '#FFFFFF'],
    ['from sent to merged', median === null ? 'none yet' : `~${median < 1 ? '<1' : Math.round(median)} d`, '#BFDBFE'],
    ['waiting on me', String(mine), '#FCA5A5']]) {
    const width = (label.length + value.length) * 8.6 + 52;
    svg.append(el('rect', { x, y: 36, width, height: 34, rx: 17, fill: 'rgba(20,24,33,0.9)', stroke: '#262C38' }));
    const line = el('text', { x: x + 18, y: 58, fill: '#C9D1DC', 'font-size': 15, 'font-weight': 700 }, `${label} `);
    line.append(el('tspan', { fill: colour, 'font-family': MONO }, value));
    svg.append(line);
    x += width + 12;
  }
}

// One pill per project, in the landing map's colours; the chosen contribution's project is filled.
function tabs(svg, groups, current, right) {
  let x = 56;
  let y = 92;
  groups.forEach((g, index) => {
    const colour = COLOURS[index % COLOURS.length];
    const name = shortName(g.name);
    const width = name.length * 8.4 + 28;
    if (x + width > right) { x = 56; y += 36; }
    const on = g.name === current;
    const a = el('a', { href: `journey.html?project=${encodeURIComponent(g.name)}#all` });
    a.append(el('rect', { x, y, width, height: 28, rx: 14, fill: on ? colour : 'rgba(11,13,18,0.85)', stroke: colour, 'stroke-width': 1.2 }),
      el('text', { x: x + width / 2, y: y + 19, 'text-anchor': 'middle', fill: on ? '#0B0D12' : colour, 'font-size': 13, 'font-weight': 800 }, name),
      el('title', {}, g.name));
    svg.append(a);
    x += width + 8;
  });
  return y + 28;
}

function speed(svg, items, end) {
  const g = el('g', {});
  g.append(el('rect', { x: 1210, y: 92, width: 660, height: 110, rx: 12, fill: 'rgba(11,13,18,0.9)', stroke: '#262C38' }),
    el('text', { x: 1232, y: 120, fill: '#9AA4B2', 'font-size': 12, 'font-weight': 800, 'letter-spacing': 1 }, 'SPEED · 7 DAYS'));
  const counts = [...Array(7)].map((_, k) => {
    const to = end - (6 - k) * DAY;
    return items.filter((i) => { const t = Date.parse(i.created_at); return t > to - DAY && t <= to; }).length;
  });
  const max = Math.max(1, ...counts);
  counts.forEach((n, k) => {
    const h = Math.max(2, (n / max) * 40);
    g.append(el('rect', { x: 1232 + k * 14, y: 190 - h, width: 9, height: h, rx: 2, fill: '#60A5FA', 'fill-opacity': n ? 0.7 : 0.15 }));
  });
  const inWeek = (iso) => iso && end - Date.parse(iso) < 7 * DAY;
  const stats = [[1400, 124, 'sent / week', items.filter((i) => inWeek(i.created_at)).length],
    [1560, 124, 'merged / week', items.filter((i) => inWeek(i.merged_at)).length],
    [1720, 124, 'closed / week', items.filter((i) => i.state === 'closed' && inWeek(i.closed_at)).length],
    [1400, 166, 'open now', items.filter((i) => i.state === 'open').length],
    [1560, 166, 'projects', new Set(items.map((i) => i.project)).size],
    [1720, 166, 'trackers', new Set(items.map((i) => i.tracker)).size]];
  for (const [x, y, label, value] of stats) {
    g.append(el('text', { x, y, fill: '#C9D1DC', 'font-size': 12 }, label),
      el('text', { x, y: y + 20, fill: '#FFFFFF', 'font-size': 15, 'font-family': MONO, 'font-weight': 700 }, String(value)));
  }
  svg.append(g);
}

function flow(svg, i, items, technical, top) {
  const list = steps(i, items, technical);
  const mates = items.filter((x) => x.project === i.project && x.id !== i.id).slice(0, 7);
  mates.forEach((m, k) => {
    const y = 420 + (k * 330) / Math.max(mates.length - 1, 1);
    const line = el('path', { d: `M80,${y.toFixed(0)} C300,${y.toFixed(0)} 400,540 560,540`, stroke: m.kind === 'pull_request' ? '#E8ECF2' : '#9AA4B2', 'stroke-width': 2, 'stroke-opacity': 0.35, fill: 'none' });
    if (m.kind !== 'pull_request') line.setAttribute('stroke-dasharray', '6 8');
    svg.append(line);
  });
  svg.append(el('path', { d: 'M80,540 L1500,540', stroke: GREY, 'stroke-width': 3, 'stroke-opacity': 0.6, fill: 'none' }));
  const xs = [80, ...STATIONS_X];
  for (let k = 1; k < xs.length && list[k].lit; k++) {
    svg.append(el('path', { d: `M${xs[k - 1]},540 L${xs[k]},540`, stroke: k >= 4 ? '#60A5FA' : '#22C55E', 'stroke-width': 4, fill: 'none', filter: 'url(#bloom)' }));
  }
  svg.append(el('circle', { cx: 80, cy: 540, r: 9, fill: i.kind === 'pull_request' ? '#FFFFFF' : 'none', stroke: '#C9D1DC', 'stroke-width': 1.5 }));
  if (i.state === 'open' && i.waiting_on === 'author') svg.append(el('circle', { cx: 80, cy: 540, r: 18, fill: 'none', stroke: '#EF4444', 'stroke-width': 2.5 }));
  STATIONS_X.forEach((x, k) => {
    const s = list[k + 1];
    svg.append(el('circle', { cx: x, cy: 540, r: 9, fill: s.red ? '#EF4444' : s.lit ? '#22C55E' : i.state === 'closed' ? '#6B7585' : GREY, stroke: '#0B0D12', 'stroke-width': 2 }));
  });
  // Step 6: a badge with a check mark when the contribution is part of the project.
  const lit = list[5].lit ? '#E8ECF2' : GREY;
  svg.append(el('rect', { x: 1722, y: 500, width: 80, height: 80, rx: 18, fill: 'none', stroke: lit, 'stroke-width': 3 }));
  if (list[5].lit) svg.append(el('path', { d: 'M1742,542 l14,14 l26,-30', fill: 'none', stroke: '#22C55E', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  const at = [[56, Math.max(300, top + 110), 'start'], [560, 262, 'middle'], [900, 262, 'middle'], [1200, 350, 'middle'], [1500, 262, 'middle'], [1762, 350, 'middle']];
  list.forEach((s, k) => {
    const [x, y, anchor] = at[k];
    svg.append(el('text', { x, y, 'text-anchor': anchor, fill: '#E8ECF2', 'font-size': 20, 'font-weight': 800 }, s.title));
    const text = s.sub.length > 38 ? `${s.sub.slice(0, 37)}…` : s.sub;  // the full text is in its tooltip
    const sub = el('text', { x, y: y + 27, 'text-anchor': anchor, fill: '#8A93A3', 'font-size': 13, 'font-weight': 600, 'font-family': MONO }, text);
    sub.append(el('title', {}, s.sub));
    if (s.link?.item) { const a = el('a', { href: journeyHref(s.link.item) }); a.append(sub); svg.append(a); } else svg.append(sub);
  });
  const p = items.filter((x) => x.project === i.project).sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-6);
  svg.append(el('text', { x: 1200, y: 728, fill: '#9AA4B2', 'font-size': 15, 'font-weight': 700, 'text-anchor': 'middle', 'letter-spacing': 1 }, `${shortName(i.project).toUpperCase()} · LATEST CONTRIBUTIONS`));
  svg.append(el('line', { x1: 900, y1: 770, x2: 1500, y2: 770, stroke: GREY, 'stroke-width': 3 }));
  p.forEach((x, k) => {
    const cx = p.length === 1 ? 1200 : 900 + (k * 600) / (p.length - 1);
    const me = x.id === i.id;
    const a = el('a', { href: journeyHref(x) });
    a.append(el('circle', { cx, cy: 770, r: me ? 11 : 7, fill: '#0B0D12', stroke: me ? '#22C55E' : '#E8ECF2', 'stroke-width': me ? 4 : 3 }),
      el('text', { x: cx, y: 806, fill: me ? '#86EFAC' : '#C9D1DC', 'font-size': 14, 'font-weight': 700, 'text-anchor': 'middle', 'font-family': MONO }, `#${x.number}`),
      el('title', {}, x.title));
    svg.append(a);
  });
  const all = items.filter((x) => x.project === i.project);
  const n = (s) => all.filter((x) => x.state === s).length;
  svg.append(el('text', { x: 56, y: 880, fill: '#FFFFFF', 'font-size': 20, 'font-weight': 800 }, `In ${shortName(i.project)}: ${all.length} sent · ${n('merged')} merged · ${n('closed')} closed · ${n('open')} waiting`),
    el('text', { x: 56, y: 904, fill: '#8A93A3', 'font-size': 12, 'font-family': MONO }, 'lines: one per other contribution to this project · white = a pull request, grey = an issue or report'));
}

function xray(svg, i, items) {
  const rel = related(i, items);
  const yes = (v) => (v ? '✓' : '?');
  const pr = i.kind === 'pull_request';  // review, checks and merge fields exist only for pull requests
  const lines = [['head', 'THE CONTRIBUTION'],
    ...(!pr ? [] : [[yes(i.approvals), i.approvals ? `${plural(i.approvals, 'approval')} recorded` : 'approvals: not reported'],
    [i.review === 'CHANGES_REQUESTED' ? '⚑' : yes(i.review), `review decision: ${i.review ?? 'not reported'}`],
    [failing(i) ? '⚑' : yes(i.checks), `checks: ${i.checks ?? 'not reported'}`],
    [i.merge_state === 'UNSTABLE' ? '·' : yes(i.merge_state), `merge state: ${i.merge_state ?? 'not reported'}`],
    [i.mergeable === 'CONFLICTING' ? '⚑' : yes(i.mergeable), `mergeable: ${i.mergeable ?? 'not reported'}`]]),
    ['·', `${plural(i.comments ?? 0, 'comment')} · labels: ${i.labels.length ? i.labels.join(', ') : 'none'}`],
    ['head', 'THE RECORD'],
    ['·', `${TRACKERS[i.tracker]} ${KINDS[i.kind]} · ${i.id}`],
    ['·', `status as reported: ${i.status_text ?? 'none'}`],
    ['·', `last change ${agoText(i.updated_at)}`],
    ['head', 'LINKS'],
    ...(rel.length ? rel.map((r) => ['✓', `${r.role} ${r.item ? `${r.item.project} #${r.item.number}` : r.id}`]) : [['?', 'no links recorded']])];
  const x = 1560;
  const y = 600;
  const box = el('g', {});
  box.append(el('rect', { x, y, width: 340, height: 60 + lines.length * 22, rx: 14, fill: 'rgba(11,13,18,0.94)', stroke: '#7C3AED', 'stroke-width': 2 }),
    el('rect', { x: x + 16, y: y + 14, width: 74, height: 24, rx: 6, fill: '#7C3AED' }),
    el('text', { x: x + 53, y: y + 31, fill: '#FFFFFF', 'font-size': 12, 'font-weight': 800, 'text-anchor': 'middle' }, 'X-RAY'),
    el('text', { x: x + 100, y: y + 31, fill: '#8A93A3', 'font-size': 12 }, 'what the tracker says'));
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

function legend(svg) {
  let x = 80;
  for (const [colour, label, ring] of [['#FFFFFF', 'pull request'], ['#C9D1DC', 'issue or report (ring)', true], ['#22C55E', 'passed, added'],
    ['#EF4444', 'changes asked or checks failing'], ['#60A5FA', 'linked, in the project'], ['#6B7585', 'closed without merging']]) {
    svg.append(ring ? el('circle', { cx: x, cy: 1036, r: 6, fill: 'none', stroke: colour, 'stroke-width': 1.5 }) : el('circle', { cx: x, cy: 1036, r: 6, fill: colour }),
      el('text', { x: x + 14, y: 1041, fill: '#C9D1DC', 'font-size': 14, 'font-weight': 700 }, label));
    x += label.length * 8.4 + 52;
  }
}

// view: { plain, xray }; focus: { item, reason }.
export function renderHero(svg, data, groups, focus, view) {
  const technical = !view.plain || view.xray;
  const end = Date.parse(data.generated_at);
  svg.replaceChildren();
  const defs = el('defs', {});
  const bloom = el('filter', { id: 'bloom', x: '-50%', y: '-50%', width: '200%', height: '200%' });
  bloom.append(el('feGaussianBlur', { stdDeviation: 7 }));
  const nebula = el('radialGradient', { id: 'nebula' });
  nebula.append(el('stop', { offset: 0, 'stop-color': '#7C3AED', 'stop-opacity': 0.18 }), el('stop', { offset: 1, 'stop-color': '#7C3AED', 'stop-opacity': 0 }));
  defs.append(bloom, nebula);
  svg.append(defs, el('ellipse', { cx: 1050, cy: 540, rx: 550, ry: 320, fill: 'url(#nebula)' }));
  const title = el('text', { x: 56, y: 70, fill: '#E8ECF2', 'font-size': 26, 'font-weight': 800, 'letter-spacing': 1 }, 'CONTRIB');
  title.append(el('tspan', { fill: '#A78BFA' }, ' WATCH'));
  const i = focus.item;
  svg.append(title, el('circle', { cx: 318, cy: 64, r: 5, fill: '#9AA4B2' }),
    el('text', { x: 330, y: 69, fill: '#C9D1DC', 'font-size': 14, 'font-weight': 700 }, `${shortName(i.project)} · collected ${agoText(data.generated_at)}`));

  const brandLine = `${shortName(i.project)} · collected ${agoText(data.generated_at)}`;
  chips(svg, data.items, end, Math.max(470, 330 + brandLine.length * 8 + 28));
  const bottom = tabs(svg, groups, i.project, technical ? 1160 : 1860);
  if (technical) speed(svg, data.items, end);
  const top = Math.max(186, bottom + 34);
  const head = `${technical ? `#${i.number} ` : ''}${i.title}`;
  svg.append(el('text', { x: 56, y: top, fill: '#FFFFFF', 'font-size': 20, 'font-weight': 800 }, head.length > 90 ? `${head.slice(0, 89)}…` : head),
    el('text', { x: 56, y: top + 24, fill: '#9AA4B2', 'font-size': 14 }, focus.reason));
  flow(svg, i, data.items, technical, top);
  if (view.xray) xray(svg, i, data.items);
  svg.append(el('text', { x: 960, y: 960, 'text-anchor': 'middle', fill: '#FFFFFF', 'font-size': 34, 'font-weight': 800, 'letter-spacing': -0.5 }, 'One contribution, from idea to the project.'));
  legend(svg);
}
