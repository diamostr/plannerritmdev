import * as S from './store.js';
import { esc, today, fmtLong, nowMin, toMin, fmtShort, addDays, MOD } from './util.js';
import { actions, act, ic, ui, setUI, saveUI, modal, menu, closeMenu, closeTopModal, hasModal, toast, taskModal, eventModal, projectModal, navigate, promptBox } from './ui.js';
import * as timer from './timer.js';
import * as AI from './ai.js';
import { bunny } from './mascot.js';
import { avatar, refresh as refreshProfile } from './profile.js';
import { THEMES, themeOf, applyGlass, applySpectrum } from './themes.js';
import { applyAnimationPhase } from './animation-theme.js';
import { isTouch } from './touch.js';
import { checkHabitReminders } from './reminders.js';
import { checkUpdate, updBadge } from './update.js';
import today_ from './views/today.js';
import calendar from './views/calendar.js';
import tasksView from './views/tasks.js';
import mindmap from './views/mindmap.js';
import habitsView from './views/habits.js';
import goalsView from './views/goals.js';
import journal from './views/journal.js';
import focus from './views/focus.js';
import practices from './views/practices.js';
import review from './views/review.js';
import settingsView from './views/settings.js';
import sportView from './views/sport.js';

const ROUTES = {
  today: { v: today_, name: 'Сегодня', icon: 'wb_sunny' },
  calendar: { v: calendar, name: 'Календарь', icon: 'calendar_month' },
  tasks: { v: tasksView, name: 'Задачи', icon: 'check_box' },
  mindmap: { v: mindmap, name: 'Майндмап', icon: 'account_tree' },
  habits: { v: habitsView, name: 'Привычки', icon: 'autorenew' },
  goals: { v: goalsView, name: 'Цели', icon: 'flag' },
  journal: { v: journal, name: 'Дневник', icon: 'book_2' },
  practices: { v: practices, name: 'Практики', icon: 'self_improvement' },
  sport: { v: sportView, name: 'Спорт', icon: 'fitness_center' },
  focus: { v: focus, name: 'Фокус', icon: 'timer', hidden: true },
  review: { v: review, name: 'Обзор недели', icon: 'insights' },
  settings: { v: settingsView, name: 'Настройки', icon: 'settings', hidden: true },
};
const route = () => { const r = (location.hash.replace(/^#\/?/, '') || 'today').split('?')[0]; return ROUTES[r] ? r : 'today'; };

// ---------- theme ----------
function applyTheme() {
  const t = S.settings().theme || 'light';
  THEMES.forEach(x => { if (x.id !== 'light') document.documentElement.classList.toggle(x.id, t === x.id); });
  if (t === 'aurora' || t === 'animation') document.documentElement.classList.add('dark');
  applyAnimationPhase(document.documentElement, t, S.settings().animationMode);
  applyGlass(t, S.settings().glassHue);
  applySpectrum(t, S.settings().spectrumHue);
  try { localStorage.setItem('ritm-theme', t); } catch (e) { }
  setTimeout(syncBars, 60);
}
// Android: paint the system bars in the page colour
function syncBars() {
  if (!window.RitmAndroid) return;
  try {
    const bg = getComputedStyle(document.body).backgroundColor, m = bg.match(/[\d.]+/g) || [0, 0, 0];
    const lum = (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255;
    window.RitmAndroid.setBars(bg, lum > 0.55);
  } catch (e) { }
}
window.__ritmBack = () => {
  if (document.querySelector('[data-rem]')) return false;
  closeMenu(); // a menu is closed together with the next step below, no matter
  if (closeTopModal()) return true;
  if (AI.closeChat()) return true;
  if (ui.sidebarWide) { setUI({ sidebarWide: false }); return true; }
  if (ui.openTask) { setUI({ openTask: null }); return true; }
  if (route() !== 'today') { navigate('today'); return true; }
  return false;
};
function logoGlyph(t) {
  if (t === 'aurora' || t === 'liquid') return ic('auto_awesome', 'text-[20px]', true);
  if (t === 'tiffany') return ic('diamond', 'text-[20px]');
  if (t === 'atlas') return ic('explore', 'text-[20px]');
  if (t === 'spectrum') return ic('palette', 'text-[20px]');
  if (t === 'oldmoney') return '<span class="font-serif-om text-[19px] leading-none">Р</span>';
  return ic('eco', 'text-[20px]', true);
}
function logo(t, size) {
  if (t === 'kawaii') return `<span class="logo-bunny">${bunny('happy', size)}</span>`;
  return `<span class="logo-mark w-8 h-8 rounded bg-primary-c text-on-primary-c inline-flex items-center justify-center">${t === 'aurora' || t === 'liquid' ? ic('auto_awesome', 'text-[18px]', true) : t === 'tiffany' ? ic('diamond', 'text-[18px]') : t === 'atlas' ? ic('explore', 'text-[18px]') : t === 'spectrum' ? ic('palette', 'text-[18px]') : t === 'oldmoney' ? '<span class="font-serif-om text-[18px] leading-none">Р</span>' : ic('eco', 'text-[18px]', true)}</span>`;
}
const KAWAII_LINES = ['Мяу! Ты молодец ♡', 'Мур… не забывай отдыхать', 'Выпей водички, мяу 💧', 'Маленький шаг — тоже шаг 🐾', 'Я в тебя верю, мур!', 'Улыбнись ♡', 'Потянись, как котик 🐾'];
act('theme', (el) => { const s = S.settings(); s.theme = el.dataset.v; S.put('settings', s); applyTheme(); refreshProfile(); });

// ---------- shell ----------
// touch tablet held upright: the menu is a narrow icon rail, the full menu slides over the page
const portraitTouch = () => isTouch && innerWidth < 900;
function sidebar(r) {
  if (!portraitTouch()) return sidebarImpl(r, !!ui.sidebarMini);
  return sidebarImpl(r, true) + (ui.sidebarWide ? `<div class="fixed inset-0 z-40 flex"><div class="h-full shadow-pop">${sidebarImpl(r, false)}</div><div class="flex-1 bg-black/30" data-act="sidebar-toggle"></div></div>` : '');
}
function sidebarImpl(r, mini) { // only the collapse button changes the menu size
  const s = S.settings();
  const lateCount = S.tasks().filter(t => !S.isDone(t) && t.due && t.due <= today()).length;
  if (mini) {
    return `<aside class="w-[72px] shrink-0 h-full bg-sidebar border-r border-line flex flex-col items-center py-4 gap-2">
      <div class="relative mb-2"><button class="w-10 h-10 rounded bg-primary-c text-on-primary-c flex items-center justify-center overflow-hidden" data-act="sidebar-toggle" title="Развернуть меню">${S.settings().theme === 'kawaii' ? bunny('happy', 40) : logoGlyph(S.settings().theme)}</button>${updBadge(true)}</div>
      <button class="icon-btn" data-act="search" title="Поиск (${MOD}+K)">${ic('search')}</button>
      <div class="h-2"></div>
      ${Object.entries(ROUTES).filter(([, x]) => !x.hidden).map(([k, x]) => { const on = k === r || (k === 'practices' && r === 'focus'); return `<a data-go="${k}" title="${x.name}" class="w-10 h-10 rounded-md flex items-center justify-center ${on ? 'bg-card border border-line shadow-soft text-ink' : 'text-muted hover:bg-card/70'}">${ic(x.icon, '', on)}</a>`; }).join('')}
      <div class="w-8 border-t border-line my-2"></div>
      ${S.projects().map(p => `<button class="w-6 h-6 flex items-center justify-center" title="${esc(p.name)}" data-act="open-project" data-id="${p.id}"><span class="w-2.5 h-2.5 rounded-full d-${p.color}"></span></button>`).join('')}
      <div class="flex-1"></div>
      <a data-go="settings" class="icon-btn" title="Настройки">${ic('settings')}</a>
    </aside>`;
  }
  return `<aside class="w-[216px] shrink-0 h-full bg-sidebar border-r border-line flex flex-col p-4 gap-5 overflow-y-auto scroll-thin">
    <div class="flex items-center justify-between px-1">
      <div class="flex items-center gap-2">${logo(s.theme, 38)}<span class="text-h2">Ритм</span>${updBadge()}</div>
      <button class="icon-btn !w-8 !h-8" data-act="sidebar-toggle" title="Свернуть меню">${ic('left_panel_close', 'text-[20px]')}</button>
    </div>
    <button class="flex items-center gap-2 h-9 px-3 rounded-md border border-line bg-card text-muted text-sm2 hover:border-outline" data-act="search">${ic('search', 'text-[18px]')}<span class="flex-1 text-left">Поиск…</span><span class="kbd-hint text-[11px] font-mono bg-subtle rounded px-1.5 py-0.5">${MOD} K</span></button>
    <nav class="flex flex-col gap-1">
      ${Object.entries(ROUTES).filter(([, x]) => !x.hidden).map(([k, x]) => { const on = k === r || (k === 'practices' && r === 'focus'); return `<a data-go="${k}" class="nav-item ${on ? 'on' : ''}">${ic(x.icon, 'text-[20px]', on)}<span class="flex-1 truncate">${x.name}</span>${k === 'tasks' && lateCount ? `<span class="text-[11px] font-semibold rounded-full bg-peach-t text-on-peach-t px-2">${lateCount}</span>` : ''}${k === 'practices' && timer.T.running ? `<span class="text-[11px] font-mono text-primary" data-timer>${timer.fmt(timer.left())}</span>` : ''}</a>`; }).join('')}
    </nav>
    <div class="border-t border-line pt-4">
      ${(() => { const ps = S.projects(); const fold = ps.length > 3; const open = !fold || ui.projectsOpen; return `
      ${fold ? `<button class="w-full flex items-center gap-1 px-3 text-label text-muted hover:text-ink mb-2" data-act="projects-fold" title="${open ? 'Свернуть' : 'Показать все проекты'}"><span class="flex-1 text-left">Проекты</span><span class="font-mono">${open ? '' : ps.length}</span>${ic(open ? 'expand_less' : 'expand_more', 'text-[18px]')}</button>` : `<div class="px-3 text-label text-muted mb-2">Проекты</div>`}
      <div class="flex flex-col gap-0.5">
        ${ps.filter(p => open || (r === 'tasks' && ui.taskProject === p.id)).map(p => {
          const n = S.tasks().filter(t => t.projectId === p.id && !S.isDone(t)).length;
          return `<div class="group flex items-center gap-3 px-3 h-8 rounded-md hover:bg-card/70 cursor-pointer text-body ${r === 'tasks' && ui.taskProject === p.id ? 'bg-card/80 font-semibold' : ''}" data-act="open-project" data-id="${p.id}">
            <span class="w-2.5 h-2.5 rounded-full d-${p.color}"></span><span class="flex-1 truncate">${esc(p.name)}</span>
            <span class="text-label text-muted group-hover:hidden">${n || ''}</span>
            <button class="hidden group-hover:inline-flex text-muted hover:text-ink" data-act="edit-project" data-id="${p.id}" title="Изменить">${ic('more_horiz', 'text-[18px]')}</button></div>`;
        }).join('')}
        ${open ? `<button class="flex items-center gap-3 px-3 h-8 rounded-md text-muted hover:text-ink hover:bg-card/70 text-body" data-act="new-project">${ic('add', 'text-[18px]')}Новый проект</button>` : ''}
      </div>`; })()}
    </div>
    <div class="flex-1"></div>
    ${s.theme === 'kawaii' ? `<div class="kawaii-buddy hidden [@media(min-height:980px)]:flex items-end gap-2 px-1" data-act="buddy">${bunny('happy', 56, 'buddy-hop')}<div class="speech">${KAWAII_LINES[new Date().getHours() % KAWAII_LINES.length]}</div></div>` : ''}
    <div class="flex items-center justify-between border-t border-line pt-4 px-1">
      <a data-go="settings" class="flex items-center gap-2 text-muted hover:text-ink text-body ${r === 'settings' ? 'text-ink font-semibold' : ''}">${ic('settings', 'text-[20px]')}Настройки</a>
    </div>
  </aside>`;
}

function topbar(r) {
  const unread = notifications().filter(n => !n.read).length;
  const titles = { tasks: 'Задачи', habits: ui.habitsTitle || 'Привычки и цели' };
  return `<header class="@container h-16 shrink-0 flex items-center justify-between gap-3 px-6 border-b border-line bg-surface/80 backdrop-blur sticky top-0 z-20">
    <div class="flex items-baseline gap-4 min-w-0"><h1 class="text-h1 truncate">${titles[r] || ROUTES[r].name}</h1><span class="text-sm2 text-muted whitespace-nowrap hidden @3xl:inline">${fmtLong(today())}</span>${S.isOffline() ? `<button class="pill t-peach" data-act="retry-conn" title="Изменения сохраняются на этом устройстве и запишутся, когда связь вернётся. Нажмите, чтобы переподключиться. Если не получается — закройте «Ритм» полностью (⌘Q) и откройте снова">${ic('cloud_off', 'text-[14px]')}нет связи — нажмите, чтобы переподключиться</button>` : ''}</div>
    <div class="flex items-center gap-2">
      ${timer.T.running && r !== 'focus' ? `<a data-go="focus" class="pill t-sage !py-1.5 !px-3 font-mono">${ic('timer', 'text-[16px]')}<span data-timer>${timer.fmt(timer.left())}</span></a>` : ''}
      <button class="btn-primary !h-10 !px-4 @3xl:!px-5" data-act="create-menu">${ic('add', 'text-[20px]')}<span class="hidden @3xl:inline">Создать</span></button>
      <button class="icon-btn ${AI.isChatOpen() ? '!bg-primary-c !text-on-primary-c' : ''}" data-act="ai-open" title="Ассистент ИИ — видит текущий экран">${ic('auto_awesome', '', AI.isChatOpen())}</button>
      <button class="icon-btn relative" data-act="notifications" title="Уведомления">${ic('notifications')}${unread ? `<span class="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-now"></span>` : ''}</button>
      <button class="icon-btn" data-act="quick-capture" title="Быстрая мысль (${MOD}+Shift+Space)">${ic('edit_note')}</button>
      <button class="ml-1 rounded-full flex items-center gap-2 pl-0.5 pr-0.5 @4xl:pr-3 h-10 border border-line bg-card hover:border-outline transition" data-act="profile-open" title="Профиль и оформление">${avatar(S.settings(), 34)}<span class="hidden @4xl:inline text-sm2 font-semibold max-w-[120px] truncate">${esc(S.settings().name || 'Профиль')}</span>${ic('expand_more', 'hidden @4xl:inline text-[18px] text-muted')}</button>
    </div>
  </header>`;
}

let lastRoute = null, lastHash = null, dragT = null, lastOpenTask = null;
function render() {
  const app = document.getElementById('app');
  if (window.__drag) { clearTimeout(dragT); dragT = setTimeout(render, 400); return; }
  const ae = document.activeElement;
  // don't re-render under the user's fingers while typing
  if (route() === lastRoute && location.hash === lastHash && ae && app.contains(ae) && (ae.matches('input:not([type=checkbox]):not([type=range]):not([type=radio]), textarea, [contenteditable=true]')) && !ae.dataset.rerender) {
    pendingRender = true; return;
  }
  pendingRender = false;
  const refocus = ae && ae.dataset && ae.dataset.rerender && ae.dataset.refocus;
  const r = route();
  const view = ROUTES[r].v;
  const main = app.querySelector('#main');
  const scrolls = {};
  if (main && lastRoute === r) app.querySelectorAll('[data-keep-scroll]').forEach(el => { scrolls[el.dataset.keepScroll] = [el.scrollTop, el.scrollLeft]; });
  const mainScroll = main && lastRoute === r ? main.scrollTop : 0;
  app.innerHTML = `<div class="flex h-full transition-[padding] ${AI.isChatOpen() && innerWidth >= 1280 ? 'pr-[440px]' : ''}">${sidebar(r)}<div class="flex-1 flex flex-col min-w-0 h-full">
    ${view.noTopbar ? '' : topbar(r)}
    <main id="main" class="@container flex-1 min-h-0 ${view.fullBleed ? 'overflow-hidden relative' : 'overflow-y-auto'}">${view.html()}</main></div></div>`;
  // same screen re-rendered: no entry animations (they made the window "blink")
  if (lastRoute === r && lastOpenTask !== ui.openTask) app.querySelectorAll('[data-keep-scroll=detail]').forEach(el => el.dataset.anim = 'always');
  lastOpenTask = ui.openTask;
  if (lastRoute === r) app.querySelectorAll('.fade-in, .slide-in').forEach(el => { if (!el.dataset.anim || el.dataset.anim !== 'always') el.classList.remove('fade-in', 'slide-in'); });
  const nm = app.querySelector('#main');
  nm.scrollTop = mainScroll;
  app.querySelectorAll('[data-keep-scroll]').forEach(el => { const s = scrolls[el.dataset.keepScroll]; if (s) { el.scrollTop = s[0]; el.scrollLeft = s[1]; } });
  view.mount && view.mount(nm, lastRoute !== r);
  AI.renderChat();
  lastRoute = r; lastHash = location.hash;
  if (refocus) { const el = app.querySelector(`[data-refocus="${refocus}"]`); if (el) el.focus(); }
}
let pendingRender = false;
ui.sidebarWide = false;
let wasPortrait = portraitTouch();
window.addEventListener('resize', () => { const n = portraitTouch(); if (n !== wasPortrait) { wasPortrait = n; ui.sidebarWide = false; render(); } });
document.addEventListener('focusout', () => setTimeout(() => { if (pendingRender) render(); }, 0));
S.onChange(render);
window.addEventListener('hashchange', () => { closeMenu(); if (ui.sidebarWide) ui.sidebarWide = false; render(); document.getElementById('main')?.scrollTo(0, 0); });

// ---------- global delegation ----------
document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  const inner = go && e.target.closest('[data-act]'); if (go && !(inner && inner !== go && go.contains(inner))) { e.preventDefault(); navigate(go.dataset.go); }
},true);
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = actions[el.dataset.act];
  if (fn) { e.preventDefault(); e.stopPropagation(); fn(el, e); }
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el && actions[el.dataset.change]) actions[el.dataset.change](el, e);
});
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-input]');
  if (el && actions[el.dataset.input]) actions[el.dataset.input](el, e);
});
document.addEventListener('keydown', (e) => {
  if (document.querySelector('[data-rem]')) return; // big reminder is on screen
  const typing = e.target.matches('input, textarea, select, [contenteditable=true]');
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' || (e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); openSearch(); return; }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'Space') { e.preventDefault(); quickCapture(); return; }
  if (e.key === 'Escape') { closeMenu(); if (closeTopModal()) return; if (AI.closeChat()) return; if (ui.openTask) setUI({ openTask: null }); }
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyJ') { e.preventDefault(); actions['ai-open'](); return; }
  if (typing || hasModal()) return;
  if (e.key === 'n' || e.key === 'т') { e.preventDefault(); taskModal(); }
  const map = { '1': 'today', '2': 'calendar', '3': 'tasks', '4': 'mindmap', '5': 'habits', '6': 'goals', '7': 'journal', '8': 'practices', '9': 'review', '0': 'sport' };
  if (e.altKey && map[e.key]) { e.preventDefault(); navigate(map[e.key]); }
  if (e.code === 'Space' && route() === 'focus') { e.preventDefault(); timer.toggle(); }
});

act('theme-menu', (el) => menu(el, THEMES.map(t => ({ icon: t.icon, label: t.name, check: (S.settings().theme || 'light') === t.id, onClick: () => actions.theme({ dataset: { v: t.id } }) })), { align: 'right' }));
act('retry-conn', async () => { const ok = await S.reconnect(); toast(ok ? 'Связь восстановлена ✓' : S.OFFLINE_MSG, { ms: ok ? 3000 : 9000 }); });
act('sidebar-toggle', () => portraitTouch() ? setUI({ sidebarWide: !ui.sidebarWide }) : setUI({ sidebarMini: !ui.sidebarMini }));
act('projects-fold', () => setUI({ projectsOpen: !ui.projectsOpen }));
act('buddy', (el) => { const sp = el.querySelector('.speech'); if (sp) sp.textContent = KAWAII_LINES[Math.floor(Math.random() * KAWAII_LINES.length)]; el.querySelector('svg')?.classList.remove('buddy-jump'); void el.offsetWidth; el.querySelector('svg')?.classList.add('buddy-jump'); });
act('open-project', (el) => { setUI({ taskProject: el.dataset.id }); navigate('tasks'); });
act('edit-project', (el) => projectModal(el.dataset.id));
act('new-project', () => projectModal());
act('profile-menu', (el) => menu(el, [
  { icon: 'person', label: 'Изменить имя', onClick: async () => { const n = await promptBox('Как к вам обращаться?', S.settings().name); if (n) { const s = S.settings(); s.name = n; S.put('settings', s); } } },
  { icon: 'settings', label: 'Настройки', onClick: () => navigate('settings') },
  { icon: 'left_panel_close', label: 'Свернуть меню', onClick: () => setUI({ sidebarMini: true }) },
]));
act('create-menu', (el) => menu(el, [
  { icon: 'check_box', label: 'Задача', onClick: () => taskModal() },
  { icon: 'event', label: 'Событие', onClick: () => eventModal() },
  { icon: 'autorenew', label: 'Привычка', onClick: () => { navigate('habits'); setTimeout(() => actions['habit-new'] && actions['habit-new'](), 50); } },
  { icon: 'flag', label: 'Цель', onClick: () => { navigate('goals'); setTimeout(() => actions['goal-new'] && actions['goal-new'](), 50); } },
  { icon: 'fitness_center', label: 'Тренировка', onClick: () => { navigate('sport'); setTimeout(() => actions['sp-quick'] && actions['sp-quick'](), 50); } },
  { icon: 'book_2', label: 'Запись в дневнике', onClick: () => navigate('journal') },
  { icon: 'account_tree', label: 'Майндмап', onClick: () => { navigate('mindmap'); setTimeout(() => actions['mm-new'] && actions['mm-new'](), 50); } },
  { icon: 'folder', label: 'Проект', onClick: () => projectModal() },
], { align: 'right' }));

// ---------- quick capture ----------
function quickCapture() {
  // project: the one open on the task board, otherwise the last one used here, otherwise "Входящие" (no project)
  let pid = ui.taskProject && ui.taskProject !== 'all' && ui.taskProject !== 'none' ? ui.taskProject : (localStorage.getItem('ritm-qc-project') || '');
  if (pid && !S.project(pid)) pid = '';
  const chips = () => [{ id: '', name: 'Входящие', color: 'gray' }, ...S.projects()].map(p => `<button type="button" class="pill border !py-1 !px-3 ${pid === p.id ? `t-${p.color} b-${p.color} font-semibold` : 'border-line text-muted hover:text-ink'}" data-p="${p.id}"><span class="w-2 h-2 rounded-full d-${p.color}"></span>${esc(p.name)}</button>`).join('');
  modal(`<form class="p-5"><div class="flex items-center gap-2 mb-3 text-title">${ic('bolt', 'text-primary')}Быстро записать</div>
    <input class="inp text-title" autofocus placeholder="Мысль, идея или задача… (Enter — сохранить)">
    <div class="flex flex-wrap gap-1.5 mt-3" data-chips>${chips()}</div>
    <div class="text-label text-muted mt-3">Попадёт в колонку «Идеи» выбранного проекта. «Входящие» — без проекта: такие записи видны в «Все проекты» и «Без проекта». Подсказка: «!» — высокий приоритет, «сегодня» или «завтра» — срок.</div></form>`,
    {
      width: 560, bind: (b, close) => {
        const box = b.querySelector('[data-chips]');
        box.addEventListener('click', (e) => { const c = e.target.closest('[data-p]'); if (!c) return; pid = c.dataset.p; box.innerHTML = chips(); b.querySelector('input').focus(); });
        b.querySelector('form').onsubmit = (e) => {
          e.preventDefault();
          let v = b.querySelector('input').value.trim(); if (!v) return close();
          let due = null, priority = 0;
          if (/\bсегодня\b/i.test(v)) { due = today(); v = v.replace(/\bсегодня\b/i, '').trim(); }
          else if (/\bзавтра\b/i.test(v)) { due = addDays(today(), 1); v = v.replace(/\bзавтра\b/i, '').trim(); }
          if (v.includes('!')) { priority = 3; v = v.replace(/!/g, '').trim(); }
          S.put('tasks', { title: v, status: due ? 'planned' : 'idea', due, priority, projectId: pid, tags: [], subtasks: [], comments: [], order: Date.now() });
          try { localStorage.setItem('ritm-qc-project', pid); } catch (e2) { }
          close(); toast(`Записано: ${pid ? '«' + S.project(pid).name + '»' : 'Входящие'} → ${due ? 'В планах' : 'Идеи'}`);
        };
      },
    });
}
act('quick-capture', quickCapture);

// ---------- search ----------
function openSearch() {
  if (hasModal()) return;
  modal(`<div><div class="flex items-center gap-3 px-5 h-14 border-b border-line">${ic('search', 'text-muted')}<input class="flex-1 bg-transparent outline-none text-title" placeholder="Задачи, события, дневник, цели, майндмапы…" autofocus data-search><span class="text-[11px] font-mono text-muted bg-subtle px-1.5 py-0.5 rounded">Esc</span></div>
    <div class="max-h-[60vh] overflow-auto p-2" data-results></div></div>`, {
    width: 640, bind: (b, close) => {
      const inp = b.querySelector('[data-search]'), out = b.querySelector('[data-results]');
      let sel = 0, results = [];
      const go = (r) => { close(); r.open(); };
      const draw = () => {
        const q = inp.value.trim().toLowerCase();
        results = [];
        const add = (icon, title, sub, open) => results.push({ icon, title, sub, open });
        if (!q) {
          Object.entries(ROUTES).forEach(([k, x]) => add(x.icon, x.name, 'Перейти', () => navigate(k)));
        } else {
          const has = (s) => (s || '').toLowerCase().includes(q);
          S.tasks().filter(t => has(t.title) || has(t.description) || (t.tags || []).some(has)).slice(0, 12).forEach(t => add(S.isDone(t) ? 'task_alt' : 'radio_button_unchecked', t.title, (S.project(t.projectId)?.name || 'Задача') + (t.due ? ' · ' + fmtShort(t.due) : ''), () => { setUI({ openTask: t.id }); navigate('tasks'); }));
          S.all('events').filter(e => has(e.title) || has(e.notes)).slice(0, 8).forEach(e => add('event', e.title, fmtShort(e.date) + (e.start ? ' · ' + e.start : ''), () => { setUI({ calDate: e.date, calView: 'week' }); navigate('calendar'); }));
          S.all('journal').filter(j => has(j.text) || Object.values(j.answers || {}).some(has)).slice(0, 6).forEach(j => add('book_2', 'Дневник · ' + fmtShort(j.date), (j.text || Object.values(j.answers || {}).find(has) || '').slice(0, 80), () => navigate('journal?date=' + encodeURIComponent(j.date))));
          S.all('goals').filter(g => has(g.title)).forEach(g => add('flag', g.title, 'Цель', () => navigate('goals')));
          S.habits().filter(h => has(h.name)).forEach(h => add('autorenew', h.name, 'Привычка', () => navigate('habits')));
          S.all('mindmaps').forEach(m => (m.nodes || []).filter(n => has(n.text)).slice(0, 4).forEach(n => add('account_tree', n.text, 'Майндмап · ' + m.title, () => { setUI({ mindmap: m.id }); navigate('mindmap'); })));
          add('add', `Создать задачу «${inp.value.trim()}»`, 'Enter', () => S.put('tasks', { title: inp.value.trim(), status: 'planned', priority: 0, tags: [], subtasks: [], comments: [], order: Date.now() }) && toast('Задача добавлена'));
        }
        sel = Math.min(sel, results.length - 1);
        out.innerHTML = results.map((r, i) => `<div class="flex items-center gap-3 px-3 py-2.5 rounded-md cursor-pointer ${i === sel ? 'bg-subtle' : 'hover:bg-subtle/60'}" data-r="${i}">${ic(r.icon, 'text-muted text-[20px]')}<div class="min-w-0 flex-1"><div class="truncate">${esc(r.title)}</div><div class="text-label text-muted truncate">${esc(r.sub)}</div></div></div>`).join('') || `<div class="p-6 text-center text-muted">Ничего не найдено</div>`;
      };
      inp.addEventListener('input', () => { sel = 0; draw(); });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') { sel = Math.min(results.length - 1, sel + 1); draw(); e.preventDefault(); }
        if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
        if (e.key === 'Enter' && results[sel]) { e.preventDefault(); go(results[sel]); }
      });
      out.addEventListener('click', e => { const d = e.target.closest('[data-r]'); if (d) go(results[+d.dataset.r]); });
      draw();
    },
  });
}
act('search', openSearch);

// ---------- notifications / reminders ----------
function notifications() { return S.all('notifications').sort((a, b) => b.at - a.at).slice(0, 40); }
act('notifications', (el) => {
  const list = notifications();
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  const late = S.tasks().filter(t => !S.isDone(t) && t.due && t.due < today());
  const m = menu(el, [
    { header: 'Уведомления' },
    ...(late.length ? [{ icon: 'warning', label: `Просрочено задач: ${late.length}`, onClick: () => { setUI({ taskView: 'list', taskProject: 'all' }); navigate('tasks'); } }] : []),
    ...(list.length ? list.slice(0, 10).map(n => ({ icon: n.icon || 'notifications', label: n.text, onClick: () => n.route && navigate(n.route) })) : [{ html: '<div class="text-muted text-sm2 py-2">Пока тихо 🌿</div>' }]),
    ...(list.length ? ['-', { icon: 'done_all', label: 'Очистить', onClick: () => list.forEach(n => S.del('notifications', n.id, true)) || S.emit() }] : []),
  ], { align: 'right' });
  m.style.width = '340px';
  list.filter(n => !n.read).forEach(n => { n.read = true; S.put('notifications', n, true); });
  setTimeout(S.emit, 50);
});

function checkReminders() {
  const k = today(), now = nowMin();
  const fired = (() => { try { return JSON.parse(localStorage.getItem('ritm-fired') || '{}'); } catch (e) { return {}; } })();
  for (const it of S.itemsForDay(k)) {
    if (it.kind !== 'event' || it.allDay || !it.ref.remind) continue;
    const key = `${it.id}:${k}`;
    const diff = toMin(it.start) - now;
    if (diff <= it.ref.remind && diff >= -1 && !fired[key]) {
      fired[key] = 1;
      const text = `${it.title} в ${it.start}`;
      S.put('notifications', { text, icon: 'alarm', at: Date.now(), read: false, route: 'calendar' });
      timer.notify('Скоро: ' + it.title, `Начало в ${it.start}`);
      timer.chime();
      toast('⏰ ' + text);
    }
  }
  try { localStorage.setItem('ritm-fired', JSON.stringify(fired)); } catch (e) { }
}

// ---------- start ----------
(async function boot() {
  await S.load();
  applyTheme();
  render();
  if (S.glassNew) setTimeout(() => toast('Новый дизайн «Аврора» ✨ Сменить тему можно в профиле (кнопка справа вверху)', { ms: 7000 }), 1500);
  if (S.recovered) setTimeout(() => toast(`Восстановлено несохранённых изменений: ${S.recovered}`, { ms: 6000 }), 800);
  setTimeout(() => checkUpdate(false, true), 2500); setInterval(() => checkUpdate(false), 6 * 3600000);
  setInterval(() => { checkReminders(); checkHabitReminders(); }, 30000); checkReminders(); setTimeout(checkHabitReminders, 5000);
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(render, 150); });
  // heartbeat keeps the local server alive while the window is open
  const ping = () => S.ensureOnline();
  setInterval(ping, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ping(); });
  window.addEventListener('focus', ping);
  // refresh views that depend on the clock (current-time line, greeting)
  let lastDay = today();
  const refreshClock = () => {
    if (hasModal() || document.querySelector('[data-rem]')) return;
    const changedDay = today() !== lastDay; lastDay = today();
    const phaseChanged = applyAnimationPhase(document.documentElement, S.settings().theme, S.settings().animationMode);
    if (phaseChanged || changedDay || ['today', 'calendar'].includes(route())) S.emit();
  };
  window.addEventListener('focus', refreshClock);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshClock(); });
  setInterval(refreshClock, 60000);
  if ('Notification' in window && Notification.permission === 'default') setTimeout(() => Notification.requestPermission(), 4000);
})();
