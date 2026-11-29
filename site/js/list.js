// The journey page's start-up and its "All contributions" section: filters kept in the address, counters,
// the bars, the time slider, the rows and the day view; and which contribution the hero shows.
// Its own file because filtering is its own idea: the filters read and write the address bar
// (?q=&tracker=&state=&waiting=&project=&days=&id=), so any view can be shared, as craft-watch keeps its
// journey's filters in the URL. Layout and behaviour follow craft-watch (site/journey.js), MIT License:
// see LICENSES/craft-watch-MIT.txt. journey.js draws the hero; lanes.js the drawings below it.
import { renderChrome, renderError } from './chrome.js';
import { loadData } from './data.js';
import { $, el } from './dom.js';
import { projects } from './items.js';
import { renderHero } from './journey.js';
import { dayView, drawLanes, drawSpeed, eventsOf, ROWS_MAX, stateAt } from './lanes.js';
import { shortName } from './sky-map.js';
import { dayScale } from './time-scales.js';
import { plural, TRACKERS, WAITING } from './wording.js';

const DAY = 24 * 3600e3;
const stamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const view = { data: null, groups: [], plain: true, xray: false, shown: [], asOf: 0, scrub: null, f: null };

function fromUrl() {
  const p = new URLSearchParams(location.search);
  return {
    q: p.get('q') ?? '', tracker: p.get('tracker') ?? '', waiting: p.get('waiting') ?? '',
    project: p.get('project') ?? '', days: p.get('days') ?? '',
    state: (p.get('state') ?? 'open,merged,closed').split(',').filter(Boolean), id: p.get('id'),
  };
}

function toUrl(f) {
  const p = new URLSearchParams();
  for (const k of ['q', 'tracker', 'waiting', 'project', 'days', 'id']) if (f[k]) p.set(k, f[k]);
  if (f.state.length < 3) p.set('state', f.state.join(','));
  history.replaceState(null, '', `${location.pathname}?${p}${location.hash}`);
}

function matches(i, f, end) {
  if (!f.state.includes(i.state)) return false;
  if (f.tracker && i.tracker !== f.tracker) return false;
  if (f.waiting && (i.state !== 'open' || i.waiting_on !== f.waiting)) return false;
  if (f.project && i.project !== f.project) return false;
  if (f.days && end - Date.parse(i.updated_at) > Number(f.days) * DAY) return false;
  const q = f.q.trim().toLowerCase();
  return !q || `${i.title} ${i.project} ${i.number} ${(i.labels || []).join(' ')}`.toLowerCase().includes(q);
}

const option = (value, text, selected) => el('option', { value, selected: value === selected ? 'selected' : null }, text);

function fillControls(f) {
  const items = view.data.items;
  $('#q').value = f.q;
  $('#tracker').replaceChildren(option('', 'all trackers', f.tracker),
    ...Object.keys(TRACKERS).filter((t) => items.some((i) => i.tracker === t)).map((t) => option(t, TRACKERS[t], f.tracker)));
  $('#waiting').replaceChildren(option('', 'anyone', f.waiting), ...['author', 'maintainers', 'reviewers'].map((w) => option(w, WAITING[w], f.waiting)));
  $('#project').replaceChildren(option('', 'all projects', f.project), ...view.groups.map((p) => option(p.name, `${p.name} (${p.items.length})`, f.project)));
  $('#days').value = f.days;
  for (const box of document.querySelectorAll('input[name="state"]')) box.checked = f.state.includes(box.value);
}

function readControls(id) {
  return {
    q: $('#q').value, tracker: $('#tracker').value, waiting: $('#waiting').value, project: $('#project').value, days: $('#days').value, id,
    state: [...document.querySelectorAll('input[name="state"]:checked')].map((b) => b.value),
  };
}

// The contribution the hero shows, and why it is the one in front.
function focus() {
  const { data, shown, f } = view;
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
  renderHero($('#hero'), view.data, view.groups, fo, view);
  $('#project-page-link').setAttribute('href', `project.html?p=${encodeURIComponent(fo.item.project)}`);
  document.title = `Contrib Watch · ${fo.item.project} #${fo.item.number}`;
  return fo.item;
}

function counters() {
  const at = view.asOf;
  const s = view.shown.map((i) => [i, stateAt(i, at)]).filter(([, st]) => st);
  const open = s.filter(([, st]) => st === 'open').map(([i]) => i);
  const now = at >= Date.parse(view.data.generated_at);
  const list = [['sent', s.length], ['merged', s.filter(([, st]) => st === 'merged').length], ['closed', s.filter(([, st]) => st === 'closed').length],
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
  $('#asof').textContent = `Showing the contributions as of ${stamp.format(at)}`;
  counters();
  drawSpeed($('#speed'), view.shown, at);
  const rows = view.shown.filter((i) => stateAt(i, at)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  drawLanes($('#lanes'), rows.slice(0, ROWS_MAX), at, currentId, pick);
  $('#shown').textContent = `Showing ${Math.min(rows.length, ROWS_MAX)} of ${plural(rows.length, 'contribution')} at this time${rows.length > ROWS_MAX ? ' (newest first)' : ''}. Checks show the latest result.`;
  const day = dayView(view.shown, at);
  $('#daylist-title').textContent = day.title;
  $('#daylist').replaceChildren(...day.lines.map((line) => el('li', {}, line)));
  const groups = projects(rows);
  $('#chips').replaceChildren(...(groups.length ? groups.map((g) => el('a', { class: 'chip', href: `journey.html?project=${encodeURIComponent(g.name)}#all`, title: g.name }, `${shortName(g.name)} · ${g.items.length}`))
    : [el('p', { class: 'note' }, 'No contributions at this time.')]));
}

function render() {
  const end = Date.parse(view.data.generated_at);
  view.shown = view.data.items.filter((i) => matches(i, view.f, end));
  $('#count').textContent = `${plural(view.shown.length, 'contribution')} of ${view.data.items.length}`;
  const events = view.shown.flatMap(eventsOf);
  view.scrub = events.length ? dayScale(events.map((e) => ({ created_at: new Date(e.t).toISOString() })), end, 0, 1000) : null;
  view.asOf = end;
  $('#scrub').value = '1000';
  below(hero().id);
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
  view.groups = projects(data.items);
  view.f = fromUrl();
  fillControls(view.f);
  render();
  renderChrome(data);
  for (const id of ['q', 'tracker', 'waiting', 'project', 'days']) $(`#${id}`).addEventListener('input', onChange);
  for (const box of document.querySelectorAll('input[name="state"]')) box.addEventListener('change', onChange);
}).catch(renderError);

// The slider walks the active days (one equal step per day with activity), as the rows' time axis does.
$('#scrub').addEventListener('input', () => {
  if (!view.scrub) return;
  view.asOf = Math.min(Date.parse(view.data.generated_at), view.scrub.t(Number($('#scrub').value)) + DAY - 1);
  below(focus().item.id);
});
$('#now').addEventListener('click', () => { view.asOf = Date.parse(view.data.generated_at); $('#scrub').value = '1000'; below(focus().item.id); });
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
