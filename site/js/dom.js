// The page's small helpers: build elements with text only, check links, say how old a time is.
// Its own file because every page uses them, and because it holds the one safety rule for the page:
// text from a tracker is only ever written with textContent, never as HTML; a link must be https.
// el() and agoText() follow craft-watch (site/app-page.js, site/plain.js), MIT License: see LICENSES/.
const SVG_NS = 'http://www.w3.org/2000/svg';
const SVG_TAGS = new Set(['svg', 'g', 'line', 'path', 'circle', 'rect', 'text', 'title', 'defs', 'radialGradient', 'stop']);

export const $ = (selector) => document.querySelector(selector);

// The same, always in the SVG namespace (an <a> or <text> inside an <svg> must be SVG to be drawn).
export function svgEl(name, attrs = {}, text) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== null && value !== undefined && value !== false) node.setAttribute(key, String(value));
  }
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

export function el(name, attrs = {}, text) {
  const node = SVG_TAGS.has(name) ? document.createElementNS(SVG_NS, name) : document.createElement(name);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== null && value !== undefined && value !== false) node.setAttribute(key, String(value));
  }
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

// A link from the data is used only if it is https; anything else becomes null and is not linked.
export function safeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

export function link(url, text, attrs = {}) {
  const href = safeUrl(url);
  return href ? el('a', { ...attrs, href, rel: 'noopener' }, text) : el('span', attrs, text);
}

const DAY = 24 * 3600e3;

// "5 min ago", "6 h ago", "3 days ago": how old a moment is, from `end` (default now).
export function agoText(iso, end = Date.now()) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return 'unknown';
  const ms = Math.max(0, end - t);
  if (ms < 3600e3) return `${Math.max(1, Math.round(ms / 60e3))} min ago`;
  if (ms < DAY) return `${Math.round(ms / 3600e3)} h ago`;
  const days = Math.round(ms / DAY);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

const dayFmt = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
export const dayText = (iso) => (iso ? dayFmt.format(new Date(iso)) : '');

export function param(name) {
  return new URLSearchParams(location.search).get(name);
}
