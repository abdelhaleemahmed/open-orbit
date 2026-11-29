// Zoom and drag for the map: + / − / reset buttons, the mouse wheel, a double-click, dragging to move, and
// on a touch screen a two-finger pinch (one finger at 1x is left to the page, which scrolls sideways on a phone).
// Its own file because it is the only code that changes what part of the map is seen, and it does that
// one way only: by changing the SVG's viewBox, so nothing is redrawn and every label stays sharp.
// The map is a 1920x1080 drawing; the zoom keeps from 1x (all of it) to 8x, and never leaves the drawing.
const W = 1920;
const H = 1080;
const MAX = 8;
const DRAG_PX = 4;  // a press that moves less than this is a click, so links on the map still work

// `enabled()` says whether the map takes the wheel and drags now (only in the watching view, so the
// calm view's page still scrolls with the wheel).
export function makeZoom(svg, enabled = () => true, onChange = () => {}) {
  const v = { k: 1, cx: W / 2, cy: H / 2 };
  let quietUntil = 0;  // clicks right after a drag are not clicks

  function apply() {
    const w = W / v.k;
    const h = H / v.k;
    v.cx = Math.min(Math.max(v.cx, w / 2), W - w / 2);
    v.cy = Math.min(Math.max(v.cy, h / 2), H - h / 2);
    svg.setAttribute('viewBox', `${(v.cx - w / 2).toFixed(1)} ${(v.cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
    svg.classList.toggle('zoomed', v.k > 1);
    onChange(v.k, { x: v.cx - w / 2, y: v.cy - h / 2, w, h });
  }

  // Map units per screen pixel right now (the stage itself is scaled to the window, too).
  const unit = () => (W / v.k) / svg.getBoundingClientRect().width;

  // The drawing point under a screen point, so zooming keeps that point where it is.
  function at(clientX, clientY) {
    const r = svg.getBoundingClientRect();
    return { x: v.cx + (clientX - r.left - r.width / 2) * unit(), y: v.cy + (clientY - r.top - r.height / 2) * unit() };
  }

  function zoomBy(f, point) {
    const k = Math.min(MAX, Math.max(1, v.k * f));
    if (point) {  // keep `point` under the pointer
      const s = v.k / k;
      v.cx = point.x + (v.cx - point.x) * s;
      v.cy = point.y + (v.cy - point.y) * s;
    }
    v.k = k;
    apply();
  }

  const reset = () => { v.k = 1; v.cx = W / 2; v.cy = H / 2; apply(); };

  svg.addEventListener('wheel', (e) => {
    if (!enabled()) return;
    e.preventDefault();
    zoomBy(Math.exp(-e.deltaY * 0.0015), at(e.clientX, e.clientY));
  }, { passive: false });
  svg.addEventListener('dblclick', (e) => { if (!enabled()) return; e.preventDefault(); zoomBy(2, at(e.clientX, e.clientY)); });

  let drag = null;
  const touches = new Map();  // the fingers on the map, for a pinch
  let pinch = null;
  const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const middle = () => { const [a, b] = [...touches.values()]; return at((a.x + b.x) / 2, (a.y + b.y) / 2); };
  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !enabled()) return;
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) { drag = null; pinch = { d: spread() }; svg.classList.add('pinching'); return; }
      if (v.k === 1) return;  // one finger at 1x: the page scrolls
    }
    drag = { x: e.clientX, y: e.clientY, cx: v.cx, cy: v.cy, moved: false, id: e.pointerId };
  });
  svg.addEventListener('pointermove', (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && touches.size === 2) {
      e.preventDefault();
      const d = spread();
      if (pinch.d > 0) zoomBy(d / pinch.d, middle());
      pinch.d = d;
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_PX) return;
    if (!drag.moved) { drag.moved = true; svg.setPointerCapture(e.pointerId); svg.classList.add('dragging'); }
    v.cx = drag.cx - dx * unit();
    v.cy = drag.cy - dy * unit();
    apply();
  });
  const end = (e) => {
    touches.delete(e.pointerId);
    if (touches.size < 2 && pinch) { pinch = null; svg.classList.remove('pinching'); quietUntil = performance.now() + 300; }
    if (drag?.moved) quietUntil = performance.now() + 300;
    svg.classList.remove('dragging');
    drag = null;
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('click', (e) => {  // the click that ends a drag must not open a link
    if (performance.now() < quietUntil) { e.preventDefault(); e.stopPropagation(); }
  }, { capture: true });

  return { apply, reset, zoomIn: () => zoomBy(1.5), zoomOut: () => zoomBy(1 / 1.5), get k() { return v.k; } };
}
