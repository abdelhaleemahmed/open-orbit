// One project: what's new, its contribution map, is it moving, where it lives, who acts next, one
// contribution up close, the numbers, and what changed. Without ?p= it lists every project.
// Its own file because it is a page of its own, in place of craft-watch's app page: the same panels in
// the same places (site/app.html, site/app-page.js), MIT License: see LICENSES/craft-watch-MIT.txt;
// "Should I update today?" becomes "Who acts next here?", "my version" becomes one contribution.
import { renderChrome, renderError } from './chrome.js';
import { loadData } from './data.js';
import { $, agoText, dayText, el, link, param } from './dom.js';
import { countBy, journeyHref, projectHref, projects, ref, waitingText } from './items.js';
import { drawProjectMap } from './project-map.js';
import { grouped, plainTitle } from './plain.js';
import { renderMine } from './project-mine.js';
import { COLOURS, light, shortName } from './sky-map.js';
import { KINDS, plural, TRACKERS, WAITING } from './wording.js';

const DAY = 24 * 3600e3;
const WEEK = 7 * DAY;
const ended = (i) => i.merged_at ?? i.closed_at;

function titleLink(item) {
  const li = el('li');
  li.append(link(item.url, ref(item)), ' ', el('a', { href: journeyHref(item) }, item.title));
  return li;
}

function renderNews(items, end) {
  // As craft-watch: plain sentences from the titles, grouped by what kind of change each is.
  const inWeek = (iso) => iso && end - Date.parse(iso) < WEEK;
  const shown = grouped(items.filter((i) => inWeek(i.updated_at)));
  if (!shown.length) {
    const latest = [...items].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
    $('#news-groups').replaceChildren(el('p', { class: 'note' },
      `Nothing changed on this project's tracker in the last 7 days. The latest change was ${dayText(latest.updated_at)}: "${latest.title}".`));
    return;
  }
  $('#news-groups').replaceChildren(...shown.map(([name, list]) => {
    const div = el('div');
    const ul = el('ul', { class: 'list' });
    ul.append(...list.slice(0, 8).map((i) => {
      const what = inWeek(i.merged_at) ? 'merged' : i.state === 'closed' && inWeek(i.closed_at) ? 'closed' : inWeek(i.created_at) ? 'sent' : 'updated';
      const row = el('li');
      row.append(el('a', { href: journeyHref(i), title: i.title }, plainTitle(i.title)), ` · ${what} · `, link(i.url, ref(i)));
      return row;
    }));
    div.append(el('h3', {}, name), ul);
    return div;
  }));
}

function renderBetter(items) {
  const s = countBy(items, 'state');
  const n = items.length;
  const pct = (k) => Math.round(((s[k] ?? 0) / n) * 100);
  $('#better-line').textContent = `${n} sent here · ${s.merged ?? 0} merged · ${s.closed ?? 0} closed · ${s.open ?? 0} open`;
  $('#bar-merged').style.width = `${pct('merged')}%`;
  $('#bar-closed').style.width = `${pct('closed')}%`;
  $('#better-meaning').textContent = `Of every 100 contributions sent here, ${pct('merged')} were merged and ${pct('closed')} were closed; ${pct('open')} are still open.`;
}

const STEPS = {
  github: ['Sent as a pull request, or reported as an issue.', 'Reviewed: the maintainers approve it or ask for changes.',
    'Checks run; the ones the project requires must pass before a merge.', 'Merged by a maintainer, or closed without merging.'],
  redmine: ["Reported on the project's Redmine.", 'The team sets its status (for example New, or Ready For Testing).',
    "A fix is linked in the issue's Pull request field.", 'The team closes it, with a closing status.'],
  bugzilla: ["Filed on the project's Bugzilla.", 'Triaged: it gets a status and an assignee.',
    'A patch is posted for it.', 'Resolved, with a resolution such as FIXED.'],
  mail: ["Sent as a patch to the subsystem's mailing list.", 'Reviewed on the list: a Reviewed-by from someone who knows the code.',
    "Applied by the subsystem maintainer to the subsystem's tree.", "Pulled into Linus Torvalds' mainline with the subsystem's batch of fixes."],
  manual: ['Listed by hand in data/manual.json, with a link to where it lives.'],
};

const ALERTS = {
  github: ['On the repository page, choose Watch, then Custom, and tick Issues and Pull requests.',
    'On one contribution, choose Subscribe to follow only that one.'],
  redmine: ['On each issue, choose Watch (it needs a Redmine account) to get its updates by e-mail.'],
  bugzilla: ["Add yourself to the bug's CC list to get its changes by e-mail."],
  mail: ['Follow the thread on lore.kernel.org (its Atom feed works in any feed reader); replies to a patch come by e-mail.'],
  manual: ['Follow it where it lives: the link on each contribution.'],
};

function renderWhere(items, data) {
  const first = items[0];
  const box = $('#where');
  const p1 = el('p');
  p1.append('Project: ', link(first.project_url, first.project));
  const p2 = el('p', {}, `Tracker: ${TRACKERS[first.tracker] ?? first.tracker}`);
  box.replaceChildren(p1, p2);
  if (first.tracker === 'github' && data.owner.github) {
    const p3 = el('p');
    p3.append('Mine there: ', link(`https://github.com/${first.project}/pulls?q=author%3A${encodeURIComponent(data.owner.github)}`, 'pull requests'),
      ' · ', link(`https://github.com/${first.project}/issues?q=author%3A${encodeURIComponent(data.owner.github)}`, 'issues'));
    box.append(p3);
  }
  box.append(el('p', { class: 'note' }, 'Each contribution below links to its own page on the tracker, and to its journey here.'));
  $('#how').replaceChildren(...(STEPS[first.tracker] ?? STEPS.manual).map((t) => el('li', {}, t)));
  $('#alerts').replaceChildren(...(ALERTS[first.tracker] ?? ALERTS.manual).map((t) => el('li', {}, t)));
}

function result(box, colour, title, text, extra) {
  box.className = `result ${colour}`;
  box.replaceChildren(el('span', { class: 'title' }, title), el('span', { class: 'text' }, text));
  if (extra) box.append(extra);
}

function renderNext(items) {
  const open = items.filter((i) => i.state === 'open');
  const mine = open.filter((i) => i.waiting_on === 'author');
  const state = light(items);
  if (state === 'red') result($('#next-box'), 'red', 'Waiting on me', `${plural(mine.length, 'contribution')} here waits on me; ${open.length - mine.length} more open wait on the project.`);
  else if (state === 'yellow') result($('#next-box'), 'yellow', 'Waiting on the project', `${plural(open.length, 'contribution')} open, waiting on reviewers or maintainers. Nothing here waits on me.`);
  else result($('#next-box'), 'green', 'Nothing open', items.length === 1 ? 'The one contribution sent here was merged or closed.' : `All ${plural(items.length, 'contribution')} sent here were merged or closed.`);
  const first = [...mine, ...open.filter((i) => i.waiting_on !== 'author')].slice(0, 5);
  $('#next-evidence').replaceChildren(...first.map((i) => el('li', {}, `${ref(i)}: ${waitingText(i)}`)));
  if (open.length > first.length) $('#next-evidence').append(el('li', { class: 'note' }, `and ${open.length - first.length} more under What changed, below`));
}

function itemVerdict(item) {
  const sent = `Sent ${dayText(item.created_at)}; last change ${agoText(item.updated_at)}.`;
  const journey = el('a', { href: journeyHref(item) }, 'Its journey →');
  const box = $('#item-box');
  if (item.state === 'merged') {
    const days = Math.round((Date.parse(item.merged_at) - Date.parse(item.created_at)) / DAY);
    return result(box, 'green', 'Merged', `Merged ${dayText(item.merged_at)}, ${plural(days, 'day')} after it was sent.`, journey);
  }
  if (item.state === 'closed') return result(box, 'grey', 'Closed', `Closed ${dayText(item.closed_at)}${item.status_text ? ` (${item.status_text})` : ''}. ${sent}`, journey);
  const who = WAITING[item.waiting_on];
  return result(box, item.waiting_on === 'author' ? 'red' : 'yellow', who.charAt(0).toUpperCase() + who.slice(1),
    `${item.waiting_reason.replace(/^open: /, 'Status: ')}. ${sent}`, journey);
}

function renderPickers(groups, group) {
  const pp = $('#project-pick');
  pp.replaceChildren(...groups.map((g) => el('option', { value: g.name, selected: g === group || null }, `${shortName(g.name)} · ${g.items.length}`)));
  pp.onchange = () => { location.href = projectHref(pp.value); };
  const items = [...group.items].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const ip = $('#item-pick');
  const wanted = param('item');
  ip.replaceChildren(...items.map((i) => el('option', { value: i.id, selected: i.id === wanted || null }, `${ref(i)} · ${i.title}`)));
  const show = () => itemVerdict(items.find((i) => i.id === ip.value) ?? items[0]);
  ip.onchange = () => {
    const q = new URLSearchParams(location.search);
    q.set('item', ip.value);
    history.replaceState(null, '', `?${q}`);
    show();
  };
  show();
}

function stat(label, value, note) {
  const box = el('div', { class: 'stat' });
  box.append(el('span', { class: 'label' }, label.toUpperCase()), el('span', { class: 'value' }, value), el('span', { class: 'note' }, note));
  return box;
}

function renderStats(items) {
  const dates = items.map((i) => i.created_at).sort();
  const merge = items.filter((i) => i.merged_at).map((i) => (Date.parse(i.merged_at) - Date.parse(i.created_at)) / DAY).sort((a, b) => a - b);
  const median = merge.length ? merge[Math.floor((merge.length - 1) / 2)] : null;
  const open = items.filter((i) => i.state === 'open');
  $('#stats').replaceChildren(
    stat('Sent here', String(items.length), `first ${dayText(dates[0])}, latest ${dayText(dates[dates.length - 1])}`),
    stat('Days to merge', median === null ? '—' : median < 1 ? '<1' : String(Math.round(median)),
      median === null ? 'nothing merged yet' : `median of ${plural(merge.length, 'merged contribution')}`),
    stat('Open now', String(open.length), `${open.filter((i) => i.waiting_on === 'author').length} waiting on me`),
  );
}

function renderChanged(items) {
  const done = items.filter((i) => i.state !== 'open').sort((a, b) => ended(b).localeCompare(ended(a)));
  const open = items.filter((i) => i.state === 'open');
  const row = (i, tail) => { const li = titleLink(i); li.append(` · ${tail}`); return li; };
  $('#done').replaceChildren(...(done.length ? done.map((i) => row(i, `${i.state} ${dayText(ended(i))}`)) : [el('li', { class: 'note' }, 'Nothing merged or closed yet.')]));
  $('#open').replaceChildren(...(open.length ? open.map((i) => row(i, `${waitingText(i)} · sent ${dayText(i.created_at)}`)) : [el('li', { class: 'note' }, 'Nothing open here.')]));
}

function renderProject(data, groups, group) {
  const items = group.items;
  const end = Date.parse(data.generated_at);
  const colour = COLOURS[groups.indexOf(group) % COLOURS.length];
  const kinds = countBy(items, 'kind');
  $('#project').hidden = false;
  $('#map-title').textContent = `${shortName(group.name)} · contribution map`;
  $('#map-title').style.color = colour;
  $('#app-meta').textContent = `${group.name} · ${TRACKERS[items[0].tracker]} · ${Object.entries(kinds).map(([k, n]) => plural(n, KINDS[k])).join(', ')}`;
  document.documentElement.style.setProperty('--lane', colour);
  drawProjectMap($('#map'), items, colour, end);
  renderNews(items, end);
  renderBetter(items);
  renderWhere(items, data);
  renderNext(items);
  renderPickers(groups, group);
  renderStats(items);
  renderChanged(items);
  const latest = [...items].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
  $('#journey-link').setAttribute('href', journeyHref(latest));
  $('#see-all').setAttribute('href', `journey.html?project=${encodeURIComponent(group.name)}#all`);
  document.title = `Open Orbit · ${group.name}`;
}

function renderIndex(groups, name) {
  $('#index').hidden = false;
  $('#index-note').textContent = `${name ? `No contributions to "${name}" in the data. ` : ''}${plural(groups.length, 'project')}, most contributions first.`;
  $('#counters').replaceChildren(...groups.map((g) => {
    const a = el('a', { class: 'counter project', href: projectHref(g.name) });
    a.append(el('strong', {}, g.items.length), el('span', { class: 'pname' }, g.name));
    return a;
  }));
}

loadData().then((data) => {
  const groups = projects(data.items);
  const name = param('p');
  const group = groups.find((g) => g.name === name);
  $('#owner-badge').textContent = `by ${data.owner.name ?? data.owner.github}`;
  data.projects = data.projects ?? [];
  if (param('mine') !== null || param('view') === 'mine') renderMine(data, param('mine'));
  else {
    for (const a of document.querySelectorAll('[data-view]')) a.setAttribute('aria-current', String(a.dataset.view !== 'mine'));
    if (group) renderProject(data, groups, group);
    else renderIndex(groups, name);
  }
  renderChrome(data);
}).catch(renderError);
