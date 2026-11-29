// The project page for one of the owner's own projects (project.html?mine=NAME), and their list.
// Its own file because an own project is read the way craft-watch reads an app (site/app-page.js: version
// map, "Should I update today?", "What do we see for my version?", "Get the real one", "Get alerts", the
// numbers, "What changed"), MIT License: see LICENSES/craft-watch-MIT.txt - in the same panels the
// contribution page uses, with their headings changed. Everything is from public GitHub records.
import { $, agoText, dayText, el, link, svgEl } from './dom.js';
import { activity, fixOf, mineGroups, mineHref } from './mine.js';
import { mineJourney } from './journey-mine.js';
import { COLOURS } from './sky-map.js';
import { dayScale } from './time-scales.js';
import { plural } from './wording.js';
import { grouped, plainTitle } from './plain.js';

const DAY = 24 * 3600e3;
const MONO = 'JetBrains Mono, ui-monospace, monospace';
const text = (sel, t) => { $(sel).textContent = t; };
const li = (...parts) => { const x = el('li'); x.append(...parts); return x; };

// The version map: one lane, every commit a dot, every release a ring with its version, on collapsed days.
function versionMap(svg, p, colour, end) {
  const X0 = 60; const X1 = 1110; const Y = 160;
  const marks = [...p.commits.map((c) => ({ created_at: c.t, kind: 'commit', title: c.title })),
    ...p.releases.map((r) => ({ created_at: r.published_at, kind: 'release', title: r.tag }))];
  svg.replaceChildren();
  svg.append(svgEl('line', { x1: X0, y1: Y, x2: X1 + 30, y2: Y, stroke: colour, 'stroke-width': 3, 'stroke-opacity': 0.7, 'stroke-linecap': 'round' }));
  if (!marks.length) return;
  const scale = dayScale(marks, end, X0, X1);
  const fmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: '2-digit' });
  let last = -Infinity;
  scale.days.forEach((d, k) => {
    const x = X0 + k * scale.w;
    const gap = k ? Math.round((d - scale.days[k - 1]) / DAY) - 1 : 0;
    svg.append(svgEl('line', { x1: x, y1: 70, x2: x, y2: 236, stroke: '#FFFFFF', 'stroke-opacity': gap ? 0.14 : 0.06, 'stroke-dasharray': gap ? '6 4' : '2 6' }));
    if (x - last >= 80) { svg.append(svgEl('text', { x: x + 3, y: 60, fill: '#C9D1DC', 'font-size': 12, 'font-weight': 600, 'font-family': MONO }, fmt.format(d))); last = x; }
    if (gap > 0 && scale.w >= 50) svg.append(svgEl('text', { x, y: 262, 'text-anchor': 'middle', fill: '#6B7585', 'font-size': 11, 'font-family': MONO }, `${gap} d skipped`));
  });
  // Marks on the same day share its column evenly, in order, so each one shows.
  const byDay = new Map();
  for (const m of [...marks].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const k = Math.min(scale.days.length - 1, Math.floor((scale.x(Date.parse(m.created_at)) - X0) / scale.w));
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(m);
  }
  let lastLabel = -Infinity;
  for (const [k, list] of [...byDay].sort((a, b) => a[0] - b[0])) {
    list.forEach((m, r) => {
      const x = X0 + (k + ((r + 0.5) / list.length) * 0.8) * scale.w;
      const g = svgEl('g', {});
      g.append(svgEl('title', {}, `${m.kind === 'commit' ? 'Commit' : 'Release'} · ${m.title} · ${dayText(m.created_at)}`));
      if (m.kind === 'commit') g.append(svgEl('circle', { cx: x, cy: Y, r: 3, fill: '#FFFFFF', 'fill-opacity': 0.55 }));
      else {
        g.append(svgEl('circle', { cx: x, cy: Y, r: 6.5, fill: '#0B0D12', stroke: colour, 'stroke-width': 3 }));
        if (x - lastLabel >= 70) { lastLabel = x; g.append(svgEl('text', { x, y: Y - 16, 'text-anchor': 'middle', fill: '#C9D1DC', 'font-size': 12, 'font-weight': 600, 'font-family': MONO }, m.title)); }
      }
      svg.append(g);
    });
  }
  svg.append(svgEl('text', { x: X1 + 30, y: 60, 'text-anchor': 'end', fill: '#6B7585', 'font-size': 12, 'font-weight': 600 }, 'now'));
}

// craft-watch's "Days from advisory to fix": the median, only when an advisory has a fixed release.
function advisoryStat(p) {
  const days = (p.advisories ?? []).map((a) => fixOf(a, p) && (Date.parse(fixOf(a, p).published_at) - Date.parse(a.published_at)) / DAY).filter((d) => d !== null && d !== undefined).sort((x, y) => x - y);
  if (!days.length) return [];
  const b = el('div', { class: 'stat' });
  b.append(el('span', { class: 'label' }, 'DAYS FROM ADVISORY TO FIX'), el('span', { class: 'value' }, days[Math.floor((days.length - 1) / 2)].toFixed(1)),
    el('span', { class: 'note' }, `median of ${plural(days.length, 'advisory', 'advisories')} with a fixed release`));
  return [b];
}

function result(box, colour, title, body, extra) {
  box.className = `result ${colour}`;
  box.replaceChildren(el('span', { class: 'title' }, title), el('span', { class: 'text' }, body));
  if (extra) box.append(extra);
}

function versionCard(p, tag) {
  const r = p.releases.find((x) => x.tag === tag);
  if (!r) return result($('#item-box'), 'grey', 'No releases yet', 'This project has not published a release; get it from the repository itself.', link(p.url, 'The repository →'));
  const since = p.commits.filter((c) => c.t > r.published_at).length;
  const latest = r === p.releases[0];
  result($('#item-box'), latest ? 'green' : 'yellow', latest ? 'Latest release' : `Newer release out: ${p.releases[0].tag}`,
    `${r.tag} was published ${dayText(r.published_at)}${r.prerelease ? ' (a pre-release)' : ''}; ${plural(since, 'commit')} since${since === 100 ? ' or more' : ''}.`,
    link(r.url, 'Its release page →'));
}

export function renderMine(data, name) {
  const groups = mineGroups(data);
  const group = groups.find((g) => g.p.name === name || g.name === name);
  for (const a of document.querySelectorAll('[data-view]')) a.setAttribute('aria-current', String(a.dataset.view === 'mine'));
  text('.sub', 'My own projects on GitHub: every commit and release, from public records.');
  for (const a of document.querySelectorAll('.navrow a')) {
    if (a.textContent.startsWith('← Space view')) a.setAttribute('href', 'index.html?view=mine');
    if (a.textContent === 'All projects') { a.textContent = 'All my projects'; a.setAttribute('href', 'project.html?view=mine'); }
  }
  $('#journey-link').textContent = 'Journey of one change →';
  $('#journey-link').setAttribute('href', 'journey.html?view=mine#all');
  if (!group) return renderMineIndex(groups, name);
  $('#journey-link').setAttribute('href', mineJourney(group.name).replace('#all', ''));
  const { p } = group;
  const end = Date.parse(data.generated_at);
  const colour = COLOURS[groups.indexOf(group) % COLOURS.length];
  const a = activity(p, end);
  $('#project').hidden = false;
  document.title = `Contrib Watch · ${p.name}`;
  document.documentElement.style.setProperty('--lane', colour);

  const week = (iso) => end - Date.parse(iso) < 7 * DAY;
  // As craft-watch: plain sentences from the commit messages, grouped by kind of change; releases first.
  const news = [['Releases', p.releases.filter((r) => week(r.published_at)).map((r) => li(link(r.url, r.tag), ` · ${dayText(r.published_at)}`))],
    ...grouped(p.commits.filter((c) => week(c.t)).slice(0, 8)).map(([g, list]) => [g, list.map((c) => li(link(c.url, plainTitle(c.title))))])]
    .filter(([, l]) => l.length);
  $('#news-groups').replaceChildren(...(news.length ? news.map(([h, l]) => { const d = el('div'); const ul = el('ul', { class: 'list' }); ul.append(...l); d.append(el('h3', {}, h), ul); return d; })
    : [el('p', { class: 'note' }, p.commits[0] ? `Nothing committed or released in the last 7 days. The latest commit was ${dayText(p.commits[0].t)}: "${p.commits[0].title}".` : 'No commits yet.')]));
  text('#see-all', 'See all changes →');
  $('#see-all').setAttribute('href', mineJourney(p.repo));
  $('#news-groups').previousElementSibling.textContent = 'Plain sentences from commit messages and release tags in the last 7 days.';

  text('#map-title', `${p.name} · version map`);
  $('#map-title').style.color = colour;
  text('#app-meta', [p.repo, p.language, p.licence && `licence ${p.licence}`, p.description].filter(Boolean).join(' · '));
  versionMap($('#map'), p, colour, end);
  $('#legend').replaceChildren(...[['dot commit', 'commit'], ['dot lane-ring', 'release'], ['dash', 'days with nothing happening are skipped']]
    .map(([c, t]) => { const s = el('span'); s.append(el('i', { class: c }), t); return s; }));

  const weeks = [...Array(12)].map((_, k) => p.commits.some((c) => { const age = end - Date.parse(c.t); return age >= k * 7 * DAY && age < (k + 1) * 7 * DAY; }));
  const active = weeks.filter(Boolean).length;
  text('#h-better', 'Is it moving?');
  text('#better-line', `${plural(p.commits.filter((c) => end - Date.parse(c.t) < 30 * DAY).length, 'commit')} in 30 days · ${plural(p.releases.filter((r) => end - Date.parse(r.published_at) < 90 * DAY).length, 'release')} in 90 days`);
  $('#bar-merged').style.width = `${Math.round((active / 12) * 100)}%`;
  $('#bar-closed').style.width = '0%';
  text('#better-meaning', `Commits in ${active} of the last 12 weeks.`);

  text('#h-where', 'Get the real one');
  const official = el('p');
  official.append('Official source: ', link(p.releases.length ? `${p.url}/releases` : p.url, p.releases.length ? `${p.repo} releases` : p.repo), '. Download only from there.');
  const files = p.releases[0]?.assets ?? [];
  const checker = el('p');
  checker.append(el('a', { href: `check.html?mine=${encodeURIComponent(p.name)}` }, 'Check your downloaded file →'), el('span', { class: 'note' }, ' (in your browser, nothing uploaded)'));
  $('#where').replaceChildren(official, el('p', { class: 'note' }, p.releases[0]
    ? `Latest release in our data: ${p.releases[0].tag} (${dayText(p.releases[0].published_at)}); GitHub publishes a SHA-256 for ${files.filter((f) => f.sha256).length} of its ${plural(files.length, 'file')}.`
    : 'No release is published yet.'), ...(files.length ? [checker] : []));
  text('#h-how', 'What it is');
  $('#how').replaceChildren(...[p.description ?? 'No description on GitHub.', `Written mostly in ${p.language ?? 'an unreported language'}; licence ${p.licence ?? 'not stated'}.`,
    `Started ${dayText(p.created_at)}; ${plural(p.commits_total, 'commit')}, ${plural(p.stars, 'star')}, ${plural(p.forks, 'fork')}.`,
    p.scorecard ? `OpenSSF Scorecard: ${p.scorecard.score}/10 (${p.scorecard.date}).` : 'OpenSSF Scorecard: not scored yet.',
    (p.advisories ?? []).length ? `${plural(p.advisories.length, 'published security advisory', 'published security advisories')}.` : 'No published security advisories.',
  ].map((t) => el('li', {}, t)));
  $('#how').nextElementSibling.textContent = 'From the repository\'s own GitHub record.';
  $('#alerts').replaceChildren(li('On the repository page, choose Watch, then Custom, and tick Releases.'),
    li('Or subscribe to the releases feed in any feed reader: ', link(`${p.url}/releases.atom`, `${p.url.replace('https://', '')}/releases.atom`), '.'));

  text('#h-next', 'Is it alive?');
  result($('#next-box'), a.light, a.title, `${a.why[0].toUpperCase()}${a.why.slice(1)}.`);
  $('#next-evidence').replaceChildren(...[p.commits[0] && `last commit ${agoText(p.commits[0].t)}: ${p.commits[0].title}`,
    p.releases[0] && `last release ${p.releases[0].tag}, ${dayText(p.releases[0].published_at)}`,
    ...a.waiting.map((o) => `${o.kind === 'issue' ? 'issue' : 'pull request'} #${o.number} by ${o.author}, opened ${agoText(o.created_at)}`),
    ...(p.advisories ?? []).map((x) => `advisory ${x.ghsa} (${x.severity ?? 'severity not given'}), ${dayText(x.published_at)}: ${fixOf(x, p) ? `fixed in ${fixOf(x, p).tag}` : 'no fixed release yet'}`)]
    .filter(Boolean).map((t) => el('li', {}, t)));

  text('#h-one', 'What do we see for one version?');
  const labels = document.querySelectorAll('.pickers label');
  labels[0].firstChild.textContent = 'Project ';
  labels[1].firstChild.textContent = 'Version ';
  $('#project-pick').replaceChildren(...groups.map((g) => el('option', { value: g.p.name, selected: g === group || null }, `${g.p.name} · ${g.label.tag}`)));
  $('#project-pick').onchange = () => { location.href = mineHref($('#project-pick').value); };
  $('#item-pick').replaceChildren(...(p.releases.length ? p.releases.map((r) => el('option', { value: r.tag }, `${r.tag} · ${dayText(r.published_at)}`)) : [el('option', { value: '' }, 'no releases')]));
  $('#item-pick').onchange = () => versionCard(p, $('#item-pick').value);
  versionCard(p, $('#item-pick').value);

  const stat = (label, value, note) => { const b = el('div', { class: 'stat' }); b.append(el('span', { class: 'label' }, label.toUpperCase()), el('span', { class: 'value' }, value), el('span', { class: 'note' }, note)); return b; };
  const perWeek = p.commits.filter((c) => end - Date.parse(c.t) < 84 * DAY).length / 12;
  $('#stats').replaceChildren(stat('Commits per week', perWeek.toFixed(1), 'average over the last 12 weeks, default branch'),
    stat('Releases', String(p.releases_total), p.releases[0] ? `latest ${p.releases[0].tag}` : 'none yet'),
    ...advisoryStat(p),
    // craft-watch's "Tagged AI co-author": the share of the newest commits with an AI Co-authored-by line.
    stat('Tagged AI co-author', p.commits.length ? `${Math.round((p.commits.filter((c) => c.ai).length / p.commits.length) * 100)}%` : '—',
      `of the newest ${plural(p.commits.length, 'commit')}, with a Co-authored-by AI tag`),
    stat('Stars', String(p.stars), `${plural(p.forks, 'fork')}`));

  text('#h-changed', 'What changed');
  text('#h-done', 'Releases');
  text('#h-open', 'Latest commits');
  $('#done').replaceChildren(...(p.releases.length ? p.releases.map((r) => li(link(r.url, r.tag), ` · ${dayText(r.published_at)}${r.prerelease ? ' · pre-release' : ''}`)) : [el('li', { class: 'note' }, 'No releases yet.')]));
  $('#open').replaceChildren(...p.commits.slice(0, 12).map((c) => li(link(c.url, c.title), ` · ${dayText(c.t)}`)));
}

function renderMineIndex(groups, name) {
  $('#index').hidden = false;
  text('#h-index', 'My projects');
  text('#index-note', `${name ? `"${name}" is not in my projects list. ` : ''}${plural(groups.length, 'project')}, most recently pushed first. The list is set in collector/config.json (my_projects).`);
  $('#counters').replaceChildren(...groups.map((g) => {
    const a = el('a', { class: 'counter project', href: mineHref(g.p.name) });
    a.append(el('strong', {}, g.p.releases[0]?.tag ?? '—'), el('span', { class: 'pname' }, g.p.name), el('span', { class: 'note' }, g.label.line));
    return a;
  }));
}
