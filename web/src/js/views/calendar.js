import * as S from '../store.js';
import { esc, today, toMin, toHM, nowMin, addDays, weekDays, parseD, dkey, WD, MONTHS_N, MONTHS, fmtDur, plural, fmtShort } from '../util.js';
import { act, ic, ui, setUI, eventModal, taskModal, projPill } from '../ui.js';

const HOUR = 48; // px per hour
let sideOpen = false;
let hidden = new Set(JSON.parse(localStorage.getItem('ritm-cal-hidden') || '[]'));
const visible = (it) => !hidden.has(it.projectId || '_none');

function header() {
  const d = parseD(ui.calDate);
  let label = `${MONTHS_N[d.getMonth()]} ${d.getFullYear()}`;
  if (ui.calView === 'day') label = `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  if (ui.calView === 'year') label = String(d.getFullYear());
  const views = [['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц'], ['year', 'Год']];
  return `<div class="flex items-center justify-between gap-4 px-6 py-4 flex-wrap">
    <div class="flex items-center gap-4">
      <div class="seg">${views.map(([v, n]) => `<button class="${ui.calView === v ? 'on' : ''}" data-act="cal-view" data-v="${v}">${n}</button>`).join('')}</div>
      <div class="flex items-center gap-1"><button class="btn-ghost !px-2 !rounded-md" data-act="cal-nav" data-d="-1">${ic('chevron_left')}</button><button class="btn-ghost !rounded-md" data-act="cal-today">Сегодня</button><button class="btn-ghost !px-2 !rounded-md" data-act="cal-nav" data-d="1">${ic('chevron_right')}</button></div>
      <h2 class="text-h2 capitalize">${label}</h2>
    </div>
    ${ui.calView === 'year' ? '' : `<button class="btn-ghost !rounded-md @6xl:hidden ${sideOpen ? '!border-primary !text-primary' : ''}" data-act="cal-side">${ic('inbox', 'text-[18px]')}Задачи и события</button>`}
    <div class="flex items-center gap-2 flex-wrap">
      ${S.projects().map(p => `<button class="pill border ${hidden.has(p.id) ? 'border-line text-muted line-through' : 't-' + p.color + ' b-' + p.color}" data-act="cal-filter" data-id="${p.id}"><span class="w-2 h-2 rounded-full d-${p.color}"></span>${esc(p.name)}</button>`).join('')}
      <button class="pill border ${hidden.has('_none') ? 'border-line text-muted line-through' : 'border-line t-gray'}" data-act="cal-filter" data-id="_none">Личное</button>
    </div></div>`;
}

function block(it, k) {
  const s = S.settings(), base = (s.dayStart ?? 7) * 60;
  const top = (toMin(it.start) - base) / 60 * HOUR;
  const h = Math.max(22, (toMin(it.end) - toMin(it.start)) / 60 * HOUR - 2);
  const short = h < 40;
  return `<div class="cal-block absolute rounded border-l-[3px] b-${it.color} t-${it.color} px-2 py-1 overflow-hidden cursor-grab shadow-sm hover:shadow-soft select-none ${it.done ? 'opacity-60' : ''}"
    style="top:${top}px;height:${h}px;left:calc(${it._col / it._cols * 100}% + 2px);width:calc(${100 / it._cols}% - 4px)" data-kind="${it.kind}" data-id="${it.id}" data-date="${k}" title="${esc(it.title)} · ${it.start}–${it.end}">
    <div class="flex items-start justify-between gap-1"><span class="text-[12px] font-semibold leading-4 ${it.done ? 'line-through' : ''} ${short ? 'truncate' : 'line-clamp-2'}">${it.kind === 'task' ? (it.done ? '☑ ' : '☐ ') : ''}${esc(it.title)}</span>${it.online && !short ? ic('videocam', 'text-[14px] shrink-0') : ''}</div>
    ${short ? '' : `<div class="text-[11px] font-mono opacity-80">${it.start}–${it.end}</div>`}
    <div class="cal-resize absolute left-0 right-0 bottom-0 h-2 cursor-ns-resize"></div></div>`;
}

// lay out overlapping blocks in columns
function layout(items) {
  items.sort((a, b) => toMin(a.start) - toMin(b.start));
  let group = [], groupEnd = -1;
  const flush = () => { const cols = Math.max(1, ...group.map(g => g._col + 1)); group.forEach(g => g._cols = cols); group = []; };
  for (const it of items) {
    const st = toMin(it.start), en = Math.max(toMin(it.end), st + 20);
    if (st >= groupEnd && group.length) { flush(); groupEnd = -1; }
    const used = new Set(group.filter(g => toMin(g.end) > st).map(g => g._col));
    let c = 0; while (used.has(c)) c++;
    it._col = c; group.push(it); groupEnd = Math.max(groupEnd, en);
  }
  if (group.length) flush();
  return items;
}

function timeGrid(days) {
  const s = S.settings(), h0 = s.dayStart ?? 7, h1 = s.dayEnd ?? 22;
  const hours = []; for (let h = h0; h <= h1; h++) hours.push(h);
  const t = today(), nm = nowMin();
  const gridH = (h1 - h0 + 1) * HOUR;
  const cols = days.map(k => {
    const items = layout(S.itemsForDay(k).filter(i => !i.allDay && visible(i)));
    const isToday = k === t;
    return `<div class="cal-col relative border-l border-line ${isToday ? 'bg-primary-c/10' : ''}" data-date="${k}" style="height:${gridH}px">
      ${hours.map(h => `<div class="absolute left-0 right-0 border-t border-line/70" style="top:${(h - h0) * HOUR}px"></div><div class="absolute left-0 right-0 border-t border-dashed border-line/40" style="top:${(h - h0) * HOUR + HOUR / 2}px"></div>`).join('')}
      ${items.map(it => block(it, k)).join('')}
      ${isToday && nm >= h0 * 60 && nm <= (h1 + 1) * 60 ? `<div class="absolute left-0 right-0 h-0.5 bg-now z-10 pointer-events-none" style="top:${(nm - h0 * 60) / 60 * HOUR}px"><span class="absolute -left-1 -top-[3px] w-2 h-2 rounded-full bg-now"></span></div>` : ''}
    </div>`;
  }).join('');
  const allDays = days.map(k => S.itemsForDay(k).filter(i => i.allDay && visible(i)));
  const dueTasks = days.map(k => S.tasks().filter(x => x.due === k && !x.scheduled && !S.isDone(x) && !hidden.has(x.projectId || '_none')));
  const tmpl = `grid-template-columns:64px repeat(${days.length}, minmax(0,1fr))`;
  return `<div class="card overflow-hidden flex flex-col min-h-0 h-full">
    <div class="grid border-b border-line" style="${tmpl}">
      <div class="text-label text-muted p-3 text-center">GMT+3</div>
      ${days.map(k => { const d = parseD(k); return `<button class="py-2 text-center border-l border-line hover:bg-subtle/50" data-act="cal-day" data-d="${k}"><div class="text-label text-muted">${WD[(d.getDay() + 6) % 7]}</div><div class="mt-0.5 inline-flex w-8 h-8 items-center justify-center rounded-full text-h2 ${k === t ? 'bg-primary text-on-primary' : ''}">${d.getDate()}</div></button>`; }).join('')}
    </div>
    <div class="grid border-b border-line bg-subtle/40" style="${tmpl}">
      <div class="text-label text-muted p-2 text-center self-center">Весь день</div>
      ${days.map((k, i) => `<div class="cal-allday border-l border-line p-1 flex flex-col gap-1 min-h-[34px]" data-date="${k}">
        ${allDays[i].map(a => `<div class="text-[12px] rounded px-2 py-0.5 t-${a.color} border b-${a.color} truncate cursor-pointer" data-act="open-event" data-id="${a.id}">${esc(a.title)}</div>`).join('')}
        ${dueTasks[i].slice(0, 2).map(x => `<div class="text-[12px] rounded px-2 py-0.5 bg-card border border-line truncate cursor-pointer flex items-center gap-1" data-act="open-task-modal" data-id="${x.id}" title="Срок задачи">${ic('flag', 'text-[12px] text-muted')}${esc(x.title)}</div>`).join('')}
        ${dueTasks[i].length > 2 ? `<button class="text-[11px] text-muted px-1 text-left hover:text-ink" data-act="cal-day" data-d="${k}">ещё ${dueTasks[i].length - 2}</button>` : ''}
      </div>`).join('')}
    </div>
    <div class="flex-1 overflow-y-auto scroll-thin" data-keep-scroll="calgrid" data-cal-scroll>
      <div class="grid relative" style="${tmpl}">
        <div class="relative" style="height:${gridH}px">${hours.map(h => `<div class="absolute right-2 text-[12px] font-mono text-muted -translate-y-1/2" style="top:${(h - h0) * HOUR}px">${h === h0 ? '' : String(h).padStart(2, '0') + ':00'}</div>`).join('')}</div>
        ${cols}
      </div>
    </div></div>`;
}

function monthGrid() {
  const d = parseD(ui.calDate), y = d.getFullYear(), m = d.getMonth();
  const first = new Date(y, m, 1);
  const start = dkey(new Date(y, m, 1 - ((first.getDay() + 6) % 7)));
  const t = today();
  let cells = '';
  const weeks = (() => { const last = new Date(y, m + 1, 0); const n = ((first.getDay() + 6) % 7) + last.getDate(); return Math.ceil(n / 7); })();
  for (let i = 0; i < weeks * 7; i++) {
    const k = addDays(start, i), D = parseD(k), inM = D.getMonth() === m;
    const items = S.itemsForDay(k).filter(visible);
    const due = S.tasks().filter(x => x.due === k && !x.scheduled && !hidden.has(x.projectId || '_none'));
    const all = [...items.map(it => `<div class="text-[11px] rounded px-1.5 py-0.5 t-${it.color} truncate cursor-pointer ${it.done ? 'line-through opacity-60' : ''}" data-act="${it.kind === 'event' ? 'open-event' : 'open-task-modal'}" data-id="${it.id}">${it.start && !it.allDay ? `<span class="font-mono opacity-70">${it.start}</span> ` : ''}${esc(it.title)}</div>`),
    ...due.map(x => `<div class="text-[11px] rounded px-1.5 py-0.5 border border-line truncate cursor-pointer ${S.isDone(x) ? 'line-through text-muted' : ''}" data-act="open-task-modal" data-id="${x.id}">⚑ ${esc(x.title)}</div>`)];
    cells += `<div class="cal-mcell border-t border-l border-line p-1.5 flex flex-col gap-1 min-h-[110px] ${inM ? '' : 'bg-subtle/40'} hover:bg-primary-c/10 cursor-pointer" data-act="cal-mcell" data-date="${k}">
      <div class="flex justify-between items-center"><span class="text-[13px] w-6 h-6 inline-flex items-center justify-center rounded-full ${k === t ? 'bg-primary text-on-primary font-semibold' : inM ? '' : 'text-muted/60'}">${D.getDate()}</span></div>
      ${all.slice(0, 4).join('')}${all.length > 4 ? `<div class="text-[11px] text-muted px-1" data-act="cal-day" data-d="${k}">ещё ${all.length - 4}</div>` : ''}</div>`;
  }
  return `<div class="card overflow-hidden"><div class="grid grid-cols-7">${WD.map(w => `<div class="text-label text-muted text-center py-2">${w}</div>`).join('')}${cells}</div></div>`;
}

function yearGrid() {
  const y = parseD(ui.calDate).getFullYear(), t = today();
  const counts = {};
  S.all('events').forEach(e => counts[e.date] = (counts[e.date] || 0) + 1);
  S.tasks().forEach(x => { if (x.due) counts[x.due] = (counts[x.due] || 0) + 1; });
  return `<div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">${MONTHS_N.map((mn, m) => {
    const first = new Date(y, m, 1), start = dkey(new Date(y, m, 1 - ((first.getDay() + 6) % 7)));
    let c = '';
    for (let i = 0; i < 42; i++) {
      const k = addDays(start, i), D = parseD(k);
      if (D.getMonth() !== m) { c += '<span></span>'; continue; }
      const n = counts[k] || 0;
      c += `<button class="h-7 text-[12px] rounded-full relative ${k === t ? 'bg-primary text-on-primary font-semibold' : 'hover:bg-subtle'}" data-act="cal-day" data-d="${k}">${D.getDate()}${n && k !== t ? `<span class="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${n > 2 ? 'bg-primary' : 'bg-lavender'}"></span>` : ''}</button>`;
    }
    return `<div class="card p-4"><button class="text-title mb-2 hover:text-primary" data-act="cal-month" data-m="${m}">${mn}</button><div class="grid grid-cols-7 text-center text-[11px] text-muted mb-1">${WD.map(w => `<span>${w[0]}</span>`).join('')}</div><div class="grid grid-cols-7 text-center">${c}</div></div>`;
  }).join('')}</div>`;
}

function side() {
  const t = today();
  const unscheduled = S.tasks().filter(x => !S.isDone(x) && !x.scheduled).sort((a, b) => (a.due || '9') > (b.due || '9') ? 1 : -1).slice(0, 12);
  const now = nowMin();
  const upcoming = [];
  for (let i = 0; i < 7 && upcoming.length < 6; i++) {
    const k = addDays(t, i);
    S.itemsForDay(k).filter(it => !it.allDay && (i > 0 || toMin(it.end) > now)).forEach(it => upcoming.push({ ...it, k }));
  }
  const rel = (it) => {
    if (it.k !== t) return it.k === addDays(t, 1) ? `завтра ${it.start}` : `${fmtShort(it.k)}, ${it.start}`;
    const d = toMin(it.start) - now;
    if (d <= 0) return 'идёт сейчас';
    if (d < 60) return `через ${d} мин`;
    if (d < 180) { const h = Math.round(d / 60); return `через ${h} ${plural(h, 'час', 'часа', 'часов')}`; }
    return `в ${it.start}`;
  };
  return `<aside class="w-[300px] shrink-0 ${sideOpen ? 'flex absolute right-6 top-0 z-30 bg-surface/95 backdrop-blur rounded-lg p-3 shadow-pop max-h-full overflow-y-auto' : 'hidden'} @6xl:flex @6xl:static @6xl:bg-transparent @6xl:p-0 @6xl:shadow-none flex-col gap-5">
    <div class="card p-5"><div class="flex items-center justify-between mb-3"><h3 class="h-title">Неразобранные задачи</h3><span class="text-label text-muted">${unscheduled.length}</span></div>
      <div class="text-label text-muted mb-2">Перетащите задачу в сетку календаря</div>
      <div class="flex flex-col gap-2 max-h-[340px] overflow-y-auto scroll-thin" data-keep-scroll="unsched">
        ${unscheduled.map(x => `<div class="flex items-center gap-2 rounded-md border border-line bg-subtle/50 px-2 py-2 cursor-grab hover:border-outline" draggable="true" data-drag-task="${x.id}">
          ${ic('drag_indicator', 'text-[18px] text-muted')}<span class="w-2 h-2 rounded-full d-${S.projColor(x.projectId)} shrink-0"></span><span class="flex-1 text-sm2 truncate">${esc(x.title)}</span><span class="text-[11px] font-mono text-muted">${fmtDur(x.estimate || 30).replace(' мин', 'м')}</span></div>`).join('') || '<div class="text-sm2 text-muted">Все задачи распределены 🎉</div>'}
      </div></div>
    <div class="card p-5"><h3 class="h-title mb-3">Ближайшие события</h3>
      <div class="flex flex-col gap-2.5">${upcoming.slice(0, 6).map(it => `<div class="flex items-center gap-2 text-sm2 cursor-pointer hover:text-primary" data-act="${it.kind === 'event' ? 'open-event' : 'open-task-modal'}" data-id="${it.id}"><span class="w-2 h-2 rounded-full d-${it.color}"></span><span class="flex-1 truncate">${esc(it.title)}</span><span class="text-label text-muted whitespace-nowrap">${rel(it)}</span></div>`).join('') || '<div class="text-sm2 text-muted">Ничего не запланировано</div>'}</div></div>
    <button class="btn-ghost" data-act="cal-new-event">${ic('add', 'text-[18px]')}Новая запись</button>
  </aside>`;
}

export default {
  fullBleed: true,
  html() {
    let body;
    if (ui.calView === 'week') body = timeGrid(weekDays(ui.calDate));
    else if (ui.calView === 'day') body = timeGrid([ui.calDate]);
    else if (ui.calView === 'month') body = monthGrid();
    else body = yearGrid();
    const scrollable = ui.calView === 'month' || ui.calView === 'year';
    return `<div class="h-full flex flex-col">${header()}
      <div class="flex-1 min-h-0 flex gap-6 px-6 pb-6 relative">
        <div class="flex-1 min-w-0 ${scrollable ? 'overflow-y-auto scroll-thin' : 'flex flex-col'}" data-keep-scroll="calmain">${body}</div>
        ${ui.calView === 'year' ? '' : side()}
      </div></div>`;
  },
  mount(root, first) {
    const sc = root.querySelector('[data-cal-scroll]');
    if (sc && first) { const s = S.settings(); sc.scrollTop = Math.max(0, (Math.max(nowMin() / 60, 8) - (s.dayStart ?? 7) - 1.5) * HOUR); }
    bindGrid(root);
  },
};

// ---------- drag & drop in the time grid ----------
function minuteAt(col, clientY) {
  const r = col.getBoundingClientRect();
  const s = S.settings();
  const m = (s.dayStart ?? 7) * 60 + (clientY - r.top) / HOUR * 60;
  return Math.round(m / 15) * 15;
}
function bindGrid(root) {
  // drag unscheduled tasks (HTML5 dnd) into a column
  root.querySelectorAll('[data-drag-task]').forEach(el => el.addEventListener('dragstart', e => { e.dataTransfer.setData('text/task', el.dataset.dragTask); e.dataTransfer.effectAllowed = 'move'; }));
  root.querySelectorAll('.cal-col').forEach(col => {
    col.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/task')) { e.preventDefault(); col.classList.add('drop-hl'); } });
    col.addEventListener('dragleave', () => col.classList.remove('drop-hl'));
    col.addEventListener('drop', e => {
      col.classList.remove('drop-hl');
      const id = e.dataTransfer.getData('text/task'); if (!id) return;
      e.preventDefault();
      const t = S.get('tasks', id); if (!t) return;
      t.scheduled = { date: col.dataset.date, start: toHM(minuteAt(col, e.clientY)), duration: t.estimate || 30 };
      if (t.status === 'idea') t.status = 'planned';
      S.put('tasks', t);
    });
    // click or drag on empty space -> new event
    col.addEventListener('mousedown', e => {
      if (e.button !== 0 || e.target.closest('.cal-block')) return;
      const startM = minuteAt(col, e.clientY);
      const ghost = document.createElement('div');
      ghost.className = 'absolute left-1 right-1 rounded bg-primary/20 border border-primary/50 pointer-events-none text-[11px] font-mono px-2 text-primary';
      col.appendChild(ghost);
      let endM = startM + 60;
      const draw = () => { const a = Math.min(startM, endM), b = Math.max(startM, endM); const s = S.settings(); ghost.style.top = ((a - (s.dayStart ?? 7) * 60) / 60 * HOUR) + 'px'; ghost.style.height = Math.max(12, (b - a) / 60 * HOUR) + 'px'; ghost.textContent = `${toHM(a)}–${toHM(b)}`; };
      draw();
      let moved = false;
      window.__drag = true;
      const mv = ev => { const m = minuteAt(col, ev.clientY); if (Math.abs(m - startM) >= 15) { moved = true; endM = m === startM ? startM + 15 : m; draw(); } };
      const up = () => {
        window.__drag = false;
        document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up);
        ghost.remove();
        let a = Math.min(startM, endM), b = Math.max(startM, endM);
        if (!moved) b = a + 60;
        eventModal({ date: col.dataset.date, start: toHM(a), end: toHM(b) });
      };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
  });
  // move / resize existing blocks
  root.querySelectorAll('.cal-block').forEach(el => {
    el.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const resize = e.target.classList.contains('cal-resize');
      const kind = el.dataset.kind, id = el.dataset.id;
      const obj = S.get(kind === 'event' ? 'events' : 'tasks', id); if (!obj) return;
      const st0 = kind === 'event' ? obj.start : obj.scheduled.start;
      const en0 = kind === 'event' ? obj.end : toHM(toMin(obj.scheduled.start) + (obj.scheduled.duration || 30));
      const y0 = e.clientY;
      let moved = false, targetCol = el.parentElement, ns = st0, ne = en0;
      window.__drag = true;
      const mv = ev => {
        const dy = ev.clientY - y0;
        if (!moved && Math.abs(dy) < 4 && !resize && Math.abs(ev.clientX - e.clientX) < 4) return;
        moved = true;
        const dm = Math.round(dy / HOUR * 60 / 15) * 15;
        if (resize) { ne = toHM(Math.max(toMin(st0) + 15, toMin(en0) + dm)); el.style.height = ((toMin(ne) - toMin(st0)) / 60 * HOUR - 2) + 'px'; }
        else {
          const len = toMin(en0) - toMin(st0);
          ns = toHM(Math.max(0, toMin(st0) + dm)); ne = toHM(toMin(ns) + len);
          const s = S.settings();
          el.style.top = ((toMin(ns) - (s.dayStart ?? 7) * 60) / 60 * HOUR) + 'px';
          const over = document.elementsFromPoint(ev.clientX, ev.clientY).find(x => x.classList && x.classList.contains('cal-col'));
          if (over && over !== targetCol) { targetCol = over; over.appendChild(el); }
          el.style.zIndex = 30;
        }
        el.querySelector('.font-mono') && (el.querySelector('.font-mono').textContent = `${resize ? st0 : ns}–${ne}`);
      };
      const up = () => {
        window.__drag = false;
        document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up);
        if (!moved) { kind === 'event' ? eventModal({ id }) : taskModal({ id }); return; }
        const date = targetCol.dataset.date;
        if (kind === 'event') { if (resize) obj.end = ne; else { obj.start = ns; obj.end = ne; obj.date = date; } S.put('events', obj); }
        else { if (resize) obj.scheduled.duration = toMin(ne) - toMin(obj.scheduled.start); else obj.scheduled = { ...obj.scheduled, date, start: ns }; S.put('tasks', obj); }
      };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
    el.addEventListener('contextmenu', async e => {
      e.preventDefault();
      const { menu, deleteEvent } = await import('../ui.js');
      const kind = el.dataset.kind, id = el.dataset.id;
      if (kind === 'event') menu(null, [{ icon: 'edit', label: 'Изменить', onClick: () => eventModal({ id }) }, { icon: 'content_copy', label: 'Дублировать на завтра', onClick: () => { const o = JSON.parse(JSON.stringify(S.get('events', id))); delete o.id; o.date = addDays(o.date, 1); S.put('events', o); } }, '-', { icon: 'delete', label: 'Удалить', danger: true, onClick: () => deleteEvent(id) }], { x: e.clientX, y: e.clientY });
      else menu(null, [{ icon: 'check', label: 'Выполнено / вернуть', onClick: () => S.toggleTask(id) }, { icon: 'edit', label: 'Открыть задачу', onClick: () => taskModal({ id }) }, { icon: 'event_busy', label: 'Убрать из календаря', onClick: () => { const t = S.get('tasks', id); t.scheduled = null; S.put('tasks', t); } }], { x: e.clientX, y: e.clientY });
    });
  });
}

// ---------- actions ----------
act('cal-view', (el) => setUI({ calView: el.dataset.v }));
act('cal-today', () => setUI({ calDate: today() }));
act('cal-nav', (el) => {
  const d = +el.dataset.d, k = ui.calDate, D = parseD(k);
  let n;
  if (ui.calView === 'day') n = addDays(k, d);
  else if (ui.calView === 'week') n = addDays(k, 7 * d);
  else if (ui.calView === 'month') n = dkey(new Date(D.getFullYear(), D.getMonth() + d, 1));
  else n = dkey(new Date(D.getFullYear() + d, D.getMonth(), 1));
  setUI({ calDate: n });
});
act('cal-day', (el) => setUI({ calDate: el.dataset.d, calView: 'day' }));
act('cal-month', (el) => { const y = parseD(ui.calDate).getFullYear(); setUI({ calDate: dkey(new Date(y, +el.dataset.m, 1)), calView: 'month' }); });
act('cal-mcell', (el) => eventModal({ date: el.dataset.date, start: '10:00', end: '11:00' }));
act('cal-new-event', () => eventModal({ date: ui.calView === 'day' ? ui.calDate : today(), start: '10:00', end: '11:00' }));
act('cal-filter', (el) => { const id = el.dataset.id; hidden.has(id) ? hidden.delete(id) : hidden.add(id); localStorage.setItem('ritm-cal-hidden', JSON.stringify([...hidden])); S.emit(); });

act('cal-side', () => { sideOpen = !sideOpen; S.emit(); });
