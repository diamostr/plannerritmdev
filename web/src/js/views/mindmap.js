import * as S from '../store.js';
import { esc, uid, today, COLORS, COLOR_HEX, clamp } from '../util.js';
import { act, ic, ui, setUI, menu, toast, promptBox, confirmBox, modal, projectOptions, navigate, download } from '../ui.js';
import { isMac } from '../util.js';
import * as AI from '../ai.js';
import { boxBounds, edgePath, fitBoxes } from './mindmap-geometry.js';

let view = { x: 0, y: 0, k: 1 };
let viewFor = null;
let selected = null;
let tool = 'select';
let editing = null;
let resizeObserver;

function current() {
  let maps = S.all('mindmaps').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  if (!maps.length) maps = [S.put('mindmaps', { title: 'Новая карта', nodes: [{ id: 'root', parent: null, text: 'Центральная идея', x: 0, y: 0, color: 'root' }], order: 0 }, true)];
  let m = ui.mindmap && S.get('mindmaps', ui.mindmap);
  if (!m) { m = maps[0]; ui.mindmap = m.id; }
  if (viewFor !== m.id) { viewFor = m.id; view = Object.assign({ x: 0, y: 0, k: 1 }, m.view || {}); selected = null; }
  return m;
}
const nodeById = (m, id) => m.nodes.find(n => n.id === id);
const children = (m, id) => m.nodes.filter(n => n.parent === id);
const depth = (m, n) => { let d = 0; while (n && n.parent) { n = nodeById(m, n.parent); d++; } return d; };
function hiddenSet(m) {
  const h = new Set();
  const walk = (id, hide) => children(m, id).forEach(c => { if (hide) h.add(c.id); walk(c.id, hide || c.collapsed); });
  m.nodes.filter(n => !n.parent).forEach(r => walk(r.id, r.collapsed));
  return h;
}
const colorOf = (m, n) => { while (n && (!n.color || n.color === 'inherit')) n = nodeById(m, n.parent); return n ? n.color : 'sage'; };

function nodeHtml(m, n) {
  const d = depth(m, n), c = colorOf(m, n);
  const task = n.taskId && S.get('tasks', n.taskId);
  const done = task ? S.isDone(task) : n.done;
  const kids = children(m, n.id).length;
  let cls, style = '';
  if (d === 0) cls = 'px-6 py-3.5 rounded-full bg-primary text-on-primary text-[18px] font-semibold shadow-pop';
  else if (d === 1) cls = `px-5 py-2.5 rounded-full border-2 b-${c} t-${c} text-[16px] font-semibold shadow-soft`;
  else cls = `px-3 py-1.5 rounded bg-card border b-${c} text-[14px] shadow-soft`;
  if (n.note) cls = 'px-3 py-2 rounded-sm bg-sand-t text-on-sand-t text-[13px] shadow-soft max-w-[220px] whitespace-pre-wrap';
  const sel = selected === n.id ? 'ring-2 ring-offset-2 ring-primary ring-offset-surface' : '';
  return `<div class="mm-node absolute ${cls} ${sel} cursor-pointer select-none whitespace-nowrap flex items-center gap-2" style="left:${n.x}px;top:${n.y}px;transform:translate(-50%,-50%);${style}" data-node="${n.id}">
    ${n.check || task ? `<span class="w-4 h-4 rounded-[4px] border ${done ? 'bg-primary border-primary text-on-primary' : 'border-outline'} inline-flex items-center justify-center" data-mm-check="${n.id}">${done ? ic('check', 'text-[12px]') : ''}</span>` : ''}
    ${n.emoji ? `<span>${n.emoji}</span>` : ''}<span class="mm-text ${done ? 'line-through opacity-60' : ''}" ${editing === n.id ? 'contenteditable="true"' : ''}>${esc(n.text)}</span>
    ${task ? `<span class="opacity-60" title="Связано с задачей «${esc(task.title)}»">${ic('link', 'text-[14px]')}</span>` : ''}
    ${n.habitId && S.get('habits', n.habitId) ? `<span class="opacity-60" title="Это привычка">${ic('autorenew', 'text-[14px]')}</span>` : ''}
    ${n.collapsed && kids ? `<span class="text-[11px] rounded-full bg-subtle text-muted px-1.5">+${kids}</span>` : ''}
  </div>`;
}

function nodeSizes(root) {
  return new Map([...root.querySelectorAll('[data-mm-world] [data-node]')].map(el => [
    el.dataset.node, { w: el.offsetWidth, h: el.offsetHeight,
      radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 },
  ]));
}

function visibleBoxes(m, sizes) {
  const hid = hiddenSet(m);
  return m.nodes.flatMap(n => {
    if (hid.has(n.id)) return [];
    const sz = sizes.get(n.id) || { w: Math.max(54, n.text.length * 8 + 34), h: 36, radius: depth(m, n) < 2 ? 18 : 6 };
    return [{ ...sz, x: n.x, y: n.y, id: n.id, parent: n.parent }];
  });
}

function edgesSvg(m, boxes, maskId) {
  const byId = new Map(boxes.map(b => [b.id, b]));
  const bounds = boxBounds(boxes);
  if (!bounds) return '';
  const { l, t, r, b } = bounds, inset = 8;
  // Connector endpoints meet their own nodes at the border. The mask additionally
  // clips paths crossing unrelated cards on dense or manually laid out maps.
  const rect = (x, y, w, h, extra) =>
    '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" ' + extra + '/>';
  const mask = '<defs><mask id="' + maskId + '" maskUnits="userSpaceOnUse" x="' + (l - inset)
    + '" y="' + (t - inset) + '" width="' + (r - l + 2 * inset) + '" height="' + (b - t + 2 * inset) + '">'
    + rect(l - inset, t - inset, r - l + 2 * inset, b - t + 2 * inset, 'fill="white"')
    + boxes.map(n => rect(n.x - n.w / 2, n.y - n.h / 2, n.w, n.h,
      'fill="black" rx="' + Math.min(n.radius, n.w / 2, n.h / 2) + '"')).join('') + '</mask></defs>';
  return mask + '<g mask="url(#' + maskId + ')">' + boxes.map(n => {
    const p = byId.get(n.parent); if (!p) return '';
    const path = edgePath(p, n); if (!path) return '';
    const c = COLOR_HEX[colorOf(m, nodeById(m, n.id))] || '#7C9A82';
    return '<path d="' + path + '" fill="none" stroke="' + c + '" stroke-width="' + (p.parent ? 2 : 3) + '" opacity=".85"/>';
  }).join('') + '</g>';
}

function drawEdges(root, m, sizes = nodeSizes(root)) {
  const svg = root.querySelector('[data-mm-edges]');
  if (svg) svg.innerHTML = edgesSvg(m, visibleBoxes(m, sizes), 'ritm-mm-edge-mask');
}

function minimap(m, hid) {
  const vis = m.nodes.filter(n => !hid.has(n.id));
  if (!vis.length) return '';
  const xs = vis.map(n => n.x), ys = vis.map(n => n.y);
  const minX = Math.min(...xs) - 120, maxX = Math.max(...xs) + 120, minY = Math.min(...ys) - 60, maxY = Math.max(...ys) + 60;
  const W = 150, H = 100, sc = Math.min(W / (maxX - minX), H / (maxY - minY));
  return `<svg width="${W}" height="${H}" class="block" data-minimap='${JSON.stringify({ minX, minY, sc })}'>
    ${vis.map(n => `<rect x="${(n.x - minX) * sc - 5}" y="${(n.y - minY) * sc - 2}" width="10" height="4" rx="2" fill="${n.parent ? COLOR_HEX[colorOf(m, n)] : 'rgb(var(--primary))'}"/>`).join('')}
    <rect data-mm-viewport fill="none" stroke="rgb(var(--ink))" stroke-opacity=".5" rx="4"/></svg>`;
}

export default {
  fullBleed: true,
  html() {
    const m = current();
    const hid = hiddenSet(m);
    const maps = S.all('mindmaps');
    return `<div class="absolute inset-0 dots-bg overflow-hidden outline-none ${tool === 'hand' ? 'cursor-grab' : ''}" data-mm-canvas tabindex="0">
      <div class="absolute left-0 top-0" data-mm-world style="transform:translate(${view.x}px,${view.y}px) scale(${view.k});transform-origin:0 0">
        <svg data-mm-edges aria-hidden="true" class="absolute overflow-visible pointer-events-none" style="left:0;top:0;width:1px;height:1px"></svg>
        ${m.nodes.filter(n => !hid.has(n.id)).map(n => nodeHtml(m, n)).join('')}
      </div>
    </div>
    <div data-mm-header class="absolute inset-x-3 sm:inset-x-6 top-5 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
    <div class="flex flex-wrap items-center gap-2 min-w-0 max-w-full pointer-events-auto">
      <button class="btn-ghost !h-10 !rounded-md shadow-soft min-w-0 max-w-full" data-act="mm-maps" title="${esc(m.title)}">${ic('account_tree', 'text-[18px]')}<span class="truncate">${esc(m.title)}</span>${ic('expand_more', 'text-[18px]')}</button>
      ${(() => { const p = S.project(m.projectId); return p ? `<button class="pill t-${p.color} border b-${p.color} !py-1.5 !px-3 shadow-soft min-w-0 max-w-full" data-act="mm-project" title="${esc(p.name)}">${ic('folder', 'text-[15px]')}<span class="truncate">${esc(p.name)}</span></button>` : `<button class="pill bg-card border border-dashed border-line text-muted hover:text-ink !py-1.5 !px-3" data-act="mm-project">${ic('create_new_folder', 'text-[15px]')}Привязать к проекту</button>`; })()}
    </div>
    <div class="flex flex-wrap items-center gap-1 max-w-full bg-card border border-line rounded-full shadow-pop px-2 py-1.5 pointer-events-auto">
      <button class="icon-btn ${tool === 'select' ? '!bg-primary-c !text-on-primary-c' : ''}" data-act="mm-tool" data-v="select" title="Выбор (V)">${ic('arrow_selector_tool')}</button>
      <button class="icon-btn ${tool === 'hand' ? '!bg-primary-c !text-on-primary-c' : ''}" data-act="mm-tool" data-v="hand" title="Рука — перемещение холста (H, или зажмите пробел)">${ic('pan_tool')}</button>
      <span class="w-px h-6 bg-line mx-1"></span>
      <button class="icon-btn" data-act="mm-add-child" title="Добавить ветку (Tab)">${ic('add_circle')}</button>
      <button class="icon-btn" data-act="mm-add-note" title="Заметка-стикер">${ic('sticky_note_2')}</button>
      <button class="icon-btn" data-act="mm-emoji" title="Эмодзи">${ic('mood')}</button>
      <button class="icon-btn" data-act="mm-color" title="Цвет ветки">${ic('palette')}</button>
      <button class="icon-btn" data-act="mm-checkbox" title="Чекбокс">${ic('check_box')}</button>
      <span class="w-px h-6 bg-line mx-1"></span>
      <button class="btn-text !h-8" data-act="mm-layout" title="Разложить по кругу">${ic('hub', 'text-[18px]')}<span class="hidden @6xl:inline">Радиальная</span></button>
      <button class="btn-text !h-8" data-act="mm-layout-tree" title="Дерево слева направо">${ic('account_tree', 'text-[18px]')}<span class="hidden @6xl:inline">Дерево</span></button>
    </div>
    <div class="flex items-center gap-2 pointer-events-auto">
      <button class="btn-primary !h-10" data-act="mm-to-tasks">${ic('task_alt', 'text-[18px]')}<span class="hidden @5xl:inline">Превратить в…</span></button>
      <button class="icon-btn bg-card border border-line !w-10 !h-10" data-act="mm-export" title="Экспорт">${ic('download')}</button>
    </div>
    </div>
    <div data-mm-footer class="absolute right-6 bottom-6 z-10 flex items-end gap-3">
      <div class="flex items-center gap-1 bg-card border border-line rounded-full shadow-soft px-2 py-1">
        <button class="icon-btn !w-8 !h-8" data-act="mm-zoom" data-d="-1">${ic('remove', 'text-[18px]')}</button>
        <span class="text-[12px] font-mono w-12 text-center">${Math.round(view.k * 100)}%</span>
        <button class="icon-btn !w-8 !h-8" data-act="mm-zoom" data-d="1">${ic('add', 'text-[18px]')}</button>
        <span class="w-px h-5 bg-line mx-1"></span>
        <button class="icon-btn !w-8 !h-8" data-act="mm-fit" title="Показать всё">${ic('fit_screen', 'text-[18px]')}</button>
      </div>
    </div>`;
  },
  mount(root, first) {
    const m = current();
    const canvas = root.querySelector('[data-mm-canvas]');
    resizeObserver?.disconnect();
    if (first && (!m.view || view.fitted)) fit(root);
    applyView(root);
    drawEdges(root, m);
    bind(root, canvas, m);
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (!canvas.isConnected) return;
        drawEdges(root, m);
        if (view.fitted && !editing && !window.__drag) { fit(root); applyView(root); }
      });
      [canvas, root.querySelector('[data-mm-header]'), ...root.querySelectorAll('[data-mm-world] [data-node]')]
        .filter(Boolean).forEach(el => resizeObserver.observe(el));
    }
    if (editing) {
      const ne = root.querySelector(`[data-node="${editing}"]`), cr = canvas.getBoundingClientRect();
      if (ne) {
        const r = ne.getBoundingClientRect(); let dx = 0, dy = 0;
        if (r.right > cr.right - 40) dx = cr.right - 200 - r.right; if (r.left < cr.left + 40) dx = cr.left + 200 - r.left;
        if (r.bottom > cr.bottom - 40) dy = cr.bottom - 160 - r.bottom; if (r.top < cr.top + 90) dy = cr.top + 160 - r.top;
        if (dx || dy) { view.x += dx; view.y += dy; view.fitted = false; applyView(root); persistView(); }
      }
      const t = root.querySelector(`[data-node="${editing}"] .mm-text`);
      if (t) { t.focus(); const r = document.createRange(); r.selectNodeContents(t); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    }
  },
};

function applyView(root) {
  const w = root.querySelector('[data-mm-world]'); if (!w) return;
  w.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.k})`;
  const z = root.parentElement?.querySelector('.font-mono.w-12') || document.querySelector('#main .font-mono.w-12'); if (z) z.textContent = Math.round(view.k * 100) + '%';
  const mm = document.querySelector('[data-minimap]');
  if (mm) {
    const { minX, minY, sc } = JSON.parse(mm.dataset.minimap);
    const c = document.querySelector('[data-mm-canvas]').getBoundingClientRect();
    const r = mm.querySelector('[data-mm-viewport]');
    const x0 = (-view.x / view.k - minX) * sc, y0 = (-view.y / view.k - minY) * sc;
    r.setAttribute('x', x0); r.setAttribute('y', y0); r.setAttribute('width', c.width / view.k * sc); r.setAttribute('height', c.height / view.k * sc);
  }
}
let saveViewT;
function persistView() {
  clearTimeout(saveViewT);
  const id = viewFor, next = { ...view };
  saveViewT = setTimeout(() => {
    const m = S.get('mindmaps', id);
    if (m) { m.view = next; S.put('mindmaps', m, true); }
  }, 600);
}

function fit(root) {
  const m = current();
  const canvas = root.querySelector('[data-mm-canvas]');
  if (!canvas?.clientWidth || !canvas.clientHeight) return;
  const header = root.querySelector('[data-mm-header]'), footer = root.querySelector('[data-mm-footer]');
  const fitted = fitBoxes(visibleBoxes(m, nodeSizes(root)), {
    l: 22, r: canvas.clientWidth - 22,
    t: (header ? header.offsetTop + header.offsetHeight : 64) + 20,
    b: canvas.clientHeight - (footer ? footer.offsetHeight + 40 : 64),
  });
  if (fitted) { view = fitted; persistView(); }
}

function bind(root, canvas, m) {
  let space = false;
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    // Mac trackpad: two fingers move the canvas, pinch zooms; mouse wheel on Windows zooms
    if (e.ctrlKey || e.metaKey || (!isMac && !e.shiftKey && Math.abs(e.deltaY) > 0 && !e.deltaX)) {
      const k2 = clamp(view.k * (e.ctrlKey && Math.abs(e.deltaY) < 30 ? Math.exp(-e.deltaY * 0.01) : (e.deltaY < 0 ? 1.1 : 1 / 1.1)), Math.min(0.2, view.k), 2.5);
      const px = e.clientX - r.left, py = e.clientY - r.top;
      view.x = px - (px - view.x) * (k2 / view.k); view.y = py - (py - view.y) * (k2 / view.k); view.k = k2;
    } else { view.x -= e.deltaX; view.y -= e.deltaY; }
    view.fitted = false; applyView(root); persistView();
  }, { passive: false });

  canvas.addEventListener('mousedown', e => {
    if (e.button !== 0 && e.button !== 1) return;
    const nodeEl = e.target.closest('[data-node]');
    if (e.target.closest('[data-mm-check]')) return;
    if (nodeEl && editing === nodeEl.dataset.node) return;
    canvas.focus({ preventScroll: true });
    const x0 = e.clientX, y0 = e.clientY;
    if (nodeEl && tool === 'select' && !space && e.button === 0) {
      const id = nodeEl.dataset.node;
      const n = nodeById(m, id);
      const sub = []; const walk = (nid) => children(m, nid).forEach(c => { sub.push(c); walk(c.id); }); if (!e.altKey) walk(id);
      const start = [n, ...sub].map(x => [x, x.x, x.y]);
      let moved = false;
      const sizes = nodeSizes(root);
      window.__drag = true;
      const mv = ev => {
        const dx = (ev.clientX - x0) / view.k, dy = (ev.clientY - y0) / view.k;
        if (!moved && Math.hypot(dx, dy) < 3) return;
        moved = true;
        start.forEach(([x, sx, sy]) => { x.x = Math.round(sx + dx); x.y = Math.round(sy + dy); const el = root.querySelector(`[data-node="${x.id}"]`); if (el) { el.style.left = x.x + 'px'; el.style.top = x.y + 'px'; } });
        view.fitted = false;
        drawEdges(root, m, sizes);
      };
      const up = () => {
        window.__drag = false;
        document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up);
        if (moved) { S.put('mindmaps', m); persistView(); } else { selected = id; markSel(root); }
      };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
      return;
    }
    // pan
    const vx = view.x, vy = view.y; let moved = false;
    canvas.style.cursor = 'grabbing';
    const mv = ev => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 3) moved = true; view.x = vx + ev.clientX - x0; view.y = vy + ev.clientY - y0; if (moved) view.fitted = false; applyView(root); };
    const up = () => { canvas.style.cursor = ''; document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); persistView(); if (!moved && selected) { selected = null; markSel(root); } };
    document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
  });

  canvas.addEventListener('dblclick', e => {
    const nodeEl = e.target.closest('[data-node]');
    if (nodeEl) { selected = editing = nodeEl.dataset.node; S.emit(); return; }
    // double-click on empty canvas: free node attached to selected/root
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left - view.x) / view.k, y = (e.clientY - r.top - view.y) / view.k;
    const parent = selected || (m.nodes.find(n => !n.parent) || {}).id;
    const n = { id: uid(), parent, text: 'Новая идея', x: Math.round(x), y: Math.round(y) };
    m.nodes.push(n); selected = editing = n.id; S.put('mindmaps', m);
  });

  canvas.addEventListener('click', e => {
    const c = e.target.closest('[data-mm-check]');
    if (!c) return;
    const n = nodeById(m, c.dataset.mmCheck);
    if (n.taskId && S.get('tasks', n.taskId)) S.toggleTask(n.taskId); else { n.done = !n.done; S.put('mindmaps', m); }
  });

  canvas.addEventListener('contextmenu', e => {
    const nodeEl = e.target.closest('[data-node]'); if (!nodeEl) return;
    e.preventDefault();
    selected = nodeEl.dataset.node;
    markSel(root);
    nodeMenu(m, selected, { x: e.clientX, y: e.clientY });
  });

  // finish editing
  const ed = editing && root.querySelector(`[data-node="${editing}"] .mm-text`);
  if (ed) {
    const finish = (save) => {
      const n = nodeById(m, editing); editing = null;
      if (n && save) { const v = ed.textContent.trim(); n.text = v || n.text; }
      ed.blur();
      S.put('mindmaps', m);
    };
    ed.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); finish(true); setTimeout(() => document.querySelector('[data-mm-canvas]')?.focus({ preventScroll: true }), 30); }
      if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      if (e.key === 'Tab') { e.preventDefault(); finish(true); addChild(m, selected); }
    });
    ed.addEventListener('blur', () => { if (editing) finish(true); });
  }

  canvas.addEventListener('keydown', e => {
    if (editing) return;
    if (e.code === 'Space') { space = true; canvas.style.cursor = 'grab'; e.preventDefault(); return; }
    if (e.key === 'v' || e.key === 'м') { tool = 'select'; S.emit(); }
    if (e.key === 'h' || e.key === 'р') { tool = 'hand'; S.emit(); }
    if (!selected) return;
    if (e.key === 'Tab') { e.preventDefault(); addChild(m, selected); }
    if (e.key === 'Enter') { e.preventDefault(); const n = nodeById(m, selected); if (n.parent) addChild(m, n.parent); else { editing = selected; S.emit(); } }
    if (e.key === 'F2') { editing = selected; S.emit(); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeNode(m, selected); }
  });
  canvas.addEventListener('keyup', e => { if (e.code === 'Space') { space = false; canvas.style.cursor = ''; } });
}

const SEL = ['ring-2', 'ring-offset-2', 'ring-primary', 'ring-offset-surface'];
function markSel(root) { root.querySelectorAll('.mm-node').forEach(x => SEL.forEach(c => x.classList.toggle(c, x.dataset.node === selected))); }

function addChild(m, pid, extra = {}) {
  const p = nodeById(m, pid); if (!p) return;
  p.collapsed = false;
  const root = m.nodes.find(n => !n.parent);
  const kids = children(m, pid);
  let x, y;
  if (!p.parent) { // around the root
    const ang = (kids.length * 2.399) % (Math.PI * 2);
    x = p.x + Math.cos(ang) * 320; y = p.y + Math.sin(ang) * 200;
  } else {
    const dir = Math.sign(p.x - root.x) || 1;
    const last = kids[kids.length - 1];
    x = p.x + dir * 230; y = last ? last.y + 70 : p.y - (kids.length ? 0 : 0);
  }
  const n = Object.assign({ id: uid(), parent: pid, text: extra.note ? 'Заметка' : 'Новая ветка', x: Math.round(x), y: Math.round(y) }, extra);
  m.nodes.push(n); selected = editing = n.id;
  S.put('mindmaps', m);
}
function removeNode(m, id) {
  const n = nodeById(m, id); if (!n) return;
  if (!n.parent) { toast('Центральный узел удалить нельзя'); return; }
  const kill = new Set([id]); let grew = true;
  while (grew) { grew = false; m.nodes.forEach(x => { if (x.parent && kill.has(x.parent) && !kill.has(x.id)) { kill.add(x.id); grew = true; } }); }
  const before = JSON.parse(JSON.stringify(m.nodes));
  m.nodes = m.nodes.filter(x => !kill.has(x.id));
  selected = n.parent;
  S.put('mindmaps', m);
  toast(kill.size > 1 ? `Удалено узлов: ${kill.size}` : 'Узел удалён', { undo: () => { m.nodes = before; S.put('mindmaps', m); } });
}

const EMOJI = ['✨', '🧠', '🌿', '📚', '🏡', '✈️', '💡', '🎯', '❤️', '💰', '📌', '🔥', '⭐', '🎨', '🧘', '📝', '🚀', '☕', '🌙', '💬'];
function emojiMenu(m, id, anchor, pos) {
  menu(anchor, [{ html: `<div class="grid grid-cols-5 gap-1 w-[200px]">${EMOJI.map(e => `<button class="h-9 rounded hover:bg-subtle text-[20px]" data-emo="${e}">${e}</button>`).join('')}</div><button class="mt-1 w-full text-label text-muted hover:text-ink py-1" data-emo="">Убрать эмодзи</button>` }], pos || {});
  setTimeout(() => document.querySelectorAll('[data-emo]').forEach(b => b.onclick = () => { const n = nodeById(m, id); n.emoji = b.dataset.emo; S.put('mindmaps', m); document.querySelector('.menu')?.remove(); }), 0);
}
function colorMenu(m, id, anchor, pos) {
  menu(anchor, COLORS.map(c => ({ dot: c, label: { lavender: 'Лаванда', peach: 'Персик', sky: 'Небо', sand: 'Песок', sage: 'Шалфей' }[c], onClick: () => { const n = nodeById(m, id); n.color = c; S.put('mindmaps', m); } })).concat([{ icon: 'format_color_reset', label: 'Как у родителя', onClick: () => { nodeById(m, id).color = null; S.put('mindmaps', m); } }]), pos || {});
}
function nodeMenu(m, id, pos) {
  const n = nodeById(m, id);
  const task = n.taskId && S.get('tasks', n.taskId);
  menu(null, [
    { icon: 'add', label: 'Добавить ветку', onClick: () => addChild(m, id) },
    { icon: 'edit', label: 'Переименовать', onClick: () => { editing = id; S.emit(); } },
    { icon: 'palette', label: 'Цвет', onClick: () => colorMenu(m, id, null, pos) },
    { icon: 'mood', label: 'Эмодзи', onClick: () => emojiMenu(m, id, null, pos) },
    { icon: 'check_box', label: n.check ? 'Убрать чекбокс' : 'Добавить чекбокс', onClick: () => { n.check = !n.check; S.put('mindmaps', m); } },
    task ? { icon: 'open_in_new', label: 'Открыть задачу', onClick: () => { setUI({ openTask: task.id }); navigate('tasks'); } }
      : { icon: 'link', label: 'Связать с задачей', onClick: () => linkTask(m, id, pos) },
    task ? { icon: 'link_off', label: 'Отвязать задачу', onClick: () => { n.taskId = null; S.put('mindmaps', m); } }
      : { icon: 'task_alt', label: 'Превратить в задачу', onClick: () => convert(m, [id], ensureProject(m, m.projectId || '__new')) },
    n.habitId && S.get('habits', n.habitId) ? { icon: 'autorenew', label: 'Открыть привычки', onClick: () => navigate('habits') } : { icon: 'autorenew', label: 'Сделать привычкой', onClick: () => convertHabits(m, [id]) },
    { icon: n.collapsed ? 'unfold_more' : 'unfold_less', label: n.collapsed ? 'Развернуть' : 'Свернуть', onClick: () => { n.collapsed = !n.collapsed; S.put('mindmaps', m); } },
    '-', { icon: 'delete', label: 'Удалить', danger: true, onClick: () => removeNode(m, id) },
  ], pos);
}
function linkTask(m, id, pos) {
  const list = S.tasks().filter(t => !S.isDone(t)).slice(0, 20);
  menu(null, [{ header: 'Выберите задачу' }, ...list.map(t => ({ label: t.title, dot: S.projColor(t.projectId), onClick: () => { nodeById(m, id).taskId = t.id; S.put('mindmaps', m); } }))], pos);
}

function ensureProject(m, choice) {
  if (choice === '__new') {
    let p = S.projects().find(x => x.name.toLowerCase() === m.title.toLowerCase());
    if (!p) p = S.put('projects', { name: m.title, color: COLORS[S.projects().length % COLORS.length], order: S.projects().length }, true);
    m.projectId = p.id; return p.id;
  }
  if (choice) m.projectId = choice;
  return choice || '';
}
// ---------- AI: map → tasks ----------
function outline(m, rootId) {
  const lines = [];
  const walk = (id, d) => { const n = nodeById(m, id); if (!n) return; lines.push(`${'  '.repeat(d)}- ${n.text}${n.note ? ` (заметка: ${n.note})` : ''}${n.done ? ' ✓' : ''}`); children(m, id).forEach(c => walk(c.id, d + 1)); };
  walk(rootId, 0);
  return lines.join('\n');
}
function parseJSONList(t) {
  const a = t.indexOf('['), b = t.lastIndexOf(']');
  if (a < 0 || b <= a) throw new Error('ИИ ответил не списком задач — попробуйте ещё раз');
  const list = JSON.parse(t.slice(a, b + 1));
  return (Array.isArray(list) ? list : []).filter(x => x && x.title).slice(0, 40);
}
async function aiConvert(m, branchId, projChoice) {
  const root = m.nodes.find(n => !n.parent);
  const src = outline(m, branchId || root.id);
  const closeBusy = modal(`<div class="p-8 flex flex-col items-center gap-3 text-center">${ic('progress_activity', 'text-[32px] text-primary animate-spin')}<div class="text-title">ИИ разбирает карту на задачи…</div><div class="text-label text-muted">${esc(AI.providerName())} · обычно 10–30 секунд</div></div>`, { width: 380 });
  let tasks;
  try {
    const text = await AI.aiOnce([
      { role: 'system', content: 'Ты помогаешь превратить майндмап в план действий. Отвечай ТОЛЬКО JSON-массивом без пояснений.' },
      { role: 'user', content: `Вот майндмап «${m.title}» (вложенность — ветки):\n${src}\n\nСделай из него список конкретных выполнимых задач. Правила:\n— формулируй задачи глаголом действия («Написать…», «Позвонить…»), коротко и ясно;\n— объединяй мелкие идеи, убирай повторы, не придумывай того, чего нет в карте;\n— крупное разбивай на 2–6 подзадач;\n— priority: 0 — без приоритета, 1 — низкий, 2 — средний, 3 — высокий;\n— description — 1 предложение, зачем это (можно пусто).\nФормат: [{"title":"...","description":"...","priority":0,"subtasks":["...","..."]}]` },
    ], { temperature: 0.4 });
    tasks = parseJSONList(text);
    if (!tasks.length) throw new Error('ИИ не нашёл задач в этой карте');
  } catch (e) { closeBusy(); toast('ИИ: ' + e.message); return; }
  closeBusy();
  const PR = ['', 'низкий', 'средний', 'высокий'];
  modal(`<form class="p-6 flex flex-col gap-4 max-h-[85vh]"><div><div class="text-h2">Задачи от ИИ</div><div class="text-label text-muted">Снимите галочки с лишних — остальные появятся в «Задачах»</div></div>
    <div class="flex-1 min-h-0 overflow-y-auto scroll-thin flex flex-col gap-2 pr-1">${tasks.map((t, i) => `<label class="flex items-start gap-3 p-3 rounded-md border border-line cursor-pointer has-[:checked]:border-primary">
      <input type="checkbox" name="t" value="${i}" checked class="mt-1 text-primary"><div class="min-w-0"><div class="text-title">${esc(t.title)}${+t.priority ? ` <span class="pill t-peach !py-0 text-[11px]">${PR[+t.priority] || ''}</span>` : ''}</div>
      ${t.description ? `<div class="text-label text-muted">${esc(t.description)}</div>` : ''}
      ${(t.subtasks || []).length ? `<ul class="list-disc pl-5 mt-1 text-sm2 text-muted">${t.subtasks.map(x => `<li>${esc(String(x))}</li>`).join('')}</ul>` : ''}</div></label>`).join('')}</div>
    <div class="flex justify-between items-center gap-2"><span class="text-label text-muted">${tasks.length} задач</span><div class="flex gap-2"><button type="button" class="btn-ghost" data-x="no">Отмена</button><button class="btn-primary">Создать выбранные</button></div></div></form>`, {
    width: 560, bind: (b, close) => {
      b.querySelector('[data-x=no]').onclick = close;
      b.querySelector('form').onsubmit = e => {
        e.preventDefault();
        const pick = new FormData(e.target).getAll('t').map(Number);
        if (!pick.length) { close(); return; }
        const projectId = ensureProject(m, projChoice);
        pick.forEach((i, k) => { const t = tasks[i]; S.put('tasks', { title: String(t.title).slice(0, 200), projectId: projectId || '', due: null, priority: Math.max(0, Math.min(3, +t.priority || 0)), status: 'planned', description: t.description || `Из майндмапа «${m.title}»`, tags: [], comments: [], subtasks: (t.subtasks || []).map(x => ({ id: uid(), title: String(x), done: false })), order: Date.now() + k }, true); });
        S.put('mindmaps', m); S.emit(); close();
        toast(`Создано задач: ${pick.length}`, { action: { label: 'Открыть', fn: () => { if (projectId) setUI({ taskProject: projectId }); navigate('tasks'); } } });
      };
    },
  });
}

function convertHabits(m, ids) {
  let n = 0;
  for (const id of ids) {
    const node = nodeById(m, id);
    if (!node || (node.habitId && S.get('habits', node.habitId))) continue;
    const c = colorOf(m, node);
    const h = S.put('habits', { name: node.text, icon: 'check_circle', color: COLORS.includes(c) ? c : 'sage', target: 1, unit: '', log: {}, order: Date.now() + n }, true);
    node.habitId = h.id; n++;
  }
  S.put('mindmaps', m);
  toast(n ? `Создано привычек: ${n}` : 'Эти узлы уже привычки', n ? { action: { label: 'Открыть', fn: () => navigate('habits') } } : {});
}
function convert(m, ids, projectId = '') {
  let n = 0;
  for (const id of ids) {
    const node = nodeById(m, id);
    if (!node || node.taskId && S.get('tasks', node.taskId)) continue;
    const parent = nodeById(m, node.parent);
    const t = S.put('tasks', { title: node.text, status: 'planned', priority: 0, projectId, tags: parent && parent.parent ? [parent.text] : [], subtasks: children(m, id).map(c => ({ id: uid(), title: c.text, done: !!c.done })), comments: [], order: Date.now() + n, description: `Из майндмапа «${m.title}»` }, true);
    node.taskId = t.id; node.check = true; n++;
  }
  S.put('mindmaps', m);
  toast(n ? `Создано задач: ${n}${S.project(projectId) ? ` в проекте «${S.project(projectId).name}»` : ''}` : 'Эти узлы уже связаны с задачами', n ? { action: { label: 'Открыть', fn: () => { setUI({ taskProject: projectId || 'all', taskView: 'kanban' }); navigate('tasks'); } } } : {});
}

// ---------- actions ----------
act('mm-tool', (el) => { tool = el.dataset.v; S.emit(); });
act('mm-zoom', (el) => {
  const c = document.querySelector('[data-mm-canvas]').getBoundingClientRect();
  const k2 = clamp(view.k * (+el.dataset.d > 0 ? 1.2 : 1 / 1.2), Math.min(0.2, view.k), 2.5);
  view.x = c.width / 2 - (c.width / 2 - view.x) * (k2 / view.k); view.y = c.height / 2 - (c.height / 2 - view.y) * (k2 / view.k); view.k = k2;
  view.fitted = false; applyView(document); persistView();
});
act('mm-fit', () => { fit(document); applyView(document); });
act('mm-add-child', () => { const m = current(); addChild(m, selected || m.nodes.find(n => !n.parent).id); });
act('mm-add-note', () => { const m = current(); addChild(m, selected || m.nodes.find(n => !n.parent).id, { note: true }); });
act('mm-emoji', (el) => { if (!selected) return toast('Сначала выберите узел'); emojiMenu(current(), selected, el); });
act('mm-color', (el) => { if (!selected) return toast('Сначала выберите узел'); colorMenu(current(), selected, el); });
act('mm-checkbox', () => { if (!selected) return toast('Сначала выберите узел'); const m = current(); const n = nodeById(m, selected); n.check = !n.check; S.put('mindmaps', m); });
act('mm-layout', () => {
  const m = current(), root = m.nodes.find(n => !n.parent);
  const place = (id, a0, a1, r) => {
    const kids = children(m, id); const step = (a1 - a0) / Math.max(1, kids.length);
    kids.forEach((c, i) => {
      const a = a0 + step * (i + 0.5);
      c.x = Math.round(root.x + Math.cos(a) * r * 1.5); c.y = Math.round(root.y + Math.sin(a) * r);
      place(c.id, a - step / 2, a + step / 2, r + 140);
    });
  };
  place(root.id, -Math.PI, Math.PI, 200);
  S.put('mindmaps', m); setTimeout(() => { fit(document); applyView(document); }, 30);
});
act('mm-layout-tree', () => {
  const m = current(), root = m.nodes.find(n => !n.parent);
  const sizes = nodeSizes(document), widths = [];
  for (const n of m.nodes) {
    const d = depth(m, n), w = sizes.get(n.id)?.w || Math.max(54, n.text.length * 8 + 34);
    widths[d] = Math.max(widths[d] || 0, w);
  }
  const columns = widths.map((w, i) => widths.slice(0, i).reduce((x, v) => x + v + 72, 0) + w / 2);
  const row = Math.max(64, ...[...sizes.values()].map(sz => sz.h + 24));
  let y = 0;
  const place = (node, level) => {
    node.x = Math.round(columns[level]);
    const kids = node.collapsed ? [] : children(m, node.id);
    if (!kids.length) { node.y = y; y += row; return node.y; }
    const ys = kids.map(c => place(c, level + 1));
    node.y = Math.round((ys[0] + ys[ys.length - 1]) / 2);
    return node.y;
  };
  place(root, 0);
  S.put('mindmaps', m); setTimeout(() => { fit(document); applyView(document); }, 30);
});
act('mm-to-tasks', () => {
  const m = current();
  const sel = selected && nodeById(m, selected);
  const leaves = m.nodes.filter(n => n.parent && !children(m, n.id).length && !n.note);
  const branchKids = sel ? children(m, sel.id) : [];
  const existing = S.projects().find(x => x.name.toLowerCase() === m.title.toLowerCase());
  const defProj = m.projectId && S.project(m.projectId) ? m.projectId : existing ? existing.id : '__new';
  modal(`<form class="p-6 flex flex-col gap-4"><div class="text-h2">Перенести из майндмапа</div>
    <div><span class="lbl">Что создать</span><div class="seg w-full"><button type="button" class="flex-1 on" data-kind="tasks">${ic('task_alt', 'text-[16px]')} Задачи</button><button type="button" class="flex-1" data-kind="habits">${ic('autorenew', 'text-[16px]')} Привычки</button><button type="button" class="flex-1" data-kind="ai">${ic('auto_awesome', 'text-[16px]')} Задачи с ИИ</button></div>
      <div class="text-label text-muted mt-1.5 hidden" data-ai-note>ИИ прочитает карту, сформулирует понятные задачи с подзадачами и приоритетами — вы выберете, какие создать.</div></div>
    <label class="flex items-start gap-3 p-3 rounded-md border border-line cursor-pointer has-[:checked]:border-primary"><input type="radio" name="scope" value="leaves" class="mt-1 text-primary" ${sel ? '' : 'checked'}><div><div class="text-title">Все конечные идеи карты</div><div class="text-label text-muted">${leaves.length} узлов без дочерних веток</div></div></label>
    ${sel ? `<label class="flex items-start gap-3 p-3 rounded-md border border-line cursor-pointer has-[:checked]:border-primary"><input type="radio" name="scope" value="branch" class="mt-1 text-primary" checked><div><div class="text-title">Ветка «${esc(sel.text)}»</div><div class="text-label text-muted" data-hint>${branchKids.length ? branchKids.length + ' задач, их ветки станут подзадачами' : 'Сам узел станет задачей'}</div></div></label>` : ''}
    <label data-proj><span class="lbl">Проект для задач</span><select name="p" class="inp">
      ${existing ? '' : `<option value="__new" ${defProj === '__new' ? 'selected' : ''}>＋ Новый проект «${esc(m.title)}»</option>`}
      ${S.projects().map(p => `<option value="${p.id}" ${p.id === defProj ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
      <option value="">Без проекта</option></select>
      <span class="text-[11px] text-muted mt-1 block">Карта будет привязана к выбранному проекту.</span></label>
    <div class="flex justify-end gap-2"><button type="button" class="btn-ghost" data-x="no">Отмена</button><button class="btn-primary" data-submit>Создать</button></div></form>`, {
    width: 500, bind: (b, close) => {
      let kind = 'tasks';
      b.querySelectorAll('[data-kind]').forEach(x => x.onclick = () => { kind = x.dataset.kind; b.querySelectorAll('[data-kind]').forEach(y => y.classList.toggle('on', y === x)); b.querySelector('[data-proj]').classList.toggle('hidden', kind === 'habits'); b.querySelector('[data-ai-note]').classList.toggle('hidden', kind !== 'ai'); const h = b.querySelector('[data-hint]'); if (h) h.textContent = kind !== 'habits' ? (branchKids.length ? branchKids.length + ' задач, их ветки станут подзадачами' : 'Сам узел станет задачей') : (branchKids.length ? branchKids.length + ' привычек' : 'Сам узел станет привычкой'); });
      b.querySelector('[data-x=no]').onclick = close;
      b.querySelector('form').onsubmit = e => {
        e.preventDefault(); const f = new FormData(e.target);
        const ids = f.get('scope') === 'branch' ? (branchKids.length ? branchKids.map(n => n.id) : [sel.id]) : leaves.map(n => n.id);
        if (kind === 'ai') { if (!AI.requireAI()) { close(); return; } close(); aiConvert(m, f.get('scope') === 'branch' ? sel.id : null, f.get('p')); return; }
        close();
        if (kind === 'habits') convertHabits(m, ids);
        else convert(m, ids, ensureProject(m, f.get('p')));
      };
    },
  });
});
act('mm-project', (el) => {
  const m = current(), p = S.project(m.projectId);
  menu(el, [
    ...(p ? [{ icon: 'open_in_new', label: `Открыть задачи «${p.name}»`, onClick: () => { setUI({ taskProject: p.id }); navigate('tasks'); } }, '-'] : []),
    { header: 'Привязать к проекту' },
    ...S.projects().map(x => ({ dot: x.color, label: x.name, check: x.id === m.projectId, onClick: () => { m.projectId = x.id; S.put('mindmaps', m); } })),
    { icon: 'create_new_folder', label: `Новый проект «${m.title}»`, onClick: () => { ensureProject(m, '__new'); S.put('mindmaps', m); } },
    ...(p ? ['-', { icon: 'link_off', label: 'Отвязать', onClick: () => { m.projectId = null; S.put('mindmaps', m); } }] : []),
  ]);
});
act('mm-export', (el) => {
  const m = current();
  const outline = () => { const lines = []; const walk = (id, d) => children(m, id).forEach(c => { lines.push('  '.repeat(d) + '- ' + (c.emoji ? c.emoji + ' ' : '') + c.text); walk(c.id, d + 1); }); const r = m.nodes.find(n => !n.parent); lines.unshift('# ' + r.text); walk(r.id, 0); return lines.join('\n'); };
  const dl = (name, text, type) => download(name, text, type);
  menu(el, [
    { icon: 'description', label: 'Скачать как список (.md)', onClick: () => dl(m.title + '.md', outline(), 'text/markdown') },
    { icon: 'content_copy', label: 'Скопировать списком', onClick: () => { navigator.clipboard.writeText(outline()); toast('Скопировано'); } },
    { icon: 'image', label: 'Скачать картинку (.svg)', onClick: () => {
      const hid = hiddenSet(m), vis = m.nodes.filter(n => !hid.has(n.id));
      const xs = vis.map(n => n.x), ys = vis.map(n => n.y), minX = Math.min(...xs) - 150, minY = Math.min(...ys) - 60, W = Math.max(...xs) - minX + 150, H = Math.max(...ys) - minY + 60;
      const nodes = vis.map(n => `<g><rect x="${n.x - n.text.length * 4.5 - 16}" y="${n.y - 16}" width="${n.text.length * 9 + 32}" height="32" rx="16" fill="${n.parent ? '#fff' : '#49654F'}" stroke="${COLOR_HEX[colorOf(m, n)] || '#49654F'}" stroke-width="2"/><text x="${n.x}" y="${n.y + 5}" text-anchor="middle" font-family="Manrope,Arial" font-size="14" fill="${n.parent ? '#2B2B2E' : '#fff'}">${esc((n.emoji ? n.emoji + ' ' : '') + n.text)}</text></g>`).join('');
      dl(m.title + '.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${W} ${H}" width="${W}" height="${H}"><rect x="${minX}" y="${minY}" width="${W}" height="${H}" fill="#FAF8F5"/>${edgesSvg(m, visibleBoxes(m, new Map(vis.map(n => [n.id, { w: n.text.length * 9 + 32, h: 32, radius: 16 }]))), 'ritm-mm-export-mask')}${nodes}</svg>`, 'image/svg+xml');
    } },
  ], { align: 'right' });
});
act('mm-maps', (el) => {
  const maps = S.all('mindmaps').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const m = current();
  menu(el, [
    ...maps.map(x => ({ icon: 'account_tree', label: x.title, check: x.id === m.id, onClick: () => setUI({ mindmap: x.id }) })),
    '-',
    { icon: 'add', label: 'Новая карта', onClick: () => actions_new() },
    { icon: 'edit', label: 'Переименовать', onClick: async () => { const t = await promptBox('Название карты', m.title); if (t) { m.title = t; const r = m.nodes.find(n => !n.parent); if (r && r.text === m.title) r.text = t; S.put('mindmaps', m); } } },
    ...(maps.length > 1 ? [{ icon: 'delete', label: 'Удалить карту', danger: true, onClick: async () => { if (await confirmBox(`Удалить карту «${m.title}»?`)) { S.del('mindmaps', m.id); setUI({ mindmap: null }); } } }] : []),
  ]);
});
async function actions_new() {
  const t = await promptBox('Название новой карты', '', 'Например: Идеи для курса');
  if (!t) return;
  const m = S.put('mindmaps', { title: t, nodes: [{ id: 'root', parent: null, text: t, x: 0, y: 0, color: 'root' }], order: Date.now() });
  setUI({ mindmap: m.id });
}
act('mm-new', actions_new);
