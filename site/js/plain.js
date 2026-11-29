// Plain words for people who are not developers: tidy a title by rule, and say what kind of change it is.
// Its own file because the landing page, the project pages and the journey all speak this way. Titles
// are tidied by rule (prefixes and numbers removed), never rewritten by an AI.
// Copied from craft-watch (site/plain.js: plainTitle, groupOf, GROUPS), Copyright (c) 2026 Overprivileged,
// MIT License: see LICENSES/craft-watch-MIT.txt.
export const GROUPS = ['New', 'Fixed', 'Faster', 'Languages', 'Other changes'];

// Removes prefixes such as "fix(ui):", "M7:", "[Bug]", and numbers such as "(#4103)" or "#123".
export function plainTitle(title) {
  let t = (title ?? '').trim();
  t = t.replace(/^\[[^\]]+\]\s*/, '');
  // Linux subjects stack subsystem prefixes ("scsi: ch: ..."); up to three are removed, where craft-watch removes one.
  for (let k = 0; k < 3; k++) t = t.replace(/^[a-z][a-z0-9_-]*(\([^)]*\))?!?:\s*/i, '');
  t = t.replace(/^M\d+[:\s-]+/i, '');
  t = t.replace(/\s*\(#\d+(?:,\s*#\d+)*\)/g, '');
  t = t.replace(/\s*#\d+\b/g, '');
  t = t.replace(/\s+/g, ' ').trim();
  if (!t) return 'A change was made';
  const sentence = t.charAt(0).toUpperCase() + t.slice(1);
  return sentence.length > 110 ? `${sentence.slice(0, 107)}…` : (/[.!?…]$/.test(sentence) ? sentence : `${sentence}.`);
}

// Which plain group a change belongs to, from its title words.
export function groupOf(title) {
  const t = (title ?? '').toLowerCase();
  if (/translat|locali[sz]|language|\bi18n\b|\bl10n\b|catalog rows/.test(t)) return 'Languages';
  if (/\bperf|faster|speed|optimi[sz]|quicker|lag\b/.test(t)) return 'Faster';
  if (/^(fix|bug|crash|repair|resolve|patch)|\b(fix|fixes|crash|bug|broken|wrong|stops?)\b/.test(t)) return 'Fixed';
  if (/^(feat|add|allow|new|support|introduce|enable|implement)|\b(new|support|add|adds|added)\b/.test(t)) return 'New';
  return 'Other changes';
}

// Items in the plain groups, in GROUPS order, empty groups left out: [[group, items], ...].
export function grouped(items, titleOf = (i) => i.title) {
  const by = new Map(GROUPS.map((g) => [g, []]));
  for (const i of items) by.get(groupOf(titleOf(i))).push(i);
  return [...by].filter(([, list]) => list.length);
}
