// The words the page uses for trackers, kinds, states and who acts next. Use these, never write new ones.
// Its own file because the rule behind every sentence lives here: a state is shown as the tracker
// reports it, the page never guesses, and every summary ends with FOOTER.
export const FOOTER = 'From public tracker records only. States are shown as each tracker reports them.';

export const TRACKERS = { github: 'GitHub', redmine: 'Redmine', bugzilla: 'Bugzilla', manual: 'listed by hand' };

export const KINDS = { pull_request: 'pull request', issue: 'issue', bug: 'bug report' };

export const STATES = { open: 'open', merged: 'merged', closed: 'closed' };

export const WAITING = {
  reviewers: 'waiting on reviewers',
  maintainers: 'waiting on maintainers',
  author: 'waiting on me',
  nobody: 'done',
};

export function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

// The steps a contribution goes through, in the order a reader expects them.
export function stepsFor(kind) {
  return kind === 'pull_request'
    ? ['Sent', 'Reviewed', 'Checks', 'Merged']
    : ['Reported', 'Seen by the project', 'Worked on', 'Closed'];
}
