import * as S from '../store.js';
import { esc, today, toMin, nowMin, toHM, greeting, QUOTES, MOODS, MONTHS_S, ring, plural, addDays, MONTHS_N, WD, parseD, dkey, weekStart, COLOR_HEX } from '../util.js';
import { act, ic, ui, setUI, projPill, prioFlag, taskModal, eventModal, menu, navigate, toast } from '../ui.js';
import * as timer from '../timer.js';
import { weatherMini, locationModal, loadWeather } from '../weather.js';
import { missedDays } from '../reminders.js';
import { face, missMood, missText, moodFace, isKawaii, bunny } from '../mascot.js';
import { waterCard, mountViz, isWater } from '../viz.js';
import { ANIMATION_PHASES, animationPhase, applyAnimationPhase, taskFlowerSvg, landscapeSvg } from '../animation-theme.js';
import '../voice-note.js';
import { smartInputBar, mountSmartInput } from '../smart-input.js';
import { animationTasksForDay, animationTaskCard, treeProgress } from '../animation-cards.js';
import { atlasPhase, atlasProgress, atlasLandscape } from '../atlas-theme.js';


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
      <div class="flex-1 rounded border-l-[3px] b-${it.color} t-${it.color} px-3 py-2 cursor-pointer hover:brightness-[.98]" data-act="${it.kind === 'event' ? 'open-event' : 'open-task-modal'}" data-id="${esc(it.id)}"${it.kind==='task'?` data-ctx="${esc(it.id)}"`: ''}>
        <div class="flex items-center justify-between gap-2"><span class="text-title truncate ${it.done ? 'line-through opacity-70' : ''}">${esc(it.title)}</span>${it.online ? ic('videocam', 'text-[18px]') : it.kind === 'task' ? ic('task_alt', 'text-[16px] opacity-60') : ''}</div>
        <div class="text-label opacity-80">${it.start} – ${it.end}${it.projectId && S.project(it.projectId) ? ' · ' + esc(S.project(it.projectId).name) : ''}</div></div></div>`);
  }
  if (!nowPlaced && items.length) rows.push(`<div class="flex items-center gap-3 py-1"><span class="w-12 text-[12px] font-mono text-now">${toHM(now)}</span><div class="flex-1 h-px bg-now"></div></div>`);
  return `<div class="card p-6 flex flex-col min-h-[380px] h-full">
    <div class="flex items-center justify-between mb-4"><h3 class="h-title">Расписание</h3>
      <div class="flex items-center gap-1"><button class="icon-btn !w-8 !h-8" data-act="today-add-event" title="Добавить запись">${ic('add', 'text-[18px]')}</button><a data-go="calendar" class="icon-btn !w-8 !h-8" title="Открыть календарь">${ic('open_in_new', 'text-[18px]')}</a></div></div>
    ${allDay.map(a => `<div class="pill t-${a.color} mb-2 self-start cursor-pointer" data-act="open-event" data-id="${a.id}">${ic('event', 'text-[14px]')}${esc(a.title)}</div>`).join('')}
    <div class="flex-1 overflow-y-auto scroll-thin -mr-2 pr-2" data-keep-scroll="sched">
      ${items.length ? rows.join('') : `<div class="h-full flex flex-col items-center justify-center text-center text-muted gap-2 py-10">${ic('event_available', 'text-[36px] text-sage')}<div>День свободен</div><button class="btn-text" data-act="today-add-event">${ic('add', 'text-[18px]')}Добавить запись</button></div>`}
    </div></div>`;
}

function tasksCard(k) {
  const list = S.tasksForDay(k).sort((a, b) => (S.isDone(a) - S.isDone(b)) || (b.priority - a.priority) || ((a.due || '') > (b.due || '') ? 1 : -1));
  const done = list.filter(S.isDone).length;
  return `<div class="card p-6 flex flex-col min-h-[380px] h-full">
    <div class="flex items-center justify-between mb-3"><h3 class="h-title">Задачи на сегодня</h3><span class="text-label text-muted">${done} из ${list.length} выполнено</span></div>
    <div class="h-2 rounded-full bg-subtle overflow-hidden mb-4"><div class="h-full bg-primary rounded-full transition-all" style="width:${list.length ? done / list.length * 100 : 0}%"></div></div>
    <div class="flex-1 flex flex-col gap-0.5 overflow-y-auto scroll-thin -mr-2 pr-2" data-keep-scroll="tasks">
      ${list.map(t => {
        const late = t.due && t.due < today() && !S.isDone(t);
        const sub = (t.subtasks || []).length ? `${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}` : '';
        return `<div class="group flex items-center gap-3 py-2 px-1 rounded hover:bg-subtle/60" data-ctx="${t.id}">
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
  return `<div class="card p-4 flex items-center gap-3">
    <a data-go="focus" class="relative w-[56px] h-[56px] shrink-0"><svg width="56" height="56"><circle cx="28" cy="28" r="${r}" fill="none" stroke="rgb(var(--line))" stroke-width="4"/>
      <circle data-timer-ring cx="28" cy="28" r="${r}" fill="none" stroke="#7C9A82" stroke-width="4" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (l / tot)}" transform="rotate(-90 28 28)"/></svg>
      <span class="absolute inset-0 flex items-center justify-center text-[11px] font-mono" data-timer>${timer.fmt(l)}</span></a>
    <a data-go="focus" class="flex-1 min-w-0"><div class="text-title">${T.mode === 'focus' ? (T.running ? 'Фокус' : 'Пауза') : 'Перерыв'}</div><div class="text-label text-muted truncate">${task ? esc(task.title) : 'Без задачи'}</div></a>
    <button class="w-9 h-9 rounded-full border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle" data-act="tm-stop" title="Остановить (время сохранится)">${ic('stop', 'text-[20px]')}</button>
    <button class="w-11 h-11 rounded-full bg-primary text-on-primary flex items-center justify-center hover:brightness-110" data-act="timer-toggle">${ic(T.running ? 'pause' : 'play_arrow', 'text-[24px]', true)}</button></div>`;
}

function habitsCard(k) {
  const hs = S.habits().filter(h => !isWater(h));
  const doneN = hs.filter(h => S.habitDone(h, k)).length;
  return `<div class="card p-6">
    <div class="flex items-center justify-between mb-4"><h3 class="h-title">Привычки дня</h3><a data-go="habits" class="text-label text-muted hover:text-ink">${doneN} из ${hs.length}</a></div>
    <div class="grid grid-cols-2 gap-3">
      ${hs.map(h => {
        const v = S.habitVal(h, k), tg = h.target || 1, done = v >= tg;
        return `<button class="flex items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors ${done ? 't-sage' : 'bg-subtle hover:brightness-[.98]'}" data-act="habit-inc" data-id="${h.id}" title="${tg > 1 ? 'Клик: +1, правый клик: −1' : 'Отметить'}" oncontextmenu="event.preventDefault();window.__habitDec&&window.__habitDec('${h.id}')">
          ${done ? `<span class="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center">${ic('check', 'text-[16px]')}</span>` : (() => { const md = missedDays(h); return md >= 1 && !v ? `<span title="${esc(missText(h.name, md))}">${face(missMood(md), 26)}</span>` : ring(v / tg, 24, 3, COLOR_HEX[h.color] || '#7C9A82'); })()}
          <span class="text-title truncate flex-1">${esc(h.name)}</span>${tg > 1 ? `<span class="text-label font-mono opacity-70">${v}/${tg}</span>` : ''}</button>`;
      }).join('') || `<a data-go="habits" class="text-muted">Добавьте первую привычку →</a>`}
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

function dpBody(m, k) {
  const [y, mo] = m.split('-').map(Number);
  const first = new Date(y, mo - 1, 1);
  const start = dkey(new Date(y, mo - 1, 1 - ((first.getDay() + 6) % 7)));
  const busy = new Set([...S.all('events').map(e => e.date), ...S.tasks().filter(t => t.due && !S.isDone(t)).map(t => t.due)]);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i), D = parseD(d), inM = D.getMonth() === mo - 1;
    if (i >= 35 && !inM) break;
    cells += `<button class="relative h-9 rounded-xl text-[14px] transition ${d === k ? 'bg-primary text-on-primary font-semibold' : inM ? 'hover:bg-subtle' : 'text-muted/50 hover:bg-subtle'}" data-act="goto-day" data-d="${d}">${D.getDate()}${busy.has(d) && d !== k ? '<span class="absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-primary/70"></span>' : ''}</button>`;
  }
  return `<div class="flex items-center justify-between mb-3"><span class="text-title" data-dp-title>${MONTHS_N[mo - 1]} ${y}</span>
    <div class="flex gap-1"><button class="icon-btn !w-8 !h-8" data-act="dp-nav" data-d="-1" data-m="${m}">${ic('chevron_left', 'text-[20px]')}</button><button class="icon-btn !w-8 !h-8" data-act="dp-nav" data-d="1" data-m="${m}">${ic('chevron_right', 'text-[20px]')}</button></div></div>
    <div class="grid grid-cols-7 text-center text-label text-muted mb-1">${WD.map(w => `<span>${w}</span>`).join('')}</div>
    <div class="grid grid-cols-7 gap-y-1 text-center">${cells}</div>`;
}
// дата в шапке «Сегодня»: при наведении раскрывается календарь месяца
function dateChip(k) {
  const D = parseD(k);
  return `<div class="dp relative shrink-0" tabindex="0">
    <button class="flex items-center gap-2 rounded-full bg-subtle/80 hover:bg-subtle px-3.5 h-10" data-act="goto-day" data-d="${k}" title="Открыть календарь">${ic('calendar_month', '!text-[20px] text-primary')}<span class="text-title">${WD[(D.getDay() + 6) % 7]}, ${D.getDate()} ${MONTHS_S[D.getMonth()]}</span></button>
    <div class="dp-pop absolute right-0 top-full pt-2 z-50"><div class="card dp-card w-[320px] p-5" id="dp-body">${dpBody(k.slice(0, 7), k)}
      <div class="flex gap-2 mt-3 pt-3 border-t border-line"><button class="btn-ghost !h-9 flex-1" data-act="goto-day" data-d="${k}">Сегодня</button><button class="btn-primary !h-9 flex-1" data-act="goto-cal">Открыть календарь</button></div></div></div>
  </div>`;
}

function weekFocusCard() {
  const prev = S.get('reviews', addDays(weekStart(), -7));
  const cur = S.get('reviews', weekStart());
  const pr = ((prev?.nextPriorities || []).filter(Boolean).length ? prev.nextPriorities : (new Date().getDay() % 6 === 0 || new Date().getDay() === 5) && cur ? cur.nextPriorities || [] : []).filter(Boolean);
  if (!pr.length) return '';
  return `<div class="card p-5 border-l-4 !border-l-sage"><div class="flex items-center justify-between mb-2"><span class="text-title">Фокус недели</span><a data-go="review" class="text-label text-muted hover:text-ink">Обзор</a></div>
    ${pr.map((p, i) => `<div class="flex gap-2 text-sm2 py-0.5"><span class="text-primary font-semibold">${i + 1}.</span>${esc(p)}</div>`).join('')}</div>`;
}

/** Distribute the flowers between the trees within a single shared garden. */
function mixedGarden(trees, completedTasks) {
  const slots=Array.from({length:trees.length+1},()=>[]);
  completedTasks.forEach((t,i)=>{
    const slot=Math.min(slots.length-1,Math.floor((i+.5)*slots.length/completedTasks.length));
    const title=esc(t.title),id=esc(t.id);
    slots[slot].push(`<button type="button" class="an-garden-flower" data-ctx="${id}" data-act="open-task-modal" data-id="${id}" title="${title}" aria-label="Выполнено: ${title}">${taskFlowerSvg(t.id,Date.now()-(t.doneAt||0)<1500)}</button>`);
  });
  return slots.map((flowers,i)=>flowers.join('')+(trees[i]?.svg||'')).join('');
}

function animationTasksCard(k, list) {
  const done=list.filter(S.isDone), open=list.filter(t=>!S.isDone(t));
  const byPriority=(a,b)=>((b.priority||0)-(a.priority||0)) || (a.due||'').localeCompare(b.due||'');
  const zone=(items,key,label,icon,empty)=>`<section class="an-task-zone an-task-zone-${key}" data-task-zone="${key}" aria-label="${label}">
    <div class="an-task-zone-heading">${ic(icon,'text-[18px]')}<h4>${label}</h4><span class="an-zone-count">${items.length}</span></div>
    ${items.length?`<div class="an-habit-grid an-task-grid">${items.map(t=>animationTaskCard(t,{openAct:'open-task',gardenReward:true})).join('')}</div>`:`<p class="an-zone-empty">${empty}</p>`}
  </section>`;
  return `<section class="card an-habits an-tasks">
    <div class="an-card-head"><div><h3>Задачи на сегодня</h3></div><span class="an-caption">${done.length} из ${list.length} выполнено</span></div>
    <div class="h-2 rounded-full bg-subtle overflow-hidden mb-4" role="progressbar" aria-label="Задачи на сегодня" aria-valuemin="0" aria-valuemax="${Math.max(1,list.length)}" aria-valuenow="${done.length}"><div class="h-full bg-primary rounded-full transition-all" style="width:${list.length?done.length/list.length*100:0}%"></div></div>
    <div class="an-task-zones" data-keep-scroll="tasks">
      ${zone(open.sort(byPriority),'open','К выполнению','checklist',list.length?'Все задачи выполнены.':'На сегодня задач нет. Добавьте первую ✨')}
    </div>
    <form class="flex items-center gap-2 border-t border-line pt-3 mt-3" data-today-add>
      ${ic('add','text-muted text-[20px]')}<input class="flex-1 min-w-0 bg-transparent outline-none text-body placeholder:text-muted" placeholder="Добавить задачу на сегодня" name="t" data-refocus="today-add">
    </form>
  </section>`;
}

function animationToday(k, s, tasksN, evN) {
  const hs = S.habits().filter(h => !isWater(h)), done = hs.filter(h => S.habitDone(h, k)).length;
  const phase = animationPhase(new Date().getHours(), s.animationMode), selected = ANIMATION_PHASES.find(p => p.id === phase);
  const fresh = h => S.habitDone(h,k) && Date.now() - (h.lastTick || 0) < 1500;
  const dailyTasks = animationTasksForDay(k), completedTasks = dailyTasks.filter(S.isDone);
  const trees = hs.map(h=>treeProgress(h,k,{fresh:fresh(h)}));
  const habitLabel = h => (h.target || 1) > 1 ? `${S.habitVal(h, k)}/${h.target} ${esc(h.unit || '')}` : S.habitDone(h, k) ? 'Выполнено' : 'Ещё не отмечено';
  const phaseControl = [{ id:'auto', label:'Авто', icon:'schedule' }, ...ANIMATION_PHASES].map(p => `<button class="an-mode ${(s.animationMode || 'auto') === p.id ? 'on' : ''}" data-act="animation-mode" data-v="${p.id}" aria-label="${p.label}" title="${p.label}" aria-pressed="${(s.animationMode || 'auto') === p.id}">${ic(p.icon, 'text-[17px]')}<span>${p.label}</span></button>`).join('');
  return `<div class="animation-today">
    <section class="an-hero" aria-label="Сад дня">
      ${landscapeSvg()}
      <div class="an-hero-top"><div class="an-greeting"><div class="an-date">${esc(parseD(k).toLocaleDateString('ru-RU', {weekday:'long', day:'numeric', month:'long'}))}</div><h2>${selected.greeting}${s.name ? ', ' + esc(s.name) : ''}</h2><p>${tasksN} ${plural(tasksN, 'задача', 'задачи', 'задач')} · ${evN} ${plural(evN, 'встреча', 'встречи', 'встреч')} впереди</p></div>
        <div class="an-hero-controls"><div class="an-modes" aria-label="Время суток">${phaseControl}</div><div class="an-hero-meta">${dateChip(k)}${weatherMini()}</div></div>
      </div>
      <div class="an-quick"><button data-act="quick-capture" class="an-quick-btn">${ic('edit_note', 'text-[21px]')}Быстрая заметка</button><button data-act="voice-note" class="an-quick-btn">${ic('mic', 'text-[21px]')}Голосовая заметка</button></div>
      <div class="an-garden an-mixed-garden" aria-label="Общий сад привычек и выполненных задач">${mixedGarden(trees,completedTasks)}</div>
      <div class="an-garden-count">${done} из ${hs.length} привычек · ${completedTasks.length?`<button type="button" class="an-garden-completed" data-act="garden-completed" title="Посмотреть выполненные задачи" aria-label="Выполненные задачи: ${completedTasks.length}">${completedTasks.length} ${plural(completedTasks.length,'цветок','цветка','цветов')}</button>`:'0 цветов'}</div>
    </section>
    ${smartInputBar()}
    <div class="an-upper an-today-zones">
      <div class="an-main-zones">
      <section class="card an-habits" aria-label="Сад привычек">
        <div class="an-card-head"><div><h3>Сад привычек</h3><p>Посадите семя и выращивайте дерево: 21 выполненный день</p></div><a data-go="habits" class="an-caption">${done}/${hs.length} · Все привычки ${ic('open_in_new','text-[16px]')}</a></div>
        <div class="an-habit-grid">
          ${hs.map((h,i) => { const completed=S.habitDone(h,k), target=h.target||1, tree=trees[i]; return `<button class="an-habit ${completed ? 'an-done' : ''}" data-act="habit-inc" data-id="${esc(h.id)}" aria-label="${esc(h.name)}: ${habitLabel(h)}. ${tree.text}, ${tree.label}" aria-pressed="${completed}" title="${target > 1 ? 'Клик: +1, правый клик: −1' : 'Отметить'}" oncontextmenu="event.preventDefault();window.__habitDec&&window.__habitDec(this.dataset.id)">
            <span class="an-check">${ic(completed?'check':'radio_button_unchecked','text-[17px]')}</span><span class="an-habit-tree">${tree.svg}</span><span class="an-habit-text"><span class="an-habit-name">${esc(h.name)}</span><small>${habitLabel(h)}</small><small class="an-growth-label">${tree.text} · ${tree.label}</small><span class="an-growth-bar" aria-hidden="true"><i style="width:${tree.stage/21*100}%"></i></span></span>
          </button>`; }).join('') || `<a class="text-muted" data-go="habits">Добавьте первую привычку →</a>`}
        </div>
      </section>
      ${animationTasksCard(k,dailyTasks)}
      </div>
      <aside class="an-water an-day-side" aria-label="День">${waterCard(k)}${timer.active() ? focusCard() : ''}${weekFocusCard()}${scheduleCard(k)}</aside>
    </div>
  </div>`;
}

function atlasToday(k, s) {
  const tasks=S.tasksForDay(k), habits=S.habits().filter(h=>!isWater(h)), progress=atlasProgress(tasks,habits,S.isDone,h=>S.habitDone(h,k));
  const events=S.itemsForDay(k).filter(i=>!i.allDay&&!i.done&&toMin(i.end)>nowMin()).sort((a,b)=>toMin(a.start)-toMin(b.start));
  const next=events[0], phase=atlasPhase(), label={"morning":"Утро","day":"День","evening":"Вечер","night":"Ночь"}[phase];
  const date=parseD(k).toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'});
  const todayGoal=progress.total?progress.done+'/'+progress.total:'—';
  return `<div class="atlas-today">
    <section class="atlas-hero" aria-label="Обзор дня"><div class="atlas-hero-text">
      <div class="atlas-eyebrow"><span class="atlas-phase-dot"></span> ${label} · ${esc(date)}</div>
      <h2>${greeting()}${s.name?', '+esc(s.name):''}.</h2>
      <p>${tasks.length-progress.td} ${plural(tasks.length-progress.td,'задача','задачи','задач')} осталось · ${events.length} в расписании</p>
      <div class="atlas-hero-actions"><button data-act="quick-capture" class="atlas-note-btn">${ic('edit_note','text-[18px]')} Заметка</button><button data-act="voice-note" class="atlas-note-btn">${ic('mic','text-[18px]')} Голосом</button></div>
    </div><div class="atlas-hero-art">${atlasLandscape(phase)}<button class="atlas-hero-date" data-act="goto-day" data-d="${k}" title="Открыть сегодняшний календарь">${ic('calendar_month','!text-[18px]')} ${parseD(k).getDate()} ${MONTHS_S[parseD(k).getMonth()]}</button></div></section>
    <section class="atlas-metrics" aria-label="Пульс дня">
      <div class="atlas-metric atlas-progress"><div><span class="atlas-kicker">Пульс дня</span><strong class="atlas-number">${progress.percent}<small>%</small></strong><span class="atlas-metric-caption">${todayGoal} выполнено</span></div><svg viewBox="0 0 100 100" class="atlas-progress-ring" aria-label="Выполнено ${progress.percent}%"><circle cx="50" cy="50" r="39" stroke="#ddd7ef" stroke-width="12" fill="none"/><circle cx="50" cy="50" r="39" fill="none" stroke="#5557a4" stroke-width="12" stroke-linecap="round" stroke-dasharray="${progress.percent*2.45} 245" transform="rotate(-90 50 50)"/><circle cx="50" cy="50" r="23" fill="#fcfaf5"/><path d="M41 50l6 6 12-13" stroke="#5557a4" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      <a data-go="tasks" class="atlas-metric atlas-tasks-metric"><div><span class="atlas-kicker">Задачи</span><strong class="atlas-number">${progress.td}<small>/${tasks.length}</small></strong><span class="atlas-metric-caption">Открыть задачи</span></div><span class="atlas-metric-icon">${ic('checklist','!text-[32px]')}</span></a>
      <a data-go="habits" class="atlas-metric atlas-habits-metric"><div><span class="atlas-kicker">Привычки</span><strong class="atlas-number">${progress.hd}<small>/${habits.length}</small></strong><span class="atlas-metric-caption">Маленькие шаги</span></div><span class="atlas-metric-icon">${ic('spa','!text-[32px]')}</span></a>
      <a data-go="calendar" class="atlas-metric atlas-next-metric"><div><span class="atlas-kicker">Следующее</span><strong class="atlas-number atlas-next-time">${next?esc(next.start):'Свободно'}</strong><span class="atlas-metric-caption atlas-next-caption">${next?esc(next.title):'Нет записей впереди'}</span></div><span class="atlas-metric-icon">${ic('calendar_today','!text-[28px]')}</span></a>
    </section>
    <div class="atlas-smart">${smartInputBar()}</div>
    <div class="atlas-workspace"><div class="atlas-primary">
      ${tasksCard(k)}
      ${habitsCard(k)}
    </div><div class="atlas-secondary">
      ${scheduleCard(k)}
      <div class="atlas-wellbeing">${waterCard(k)}${timer.active()?focusCard():''}${weekFocusCard()}</div>
    </div></div>
    <a data-go="journal" class="atlas-journal-link"><span>${ic('auto_stories','!text-[24px]')}<span><strong>Дневник</strong><small>Место для мыслей и итогов дня</small></span></span>${ic('arrow_forward','!text-[20px]')}</a>
  </div>`;
}

export default {
  html() {
    const k = today(), s = S.settings();
    const tasksN = S.tasksForDay(k).filter(t => !S.isDone(t)).length;
    const evN = S.itemsForDay(k).filter(i => i.kind === 'event' && !i.allDay && toMin(i.end) > nowMin()).length;
    const j = S.journalDoc(k);
    const quote = QUOTES[parseD(k).getDate() % QUOTES.length];
    if (s.theme === 'animation') return animationToday(k, s, tasksN, evN);
    if (s.theme === 'atlas') return atlasToday(k,s);
    return `<div class="p-6 max-w-[1500px] mx-auto grid grid-cols-12 gap-5 fade-in">
      <div class="col-span-12 card px-6 py-4 flex items-center gap-x-6 gap-y-3 flex-wrap today-strip">
        <div class="min-w-0 flex-1">
          <h2 class="text-h2 leading-7 truncate">${isKawaii() ? `Хэлоу, ${esc(s.name || '')}! ${ic('pets', '!text-[20px] text-primary align-[-3px]', true)}` : `${greeting()}, ${esc(s.name || '')}`}</h2>
          <div class="text-sm2 text-muted truncate">${tasksN} ${plural(tasksN, 'задача', 'задачи', 'задач')} · ${evN} ${plural(evN, 'встреча', 'встречи', 'встреч')} ${new Date().getHours() < 12 ? 'сегодня' : 'впереди'}<span class="hidden @5xl:inline italic"> · «${quote}»</span></div>
        </div>
        <div class="flex items-center gap-1.5" title="Как ты себя чувствуешь?">${MOODS.map(m => `<button class="w-9 h-9 rounded-full text-[19px] flex items-center justify-center transition ${j.mood === m.v ? 'bg-primary-c ring-2 ring-primary' : 'hover:bg-subtle'}" title="${m.t}" data-act="today-mood" data-v="${m.v}">${isKawaii() ? moodFace(m.v, 30) : m.e}</button>`).join('')}</div>
        ${dateChip(k)}
        ${weatherMini()}
      </div>
      <div class="col-span-12">${smartInputBar()}</div>
      <div class="col-span-12 @2xl:col-span-6 @4xl:col-span-4">${scheduleCard(k)}</div>
      <div class="col-span-12 @2xl:col-span-6 @4xl:col-span-5">${tasksCard(k)}</div>
      <div class="col-span-12 @4xl:col-span-3 flex flex-col gap-5">${top3Card(k)}${waterCard(k)}${timer.active() ? focusCard() : ''}${weekFocusCard()}</div>
      <div class="col-span-12 @2xl:col-span-6 @4xl:col-span-7">${habitsCard(k)}</div>
      <div class="col-span-12 @2xl:col-span-6 @4xl:col-span-5">${gratitudeCard(k)}</div>
    </div>`;
  },
  mount(root) {
    mountViz(root);
    mountSmartInput(root);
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
act('animation-mode', el => { const s = S.settings(); const v = el.dataset.v; if (v !== 'auto' && !ANIMATION_PHASES.some(p=>p.id===v)) return; s.animationMode = v; applyAnimationPhase(document.documentElement, s.theme, v); S.put('settings', s); });
act('garden-completed', (el) => {
  const done=animationTasksForDay(today()).filter(S.isDone).sort((a,b)=>(b.doneAt||0)-(a.doneAt||0));
  if(done.length)menu(el,[{header:'Выполненные задачи'},...done.map(t=>({icon:'local_florist',label:t.title,onClick:()=>taskModal({id:t.id})}))],{align:'right'});
});
act('toggle-task', (el) => S.toggleTask(el.dataset.id));
act('open-task', (el) => { setUI({ openTask: el.dataset.id }); navigate('tasks'); });
act('open-task-modal', (el) => taskModal({ id: el.dataset.id }));
act('open-event', (el) => eventModal({ id: el.dataset.id }));
act('today-add-event', () => eventModal({ date: today(), start: toHM(Math.ceil((nowMin() + 1) / 30) * 30), end: toHM(Math.ceil((nowMin() + 1) / 30) * 30 + 60) }));
act('focus-task', (el) => { timer.setTask(el.dataset.id); timer.setMode('focus'); timer.start(); toast('Фокус запущен'); });
act('timer-toggle', () => timer.toggle());
act('goto-day', (el) => { setUI({ calDate: el.dataset.d, calView: 'day' }); navigate('calendar'); });
act('dp-nav', (el) => {
  const [y, mo] = el.dataset.m.split('-').map(Number); const d = new Date(y, mo - 1 + +el.dataset.d, 1);
  const box = document.getElementById('dp-body'); if (!box) return;
  const keep = box.lastElementChild; // кнопки «Сегодня / Открыть календарь»
  box.innerHTML = dpBody(dkey(d).slice(0, 7), today()); box.appendChild(keep);
});
act('goto-cal', () => { setUI({ calView: 'month' }); navigate('calendar'); });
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
