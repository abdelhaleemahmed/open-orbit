// "My projects": the owner's own repositories (data.projects), turned into what the pages draw.
// Its own file because this view reads a different list from the contributions and says different things
// about it - commits, releases, and issues or pull requests other people opened - while the map, the
// zoom, the replay and the page layout stay the same. Read the way craft-watch reads its apps.
import { $, agoText, dayText, el, link } from './dom.js';
import { plural } from './wording.js';
import { plainTitle } from './plain.js';
import { burst, burstText, busiestDay } from './facts.js';

const DAY = 24 * 3600e3;
export const mineHref = (name) => `project.html?mine=${encodeURIComponent(name)}`;

// Who acts next on an own project: someone else's open issue or pull request waits on me; otherwise how
// recently it moved. Red: waits on me; green: a commit in the last 30 days; yellow: 31-180; grey: older.
// An advisory counts as fixed when a release published after it carries a patched version (craft-watch's rule).
export function fixOf(advisory, p) {
  const patched = (advisory.patched ?? []).join(' ');
  return [...p.releases].reverse().find((r) => r.published_at >= advisory.published_at && patched.includes(r.tag.replace(/^v/, ''))) ?? null;
}

export function activity(p, end) {
  const waiting = p.others.filter((o) => o.state === 'open' && !o.mine);
  const unfixed = (p.advisories ?? []).filter((a) => !fixOf(a, p));
  if (unfixed.length) return { light: 'red', title: 'Update when fixed', why: `${plural(unfixed.length, 'published advisory')} with no fixed release yet`, days: 0, waiting };
  const last = p.commits[0] ? Date.parse(p.commits[0].t) : Date.parse(p.pushed_at);
  const days = Math.round((end - last) / DAY);
  if (waiting.length) return { light: 'red', title: 'Waiting on me', why: `${plural(waiting.length, 'issue or pull request')} from someone else open`, days, waiting };
  if (days <= 30) return { light: 'green', title: 'Active', why: `last commit ${days} days ago`, days, waiting };
  if (days <= 180) return { light: 'yellow', title: 'Quiet', why: `last commit ${days} days ago`, days, waiting };
  return { light: 'grey', title: 'Dormant', why: `no commit for ${days} days`, days, waiting };
}

// Each project as a lane: its commits and releases as marks, others' issues and pull requests as arcs.
export function mineGroups(data) {
  const end = Date.parse(data.generated_at);
  return [...data.projects].sort((a, b) => b.pushed_at.localeCompare(a.pushed_at)).map((p) => {
    const a = activity(p, end);
    const items = [
      ...p.commits.map((c) => ({ id: `${p.repo}@${c.sha}`, kind: 'commit', created_at: c.t, title: c.title, project: p.repo })),
      ...p.releases.map((r) => ({ id: `${p.repo}@${r.tag}`, kind: 'release', created_at: r.published_at, title: r.tag, project: p.repo })),
      ...(p.advisories ?? []).map((a) => ({ id: `${p.repo}!${a.ghsa}`, kind: 'advisory', created_at: a.published_at, title: a.ghsa, project: p.repo,
        fixed: fixOf(a, p)?.tag ?? null })),
      ...p.others.map((o) => ({ ...o, id: `${p.repo}#${o.number}`, project: p.repo, waiting_on: o.state === 'open' && !o.mine ? 'author' : null })),
    ];
    return { name: p.repo, items, p, label: {
      tag: p.releases[0]?.tag ?? 'no release', light: a.light, why: `${a.title}: ${a.why}`, href: mineHref(p.name),
      line: `${plural(p.commits_total, 'commit')} · ${plural(p.releases_total, 'release')}${a.waiting.length ? ` · ${a.waiting.length} open from others` : ''}`,
    } };
  });
}

const sum = (data, f) => data.projects.reduce((n, p) => n + f(p), 0);
const commitTimes = (data) => data.projects.flatMap((p) => p.commits.map((c) => Date.parse(c.t)));

export function mineHero(data, groups) {
  const releases = data.projects.flatMap((p) => p.releases.map((r) => ({ ...r, p }))).sort((a, b) => b.published_at.localeCompare(a.published_at));
  const pushed = data.projects.map((p) => p.pushed_at).sort().pop();
  const busiest = [...data.projects].sort((a, b) => b.commits_total - a.commits_total)[0];
  const others = sum(data, (p) => p.others.filter((o) => o.state === 'open' && !o.mine).length);
  return {
    head1: 'My own projects, every commit and release.',
    total: sum(data, (p) => p.commits_total), totalWord: 'commits to', projects: groups.length, projectsWord: 'of my projects.',
    summary: `${plural(sum(data, (p) => p.releases_total), 'release')} · ${plural(sum(data, (p) => p.stars), 'star')} · last push ${dayText(pushed)} · from public GitHub`,
    facts: [
      releases[0] && ['Latest release', `${releases[0].p.name} ${releases[0].tag}, ${dayText(releases[0].published_at)}`],
      ['Most commits', `${busiest.name} · ${busiest.commits_total}`],
      ['Tagged AI co-author', `${Math.round((sum(data, (p) => p.commits.filter((c) => c.ai).length) / Math.max(1, sum(data, (p) => p.commits.length))) * 100)}% of the commits in the data`],
      ['Open from others', others ? plural(others, 'issue or pull request') : 'nothing waits on me'],
      busiestDay(commitTimes(data)) && ['Busiest day', `${busiestDay(commitTimes(data)).text} commits`],
      burst(commitTimes(data)) && ['Commit burst', burstText(burst(commitTimes(data)), 'commits')],
    ].filter(Boolean),
    totals: [[data.projects.length, 'projects'], [sum(data, (p) => p.commits_total), 'commits'], [sum(data, (p) => p.releases_total), 'releases'],
      [sum(data, (p) => p.stars), 'stars'], [others, 'open from others']],
    headline: ['Every dot is a real commit.', `${groups.length} projects. Public GitHub. Watched.`],
  };
}

// The landing page's sections below the map, for my projects.
export function mineSections(data, groups) {
  const end = Date.parse(data.generated_at);
  $('#waiting-title').textContent = 'Waiting on me';
  $('#waiting').previousElementSibling.textContent = 'Issues and pull requests other people opened on my projects, still open.';
  const open = data.projects.flatMap((p) => p.others.filter((o) => o.state === 'open' && !o.mine).map((o) => ({ ...o, p })));
  const ul = el('ul', { class: 'list' });
  if (!open.length) ul.append(el('li', { class: 'note' }, 'Nobody is waiting: no issue or pull request from someone else is open.'));
  for (const o of open) { const li = el('li'); li.append(link(o.url, `${o.p.name} #${o.number}`), ` · ${o.title} · opened ${agoText(o.created_at)}`); ul.append(li); }
  $('#waiting').replaceChildren(ul);

  const marks = data.projects.flatMap((p) => [...p.commits.map((c) => ({ t: c.t, text: plainTitle(c.title), url: c.url, p })),
    ...p.releases.map((r) => ({ t: r.published_at, text: `released ${r.tag}`, url: r.url, p }))]).sort((a, b) => b.t.localeCompare(a.t));
  const week = marks.filter((m) => end - Date.parse(m.t) < 7 * DAY);
  $('#news').previousElementSibling.textContent = week.length ? 'Commits and releases in the last 7 days, newest first. Up to 10.'
    : 'Nothing was committed or released in the last 7 days; these are the latest, newest first.';
  $('#news').replaceChildren(...(week.length ? week : marks).slice(0, 10).map((m) => {
    const li = el('li');
    li.append(el('a', { href: mineHref(m.p.name) }, m.p.name), ' — ', link(m.url, m.text), ` · ${agoText(m.t)}`);
    return li;
  }));

  $('#decide-title').textContent = 'How to read the lights';
  $('#decide-title').nextElementSibling.replaceChildren(...[
    ['🔴 Waiting on me.', 'Someone else opened an issue or pull request there, and it is still open.'],
    ['🟢 Active.', 'A commit in the last 30 days.'], ['🟡 Quiet.', 'The last commit was 31 to 180 days ago.'],
    ['⚪ Dormant.', 'No commit for more than 180 days. Not a verdict: a finished tool needs no commits.'],
  ].map(([b, t]) => { const li = el('li'); li.append(el('strong', {}, b), ` ${t}`); return li; }));
  $('#decide-title').parentElement.querySelector('.note').textContent = 'Based on public GitHub records only: the newest 100 commits and 30 releases per project.';
  $('#pick-title').textContent = 'Pick a project:';
  $('#pick-row').replaceChildren(...groups.map((g) => el('a', { class: 'pick-app', href: mineHref(g.p.name), title: g.p.description ?? g.name }, `${g.p.name} · ${g.label.tag}`)));
  const check = el('p', { class: 'note check-line' });
  check.append('Already downloaded one? ', el('a', { href: 'check.html' }, 'Check your file is the real one →'), ' (in your browser, nothing uploaded)');
  $('#pick-row').after(check);
}
