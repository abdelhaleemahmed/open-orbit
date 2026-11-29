// The landing page: the headline, the map, who is waiting on whom, this week's changes, the projects.
// Its own file because it is the one page that summarises everything; each number on it is counted
// from data/contributions.json in the browser, as craft-watch's landing page counts from its data.
import { renderChrome, renderError } from './chrome.js';
import { loadData } from './data.js';
import { $, dayText, el } from './dom.js';
import { countBy, itemList, projectHref, projects } from './items.js';
import { drawMap, replay } from './sky-map.js';
import { plural, WAITING } from './wording.js';

const WEEK = 7 * 24 * 3600e3;
const SHOWN = 6; // per column; the rest are one click away in the filtered list
let events = null;

function facts(data) {
  const open = data.items.filter((i) => i.state === 'open');
  const waiting = countBy(open, 'waiting_on');
  const merged = data.items.filter((i) => i.merged_at).sort((a, b) => b.merged_at.localeCompare(a.merged_at));
  const out = Object.keys(WAITING).filter((k) => k !== 'nobody' && waiting[k])
    .map((k) => [WAITING[k].toUpperCase(), plural(waiting[k], 'contribution')]);
  if (merged.length) out.push(['LATEST MERGE', `${merged[0].project} #${merged[0].number}, ${dayText(merged[0].merged_at)}`]);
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
  show();
  if (list.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(show, 4000);
}

function renderHero(data, groups) {
  const states = countBy(data.items, 'state');
  const first = data.items.map((i) => i.created_at).sort()[0];
  $('#total').textContent = data.items.length;
  $('#projects').textContent = groups.length;
  $('#summary').textContent = `${states.merged ?? 0} merged · ${states.open ?? 0} open · ${states.closed ?? 0} closed · since ${dayText(first)}`;
  rotate(facts(data));
  events = drawMap($('#map'), data, groups);
}

function renderWaiting(data) {
  const open = data.items.filter((i) => i.state === 'open');
  const box = $('#waiting');
  box.replaceChildren();
  for (const who of ['author', 'maintainers', 'reviewers']) {
    const list = open.filter((i) => i.waiting_on === who);
    const card = el('div', { class: 'panel' });
    card.append(el('h3', {}, `${WAITING[who]} (${list.length})`), itemList(list.slice(0, SHOWN), 'Nothing.'));
    if (list.length > SHOWN) {
      card.append(el('a', { href: `journey.html?waiting=${who}#all` }, `All ${list.length} →`));
    }
    box.append(card);
  }
}

function renderNews(data) {
  const recent = data.items.filter((i) => Date.now() - Date.parse(i.updated_at) < WEEK).slice(0, 10);
  $('#news').replaceChildren(itemList(recent, 'No changes on any tracker in the last 7 days.'));
}

function renderProjects(groups) {
  $('#project-list').replaceChildren(...groups.map((p) => {
    const states = countBy(p.items, 'state');
    const a = el('a', { class: 'counter project', href: projectHref(p.name) });
    a.append(el('strong', {}, p.items.length), el('span', { class: 'pname' }, p.name));
    a.append(el('span', { class: 'note' }, `${states.merged ?? 0} merged · ${states.open ?? 0} open · ${states.closed ?? 0} closed`));
    return a;
  }));
}

function setWatching(on) {
  $('#hero').classList.toggle('watching', on);
  $('#calm').setAttribute('aria-pressed', String(on));
}

function startReplay() {
  setWatching(true);
  $('#replay').setAttribute('aria-pressed', 'true');
  const seconds = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.01 : 20;
  replay(events, seconds, () => $('#replay').setAttribute('aria-pressed', 'false'));
}

loadData().then((data) => {
  const groups = projects(data.items);
  renderHero(data, groups);
  renderWaiting(data);
  renderNews(data);
  renderProjects(groups);
  renderChrome(data);
}).catch(renderError);

$('#watch').addEventListener('click', startReplay);
$('#replay').addEventListener('click', startReplay);
$('#calm').addEventListener('click', () => setWatching(!$('#hero').classList.contains('watching')));
