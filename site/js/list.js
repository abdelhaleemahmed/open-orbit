// The journey page's start-up and its "All contributions" section: filters kept in the address, counters,
// the bars, the time slider, the rows and the day view; and which contribution the hero shows.
// Its own file because filtering is its own idea: the filters read and write the address bar
// (?q=&tracker=&state=&waiting=&project=&days=&id=), so any view can be shared, as craft-watch keeps its
// journey's filters in the URL. Layout and behaviour follow craft-watch (site/journey.js), MIT License:
// see LICENSES/craft-watch-MIT.txt. journey.js draws the hero; lanes.js the drawings below it.
import { renderChrome, renderError } from './chrome.js';
import { loadData } from './data.js';
import { $, el } from './dom.js';
import { projects, ref } from './items.js';
import { renderHero } from './journey.js';
import { dayView, drawLanes, drawSpeed, eventsOf, ROWS_MAX, stateAt } from './lanes.js';
import { shortName } from './sky-map.js';
import { dayScale } from './time-scales.js';
import { plural, TRACKERS, WAITING } from './wording.js';
import { mineCounters, mineFocus, mineItems, mineJourney, renderMineHero } from './journey-mine.js';
import { COLOURS } from './sky-map.js';
import { mineGroups } from './mine.js';
import { burst, burstText } from './facts.js';

const DAY = 24 * 3600e3;
const stamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
// mine: the owner's own projects (?view=mine), where the rows are commits and "merged" means "in a release".
const start = new URLSearchParams(location.search);
const view = { data: null, groups: [], items: [], plain: true, xray: false, shown: [], asOf: 0, scrub: null, f: null,
  mine: start.get('view') === 'mine' || start.has('mine') };
const noun = () => (view.mine ? 'change' : 'contribution');

function fromUrl() {
  const p = new URLSearchParams(location.search);
  return {
    q: p.get('q') ?? '', tracker: p.get('tracker') ?? '', waiting: p.get('waiting') ?? '',
    project: p.get('project') ?? '', range: p.get('range') ?? p.get('days') ?? '', day: p.get('day') ?? '', from: p.get('from') ?? '', to: p.get('to') ?? '',
    state: (p.get('state') ?? 'open,merged,closed').split(',').filter(Boolean), id: p.get('id'),
    who: (p.get('who') ?? 'human,bot,unknown').split(',').filter(Boolean),
  };
}

function toUrl(f) {
  const p = new URLSearchParams();
  if (view.mine) p.set('view', 'mine');
  for (const k of ['q', 'tracker', 'waiting', 'project', 'range', 'id']) if (f[k]) p.set(k, f[k]);
  if (f.range === 'day' && f.day) p.set('day', f.day);
  if (f.range === 'custom') for (const k of ['from', 'to']) if (f[k]) p.set(k, f[k]);
  if (f.state.length < 3) p.set('state', f.state.join(','));
  if (view.mine && f.who.length < 3) p.set('who', f.who.join(','));
  history.replaceState(null, '', `${location.pathname}?${p}${location.hash}`);
}

// The chosen date range as [from, to] in milliseconds, in the reader's time zone (as craft-watch's).
const midnight = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const parseDay = (v) => { const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
function rangeOf(f, end) {
  const today = midnight(end);
  if (f.range === 'today') return [today, end];
  if (f.range === 'yesterday') return [today - DAY, today - 1];
  if (f.range === 'day' && f.day) return [parseDay(f.day), parseDay(f.day) + DAY - 1];
  if (f.range === 'custom' && (f.from || f.to)) return [f.from ? parseDay(f.from) : 0, f.to ? parseDay(f.to) + DAY - 1 : end];
  if (/^\d+$/.test(f.range)) return [end - Number(f.range) * DAY, end];
  return [0, end];
}
const oneDay = (f) => ['today', 'yesterday', 'day'].includes(f.range);

// Who wrote a commit, as craft-watch splits authors: a bot account, a person, or not recorded by GitHub.
const whoOf = (i) => (!i.author ? 'unknown' : /\[bot\]$|^dependabot|^github-actions/i.test(i.author) ? 'bot' : 'human');

function matches(i, f, end) {
  if (!f.state.includes(i.state)) return false;
  if (view.mine && !f.who.includes(whoOf(i))) return false;
  if (f.tracker && i.tracker !== f.tracker) return false;
  if (f.waiting && (i.state !== 'open' || i.waiting_on !== f.waiting)) return false;
  if (f.project && i.project !== f.project) return false;
  const [a, b] = rangeOf(f, end);  // something happened to it in the range: sent, changed, merged or closed
  if (![i.created_at, i.updated_at, i.merged_at, i.closed_at].some((iso) => iso && Date.parse(iso) >= a && Date.parse(iso) <= b)) return false;
  const q = f.q.trim().toLowerCase();
  return !q || `${i.title} ${i.project} ${i.number} ${(i.labels || []).join(' ')}`.toLowerCase().includes(q);
}

const option = (value, text, selected) => el('option', { value, selected: value === selected ? 'selected' : null }, text);

function fillControls(f) {
  const items = view.items;
  if (view.mine) {  // commits have no tracker and wait on no one; their two states are "in a release" or not yet
    $('#tracker').parentElement.hidden = true;
    $('#waiting').parentElement.hidden = true;
    const boxes = document.querySelectorAll('input[name="state"]');
    boxes[0].nextSibling.textContent = ' waiting for a release';
    boxes[1].nextSibling.textContent = ' in a release';
    boxes[2].parentElement.hidden = true;
  }
  $('#q').value = f.q;
  $('#tracker').replaceChildren(option('', 'all trackers', f.tracker),
    ...Object.keys(TRACKERS).filter((t) => items.some((i) => i.tracker === t)).map((t) => option(t, TRACKERS[t], f.tracker)));
  $('#waiting').replaceChildren(option('', 'anyone', f.waiting), ...['author', 'maintainers', 'reviewers'].map((w) => option(w, WAITING[w], f.waiting)));
  $('#project').replaceChildren(option('', 'all projects', f.project), ...view.groups.map((p) => option(p.name, view.mine ? `${p.p.name} (${plural(p.p.commits.length, 'commit')})` : `${p.name} (${p.items.length})`, f.project)));
  $('#range').value = f.range;
  $('#day').value = f.day;
  $('#from').value = f.from;
  $('#to').value = f.to;
  showDates(f.range);
  for (const box of document.querySelectorAll('input[name="state"]')) box.checked = f.state.includes(box.value);
  for (const box of document.querySelectorAll('input[name="who"]')) box.checked = f.who.includes(box.value);
  $('#who-set').hidden = !view.mine;
}

function showDates(range) {
  $('#day-wrap').hidden = range !== 'day';
  $('#from-wrap').hidden = range !== 'custom';
  $('#to-wrap').hidden = range !== 'custom';
}

function readControls(id) {
  return {
    q: $('#q').value, tracker: $('#tracker').value, waiting: $('#waiting').value, project: $('#project').value, id,
    range: $('#range').value, day: $('#day').value, from: $('#from').value, to: $('#to').value,
    state: [...document.querySelectorAll('input[name="state"]:checked')].map((b) => b.value),
    who: [...document.querySelectorAll('input[name="who"]:checked')].map((b) => b.value),
  };
}

// The contribution the hero shows, and why it is the one in front.
function focus() {
  const { data, shown, f } = view;
  if (view.mine) return mineFocus(view.items, shown, f.id);
  const picked = data.items.find((i) => i.id === f.id);
  if (picked) return { item: picked, reason: 'picked in the list' };
  const mine = shown.find((i) => i.state === 'open' && i.waiting_on === 'author');
  if (mine) return { item: mine, reason: `waiting on me: ${mine.waiting_reason}` };
  const merged = shown.filter((i) => i.merged_at).sort((a, b) => b.merged_at.localeCompare(a.merged_at))[0];
  if (merged) return { item: merged, reason: 'newest merged contribution' };
  const newest = [...(shown.length ? shown : data.items)].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return { item: newest, reason: 'newest contribution' };
}

function hero() {
  const fo = focus();
  if (!fo) { $('#hero').replaceChildren(); return {}; }
  if (view.mine) renderMineHero($('#hero'), view.data, view.items, fo, view);
  else renderHero($('#hero'), view.data, view.groups, fo, view);
  $('#project-page-link').setAttribute('href', view.mine ? `project.html?mine=${encodeURIComponent(fo.item.p.name)}` : `project.html?p=${encodeURIComponent(fo.item.project)}`);
  document.title = `Open Orbit · ${fo.item.project} ${fo.item.kind === 'commit' ? fo.item.number : ref(fo.item)}`;
  return fo.item;
}

function counters() {
  const at = view.asOf;
  const s = view.shown.map((i) => [i, stateAt(i, at)]).filter(([, st]) => st);
  const open = s.filter(([, st]) => st === 'open').map(([i]) => i);
  const now = at >= Date.parse(view.data.generated_at);
  const list = view.mine ? mineCounters(s.map(([i]) => i), at) : [['sent', s.length], ['merged', s.filter(([, st]) => st === 'merged').length], ['closed', s.filter(([, st]) => st === 'closed').length],
    ['open at this time', open.length],
    ...['author', 'maintainers', 'reviewers'].map((w) => [`${WAITING[w]}${now ? '' : ' (now)'}`, open.filter((i) => i.waiting_on === w).length]),
    ['projects', new Set(s.map(([i]) => i.project)).size]];
  $('#counters').replaceChildren(...list.map(([label, n]) => {
    const c = el('div', { class: 'counter' });
    c.append(el('strong', {}, n), el('span', {}, label));
    return c;
  }));
}

function below(currentId) {
  const at = view.asOf;
  $('#asof').textContent = `Showing the ${noun()}s as of ${stamp.format(at)}`;
  counters();
  drawSpeed($('#speed'), view.shown, at, view.mine ? { sent: 'commits', merged: 'in a release' } : undefined);
  const rows = view.shown.filter((i) => stateAt(i, at)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const shownProjects = new Set(view.shown.map((i) => i.project));
  const releases = !view.mine ? [] : view.groups.filter((g) => shownProjects.has(g.name))
    .flatMap((g) => g.p.releases.map((r) => ({ t: Date.parse(r.published_at), label: view.f.project ? r.tag : `${g.p.name} ${r.tag}`, url: r.url, colour: g.colour, date: r.published_at })))
    .sort((a, b) => a.t - b.t);
  drawLanes($('#lanes'), rows.slice(0, ROWS_MAX), at, currentId, pick, releases);
  $('#shown').textContent = `Showing ${Math.min(rows.length, ROWS_MAX)} of ${plural(rows.length, noun())} at this time${rows.length > ROWS_MAX ? ' (newest first)' : ''}. Checks show the latest result.`;
  const day = dayView(view.shown, at, oneDay(view.f) ? rangeOf(view.f, Date.parse(view.data.generated_at))[0] : null, view.mine ? { sent: 'committed', merged: (i) => `shipped in ${i.release.tag}`, closed: 'closed' } : undefined);
  $('#daylist-title').textContent = day.title;
  $('#daylist').replaceChildren(...day.lines.map((line) => el('li', {}, line)));
  if (view.mine) {  // as craft-watch: the versions published in the range, newest first
    const inRange = releases.filter((r) => r.t <= at).reverse();
    $('#chips').replaceChildren(...(inRange.length ? inRange.map((r) => el('a', { class: 'chip', href: r.url, title: r.date }, `${r.label} · ${stamp.format(r.t).split(',')[0]}`))
      : [el('p', { class: 'note' }, 'No releases in this range.')]));
    return;
  }
  const groups = projects(rows);
  $('#chips').replaceChildren(...(groups.length ? groups.map((g) => el('a', { class: 'chip', href: `journey.html?project=${encodeURIComponent(g.name)}#all`, title: g.name }, `${shortName(g.name)} · ${g.items.length}`))
    : [el('p', { class: 'note' }, 'No contributions at this time.')]));
}

function render() {
  const end = Date.parse(view.data.generated_at);
  view.shown = view.items.filter((i) => matches(i, view.f, end));
  $('#count').textContent = `${plural(view.shown.length, noun())} of ${view.items.length}`;
  const [a, b] = rangeOf(view.f, end);
  const events = view.shown.flatMap(eventsOf).filter((e) => e.t >= a && e.t <= b);
  view.scrub = events.length ? dayScale(events.map((e) => ({ created_at: new Date(e.t).toISOString() })), Math.min(b, end), 0, 1000) : null;
  view.asOf = Math.min(b, end);
  // craft-watch's merge burst (for my projects: a commit burst), in the chosen range.
  const times = view.mine ? events.filter((e) => e.what === 'sent').map((e) => e.t) : events.filter((e) => e.what === 'merged').map((e) => e.t);
  const found = burst(times);
  $('#burst-all').hidden = !found;
  if (found) $('#burst-all').textContent = burstText(found, view.mine ? 'commits' : 'merged');
  $('#scrub').value = '1000';
  below(hero().id);
}

// The page's words for my projects: changes (commits) and versions, as on craft-watch's journey.
function mineWords() {
  for (const a of document.querySelectorAll('[data-view]')) a.setAttribute('aria-current', String(a.dataset.view === 'mine'));
  $('#all-title').textContent = 'All changes';
  $('#all > p.note').textContent = 'Every commit in my listed projects (the newest 100 of each) that matches the filters. Click a row to move the journey and the X-RAY above to it. The filters are kept in the address.';
  $('#speed').previousElementSibling.textContent = 'Commits and releases, per active day';
  const rows = $('#lanes').parentElement.previousElementSibling;
  rows.textContent = 'Each row is one commit on a timeline of active days (days with nothing happening are left out; the dates above are real). A white dot is when it was written, a green dot when it was first in a release, an amber ring is still waiting for one. The square at the end is its checks result. Stars are releases. A change counts as shipped only when a release was published after it.';
  rows.previousElementSibling.textContent = 'The journey of each change';
  $('#chips').previousElementSibling.textContent = 'Versions in range';
  $('.back').setAttribute('href', 'index.html?view=mine');
  $('#project-page-link').textContent = 'Project page →';
}

function pick(item) {
  view.f = { ...view.f, id: view.f.id === item.id ? null : item.id };
  toUrl(view.f);
  below(hero().id);
  $('#hero').scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function onChange() {
  view.f = readControls(view.f.id);
  toUrl(view.f);
  render();
}

loadData().then((data) => {
  view.data = data;
  data.projects = data.projects ?? [];
  view.f = fromUrl();
  if (view.mine) {
    view.groups = mineGroups(data).map((g, k) => ({ ...g, colour: COLOURS[k % COLOURS.length] }));
    view.items = mineItems(data);
    const named = start.get('mine');
    if (named) view.f.project = view.groups.find((g) => g.p.name === named)?.name ?? '';
    mineWords();
    toUrl(view.f);  // ?mine=NAME is a short form; the address keeps the full one (?view=mine&project=...)
  } else {
    view.groups = projects(data.items);
    view.items = data.items;
  }
  fillControls(view.f);
  render();
  renderChrome(data);
  for (const id of ['q', 'tracker', 'waiting', 'project', 'range', 'day', 'from', 'to']) $(`#${id}`).addEventListener('input', onChange);
  $('#range').addEventListener('input', () => showDates($('#range').value));
  for (const box of document.querySelectorAll('input[name="state"], input[name="who"]')) box.addEventListener('change', onChange);
}).catch(renderError);

// The slider walks the active days (one equal step per day with activity), as the rows' time axis does.
$('#scrub').addEventListener('input', () => {
  if (!view.scrub) return;
  view.asOf = Math.min(Date.parse(view.data.generated_at), view.scrub.t(Number($('#scrub').value)) + DAY - 1);
  below(focus().item.id);
});
$('#now').addEventListener('click', () => {
  const end = Date.parse(view.data.generated_at);
  view.asOf = Math.min(end, rangeOf(view.f, end)[1]);
  $('#scrub').value = '1000';
  below(focus()?.item.id);
});
$('#plain-toggle').addEventListener('click', (e) => {
  view.plain = !view.plain;
  e.currentTarget.setAttribute('aria-pressed', String(view.plain));
  e.currentTarget.textContent = `Plain words: ${view.plain ? 'on' : 'off'}`;
  if (view.data) hero();
});
$('#xray-toggle').addEventListener('click', (e) => {
  view.xray = !view.xray;
  e.currentTarget.setAttribute('aria-pressed', String(view.xray));
  e.currentTarget.textContent = view.xray ? 'Close X-RAY' : 'Open X-RAY';
  if (view.data) hero();
});
