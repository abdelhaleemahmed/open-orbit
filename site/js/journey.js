// The journey of one contribution: its six steps, from being sent to being part of the project, said
// for hero.js to draw. Its own file because these are a contribution's words; list.js below only chooses
// the contribution. After craft-watch's journey (site/journey.js), MIT License: see
// LICENSES/craft-watch-MIT.txt. Its steps are a contribution's, read from the record's own fields: a step
// the tracker says nothing about is "not reported"; nothing is guessed. Releases are not collected, so
// steps 5 and 6 are "linked to its report" and "in the project" rather than "in a version" and "installed".
import { agoText, dayText } from './dom.js';
import { drawHero } from './hero.js';
import { plainTitle } from './plain.js';
import { isChange, journeyHref, ref, waitingText } from './items.js';
import { COLOURS, shortName } from './sky-map.js';
import { KINDS, TRACKERS } from './wording.js';
import { related } from './links.js';

const DAY = 24 * 3600e3;
const failing = (i) => (i.checks === 'FAILURE' || i.checks === 'ERROR') && i.merge_state !== 'UNSTABLE';
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

// The six steps, plain or technical, and which of them the contribution has reached.
function steps(i, items, technical) {
  const rel = related(i, items);
  const fixes = rel.filter((r) => r.role === 'fixed by');
  const fixedBy = fixes.map((r) => r.item).filter(Boolean);
  const reportTo = rel.find((r) => r.role === 'fixes');
  const done = i.state === 'merged' ? `part of ${shortName(i.project)} since ${dayText(i.merged_at)}`
    : i.state === 'closed' ? `closed ${dayText(i.closed_at)}${isChange(i) ? ', not added' : ''}` : waitingText(i);
  if (isChange(i)) {
    const reviewed = Boolean(i.approvals || i.review);
    return [
      { title: `1 · I send ${i.kind === 'patch' ? 'a patch' : 'a change'}`, sub: technical ? `${ref(i)} · ${i.created_at}` : `sent ${dayText(i.created_at)}`, lit: true , href: i.url },
      { title: '2 · Checked by people', lit: reviewed && i.review !== 'CHANGES_REQUESTED', red: i.review === 'CHANGES_REQUESTED',
        sub: technical ? `review ${i.review ?? 'not reported'} · ${plural(i.approvals ?? 0, 'approval')}`
          : i.review === 'CHANGES_REQUESTED' ? 'changes asked for' : i.approvals ? `${plural(i.approvals, 'approval')} recorded` : 'no approval recorded' },
      { title: '3 · Tested by robots', lit: i.checks === 'SUCCESS' || (Boolean(i.checks) && !failing(i)), red: failing(i),
        sub: technical ? `checks ${i.checks ?? 'none'}${i.kind === 'patch' ? '' : ` · merge state ${i.merge_state ?? 'not reported'}`}`
          : i.checks === 'SUCCESS' ? 'all robot checks passed' : failing(i) ? 'robot checks failing'
            : i.checks ? (i.merge_state === 'UNSTABLE' ? 'a check that is not required failed' : 'robot checks running') : 'no robot checks reported' },
      { title: '4 · Added to the project', lit: i.state === 'merged',
        sub: i.state === 'merged' ? `added ${dayText(i.merged_at)}${i.merged_by ? ` by ${i.merged_by}` : ''}` : i.state === 'closed' ? 'closed, not added'
          : technical ? `mergeable ${i.mergeable ?? 'not reported'}` : 'not added yet' },
      { title: '5 · Linked to its report', lit: Boolean(reportTo), link: reportTo,
        sub: reportTo ? `fixes ${reportTo.item ? `${shortName(reportTo.item.project)} ${ref(reportTo.item)}` : reportTo.id}` : 'no report linked' },
      { title: '6 · In the project', lit: i.state === 'merged', sub: done },
    ];
  }
  const fixAdded = fixedBy.filter((x) => x.state === 'merged');
  return [
    { title: `1 · I report ${i.kind === 'bug' ? 'a bug' : 'an issue'}`, sub: technical ? `#${i.number} · ${i.created_at}` : `reported ${dayText(i.created_at)}`, lit: true , href: i.url },
    { title: '2 · Read by the team', lit: Boolean(i.comments) || Boolean(i.status_text && i.status_text !== 'New'),
      sub: i.status_text ? `status: ${i.status_text}` : i.comments ? `${plural(i.comments, 'comment')}` : 'no answer recorded' },
    { title: '3 · A fix is sent', lit: fixes.length > 0, link: fixes[0],
      sub: fixes.length ? `fix: ${fixes[0].item ? `${shortName(fixes[0].item.project)} ${ref(fixes[0].item)}` : fixes[0].id}` : 'no fix linked' },
    { title: '4 · The fix is added', lit: fixAdded.length > 0,
      sub: fixAdded.length ? `merged ${dayText(fixAdded[0].merged_at)}` : fixes.length ? 'not merged yet' : 'no fix linked' },
    { title: '5 · Status now', lit: i.state !== 'open', sub: technical ? `state ${i.state} · ${i.status_text ?? 'no status text'}` : (i.status_text ?? i.state) },
    { title: '6 · Closed', lit: i.state !== 'open', sub: done },
  ];
}

// The hero for one contribution, as a description for hero.js. view: { plain, xray }; focus: { item, reason }.
export function renderHero(svg, data, groups, focus, view) {
  const technical = !view.plain || view.xray;
  const end = Date.parse(data.generated_at);
  const items = data.items;
  const i = focus.item;
  const merge = items.filter((x) => x.merged_at).map((x) => (Date.parse(x.merged_at) - Date.parse(x.created_at)) / DAY).sort((a, b) => a - b);
  const median = merge.length ? merge[Math.floor((merge.length - 1) / 2)] : null;
  const inWeek = (iso) => iso && end - Date.parse(iso) < 7 * DAY;
  const list = steps(i, items, technical).map((s) => ({ ...s, href: s.href ?? (s.link?.item ? journeyHref(s.link.item) : null) }));
  const all = items.filter((x) => x.project === i.project);
  const n = (st) => all.filter((x) => x.state === st).length;
  const rel = related(i, items);
  const yes = (v) => (v ? '✓' : '?');
  const pr = isChange(i);  // review, checks and merge fields exist only for changes
  drawHero(svg, {
    brand: `${shortName(i.project)} · collected ${agoText(data.generated_at)}`,
    chips: [['changes this week', String(items.filter((x) => inWeek(x.updated_at)).length), '#FFFFFF'],
      ['from sent to merged', median === null ? 'none yet' : `~${median < 1 ? '<1' : Math.round(median)} d`, '#BFDBFE'],
      ['waiting on me', String(items.filter((x) => x.state === 'open' && x.waiting_on === 'author').length), '#FCA5A5']],
    tabs: groups.map((g, k) => ({ label: shortName(g.name), title: g.name, colour: COLOURS[k % COLOURS.length], on: g.name === i.project,
      href: `journey.html?project=${encodeURIComponent(g.name)}#all` })),
    speed: technical ? {
      bars: [...Array(7)].map((_, k) => { const to = end - (6 - k) * DAY; return items.filter((x) => { const t = Date.parse(x.created_at); return t > to - DAY && t <= to; }).length; }),
      stats: [['sent / week', items.filter((x) => inWeek(x.created_at)).length], ['merged / week', items.filter((x) => inWeek(x.merged_at)).length],
        ['closed / week', items.filter((x) => x.state === 'closed' && inWeek(x.closed_at)).length], ['open now', items.filter((x) => x.state === 'open').length],
        ['projects', new Set(items.map((x) => x.project)).size], ['trackers', new Set(items.map((x) => x.tracker)).size]],
    } : null,
    title: technical ? `${ref(i)} ${i.title}` : plainTitle(i.title), titleHref: i.url, reason: focus.reason, steps: list,
    mates: all.filter((x) => x.id !== i.id).slice(0, 7).map((x) => x.kind !== 'pull_request'),
    hollow: !pr, ring: i.state === 'open' && i.waiting_on === 'author', retried: Boolean(i.checks_retried), closed: i.state === 'closed', badge: 'check',
    strip: { title: `${shortName(i.project).toUpperCase()} · LATEST CONTRIBUTIONS`, empty: '',
      points: [...all].sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-6)
        .map((x) => ({ label: ref(x), title: x.title, href: journeyHref(x), me: x.id === i.id })) },
    counts: [`In ${shortName(i.project)}: ${all.length} sent · ${n('merged')} merged · ${n('closed')} closed · ${n('open')} waiting`,
      'lines: one per other contribution to this project · white = a pull request, grey = an issue or report'],
    xray: view.xray ? { caption: 'what the tracker says', lines: [['head', 'THE CONTRIBUTION'],
      ...(!pr ? [] : [[yes(i.approvals), i.approvals ? `${plural(i.approvals, 'approval')} recorded` : 'approvals: not reported'],
        [i.review === 'CHANGES_REQUESTED' ? '⚑' : yes(i.review), `review decision: ${i.review ?? 'not reported'}`],
        [failing(i) ? '⚑' : yes(i.checks), `checks: ${i.checks ?? 'not reported'}${i.checks_total ? ` · ${i.checks_passed ?? '?'}/${i.checks_total} passed` : ''}`],
        ...(i.checks_retried ? [['·', 'a check failed, was retried, then passed']] : []),
        // Self-merge is a neutral fact, not a verdict (craft-watch's wording).
        ...(i.merged_by ? [[i.merged_by === data.owner.github ? '·' : '✓', i.merged_by === data.owner.github ? 'merged by its author' : `merged by ${i.merged_by}`]] : []),
        // A patch sent by e-mail has no merge state or mergeable flag: those are GitHub's, not a mailing list's.
        ...(i.kind === 'patch' ? [] : [[i.merge_state === 'UNSTABLE' ? '·' : yes(i.merge_state), `merge state: ${i.merge_state ?? 'not reported'}`],
          [i.mergeable === 'CONFLICTING' ? '⚑' : yes(i.mergeable), `mergeable: ${i.mergeable ?? 'not reported'}`]])]),
      ['·', `${plural(i.comments ?? 0, 'comment')} · labels: ${i.labels.length ? i.labels.join(', ') : 'none'}`],
      ['head', 'THE RECORD'], ['·', `${TRACKERS[i.tracker]} ${KINDS[i.kind]} · ${i.id}`],
      ['·', `status as reported: ${i.status_text ?? 'none'}`], ['·', `last change ${agoText(i.updated_at)}`],
      ['head', 'LINKS'], ...(rel.length ? rel.map((r) => ['✓', `${r.role} ${r.item ? `${r.item.project} ${ref(r.item)}` : r.id}`]) : [['?', 'no links recorded']])] } : null,
    headline: 'One contribution, from idea to the project.',
    legend: [['#FFFFFF', 'pull request'], ['#C9D1DC', 'issue or report (ring)', true], ['#22C55E', 'passed, added'],
      ['#EF4444', 'changes asked or checks failing'], ['#60A5FA', 'linked, in the project'], ['#6B7585', 'closed without merging']],
  });
}
