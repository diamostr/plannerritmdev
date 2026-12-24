import * as S from '../store.js';
import { esc, uid, today, fmtShort, fmtDay, addDays, parseD, diffDays, MONTHS_S, plural, fmtDur, COLORS } from '../util.js';
import { act, ic, ui, setUI, projPill, prioFlag, dueLabel, taskModal, deleteTask, menu, toast, promptBox, confirmBox, navigate, projectOptions } from '../ui.js';
import * as timer from '../timer.js';
import { voiceNotePlayer } from '../voice-note.js';
import { animationTaskCard } from '../animation-cards.js';
import { taskFlowerSvg } from '../animation-theme.js';

let query = '';

function filtered() {
  let list = S.tasks();
  if (ui.taskProject && ui.taskProject !== 'all') list = list.filter(t => (ui.taskProject === 'none' ? !t.projectId : t.projectId === ui.taskProject));
  const f = ui.taskFilter || {};
  if (f.prio) list = list.filter(t => t.priority >= 2);
  if (f.late) list = list.filter(t => t.due && t.due < today() && !S.isDone(t));
  if (f.week) list = list.filter(t => t.due && t.due >= today() && t.due <= addDays(today(), 7));
  if (f.hideDone) list = list.filter(t => !S.isDone(t));
  if (f.tag) list = list.filter(t => (t.tags || []).includes(f.tag));
  if (query) { const q = query.toLowerCase(); list = list.filter(t => t.title.toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q) || (t.tags || []).some(x => x.toLowerCase().includes(q))); }
  const sorters = {
    manual: (a, b) => (a.order ?? 0) - (b.order ?? 0),
    due: (a, b) => (a.due || '9999') > (b.due || '9999') ? 1 : (a.due || '9999') < (b.due || '9999') ? -1 : 0,
    prio: (a, b) => b.priority - a.priority,
    created: (a, b) => b.createdAt - a.createdAt,
    title: (a, b) => a.title.localeCompare(b.title, 'ru'),
  };
  return list.sort(sorters[ui.taskSort] || sorters.manual);
}

function card(t) {
  const sub = t.subtasks || [];
  const sd = sub.filter(s => s.done).length;
  const goal = t.goalId && S.get('goals', t.goalId);
  const garden = S.settings().theme === 'animation' && S.isDone(t);
  return `<div class="tcard group card !rounded-md p-4 cursor-pointer hover:border-outline transition ${ui.openTask === t.id ? '!border-primary ring-1 ring-primary' : ''} ${S.isDone(t) ? 'opacity-70' : ''}" draggable="true" data-task="${t.id}" data-ctx="${t.id}">
    ${garden?`<div class="an-kanban-reward">${taskFlowerSvg(t.id,Date.now()-(t.doneAt||0)<1500)}<span>Цветок получен</span></div>`:''}
    ${t.cover ? `<div class="h-24 -mx-1 -mt-1 mb-3 rounded bg-cover bg-center" style="background-image:url('${esc(t.cover)}')"></div>` : ''}
    <div class="flex items-start gap-2 mb-2">
      <div class="text-title flex-1 ${S.isDone(t) ? 'line-through text-muted' : ''}">${esc(t.title)}</div>${prioFlag(t.priority)}
      <span class="chk !w-[18px] !h-[18px] mt-0.5 ${S.isDone(t) ? 'on' : 'hidden group-hover:flex'}" data-act="toggle-task" data-id="${t.id}" title="Выполнено">${S.isDone(t) ? ic('check', 'text-[12px]') : ''}</span></div>
    <div class="flex flex-wrap gap-1.5 mb-2">${ui.taskProject === 'all' ? projPill(t.projectId) : ''}${(t.tags || []).map(x => `<span class="pill t-gray">${esc(x)}</span>`).join('')}${goal ? `<span class="pill t-sage">${ic('flag', 'text-[12px]')}${esc(goal.title)}</span>` : ''}</div>
    <div class="flex items-center gap-3 text-label text-muted">
      ${dueLabel(t)}${t.scheduled ? `<span class="inline-flex items-center gap-1">${ic('schedule', 'text-[15px]')}${t.scheduled.start}</span>` : ''}
      <span class="flex-1"></span>
      ${sub.length ? `<span class="inline-flex items-center gap-1 font-mono">${ic('checklist', 'text-[15px]')}${sd}/${sub.length}</span>` : ''}
      ${(t.comments || []).length ? `<span class="inline-flex items-center gap-1">${ic('chat_bubble', 'text-[15px]')}${t.comments.length}</span>` : ''}
      ${t.focusMin ? `<span class="inline-flex items-center gap-1">${ic('timer', 'text-[15px]')}${t.focusMin}м</span>` : ''}
    </div></div>`;
}

function kanban(list) {
  const cols = S.settings().columns;
  return `<div class="flex gap-5 h-full items-start overflow-x-auto scroll-thin px-6 pb-6" data-keep-scroll="kanban">
    ${cols.map(c => {
      const items = list.filter(t => (t.status || 'planned') === c.id);
      return `<div class="kcol w-[268px] shrink-0 flex flex-col max-h-full" data-col="${c.id}">
        <div class="flex items-center justify-between mb-3 px-1 group">
          <button class="pill t-${c.color} border b-${c.color} !py-1 text-label" data-act="col-menu" data-id="${c.id}"><span class="w-2 h-2 rounded-full d-${c.color}"></span>${esc(c.name)}</button>
          <span class="text-label text-muted">${items.length}</span></div>
        <div class="kdrop flex flex-col gap-3 min-h-[60px] overflow-y-auto scroll-thin p-1 -m-1 rounded-md" data-col="${c.id}">${items.map(card).join('')}</div>
        <button class="mt-3 flex items-center justify-center gap-1 text-label text-muted hover:text-ink py-2 rounded-md hover:bg-subtle" data-act="col-add" data-col="${c.id}">${ic('add', 'text-[18px]')}Добавить карточку</button>
      </div>`;
    }).join('')}
    <button class="w-[220px] shrink-0 h-12 rounded-md border-2 border-dashed border-line text-muted hover:text-ink hover:border-outline flex items-center justify-center gap-1 text-label" data-act="col-new">${ic('add', 'text-[18px]')}Новая колонка</button>
  </div>`;
}

function listView(list) {
  const groups = [
    ['Просрочено', t => t.due && t.due < today() && !S.isDone(t)],
    ['Сегодня', t => t.due === today() && !S.isDone(t)],
    ['На неделе', t => t.due && t.due > today() && t.due <= addDays(today(), 7) && !S.isDone(t)],
    ['Позже', t => t.due && t.due > addDays(today(), 7) && !S.isDone(t)],
    ['Без срока', t => !t.due && !S.isDone(t)],
    ['Выполнено', t => S.isDone(t)],
  ];
  if (S.settings().theme==='animation') return `<div class="px-6 pb-6 an-task-list an-task-zones">${groups.map(([name,fn],i)=>{const items=list.filter(fn);return items.length?`<section class="an-task-zone ${i===5?'an-task-zone-done':''}" aria-label="${name}"><div class="an-task-zone-heading">${ic(i===5?'local_florist':i===0?'priority_high':'checklist','text-[18px]')}<h4>${name}</h4><span class="an-zone-count">${items.length}</span></div><div class="an-habit-grid an-task-grid">${items.map(t=>animationTaskCard(t,{selected:ui.openTask===t.id})).join('')}</div></section>`:'';}).join('')||empty()}</div>`;
  return `<div class="px-6 pb-6 max-w-[980px]">${groups.map(([name, fn]) => {
    const items = list.filter(fn); if (!items.length) return '';
    return `<div class="mb-6"><div class="text-label text-muted mb-2 flex items-center gap-2">${name}<span class="font-mono">${items.length}</span></div>
      <div class="card divide-y divide-line">${items.map(t => `<div class="flex items-center gap-3 px-4 py-3 hover:bg-subtle/50 cursor-pointer ${ui.openTask === t.id ? 'bg-primary-c/20' : ''}" data-act="task-open" data-id="${t.id}" data-ctx="${t.id}" draggable="true">
        <span class="chk ${S.isDone(t) ? 'on' : ''}" data-act="toggle-task" data-id="${t.id}">${S.isDone(t) ? ic('check', 'text-[14px]') : ''}</span>
        <span class="flex-1 truncate ${S.isDone(t) ? 'line-through text-muted' : ''}">${esc(t.title)}</span>
        ${(t.subtasks || []).length ? `<span class="text-label text-muted font-mono">${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}</span>` : ''}
        ${projPill(t.projectId)}${dueLabel(t)}${prioFlag(t.priority)}</div>`).join('')}</div></div>`;
  }).join('') || empty()}</div>`;
}

function tableView(list) {
  const cols = S.settings().columns;
  return `<div class="px-6 pb-6"><div class="card overflow-hidden"><table class="w-full text-sm2">
    <thead class="bg-subtle/60 text-label text-muted"><tr>${['', 'Задача', 'Проект', 'Статус', 'Срок', 'Приоритет', 'Подзадачи', 'Фокус'].map(h => `<th class="text-left font-medium px-3 py-2.5">${h}</th>`).join('')}</tr></thead>
    <tbody class="divide-y divide-line">${list.map(t => `<tr class="hover:bg-subtle/40 ${ui.openTask === t.id ? 'bg-primary-c/20' : ''}" data-ctx="${t.id}" draggable="true">
      <td class="px-3 py-2 w-8"><span class="chk ${S.isDone(t) ? 'on' : ''}" data-act="toggle-task" data-id="${t.id}">${S.isDone(t) ? ic('check', 'text-[14px]') : ''}</span></td>
      <td class="px-3 py-2 cursor-pointer font-medium ${S.isDone(t) ? 'line-through text-muted' : ''}" data-act="task-open" data-id="${t.id}">${esc(t.title)}</td>
      <td class="px-3 py-2"><select class="bg-transparent text-sm2 border-0 p-0 pr-6 focus:ring-0" data-change="task-field" data-id="${t.id}" data-f="projectId">${projectOptions(t.projectId)}</select></td>
      <td class="px-3 py-2"><select class="bg-transparent text-sm2 border-0 p-0 pr-6 focus:ring-0" data-change="task-field" data-id="${t.id}" data-f="status">${cols.map(c => `<option value="${c.id}" ${c.id === t.status ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></td>
      <td class="px-3 py-2"><input type="date" class="bg-transparent text-sm2 border-0 p-0 focus:ring-0 ${t.due && t.due < today() && !S.isDone(t) ? 'text-danger' : ''}" value="${t.due || ''}" data-change="task-field" data-id="${t.id}" data-f="due"></td>
      <td class="px-3 py-2"><select class="bg-transparent text-sm2 border-0 p-0 pr-6 focus:ring-0" data-change="task-field" data-id="${t.id}" data-f="priority">${['—', 'Низкий', 'Средний', 'Высокий'].map((n, i) => `<option value="${i}" ${+t.priority === i ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
      <td class="px-3 py-2 font-mono text-muted">${(t.subtasks || []).length ? `${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}` : '—'}</td>
      <td class="px-3 py-2 font-mono text-muted">${t.focusMin ? fmtDur(t.focusMin) : '—'}</td></tr>`).join('')}</tbody></table>${list.length ? '' : empty()}</div></div>`;
}

function timelineView(list) {
  const withDate = list.filter(t => t.due || t.scheduled);
  const start = addDays(today(), -7), days = 42;
  const W = 34;
  const dayKeys = Array.from({ length: days }, (_, i) => addDays(start, i));
  return `<div class="px-6 pb-6"><div class="card overflow-auto scroll-thin" data-keep-scroll="timeline">
    <div style="width:${260 + days * W}px">
      <div class="flex border-b border-line sticky top-0 bg-card z-10"><div class="w-[260px] shrink-0 px-4 py-2 text-label text-muted">Задача</div>
        ${dayKeys.map(k => { const d = parseD(k); return `<div class="shrink-0 text-center py-1 border-l border-line/60 ${k === today() ? 'bg-primary-c/40' : d.getDay() % 6 === 0 ? 'bg-subtle/50' : ''}" style="width:${W}px"><div class="text-[10px] text-muted">${d.getDate() === 1 || k === start ? MONTHS_S[d.getMonth()] : ''}</div><div class="text-[12px] ${k === today() ? 'font-bold text-primary' : ''}">${d.getDate()}</div></div>`; }).join('')}</div>
      ${withDate.map(t => {
        const end = t.due || t.scheduled.date;
        const st = t.scheduled?.date && t.scheduled.date < end ? t.scheduled.date : (t.startDate || addDays(end, -Math.max(0, Math.ceil((t.estimate || 0) / 240))));
        const a = Math.max(0, diffDays(st, start)), b = Math.min(days - 1, diffDays(end, start));
        if (b < 0 || a > days - 1) return '';
        return `<div class="flex items-center border-b border-line/60 h-10 hover:bg-subtle/30"><div class="w-[260px] shrink-0 px-4 truncate text-sm2 cursor-pointer ${S.isDone(t) ? 'line-through text-muted' : ''}" data-act="task-open" data-id="${t.id}">${esc(t.title)}</div>
          <div class="relative h-full" style="width:${days * W}px">${dayKeys.map((k, i) => `<div class="absolute top-0 bottom-0 border-l border-line/40 ${k === today() ? 'bg-primary-c/20' : ''}" style="left:${i * W}px;width:${W}px"></div>`).join('')}
          <div class="absolute top-2 bottom-2 rounded-full d-${S.projColor(t.projectId)} ${S.isDone(t) ? 'opacity-40' : ''} cursor-pointer flex items-center px-2 text-[11px] text-white font-semibold truncate" style="left:${a * W + 3}px;width:${(b - a + 1) * W - 6}px" data-act="task-open" data-id="${t.id}">${b - a >= 2 ? esc(t.title) : ''}</div></div></div>`;
      }).join('') || `<div class="p-8 text-muted text-center">Добавьте задачам сроки, чтобы увидеть их на хронологии</div>`}
    </div></div></div>`;
}

const empty = () => `<div class="p-10 text-center text-muted flex flex-col items-center gap-2">${ic('inventory_2', 'text-[40px] text-sage')}Здесь пока пусто</div>`;

function detail(t) {
  const cols = S.settings().columns;
  const sub = t.subtasks || [];
  const p = S.project(t.projectId);
  const goals = S.all('goals');
  return `<aside class="slide-in w-[440px] max-w-[90%] shrink-0 h-full border-l border-line bg-card overflow-y-auto scroll-thin absolute right-0 top-0 bottom-0 z-30 shadow-pop @5xl:static @5xl:shadow-none" data-keep-scroll="detail">
    <div class="p-6 flex flex-col gap-5">
      <div class="flex items-start justify-between gap-3">
        <div class="flex-1"><div class="text-label text-muted mb-1">${p ? `Проект «${esc(p.name)}»` : 'Без проекта'}</div>
          <textarea rows="1" class="w-full bg-transparent text-h2 resize-none outline-none border-0 p-0 focus:ring-0 ${S.isDone(t) ? 'line-through text-muted' : ''}" data-input="task-title" data-id="${t.id}" oninput="this.style.height='auto';this.style.height=this.scrollHeight+'px'">${esc(t.title)}</textarea></div>
        <div class="flex gap-1"><button class="icon-btn" data-act="task-more" data-id="${t.id}">${ic('more_horiz')}</button><button class="icon-btn" data-act="task-close">${ic('close')}</button></div>
      </div>
      <div class="flex gap-2">
        <button class="btn-ghost !h-8 ${S.isDone(t) ? '!bg-primary-c !text-on-primary-c' : ''}" data-act="toggle-task" data-id="${t.id}">${ic(S.isDone(t) ? 'task_alt' : 'radio_button_unchecked', 'text-[18px]')}${S.isDone(t) ? 'Выполнено' : 'Отметить выполненной'}</button>
        <button class="btn-ghost !h-8" data-act="focus-task" data-id="${t.id}">${ic('timer', 'text-[18px]')}Фокус</button>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <label><span class="lbl">Статус</span><select class="inp !py-1.5" data-change="task-field" data-id="${t.id}" data-f="status">${cols.map(c => `<option value="${c.id}" ${c.id === t.status ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label><span class="lbl">Срок</span><input type="date" class="inp !py-1.5" value="${t.due || ''}" data-change="task-field" data-id="${t.id}" data-f="due"></label>
        <label><span class="lbl">Проект</span><select class="inp !py-1.5" data-change="task-field" data-id="${t.id}" data-f="projectId">${projectOptions(t.projectId)}</select></label>
        <label><span class="lbl">Приоритет</span><select class="inp !py-1.5" data-change="task-field" data-id="${t.id}" data-f="priority">${['Обычный', 'Низкий', 'Средний', 'Высокий'].map((n, i) => `<option value="${i}" ${+t.priority === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label><span class="lbl">Оценка, мин</span><input type="number" min="0" step="5" class="inp !py-1.5" value="${t.estimate || ''}" data-change="task-field" data-id="${t.id}" data-f="estimate"></label>
        <label><span class="lbl">Цель</span><select class="inp !py-1.5" data-change="task-field" data-id="${t.id}" data-f="goalId"><option value="">—</option>${goals.map(g => `<option value="${g.id}" ${g.id === t.goalId ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></label>
      </div>
      <div><span class="lbl">В календаре</span>
        ${t.scheduled ? `<div class="flex items-center gap-2"><span class="pill t-sky !py-1">${ic('event', 'text-[14px]')}${fmtDay(t.scheduled.date)}, ${t.scheduled.start} · ${fmtDur(t.scheduled.duration || 30)}</span><button class="text-label text-muted hover:text-danger" data-act="task-unschedule" data-id="${t.id}">убрать</button></div>`
      : `<div class="flex gap-2"><input type="date" class="inp !py-1.5" value="${t.due || today()}" data-sched-date><input type="time" class="inp !py-1.5" value="10:00" data-sched-time><button class="btn-ghost !h-9 !rounded-md" data-act="task-schedule" data-id="${t.id}">Запланировать</button></div>`}</div>
      <div><span class="lbl">Теги</span><div class="flex flex-wrap gap-1.5 items-center">${(t.tags || []).map((x, i) => `<span class="pill t-gray">${esc(x)}<button class="hover:text-danger" data-act="tag-del" data-id="${t.id}" data-i="${i}">${ic('close', 'text-[12px]')}</button></span>`).join('')}<button class="pill border border-dashed border-line text-muted hover:text-ink" data-act="tag-add" data-id="${t.id}">+ Тег</button></div></div>
      ${voiceNotePlayer(t)}
      <div><span class="lbl">Описание</span><textarea rows="4" class="inp" placeholder="Подробности, ссылки, мысли…" data-input="task-desc" data-id="${t.id}">${esc(t.description || '')}</textarea></div>
      <div>
        <div class="flex items-center justify-between mb-2"><span class="text-title">Подзадачи</span><span class="text-label text-muted font-mono">${sub.filter(s => s.done).length}/${sub.length}</span></div>
        ${sub.length ? `<div class="h-1.5 rounded-full bg-subtle mb-3 overflow-hidden"><div class="h-full bg-primary" style="width:${sub.filter(s => s.done).length / sub.length * 100}%"></div></div>` : ''}
        <div class="flex flex-col gap-1">${sub.map((s, i) => `<div class="group flex items-center gap-3 py-1">
          <span class="chk !w-[18px] !h-[18px] ${s.done ? 'on' : ''}" data-act="sub-toggle" data-id="${t.id}" data-i="${i}">${s.done ? ic('check', 'text-[12px]') : ''}</span>
          <input class="flex-1 bg-transparent border-0 p-0 text-body focus:ring-0 ${s.done ? 'line-through text-muted' : ''}" value="${esc(s.title)}" data-input="sub-title" data-id="${t.id}" data-i="${i}">
          <button class="opacity-0 group-hover:opacity-100 text-muted hover:text-danger" data-act="sub-del" data-id="${t.id}" data-i="${i}">${ic('close', 'text-[16px]')}</button></div>`).join('')}</div>
        <form class="flex items-center gap-2 mt-2" data-sub-add="${t.id}">${ic('add', 'text-muted text-[18px]')}<input class="flex-1 bg-transparent outline-none text-body placeholder:text-muted" placeholder="Добавить подзадачу" name="s" data-refocus="sub-add"></form>
      </div>
      <div class="border-t border-line pt-4"><div class="text-title mb-3">Комментарии</div>
        <div class="flex flex-col gap-3 mb-3">${(t.comments || []).map((c, i) => `<div class="group flex gap-2"><span class="w-7 h-7 rounded-full bg-lavender-t text-on-lavender-t flex items-center justify-center text-[12px] font-semibold shrink-0">${esc((S.settings().name || 'Я')[0])}</span>
          <div class="flex-1 bg-subtle rounded-md px-3 py-2 text-sm2"><div class="whitespace-pre-wrap">${esc(c.text)}</div><div class="text-[11px] text-muted mt-1 flex justify-between">${new Date(c.at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}<button class="opacity-0 group-hover:opacity-100 hover:text-danger" data-act="comment-del" data-id="${t.id}" data-i="${i}">удалить</button></div></div></div>`).join('')}</div>
        <form class="flex gap-2" data-comment-add="${t.id}"><input class="inp !py-1.5" name="c" placeholder="Написать комментарий…" data-refocus="comment-add"><button class="btn-primary !h-9">${ic('send', 'text-[18px]')}</button></form>
      </div>
      <div class="text-[11px] text-muted">Создана ${new Date(t.createdAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}${t.doneAt ? ` · выполнена ${new Date(t.doneAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}` : ''}${t.focusMin ? ` · в фокусе ${fmtDur(t.focusMin)}` : ''}</div>
    </div></aside>`;
}

export default {
  fullBleed: true,
  html() {
    const list = filtered();
    const p = ui.taskProject !== 'all' && ui.taskProject !== 'none' ? S.project(ui.taskProject) : null;
    const f = ui.taskFilter || {};
    const nf = Object.values(f).filter(Boolean).length;
    const views = [['kanban', 'Канбан'], ['list', 'Список'], ['table', 'Таблица'], ['timeline', 'Хронология']];
    const open = ui.openTask && S.get('tasks', ui.openTask);
    const sortNames = { manual: 'Вручную', due: 'По сроку', prio: 'По приоритету', created: 'Новые сверху', title: 'По алфавиту' };
    return `<div class="h-full flex relative">
      <div class="flex-1 min-w-0 flex flex-col">
        <div class="flex items-center justify-between gap-3 px-6 py-4 flex-wrap">
          <div class="flex items-center gap-3">
            <button class="btn-ghost !rounded-md !h-10" data-act="task-project">${p ? `<span class="w-2.5 h-2.5 rounded-full d-${p.color}"></span>Проект: ${esc(p.name)}` : ui.taskProject === 'none' ? `${ic('inbox', 'text-[18px]')}Входящие` : `${ic('folder_open', 'text-[18px]')}Все проекты`}${ic('expand_more', 'text-[18px]')}</button>
            <div class="seg">${views.map(([v, n]) => `<button class="${ui.taskView === v ? 'on' : ''}" data-act="task-view" data-v="${v}">${n}</button>`).join('')}</div>
            ${p ? (() => { const mm = S.all('mindmaps').find(x => x.projectId === p.id); return `<button class="btn-ghost !rounded-md" data-act="proj-mindmap" data-id="${p.id}" title="${mm ? 'Открыть майндмап проекта' : 'Создать майндмап для проекта'}">${ic('account_tree', 'text-[18px]')}${mm ? 'Майндмап' : 'Создать майндмап'}</button>`; })() : ''}
          </div>
          <div class="flex items-center gap-2">
            <button class="btn-ghost !rounded-md ${nf ? '!border-primary !text-primary' : ''}" data-act="task-filter">${ic('filter_list', 'text-[18px]')}Фильтр${nf ? ` · ${nf}` : ''}</button>
            <button class="btn-ghost !rounded-md" data-act="task-sort">${ic('swap_vert', 'text-[18px]')}${sortNames[ui.taskSort] || 'Сортировка'}</button>
            <label class="flex items-center gap-2 h-9 px-3 rounded-md border border-line bg-card text-muted">${ic('search', 'text-[18px]')}<input class="bg-transparent outline-none text-sm2 w-40 text-ink" placeholder="Найти задачу…" value="${esc(query)}" data-input="task-q"></label>
          </div>
        </div>
        <div class="flex-1 min-h-0 ${ui.taskView === 'kanban' ? '' : 'overflow-y-auto scroll-thin'}" data-keep-scroll="tasksmain">
          ${ui.taskView === 'kanban' ? kanban(list) : ui.taskView === 'list' ? listView(list) : ui.taskView === 'table' ? tableView(list) : timelineView(list)}
        </div>
      </div>
      ${open ? detail(open) : ''}
    </div>`;
  },
  mount(root) {
    bindDnD(root);
    const ta = root.querySelector('[data-input=task-title]'); if (ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }
    root.querySelectorAll('[data-sub-add]').forEach(f => f.onsubmit = e => {
      e.preventDefault(); const v = f.s.value.trim(); if (!v) return;
      f.s.dataset.rerender = '1';
      const t = S.get('tasks', f.dataset.subAdd); t.subtasks = [...(t.subtasks || []), { id: uid(), title: v, done: false }]; S.put('tasks', t);
    });
    root.querySelectorAll('[data-comment-add]').forEach(f => f.onsubmit = e => {
      e.preventDefault(); const v = f.c.value.trim(); if (!v) return;
      f.c.dataset.rerender = '1';
      const t = S.get('tasks', f.dataset.commentAdd); t.comments = [...(t.comments || []), { id: uid(), text: v, at: Date.now() }]; S.put('tasks', t);
    });
    root.querySelectorAll('.tcard').forEach(el => el.addEventListener('click', e => { if (e.target.closest('[data-act]')) return; setUI({ openTask: el.dataset.task }); }));
  },
};

function bindDnD(root) {
  let dragId = null;
  root.querySelectorAll('.tcard').forEach(el => {
    el.addEventListener('dragstart', e => { dragId = el.dataset.task; e.dataTransfer.setData('text/task', dragId); e.dataTransfer.effectAllowed = 'move'; setTimeout(() => el.classList.add('dragging', 'rotate-2'), 0); window.__drag = true; });
    el.addEventListener('dragend', () => { el.classList.remove('dragging', 'rotate-2'); window.__drag = false; root.querySelectorAll('.kdrop').forEach(d => d.classList.remove('drop-hl')); });
  });
  root.querySelectorAll('.kdrop').forEach(zone => {
    zone.addEventListener('dragover', e => {
      if (!dragId) return; e.preventDefault();
      zone.classList.add('drop-hl');
      const after = [...zone.querySelectorAll('.tcard:not(.dragging)')].find(c => { const r = c.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
      const dragged = root.querySelector(`.tcard[data-task="${dragId}"]`);
      if (dragged) after ? zone.insertBefore(dragged, after) : zone.appendChild(dragged);
    });
    zone.addEventListener('dragleave', e => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('drop-hl'); });
    zone.addEventListener('drop', e => {
      e.preventDefault(); zone.classList.remove('drop-hl');
      const t = S.get('tasks', dragId); if (!t) return;
      const col = zone.dataset.col;
      const ids = [...zone.querySelectorAll('.tcard')].map(c => c.dataset.task);
      ids.forEach((id, i) => { const x = S.get('tasks', id); if (x && x.order !== i) { x.order = i; if (id !== t.id) S.put('tasks', x, true); } });
      if (t.status !== col) {
        if (col === 'done') { t.prevStatus = t.status; t.doneAt = Date.now(); } else t.doneAt = null;
        t.status = col;
      }
      if (ui.taskSort !== 'manual') ui.taskSort = 'manual';
      window.__drag = false;
      S.put('tasks', t);
      dragId = null;
    });
  });
}

// ---------- actions ----------
act('task-open', (el) => setUI({ openTask: el.dataset.id }));
act('task-close', () => setUI({ openTask: null }));
act('task-view', (el) => setUI({ taskView: el.dataset.v }));
act('task-q', (el) => { query = el.value; clearTimeout(window.__tq); window.__tq = setTimeout(() => { el.dataset.rerender = '1'; S.emit(); setTimeout(() => { const i = document.querySelector('[data-input=task-q]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); delete i.dataset.rerender; } }, 20); }, 250); });
act('task-project', (el) => menu(el, [
  { icon: 'folder_open', label: 'Все проекты', check: ui.taskProject === 'all', onClick: () => setUI({ taskProject: 'all' }) },
  ...S.projects().map(p => ({ dot: p.color, label: p.name, check: ui.taskProject === p.id, onClick: () => setUI({ taskProject: p.id }) })),
  { icon: 'inbox', label: 'Входящие (без проекта)', check: ui.taskProject === 'none', onClick: () => setUI({ taskProject: 'none' }) },
]));
act('task-filter', (el) => {
  const f = ui.taskFilter || {};
  const tags = [...new Set(S.tasks().flatMap(t => t.tags || []))].slice(0, 12);
  const tog = (k, v = true) => { const nf = { ...f }; nf[k] = nf[k] === v ? false : v; setUI({ taskFilter: nf }); };
  menu(el, [
    { label: 'Важные (средний и высокий)', icon: 'flag', check: f.prio, onClick: () => tog('prio') },
    { label: 'Просроченные', icon: 'warning', check: f.late, onClick: () => tog('late') },
    { label: 'Срок в ближайшие 7 дней', icon: 'date_range', check: f.week, onClick: () => tog('week') },
    { label: 'Скрыть выполненные', icon: 'visibility_off', check: f.hideDone, onClick: () => tog('hideDone') },
    ...(tags.length ? ['-', { header: 'Тег' }, ...tags.map(x => ({ label: x, icon: 'sell', check: f.tag === x, onClick: () => tog('tag', x) }))] : []),
    '-', { label: 'Сбросить фильтры', icon: 'restart_alt', onClick: () => setUI({ taskFilter: {} }) },
  ], { align: 'right' });
});
act('task-sort', (el) => menu(el, [['manual', 'Вручную'], ['due', 'По сроку'], ['prio', 'По приоритету'], ['created', 'Новые сверху'], ['title', 'По алфавиту']].map(([v, n]) => ({ label: n, check: ui.taskSort === v, onClick: () => setUI({ taskSort: v }) })), { align: 'right' }));
act('task-field', (el) => {
  const t = S.get('tasks', el.dataset.id); const f = el.dataset.f;
  let v = el.value;
  if (f === 'priority' || f === 'estimate') v = v === '' ? null : +v;
  if (f === 'due' || f === 'goalId') v = v || null;
  if (f === 'status') { if (v === 'done' && t.status !== 'done') { t.prevStatus = t.status; t.doneAt = Date.now(); } if (v !== 'done') t.doneAt = null; }
  t[f] = v; S.put('tasks', t);
});
act('task-title', (el) => { const t = S.get('tasks', el.dataset.id); t.title = el.value; S.put('tasks', t, true); });
act('task-desc', (el) => { const t = S.get('tasks', el.dataset.id); t.description = el.value; S.put('tasks', t, true); });
act('sub-toggle', (el) => { const t = S.get('tasks', el.dataset.id); const s = t.subtasks[+el.dataset.i]; s.done = !s.done; S.put('tasks', t); });
act('sub-title', (el) => { const t = S.get('tasks', el.dataset.id); t.subtasks[+el.dataset.i].title = el.value; S.put('tasks', t, true); });
act('sub-del', (el) => { const t = S.get('tasks', el.dataset.id); t.subtasks.splice(+el.dataset.i, 1); S.put('tasks', t); });
act('comment-del', (el) => { const t = S.get('tasks', el.dataset.id); t.comments.splice(+el.dataset.i, 1); S.put('tasks', t); });
act('tag-del', (el) => { const t = S.get('tasks', el.dataset.id); t.tags.splice(+el.dataset.i, 1); S.put('tasks', t); });
act('tag-add', async (el) => { const v = await promptBox('Новый тег', '', 'Например: Telegram'); if (v) { const t = S.get('tasks', el.dataset.id); t.tags = [...(t.tags || []), v]; S.put('tasks', t); } });
act('task-schedule', (el) => {
  const t = S.get('tasks', el.dataset.id);
  const d = document.querySelector('[data-sched-date]').value, tm = document.querySelector('[data-sched-time]').value;
  if (!d || !tm) return;
  t.scheduled = { date: d, start: tm, duration: t.estimate || 30 }; S.put('tasks', t); toast('Задача добавлена в календарь');
});
act('task-unschedule', (el) => { const t = S.get('tasks', el.dataset.id); t.scheduled = null; S.put('tasks', t); });
act('task-more', (el) => {
  const t = S.get('tasks', el.dataset.id);
  menu(el, [
    { icon: 'edit', label: 'Открыть в окне', onClick: () => taskModal({ id: t.id }) },
    { icon: 'content_copy', label: 'Дублировать', onClick: () => { const c = JSON.parse(JSON.stringify(t)); delete c.id; c.title += ' (копия)'; c.createdAt = 0; S.put('tasks', c); } },
    { icon: 'today', label: 'Срок — сегодня', onClick: () => { t.due = today(); S.put('tasks', t); } },
    { icon: 'event_upcoming', label: 'Перенести на завтра', onClick: () => { t.due = addDays(today(), 1); S.put('tasks', t); } },
    { icon: 'image', label: t.cover ? 'Убрать обложку' : 'Добавить обложку (ссылка)', onClick: async () => { if (t.cover) { t.cover = null; S.put('tasks', t); } else { const u = await promptBox('Ссылка на картинку', '', 'https://…'); if (u) { t.cover = u; S.put('tasks', t); } } } },
    '-', { icon: 'delete', label: 'Удалить', danger: true, onClick: () => deleteTask(t.id) },
  ], { align: 'right' });
});
act('col-add', (el) => taskModal({ status: el.dataset.col }));
act('col-new', async () => {
  const n = await promptBox('Название колонки', '', 'Например: На проверке'); if (!n) return;
  const s = S.settings(); s.columns.splice(s.columns.length - 1, 0, { id: 'c' + uid(), name: n, color: COLORS[s.columns.length % COLORS.length] }); S.put('settings', s);
});
act('col-menu', (el) => {
  const s = S.settings(), c = s.columns.find(x => x.id === el.dataset.id);
  const core = ['idea', 'planned', 'doing', 'done'].includes(c.id);
  menu(el, [
    { icon: 'edit', label: 'Переименовать', onClick: async () => { const n = await promptBox('Название колонки', c.name); if (n) { c.name = n; S.put('settings', s); } } },
    { header: 'Цвет' }, ...COLORS.map(col => ({ dot: col, label: { lavender: 'Лаванда', peach: 'Персик', sky: 'Небо', sand: 'Песок', sage: 'Шалфей' }[col], check: c.color === col, onClick: () => { c.color = col; S.put('settings', s); } })),
    ...(core ? [] : ['-', { icon: 'delete', label: 'Удалить колонку', danger: true, onClick: async () => { if (await confirmBox(`Удалить колонку «${c.name}»? Карточки переедут в «В планах».`)) { S.tasks().filter(t => t.status === c.id).forEach(t => { t.status = 'planned'; S.put('tasks', t, true); }); s.columns = s.columns.filter(x => x.id !== c.id); S.put('settings', s); } } }]),
  ]);
});

act('proj-mindmap', (el) => {
  const p = S.project(el.dataset.id);
  let mm = S.all('mindmaps').find(x => x.projectId === p.id);
  if (!mm) mm = S.put('mindmaps', { title: p.name, projectId: p.id, nodes: [{ id: 'root', parent: null, text: p.name, x: 0, y: 0, color: 'root' }, ...S.tasks().filter(t => t.projectId === p.id && !S.isDone(t)).slice(0, 12).map((t, i, a) => { const ang = i / a.length * Math.PI * 2; return { id: uid(), parent: 'root', text: t.title, x: Math.round(Math.cos(ang) * 340), y: Math.round(Math.sin(ang) * 210), taskId: t.id, check: true, color: p.color }; })], order: Date.now() });
  setUI({ mindmap: mm.id }); navigate('mindmap');
});


// ---------- right-click menu (any element with data-ctx="taskId", on any screen) ----------
export function taskContextMenu(t, x, y) {
  const set = (ch) => { Object.assign(t, ch); S.put('tasks', t); };
  const cols = S.settings().columns;
  const prios = [[3, 'Высокая'], [2, 'Средняя'], [1, 'Низкая'], [0, 'Обычная']];
  return menu(null, [
    { header: t.title.length > 40 ? t.title.slice(0, 40) + '…' : t.title },
    { icon: 'edit', label: 'Открыть и редактировать', onClick: () => { if (location.hash.includes('tasks')) setUI({ openTask: t.id }); else taskModal({ id: t.id }); } },
    { icon: S.isDone(t) ? 'undo' : 'task_alt', label: S.isDone(t) ? 'Вернуть в работу' : 'Отметить выполненной', onClick: () => S.toggleTask(t.id) },
    { icon: 'delete', label: 'Удалить задачу', danger: true, onClick: () => deleteTask(t.id) },
    '-', { header: 'Важность' },
    ...prios.map(([v, n]) => ({ icon: 'flag', label: n, check: (+t.priority || 0) === v, onClick: () => set({ priority: v }) })),
    '-', { header: 'Срок' },
    { icon: 'today', label: 'Сегодня', check: t.due === today(), onClick: () => set({ due: today() }) },
    { icon: 'event_upcoming', label: 'Завтра', check: t.due === addDays(today(), 1), onClick: () => set({ due: addDays(today(), 1) }) },
    { icon: 'date_range', label: 'Через неделю', onClick: () => set({ due: addDays(today(), 7) }) },
    ...(t.due ? [{ icon: 'event_busy', label: 'Убрать срок', onClick: () => set({ due: null }) }] : []),
    '-', { header: 'Статус' },
    ...cols.map(c => ({ dot: c.color, label: c.name, check: t.status === c.id, onClick: () => { if (c.id === 'done' && t.status !== 'done') { t.prevStatus = t.status; t.doneAt = Date.now(); } else if (c.id !== 'done') t.doneAt = null; set({ status: c.id }); } })),
    '-',
    { icon: 'timer', label: 'Фокус на задаче', onClick: () => { timer.setTask(t.id); timer.setMode('focus'); timer.start(); navigate('focus'); } },
    { icon: 'folder', label: 'Перенести в проект…', onClick: () => menu(null, [{ header: 'Проект' }, { icon: 'inbox', label: 'Без проекта', check: !t.projectId, onClick: () => set({ projectId: '' }) }, ...S.projects().map(p => ({ dot: p.color, label: p.name, check: t.projectId === p.id, onClick: () => set({ projectId: p.id }) }))], { x, y }) },
    { icon: 'content_copy', label: 'Дублировать', onClick: () => { const c = JSON.parse(JSON.stringify(t)); delete c.id; c.title += ' (копия)'; c.createdAt = 0; S.put('tasks', c); } },
  ], { x, y });
}
document.addEventListener('contextmenu', (e) => {
  const el = e.target.closest('[data-ctx]'); if (!el || e.target.closest('input, textarea, select')) return;
  const t = S.get('tasks', el.dataset.ctx); if (!t) return;
  e.preventDefault();
  taskContextMenu(t, e.clientX, e.clientY);
});

// ---------- trash: appears bottom-right while a task is being dragged ----------
let trashEl = null, trashId = null;
function showTrash() {
  if (trashEl) return;
  trashEl = document.createElement('div');
  trashEl.className = 'trash-zone fixed right-6 bottom-6 z-[70] w-[84px] h-[84px] rounded-full flex flex-col items-center justify-center gap-0.5 bg-card border-2 border-dashed border-danger/60 text-danger shadow-pop fade-in';
  trashEl.innerHTML = ic('delete', 'text-[30px]') + '<span class="text-[11px] font-semibold">Удалить</span>';
  trashEl.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; trashEl.classList.add('on'); });
  trashEl.addEventListener('dragleave', () => trashEl.classList.remove('on'));
  trashEl.addEventListener('drop', (e) => {
    e.preventDefault(); e.stopPropagation();
    const id = trashId || e.dataTransfer.getData('text/task');
    hideTrash(); window.__drag = false;
    if (id && S.get('tasks', id)) deleteTask(id);
  });
  document.body.appendChild(trashEl);
}
function hideTrash() { trashEl?.remove(); trashEl = null; }
document.addEventListener('dragstart', (e) => {
  const el = e.target.closest?.('[data-ctx]'); if (!el) return;
  trashId = el.dataset.ctx;
  try { if (!e.dataTransfer.getData('text/task')) e.dataTransfer.setData('text/task', trashId); } catch (er) { }
  e.dataTransfer.effectAllowed = 'move';
  window.__drag = true;
  showTrash();
});
document.addEventListener('dragend', () => { trashId = null; hideTrash(); if (window.__drag) { window.__drag = false; S.emit(); } });
