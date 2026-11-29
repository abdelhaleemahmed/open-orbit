// The journey of one contribution: its steps, who acts next, its links, and the X-RAY of its raw fields.
// Its own file because it is the page's centre piece, as craft-watch's "journey of one change" is; the
// list below it (list.js) only chooses which contribution this file draws. Every step's text comes from
// the record's own fields; a step the tracker says nothing about is shown as "not reported".
import { $, agoText, dayText, el, link } from './dom.js';
import { journeyHref, projectHref, waitingText } from './items.js';
import { KINDS, PR_STEPS, REPORT_STEPS, TRACKERS } from './wording.js';

function step(title, sub, cls) {
  const box = el('div', { class: `step ${cls}` });
  box.append(el('div', { class: 't' }, title), el('div', { class: 's' }, sub));
  return box;
}

function prSteps(i) {
  const [sent, reviewed, checks, merged] = PR_STEPS;
  const out = [step(sent, dayText(i.created_at), 'done')];
  if (i.review === 'CHANGES_REQUESTED') out.push(step(reviewed, 'changes requested', 'blocked'));
  else if (i.review === 'APPROVED' || i.approvals) out.push(step(reviewed, `${i.approvals || 1} approval${i.approvals > 1 ? 's' : ''}`, 'done'));
  else out.push(step(reviewed, i.state === 'open' ? 'waiting for a review' : 'no approval recorded', i.state === 'open' ? 'now' : ''));
  if (i.checks === 'SUCCESS') out.push(step(checks, 'all passed', 'done'));
  else if (i.checks === 'FAILURE' || i.checks === 'ERROR') {
    out.push(step(checks, i.merge_state === 'UNSTABLE' ? 'a check that is not required fails' : 'failing', i.merge_state === 'UNSTABLE' ? 'done' : 'blocked'));
  } else if (i.checks === 'PENDING') out.push(step(checks, 'running', 'now'));
  else out.push(step(checks, 'none reported', ''));
  if (i.state === 'merged') out.push(step(merged, dayText(i.merged_at), 'done'));
  else if (i.state === 'closed') out.push(step(merged, `closed without merging, ${dayText(i.closed_at)}`, 'stopped'));
  else out.push(step(merged, i.review === 'APPROVED' ? 'waiting to be merged' : 'not yet', i.review === 'APPROVED' ? 'now' : ''));
  return out;
}

function reportSteps(i, fixes) {
  const [reported, status, fix, closed] = REPORT_STEPS;
  return [
    step(reported, dayText(i.created_at), 'done'),
    step(status, i.status_text || i.state, i.state === 'open' ? 'now' : 'done'),
    step(fix, fixes.length ? `${fixes.length} linked` : 'none linked', fixes.length ? 'done' : ''),
    step(closed, i.state === 'open' ? 'not yet' : dayText(i.closed_at), i.state === 'open' ? '' : 'done'),
  ];
}

// Links both ways: a Redmine issue names its pull request; that pull request is shown as fixing it.
function related(i, items) {
  const byId = new Map(items.map((x) => [x.id, x]));
  const out = i.links.map((id) => ({ id, item: byId.get(id), role: 'fixed by' }));
  for (const x of items) if (x.links.includes(i.id)) out.push({ id: x.id, item: x, role: 'fixes' });
  return out;
}

function relatedList(rel) {
  const ul = el('ul', { class: 'list' });
  for (const r of rel) {
    const li = el('li', {}, `${r.role === 'fixes' ? 'This fixes' : 'Fixed by'} `);
    if (r.item) li.append(el('a', { href: journeyHref(r.item) }, `${r.item.project} #${r.item.number}: ${r.item.title}`));
    else {
      const m = /^github:([^#]+)#(\d+)$/.exec(r.id);
      li.append(m ? link(`https://github.com/${m[1]}/pull/${m[2]}`, `${m[1]} #${m[2]}`) : el('span', {}, r.id));
      li.append(' (someone else\'s pull request)');
    }
    ul.append(li);
  }
  return ul;
}

function xray(i) {
  const dl = el('dl');
  const rows = [['id', i.id], ['tracker', TRACKERS[i.tracker]], ['status as reported', i.status_text],
    ['review decision', i.review], ['approvals', i.approvals], ['checks', i.checks],
    ['mergeable', i.mergeable], ['merge state', i.merge_state], ['labels', i.labels.join(', ')],
    ['comments', i.comments], ['created', i.created_at], ['last change', i.updated_at],
    ['merged', i.merged_at], ['closed', i.closed_at], ['collected from', i.source]];
  for (const [k, v] of rows) {
    if (v === null || v === undefined || v === '') continue;
    dl.append(el('dt', {}, k), el('dd', {}, v));
  }
  return dl;
}

export function renderJourney(i, items) {
  const box = $('#journey');
  const rel = related(i, items);
  const title = el('h1', { class: 'journey-title' });
  title.append(link(i.url, i.title));
  const meta = el('p', { class: 'journey-meta' });
  meta.append(el('a', { href: projectHref(i.project) }, i.project),
    ` · ${TRACKERS[i.tracker]} ${KINDS[i.kind]} #${i.number} · sent ${dayText(i.created_at)} · last change ${agoText(i.updated_at)}`);
  const steps = el('div', { class: 'steps' });
  steps.append(...(i.kind === 'pull_request' ? prSteps(i) : reportSteps(i, rel.filter((r) => r.role === 'fixed by'))));
  const waiting = el('p', { class: `waiting ${i.waiting_on === 'author' ? 'waiting-author' : ''}` }, waitingText(i));
  box.replaceChildren(title, meta, steps, waiting);
  if (rel.length) box.append(el('h3', {}, 'Linked'), relatedList(rel));
  $('#xray-body').replaceChildren(xray(i));
  document.title = `Contrib Watch · ${i.project} #${i.number}`;
}
