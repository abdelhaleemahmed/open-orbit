// Is my download the real one? The file's SHA-256 is worked out in the browser (Web Crypto) and compared
// with the SHA-256 GitHub publishes for every release file of the owner's listed projects.
// Its own file because it is a page of its own, after craft-watch's download checker (site/check.html,
// site/check.js), MIT License: see LICENSES/craft-watch-MIT.txt. The file is never uploaded: it is read
// into memory and hashed here. A file whose hash matches nothing is said to match nothing - not called fake.
import { renderChrome, renderError } from './chrome.js';
import { loadData } from './data.js';
import { $, dayText, el, link, param } from './dom.js';
import { mineHref } from './mine.js';
import { plural } from './wording.js';

let data = null;
const projectsWithFiles = () => data.projects.filter((p) => p.releases.some((r) => r.assets.length));

function sizeText(n) {
  return n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;
}

async function sha256(file) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function answer(colour, title, text, extra) {
  const box = $('#answer');
  box.hidden = false;
  box.className = `result ${colour}`;
  box.replaceChildren(el('span', { class: 'title' }, title), el('span', { class: 'text' }, text));
  if (extra) box.append(extra);
}

async function check(file) {
  if (!file) return;
  answer('grey', 'Checking…', `Working out the SHA-256 of ${file.name} (${sizeText(file.size)}) in your browser.`);
  const hash = await sha256(file);
  $('#hash').textContent = `SHA-256 of ${file.name}: ${hash}`;
  const found = data.projects.flatMap((p) => p.releases.flatMap((r) => r.assets.filter((a) => a.sha256 === hash).map((a) => ({ p, r, a }))));
  if (found.length) {
    const { p, r, a } = found[0];
    const latest = p.releases[0].tag === r.tag;
    answer(latest ? 'green' : 'yellow', latest ? 'The real file' : 'The real file, of an older version',
      `It is ${a.name} from ${p.name} ${r.tag}, published ${dayText(r.published_at)}.${latest ? '' : ` A newer version is out: ${p.releases[0].tag}.`}`,
      link(r.url, 'Its release page →'));
    return;
  }
  const sameName = data.projects.flatMap((p) => p.releases.flatMap((r) => r.assets.filter((a) => a.name === file.name).map((a) => ({ p, r, a }))));
  answer('red', 'Not a file we know',
    sameName.length
      ? `A release file named ${file.name} exists (${sameName[0].p.name} ${sameName[0].r.tag}), but this file's SHA-256 is different. Download it again from the release page.`
      : 'Its SHA-256 matches no release file of my projects. If you meant to get one of them, download it from the official release page below.',
    sameName.length ? link(sameName[0].r.url, 'The release page →') : null);
}

function showVersion() {
  const p = data.projects.find((x) => x.name === $('#project-pick').value);
  const r = p?.releases.find((x) => x.tag === $('#version-pick').value);
  if (!r) { $('#assets').replaceChildren(el('li', { class: 'note' }, 'This version has no files.')); return; }
  $('#assets').replaceChildren(...(r.assets.length ? r.assets.map((a) => {
    const li = el('li');
    li.append(link(a.url, a.name), ` · ${sizeText(a.size)}`, el('br'), el('code', {}, a.sha256 ?? 'GitHub publishes no SHA-256 for this file'));
    return li;
  }) : [el('li', { class: 'note' }, 'This version has no files; take the source from the repository.')]));
  $('#release-link').replaceChildren('Release page: ', link(r.url, `${p.name} ${r.tag}`), ` · published ${dayText(r.published_at)}`);
}

function fillVersions() {
  const p = data.projects.find((x) => x.name === $('#project-pick').value);
  $('#version-pick').replaceChildren(...p.releases.map((r) => el('option', { value: r.tag }, `${r.tag} · ${plural(r.assets.length, 'file')}`)));
  showVersion();
}

loadData().then((json) => {
  data = json;
  data.projects = data.projects ?? [];
  $('#owner-badge').textContent = `by ${data.owner.name ?? data.owner.github}`;
  const list = projectsWithFiles();
  const wanted = param('mine');
  $('#project-pick').replaceChildren(...list.map((p) => el('option', { value: p.name, selected: p.name === wanted || null }, p.name)));
  $('#project-pick').onchange = fillVersions;
  $('#version-pick').onchange = showVersion;
  if (list.length) fillVersions();
  $('#downloads').replaceChildren(...data.projects.map((p) => {
    const li = el('li');
    li.append(link(p.releases.length ? `${p.url}/releases` : p.url, p.name),
      el('span', { class: 'note' }, p.releases[0] ? ` ${p.releases[0].tag}` : ' no release yet'), ' · ', el('a', { href: mineHref(p.name) }, 'its page'));
    return li;
  }));
  renderChrome(data);
}).catch(renderError);

$('#file').addEventListener('change', (e) => check(e.target.files[0]));
const drop = $('#drop');
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); check(e.dataTransfer.files[0]); });
