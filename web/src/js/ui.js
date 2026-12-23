import { esc, uid, today, fmtShort, COLORS, toHM, toMin, addDays, isWebView } from './util.js';
import * as S from './store.js';

// ---------- action registry (event delegation) ----------
export const actions = {};
export const act = (name, fn) => { actions[name] = fn; };

export const ic = (name, cls = '', fill = false) => `<span class="ms ${fill ? 'fill' : ''} ${cls}">${name}</span>`;

// ---------- UI state (persisted) ----------
export const ui = Object.assign({
  calView: 'week', calDate: today(), taskView: 'kanban', taskProject: 'all', taskFilter: {}, taskSort: 'manual',
  openTask: null, mindmap: null, journalDate: today(), habitWeek: today(), sidebarMini: false,
}, (() => { try { return JSON.parse(localStorage.getItem('ritm-ui') || '{}'); } catch (e) { return {}; } })());
ui.calDate = ui.calDate || today();
export const saveUI = () => { try { localStorage.setItem('ritm-ui', JSON.stringify(ui)); } catch (e) { } };
export function setUI(changes) { Object.assign(ui, changes); saveUI(); S.emit(); }

// ---------- toast ----------
export function toast(msg, opts = {}) {
  const box = document.getElementById('toasts');
  // the same message already on screen: don't stack copies
  if (!opts.undo && !opts.action && [...box.children].some(c => c.firstElementChild?.textContent === msg)) return;
  while (box.children.length >= 4) box.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = 'fade-in flex items-center gap-3 bg-ink text-surface rounded-full pl-4 pr-2 py-2 shadow-pop text-sm2';
  const btn = opts.undo ? { label: 'Отменить', fn: opts.undo } : opts.action;
  el.innerHTML = `<span>${esc(msg)}</span>${btn ? `<button class="px-3 py-1 rounded-full bg-surface/15 hover:bg-surface/25 font-semibold">${esc(btn.label)}</button>` : '<span class="w-2"></span>'}`;
  if (btn) el.querySelector('button').onclick = () => { btn.fn(); el.remove(); };
  box.appendChild(el);
  setTimeout(() => el.remove(), opts.ms || (btn ? 6000 : 2600));
}

// ---------- modal ----------
let modalStack = [];
export function modal(html, { width = 520, onClose, bind } = {}) {
  const ov = document.getElementById('overlay');
  const wrap = document.createElement('div');
  wrap.className = 'fixed inset-0 z-50 flex items-start justify-center pt-[8vh] bg-black/25 backdrop-blur-[2px]';
  wrap.innerHTML = `<div class="fade-in card shadow-pop max-h-[84vh] overflow-auto scroll-thin" style="width:${width}px;max-width:94vw">${html}</div>`;
  const close = () => { wrap.remove(); modalStack = modalStack.filter(m => m !== close); onClose && onClose(); };
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) close(); });
  ov.appendChild(wrap);
  modalStack.push(close);
  const box = wrap.firstElementChild;
  bind && bind(box, close);
  const f = box.querySelector('[autofocus]'); if (f) setTimeout(() => { f.focus(); if (f.select) f.select(); }, 30);
  return close;
}
export const closeTopModal = () => { const c = modalStack[modalStack.length - 1]; if (c) { c(); return true; } return false; };
export const hasModal = () => modalStack.length > 0;

export function confirmBox(text, okText = 'Удалить') {
  return new Promise(res => {
    let done = false;
    const close = modal(`<div class="p-6"><div class="text-title mb-2">${esc(text)}</div><div class="text-sm2 text-muted mb-5">Это действие нельзя отменить.</div>
      <div class="flex justify-end gap-2"><button class="btn-ghost" data-x="no">Отмена</button><button class="btn bg-danger text-white" data-x="yes">${esc(okText)}</button></div></div>`,
      { width: 400, onClose: () => { if (!done) res(false); }, bind: (b, c) => { b.querySelector('[data-x=no]').onclick = c; b.querySelector('[data-x=yes]').onclick = () => { done = true; res(true); c(); }; } });
  });
}

export function promptBox(title, value = '', placeholder = '') {
  return new Promise(res => {
    let done = false;
    modal(`<form class="p-6"><div class="text-title mb-3">${esc(title)}</div><input class="inp" autofocus value="${esc(value)}" placeholder="${esc(placeholder)}">
      <div class="flex justify-end gap-2 mt-5"><button type="button" class="btn-ghost" data-x="no">Отмена</button><button class="btn-primary">Готово</button></div></form>`,
      { width: 420, onClose: () => { if (!done) res(null); }, bind: (b, c) => { b.querySelector('[data-x=no]').onclick = c; b.querySelector('form').onsubmit = e => { e.preventDefault(); done = true; res(b.querySelector('input').value.trim()); c(); }; } });
  });
}

// ---------- popover menu ----------
let openMenu = null;
export function closeMenu() { if (openMenu) { openMenu.remove(); openMenu = null; } }
export function menu(anchor, items, { align = 'left', x, y } = {}) {
  closeMenu();
  const el = document.createElement('div');
  el.className = 'menu fixed z-[60] fade-in';
  el.innerHTML = items.map((it, i) => it === '-' ? '<div class="my-1 border-t border-line"></div>' :
    it.header ? `<div class="px-3 pt-2 pb-1 text-label text-muted">${esc(it.header)}</div>` :
      it.html ? `<div class="px-3 py-2">${it.html}</div>` :
        `<div class="menu-item ${it.danger ? '!text-danger' : ''}" data-i="${i}">${it.icon ? ic(it.icon, 'text-[18px] text-muted') : ''}${it.dot ? `<span class="w-2.5 h-2.5 rounded-full d-${it.dot}"></span>` : ''}<span class="flex-1">${esc(it.label)}</span>${it.check ? ic('check', 'text-[18px] text-primary') : ''}</div>`).join('');
  document.body.appendChild(el);
  const r = anchor ? anchor.getBoundingClientRect() : { left: x, right: x, bottom: y, top: y };
  let left = align === 'right' ? r.right - el.offsetWidth : r.left;
  let top = r.bottom + 6;
  if (top + el.offsetHeight > innerHeight - 8) top = Math.max(8, r.top - el.offsetHeight - 6);
  left = Math.max(8, Math.min(left, innerWidth - el.offsetWidth - 8));
  el.style.left = left + 'px'; el.style.top = top + 'px';
  el.addEventListener('click', e => {
    const d = e.target.closest('[data-i]'); if (!d) return;
    const it = items[+d.dataset.i]; closeMenu(); it.onClick && it.onClick();
  });
  setTimeout(() => { openMenu = el; }, 0);
  return el;
}
document.addEventListener('mousedown', e => { if (openMenu && !openMenu.contains(e.target)) closeMenu(); });

// ---------- shared small renderers ----------
export const projPill = (pid) => { const p = S.project(pid); return p ? `<span class="pill t-${p.color}">${esc(p.name)}</span>` : ''; };
const kw = () => document.documentElement.classList.contains('kawaii');
export const prioFlag = (p) => kw() && p ? ic('favorite', `text-[18px] ${p >= 3 ? 'text-danger' : p === 2 ? 'text-peach' : 'text-muted'}`, p >= 2) : p >= 3 ? ic('flag', 'text-[18px] text-danger', true) : p === 2 ? ic('flag', 'text-[18px] text-peach', true) : p === 1 ? ic('flag', 'text-[18px] text-muted') : '';
export const dueLabel = (t) => {
  if (!t.due) return '';
  const late = t.due < today() && !S.isDone(t);
  const lbl = t.due === today() ? 'Сегодня' : t.due === addDays(today(), 1) ? 'Завтра' : fmtShort(t.due);
  return `<span class="inline-flex items-center gap-1 text-label ${late ? 'text-danger' : 'text-muted'}">${ic('calendar_today', 'text-[15px]')}${lbl}</span>`;
};
export const check = (on, actName, id, extra = '') => `<span class="chk ${on ? 'on' : ''}" data-act="${actName}" data-id="${id}" ${extra}>${on ? ic('check', 'text-[14px]') : ''}</span>`;
export const colorDots = (sel, actName, extra = '') => `<div class="flex gap-2">${COLORS.map(c => `<button type="button" class="w-6 h-6 rounded-full d-${c} ${sel === c ? 'ring-2 ring-offset-2 ring-primary ring-offset-card' : ''}" data-act="${actName}" data-color="${c}" ${extra}></button>`).join('')}</div>`;

export function projectOptions(sel, withNone = true) {
  return (withNone ? `<option value="">Без проекта</option>` : '') + S.projects().map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
}

// ---------- task create/edit (modal) ----------
export function taskModal(init = {}) {
  const t = init.id ? S.get('tasks', init.id) : Object.assign({ title: '', status: 'planned', priority: 0, projectId: ui.taskProject !== 'all' ? ui.taskProject : '', tags: [], subtasks: [], comments: [] }, init);
  const cols = S.settings().columns;
  const goals = S.all('goals');
  modal(`<form class="p-6 flex flex-col gap-4">
    <div class="text-h2">${t.id ? 'Задача' : 'Новая задача'}</div>
    <input name="title" class="inp text-title" placeholder="Что нужно сделать?" value="${esc(t.title)}" autofocus required>
    <div class="grid grid-cols-2 gap-3">
      <label><span class="lbl">Проект</span><select name="projectId" class="inp">${projectOptions(t.projectId)}</select></label>
      <label><span class="lbl">Статус</span><select name="status" class="inp">${cols.map(c => `<option value="${c.id}" ${c.id === t.status ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label><span class="lbl">Срок</span><input type="date" name="due" class="inp" value="${t.due || ''}"></label>
      <label><span class="lbl">Приоритет</span><select name="priority" class="inp">${['Обычный', 'Низкий', 'Средний', 'Высокий'].map((n, i) => `<option value="${i}" ${+t.priority === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label><span class="lbl">Оценка, мин</span><input type="number" min="0" step="5" name="estimate" class="inp" value="${t.estimate || ''}" placeholder="30"></label>
      <label><span class="lbl">Цель</span><select name="goalId" class="inp"><option value="">—</option>${goals.map(g => `<option value="${g.id}" ${g.id === t.goalId ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></label>
    </div>
    <label><span class="lbl">Время в календаре (необязательно)</span>
      <div class="flex gap-2"><input type="date" name="sdate" class="inp" value="${t.scheduled?.date || ''}"><input type="time" name="sstart" class="inp" value="${t.scheduled?.start || ''}"></div></label>
    <label><span class="lbl">Теги через запятую</span><input name="tags" class="inp" value="${esc((t.tags || []).join(', '))}" placeholder="Гайд, Telegram"></label>
    <label><span class="lbl">Описание</span><textarea name="description" rows="3" class="inp">${esc(t.description || '')}</textarea></label>
    <div class="flex justify-between items-center pt-2">
      <div>${t.id ? `<button type="button" class="btn-danger" data-x="del">${ic('delete', 'text-[18px]')}Удалить</button>` : ''}</div>
      <div class="flex gap-2"><button type="button" class="btn-ghost" data-x="no">Отмена</button><button class="btn-primary">Сохранить</button></div>
    </div></form>`, {
    width: 560, bind: (b, close) => {
      b.querySelector('[data-x=no]').onclick = close;
      const d = b.querySelector('[data-x=del]');
      if (d) d.onclick = () => { close(); deleteTask(t.id); };
      b.querySelector('form').onsubmit = (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target));
        Object.assign(t, {
          title: f.title.trim(), projectId: f.projectId, status: f.status, due: f.due || null, priority: +f.priority,
          estimate: f.estimate ? +f.estimate : null, goalId: f.goalId || null, description: f.description,
          tags: f.tags.split(',').map(s => s.trim()).filter(Boolean),
          scheduled: f.sdate && f.sstart ? { date: f.sdate, start: f.sstart, duration: t.scheduled?.duration || +f.estimate || 30 } : null,
        });
        if (t.status === 'done' && !t.doneAt) t.doneAt = Date.now();
        if (t.status !== 'done') t.doneAt = null;
        if (!t.order) t.order = Date.now();
        S.put('tasks', t);
        close();
        if (!init.id) toast('Задача добавлена');
      };
    },
  });
}

export function deleteTask(id) {
  const t = S.get('tasks', id); if (!t) return;
  const copy = JSON.parse(JSON.stringify(t));
  S.del('tasks', id);
  if (ui.openTask === id) setUI({ openTask: null });
  toast('Задача удалена', { undo: () => S.put('tasks', copy) });
}

// ---------- event create/edit ----------
// The same task document appears in both the task list and the calendar.
// All-day calendar tasks use a due date, not a fictitious time slot.
export function calendarTaskFromEvent(f) {
  const allDay = !!f.allDay || !f.start;
  const duration = allDay ? null : toMin(f.end) - toMin(f.start);
  if (!f.title?.trim() || !f.date || (!allDay && (!f.end || duration <= 0))) throw new Error('Укажите название, дату и корректное время.');
  return {
    title: f.title.trim(), description: f.notes || '', projectId: f.projectId || '',
    status: 'planned', priority: 0, due: f.date, estimate: duration, tags: [], subtasks: [], comments: [],
    scheduled: allDay ? null : { date: f.date, start: f.start, duration }, order: Date.now(),
  };
}
export function eventModal(init = {}) {
  const e = init.id ? S.get('events', init.id) : Object.assign({ title: '', date: today(), start: '10:00', end: '11:00', remind: 15 }, init);
  if (!e) { toast('Событие уже отсутствует'); return; }
  const expectedUpdatedAt = e.updatedAt || 0;
  modal(`<form class="p-6 flex flex-col gap-4">
    <div class="text-h2" data-event-heading>${e.id ? 'Событие' : 'Новая запись'}</div>
    ${e.id ? '' : `<label><span class="lbl">Тип записи</span><select name="kind" class="inp"><option value="event">Событие</option><option value="task">Задача</option></select></label>
      <div class="text-sm2 text-muted" data-event-kind-help>Событие отображается только в расписании. Задача также появляется в списке дел.</div>`}
    <input name="title" class="inp text-title" placeholder="Название" value="${esc(e.title)}" autofocus required>
    <div class="grid grid-cols-3 gap-3">
      <label class="col-span-1"><span class="lbl">Дата</span><input type="date" name="date" class="inp" value="${e.date}" required></label>
      <label><span class="lbl">Начало</span><input type="time" name="start" class="inp" value="${e.allDay ? '' : e.start || ''}"></label>
      <label><span class="lbl">Конец</span><input type="time" name="end" class="inp" value="${e.allDay ? '' : e.end || ''}"></label>
    </div>
    <label class="flex items-center gap-2 text-sm2"><input type="checkbox" name="allDay" class="rounded text-primary" ${e.allDay ? 'checked' : ''}> Весь день</label>
    <div class="grid grid-cols-2 gap-3">
      <label><span class="lbl">Проект</span><select name="projectId" class="inp">${projectOptions(e.projectId)}</select></label>
      <label data-event-only><span class="lbl">Напомнить</span><select name="remind" class="inp">${[[0, 'Не напоминать'], [5, 'За 5 мин'], [15, 'За 15 мин'], [30, 'За 30 мин'], [60, 'За 1 час']].map(([v, n]) => `<option value="${v}" ${+e.remind === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label data-event-only><span class="lbl">Повтор</span><select name="repeat" class="inp">${[['', 'Не повторять'], ['daily', 'Каждый день'], ['weekly', 'Каждую неделю']].map(([v, n]) => `<option value="${v}" ${(e.repeat || '') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label data-event-only class="flex items-end gap-2 text-sm2 pb-2"><input type="checkbox" name="online" class="rounded text-primary" ${e.online ? 'checked' : ''}> Онлайн (видеозвонок)</label>
    </div>
    <div data-event-only><span class="lbl">Цвет</span><div class="flex gap-2 items-center" data-colors>${['', ...COLORS].map(c => `<button type="button" data-c="${c}" class="w-6 h-6 rounded-full ${c ? 'd-' + c : 'border border-dashed border-outline text-[10px] text-muted'} ${(e.color || '') === c ? 'ring-2 ring-offset-2 ring-primary ring-offset-card' : ''}">${c ? '' : 'А'}</button>`).join('')}<span class="text-label text-muted ml-2">«А» — цвет проекта</span></div></div>
    <label><span class="lbl" data-event-notes-label>Заметки</span><textarea name="notes" rows="3" class="inp">${esc(e.notes || '')}</textarea></label>
    ${e.id ? (!e.repeat ? `<div class="card p-3 flex flex-col gap-2"><div class="text-sm2 text-muted">Заменить событие задачей: дата, время, проект и заметки сохранятся. Повтор, отдельный цвет и напоминание события не переносятся.</div><button type="button" class="btn-ghost self-start" data-x="convert">${ic('task_alt', 'text-[18px]')}Преобразовать в задачу</button><div role="status" class="text-sm2 text-muted" data-convert-status></div></div>` : '<div class="text-sm2 text-muted">Это повторяющееся событие. Чтобы сохранить всю серию, его нельзя преобразовать в отдельную задачу.</div>') : '<div role="status" class="text-sm2 text-muted" data-convert-status></div>'}
    <div class="flex justify-between items-center pt-2">
      <div>${e.id ? `<button type="button" class="btn-danger" data-x="del">${ic('delete', 'text-[18px]')}Удалить</button>` : ''}</div>
      <div class="flex gap-2"><button type="button" class="btn-ghost" data-x="no">Отмена</button><button class="btn-primary">Сохранить</button></div>
    </div></form>`, {
    width: 540, bind: (b, close) => {
      let color = e.color || '';
      const form = b.querySelector('form');
      const kind = form.querySelector('[name=kind]');
      const convert = b.querySelector('[data-x=convert]');
      const status = b.querySelector('[data-convert-status]');
      const msg = text => { if (status) status.textContent = text; };
      const refreshKind = () => {
        const task = kind?.value === 'task';
        b.querySelector('[data-event-heading]').textContent = task ? 'Новая задача' : 'Новая запись';
        b.querySelector('[data-event-notes-label]').textContent = task ? 'Описание' : 'Заметки';
        b.querySelector('[data-event-kind-help]').textContent = task
          ? 'Задача появится в календаре и списке дел. При заданном времени — также в расписании. Её можно отметить выполненной.'
          : 'Событие отображается только в расписании. Задача также появляется в списке дел.';
        b.querySelectorAll('[data-event-only]').forEach(el => {
          el.classList.toggle('hidden', task);
          el.querySelectorAll('input,select,button').forEach(control => control.disabled = task);
        });
      };
      if (kind) { kind.onchange = refreshKind; refreshKind(); }
      b.querySelectorAll('[data-c]').forEach(btn => btn.onclick = () => { color = btn.dataset.c; b.querySelectorAll('[data-c]').forEach(x => x.classList.remove('ring-2', 'ring-offset-2', 'ring-primary', 'ring-offset-card')); btn.classList.add('ring-2', 'ring-offset-2', 'ring-primary', 'ring-offset-card'); });
      b.querySelector('[data-x=no]').onclick = close;
      const d = b.querySelector('[data-x=del]');
      if (d) d.onclick = () => { close(); deleteEvent(e.id); };
      let converting = false;
      if (convert) convert.onclick = async () => {
        if (converting || !form.reportValidity()) return;
        const f = Object.fromEntries(new FormData(form));
        if (f.repeat) { msg('Повторяющееся событие нельзя преобразовать.'); return; }
        let draft;
        try { draft = calendarTaskFromEvent(f); } catch (err) { msg(err.message); return; }
        const buttons = [...form.querySelectorAll('button')];
        converting = true; buttons.forEach(btn => btn.disabled = true); msg('Преобразуем…');
        try {
          await S.convertEventToTask(e.id, expectedUpdatedAt, draft);
          close(); toast('Событие преобразовано в задачу');
        } catch (err) {
          msg(err.message || 'Не удалось преобразовать событие.');
          buttons.forEach(btn => btn.disabled = false);
        } finally { converting = false; }
      };
      form.onsubmit = (ev) => {
        ev.preventDefault();
        if (converting) return;
        const f = Object.fromEntries(new FormData(form));
        if (!e.id && f.kind === 'task') {
          let draft;
          try { draft = calendarTaskFromEvent(f); } catch (err) { msg(err.message); return; }
          S.put('tasks', draft);
          close(); toast('Задача добавлена');
          return;
        }
        let start = f.start, end = f.end;
        const allDay = !!f.allDay || !start;
        if (!allDay && (!end || toMin(end) <= toMin(start))) end = toHM(toMin(start) + 60);
        Object.assign(e, { title: f.title.trim(), date: f.date, start: allDay ? '' : start, end: allDay ? '' : end, allDay, projectId: f.projectId, remind: +f.remind, repeat: f.repeat, online: !!f.online, notes: f.notes, color });
        S.put('events', e);
        close();
      };
    },
  });
}
export function deleteEvent(id) {
  const e = S.get('events', id); if (!e) return;
  const copy = JSON.parse(JSON.stringify(e));
  S.del('events', id);
  toast('Событие удалено', { undo: () => S.put('events', copy) });
}

// ---------- project create/edit ----------
export function projectModal(id) {
  const p = id ? S.project(id) : { name: '', color: 'lavender', order: S.projects().length };
  modal(`<form class="p-6 flex flex-col gap-4"><div class="text-h2">${id ? 'Проект' : 'Новый проект'}</div>
    <input name="name" class="inp" placeholder="Название проекта" value="${esc(p.name)}" autofocus required>
    <div><span class="lbl">Цвет</span><div class="flex gap-2">${COLORS.map(c => `<button type="button" data-c="${c}" class="w-7 h-7 rounded-full d-${c} ${p.color === c ? 'ring-2 ring-offset-2 ring-primary ring-offset-card' : ''}"></button>`).join('')}</div></div>
    <div class="flex justify-between pt-2"><div>${id ? `<button type="button" class="btn-danger" data-x="del">${ic('delete', 'text-[18px]')}Удалить</button>` : ''}</div>
    <div class="flex gap-2"><button type="button" class="btn-ghost" data-x="no">Отмена</button><button class="btn-primary">Сохранить</button></div></div></form>`, {
    width: 420, bind: (b, close) => {
      b.querySelectorAll('[data-c]').forEach(btn => btn.onclick = () => { p.color = btn.dataset.c; b.querySelectorAll('[data-c]').forEach(x => x.classList.remove('ring-2', 'ring-offset-2', 'ring-primary', 'ring-offset-card')); btn.classList.add('ring-2', 'ring-offset-2', 'ring-primary', 'ring-offset-card'); });
      b.querySelector('[data-x=no]').onclick = close;
      const d = b.querySelector('[data-x=del]');
      if (d) d.onclick = async () => {
        close();
        if (await confirmBox(`Удалить проект «${p.name}»? Задачи останутся, но без проекта.`)) {
          S.tasks().filter(t => t.projectId === id).forEach(t => { t.projectId = ''; S.put('tasks', t, true); });
          S.del('projects', id);
          if (ui.taskProject === id) setUI({ taskProject: 'all' });
        }
      };
      b.querySelector('form').onsubmit = (e) => { e.preventDefault(); p.name = b.querySelector('[name=name]').value.trim(); S.put('projects', p); close(); };
    },
  });
}

export const navigate = (route) => { location.hash = '#/' + route; };
// open Settings and scroll to a section (look, general, cal, ai, proj, data, upd, keys), with a short highlight
export function goSettings(id) {
  navigate('settings');
  const go = (n) => {
    const t = document.getElementById('set-' + id);
    if (!t) { if (n < 40) setTimeout(() => go(n + 1), 50); return; }
    t.scrollIntoView({ behavior: n ? 'smooth' : 'auto', block: 'start' });
    const c = t.closest('.card'); if (c) { c.classList.remove('flash-hl'); void c.offsetWidth; c.classList.add('flash-hl'); setTimeout(() => c.classList.remove('flash-hl'), 1800); }
  };
  setTimeout(() => go(0), 40);
}
act('go-settings', (el) => goSettings(el.dataset.id || ''));

// save a text file: browser download, or through the local server in the macOS window
export async function download(name, text, type = 'text/plain') {
  if (window.RitmAndroid) { // Android app: save into the Downloads folder
    try { toast(window.RitmAndroid.saveFile(name, text, type)); } catch (e) { toast('Не удалось сохранить файл'); }
    return;
  }
  if (isWebView) {
    try {
      const r = await fetch('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, content: text }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error);
      toast('Сохранено: ' + j.path.split('/').slice(-2).join('/'));
    } catch (e) { toast('Не удалось сохранить файл'); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
}
