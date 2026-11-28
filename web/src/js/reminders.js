// Habit reminders with a big full-window card: "OK" (+1) or "Потом" (snooze 5 min).
// On the 3rd reminder in a row the "Потом" button runs away from the cursor for a minute.
import * as S from './store.js';
import { esc, today, toMin, nowMin, fmtDur } from './util.js';
import { ic } from './ui.js';
import * as timer from './timer.js';
import { glass, bunny, isKawaii } from './mascot.js';

const KEY = 'ritm-hfired', SKEY = 'ritm-hsnooze';
const SNOOZE_MIN = 5, RUN_SEC = 60, GAP_MS = 90000;
const appStart = Date.now(); // first reminder comes one interval after the app opens (no backlog)
const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) { return {}; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };

export function tickHabit(h) {
  const k = today();
  h.log = h.log || {};
  h.log[k] = (h.log[k] || 0) + 1;
  h.lastTick = Date.now();
  S.put('habits', h);
}

const isWater = (h) => h.icon === 'water_drop' || /вод|water/i.test(h.name);
const PHRASES = {
  water: ['Выпей воды!', 'Глоток воды?', 'Пора попить водички'],
};
function title(h) {
  if (isWater(h)) return PHRASES.water[Math.floor(Math.random() * PHRASES.water.length)];
  return `Время для «${h.name}»`;
}

let queue = [], showing = null;

function show(h, count) {
  if (showing) { if (!queue.find(q => q.h.id === h.id) && showing.h.id !== h.id) queue.push({ h, count }); return; }
  showing = { h, count };
  const v = S.habitVal(h, today()), tg = h.target || 1;
  const runaway = count >= 2;
  const kawaii = isKawaii();
  const pic = isWater(h)
    ? `<div class="relative">${glass(230)}${kawaii ? `<div class="absolute -left-16 bottom-0">${bunny(count >= 2 ? 'sad' : 'happy', 110)}</div>` : ''}</div>`
    : `<div class="relative w-[200px] h-[200px] rounded-full bg-primary-c flex items-center justify-center">${ic(h.icon || 'check_circle', '!text-[110px] text-primary', true)}${kawaii ? `<div class="absolute -left-14 -bottom-2">${bunny(count >= 2 ? 'sad' : 'happy', 100)}</div>` : ''}</div>`;
  const wrap = document.createElement('div');
  wrap.className = 'fixed inset-0 z-[90] flex items-center justify-center bg-black/35 backdrop-blur-sm';
  wrap.innerHTML = `<div class="reminder-card relative bg-card rounded-[32px] shadow-pop border border-line w-[560px] max-w-[94vw] p-10 flex flex-col items-center text-center fade-in overflow-hidden" data-rem>
      <div class="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-primary-c/60 to-transparent pointer-events-none"></div>
      <div class="relative mb-4 rem-bounce">${pic}</div>
      <div class="relative text-[32px] leading-[40px] font-bold tracking-tight mb-2">${esc(title(h))}</div>
      <div class="relative text-body text-muted mb-8">${tg > 1 ? `Сегодня ${v} из ${tg} ${esc(h.unit || '')}` : esc(h.name)}${count ? ` · напоминаю уже ${count + 1}-й раз` : ''}</div>
      <div class="relative flex items-center justify-center gap-4 w-full h-14" data-btns>
        <button class="btn-primary !h-14 !px-12 !text-[18px]" data-ok>${ic('check', 'text-[22px]')}Ок${tg > 1 ? ', +1' : ''}</button>
        <button class="btn-ghost !h-14 !px-10 !text-[16px] ${runaway ? 'rem-run' : ''}" data-later>${runaway ? 'Потом 😏' : 'Потом'}</button>
      </div>
      ${runaway ? `<div class="relative text-label text-muted mt-6" data-runhint>Кнопка «Потом» убегает ещё <span data-sec>${RUN_SEC}</span> с — лучше выпей воды 💧</div>` : ''}
    </div>`;
  document.getElementById('overlay').appendChild(wrap);
  const card = wrap.querySelector('[data-rem]'), ok = wrap.querySelector('[data-ok]'), later = wrap.querySelector('[data-later]');
  let running = runaway, timerId = null;
  const close = () => {
    wrap.remove(); clearInterval(timerId); document.removeEventListener('mousemove', flee);
    showing = null;
    const next = queue.shift(); if (next) setTimeout(() => { const x = S.get('habits', next.h.id); if (x && !S.habitDone(x, today())) show(x, next.count); }, GAP_MS);
  };
  ok.onclick = () => {
    const x = S.get('habits', h.id); if (x) tickHabit(x);
    const sn = load(SKEY); delete sn[h.id]; save(SKEY, sn);
    const f = load(KEY); f[h.id] = Date.now(); save(KEY, f);
    timer.chime(); close();
  };
  later.onclick = (e) => {
    if (running) { e.preventDefault(); return; }
    const sn = load(SKEY); sn[h.id] = { until: Date.now() + SNOOZE_MIN * 60000, count: count + 1 }; save(SKEY, sn);
    const f = load(KEY); f[h.id] = Date.now(); save(KEY, f);
    close();
  };
  // the runaway button
  function flee(ev) {
    if (!running) return;
    const r = later.getBoundingClientRect(), cr = card.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const d = Math.hypot(ev.clientX - cx, ev.clientY - cy);
    if (d > 110) return;
    if (!later.style.position) { later.style.position = 'absolute'; later.style.left = (r.left - cr.left) + 'px'; later.style.top = (r.top - cr.top) + 'px'; card.appendChild(later); }
    let nx, ny, tries = 0;
    do {
      nx = 20 + Math.random() * (cr.width - r.width - 40);
      ny = 20 + Math.random() * (cr.height - r.height - 40);
      tries++;
    } while (Math.hypot(cr.left + nx + r.width / 2 - ev.clientX, cr.top + ny + r.height / 2 - ev.clientY) < 220 && tries < 30);
    later.style.left = nx + 'px'; later.style.top = ny + 'px';
  }
  if (running) {
    later.tabIndex = -1;
    document.addEventListener('mousemove', flee);
    let left = RUN_SEC;
    timerId = setInterval(() => {
      left--;
      const s = wrap.querySelector('[data-sec]'); if (s) s.textContent = left;
      if (left <= 0) {
        running = false; clearInterval(timerId); document.removeEventListener('mousemove', flee);
        later.textContent = 'Ну ладно, потом'; later.tabIndex = 0;
        const hint = wrap.querySelector('[data-runhint]'); if (hint) hint.textContent = 'Ладно, сдаюсь. Но вода ждёт!';
      }
    }, 1000);
  }
  setTimeout(() => ok.focus(), 50);
  try { if (document.hidden) window.focus(); } catch (e) { }
}

export function checkHabitReminders() {
  const fired = load(KEY), snooze = load(SKEY), k = today(), now = nowMin(), ts = Date.now();
  for (const h of S.habits()) {
    const r = h.remind;
    if (!r || !r.mode) continue;
    if (S.habitDone(h, k)) { if (snooze[h.id]) { delete snooze[h.id]; save(SKEY, snooze); } continue; }
    // snoozed: wait, then show again with a higher counter
    const sn = snooze[h.id];
    if (sn) {
      if (ts >= sn.until) { delete snooze[h.id]; save(SKEY, snooze); fire(h, sn.count); }
      continue;
    }
    const from = toMin(r.from || '08:00'), to = toMin(r.to || '23:00');
    if (now < from || now > to) continue;
    let due = false;
    if (r.mode === 'interval') {
      const every = (+r.every || 60) * 60000;
      const dayStart = new Date(); dayStart.setHours(Math.floor(from / 60), from % 60, 0, 0);
      const lastTick = h.lastTick && new Date(h.lastTick).toDateString() === new Date().toDateString() ? h.lastTick : dayStart.getTime();
      due = ts - Math.max(lastTick, fired[h.id] || 0, appStart) >= every;
    } else if (r.mode === 'times') {
      for (const t of (r.times || [])) {
        const m = toMin(t), key = `${h.id}@${k}@${t}`;
        if (now >= m && now - m <= 15 && !fired[key]) { fired[key] = ts; due = true; }
      }
    }
    if (!due) continue;
    fired[h.id] = ts;
    if (showing) continue; // one card at a time — the rest wait for their next interval
    fire(h, 0);
  }
  for (const key of Object.keys(fired)) if (ts - fired[key] > 3 * 86400000) delete fired[key];
  save(KEY, fired);
}

function fire(h, count) {
  const v = S.habitVal(h, today()), tg = h.target || 1;
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      const n = new Notification(isWater(h) ? '💧 Выпей воды!' : '🔔 ' + h.name, { body: tg > 1 ? `Сегодня ${v} из ${tg} ${h.unit || ''}` : 'Самое время', icon: 'icon.svg', requireInteraction: true });
      n.onclick = () => { window.focus(); n.close(); };
    }
  } catch (e) { }
  timer.chime();
  S.put('notifications', { text: isWater(h) ? `Выпей воды (${v}/${tg})` : `Напоминание: ${h.name}`, icon: 'autorenew', at: Date.now(), read: false, route: 'habits' });
  show(h, count);
}

// for the "test" button in the habit dialog
export function previewReminder(h, count = 0) { show(h, count); }

// when the next interval reminder is expected (for the habits list)
export function nextReminder(h) {
  const r = h.remind; if (!r || r.mode !== 'interval' || S.habitDone(h, today())) return '';
  const fired = load(KEY), sn = load(SKEY)[h.id];
  if (sn) return new Date(sn.until).toTimeString().slice(0, 5);
  const lastTick = h.lastTick && new Date(h.lastTick).toDateString() === new Date().toDateString() ? h.lastTick : 0;
  const t = Math.max(lastTick, fired[h.id] || 0, appStart) + (+r.every || 60) * 60000;
  const d = new Date(t), m = d.getHours() * 60 + d.getMinutes();
  if (m > toMin(r.to || '23:00')) return 'завтра';
  return d.toTimeString().slice(0, 5);
}

export const remindLabel = (r) => !r || !r.mode ? '' : r.mode === 'interval' ? `каждые ${fmtDur(+r.every || 60)} после отметки` : `в ${(r.times || []).join(', ')}`;

// consecutive missed days before today (not counting today)
export function missedDays(h) {
  let n = 0, d = new Date(); d.setDate(d.getDate() - 1);
  const firstLog = Object.keys(h.log || {}).sort()[0];
  let created = h.createdAt ? new Date(h.createdAt) : null;
  if (firstLog) { const f = new Date(firstLog + 'T00:00'); if (!created || f < created) created = f; }
  while (n < 60) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (created && d < new Date(created.getFullYear(), created.getMonth(), created.getDate())) break;
    if (S.habitDone(h, k)) break;
    n++; d.setDate(d.getDate() - 1);
  }
  return n;
}
