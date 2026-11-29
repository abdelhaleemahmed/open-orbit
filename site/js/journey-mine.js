// The journey page for the owner's own projects (journey.html?view=mine): one commit, from idea to your
// computer, and every commit below. Its own file because these are a commit's words, not a contribution's:
// a change is a commit on the default branch; it counts as shipped in the first release published after
// it, as craft-watch counts a change as shipped (site/journey.js), MIT License: see LICENSES/craft-watch-MIT.txt.
// GitHub records no review for a commit pushed directly, so "checked by people" says so rather than guess.
import { agoText, dayText } from './dom.js';
import { drawHero } from './hero.js';
import { plainTitle } from './plain.js';
import { mineGroups } from './mine.js';
import { COLOURS } from './sky-map.js';
import { plural } from './wording.js';

const DAY = 24 * 3600e3;
export const mineJourney = (repo) => `journey.html?view=mine&project=${encodeURIComponent(repo)}#all`;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };

// Every commit of every listed project, as a row the lists can filter and draw: "merged" here means
// "in a release", "open" means "not in a release yet".
export function mineItems(data) {
  return data.projects.flatMap((p) => {
    const releases = [...p.releases].sort((a, b) => a.published_at.localeCompare(b.published_at));
    return p.commits.map((c) => {
      const rel = releases.find((r) => r.published_at >= c.t) ?? null;
      return { id: `${p.repo}@${c.sha}`, kind: 'commit', number: c.sha.slice(0, 7), title: c.title, url: c.url, project: p.repo,
        tracker: 'github', labels: [], created_at: c.t, updated_at: c.t, merged_at: rel?.published_at ?? null, closed_at: null,
        state: rel ? 'merged' : 'open', checks: c.checks, ai: c.ai, author: c.author, release: rel, waiting_on: null, p };
    });
  });
}

export function mineFocus(items, shown, id) {
  const picked = items.find((i) => i.id === id);
  if (picked) return { item: picked, reason: 'picked in the list' };
  const newest = [...(shown.length ? shown : items)].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return newest ? { item: newest, reason: 'newest change' } : null;
}

export function mineCounters(rows, at) {
  const released = rows.filter((i) => i.merged_at && Date.parse(i.merged_at) <= at);
  const releases = new Set(released.map((i) => `${i.project}@${i.release.tag}`));
  return [['changes (commits)', rows.length], ['in a release', released.length], ['waiting for a release', rows.length - released.length],
    ['releases', releases.size], ['checks passed', rows.filter((i) => i.checks === 'SUCCESS').length],
    ['checks failing', rows.filter((i) => i.checks === 'FAILURE' || i.checks === 'ERROR').length],
    ['no checks reported', rows.filter((i) => !i.checks).length], ['projects', new Set(rows.map((i) => i.project)).size]];
}

export function renderMineHero(svg, data, items, focus, view) {
  const technical = !view.plain || view.xray;
  const end = Date.parse(data.generated_at);
  const i = focus.item;
  const { p } = i;
  const rel = i.release;
  const failing = i.checks === 'FAILURE' || i.checks === 'ERROR';
  const inWeek = (iso) => iso && end - Date.parse(iso) < 7 * DAY;
  const toRelease = median(items.filter((x) => x.merged_at).map((x) => (Date.parse(x.merged_at) - Date.parse(x.created_at)) / DAY));
  const mates = items.filter((x) => x.project === i.project && x.id !== i.id && x.release?.tag === rel?.tag);
  const all = items.filter((x) => x.project === i.project);
  const groups = mineGroups(data);
  drawHero(svg, {
    brand: `${p.name} · collected ${agoText(data.generated_at)}`,
    chips: [['changes this week', String(items.filter((x) => inWeek(x.created_at)).length), '#FFFFFF'],
      ['from idea to a release', toRelease === null ? 'none yet' : `~${toRelease < 1 ? '<1' : Math.round(toRelease)} d`, '#BFDBFE'],
      ['waiting for a release', String(items.filter((x) => !x.merged_at).length), '#FDE68A']],
    tabs: groups.map((g, k) => ({ label: g.p.name, title: g.p.description ?? g.name, colour: COLOURS[k % COLOURS.length], on: g.name === i.project, href: mineJourney(g.name) })),
    speed: technical ? {
      bars: [...Array(7)].map((_, k) => { const to = end - (6 - k) * DAY; return items.filter((x) => { const t = Date.parse(x.created_at); return t > to - DAY && t <= to; }).length; }),
      stats: [['commits / week', items.filter((x) => inWeek(x.created_at)).length],
        ['releases / week', data.projects.reduce((n, q) => n + q.releases.filter((r) => inWeek(r.published_at)).length, 0)],
        ['idea → release', toRelease === null ? 'none yet' : `${toRelease.toFixed(1)} d`],
        ['checks failing', items.filter((x) => x.checks === 'FAILURE' || x.checks === 'ERROR').length],
        ['open from others', data.projects.reduce((n, q) => n + q.others.filter((o) => o.state === 'open' && !o.mine).length, 0)],
        ['projects', data.projects.length]],
    } : null,
    title: technical ? `${i.number} ${i.title}` : plainTitle(i.title), titleHref: i.url, reason: focus.reason,
    steps: [
      { title: '1 · I write a change', sub: technical ? `${i.number} · ${i.created_at}` : `written ${dayText(i.created_at)}`, lit: true, href: i.url },
      { title: '2 · Checked by people', sub: 'no review recorded for a commit', lit: false },
      { title: '3 · Tested by robots', lit: i.checks === 'SUCCESS', red: failing,
        sub: technical ? `checks ${i.checks ?? 'none'}` : i.checks === 'SUCCESS' ? 'all robot checks passed' : failing ? 'robot checks failed' : i.checks ? 'robot checks running' : 'no robot checks reported' },
      { title: '4 · Added to the project', sub: `on ${p.name}'s main branch, ${dayText(i.created_at)}`, lit: true },
      { title: '5 · In a new version', sub: rel ? `in version ${rel.tag}` : 'waiting for the next version', lit: Boolean(rel), href: rel?.url },
      { title: '6 · On your computer', sub: rel ? 'once you download it' : 'nothing to install yet', lit: Boolean(rel), href: rel ? `${p.url}/releases` : null },
    ],
    mates: mates.slice(0, 7).map(() => false), hollow: false, ring: failing, closed: false, badge: 'laptop',
    strip: { title: 'VERSION HISTORY', empty: 'no releases yet',
      points: [...p.releases].sort((a, b) => a.published_at.localeCompare(b.published_at)).slice(-6)
        .map((r) => ({ label: r.tag, title: `${r.tag} · ${dayText(r.published_at)}`, href: r.url, me: r.tag === rel?.tag })) },
    counts: [`In ${p.name}: ${plural(all.length, 'change')} · ${all.filter((x) => x.merged_at).length} in a release · ${all.filter((x) => !x.merged_at).length} waiting · ${plural(p.releases_total, 'release')}`,
      `lines: one per other change in ${rel ? `version ${rel.tag}` : 'the next version'} · the newest ${p.commits.length} commits are in the data`],
    xray: view.xray ? { caption: 'what GitHub says', lines: [['head', 'THE CHANGE'],
      [i.checks === 'SUCCESS' ? '✓' : failing ? '⚑' : '?', `checks: ${i.checks ?? 'not reported'}`], ['·', `commit ${i.number} · by ${i.author ?? 'not recorded'}`],
      ['?', 'review: not recorded for a commit'],
      ['·', i.ai ? 'tagged with an AI co-author' : 'no AI co-author tag'],
      ['head', `THE RELEASE ${rel ? rel.tag : '· not shipped yet'}`],
      ...(rel ? [['·', `published ${dayText(rel.published_at)}`], [rel.prerelease ? '⚑' : '✓', rel.prerelease ? 'a pre-release' : 'a full release'],
        [rel.assets.some((f) => f.sha256) ? '✓' : '?', rel.assets.length ? `SHA-256 published for ${rel.assets.filter((f) => f.sha256).length} of ${plural(rel.assets.length, 'file')}` : 'no files: source only'],
        ['?', 'built by CI from the tagged commit: not found']] : [['?', 'no release after this change yet']]),
      ['head', 'THE PROJECT'], ['·', `${p.language ?? 'language not reported'} · licence ${p.licence ?? 'not stated'}`],
      ['·', `${plural(p.stars, 'star')} · ${plural(p.forks, 'fork')}`],
      [p.scorecard ? '·' : '?', p.scorecard ? `OpenSSF Scorecard: ${p.scorecard.score}/10` : 'OpenSSF Scorecard: not scored'],
      [(p.advisories ?? []).length ? '⚑' : '✓', (p.advisories ?? []).length ? plural(p.advisories.length, 'published advisory', 'published advisories') : 'no published advisories']] } : null,
    headline: 'One change, from idea to your computer.',
    legend: [['#FFFFFF', 'a change (commit)'], ['#22C55E', 'passed checks'], ['#EF4444', 'checks failed'], ['#60A5FA', 'in a version'], ['#3A4252', 'not yet']],
  });
}
