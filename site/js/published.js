// The published-work page: totals, the topic table, the site table, every page and every video.
// Its own file because this page reads its own data file, data/published.json, written once a day by
// collector/published.py; nothing here is counted in the browser except the page filters.
// Text from the data is written with textContent only, and only https links are made (dom.js).
import { $, agoText, dayText, el, link } from './dom.js';

const STALE_MS = 48 * 3600e3;   // counted once a day: two days old means a run was missed
const KIND = { tutorial: 'Tutorial pages', documentation: 'Documentation pages', api: 'API pages', post: 'Blog posts' };
const SHORT = { tutorial: 'Tutorial', documentation: 'Documentation', api: 'API', post: 'Posts' };

const minutes = (s) => Math.round((s || 0) / 60);
const cell = (n) => el('td', n ? {} : { class: 'zero' }, n);

function totals(data) {
  const t = data.summary.totals;
  const tiles = [
    [t.tutorial, KIND.tutorial], [t.documentation, KIND.documentation], [t.api, KIND.api],
    [t.post, KIND.post], [t.videos, `Videos, ${minutes(t.seconds)} minutes`],
    [t.bilingual_pages, 'Pages in English and Arabic'],
  ];
  $('#totals').replaceChildren(...tiles.map(([n, label]) => {
    const box = el('div', { class: 'counter' });
    box.append(el('strong', {}, n), el('span', {}, label));
    return box;
  }));
  const month = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(data.generated_at));
  $('#cv-line').textContent = `${t.tutorial} tutorial, ${t.documentation} documentation and ${t.api} API reference pages `
    + `(${t.bilingual_pages} in English and Arabic), ${t.post} blog posts (${t.bilingual_posts} in both languages) `
    + `and ${t.videos} videos (${minutes(t.seconds)} minutes), all public, as of ${month}.`;
}

function topicTable(data) {
  const head = el('tr');
  head.append(el('th', {}, 'Topic'), ...data.formats.map((f) => el('th', {}, SHORT[f])), el('th', {}, 'Videos'), el('th', {}, 'Minutes'));
  const rows = [head];
  const order = [...data.topics, ...Object.keys(data.summary.by_topic).filter((t) => !data.topics.includes(t))];
  for (const topic of order) {
    const t = data.summary.by_topic[topic];
    if (!t) continue;
    const tr = el('tr');
    tr.append(el('td', {}, topic), ...data.formats.map((f) => cell(t[f])), cell(t.videos), cell(minutes(t.seconds)));
    rows.push(tr);
  }
  const s = data.summary.totals;
  const tr = el('tr', { class: 'total' });
  tr.append(el('td', {}, 'Total'), ...data.formats.map((f) => cell(s[f])), cell(s.videos), cell(minutes(s.seconds)));
  rows.push(tr);
  $('#topics').replaceChildren(...rows);
}

function siteTable(data) {
  const head = el('tr');
  head.append(el('th', {}, 'Site'), ...data.formats.map((f) => el('th', {}, SHORT[f])), el('th', {}, 'Languages'), el('th', {}, 'Counted'));
  const rows = [head];
  for (const src of data.sources) {
    const tr = el('tr');
    const name = el('td');
    name.append(link(src.base, src.name));
    if (src.name === 'YouTube') {
      const mins = minutes(data.videos.reduce((a, v) => a + (v.seconds || 0), 0));
      tr.append(name, el('td', { colspan: data.formats.length }, `${src.count} videos, ${mins} minutes`), el('td', {}, ''),
        el('td', {}, src.ok ? dayText(src.collected_at) : `failed, kept from ${src.collected_at ? dayText(src.collected_at) : 'an earlier run'}`));
    } else {
      const mine = data.pages.filter((p) => p.site === src.name);
      const langs = [...new Set(mine.flatMap((p) => p.langs))].map((l) => (l === 'ar' ? 'Arabic' : 'English')).join(', ');
      tr.append(name, ...data.formats.map((f) => cell(mine.filter((p) => p.format === f).length)), el('td', {}, langs || '—'),
        el('td', {}, src.ok ? dayText(src.collected_at) : `failed, kept from ${src.collected_at ? dayText(src.collected_at) : 'an earlier run'}`));
    }
    rows.push(tr);
  }
  $('#sites').replaceChildren(...rows);
}

function pageList(data) {
  const fmt = $('#f-format');
  const top = $('#f-topic');
  fmt.replaceChildren(el('option', { value: '' }, 'all'), ...data.formats.map((f) => el('option', { value: f }, KIND[f])));
  top.replaceChildren(el('option', { value: '' }, 'all'), ...data.topics.map((t) => el('option', { value: t }, t)));
  const draw = () => {
    const shown = data.pages.filter((p) => (!fmt.value || p.format === fmt.value) && (!top.value || p.topic === top.value));
    $('#pages').replaceChildren(...shown.map((p) => {
      const li = el('li');
      li.append(link(p.url, p.title || p.url),
        el('span', { class: 'meta' }, `${SHORT[p.format]} · ${p.topic} · ${p.site} · ${p.words} words${p.langs.length > 1 ? ' · English and Arabic' : ''}`));
      return li;
    }));
  };
  fmt.addEventListener('change', draw);
  top.addEventListener('change', draw);
  draw();
}

function videoList(data) {
  $('#videos').replaceChildren(...data.videos.map((v) => {
    const li = el('li');
    const m = Math.floor((v.seconds || 0) / 60);
    const s = String((v.seconds || 0) % 60).padStart(2, '0');
    li.append(link(v.url, v.title), el('span', { class: 'meta' }, `${v.seconds ? `${m}:${s}` : 'length unknown'} · ${v.topic}`));
    return li;
  }));
}

function chrome(data) {
  const age = Date.now() - Date.parse(data.generated_at);
  const status = $('#status');
  status.textContent = `Counted ${agoText(data.generated_at)}`;
  status.classList.toggle('warn', age > STALE_MS);
  const failed = data.sources.filter((s) => !s.ok);
  const banner = $('#banner');
  banner.textContent = failed.map((s) => `${s.name} could not be read on the last count; its numbers are from ${s.collected_at ? agoText(s.collected_at) : 'an earlier count'}.`).join(' ');
  banner.hidden = failed.length === 0;
  $('#foot').replaceChildren(el('span', {}, 'Open Orbit · published work, counted from the public sites and channel'));
}

fetch('data/published.json', { cache: 'no-cache' })
  .then((res) => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json(); })
  .then((data) => { chrome(data); totals(data); topicTable(data); siteTable(data); pageList(data); videoList(data); })
  .catch((e) => { const s = $('#status'); s.textContent = `Could not load the data: ${e.message}`; s.classList.add('warn'); });
