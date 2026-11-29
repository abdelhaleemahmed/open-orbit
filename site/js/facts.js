// Facts worth a line: a burst (many events close together) and the busiest day.
// Its own file because the landing page's rotating fact and the journey's banner both use them.
// The burst rule is craft-watch's mergeBurst (site/journey.js, MIT License: see LICENSES/craft-watch-MIT.txt):
// more than 10 events, each within 30 minutes of the one before. For contributions the events are merges;
// for the owner's own projects they are commits (a release is not a burst of changes).
const DAY = 24 * 3600e3;
const dayFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export function burst(times, gap = 30 * 60e3, more = 10) {
  const sorted = [...times].sort((a, b) => a - b);
  let best = null;
  let group = [];
  const consider = () => {
    if (group.length > more && (!best || group.length > best.count)) {
      best = { count: group.length, minutes: Math.max(1, Math.round((group[group.length - 1] - group[0]) / 60e3)), at: group[0] };
    }
  };
  for (const t of sorted) {
    if (group.length && t - group[group.length - 1] > gap) { consider(); group = []; }
    group.push(t);
  }
  consider();
  return best;
}

export const burstText = (b, what) => `${b.count} ${what} in ${b.minutes < 120 ? `${b.minutes} min` : `${(b.minutes / 60).toFixed(1)} h`} · ${dayFmt.format(b.at)}`;

// The calendar day (reader's time zone) with the most events: { day, count }.
export function busiestDay(times) {
  const counts = new Map();
  for (const t of times) {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    counts.set(d.getTime(), (counts.get(d.getTime()) ?? 0) + 1);
  }
  let best = null;
  for (const [day, count] of counts) if (!best || count > best.count) best = { day, count };
  return best && { ...best, text: `${dayFmt.format(best.day)}: ${best.count}` };
}

export { DAY };
