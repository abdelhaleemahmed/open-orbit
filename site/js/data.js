// One shared load of data/contributions.json per page.
// 'no-cache' = ask the server if the file changed (cheap 304 when it didn't) instead of downloading it every time.
// Copied from craft-watch (site/data.js), Copyright (c) 2026 Overprivileged, MIT License: see LICENSES/craft-watch-MIT.txt.
let pending = null;

export function loadData({ fresh = false } = {}) {
  if (!pending || fresh) {
    pending = fetch('data/contributions.json', { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      });
    pending.catch(() => { pending = null; });
  }
  return pending;
}
