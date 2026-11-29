// The parts every page shares: the header's status line, the banners, the footer.
// Its own file because each page calls it once, after the data has loaded, and because the honesty
// rules live here: the page says how old its data is, and which tracker failed on the last run.
import { $, agoText, el } from './dom.js';
import { FOOTER, TRACKERS } from './wording.js';

const STALE_MS = 30 * 3600e3; // a daily schedule that is a few hours late is still normal

function sourceName(name) {
  const [tracker, label] = name.split(':');
  return label ? `${TRACKERS[tracker] ?? tracker} (${label})` : (TRACKERS[tracker] ?? tracker);
}

export function renderChrome(data) {
  const status = $('#status');
  if (status) {
    const age = Date.now() - Date.parse(data.generated_at);
    status.textContent = `Collected ${agoText(data.generated_at)}`;
    status.classList.toggle('warn', age > STALE_MS);
  }
  const banner = $('#banner');
  if (banner) {
    const failed = data.sources.filter((s) => !s.ok);
    const lines = failed.map((s) => `${sourceName(s.name)} did not answer on the last run; its items are from ${s.collected_at ? agoText(s.collected_at) : 'an earlier run'}.`);
    if (Date.now() - Date.parse(data.generated_at) > STALE_MS) lines.unshift('The data is more than a day old: the scheduled collection is late.');
    banner.textContent = lines.join(' ');
    banner.hidden = lines.length === 0;
  }
  const foot = $('#foot');
  if (foot) {
    foot.replaceChildren(
      el('span', {}, FOOTER),
      el('span', {}, `Sources: ${data.sources.map((s) => `${sourceName(s.name)} ${s.count}`).join(' · ')}`),
    );
  }
}

export function renderError(error) {
  const status = $('#status');
  if (status) {
    status.textContent = `Could not load the data: ${error.message}`;
    status.classList.add('warn');
  }
}
