// Small helpers every page uses on contributions: the links to a journey and to a project, the words for
// who acts next, counting by a field, and grouping by project.
// Its own file because the landing, project and journey pages all say these the same way.
import { STATES, WAITING } from './wording.js';

// How a contribution is referred to: "#651" on a tracker; a patch sent by e-mail by its commit hash.
export const ref = (i) => (i.kind === 'patch' || i.kind === 'commit' ? String(i.number) : `#${i.number}`);
// A change to the code (merged or not), as opposed to a report: a pull request, or a patch sent by e-mail.
export const isChange = (i) => i.kind === 'pull_request' || i.kind === 'patch';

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
