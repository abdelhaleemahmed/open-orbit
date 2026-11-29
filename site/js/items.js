// One contribution as a row in a list, and the small summaries pages build from many rows.
// Its own file because the landing page, the journey page's list and the project pages all show
// contributions the same way: state, title (to its journey), where it was sent, who acts next.
import { agoText, el, link } from './dom.js';
import { KINDS, STATES, TRACKERS, WAITING } from './wording.js';

export function journeyHref(item) {
  return `journey.html?id=${encodeURIComponent(item.id)}`;
}

export function projectHref(project) {
  return `project.html?p=${encodeURIComponent(project)}`;
}

export function waitingText(item) {
  if (item.state !== 'open') return STATES[item.state];
  const reason = item.waiting_reason === 'open' ? '' : `: ${item.waiting_reason.replace(/^open: /, 'status ')}`;
  return `${WAITING[item.waiting_on]}${reason}`;
}

export function itemRow(item, { current = false } = {}) {
  const li = el('li', { class: `item${current ? ' current' : ''}` });
  li.append(
    el('span', { class: `state ${item.state}` }, STATES[item.state]),
    el('a', { class: 'title', href: journeyHref(item) }, item.title),
    el('span', { class: 'when', title: item.updated_at }, agoText(item.updated_at)),
  );
  const meta = el('span', { class: 'meta' });
  meta.append(
    el('a', { href: projectHref(item.project) }, item.project),
    ` · ${TRACKERS[item.tracker] ?? item.tracker} ${KINDS[item.kind]} `,
    link(item.url, `#${item.number}`),
    ' · ',
    el('span', { class: item.waiting_on === 'author' ? 'waiting-author' : '' }, waitingText(item)),
  );
  li.append(meta);
  return li;
}

export function itemList(items, empty = 'Nothing here.') {
  const ul = el('ul', { class: 'items' });
  if (!items.length) ul.append(el('li', { class: 'note' }, empty));
  for (const item of items) ul.append(itemRow(item));
  return ul;
}

export function countBy(items, key) {
  const out = {};
  for (const item of items) out[item[key]] = (out[item[key]] ?? 0) + 1;
  return out;
}

// Projects with their items, most items first.
export function projects(items) {
  const map = new Map();
  for (const item of items) {
    if (!map.has(item.project)) map.set(item.project, []);
    map.get(item.project).push(item);
  }
  return [...map.entries()].map(([name, list]) => ({ name, items: list }))
    .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name));
}
