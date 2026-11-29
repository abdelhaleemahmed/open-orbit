// All contributions, with filters kept in the URL, and the journey page's start-up.
// Its own file because filtering is its own idea: the filters read and write the address bar
// (?q=&tracker=&state=&waiting=&project=&days=&id=), so any view can be shared or bookmarked, as
// craft-watch keeps its journey filters in the URL. journey.js draws whichever item is chosen here.
import { renderChrome, renderError } from './chrome.js';
import { loadData } from './data.js';
import { $, el } from './dom.js';
import { itemRow, projects } from './items.js';
import { renderJourney } from './journey.js';
import { plural, TRACKERS, WAITING } from './wording.js';

const DAY = 24 * 3600e3;
let data = null;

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

function matches(i, f) {
  if (!f.state.includes(i.state)) return false;
  if (f.tracker && i.tracker !== f.tracker) return false;
  if (f.waiting && (i.state !== 'open' || i.waiting_on !== f.waiting)) return false;
  if (f.project && i.project !== f.project) return false;
  if (f.days && Date.now() - Date.parse(i.updated_at) > Number(f.days) * DAY) return false;
  const q = f.q.trim().toLowerCase();
  return !q || `${i.title} ${i.project} ${i.number} ${(i.labels || []).join(' ')}`.toLowerCase().includes(q);
}

function option(value, text, selected) {
  return el('option', { value, selected: value === selected ? 'selected' : null }, text);
}

function fillControls(f) {
  $('#q').value = f.q;
  $('#tracker').replaceChildren(option('', 'all trackers', f.tracker),
    ...Object.keys(TRACKERS).filter((t) => data.items.some((i) => i.tracker === t)).map((t) => option(t, TRACKERS[t], f.tracker)));
  $('#waiting').replaceChildren(option('', 'anyone', f.waiting),
    ...['author', 'maintainers', 'reviewers'].map((w) => option(w, WAITING[w], f.waiting)));
  $('#project').replaceChildren(option('', 'all projects', f.project),
    ...projects(data.items).map((p) => option(p.name, `${p.name} (${p.items.length})`, f.project)));
  $('#days').value = f.days;
  for (const box of document.querySelectorAll('input[name="state"]')) box.checked = f.state.includes(box.value);
}

function readControls(id) {
  return {
    q: $('#q').value, tracker: $('#tracker').value, waiting: $('#waiting').value,
    project: $('#project').value, days: $('#days').value, id,
    state: [...document.querySelectorAll('input[name="state"]:checked')].map((b) => b.value),
  };
}

function render(f) {
  const shown = data.items.filter((i) => matches(i, f));
  const current = data.items.find((i) => i.id === f.id)
    ?? shown.find((i) => i.state === 'open') ?? shown[0] ?? data.items[0];
  renderJourney(current, data.items);
  $('#count').textContent = `${plural(shown.length, 'contribution')} of ${data.items.length}`;
  const ul = el('ul', { class: 'items' });
  if (!shown.length) ul.append(el('li', { class: 'note' }, 'No contribution matches these filters.'));
  for (const i of shown) {
    const row = itemRow(i, { current: i.id === current.id });
    row.querySelector('a.title').addEventListener('click', (e) => {
      e.preventDefault();
      const next = readControls(i.id);
      toUrl(next);
      render(next);
      $('#journey').scrollIntoView({ behavior: 'smooth' });
    });
    ul.append(row);
  }
  $('#list').replaceChildren(ul);
}

function onChange() {
  const f = readControls(fromUrl().id);
  toUrl(f);
  render(f);
}

loadData().then((json) => {
  data = json;
  const f = fromUrl();
  fillControls(f);
  render(f);
  renderChrome(data);
  for (const id of ['q', 'tracker', 'waiting', 'project', 'days']) $(`#${id}`).addEventListener('input', onChange);
  for (const box of document.querySelectorAll('input[name="state"]')) box.addEventListener('change', onChange);
}).catch(renderError);

$('#xray-toggle').addEventListener('click', () => {
  const open = $('#xray').hidden;
  $('#xray').hidden = !open;
  $('#xray-toggle').setAttribute('aria-pressed', String(open));
  $('#xray-toggle').textContent = open ? 'Close X-RAY' : 'Open X-RAY';
});
