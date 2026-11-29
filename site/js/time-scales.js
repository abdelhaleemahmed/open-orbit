// The map's two time scales: where a moment sits on a lane, and back again (for the replay's date).
// Its own file because the scale is the map's one real decision about time: craft-watch stretches its
// 30 days; contributions span years, so the normal view uses a log scale of age, and "Active only" uses
// one equal slot per day on which something happened (sent, merged, closed), so the empty days between
// take no room.
export const X0 = 270;      // the oldest contribution (the core is at x 230)
export const END_X = 1560;  // now
const DAY = 24 * 3600e3;

// Age on a log scale: the last days get room, years-old items still fit at the left.
export function timeScale(items, end) {
  const times = items.map((i) => Date.parse(i.created_at)).filter((t) => !Number.isNaN(t));
  const start = Math.min(...times);
  const maxAge = Math.max(2, (end - start) / DAY);
  const span = Math.log1p(maxAge);
  return {
    start, end, maxAge,
    x: (t) => END_X - (END_X - X0) * (Math.log1p(Math.max(0, (end - t) / DAY)) / span),
    t: (x) => end - Math.expm1(((END_X - x) / (END_X - X0)) * span) * DAY,
  };
}

// "Active only": the axis holds only the days on which something was sent, each day one equal slot,
// placed within its slot by the time of day; the empty days between them take no room at all.
const dayOf = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

// x0..x1: the span the days share (the landing map's by default; the project page's map is smaller).
export function dayScale(items, end, x0 = X0, x1 = END_X) {
  const moments = items.flatMap((i) => [i.created_at, i.merged_at ?? i.closed_at]).filter(Boolean).map(Date.parse);
  const days = [...new Set(moments.map(dayOf))].sort((a, b) => a - b);
  const w = (x1 - x0) / Math.max(days.length, 1);
  const slot = (t) => {
    const d = dayOf(t);
    let k = days.findIndex((x) => x >= d);
    if (k < 0) return days.length;          // after the last active day: now
    return days[k] === d ? k + Math.min(0.999, (t - d) / DAY) : k;
  };
  return {
    days, w, x0, start: days[0], end, maxAge: (end - days[0]) / DAY,
    x: (t) => Math.min(x1, x0 + slot(t) * w),
    t: (x) => {
      const k = Math.floor((x - x0) / w);
      if (k < 0) return days[0];
      if (k >= days.length) return end;
      return days[k] + (((x - x0) / w) - k) * DAY;
    },
  };
}

// A window replay (the last 7 or 30 days): a plain, even time scale from `start` to `end`, as craft-watch
// replays its windows. Anything before `start` sits at the left edge.
export function linearScale(start, end) {
  const span = Math.max(1, end - start);
  return {
    start, end, maxAge: span / DAY, linear: true,
    x: (t) => X0 + (END_X - X0) * Math.min(1, Math.max(0, (t - start) / span)),
    t: (x) => start + ((x - X0) / (END_X - X0)) * span,
  };
}
