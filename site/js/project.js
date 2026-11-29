// One project: what was sent there, what was merged or closed, what is still open, and who acts next.
// Its own file because it is a page of its own, in place of craft-watch's application page: the same
// panels-and-counters layout, filled from the contributions to one project instead of one app's activity.
import { renderChrome, renderError } from './chrome.js';
import { loadData } from './data.js';
import { $, dayText, el, link, param } from './dom.js';
import { countBy, itemList, projectHref, projects } from './items.js';
import { KINDS, plural, TRACKERS, WAITING } from './wording.js';

function counter(value, label) {
  const box = el('div', { class: 'counter' });
  box.append(el('strong', {}, value), el('span', {}, label));
  return box;
}

function renderProject(group) {
  const items = group.items;
  const first = items[0];
  const states = countBy(items, 'state');
  const kinds = countBy(items, 'kind');
  const waiting = countBy(items.filter((i) => i.state === 'open'), 'waiting_on');
  $('#title').replaceChildren(link(first.project_url, group.name));
  const dates = items.map((i) => i.created_at).sort();
  $('#sub').textContent = `${TRACKERS[first.tracker]} · ${Object.entries(kinds).map(([k, n]) => plural(n, KINDS[k])).join(', ')} · first sent ${dayText(dates[0])}, latest ${dayText(dates[dates.length - 1])}`;
  $('#counters').replaceChildren(
    counter(items.length, 'sent'),
    counter(states.merged ?? 0, 'merged'),
    counter(states.open ?? 0, 'open'),
    counter(states.closed ?? 0, 'closed'),
    ...['author', 'maintainers', 'reviewers'].filter((w) => waiting[w]).map((w) => counter(waiting[w], WAITING[w])),
  );
  $('#open').replaceChildren(itemList(items.filter((i) => i.state === 'open'), 'Nothing open here.'));
  $('#done').replaceChildren(itemList(items.filter((i) => i.state !== 'open'), 'Nothing merged or closed yet.'));
  $('#all-link').setAttribute('href', `journey.html?project=${encodeURIComponent(group.name)}#all`);
  document.title = `Contrib Watch · ${group.name}`;
}

function renderIndex(groups) {
  $('#title').textContent = 'Projects';
  $('#sub').textContent = `${plural(groups.length, 'project')}, most contributions first.`;
  $('#counters').replaceChildren(...groups.map((g) => {
    const a = el('a', { class: 'counter project', href: projectHref(g.name) });
    a.append(el('strong', {}, g.items.length), el('span', { class: 'pname' }, g.name));
    return a;
  }));
  $('#project-body').hidden = true;
}

loadData().then((data) => {
  const groups = projects(data.items);
  const name = param('p');
  const group = groups.find((g) => g.name === name);
  if (group) renderProject(group);
  else renderIndex(groups);
  if (name && !group) $('#sub').textContent = `No contributions to "${name}" in the data. ${$('#sub').textContent}`;
  renderChrome(data);
}).catch(renderError);
