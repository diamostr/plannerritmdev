import { uid, today, addDays, weekStart, toHM, parseD } from './util.js';

// collections kept in memory; every change is sent to the local server
const COLLS = ['projects', 'tasks', 'events', 'habits', 'goals', 'journal', 'focus', 'mindmaps', 'reviews', 'days', 'settings', 'notifications', 'practices', 'sportplans', 'sportlog', 'bodylog'];
export const db = Object.fromEntries(COLLS.map(c => [c, new Map()]));
export let dataDir = '';
let offline = false;
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
let pending = false;
export function emit() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; listeners.forEach(f => f()); });
}

const queue = new Map(); // key -> {method, body}
let flushT = null;
// unsent changes are also kept on the device: if the local server is gone (crash, sleep, idle shutdown),
// nothing typed is lost — they are re-sent on the next start
const PKEY = 'ritm-pending';
const unsent = new Map();
try { for (const [k, v] of JSON.parse(localStorage.getItem(PKEY) || '[]')) unsent.set(k, v); } catch (e) { }
const saveUnsent = () => { try { localStorage.setItem(PKEY, JSON.stringify([...unsent.entries()])); } catch (e) { } };
function schedule(key, method, body) {
  const item = { method, body };
  queue.set(key, item);
  unsent.set(key, item); saveUnsent();
  clearTimeout(flushT);
  flushT = setTimeout(flush, 250);
}
async function flush() {
  const items = [...queue.entries()];
  queue.clear();
  for (const [key, { method, body }] of items) {
    try {
      const r = await fetch('/api/c/' + key, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      if (!r.ok) throw new Error(r.status);
      if (offline) { offline = false; emit(); }
      const u = unsent.get(key); if (u && u.method === method && u.body === body) { unsent.delete(key); saveUnsent(); }
    } catch (e) {
      if (!offline) { offline = true; emit(); }
      if (!queue.has(key)) queue.set(key, { method, body });
      clearTimeout(flushT);
      flushT = setTimeout(flush, 3000);
    }
  }
  try { localStorage.setItem('ritm-backup', JSON.stringify(exportAll())); } catch (e) { }
}
window.addEventListener('beforeunload', () => {
  for (const [key, { method, body }] of queue) {
    try { fetch('/api/c/' + key, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, keepalive: true }); } catch (e) { }
  }
});
export const isOffline = () => offline;
// проверка связи с локальным сервером «Ритма»
export async function ping() {
  try { const r = await fetch('/api/ping', { cache: 'no-store' }); return r.ok; } catch (e) { return false; }
}
export const OFFLINE_MSG = window.RitmAndroid ? 'Нет связи с «Ритмом». Смахните приложение из списка недавних и откройте снова — данные сохранены на планшете' : 'Нет связи с «Ритмом». Закройте приложение полностью (⌘Q / крестик) и откройте снова — данные сохранены на устройстве';
export async function ensureOnline() {
  if (await ping()) { if (offline) await reconnect(); return true; }
  if (!offline) { offline = true; emit(); }
  return false;
}
let reconnecting = false;
export async function reconnect() {
  if (reconnecting) return false;
  reconnecting = true;
  try {
    if (!(await ping())) return false;
    await load(); // не fresh: неотправленные изменения устройства дозальются
    emit();
    return !offline;
  } finally { reconnecting = false; }
}
setInterval(() => { if (offline) reconnect(); }, 4000);

export function all(c) { return [...db[c].values()]; }
export function get(c, id) { return db[c].get(id); }
export function put(c, obj, silent) {
  if (!obj.id) obj.id = uid();
  obj.updatedAt = Date.now();
  if (!obj.createdAt) obj.createdAt = Date.now();
  db[c].set(obj.id, obj);
  schedule(`${c}/${encodeURIComponent(obj.id)}`, 'PUT', obj);
  if (!silent) emit();
  return obj;
}
export function patch(c, id, changes, silent) {
  const o = db[c].get(id);
  if (!o) return;
  Object.assign(o, changes);
  return put(c, o, silent);
}
export function del(c, id, silent) {
  db[c].delete(id);
  schedule(`${c}/${encodeURIComponent(id)}`, 'DELETE');
  if (!silent) emit();
}
// Explicit online conversion uses one server-side transaction. Wait briefly for
// this event's existing write to be acknowledged; never delete a pending event
// before it has safely reached the server.
const convertingEvents = new Set();
export async function convertEventToTask(id, expectedUpdatedAt, draft) {
  if (convertingEvents.has(id)) throw new Error('Преобразование уже выполняется.');
  const original = get('events', id);
  if (!original || original.repeat || get('tasks', id)) throw new Error('Преобразовать это событие нельзя.');
  convertingEvents.add(id);
  try {
    const key = `events/${encodeURIComponent(id)}`;
    const deadline = Date.now() + 3000;
    while (unsent.has(key) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 80));
    if (unsent.has(key)) throw new Error('Событие ещё не сохранено. Проверьте связь с «Ритмом» и повторите.');
    if (!get('events', id) || (get('events', id).updatedAt || 0) !== expectedUpdatedAt || get('events', id).repeat || get('tasks', id))
      throw new Error('Событие изменилось. Откройте его заново.');
    const task = { ...draft, id, convertedFromEventId: id, createdAt: original.createdAt || Date.now(), updatedAt: Date.now() };
    let r, result;
    try {
      r = await fetch('/api/c/' + key, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedUpdatedAt, task }) });
      if (!r.ok) {
        if (r.status === 409 || r.status === 404) throw new Error('Событие изменилось или уже преобразовано. Обновите окно.');
        throw new Error('Не удалось преобразовать событие. Повторите, когда «Ритм» доступен.');
      }
      result = await r.json();
    } catch (e) { throw new Error(e.message || 'Нет связи с «Ритмом». Событие не удалено на устройстве.'); }
    if (!result.ok || result.task?.id !== id) throw new Error('Не удалось подтвердить преобразование. Повторите попытку.');
    db.tasks.set(id, result.task);
    db.events.delete(id);
    try { localStorage.setItem('ritm-backup', JSON.stringify(exportAll())); } catch (e) { }
    emit();
    return result.task;
  } finally { convertingEvents.delete(id); }
}
export function exportAll() {
  return Object.fromEntries(COLLS.map(c => [c, all(c)]));
}

export const settings = () => db.settings.get('main') || put('settings', defaultSettings(), true);
function defaultSettings() {
  return {
    id: 'main', name: 'Арина', city: 'Москва', theme: 'aurora', glassV1: true,
    focusMin: 25, shortMin: 5, longMin: 15, dayStart: 7, dayEnd: 22,
    columns: [
      { id: 'idea', name: 'Идеи', color: 'lavender' },
      { id: 'planned', name: 'В планах', color: 'sky' },
      { id: 'doing', name: 'В работе', color: 'peach' },
      { id: 'done', name: 'Готово', color: 'sage' },
    ],
  };
}

export let recovered = 0;
export let glassNew = false;
export async function load({ fresh = false } = {}) {
  recovered = 0;
  try {
    const r = await fetch('/api/state');
    const j = await r.json();
    dataDir = j.dataDir || '';
    for (const c of COLLS) {
      db[c].clear();
      for (const o of (j.collections[c] || [])) db[c].set(o.id, o);
    }
    if (fresh) { // data was replaced on purpose (restore / import / wipe): forget what the device remembered
      unsent.clear(); queue.clear(); saveUnsent();
      try { localStorage.removeItem('ritm-backup'); } catch (e) { }
    } else recover();
    offline = false;
  } catch (e) {
    offline = true;
    try {
      const b = JSON.parse(localStorage.getItem('ritm-backup') || '{}');
      for (const c of COLLS) for (const o of (b[c] || [])) db[c].set(o.id, o);
    } catch (e2) { }
  }
  if (!db.settings.get('main')) { put('settings', defaultSettings(), true); seed(); }
  // water habit: reminder every hour by default (once)
  for (const h of all('habits')) {
    if (h.remindDefaulted) continue;
    h.remindDefaulted = true;
    if (!h.remind && (h.icon === 'water_drop' || /вод/i.test(h.name))) h.remind = { mode: 'interval', every: 60, times: [], from: '08:00', to: '23:00' };
    put('habits', h, true);
  }
  const s = settings();
  // v1.8: новый стеклянный дизайн по умолчанию (один раз; свои темы Ника/Бирюза/Old Money не трогаем)
  if (!s.glassV1) { s.glassV1 = true; if (!s.theme || s.theme === 'light' || s.theme === 'dark') { s.theme = 'aurora'; glassNew = true; } put('settings', s, true); }
  if (!s.columns) { s.columns = defaultSettings().columns; put('settings', s, true); }
}

// ---------- demo data for the first launch ----------
function seed() {
  const t = today();
  const P = (name, color, order) => put('projects', { name, color, order }, true);
  const prac = P('Практика', 'lavender', 0), cont = P('Контент', 'peach', 1), home = P('Дом', 'sand', 2), edu = P('Обучение', 'sky', 3);

  const goal1 = put('goals', { title: 'Прочитать 24 книги', kind: 'number', current: 17, target: 24, unit: 'книг', color: 'sage', deadline: `${t.slice(0, 4)}-12-31`, milestones: [{ id: uid(), title: 'Схема-терапия Янга', done: true }, { id: uid(), title: 'Тело помнит всё', done: false }] }, true);
  const goal2 = put('goals', { title: 'Запустить курс', kind: 'milestones', color: 'peach', deadline: addDays(t, 60), milestones: [{ id: uid(), title: 'Программа 6 модулей', done: true }, { id: uid(), title: 'Запись первых 3 уроков', done: true }, { id: uid(), title: 'Лендинг и оплата', done: false }, { id: uid(), title: 'Анонс в Telegram', done: false }, { id: uid(), title: 'Первый поток', done: false }] }, true);

  const T = (o) => put('tasks', Object.assign({ status: 'planned', priority: 0, tags: [], subtasks: [], comments: [], order: Date.now() + Math.random() }, o), true);
  T({ title: 'Дописать PDF-гайд «Дневник эмоций»', projectId: cont.id, status: 'doing', due: t, priority: 3, tags: ['Гайд'], goalId: goal2.id, description: 'Практическое руководство для подписчиков Telegram: 7 мягких упражнений по отслеживанию триггеров и телесных реакций.', subtasks: [{ id: uid(), title: 'Структура и введение', done: true }, { id: uid(), title: 'Трекер эмоций (таблица)', done: true }, { id: uid(), title: 'Обложка в тёплой палитре', done: true }, { id: uid(), title: 'Финальная вычитка текста', done: false }, { id: uid(), title: 'Экспорт PDF и анонс в канале', done: false }] });
  T({ title: 'Кейс к супервизии', projectId: prac.id, due: t, priority: 2 });
  T({ title: 'Глава по схема-терапии', projectId: edu.id, due: t, estimate: 45 });
  T({ title: 'Заказать продукты', projectId: home.id, due: t, estimate: 15 });
  T({ title: 'Пост про тревожность', projectId: cont.id, status: 'idea', tags: ['Telegram'] });
  T({ title: 'Рилс про границы', projectId: cont.id, status: 'planned', due: addDays(t, 2), tags: ['Видео'], subtasks: [{ id: uid(), title: 'Сценарий', done: true }, { id: uid(), title: 'Съёмка', done: true }, { id: uid(), title: 'Монтаж', done: false }] });
  T({ title: 'Обновить профиль B17', projectId: prac.id, status: 'planned', due: addDays(t, -2), priority: 3, estimate: 45 });
  T({ title: 'Референсы для рилс', projectId: cont.id, status: 'idea', estimate: 30 });
  T({ title: 'Заметки по курсу', projectId: edu.id, status: 'planned', estimate: 60 });
  T({ title: 'Ссылка на утреннюю сессию', projectId: prac.id, status: 'done', due: t, doneAt: Date.now() });

  const E = (o) => put('events', Object.assign({ date: t }, o), true);
  E({ title: 'Консультация', start: '09:00', end: '10:00', projectId: prac.id, online: true, remind: 15, notes: 'Онлайн-сессия в Zoom.' });
  E({ title: 'Запись видео для Telegram', start: '11:30', end: '12:30', projectId: cont.id });
  E({ title: 'Супервизия', start: '14:00', end: '15:30', projectId: edu.id, online: true, remind: 15 });
  E({ title: 'Йога', start: '18:00', end: '19:00', projectId: home.id, color: 'sage' });
  E({ title: 'Обзор недели', date: addDays(weekStart(t), 6), start: '17:00', end: '18:00', color: 'sage' });

  const H = (name, icon, color, target, unit, rate) => {
    const log = {};
    for (let i = 1; i < 120; i++) if (Math.random() < rate) log[addDays(t, -i)] = target;
    return put('habits', { name, icon, color, target, unit, log, order: Date.now() + Math.random() }, true);
  };
  H('Пить воду', 'water_drop', 'sky', 8, 'стак.', 0.8);
  H('Медитация', 'self_improvement', 'sage', 1, '', 0.85);
  const read = H('Чтение', 'menu_book', 'lavender', 20, 'мин', 0.6);
  const sport = H('Спорт', 'fitness_center', 'peach', 1, '', 0.45);
  H('Дневник эмоций', 'edit_note', 'sand', 1, '', 0.75);
  H('Сон до 23:00', 'bedtime', 'sage', 1, '', 0.55);
  goal1.habitIds = [read.id]; put('goals', goal1, true);

  // journal history for analytics
  const emos = ['спокойствие', 'вдохновение', 'усталость', 'радость', 'тревога'];
  for (let i = 1; i <= 24; i++) {
    const k = addDays(t, -i);
    const s = sport.log[k];
    const mood = Math.max(1, Math.min(5, Math.round(3 + Math.random() * 1.5 + (s ? 0.8 : -0.3))));
    put('journal', { id: k, date: k, mood, energy: 4 + Math.round(Math.random() * 5), emotions: [emos[Math.floor(Math.random() * emos.length)]], text: '', answers: {} }, true);
  }

  put('mindmaps', {
    title: 'Цели на 2027', nodes: (() => {
      const n = [];
      const add = (id, parent, text, x, y, color, emoji, extra = {}) => n.push(Object.assign({ id, parent, text, x, y, color, emoji }, extra));
      add('root', null, 'Цели на 2027', 0, 0, 'root', '');
      add('a', 'root', 'Практика', -320, -180, 'lavender', '🧠'); add('a1', 'a', 'Больше клиентов', -560, -270, 'lavender', '', { check: true }); add('a2', 'a', 'Групповая терапия', -560, -150, 'lavender', '');
      add('b', 'root', 'Контент', 300, -170, 'peach', '✨'); add('b1', 'b', 'Telegram 5к', 520, -260, 'peach', ''); add('b2', 'b', 'Курс', 540, -180, 'peach', '', { check: true }); add('b3', 'b', 'Гайды', 540, -100, 'peach', '', { check: true, done: true });
      add('c', 'root', 'Здоровье', -330, 130, 'sage', '🌿'); add('c1', 'c', 'Сон до 23:00', -570, 80, 'sage', ''); add('c2', 'c', 'Спорт 3×/нед', -570, 180, 'sage', '');
      add('d', 'root', 'Семья', 0, 220, 'sand', '🏡'); add('d1', 'd', 'Путешествие', 0, 310, 'sand', '✈️');
      add('e', 'root', 'Обучение', 300, 140, 'sky', '📚'); add('e1', 'e', 'Схема-терапия', 530, 90, 'sky', ''); add('e2', 'e', 'Английский', 530, 190, 'sky', '');
      return n;
    })(), order: 0,
  }, true);

  put('days', { id: t, top3: [], gratitude: ['За тёплое солнце с утра и кофе', '', ''] }, true);
}

// ---------- domain helpers (shared by all views) ----------
// bring back changes that never reached the server: the unsent queue, then the device copy (ritm-backup)
function recover() {
  let latest = 0;
  for (const c of COLLS) for (const o of db[c].values()) if ((o.updatedAt || 0) > latest) latest = o.updatedAt;
  for (const [key, it] of [...unsent.entries()]) {
    const [c, idEnc] = key.split('/'); const id = decodeURIComponent(idEnc || '');
    if (!db[c] || !id) { unsent.delete(key); continue; }
    const cur = db[c].get(id);
    if (it.method === 'PUT' && it.body) {
      if (!cur || (cur.updatedAt || 0) < (it.body.updatedAt || 0)) { db[c].set(id, it.body); queue.set(key, it); recovered++; } else unsent.delete(key);
    } else if (it.method === 'DELETE') {
      if (cur) { db[c].delete(id); queue.set(key, it); recovered++; } else unsent.delete(key);
    }
  }
  try {
    const b = JSON.parse(localStorage.getItem('ritm-backup') || '{}');
    for (const c of COLLS) {
      if (c === 'notifications') continue;
      for (const o of (b[c] || [])) {
        if (!o || !o.id || !o.updatedAt) continue;
        const cur = db[c].get(o.id);
        // newer than the server copy, or created after the server's last known change
        if (cur ? o.updatedAt > (cur.updatedAt || 0) : o.updatedAt > latest) {
          db[c].set(o.id, o); const key = `${c}/${encodeURIComponent(o.id)}`; const it = { method: 'PUT', body: o };
          queue.set(key, it); unsent.set(key, it); recovered++;
        }
      }
    }
  } catch (e) { }
  saveUnsent();
  if (queue.size) { clearTimeout(flushT); flushT = setTimeout(flush, 300); }
}

export const projects = () => all('projects').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
export const project = (id) => db.projects.get(id);
export const projColor = (id) => (project(id) || {}).color || 'gray';
export const tasks = () => all('tasks');
export const isDone = (t) => t.status === 'done';

export function toggleTask(id) {
  const t = get('tasks', id); if (!t) return;
  if (t.status === 'done') { t.status = t.prevStatus && t.prevStatus !== 'done' ? t.prevStatus : 'planned'; t.doneAt = null; }
  else { t.prevStatus = t.status; t.status = 'done'; t.doneAt = Date.now(); }
  put('tasks', t);
}

// tasks relevant to a day: due that day, scheduled that day, or overdue (for today)
export function tasksForDay(k) {
  const t = today();
  return tasks().filter(x => {
    if (x.scheduled && x.scheduled.date === k) return true;
    if (x.due === k) return true;
    if (k === t && x.due && x.due < t && !isDone(x)) return true;
    if (k === t && isDone(x) && x.doneAt && new Date(x.doneAt).toDateString() === new Date().toDateString() && (x.due === k || (x.scheduled && x.scheduled.date === k))) return true;
    return false;
  });
}

// calendar items for a day: events + scheduled tasks
export function itemsForDay(k) {
  const ev = all('events').filter(e => e.date === k || (e.repeat === 'weekly' && e.date <= k && parseD(e.date).getDay() === parseD(k).getDay()) || (e.repeat === 'daily' && e.date <= k));
  const items = ev.map(e => ({ kind: 'event', id: e.id, title: e.title, start: e.start, end: e.end, allDay: e.allDay || !e.start, color: e.color || projColor(e.projectId), online: e.online, projectId: e.projectId, ref: e }));
  for (const t of tasks()) {
    if (t.scheduled && t.scheduled.date === k) {
      items.push({ kind: 'task', id: t.id, title: t.title, start: t.scheduled.start, end: toHM(toMinLocal(t.scheduled.start) + (t.scheduled.duration || t.estimate || 30)), color: projColor(t.projectId), done: isDone(t), projectId: t.projectId, ref: t });
    }
  }
  return items.sort((a, b) => (a.start || '').localeCompare(b.start || ''));
}
const toMinLocal = (hm) => { const [h, m] = (hm || '0:0').split(':').map(Number); return h * 60 + m; };

export function dayDoc(k) { return db.days.get(k) || { id: k, top3: [], gratitude: ['', '', ''] }; }
export function journalDoc(k) { return db.journal.get(k) || { id: k, date: k, mood: 0, energy: 5, emotions: [], text: '', answers: {} }; }

export function habitVal(h, k) { return (h.log || {})[k] || 0; }
export function habitDone(h, k) { return habitVal(h, k) >= (h.target || 1); }
export function habitStreak(h, from = today()) {
  let s = 0, k = from;
  if (!habitDone(h, k)) k = addDays(k, -1);
  while (habitDone(h, k)) { s++; k = addDays(k, -1); }
  return s;
}
export function habitBest(h) {
  const keys = Object.keys(h.log || {}).filter(k => habitDone(h, k)).sort();
  let best = 0, cur = 0, prev = null;
  for (const k of keys) { cur = prev && addDays(prev, 1) === k ? cur + 1 : 1; best = Math.max(best, cur); prev = k; }
  return best;
}
export const habits = () => all('habits').filter(h => !h.archived).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

export function goalProgress(g) {
  if (g.kind === 'number') return g.target ? Math.min(1, (g.current || 0) / g.target) : 0;
  const ms = g.milestones || [];
  const linked = tasks().filter(t => t.goalId === g.id);
  const total = ms.length + linked.length;
  if (!total) return 0;
  return (ms.filter(m => m.done).length + linked.filter(isDone).length) / total;
}

export function focusMinutes(fromKey, toKey) {
  return all('focus').filter(f => f.date >= fromKey && f.date <= toKey && f.type === 'focus').reduce((s, f) => s + (f.minutes || 0), 0);
}
