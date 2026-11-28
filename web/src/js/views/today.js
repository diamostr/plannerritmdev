import * as S from '../store.js';
import { esc, today, toMin, nowMin, toHM, greeting, QUOTES, MOODS, ring, plural, addDays, MONTHS_N, WD, parseD, dkey, weekStart, COLOR_HEX } from '../util.js';
import { act, ic, ui, setUI, projPill, prioFlag, taskModal, eventModal, menu, navigate, toast } from '../ui.js';
import * as timer from '../timer.js';
import { weatherCard, locationModal, loadWeather } from '../weather.js';
import { missedDays } from '../reminders.js';
import { face, missMood, missText, moodFace, isKawaii, bunny } from '../mascot.js';

let miniMonth = null;

function scheduleCard(k) {
  const s = S.settings();
  const items = S.itemsForDay(k).filter(i => !i.allDay);
  const allDay = S.itemsForDay(k).filter(i => i.allDay);
  const startH = Math.min(s.dayStart ?? 8, ...items.map(i => Math.floor(toMin(i.start) / 60)));
  const endH = Math.max(Math.min(s.dayEnd ?? 20, 20), ...items.map(i => Math.ceil(toMin(i.end) / 60)));
  const now = nowMin();
  const rows = [];
  let nowPlaced = now < startH * 60;
  for (const it of items) {
    if (!nowPlaced && toMin(it.start) > now) { rows.push(`<div class="flex items-center gap-3 py-1"><span class="w-12 text-[12px] font-mono text-now">${toHM(now)}</span><div class="flex-1 relative h-px bg-now"><span class="absolute -left-1 -top-[3px] w-[7px] h-[7px] rounded-full bg-now"></span></div></div>`); nowPlaced = true; }
    const past = toMin(it.end) < now;
    rows.push(`<div class="flex gap-3 py-1 ${past ? 'opacity-60' : ''}"><span class="w-12 text-[12px] font-mono text-muted pt-2">${it.start}</span>
      <div class="flex-1 rounded border-l-[3px] b-${it.color} t-${it.color} px-3 py-2 cursor-pointer hover:brightness-[.98]" data-act="${it.kind === 'event' ? 'open-event' : 'open-task-modal'}" data-id="${it.id}">
        <div class="flex items-center justify-between gap-2"><span class="text-title truncate ${it.done ? 'line-through opacity-70' : ''}">${esc(it.title)}</span>${it.online ? ic('videocam', 'text-[18px]') : it.kind === 'task' ? ic('task_alt', 'text-[16px] opacity-60') : ''}</div>
        <div class="text-label opacity-80">${it.start} – ${it.end}${it.projectId && S.project(it.projectId) ? ' · ' + esc(S.project(it.projectId).name) : ''}</div></div></div>`);
  }
  if (!nowPlaced && items.length) rows.push(`<div class="flex items-center gap-3 py-1"><span class="w-12 text-[12px] font-mono text-now">${toHM(now)}</span><div class="flex-1 h-px bg-now"></div></div>`);
  return `<div class="card p-6 flex flex-col min-h-[420px]">
    <div class="flex items-center justify-between mb-4"><h3 class="h-title">Расписание</h3>
      <div class="flex items-center gap-1"><button class="icon-btn !w-8 !h-8" data-act="today-add-event" title="Добавить событие">${ic('add', 'text-[18px]')}</button><a href="#/calendar" class="icon-btn !w-8 !h-8" title="Открыть календарь">${ic('open_in_new', 'text-[18px]')}</a></div></div>
    ${allDay.map(a => `<div class="pill t-${a.color} mb-2 self-start cursor-pointer" data-act="open-event" data-id="${a.id}">${ic('event', 'text-[14px]')}${esc(a.title)}</div>`).join('')}
    <div class="flex-1 overflow-y-auto scroll-thin -mr-2 pr-2" data-keep-scroll="sched">
      ${items.length ? rows.join('') : `<div class="h-full flex flex-col items-center justify-center text-center text-muted gap-2 py-10">${ic('event_available', 'text-[36px] text-sage')}<div>День свободен</div><button class="btn-text" data-act="today-add-event">${ic('add', 'text-[18px]')}Добавить событие</button></div>`}
    </div></div>`;
}

function tasksCard(k) {
  const list = S.tasksForDay(k).sort((a, b) => (S.isDone(a) - S.isDone(b)) || (b.priority - a.priority) || ((a.due || '') > (b.due || '') ? 1 : -1));
  const done = list.filter(S.isDone).length;
  return `<div class="card p-6 flex flex-col min-h-[420px]">
    <div class="flex items-center justify-between mb-3"><h3 class="h-title">Задачи на сегодня</h3><span class="text-label text-muted">${done} из ${list.length} выполнено</span></div>
    <div class="h-2 rounded-full bg-subtle overflow-hidden mb-4"><div class="h-full bg-primary rounded-full transition-all" style="width:${list.length ? done / list.length * 100 : 0}%"></div></div>
    <div class="flex-1 flex flex-col gap-0.5 overflow-y-auto scroll-thin -mr-2 pr-2" data-keep-scroll="tasks">
      ${list.map(t => {
        const late = t.due && t.due < today() && !S.isDone(t);
        const sub = (t.subtasks || []).length ? `${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}` : '';
        return `<div class="group flex items-center gap-3 py-2 px-1 rounded hover:bg-subtle/60">
        <span class="chk ${S.isDone(t) ? 'on' : ''}" data-act="toggle-task" data-id="${t.id}">${S.isDone(t) ? ic('check', 'text-[14px]') : ''}</span>
        <span class="flex-1 min-w-0 cursor-pointer" data-act="open-task" data-id="${t.id}"><span class="block truncate ${S.isDone(t) ? 'line-through text-muted' : ''}">${esc(t.title)}</span>
          ${late || sub || t.scheduled ? `<span class="text-label ${late ? 'text-danger' : 'text-muted'}">${late ? 'просрочено · ' : ''}${t.scheduled ? 'в ' + t.scheduled.start + ' ' : ''}${sub ? '☑ ' + sub : ''}</span>` : ''}</span>
        <button class="hidden group-hover:inline-flex text-muted hover:text-primary" data-act="focus-task" data-id="${t.id}" title="Фокус на этой задаче">${ic('timer', 'text-[18px]')}</button>
        ${projPill(t.projectId)}${prioFlag(t.priority)}</div>`;
      }).join('') || `<div class="text-muted text-center py-10">На сегодня задач нет. Добавьте первую ✨</div>`}
    </div>
    <form class="flex items-center gap-2 border-t border-line pt-3 mt-2" data-today-add>
      ${ic('add', 'text-muted text-[20px]')}<input class="flex-1 bg-transparent outline-none text-body placeholder:text-muted" placeholder="Добавить задачу на сегодня" name="t" data-refocus="today-add"></form></div>`;
}

function top3Card(k) {
  const d = S.dayDoc(k);
  const ids = (d.top3 || []).filter(id => S.get('tasks', id));
  return `<div class="card p-6 flex flex-col">
    <div class="flex items-center justify-between mb-3"><h3 class="h-title">Главные 3</h3>${ids.length < 3 ? `<button class="icon-btn !w-8 !h-8" data-act="top3-pick" title="Выбрать задачу">${ic('add', 'text-[18px]')}</button>` : ''}</div>
    <div class="flex flex-col gap-2">
      ${[0, 1, 2].map(i => {
        const t = S.get('tasks', ids[i]);
        if (!t) return `<button class="flex items-center gap-3 text-left text-muted hover:text-ink py-1" data-act="top3-pick">${`<span class="text-[24px] font-semibold text-line w-5">${i + 1}</span>`}<span class="text-sm2">Выбрать главное…</span></button>`;
        return `<div class="group flex items-center gap-3 py-1"><span class="text-[24px] font-semibold ${S.isDone(t) ? 'text-sage' : 'text-primary'} w-5">${i + 1}</span>
          <span class="flex-1 cursor-pointer ${S.isDone(t) ? 'line-through text-muted' : ''}" data-act="toggle-task" data-id="${t.id}" title="Отметить выполненной">${esc(t.title)}</span>
          <button class="hidden group-hover:inline-flex text-muted hover:text-ink" data-act="top3-remove" data-id="${t.id}">${ic('close', 'text-[16px]')}</button></div>`;
      }).join('')}
    </div></div>`;
}

function focusCard() {
  const T = timer.T, tot = timer.total(), l = timer.left();
  const task = T.taskId && S.get('tasks', T.taskId);
  const r = 22, c = 2 * Math.PI * r;
  return `<div class="card p-5 flex items-center gap-4">
    <a href="#/focus" class="relative w-[56px] h-[56px] shrink-0"><svg width="56" height="56"><circle cx="28" cy="28" r="${r}" fill="none" stroke="rgb(var(--line))" stroke-width="4"/>
      <circle data-timer-ring cx="28" cy="28" r="${r}" fill="none" stroke="#7C9A82" stroke-width="4" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (l / tot)}" transform="rotate(-90 28 28)"/></svg>
      <span class="absolute inset-0 flex items-center justify-center text-[11px] font-mono" data-timer>${timer.fmt(l)}</span></a>
    <div class="flex-1 min-w-0"><div class="text-title">Фокус</div><div class="text-label text-muted truncate">${task ? esc(task.title) : T.mode === 'focus' ? 'Помодоро' : 'Перерыв'}</div></div>
    <button class="w-11 h-11 rounded-full bg-primary text-on-primary flex items-center justify-center hover:brightness-110" data-act="timer-toggle">${ic(T.running ? 'pause' : 'play_arrow', 'text-[24px]', true)}</button></div>`;
}

function habitsCard(k) {
  const hs = S.habits();
  const doneN = hs.filter(h => S.habitDone(h, k)).length;
  return `<div class="card p-6">
    <div class="flex items-center justify-between mb-4"><h3 class="h-title">Привычки дня</h3><a href="#/habits" class="text-label text-muted hover:text-ink">${doneN} из ${hs.length}</a></div>
    <div class="grid grid-cols-2 gap-3">
      ${hs.map(h => {
        const v = S.habitVal(h, k), tg = h.target || 1, done = v >= tg;
        return `<button class="flex items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors ${done ? 't-sage' : 'bg-subtle hover:brightness-[.98]'}" data-act="habit-inc" data-id="${h.id}" title="${tg > 1 ? 'Клик: +1, правый клик: −1' : 'Отметить'}" oncontextmenu="event.preventDefault();window.__habitDec&&window.__habitDec('${h.id}')">
          ${done ? `<span class="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center">${ic('check', 'text-[16px]')}</span>` : (() => { const md = missedDays(h); return md >= 1 && !v ? `<span title="${esc(missText(h.name, md))}">${face(missMood(md), 26)}</span>` : ring(v / tg, 24, 3, COLOR_HEX[h.color] || '#7C9A82'); })()}
          <span class="text-title truncate flex-1">${esc(h.name)}</span>${tg > 1 ? `<span class="text-label font-mono opacity-70">${v}/${tg}</span>` : ''}</button>`;
      }).join('') || `<a href="#/habits" class="text-muted">Добавьте первую привычку →</a>`}
    </div></div>`;
}

function gratitudeCard(k) {
  const j = S.journalDoc(k);
  const g = j.gratitude || S.dayDoc(k).gratitude || ['', '', ''];
  return `<div class="card p-6">
    <div class="flex items-center justify-between mb-3"><h3 class="h-title">Благодарность дня</h3>${ic('favorite', 'text-peach text-[20px]')}</div>
    ${[0, 1, 2].map(i => `<input class="w-full bg-transparent border-0 border-b border-line py-2.5 px-0 text-body placeholder:text-muted/70 focus:outline-none focus:border-primary" value="${esc(g[i] || '')}" placeholder="${['За что я благодарна сегодня…', 'Ещё одна тёплая мысль…', 'И ещё одна…'][i]}" data-input="gratitude" data-i="${i}">`).join('')}
  </div>`;
}

function miniCal(k) {
  const m = miniMonth || k.slice(0, 7);
  const [y, mo] = m.split('-').map(Number);
  const first = new Date(y, mo - 1, 1);
  const start = dkey(new Date(y, mo - 1, 1 - ((first.getDay() + 6) % 7)));
  const busy = new Set([...S.all('events').map(e => e.date), ...S.tasks().filter(t => t.due && !S.isDone(t)).map(t => t.due)]);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i), D = parseD(d), inM = D.getMonth() === mo - 1;
    if (i >= 35 && !inM) break;
    cells += `<button class="relative h-8 rounded-full text-[13px] ${d === k ? 'bg-primary text-on-primary font-semibold' : inM ? 'hover:bg-subtle' : 'text-muted/50 hover:bg-subtle'}" data-act="goto-day" data-d="${d}">${D.getDate()}${busy.has(d) && d !== k ? '<span class="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-lavender"></span>' : ''}</button>`;
  }
  return `<div class="card p-5"><div class="flex items-center justify-between mb-2"><span class="text-title">${MONTHS_N[mo - 1]} ${y}</span>
    <div class="flex"><button class="icon-btn !w-7 !h-7" data-act="mini-month" data-d="-1">${ic('chevron_left', 'text-[18px]')}</button><button class="icon-btn !w-7 !h-7" data-act="mini-month" data-d="1">${ic('chevron_right', 'text-[18px]')}</button></div></div>
    <div class="grid grid-cols-7 text-center text-label text-muted mb-1">${WD.map(w => `<span>${w}</span>`).join('')}</div>
    <div class="grid grid-cols-7 gap-y-0.5 text-center">${cells}</div></div>`;
}

function weekFocusCard() {
  const prev = S.get('reviews', addDays(weekStart(), -7));
  const cur = S.get('reviews', weekStart());
  const pr = ((prev?.nextPriorities || []).filter(Boolean).length ? prev.nextPriorities : (new Date().getDay() % 6 === 0 || new Date().getDay() === 5) && cur ? cur.nextPriorities || [] : []).filter(Boolean);
  if (!pr.length) return '';
  return `<div class="card p-5 border-l-4 !border-l-sage"><div class="flex items-center justify-between mb-2"><span class="text-title">Фокус недели</span><a href="#/review" class="text-label text-muted hover:text-ink">Обзор</a></div>
    ${pr.map((p, i) => `<div class="flex gap-2 text-sm2 py-0.5"><span class="text-primary font-semibold">${i + 1}.</span>${esc(p)}</div>`).join('')}</div>`;
}

export default {
  html() {
    const k = today(), s = S.settings();
    const tasksN = S.tasksForDay(k).filter(t => !S.isDone(t)).length;
    const evN = S.itemsForDay(k).filter(i => i.kind === 'event' && !i.allDay && toMin(i.end) > nowMin()).length;
    const j = S.journalDoc(k);
    const quote = QUOTES[parseD(k).getDate() % QUOTES.length];
    return `<div class="p-6 max-w-[1500px] mx-auto grid grid-cols-12 gap-6 fade-in">
      <div class="col-span-12 @6xl:col-span-8 card p-7 flex flex-col justify-between gap-5 overflow-hidden relative min-h-[220px]">
        <div class="relative z-10 max-w-full @3xl:max-w-[70%]">
          <h2 class="text-[28px] leading-[36px] font-semibold tracking-tight mb-1">${isKawaii() ? `Хэлоу, ${esc(s.name || '')}! ${ic('pets', '!text-[26px] text-primary align-[-2px]', true)}` : `${greeting()}, ${esc(s.name || '')} ${new Date().getHours() < 18 ? '☀️' : '🌙'}`}</h2>
          <p class="text-body mb-3">У тебя ${tasksN} ${plural(tasksN, 'задача', 'задачи', 'задач')} и ${evN} ${plural(evN, 'встреча', 'встречи', 'встреч')} ${new Date().getHours() < 12 ? 'сегодня' : 'впереди'}</p>
          <p class="text-sm2 italic text-muted">«${quote}»</p>
        </div>
        <div class="relative z-10 flex items-center gap-4 flex-wrap"><span class="text-title">Как ты себя чувствуешь?</span>
          <div class="flex gap-2">${MOODS.map(m => `<button class="w-11 h-11 rounded-full text-[22px] flex items-center justify-center transition ${j.mood === m.v ? 'bg-primary-c ring-2 ring-primary' : 'bg-subtle hover:scale-105'}" title="${m.t}" data-act="today-mood" data-v="${m.v}">${isKawaii() ? moodFace(m.v, 34) : m.e}</button>`).join('')}</div></div>
        <div class="absolute right-0 top-0 bottom-0 w-[45%] pointer-events-none dark:hidden">
          <div class="absolute right-[-60px] top-[-40px] w-[300px] h-[300px] rounded-full" style="background:radial-gradient(circle at 40% 40%, #FFEFD7, #FFEDE7 45%, transparent 70%)"></div>
          <div class="absolute right-[90px] bottom-[-80px] w-[240px] h-[240px] rounded-full" style="background:radial-gradient(circle, #D9F9DDcc, transparent 70%)"></div>
          <div class="absolute right-[40px] top-[40px] w-[90px] h-[90px] rounded-full" style="background:radial-gradient(circle, #E8B4A0, #E8B4A000 70%)"></div>
        </div>
      </div>
      <div class="col-span-12 @6xl:col-span-4">${weatherCard()}</div>
      <div class="col-span-12 @3xl:col-span-6 @6xl:col-span-4">${scheduleCard(k)}</div>
      <div class="col-span-12 @3xl:col-span-6 @6xl:col-span-5">${tasksCard(k)}</div>
      <div class="col-span-12 @6xl:col-span-3 flex flex-col gap-6">${top3Card(k)}${focusCard()}${weekFocusCard()}</div>
      <div class="col-span-12 @3xl:col-span-6 @6xl:col-span-5">${habitsCard(k)}</div>
      <div class="col-span-12 @3xl:col-span-6 @6xl:col-span-4">${gratitudeCard(k)}</div>
      <div class="col-span-12 @3xl:col-span-6 @6xl:col-span-3">${miniCal(k)}</div>
    </div>`;
  },
  mount(root) {
    const f = root.querySelector('[data-today-add]');
    if (f) f.onsubmit = (e) => {
      e.preventDefault();
      const v = f.t.value.trim(); if (!v) return;
      f.t.dataset.rerender = '1';
      S.put('tasks', { title: v, status: 'planned', due: today(), priority: 0, projectId: '', tags: [], subtasks: [], comments: [], order: Date.now() });
    };
  },
};

// ---------- actions ----------
act('toggle-task', (el) => S.toggleTask(el.dataset.id));
act('open-task', (el) => { setUI({ openTask: el.dataset.id }); navigate('tasks'); });
act('open-task-modal', (el) => taskModal({ id: el.dataset.id }));
act('open-event', (el) => eventModal({ id: el.dataset.id }));
act('today-add-event', () => eventModal({ date: today(), start: toHM(Math.ceil((nowMin() + 1) / 30) * 30), end: toHM(Math.ceil((nowMin() + 1) / 30) * 30 + 60) }));
act('focus-task', (el) => { timer.setTask(el.dataset.id); timer.setMode('focus'); timer.start(); toast('Фокус запущен'); });
act('timer-toggle', () => timer.toggle());
act('goto-day', (el) => { setUI({ calDate: el.dataset.d, calView: 'day' }); navigate('calendar'); });
act('mini-month', (el) => { const m = miniMonth || today().slice(0, 7); const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + +el.dataset.d, 1); miniMonth = dkey(d).slice(0, 7); S.emit(); });
act('today-mood', (el) => {
  const k = today(), j = S.journalDoc(k);
  j.mood = +el.dataset.v; S.put('journal', j);
  toast('Настроение записано в дневник');
});
act('weather-loc', () => locationModal());
act('weather-retry', () => loadWeather(true));
act('habit-inc', (el) => {
  const h = S.get('habits', el.dataset.id), k = today();
  h.log = h.log || {};
  const tg = h.target || 1, v = h.log[k] || 0;
  h.log[k] = tg > 1 ? (v >= tg ? 0 : v + 1) : (v >= 1 ? 0 : 1);
  if (h.log[k] > v) h.lastTick = Date.now();
  if (!h.log[k]) delete h.log[k];
  S.put('habits', h);
});
window.__habitDec = (id) => { const h = S.get('habits', id), k = today(); if (!h.log?.[k]) return; h.log[k]--; if (!h.log[k]) delete h.log[k]; S.put('habits', h); };
act('top3-pick', (el) => {
  const k = today(), d = S.dayDoc(k);
  const cand = S.tasks().filter(t => !S.isDone(t) && !(d.top3 || []).includes(t.id)).sort((a, b) => (S.tasksForDay(k).includes(b) - S.tasksForDay(k).includes(a)) || b.priority - a.priority).slice(0, 12);
  menu(el, [{ header: 'Выберите главную задачу' }, ...cand.map(t => ({ label: t.title, dot: S.projColor(t.projectId), onClick: () => { d.top3 = [...(d.top3 || []).filter(id => S.get('tasks', id)), t.id].slice(0, 3); S.put('days', d); } })), ...(cand.length ? [] : [{ html: '<span class="text-muted">Нет открытых задач</span>' }])]);
});
act('top3-remove', (el) => { const d = S.dayDoc(today()); d.top3 = (d.top3 || []).filter(x => x !== el.dataset.id); S.put('days', d); });
act('gratitude', (el) => {
  const k = today(), j = S.journalDoc(k);
  j.gratitude = j.gratitude || ['', '', ''];
  j.gratitude[+el.dataset.i] = el.value;
  S.put('journal', j, true);
});
