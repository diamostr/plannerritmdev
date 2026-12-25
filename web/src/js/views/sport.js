import * as S from '../store.js';
import { esc, today, addDays, weekStart, fmtShort, fmtDayWd, plural, clamp, ring } from '../util.js';
import { act, ic, ui, setUI, modal, menu, confirmBox, toast } from '../ui.js';
import { lineChart, bars } from '../viz.js';
import * as D from '../sportdata.js';
import { fig } from '../yogafig.js';

// ---------------------------------------------------------------- данные
const plans = () => S.all('sportplans').sort((a, b) => (a.order || 0) - (b.order || 0));
const logs = () => S.all('sportlog').sort((a, b) => (a.ts || 0) - (b.ts || 0));
const bodies = () => S.all('bodylog').sort((a, b) => (a.date < b.date ? -1 : 1));
const weeklyGoal = () => S.settings().sportWeekly || 3;
const exOf = (id) => D.EX[id];
const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
const fmtN = (n) => String(+(+n).toFixed(1)).replace('.', ',');
const kindIcon = { band: 'fitness_center', gym: 'exercise', yoga: 'self_improvement', walk: 'directions_walk', run: 'directions_run', other: 'sports' };
const kindName = { band: 'Резинки', gym: 'Зал', yoga: 'Йога', walk: 'Прогулка', run: 'Бег', other: 'Другое' };

const weekCount = (from) => logs().filter(l => l.date >= from && l.date < addDays(from, 7)).length;
function weekStreak() {
  const g = weeklyGoal(); let ws = weekStart(), n = 0;
  if (weekCount(ws) < g) ws = addDays(ws, -7);
  while (n < 200 && weekCount(ws) >= g) { n++; ws = addDays(ws, -7); }
  return n;
}
function lastSets(ex) { // подходы упражнения из последней тренировки
  const ls = logs();
  for (let i = ls.length - 1; i >= 0; i--) { const s = (ls[i].sets || []).filter(x => x.ex === ex); if (s.length) return s; }
  return [];
}
function exHistory(ex) { // [{k, y, sets}] лучший вес по тренировкам
  const u = exOf(ex)?.u; const out = [];
  for (const l of logs()) {
    const s = (l.sets || []).filter(x => x.ex === ex);
    if (!s.length) continue;
    const y = u === 'reps' ? Math.max(...s.map(x => x.r || 0)) : Math.max(...s.map(x => x.w || 0));
    if (y > 0) out.push({ k: l.date, y, sets: s });
  }
  return out;
}
function nextDayIdx(plan) {
  const ls = logs().filter(l => l.planId === plan.id);
  return ls.length ? ((ls[ls.length - 1].dayIdx ?? -1) + 1) % plan.days.length : 0;
}
function tickSportHabit() {
  const h = S.habits().find(x => x.icon === 'fitness_center' || /спорт|трениров|йог/i.test(x.name));
  if (!h) return;
  const k = today(); h.log = h.log || {};
  const t = h.target || 1; if ((h.log[k] || 0) < t) { h.log[k] = t; h.lastTick = Date.now(); S.put('habits', h); }
}

// ---------------------------------------------------------------- экран
const TABS = [['home', 'Обзор', 'dashboard'], ['pick', 'Подбор', 'tune'], ['programs', 'Программы', 'library_books'], ['plans', 'Мои планы', 'edit_calendar'], ['progress', 'Прогресс', 'monitoring']];

function statTile(icon, label, value, sub, color = 'primary') {
  return `<div class="card p-4 flex items-center gap-3 min-w-[150px] flex-1">
    <span class="w-10 h-10 rounded-xl flex items-center justify-center t-${color}">${ic(icon, 'text-[22px]', true)}</span>
    <div class="min-w-0"><div class="text-label text-muted">${label}</div><div class="text-h2 font-mono leading-6">${value}</div>${sub ? `<div class="text-[11px] text-muted truncate">${sub}</div>` : ''}</div></div>`;
}

function atlasSportHero(wc,g,ws) {
  const progress=Math.max(0,Math.min(1,wc/Math.max(g,1))), weekMinutes=logs().filter(l=>l.date>=ws&&l.date<addDays(ws,7)).reduce((a,l)=>a+(+l.minutes||0),0);
  const route='M125 39 H262 A51 51 0 0 1 262 141 H125 A51 51 0 0 1 125 39 Z';
  return `<section class="atlas-sport-hero" aria-label="Прогресс тренировок за неделю"><div class="atlas-sport-copy">
    <div class="atlas-eyebrow"><span class="atlas-phase-dot"></span> Тренировки · эта неделя</div>
    <h2>В своём темпе.</h2><div class="atlas-sport-value">${wc}<small> / ${g} тренировок</small></div>
    <p>${weekMinutes} мин движения · ${wc>=g?'Недельная цель выполнена':`Ещё ${g-wc} ${plural(g-wc,'тренировка','тренировки','тренировок')} до цели`}</p>
    <div class="atlas-sport-goal"><span>Цель в неделю</span><button data-act="sp-goal" data-d="-1" title="Уменьшить цель">${ic('remove','!text-[17px]')}</button><b>${g}</b><button data-act="sp-goal" data-d="1" title="Увеличить цель">${ic('add','!text-[17px]')}</button><button data-act="sp-quick" class="atlas-sport-add">${ic('add','!text-[17px]')} Отметить тренировку</button></div>
    </div><svg class="atlas-track" viewBox="0 0 390 180" role="img" aria-label="Выполнено ${Math.round(progress*100)}% недельной цели">
    <rect x="50" y="18" width="290" height="144" rx="72" fill="#f1b4a0"/><rect x="58" y="26" width="274" height="128" rx="64" fill="#dc947e"/>
    <rect x="68" y="36" width="254" height="108" rx="54" fill="none" stroke="#f7ccb9" stroke-width="1.5"/>
    <rect x="80" y="48" width="230" height="84" rx="42" fill="none" stroke="#f7ccb9" stroke-width="1.5"/>
    <rect x="92" y="60" width="206" height="60" rx="30" fill="#6f9b91"/>
    <path d="M110 91h170M195 62v56" stroke="#dce5cf" stroke-width="1" opacity=".6"/><circle cx="195" cy="90" r="17" fill="none" stroke="#dce5cf" opacity=".6"/>
    <path d="${route}" pathLength="100" stroke="#fff1b7" stroke-width="8" fill="none" stroke-linecap="round" stroke-dasharray="${progress*100} 100"/>
    <path d="M124 20v32" stroke="#fffaf1" stroke-width="2" stroke-dasharray="4 3"/>
    <text x="195" y="98" text-anchor="middle" font-family="Manrope, sans-serif" font-weight="700" font-size="22" fill="#f5f2e4">${wc}/${g}</text>
    </svg></section>`;
}

function homeHtml() {
  const t = today(), ws = weekStart(t), wc = weekCount(ws), g = weeklyGoal();
  const bs = bodies(), last = bs.filter(b => b.weight).slice(-1)[0], first = bs.filter(b => b.weight)[0];
  const delta = last && first && last !== first ? last.weight - first.weight : null;
  const ps = plans();
  const act0 = ps.find(p => p.id === S.settings().sportActive) || ps[ps.length - 1];
  const recent = logs().slice(-6).reverse();
  const nextCard = act0 ? (() => {
    const i = nextDayIdx(act0), d = act0.days[i];
    return `<div class="card p-6 flex flex-col gap-3 h-full">
      <div class="flex items-center justify-between"><h3 class="h-title">Следующая тренировка</h3><span class="pill t-lavender">${esc(act0.name)}</span></div>
      <div class="text-h2">${esc(d.name)}</div>
      <div class="flex flex-col gap-1.5">${d.items.slice(0, 6).map((it, n) => `<div class="flex items-center gap-3 text-sm2"><span class="w-6 h-6 rounded-lg bg-subtle text-muted flex items-center justify-center text-[11px] font-mono">${n + 1}</span><span class="flex-1 truncate">${esc(exOf(it.ex)?.n || it.ex)}</span><span class="text-muted font-mono text-[12px]">${esc(it.scheme)}</span></div>`).join('')}${d.items.length > 6 ? `<div class="text-label text-muted pl-9">и ещё ${d.items.length - 6}</div>` : ''}</div>
      <div class="flex gap-2 mt-auto pt-2"><button class="btn-primary" data-act="sp-start" data-plan="${act0.id}" data-day="${i}">${ic('play_arrow', 'text-[20px]', true)}Начать</button>
        <button class="btn-ghost" data-act="sp-tab" data-t="plans">Все планы</button></div></div>`;
  })() : `<div class="card p-6 flex flex-col items-center justify-center text-center gap-3 h-full min-h-[260px]">
      <div class="text-primary">${ic('fitness_center', 'text-[44px]', true)}</div>
      <div class="text-h2">Составим первый план?</div>
      <div class="text-sm2 text-muted max-w-[340px]">Выберите, что хотите прокачать, — я предложу лучшие упражнения. Или возьмите готовую программу: резинки дома, зал или йога.</div>
      <div class="flex gap-2"><button class="btn-primary" data-act="sp-tab" data-t="pick">${ic('tune', 'text-[18px]')}Подобрать упражнения</button><button class="btn-ghost" data-act="sp-tab" data-t="programs">Готовые программы</button></div></div>`;
  return `<div class="flex flex-col gap-5">
    ${S.settings().theme==='atlas'?atlasSportHero(wc,g,ws):''}
    <div class="flex gap-4 flex-wrap">
      ${S.settings().theme==='atlas'?'':`<div class="card p-4 flex items-center gap-4 flex-[1.4] min-w-[260px] sp-hero">
        ${ring(wc / g, 64, 6, '#A78BFA', `${wc}/${g}`)}
        <div><div class="text-label text-muted">На этой неделе</div><div class="text-h2">${wc >= g ? 'Цель выполнена 🎉' : `Ещё ${g - wc} ${plural(g - wc, 'тренировка', 'тренировки', 'тренировок')}`}</div>
          <div class="flex items-center gap-1 text-label text-muted mt-0.5">Цель в неделю<button class="icon-btn !w-6 !h-6" data-act="sp-goal" data-d="-1">${ic('remove', 'text-[16px]')}</button><span class="font-mono text-ink">${g}</span><button class="icon-btn !w-6 !h-6" data-act="sp-goal" data-d="1">${ic('add', 'text-[16px]')}</button></div></div></div>`}
      ${statTile('monitor_weight', 'Вес', last ? `${fmtN(last.weight)} кг` : '—', delta != null ? `${delta > 0 ? '+' : ''}${fmtN(delta)} кг с начала` : 'запишите первый замер', 'sky')}
      ${statTile('local_fire_department', 'Серия недель', `${weekStreak()}`, `цель ${g} в неделю`, 'peach')}
      ${statTile('fitness_center', 'Всего тренировок', `${logs().length}`, `${logs().reduce((s, l) => s + (l.minutes || 0), 0)} мин`, 'sage')}
    </div>
    <div class="grid grid-cols-12 gap-5">
      <div class="col-span-12 @4xl:col-span-6">${nextCard}</div>
      <div class="col-span-12 @4xl:col-span-6"><div class="card p-6 h-full flex flex-col gap-3">
        <div class="flex items-center justify-between"><h3 class="h-title">Недавние тренировки</h3><button class="btn-ghost !h-8" data-act="sp-quick">${ic('add', 'text-[18px]')}Отметить</button></div>
        ${recent.map(l => `<div class="group flex items-center gap-3 py-1.5 border-b border-line/70 last:border-0"><span class="w-9 h-9 rounded-xl t-lavender flex items-center justify-center">${ic(kindIcon[l.kind] || 'sports', 'text-[20px]')}</span>
          <div class="flex-1 min-w-0"><div class="text-body truncate">${esc(l.dayName || kindName[l.kind] || 'Тренировка')}${l.planName ? ` · <span class="text-muted">${esc(l.planName)}</span>` : ''}</div><div class="text-label text-muted">${fmtDayWd(l.date)}${l.minutes ? ` · ${l.minutes} мин` : ''}${(l.sets || []).filter(s => s.done !== false).length ? ` · ${(l.sets || []).length} подх.` : ''}</div></div>
          ${(l.prs || []).length ? `<span class="pill t-sand" title="${esc(l.prs.join(', '))}">🏆 ${l.prs.length}</span>` : ''}
          <button class="icon-btn !w-7 !h-7 opacity-0 group-hover:opacity-100" data-act="sp-log-del" data-id="${l.id}" title="Удалить">${ic('delete', 'text-[18px]')}</button></div>`).join('') || `<div class="text-muted text-center py-8">Пока пусто. Начните первую тренировку 💪</div>`}
      </div></div>
    </div>
    <div class="text-[11px] text-muted text-center">Общие рекомендации, не заменяют консультацию врача или тренера. При боли, головокружении или дискомфорте остановитесь.</div>
  </div>`;
}

// ---------- подбор
function pickHtml() {
  const place = ui.sportPlace || 'band';
  const goals = D.GOALS_BY_PLACE[place];
  const goal = goals.includes(ui.sportGoal) ? ui.sportGoal : goals[0];
  const res = D.best(place, goal, 4), G = D.goalOf(goal);
  return `<div class="flex flex-col gap-5">
    <div class="card p-6 flex flex-col gap-5">
      <div><div class="text-label text-muted mb-2">1. Где тренируетесь</div>
        <div class="grid grid-cols-1 @2xl:grid-cols-3 gap-3">${D.PLACES.map(p => `<button class="text-left rounded-2xl border p-4 transition ${p.id === place ? 'border-transparent text-white' : 'border-line hover:border-outline'}" style="${p.id === place ? 'background:linear-gradient(135deg,hsl(var(--gh) 90% 66% / .85),hsl(calc(var(--gh) + 34) 80% 60% / .7));box-shadow:0 14px 30px -16px hsl(var(--gh) 92% 62% / .9)' : ''}" data-act="sp-place" data-v="${p.id}"><div class="text-[26px] leading-none mb-1">${p.e}</div><div class="text-title">${p.n}</div><div class="text-label ${p.id === place ? 'opacity-90' : 'text-muted'}">${p.hint}</div></button>`).join('')}</div></div>
      <div><div class="text-label text-muted mb-2">2. Что хотите прокачать</div>
        <div class="flex flex-wrap gap-2">${goals.map(id => { const g = D.goalOf(id); return `<span class="sp-chip ${id === goal ? 'on' : ''}" data-act="sp-goal-pick" data-v="${id}"><span>${g.e}</span>${g.n}</span>`; }).join('')}</div></div>
    </div>
    <div class="flex items-center justify-between"><h3 class="text-h2">Лучшие упражнения: ${G.n.toLowerCase()} · ${D.placeOf(place).n.toLowerCase()}</h3>
      <div class="flex gap-2"><button class="btn-primary" data-act="sp-pick-make">${ic('playlist_add', 'text-[18px]')}Сделать из них тренировку</button></div></div>
    <div class="grid grid-cols-1 @4xl:grid-cols-2 gap-4">${res.map((e, i) => exCard(e, i + 1, i === 0)).join('')}</div>
    <div class="card p-5 flex gap-3 items-start">${ic('lightbulb', 'text-[24px] text-sand', true)}<div><div class="text-title mb-0.5">Как тренировать</div><div class="text-sm2 text-muted">${G.tip}</div><div class="text-sm2 text-muted mt-1">${D.LEVEL_NOTE}</div></div></div>
  </div>`;
}
function exCard(e, rank, top) {
  return `<div class="card p-5 flex gap-4">
    <div class="sp-rank">${rank}</div>
    <div class="flex-1 min-w-0 flex flex-col gap-1.5">
      <div class="flex items-center gap-2 flex-wrap"><div class="text-title">${esc(e.n)}</div>${top ? '<span class="pill t-sage">Главное</span>' : ''}<span class="pill t-lavender font-mono">${esc(e.s)}</span></div>
      <div class="text-label text-muted">${esc(e.m)}</div>
      <div class="text-sm2">${esc(e.d)}</div>
      <div class="flex gap-2 pt-1"><button class="btn-ghost !h-8" data-act="sp-add-ex" data-ex="${e.id}">${ic('add', 'text-[16px]')}В мой план</button></div>
    </div>${fig(e.id, 'yf-card')}</div>`;
}

// ---------- программы
function programsHtml() {
  const kind = ui.sportKind || 'all';
  const list = D.PROGRAMS.filter(p => kind === 'all' || p.kind === kind);
  return `<div class="flex flex-col gap-5">
    <div class="flex flex-wrap gap-2 items-center"><span class="sp-chip ${kind === 'all' ? 'on' : ''}" data-act="sp-kind" data-v="all">Все · ${D.PROGRAMS.length}</span>${D.PLACES.map(p => `<span class="sp-chip ${kind === p.id ? 'on' : ''}" data-act="sp-kind" data-v="${p.id}"><span>${p.e}</span>${p.n} · ${D.PROGRAMS.filter(x => x.kind === p.id).length}</span>`).join('')}</div>
    <div class="grid grid-cols-1 @3xl:grid-cols-2 @6xl:grid-cols-3 gap-4">${list.map(p => `<div class="card p-5 flex flex-col gap-3 cursor-pointer hover:-translate-y-0.5 transition" data-act="sp-prog" data-id="${p.id}">
      <div class="flex items-center justify-between"><span class="w-10 h-10 rounded-xl flex items-center justify-center text-white" style="background:linear-gradient(135deg,hsl(var(--gh) 90% 66%),hsl(calc(var(--gh) - 37) 86% 53%))">${ic(D.placeOf(p.kind).icon, 'text-[22px]', true)}</span><span class="pill t-gray">${esc(p.level)}</span></div>
      <div class="text-title">${esc(p.n)}</div><div class="text-sm2 text-muted flex-1">${esc(p.desc)}</div>
      <div class="flex flex-wrap gap-1.5 text-label"><span class="pill t-sky">${ic('schedule', 'text-[14px]')}${p.min} мин</span><span class="pill t-sage">${ic('event_repeat', 'text-[14px]')}${esc(p.freq)}</span>${p.days.length > 1 ? `<span class="pill t-peach">${p.days.length} ${plural(p.days.length, 'день', 'дня', 'дней')}</span>` : ''}</div></div>`).join('')}</div></div>`;
}
function progModal(id) {
  const p = D.programOf(id); if (!p) return;
  modal(`<div class="p-6 flex flex-col gap-4">
    <div class="flex items-start justify-between gap-3"><div><div class="text-label text-muted">${D.placeOf(p.kind).n} · ${esc(p.level)} · ${esc(p.freq)} · ${p.min} мин</div><div class="text-h1">${esc(p.n)}</div></div><button class="icon-btn" data-x="no">${ic('close')}</button></div>
    <div class="text-sm2 text-muted">${esc(p.desc)}</div>
    ${p.days.map((d, i) => `<div class="rounded-2xl border border-line p-4"><div class="flex items-center justify-between mb-2"><div class="text-title">${esc(d.name)}</div><button class="btn-ghost !h-8" data-act="sp-start-prog" data-id="${p.id}" data-day="${i}">${ic('play_arrow', 'text-[18px]', true)}Начать</button></div>
      ${d.items.map((it, n) => { const e = exOf(it.ex); return `<details class="py-1.5 border-b border-line/60 last:border-0"><summary class="flex items-center gap-3 cursor-pointer list-none"><span class="w-6 h-6 rounded-lg bg-subtle text-muted flex items-center justify-center text-[11px] font-mono">${n + 1}</span><span class="flex-1">${esc(e.n)}</span><span class="text-muted font-mono text-[12px]">${esc(it.scheme)}</span>${ic('expand_more', 'text-[18px] text-muted')}</summary><div class="text-label text-muted pl-9 pt-1.5">${esc(e.m)}</div>${fig(it.ex, 'yf-wide')}<div class="text-sm2 pl-9 pt-1">${esc(e.d)}</div></details>`; }).join('')}</div>`).join('')}
    <div class="text-label text-muted">${D.LEVEL_NOTE}</div>
    <div class="flex justify-end gap-2"><button class="btn-ghost" data-x="no">Закрыть</button><button class="btn-primary" data-x="take">${ic('bookmark_add', 'text-[18px]')}Взять в мои планы</button></div></div>`, {
    width: 640, bind: (b, close) => {
      b.querySelectorAll('[data-x=no]').forEach(x => x.onclick = close);
      b.querySelector('[data-x=take]').onclick = () => { takeProgram(p); close(); };
      b.addEventListener('click', e => { if (e.target.closest('[data-act=sp-start-prog]')) close(); });
    },
  });
}
function takeProgram(p) {
  const pl = S.put('sportplans', { name: p.n, kind: p.kind, from: p.id, days: JSON.parse(JSON.stringify(p.days)), order: Date.now() });
  const s = S.settings(); s.sportActive = pl.id; S.put('sportplans', pl, true); S.put('settings', s);
  toast('Программа добавлена в «Мои планы»', { action: { label: 'Открыть', fn: () => setUI({ sportTab: 'plans' }) } });
  return pl;
}

// ---------- планы
function plansHtml() {
  const ps = plans();
  return `<div class="flex flex-col gap-5">
    <div class="flex items-center justify-between"><h3 class="text-h2">Мои планы</h3><div class="flex gap-2"><button class="btn-ghost" data-act="sp-tab" data-t="programs">Готовые программы</button><button class="btn-primary" data-act="sp-plan-new">${ic('add', 'text-[18px]')}Свой план</button></div></div>
    ${ps.map(p => `<div class="card p-5 flex flex-col gap-3">
      <div class="flex items-center gap-3"><span class="w-10 h-10 rounded-xl flex items-center justify-center text-white" style="background:linear-gradient(135deg,hsl(var(--gh) 90% 66%),hsl(calc(var(--gh) + 34) 80% 60%))">${ic(D.placeOf(p.kind || 'gym').icon, 'text-[22px]', true)}</span>
        <div class="flex-1 min-w-0"><div class="text-title truncate">${esc(p.name)}</div><div class="text-label text-muted">${p.days.length} ${plural(p.days.length, 'день', 'дня', 'дней')} · ${p.days.reduce((s, d) => s + d.items.length, 0)} упражнений${S.settings().sportActive === p.id ? ' · основной' : ''}</div></div>
        ${S.settings().sportActive === p.id ? '' : `<button class="btn-text !h-8" data-act="sp-plan-main" data-id="${p.id}">Сделать основным</button>`}
        <button class="icon-btn" data-act="sp-plan-edit" data-id="${p.id}" title="Изменить">${ic('edit')}</button><button class="icon-btn" data-act="sp-plan-del" data-id="${p.id}" title="Удалить">${ic('delete')}</button></div>
      <div class="grid grid-cols-1 @3xl:grid-cols-2 gap-3">${p.days.map((d, i) => `<div class="rounded-2xl border border-line p-3"><div class="flex items-center justify-between mb-1.5"><div class="text-body font-semibold">${esc(d.name)}</div><button class="btn-ghost !h-7 !px-3" data-act="sp-start" data-plan="${p.id}" data-day="${i}">${ic('play_arrow', 'text-[16px]', true)}Начать</button></div>
        <div class="text-label text-muted leading-5">${d.items.map(it => esc(exOf(it.ex)?.n || it.ex)).join(' · ') || 'Пока пусто'}</div></div>`).join('')}</div></div>`).join('') ||
    `<div class="card p-10 text-center text-muted flex flex-col items-center gap-3">${ic('edit_calendar', 'text-[44px] text-primary')}<div>Планов пока нет. Возьмите готовую программу или соберите свой план из библиотеки упражнений.</div></div>`}
  </div>`;
}

function planEditor(id, seed) {
  const draft = id ? JSON.parse(JSON.stringify(S.get('sportplans', id))) : (seed || { name: '', kind: 'gym', days: [{ name: 'Тренировка 1', items: [] }] });
  let box, closeFn;
  const draw = () => {
    box.innerHTML = `<form class="p-6 flex flex-col gap-4"><div class="text-h2">${id ? 'Изменить план' : 'Новый план'}</div>
      <label><span class="lbl">Название</span><input class="inp text-title" name="name" value="${esc(draft.name)}" placeholder="Например: Ягодицы дома" required autofocus></label>
      ${draft.days.map((d, di) => `<div class="rounded-2xl border border-line p-3 flex flex-col gap-2"><div class="flex items-center gap-2"><input class="inp !py-1.5 flex-1" data-dname="${di}" value="${esc(d.name)}" placeholder="Название дня">
        ${draft.days.length > 1 ? `<button type="button" class="icon-btn !w-8 !h-8" data-ddel="${di}" title="Удалить день">${ic('delete', 'text-[18px]')}</button>` : ''}</div>
        ${d.items.map((it, ii) => `<div class="flex items-center gap-2"><span class="flex-1 min-w-0 truncate text-sm2">${esc(exOf(it.ex)?.n || it.ex)}</span><input class="inp !py-1 !w-40 text-center font-mono text-[12px]" data-scheme="${di}:${ii}" value="${esc(it.scheme)}">
          <button type="button" class="icon-btn !w-7 !h-7" data-up="${di}:${ii}">${ic('arrow_upward', 'text-[16px]')}</button><button type="button" class="icon-btn !w-7 !h-7" data-down="${di}:${ii}">${ic('arrow_downward', 'text-[16px]')}</button><button type="button" class="icon-btn !w-7 !h-7" data-idel="${di}:${ii}">${ic('close', 'text-[16px]')}</button></div>`).join('')}
        <button type="button" class="btn-text !h-8 self-start" data-iadd="${di}">${ic('add', 'text-[18px]')}Упражнение</button></div>`).join('')}
      <button type="button" class="btn-ghost self-start" data-dadd>${ic('add', 'text-[18px]')}Добавить день</button>
      <div class="flex justify-end gap-2 pt-1"><button type="button" class="btn-ghost" data-x="no">Отмена</button><button class="btn-primary">Сохранить</button></div></form>`;
    box.querySelector('[data-x=no]').onclick = closeFn;
    box.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      draft.name = box.querySelector('[name=name]').value.trim() || 'Мой план';
      const kinds = draft.days.flatMap(d => d.items.map(i => exOf(i.ex)?.p)).filter(Boolean);
      draft.kind = kinds.length ? kinds.sort((a, b) => kinds.filter(v => v === b).length - kinds.filter(v => v === a).length)[0] : draft.kind || 'gym';
      if (id) { draft.id = id; draft.order = S.get('sportplans', id).order; } else draft.order = Date.now();
      const saved = S.put('sportplans', draft);
      if (!S.settings().sportActive) { const s = S.settings(); s.sportActive = saved.id; S.put('settings', s, true); }
      closeFn(); toast('План сохранён');
    };
  };
  modal('<div></div>', {
    width: 640, bind: (b, close) => {
      box = b; closeFn = close; draw();
      b.addEventListener('input', (e) => {
        const t = e.target;
        if (t.name === 'name') draft.name = t.value;
        if (t.dataset.dname != null) draft.days[+t.dataset.dname].name = t.value;
        if (t.dataset.scheme) { const [d, i] = t.dataset.scheme.split(':').map(Number); draft.days[d].items[i].scheme = t.value; }
      });
      b.addEventListener('click', (e) => {
        const g = (a) => { const el = e.target.closest(`[${a}]`); return el ? el.getAttribute(a) : null; };
        let v;
        if ((v = g('data-ddel')) != null) { draft.days.splice(+v, 1); draw(); }
        else if ((v = g('data-idel')) != null) { const [d, i] = v.split(':').map(Number); draft.days[d].items.splice(i, 1); draw(); }
        else if ((v = g('data-up')) != null) { const [d, i] = v.split(':').map(Number); const a = draft.days[d].items; if (i > 0) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; draw(); } }
        else if ((v = g('data-down')) != null) { const [d, i] = v.split(':').map(Number); const a = draft.days[d].items; if (i < a.length - 1) { [a[i + 1], a[i]] = [a[i], a[i + 1]]; draw(); } }
        else if (e.target.closest('[data-dadd]')) { draft.days.push({ name: `Тренировка ${draft.days.length + 1}`, items: [] }); draw(); }
        else if ((v = g('data-iadd')) != null) { exercisePicker((ex) => { draft.days[+v].items.push({ ex, scheme: exOf(ex).s }); draw(); }); }
      });
    },
  });
}

function exercisePicker(onPick) {
  let place = '', goal = '', q = '';
  modal(`<div class="p-5 flex flex-col gap-3"><div class="flex items-center justify-between"><div class="text-h2">Библиотека упражнений</div><button class="btn-primary !h-8" data-x="no">Готово</button></div>
    <div class="flex gap-2 flex-wrap"><select class="inp !w-auto" data-f="place"><option value="">Всё</option>${D.PLACES.map(p => `<option value="${p.id}">${p.n}</option>`).join('')}</select>
    <select class="inp !w-auto" data-f="goal"><option value="">Любая цель</option>${D.GOALS.map(g => `<option value="${g.id}">${g.e} ${g.n}</option>`).join('')}</select>
    <input class="inp flex-1 min-w-[140px]" data-f="q" placeholder="Поиск…"></div>
    <div class="flex flex-col max-h-[52vh] overflow-y-auto scroll-thin -mr-2 pr-2" data-list></div></div>`, {
    width: 560, bind: (b, close) => {
      b.querySelector('[data-x=no]').onclick = close;
      const list = b.querySelector('[data-list]');
      const draw = () => {
        let arr = Object.values(D.EX).filter(e => (!place || e.p === place) && (!goal || (e.g[goal] || 0) > 0) && (!q || (e.n + ' ' + e.m).toLowerCase().includes(q)));
        if (goal) arr.sort((a, c) => (c.g[goal] || 0) - (a.g[goal] || 0));
        list.innerHTML = arr.map(e => `<div class="flex items-center gap-3 py-2 border-b border-line/60 last:border-0"><div class="flex-1 min-w-0"><div class="text-body truncate">${esc(e.n)}</div><div class="text-label text-muted truncate">${esc(e.m)} · ${esc(e.s)}</div></div><button class="btn-ghost !h-8 !px-3" data-ex="${e.id}">${ic('add', 'text-[16px]')}</button></div>`).join('') || '<div class="text-muted text-center py-8">Ничего не найдено</div>';
      };
      b.addEventListener('input', e => { const f = e.target.dataset.f; if (f === 'q') q = e.target.value.trim().toLowerCase(); if (f === 'place') place = e.target.value; if (f === 'goal') goal = e.target.value; if (f) draw(); });
      list.addEventListener('click', e => { const el = e.target.closest('[data-ex]'); if (!el) return; onPick(el.dataset.ex); toast(`Добавлено: ${exOf(el.dataset.ex).n}`); });
      draw();
    },
  });
}

// ---------- тренировка
function startWorkout(plan, dayIdx) {
  const day = plan.days[dayIdx]; if (!day) return;
  const t0 = Date.now();
  const items = day.items.map(it => {
    const e = exOf(it.ex) || { u: 'time', n: it.ex, m: '', d: '' };
    const n = D.setsOf(it.scheme), prev = lastSets(it.ex), reps = D.repsOf(it.scheme);
    const sets = Array.from({ length: n }, (_, j) => ({ w: prev[j]?.w ?? prev[prev.length - 1]?.w ?? (e.u === 'band' ? 1 : null), r: prev[j]?.r ?? (reps || null), done: false }));
    return { ex: it.ex, scheme: it.scheme, u: e.u, sets, prev };
  });
  let rest = 0, restT = null, elapsedT = null, box;
  const unit = { kg: 'кг', band: '', time: '', reps: '' };
  const row = (it, i, s, j) => {
    const done = s.done ? 'bg-primary text-on-primary' : 'bg-subtle text-muted';
    const check = `<button type="button" class="w-9 h-9 rounded-full flex items-center justify-center ${done}" data-done="${i}:${j}">${ic('check', 'text-[20px]')}</button>`;
    if (it.u === 'time') return `<div class="flex items-center gap-3 py-1"><span class="w-6 text-label text-muted font-mono">${j + 1}</span><span class="flex-1 text-sm2 text-muted">${esc(it.scheme)}</span>${check}</div>`;
    const w = it.u === 'band'
      ? `<select class="inp !py-1 !w-[130px]" data-w="${i}:${j}">${D.BANDS.map((n, k) => `<option value="${k + 1}" ${(s.w || 1) === k + 1 ? 'selected' : ''}>${n}</option>`).join('')}</select>`
      : it.u === 'kg' ? `<input class="inp !py-1 !w-[72px] text-center font-mono" inputmode="decimal" data-w="${i}:${j}" value="${s.w ?? ''}" placeholder="кг">` : '';
    return `<div class="flex items-center gap-2 py-1 sp-set"><span class="w-6 text-label text-muted font-mono">${j + 1}</span>${w}${it.u === 'kg' ? '<span class="text-muted">×</span>' : ''}<input class="inp !py-1 !w-[64px] text-center font-mono" inputmode="numeric" data-r="${i}:${j}" value="${s.r ?? ''}" placeholder="повт."><span class="flex-1"></span>${check}</div>`;
  };
  const html = () => `<div class="p-5 flex flex-col gap-4">
    <div class="flex items-start justify-between gap-3"><div><div class="text-label text-muted">${esc(plan.name)}</div><div class="text-h1">${esc(day.name)}</div></div>
      <div class="flex items-center gap-2"><span class="pill t-lavender font-mono" data-elapsed>0:00</span><span class="pill t-sage font-mono hidden" data-rest></span></div></div>
    ${items.map((it, i) => { const e = exOf(it.ex) || { n: it.ex, m: '', d: '' }; return `<div class="rounded-2xl border border-line p-4">
      <div class="flex items-start justify-between gap-2"><div><div class="text-title">${i + 1}. ${esc(e.n)}</div><div class="text-label text-muted">${esc(e.m)} · ${esc(it.scheme)}</div></div></div>
      ${fig(it.ex, 'yf-wide')}<details class="mt-1"><summary class="text-label text-primary cursor-pointer">Как делать</summary><div class="text-sm2 pt-1">${esc(e.d)}</div></details>
      ${it.prev.length && it.u !== 'time' ? `<div class="text-label text-muted mt-1">Прошлый раз: ${it.prev.map(s => it.u === 'band' ? `${D.BANDS[(s.w || 1) - 1]} × ${s.r || '—'}` : `${s.w != null ? fmtN(s.w) + '×' : ''}${s.r || '—'}`).join(', ')}</div>` : ''}
      <div class="mt-2">${it.sets.map((s, j) => row(it, i, s, j)).join('')}</div></div>`; }).join('')}
    <label><span class="lbl">Заметка</span><textarea class="inp" rows="2" data-note placeholder="Как прошло?"></textarea></label>
    <div class="flex justify-between gap-2"><button class="btn-ghost" data-x="no">Отмена</button><button class="btn-primary" data-x="fin">${ic('flag', 'text-[18px]', true)}Завершить</button></div></div>`;
  const tick = () => { const el = box?.querySelector('[data-elapsed]'); if (!el) return; const s = Math.floor((Date.now() - t0) / 1000); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const showRest = () => { const el = box?.querySelector('[data-rest]'); if (!el) return; if (rest > 0) { el.classList.remove('hidden'); el.textContent = `Отдых ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`; } else el.classList.add('hidden'); };
  const startRest = () => { rest = 60; showRest(); clearInterval(restT); restT = setInterval(() => { rest--; showRest(); if (rest <= 0) { clearInterval(restT); } }, 1000); };
  modal(html(), {
    width: 620, onClose: () => { clearInterval(restT); clearInterval(elapsedT); },
    bind: (b, close) => {
      box = b; elapsedT = setInterval(tick, 1000);
      const at = (v) => v.split(':').map(Number);
      b.addEventListener('input', (e) => {
        const t = e.target;
        if (t.dataset.w) { const [i, j] = at(t.dataset.w); items[i].sets[j].w = t.tagName === 'SELECT' ? +t.value : num(t.value); }
        if (t.dataset.r) { const [i, j] = at(t.dataset.r); items[i].sets[j].r = num(t.value); }
      });
      b.addEventListener('click', (e) => {
        const d = e.target.closest('[data-done]');
        if (d) { const [i, j] = at(d.dataset.done), s = items[i].sets[j]; s.done = !s.done; d.className = d.className.replace(/bg-primary text-on-primary|bg-subtle text-muted/, s.done ? 'bg-primary text-on-primary' : 'bg-subtle text-muted'); if (s.done && items[i].u !== 'time') startRest(); else if (!s.done) { /* оставляем таймер */ } return; }
        if (e.target.closest('[data-x=no]')) { close(); return; }
        if (e.target.closest('[data-x=fin]')) finish(close);
      });
    },
  });
  async function finish(close) {
    const done = items.flatMap(it => it.sets.filter(s => s.done).map(s => ({ ex: it.ex, w: it.u === 'time' ? null : s.w, r: it.u === 'time' ? null : s.r, u: it.u, done: true })));
    if (!done.length && !(await confirmBox('Ни один подход не отмечен. Сохранить тренировку как выполненную?', 'Сохранить'))) return;
    const prs = [];
    const prevBest = {};
    for (const l of logs()) for (const s of (l.sets || [])) if (s.w) prevBest[s.ex] = Math.max(prevBest[s.ex] || 0, s.w);
    const cur = {};
    for (const s of done) if (s.w && s.u === 'kg') cur[s.ex] = Math.max(cur[s.ex] || 0, s.w);
    for (const [ex, w] of Object.entries(cur)) if (prevBest[ex] && w > prevBest[ex]) prs.push(`${exOf(ex).n}: ${fmtN(w)} кг`);
    const log = {
      date: today(), ts: Date.now(), planId: plan.id, planName: plan.name, dayName: day.name, dayIdx,
      kind: plan.kind || (exOf(day.items[0]?.ex)?.p) || 'gym', minutes: Math.max(1, Math.round((Date.now() - t0) / 60000)),
      sets: done, note: box.querySelector('[data-note]').value.trim(), prs,
    };
    S.put('sportlog', log);
    if (plan.id && !String(plan.id).startsWith('prog:')) { const s = S.settings(); s.sportActive = plan.id; S.put('settings', s, true); }
    tickSportHabit(); close();
    toast(prs.length ? `🏆 Новый рекорд! ${prs[0]}` : 'Тренировка сохранена 💪', { ms: 4200 });
  }
}

function quickLog() {
  modal(`<form class="p-6 flex flex-col gap-4"><div class="text-h2">Отметить тренировку</div>
    <div class="flex flex-wrap gap-2" data-kinds>${Object.keys(kindName).map(k => `<span class="sp-chip ${k === 'yoga' ? 'on' : ''}" data-k="${k}">${ic(kindIcon[k], 'text-[18px]')}${kindName[k]}</span>`).join('')}</div>
    <div class="grid grid-cols-2 gap-3"><label><span class="lbl">Дата</span><input type="date" name="date" class="inp" value="${today()}"></label><label><span class="lbl">Минут</span><input type="number" name="min" min="1" class="inp" value="30"></label></div>
    <label><span class="lbl">Заметка</span><input name="note" class="inp" placeholder="Необязательно"></label>
    <div class="flex justify-end gap-2"><button type="button" class="btn-ghost" data-x="no">Отмена</button><button class="btn-primary">Сохранить</button></div></form>`, {
    width: 460, bind: (b, close) => {
      let kind = 'yoga';
      b.querySelector('[data-kinds]').addEventListener('click', e => { const c = e.target.closest('[data-k]'); if (!c) return; kind = c.dataset.k; b.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x === c)); });
      b.querySelector('[data-x=no]').onclick = close;
      b.querySelector('form').onsubmit = (e) => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
        S.put('sportlog', { date: f.date || today(), ts: new Date((f.date || today()) + 'T12:00:00').getTime(), kind, dayName: kindName[kind], minutes: +f.min || 0, sets: [], note: f.note, prs: [] });
        if ((f.date || today()) === today()) tickSportHabit();
        close(); toast('Тренировка отмечена');
      };
    },
  });
}

// ---------- прогресс
const MEAS = [['weight', 'Вес, кг'], ['waist', 'Талия, см'], ['hips', 'Бёдра, см'], ['chest', 'Грудь, см'], ['arm', 'Рука, см'], ['thigh', 'Бедро, см']];
function bodyModal() {
  const bs = bodies(), prev = bs[bs.length - 1] || {};
  modal(`<form class="p-6 flex flex-col gap-4"><div class="text-h2">Замер</div>
    <label><span class="lbl">Дата</span><input type="date" name="date" class="inp" value="${today()}"></label>
    <div class="grid grid-cols-2 gap-3">${MEAS.map(([k, n]) => `<label><span class="lbl">${n}</span><input name="${k}" inputmode="decimal" class="inp font-mono" placeholder="${prev[k] ? fmtN(prev[k]) : ''}" ${k === 'weight' ? 'autofocus' : ''}></label>`).join('')}</div>
    <label><span class="lbl">Целевой вес, кг (необязательно)</span><input name="goal" inputmode="decimal" class="inp font-mono" value="${S.settings().sportGoalWeight ?? ''}"></label>
    <div class="flex justify-end gap-2"><button type="button" class="btn-ghost" data-x="no">Отмена</button><button class="btn-primary">Сохранить</button></div></form>`, {
    width: 440, bind: (b, close) => {
      b.querySelector('[data-x=no]').onclick = close;
      b.querySelector('form').onsubmit = (e) => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const date = f.date || today();
        const cur = S.get('bodylog', date) || { id: date, date };
        MEAS.forEach(([k]) => { const v = num(f[k]); if (v != null && v > 0) cur[k] = v; });
        S.put('bodylog', cur);
        const g = num(f.goal); const s = S.settings(); if (g && g > 0) s.sportGoalWeight = g; else if (!f.goal) delete s.sportGoalWeight; S.put('settings', s, true);
        close(); toast('Замер сохранён');
      };
    },
  });
}

function progressHtml() {
  const bs = bodies(), ws = bs.filter(b => b.weight), goal = S.settings().sportGoalWeight;
  const cur = ws[ws.length - 1], st = ws[0];
  const d30 = (() => { if (!cur) return null; const ref = ws.filter(b => b.date <= addDays(cur.date, -28)).pop() || st; return ref && ref !== cur ? cur.weight - ref.weight : null; })();
  let gp = null; if (goal && cur && st && st.weight !== goal) gp = clamp((cur.weight - st.weight) / (goal - st.weight), 0, 1);
  const weightCard = `<div class="card p-6 flex flex-col gap-3">
    <div class="flex items-center justify-between flex-wrap gap-2"><div><h3 class="h-title">Вес</h3>${cur ? `<div class="flex items-baseline gap-2 mt-1"><span class="text-display font-mono">${fmtN(cur.weight)}</span><span class="text-muted">кг</span>${d30 != null ? `<span class="pill ${d30 <= 0 ? 't-sage' : 't-peach'}">${d30 > 0 ? '+' : ''}${fmtN(d30)} кг за месяц</span>` : ''}</div>` : '<div class="text-muted text-sm2 mt-1">Запишите первый замер</div>'}</div>
      <button class="btn-primary" data-act="sp-body">${ic('add', 'text-[18px]')}Записать замер</button></div>
    ${lineChart(ws.map(b => ({ k: b.date, y: b.weight })), { color: '#38BDF8', goal: goal || null, unit: 'кг' })}
    ${gp != null ? `<div><div class="flex justify-between text-label text-muted mb-1"><span>Старт ${fmtN(st.weight)} кг</span><span>Цель ${fmtN(goal)} кг · ${Math.round(gp * 100)}%</span></div><div class="h-2.5 rounded-full bg-subtle overflow-hidden"><div class="h-full rounded-full bg-primary" style="width:${gp * 100}%"></div></div></div>` : ''}
    ${(() => { const rows = MEAS.slice(1).filter(([k]) => bs.some(b => b[k])); if (!rows.length) return ''; return `<div class="grid grid-cols-2 @3xl:grid-cols-5 gap-2 pt-1">${rows.map(([k, n]) => { const arr = bs.filter(b => b[k]); const a = arr[0][k], z = arr[arr.length - 1][k], dd = z - a; return `<div class="rounded-xl bg-subtle/60 p-3"><div class="text-label text-muted">${n}</div><div class="font-mono text-title">${fmtN(z)}</div><div class="text-[11px] ${dd === 0 ? 'text-muted' : dd < 0 ? 'text-sage' : 'text-peach'}">${arr.length > 1 ? `${dd > 0 ? '+' : ''}${fmtN(dd)} с начала` : 'первый замер'}</div></div>`; }).join('')}</div>`; })()}
  </div>`;
  // рабочие веса
  const exIds = [...new Set(logs().flatMap(l => (l.sets || []).filter(s => s.w || s.r).map(s => s.ex)))].filter(id => exOf(id) && exOf(id).u !== 'time');
  const sel = exIds.includes(ui.sportEx) ? ui.sportEx : exIds[0];
  const hist = sel ? exHistory(sel) : [];
  const e = sel && exOf(sel), unitBand = e?.u === 'band';
  const prs = exIds.filter(id => exOf(id).u === 'kg').map(id => { const h = exHistory(id); const m = Math.max(...h.map(x => x.y)); return { id, m, k: h.find(x => x.y === m).k }; }).sort((a, b) => (a.k < b.k ? 1 : -1)).slice(0, 8);
  const liftsCard = `<div class="card p-6 flex flex-col gap-3">
    <div class="flex items-center justify-between gap-2 flex-wrap"><h3 class="h-title">Рабочие веса</h3>
      ${exIds.length ? `<select class="inp !w-auto max-w-[280px]" data-change="sp-ex">${exIds.map(id => `<option value="${id}" ${id === sel ? 'selected' : ''}>${esc(exOf(id).n)}</option>`).join('')}</select>` : ''}</div>
    ${sel ? lineChart(hist.map(h => ({ k: h.k, y: h.y })), { color: '#A78BFA', unit: unitBand ? '' : e.u === 'reps' ? 'повт.' : 'кг', fmt: unitBand ? (v) => D.BANDS[Math.round(v) - 1] || '' : undefined })
      : `<div class="text-muted text-sm2 py-10 text-center">Здесь появится график: записывайте веса (или силу резинки) во время тренировок.</div>`}
    ${sel ? `<div class="flex flex-col">${hist.slice(-5).reverse().map(h => `<div class="flex items-center gap-3 py-1.5 border-b border-line/60 last:border-0 text-sm2"><span class="w-20 text-muted">${fmtShort(h.k)}</span><span class="flex-1 font-mono">${h.sets.map(s => unitBand ? `${D.BANDS[(s.w || 1) - 1][0]}×${s.r || '—'}` : `${s.w != null ? fmtN(s.w) + '×' : ''}${s.r || '—'}`).join('  ')}</span></div>`).join('')}</div>` : ''}
  </div>`;
  const prCard = `<div class="card p-6 flex flex-col gap-2"><h3 class="h-title">Личные рекорды</h3>${prs.map(p => `<div class="flex items-center gap-3 py-1.5 border-b border-line/60 last:border-0"><span class="w-8 h-8 rounded-xl t-sand flex items-center justify-center">🏆</span><div class="flex-1 min-w-0"><div class="text-sm2 truncate">${esc(exOf(p.id).n)}</div><div class="text-label text-muted">${fmtShort(p.k)}</div></div><span class="font-mono text-title">${fmtN(p.m)} кг</span></div>`).join('') || '<div class="text-muted text-sm2 py-6 text-center">Рекорды появятся после тренировок с весами</div>'}</div>`;
  // тренировки
  const ws0 = weekStart();
  const weeks = Array.from({ length: 10 }, (_, i) => addDays(ws0, -7 * (9 - i)));
  const counts = weeks.map(w => weekCount(w));
  const month = logs().filter(l => l.date >= addDays(today(), -29));
  const byKind = Object.entries(logs().reduce((a, l) => (a[l.kind] = (a[l.kind] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1]);
  const trainCard = `<div class="card p-6 flex flex-col gap-4"><div class="flex items-center justify-between"><h3 class="h-title">Тренировки по неделям</h3><span class="text-label text-muted">цель — ${weeklyGoal()} в неделю</span></div>
    ${bars(counts, weeks.map(w => fmtShort(w).replace(/ .+/, '')), { h: 140, max: Math.max(weeklyGoal(), ...counts) })}
    <div class="grid grid-cols-2 @3xl:grid-cols-4 gap-2"><div class="rounded-xl bg-subtle/60 p-3"><div class="text-label text-muted">Всего</div><div class="text-h2 font-mono">${logs().length}</div></div>
      <div class="rounded-xl bg-subtle/60 p-3"><div class="text-label text-muted">За 30 дней</div><div class="text-h2 font-mono">${month.length}</div></div>
      <div class="rounded-xl bg-subtle/60 p-3"><div class="text-label text-muted">Минут за 30 дней</div><div class="text-h2 font-mono">${month.reduce((s, l) => s + (l.minutes || 0), 0)}</div></div>
      <div class="rounded-xl bg-subtle/60 p-3"><div class="text-label text-muted">Чаще всего</div><div class="text-h2">${byKind[0] ? kindName[byKind[0][0]] || '—' : '—'}</div></div></div></div>`;
  return `<div class="grid grid-cols-12 gap-5"><div class="col-span-12 @5xl:col-span-12">${weightCard}</div>
    <div class="col-span-12 @5xl:col-span-8">${liftsCard}</div><div class="col-span-12 @5xl:col-span-4">${prCard}</div>
    <div class="col-span-12">${trainCard}</div></div>`;
}

// ---------------------------------------------------------------- вид
export default {
  html() {
    const tab = ui.sportTab || 'home';
    const body = { home: homeHtml, pick: pickHtml, programs: programsHtml, plans: plansHtml, progress: progressHtml }[tab]();
    return `<div class="p-6 max-w-[1500px] mx-auto flex flex-col gap-5 fade-in">
      <div class="sp-tabs self-start">${TABS.map(([id, n, i]) => `<button class="${id === tab ? 'on' : ''}" data-act="sp-tab" data-t="${id}"><span class="inline-flex items-center gap-1.5">${ic(i, 'text-[18px]')}${n}</span></button>`).join('')}</div>
      ${body}</div>`;
  },
};

export function sportContext() {
  const ls = logs().slice(-8), ws = bodies().filter(b => b.weight).slice(-6);
  return ['Открыт раздел «Спорт».', `Планы: ${plans().map(p => `${p.name} (${p.days.length} дн.)`).join('; ') || 'нет'}.`,
    `Тренировок за неделю: ${weekCount(weekStart())} из ${weeklyGoal()}.`,
    ws.length ? 'Вес: ' + ws.map(b => `${b.date} ${b.weight} кг`).join(', ') + (S.settings().sportGoalWeight ? `, цель ${S.settings().sportGoalWeight} кг` : '') : 'Вес не записан.',
    'Последние тренировки:', ...ls.map(l => `- ${l.date} ${l.dayName || ''}${l.minutes ? ` ${l.minutes} мин` : ''}${(l.sets || []).length ? ': ' + l.sets.slice(0, 8).map(s => `${exOf(s.ex)?.n || s.ex} ${s.w ?? ''}×${s.r ?? ''}`).join(', ') : ''}`)].join('\n');
}

// ---------------------------------------------------------------- действия
act('sp-tab', (el) => setUI({ sportTab: el.dataset.t }));
act('sp-place', (el) => setUI({ sportPlace: el.dataset.v }));
act('sp-goal-pick', (el) => setUI({ sportGoal: el.dataset.v }));
act('sp-kind', (el) => setUI({ sportKind: el.dataset.v }));
act('sp-prog', (el) => progModal(el.dataset.id));
act('sp-goal', (el) => { const s = S.settings(); s.sportWeekly = clamp(weeklyGoal() + +el.dataset.d, 1, 14); S.put('settings', s); });
act('sp-quick', quickLog);
act('sp-body', bodyModal);
act('sp-plan-new', () => planEditor(null));
act('sp-plan-edit', (el) => planEditor(el.dataset.id));
act('sp-plan-main', (el) => { const s = S.settings(); s.sportActive = el.dataset.id; S.put('settings', s); });
act('sp-plan-del', async (el) => { const p = S.get('sportplans', el.dataset.id); if (p && await confirmBox(`Удалить план «${p.name}»? История тренировок сохранится.`)) { const c = JSON.parse(JSON.stringify(p)); S.del('sportplans', p.id); toast('План удалён', { undo: () => S.put('sportplans', c) }); } });
act('sp-log-del', async (el) => { const l = S.get('sportlog', el.dataset.id); if (l && await confirmBox('Удалить тренировку из истории?')) { const c = JSON.parse(JSON.stringify(l)); S.del('sportlog', l.id); toast('Удалено', { undo: () => S.put('sportlog', c) }); } });
act('sp-start', (el) => { const p = S.get('sportplans', el.dataset.plan); if (p) startWorkout(p, +el.dataset.day); });
act('sp-start-prog', (el) => { const p = D.programOf(el.dataset.id); if (p) startWorkout({ id: 'prog:' + p.id, name: p.n, kind: p.kind, days: p.days }, +el.dataset.day); });
act('sp-ex', (el) => setUI({ sportEx: el.value }));
act('sp-pick-make', () => {
  const place = ui.sportPlace || 'band', goals = D.GOALS_BY_PLACE[place], goal = goals.includes(ui.sportGoal) ? ui.sportGoal : goals[0];
  const res = D.best(place, goal, 4);
  const pl = S.put('sportplans', { name: `${D.goalOf(goal).n} · ${D.placeOf(place).n.toLowerCase()}`, kind: place, days: [{ name: 'Тренировка', items: res.map(e => ({ ex: e.id, scheme: e.s })) }], order: Date.now() });
  const s = S.settings(); s.sportActive = pl.id; S.put('settings', s, true); S.emit();
  toast('План создан — он в «Мои планы»', { action: { label: 'Открыть', fn: () => setUI({ sportTab: 'plans' }) } });
});
act('sp-add-ex', (el) => {
  const ex = el.dataset.ex, ps = plans();
  if (!ps.length) { const pl = S.put('sportplans', { name: 'Мой план', kind: exOf(ex).p, days: [{ name: 'Тренировка 1', items: [{ ex, scheme: exOf(ex).s }] }], order: Date.now() }); const s = S.settings(); s.sportActive = pl.id; S.put('settings', s, true); S.emit(); toast('Создан план «Мой план»'); return; }
  const items = [];
  for (const p of ps) p.days.forEach((d, i) => items.push({ icon: 'playlist_add', label: `${p.name} → ${d.name}`, onClick: () => { d.items.push({ ex, scheme: exOf(ex).s }); S.put('sportplans', p); toast('Добавлено в план'); } }));
  menu(el, [{ header: 'Добавить в план' }, ...items]);
});
