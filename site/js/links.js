// Links both ways between contributions: a Redmine issue names the pull request that fixes it (its
// "Pull request" field); that pull request is then shown as fixing the issue.
// Its own file because the hero and the list both need it, and the rule is one: a link is only ever
// read from a record's own `links` field, never guessed from titles.
export function related(i, items) {
  const byId = new Map(items.map((x) => [x.id, x]));
  const out = i.links.map((id) => ({ id, item: byId.get(id), role: 'fixed by' }));
  for (const x of items) if (x.links.includes(i.id)) out.push({ id: x.id, item: x, role: 'fixes' });
  return out;
}
