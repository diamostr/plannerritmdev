// Finger gestures for touch screens (the Android tablet app).
// The interface was written for a mouse: right-click menus, HTML5 drag-and-drop and mousedown/mousemove drags
// do not exist under a finger. Instead of rewriting every view, this module turns touch gestures into the
// mouse / drag events the views already listen to:
//   • long press (~0.4 s)            → context menu (the "right click")
//   • long press, then move          → drag: task cards, calendar blocks and empty calendar space, mind-map nodes
//   • quick swipe                    → ordinary scrolling (calendar, lists) or panning (mind map)
//   • two fingers on the mind map    → pinch zoom;  double tap on the mind map → edit / new node
import { closeMenu } from './ui.js';

export const isTouch = !!window.RitmAndroid || (window.matchMedia && matchMedia('(pointer: coarse)').matches);
if (isTouch) document.documentElement.classList.add('touch');

const HOLD = 380;   // ms
const SLOP = 9;     // px before a finger "moves"
const EDITABLE = 'input, textarea, select, [contenteditable=true], [contenteditable=""]';

function mouse(type, target, x, y) {
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, button: 0, buttons: type === 'mouseup' ? 0 : 1 }));
}
const buzz = () => { try { navigator.vibrate && navigator.vibrate(12); } catch (e) { } };

let g = null;          // the gesture in progress (single finger)
let pinch = null;      // two-finger gesture on the mind map
let lastTap = { t: 0, x: 0, y: 0 };

function reset() { if (g && g.timer) clearTimeout(g.timer); if (g && g.raf) cancelAnimationFrame(g.raf); g = null; }

function scrollParent(el) {
  for (; el && el !== document.body; el = el.parentElement) {
    const cs = getComputedStyle(el);
    if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)) return el;
  }
  return null;
}

// ---------- synthetic HTML5 drag-and-drop ----------
function startDnd(src, x, y) {
  let dt;
  try { dt = new DataTransfer(); } catch (e) { return false; }
  const ev = new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: x, clientY: y });
  src.dispatchEvent(ev);
  const r = src.getBoundingClientRect();
  const ghost = src.cloneNode(true);
  ghost.removeAttribute('id');
  Object.assign(ghost.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', margin: 0, opacity: '.88', pointerEvents: 'none', zIndex: 100, transform: 'scale(1.03) rotate(-1deg)', boxShadow: '0 14px 34px rgba(0,0,0,.35)', transition: 'none' });
  document.body.appendChild(ghost);
  g.dnd = { dt, src, ghost, dx: x - r.left, dy: y - r.top, over: null, accepted: false };
  window.__drag = true;
  const loop = () => { // scroll the list / board while the finger rests near its edge
    if (!g || !g.dnd) return;
    const d = g.dnd, el = d.over && scrollParent(d.over);
    if (el) {
      const b = el.getBoundingClientRect(), E = 56, V = 16;
      if (g.y > b.bottom - E) el.scrollTop += V; else if (g.y < b.top + E) el.scrollTop -= V;
      if (g.x > b.right - E) el.scrollLeft += V; else if (g.x < b.left + E) el.scrollLeft -= V;
    }
    g.raf = requestAnimationFrame(loop);
  };
  g.raf = requestAnimationFrame(loop);
  return true;
}
function moveDnd(x, y) {
  const d = g.dnd;
  d.ghost.style.left = (x - d.dx) + 'px'; d.ghost.style.top = (y - d.dy) + 'px';
  const t = document.elementFromPoint(x, y);
  if (!t) return;
  const init = { bubbles: true, cancelable: true, dataTransfer: d.dt, clientX: x, clientY: y };
  if (t !== d.over) {
    if (d.over) d.over.dispatchEvent(new DragEvent('dragleave', { ...init, relatedTarget: t }));
    t.dispatchEvent(new DragEvent('dragenter', { ...init, relatedTarget: d.over }));
    d.over = t;
  }
  d.accepted = !t.dispatchEvent(new DragEvent('dragover', init)); // handlers call preventDefault() to accept the drop
}
function endDnd(x, y, drop) {
  const d = g.dnd; if (!d) return;
  const init = { bubbles: true, cancelable: true, dataTransfer: d.dt, clientX: x, clientY: y };
  if (drop && d.accepted && d.over) d.over.dispatchEvent(new DragEvent('drop', init));
  else if (d.over) d.over.dispatchEvent(new DragEvent('dragleave', init));
  d.src.dispatchEvent(new DragEvent('dragend', init));
  d.ghost.remove();
  window.__drag = false;
  g.dnd = null;
}

// ---------- gesture classification ----------
function classify(t) {
  const canvas = t.closest('[data-mm-canvas]');
  if (canvas) {
    const node = t.closest('[data-node]');
    return { kind: 'mm', el: canvas, node, ctx: !!node };
  }
  const blk = t.closest('.cal-block');
  if (blk) return { kind: 'bridge', el: blk, ctx: true };
  const drag = t.closest('[draggable=true]');
  if (drag) return { kind: 'dnd', el: drag, ctx: true };
  const col = t.closest('.cal-col');
  if (col) return { kind: 'bridge', el: col, ctx: false, create: true };
  const ctx = t.closest('[data-ctx], [data-act=habit-cell]');
  if (ctx) return { kind: 'ctx', el: ctx, ctx: true };
  return null;
}

function openContext(el, x, y) {
  el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 2 }));
}

function onStart(e) {
  if (e.touches.length === 2) { startPinch(e); return; }
  if (e.touches.length > 2) return;
  reset();
  const t = e.target;
  if (!t.closest || t.closest(EDITABLE)) return;
  const c = classify(t);
  if (!c) return;
  const p = e.touches[0];
  g = { ...c, id: p.identifier, x0: p.clientX, y0: p.clientY, x: p.clientX, y: p.clientY, target: t, mode: 'wait', moved: false };
  g.timer = setTimeout(() => {
    if (!g) return;
    g.mode = 'held'; buzz();
    if (g.ctx) openContext(g.target, g.x, g.y);
  }, HOLD);
}

function onMove(e) {
  if (pinch && e.touches.length >= 2) { movePinch(e); e.preventDefault(); return; }
  if (!g) return;
  const p = [...e.touches].find(x => x.identifier === g.id); if (!p) return;
  g.x = p.clientX; g.y = p.clientY;
  const far = Math.hypot(g.x - g.x0, g.y - g.y0) > SLOP;
  if (g.mode === 'wait') {
    if (!far) return;
    if (g.kind === 'mm') { // quick move on the mind map = pan the canvas
      g.mode = 'bridge'; clearTimeout(g.timer);
      mouse('mousedown', g.el, g.x0, g.y0);
    } else { reset(); return; } // quick move elsewhere = the browser scrolls
  } else if (g.mode === 'held') {
    if (!far) return;
    closeMenu(); // the menu opened by the long press gives way to the drag
    if (g.kind === 'dnd') { if (startDnd(g.el, g.x0, g.y0)) g.mode = 'dnd'; else { reset(); return; } }
    else if (g.kind === 'bridge' || (g.kind === 'mm' && g.node)) { g.mode = 'bridge'; mouse('mousedown', g.target, g.x0, g.y0); }
    else { reset(); return; }
  }
  if (g.mode === 'bridge') { mouse('mousemove', document, g.x, g.y); e.preventDefault(); }
  else if (g.mode === 'dnd') { moveDnd(g.x, g.y); e.preventDefault(); }
}

function onEnd(e) {
  if (pinch) { if (e.touches.length < 2) pinch = null; reset(); return; }
  if (!g) return;
  const ended = [...e.changedTouches].find(x => x.identifier === g.id); if (!ended) return;
  const x = ended.clientX, y = ended.clientY;
  const gg = g;
  clearTimeout(gg.timer);
  if (gg.mode === 'bridge') { mouse('mouseup', document, x, y); e.preventDefault(); }
  else if (gg.mode === 'dnd') { endDnd(x, y, true); e.preventDefault(); }
  else if (gg.mode === 'held') {
    e.preventDefault(); // no click after a long press
    if (gg.create) { mouse('mousedown', gg.target, gg.x0, gg.y0); mouse('mouseup', document, gg.x0, gg.y0); } // long press on empty calendar space = new event
  } else if (gg.kind === 'mm' && !gg.moved) {
    // double tap on the mind map: edit a node / add a node
    const now = Date.now();
    if (now - lastTap.t < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 30) {
      gg.target.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y }));
      lastTap.t = 0;
    } else lastTap = { t: now, x, y };
  }
  g = null;
}

// ---------- pinch zoom on the mind map ----------
const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
function startPinch(e) {
  const canvas = e.target.closest && e.target.closest('[data-mm-canvas]');
  if (g && g.mode === 'bridge') mouse('mouseup', document, g.x, g.y);
  if (g && g.mode === 'dnd') endDnd(g.x, g.y, false);
  reset();
  if (!canvas) return;
  const [a, b] = e.touches;
  pinch = { canvas, d: dist(a, b) };
}
function movePinch(e) {
  const [a, b] = e.touches, d = dist(a, b);
  if (!pinch.d || !d) { pinch.d = d; return; }
  const f = d / pinch.d; pinch.d = d;
  // the mind-map wheel handler zooms by exp(-deltaY * 0.01) when ctrlKey is set
  pinch.canvas.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -Math.log(f) / 0.01, clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }));
}

if (isTouch) {
  document.addEventListener('touchstart', onStart, { capture: true, passive: true });
  document.addEventListener('touchmove', onMove, { capture: true, passive: false });
  document.addEventListener('touchend', onEnd, { capture: true, passive: false });
  document.addEventListener('touchcancel', () => {
    if (g && g.mode === 'bridge') mouse('mouseup', document, g.x, g.y);
    if (g && g.mode === 'dnd') endDnd(g.x, g.y, false);
    reset(); pinch = null;
  }, { capture: true });
  // the browser's own long-press menu and native drag would fight with ours
  document.addEventListener('contextmenu', (e) => { if (e.isTrusted && !(e.target.closest && e.target.closest(EDITABLE))) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('dragstart', (e) => { if (e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
}
