// The landing page: the headline over the map, who is waiting on whom, this week's changes, the projects.
// Its own file because it is the one page that summarises everything; each number on it is counted
// from data/contributions.json in the browser, as craft-watch's landing page counts from its data.
// The calm view / watching view, the modes, the play-head and the fixed 1920x1080 stage scaled to the
// window follow craft-watch (site/app.js, site/landing.js), MIT License: see LICENSES/craft-watch-MIT.txt.
import { renderChrome, renderError } from './chrome.js';
import { loadData } from './data.js';
import { $, agoText, dayText, el, link, svgEl } from './dom.js';
import { countBy, journeyHref, projectHref, projects, waitingText } from './items.js';
import { drawMap, END_X, shortName, showUntil, X0 } from './sky-map.js';
import { drawPinned } from './pinned.js';
import { makeZoom } from './zoom.js';
import { plainTitle } from './plain.js';
import { burst, burstText, busiestDay } from './facts.js';
import { mineGroups, mineHero, mineSections } from './mine.js';
import { KINDS, plural, WAITING } from './wording.js';

const WEEK = 7 * 24 * 3600e3;
const SHOWN = 6;          // per group; the rest are one click away in the filtered list
const REPLAY_MS = 30e3;   // the whole history, swept left to right at an even pace
const params = new URLSearchParams(location.search);
// Replays, as craft-watch's: the last 7 days, the last 30 days (each on a plain time scale), or all of it.
const WINDOWS = { week: 7 * 24 * 3600e3, month: 30 * 24 * 3600e3 };
const REPLAYS = { week: 'the last 7 days', month: 'the last 30 days', replay: 'all of it' };
const view = { data: null, groups: [], map: null, mode: REPLAYS[params.get('mode')] ? params.get('mode') : 'live',
  showAll: params.get('projects') === 'all', active: params.get('active') === '1', collapse: params.get('collapse') === '1', mine: params.get('view') === 'mine', headline: undefined, x: END_X, last: 0, looping: false };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const zoom = makeZoom($('#space'), () => $('#hero').classList.contains('watching'),
  (k, vb) => {
    $('#zoom-level').textContent = `${k.toFixed(1)}×`;
    $('#zoom-reset').disabled = k === 1;
    if (view.map) drawPinned(view.map, vb);  // dates and names follow every zoom and drag
  });
const bigFmt = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const stampFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

function facts(data) {
  const open = data.items.filter((i) => i.state === 'open');
  const waiting = countBy(open, 'waiting_on');
  const merged = data.items.filter((i) => i.merged_at).sort((a, b) => b.merged_at.localeCompare(a.merged_at));
  const out = Object.keys(WAITING).filter((k) => k !== 'nobody' && waiting[k])
    .map((k) => [WAITING[k], plural(waiting[k], 'contribution')]);
  if (merged.length) out.push(['Latest merge', `${shortName(merged[0].project)} #${merged[0].number}, ${dayText(merged[0].merged_at)}`]);
  // craft-watch's facts: the busiest day, and a merge burst when there is one.
  const events = data.items.flatMap((i) => [i.created_at, i.merged_at, i.closed_at]).filter(Boolean).map(Date.parse);
  const busy = busiestDay(events);
  if (busy) out.push(['Busiest day', `${busy.text} sent, merged or closed`]);
  const b = burst(merged.map((i) => Date.parse(i.merged_at)));
  if (b) out.push(['Merge burst', burstText(b, 'merged')]);
  return out;
}

function rotate(list) {
  let index = 0;
  const show = () => {
    const [label, text] = list[index % list.length];
    $('#fact-label').textContent = label;
    $('#fact-text').textContent = text;
    index += 1;
  };
  if (!list.length) return;
  show();
  if (list.length > 1 && !reduced) setInterval(show, 4000);
}

function renderHero(data, groups) {
  const states = countBy(data.items, 'state');
  const first = data.items.map((i) => i.created_at).sort()[0];
  $('#total').textContent = data.items.length;
  $('#projects').textContent = groups.length;
  $('#summary').textContent = `${states.merged ?? 0} merged · ${states.open ?? 0} open · ${states.closed ?? 0} closed · since ${dayText(first)} · from public trackers`;
  rotate(facts(data));
  const kinds = countBy(data.items, 'kind');
  const waiting = countBy(data.items.filter((i) => i.state === 'open'), 'waiting_on');
  $('#totals').replaceChildren(...[
    [kinds.pull_request ?? 0, 'pull requests'], [kinds.issue ?? 0, 'issues'], [kinds.bug ?? 0, 'bug reports'],
    [states.merged ?? 0, 'merged'], [states.open ?? 0, 'open'], [waiting.author ?? 0, 'waiting on me'],
  ].map(([n, label]) => { const s = el('span'); s.append(el('strong', {}, n), ` ${label}`); return s; }));
}

// The sentence for one contribution: its title (to its journey), where it went, its number, who acts next.
function sentence(item, tail) {
  const li = el('li');
  li.append(el('a', { href: journeyHref(item), title: item.title }, plainTitle(item.title)), ' — ',
    el('a', { href: projectHref(item.project) }, shortName(item.project)), ` ${KINDS[item.kind]} `,
    link(item.url, `#${item.number}`), ` · ${tail}`);
  return li;
}

function renderWaiting(data) {
  const open = data.items.filter((i) => i.state === 'open');
  const box = $('#waiting');
  box.replaceChildren();
  for (const who of ['author', 'maintainers', 'reviewers']) {
    const list = open.filter((i) => i.waiting_on === who);
    const ul = el('ul', { class: 'list' });
    if (!list.length) ul.append(el('li', { class: 'note' }, 'Nothing.'));
    for (const item of list.slice(0, SHOWN)) ul.append(sentence(item, item.waiting_reason.replace(/^open: /, 'status ')));
    box.append(el('h3', { class: `group ${who}` }, `${WAITING[who]} (${list.length})`), ul);
    if (list.length > SHOWN) {
      const more = el('p', { class: 'more' });
      more.append(el('a', { href: `journey.html?waiting=${who}#all` }, `All ${list.length} →`));
      box.append(more);
    }
  }
}

function renderNews(data) {
  const recent = data.items.filter((i) => Date.parse(data.generated_at) - Date.parse(i.updated_at) < WEEK).slice(0, 10);
  $('#news').replaceChildren(...(recent.length ? recent.map((i) => sentence(i, `${waitingText(i)} · ${agoText(i.updated_at)}`))
    : [el('li', { class: 'note' }, 'No changes on any tracker in the last 7 days.')]));
}

// "My projects": the same hero, map and sections, filled from the owner's own repositories (mine.js).
function renderMine(data, groups) {
  const h = mineHero(data, groups);
  document.title = 'Contrib Watch · My projects';
  $('.head-1').textContent = h.head1;
  $('#total').textContent = h.total;
  $('#total-word').textContent = h.totalWord;
  $('#projects').textContent = h.projects;
  $('#projects-word').textContent = h.projectsWord;
  $('#summary').textContent = data.projects.length ? h.summary : 'No projects are listed yet: add them to my_projects in collector/config.json.';
  $('.src-link').textContent = 'Every project, one page each →';
  $('.src-link').setAttribute('href', 'project.html?view=mine');
  rotate(h.facts);
  $('#totals').replaceChildren(...h.totals.map(([n, label]) => { const s = el('span'); s.append(el('strong', {}, n), ` ${label}`); return s; }));
  view.headline = h.headline;
  mineSections(data, groups);
}

function renderPick(groups) {
  $('#pick-row').replaceChildren(...groups.map((p) => el('a', { class: 'pick-app', href: projectHref(p.name), title: p.name }, `${shortName(p.name)} · ${p.items.length}`)));
}

// "Active only": contributions with any activity on their tracker in the last 30 days (sent, updated,
// merged, closed), the projects that have one, and only the days on which something happened.
const ACTIVE_MS = 30 * 24 * 3600e3;
function isActive(item, end) {
  const last = Math.max(...[item.created_at, item.updated_at, item.merged_at, item.closed_at].filter(Boolean).map(Date.parse));
  return end - last <= ACTIVE_MS;
}

function shownGroups() {
  if (!view.active) return view.groups;
  const end = Date.parse(view.data.generated_at);
  return view.groups.map((g) => ({ ...g, items: g.items.filter((i) => isActive(i, end)) }))
    .filter((g) => g.items.length).sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name));
}

const replaying = () => view.mode !== 'live';

// In a window replay only what was active in the window is drawn, as craft-watch draws its windows.
function windowed(groups) {
  const since = WINDOWS[view.mode] ? Date.parse(view.data.generated_at) - WINDOWS[view.mode] : null;
  if (!since) return { groups, since };
  const last = (i) => Math.max(...[i.created_at, i.updated_at, i.merged_at, i.closed_at].filter(Boolean).map(Date.parse));
  return { since, groups: groups.map((g) => ({ ...g, items: g.items.filter((i) => last(i) >= since) })).filter((g) => g.items.length) };
}

function draw() {
  const { groups, since } = windowed(shownGroups());
  view.map = drawMap($('#space'), view.data, groups, { showAll: view.showAll, days: view.collapse, since: view.collapse ? null : since, headline: view.headline });
  view.emptyMap = !groups.length;
  if (!groups.length) {  // a window with nothing in it says so, rather than show an empty sky
    const lines = since ? ['Nothing happened', `in ${REPLAYS[view.mode]}.`] : ['Nothing to show', 'with these settings.'];
    lines.forEach((line, k) => $('#space').append(svgEl('text', { x: 960, y: 500 + k * 40, 'text-anchor': 'middle', fill: '#C9D1DC', 'font-size': 30, 'font-weight': 700 }, line)));
  }
  $('#active').setAttribute('aria-pressed', String(view.active));
  $('#collapse').setAttribute('aria-pressed', String(view.collapse));
  $('#space').classList.toggle('replay', replaying());
  const more = $('#more');
  const others = groups.length - 8;
  more.hidden = others <= 0;
  more.textContent = view.showAll ? 'Show 8 main projects' : `+${others} more projects`;
  more.setAttribute('aria-expanded', String(view.showAll));
  zoom.apply();  // drawing resets the viewBox; keep the reader's zoom and place
  show();
}

function show() {
  showUntil(view.map, view.x);
  view.map.head.style.display = replaying() ? '' : 'none';
  const big = $('#bigclock');
  big.hidden = !replaying();
  if (replaying()) {
    big.textContent = (WINDOWS[view.mode] ? stampFmt : bigFmt).format(view.map.scale.t(view.x));
    const pace = view.collapse ? 'each day at the same pace' : WINDOWS[view.mode] ? 'time at an even pace' : 'each stretch of the time scale at the same pace';
    $('#clock').textContent = `Replay · ${REPLAYS[view.mode]} in 30 s · ${describe()} · ${pace}`;
  } else {
    $('#clock').textContent = `Now · ${describe()} · collected ${agoText(view.data.generated_at)}`;
  }
}

function describe() {
  return [view.mine ? 'my projects' : 'contributions', view.active ? 'active in the last 30 days' : 'everything', view.collapse && 'empty days collapsed'].filter(Boolean).join(' · ');
}

function frame(now) {
  const elapsed = now - view.last;
  view.last = now;
  if (!replaying()) { view.looping = false; return; }
  view.x += (elapsed / REPLAY_MS) * (END_X - X0);
  if (view.x > END_X + 40) view.x = X0 - 10;  // a short rest on "now", then loop
  show();
  requestAnimationFrame(frame);
}

function writeUrl() {
  const q = new URLSearchParams();
  if (view.mine) q.set('view', 'mine');
  if (replaying()) q.set('mode', view.mode);
  if (view.showAll) q.set('projects', 'all');
  if (view.active) q.set('active', '1');
  if (view.collapse) q.set('collapse', '1');
  const text = q.toString();
  history.replaceState(null, '', text ? `?${text}` : location.pathname);
}

function setMode(mode) {
  view.mode = mode;
  view.x = mode !== 'live' && !reduced ? X0 - 10 : END_X;
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  writeUrl();
  if (!view.data) return;
  draw();
  if (mode !== 'live' && !reduced && !view.looping) {
    view.looping = true;
    view.last = performance.now();
    requestAnimationFrame(frame);
  }
}

function setWatching(on, mode = 'live') {
  $('#hero').classList.toggle('watching', on);
  fitStage();
  setMode(on ? mode : 'live');
}

// The stage is a fixed 1920x1080 canvas; scale it to fit whatever window it is in. On a phone's map view it
// keeps the screen's height instead (below the controls' row) and is swiped sideways, opening at "now".
const PHONE = 700;
function fitStage() {
  const phoneMap = innerWidth <= PHONE && $('#hero').classList.contains('watching');
  const s = phoneMap ? Math.max(0.3, (innerHeight - 56) / 1080) : Math.min(innerWidth / 1920, innerHeight / 1080);
  const root = document.documentElement.style;
  root.setProperty('--scale', String(s));
  root.setProperty('--stage-left', `${phoneMap ? 0 : (innerWidth - 1920 * s) / 2}px`);
  root.setProperty('--stage-top', `${phoneMap ? 0 : (innerHeight - 1080 * s) / 2}px`);
  // Open at "now" (the right end); an empty map opens at its middle, where it says why it is empty.
  if (phoneMap) requestAnimationFrame(() => { const v = $('.viewport'); v.scrollLeft = view.emptyMap ? (v.scrollWidth - v.clientWidth) / 2 : v.scrollWidth; });
}

loadData().then((data) => {
  view.data = data;
  data.projects = data.projects ?? [];
  for (const a of document.querySelectorAll('[data-view]')) a.setAttribute('aria-current', String((a.dataset.view === 'mine') === view.mine));
  if (view.mine) {
    const failed = new Set(data.sources.filter((s) => !s.ok).map((s) => s.name));
    view.groups = mineGroups(data).map((g) => ({ ...g, stale: failed.has('projects') }));
    renderMine(data, view.groups);
  } else {
    const failed = new Set(data.sources.filter((s) => !s.ok).map((s) => s.name));
    view.groups = projects(data.items).map((g) => ({ ...g, stale: g.items.every((i) => failed.has(i.source)) }));
    renderHero(data, view.groups);
    renderWaiting(data);
    renderNews(data);
    renderPick(view.groups);
  }
  renderChrome(data);
  $('#bar-status').textContent = $('#status').textContent;
  $('#bar-status').className = $('#status').className;
  if (replaying() || view.showAll || view.active || view.collapse) setWatching(true, view.mode);
  else setMode('live');
}).catch(renderError);

for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => setMode(b.dataset.mode));
$('#more').addEventListener('click', () => { view.showAll = !view.showAll; writeUrl(); draw(); });
$('#active').addEventListener('click', () => { view.active = !view.active; setMode(view.mode); });
$('#collapse').addEventListener('click', () => { view.collapse = !view.collapse; setMode(view.mode); });
$('#watch').addEventListener('click', () => setWatching(true, 'live'));
$('#watch-replay').addEventListener('click', () => setWatching(true, 'replay'));
$('#unwatch').addEventListener('click', () => { view.showAll = false; view.active = false; view.collapse = false; zoom.reset(); setWatching(false); });
$('#zoom-in').addEventListener('click', () => zoom.zoomIn());
$('#zoom-out').addEventListener('click', () => zoom.zoomOut());
$('#zoom-reset').addEventListener('click', () => zoom.reset());
addEventListener('resize', fitStage);
fitStage();
