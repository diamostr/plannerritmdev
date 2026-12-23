import * as S from '../store.js';
import { esc, today, addDays, weekDays, weekStart, fmtRange, WD, parseD, COLORS, COLOR_HEX, ring, sparkline, MONTHS_S, plural } from '../util.js';
import { act, ic, ui, setUI, modal, menu, confirmBox, toast, navigate } from '../ui.js';
import { goalCard } from './goals.js';
import { remindLabel, missedDays, previewReminder, nextReminder } from '../reminders.js';
import { face, missMood, missText } from '../mascot.js';
import { waterCard, mountViz, waterHabit } from '../viz.js';
import { treeProgress } from '../animation-cards.js';

const ICONS = ['water_drop', 'self_improvement', 'menu_book', 'fitness_center', 'edit_note', 'bedtime', 'directions_walk', 'nutrition', 'spa', 'phone_disabled', 'psychology', 'translate', 'music_note', 'brush', 'savings', 'favorite', 'wb_sunny', 'local_cafe'];

function cell(h, k) {
  const v = S.habitVal(h, k), tg = h.target || 1, done = v >= tg, part = v > 0 && !done, future = k > today();
  const hex = COLOR_HEX[h.color] || '#7C9A82';
  if (future) return `<span class="w-7 h-7 rounded-full border border-dashed border-line inline-block"></span>`;
  if (done) return `<button class="w-7 h-7 rounded-full inline-flex items-center justify-center text-white hover:brightness-95" style="background:${h.color === 'sage' ? 'rgb(var(--primary))' : hex}" data-act="habit-cell" data-id="${h.id}" data-d="${k}">${ic('check', 'text-[16px]')}</button>`;
  if (part) return `<button class="w-7 h-7 rounded-full inline-flex items-center justify-center text-[9px] font-mono border-2" style="border-color:${hex};background:${hex}22" data-act="habit-cell" data-id="${h.id}" data-d="${k}" title="${v}/${tg}">${v}</button>`;
  return `<button class="w-7 h-7 rounded-full border-2 border-line hover:border-outline inline-block ${k === today() ? 'border-outline' : ''}" data-act="habit-cell" data-id="${h.id}" data-d="${k}"></button>`;
}

function heatmap() {
  const hs = S.habits(); if (!hs.length) return '';
  const end = today(), weeks = 26;
  const start = addDays(weekStart(end), -7 * (weeks - 1));
  let cols = '';
  for (let w = 0; w < weeks; w++) {
    let c = '';
    for (let d = 0; d < 7; d++) {
      const k = addDays(start, w * 7 + d);
      if (k > end) { c += '<span class="w-3 h-3"></span>'; continue; }
      const r = hs.filter(h => S.habitDone(h, k)).length / hs.length;
      const lvl = r === 0 ? 'bg-subtle' : r < 0.34 ? 'bg-sage-t' : r < 0.67 ? 'bg-sage' : 'bg-primary';
      c += `<span class="w-3 h-3 rounded-[3px] ${lvl}" title="${parseD(k).getDate()} ${MONTHS_S[parseD(k).getMonth()]}: ${Math.round(r * 100)}%"></span>`;
    }
    cols += `<div class="flex flex-col gap-1">${c}</div>`;
  }
  return `<div class="card p-6"><div class="flex items-center justify-between mb-4"><h3 class="h-title">Полгода в привычках</h3>
    <div class="flex items-center gap-1.5 text-label text-muted">Меньше<span class="w-3 h-3 rounded-[3px] bg-subtle"></span><span class="w-3 h-3 rounded-[3px] bg-sage-t"></span><span class="w-3 h-3 rounded-[3px] bg-sage"></span><span class="w-3 h-3 rounded-[3px] bg-primary"></span>Больше</div></div>
    <div class="flex gap-1 overflow-x-auto scroll-thin pb-1">${cols}</div></div>`;
}

export default {
  html() {
    const hs = S.habits();
    const animated = S.settings().theme === 'animation';
    const wk = weekDays(ui.habitWeek || today());
    const t = today();
    const thisWeek = weekDays(t).filter(k => k <= t);
    const possible = hs.length * thisWeek.length;
    const doneW = hs.reduce((s, h) => s + thisWeek.filter(k => S.habitDone(h, k)).length, 0);
    const streakAll = (() => { let s = 0, k = t; if (!hs.length) return 0; if (!hs.every(h => S.habitDone(h, k))) k = addDays(k, -1); while (s < 999 && hs.some(h => S.habitDone(h, k))) { s++; k = addDays(k, -1); } return s; })();
    const best = Math.max(0, ...hs.map(S.habitBest));
    const goals = S.all('goals').filter(g => !g.archived).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    return `<div class="p-6 max-w-[1500px] mx-auto flex flex-col @6xl:flex-row gap-6 fade-in">
      <div class="flex-1 min-w-0 flex flex-col gap-6">
        ${waterHabit() ? waterCard(today(), { big: true }) : ''}
        <div class="grid grid-cols-2 @4xl:grid-cols-4 gap-4">
          ${[['Серия', `🔥 ${streakAll} ${plural(streakAll, 'день', 'дня', 'дней')}`, 'дней подряд хоть с одной привычкой'], ['За неделю', `${possible ? Math.round(doneW / possible * 100) : 0}%`, `${doneW} из ${possible} отметок`], ['Лучшая серия', `${best} ${plural(best, 'день', 'дня', 'дней')}`, 'по одной привычке'], ['Привычек', `${hs.length}`, 'активных']].map(([a, b, c], i) => `<div class="card p-5"><div class="text-label text-muted mb-1">${a}</div><div class="text-h1 ${i === 1 ? 'text-primary font-mono' : ''}">${b}</div><div class="text-[11px] text-muted mt-1">${c}</div></div>`).join('')}
        </div>
        <div class="card p-6">
          <div class="flex items-center justify-between mb-4">
            <h3 class="h-title">Трекер недели</h3>
            <div class="flex items-center gap-2"><button class="icon-btn !w-8 !h-8" data-act="habit-week" data-d="-7">${ic('chevron_left', 'text-[18px]')}</button><span class="text-label text-muted w-32 text-center">${fmtRange(wk[0], wk[6])}</span><button class="icon-btn !w-8 !h-8" data-act="habit-week" data-d="7">${ic('chevron_right', 'text-[18px]')}</button>
            <button class="btn-primary !h-8 ml-2" data-act="habit-new">${ic('add', 'text-[18px]')}Привычка</button></div>
          </div>
          ${hs.length ? `<table class="w-full"><thead><tr class="text-label text-muted border-b border-line"><th class="text-left font-medium py-2">Привычка</th>${wk.map(k => `<th class="font-medium w-11 ${k === t ? 'text-primary' : ''}">${WD[(parseD(k).getDay() + 6) % 7]}<div class="text-[10px] font-mono opacity-70">${parseD(k).getDate()}</div></th>`).join('')}<th class="font-medium w-14">Настрой</th><th class="font-medium w-16">Серия</th><th class="font-medium w-20 text-right">Тренд</th><th class="w-16"></th></tr></thead>
          <tbody>${hs.map(h => {
            const trend = Array.from({ length: 8 }, (_, i) => { const ws = addDays(weekStart(t), -7 * (7 - i)); return [0, 1, 2, 3, 4, 5, 6].filter(d => S.habitDone(h, addDays(ws, d))).length; });
            const st = S.habitStreak(h), tree=animated?treeProgress(h,t):null;
            return `<tr class="border-b border-line/70 last:border-0 group">
              <td class="py-3"><div class="flex items-center gap-3">${tree?`<span class="an-habit-track-tree" title="${tree.label}, ${tree.text}">${tree.svg}</span>`:`<span class="w-8 h-8 rounded t-${h.color} flex items-center justify-center">${ic(h.icon || 'check_circle', 'text-[18px]')}</span>`}<div><div class="text-body">${esc(h.name)}</div>${tree?`<div class="an-growth-label">${tree.text} · ${tree.label}</div>`:''}${h.target > 1 || h.remind?.mode ? `<div class="text-[11px] text-muted flex items-center gap-1">${h.target > 1 ? `${h.target} ${esc(h.unit || '')} в день` : ''}${h.remind?.mode ? `<span class="inline-flex items-center gap-0.5 text-primary" title="${esc(remindLabel(h.remind))}">${ic('notifications_active', 'text-[13px]')}${esc(remindLabel(h.remind))}${nextReminder(h) ? ` · след. ${nextReminder(h)}` : ''}</span>` : ''}</div>` : ''}</div></div></td>
              ${wk.map(k => `<td class="text-center">${cell(h, k)}</td>`).join('')}
              <td class="text-center">${(() => { const md = missedDays(h); return `<span class="inline-flex" title="${md ? esc(missText(h.name, md)) : 'Всё по плану!'}">${face(missMood(md), 38)}</span>`; })()}</td>
              <td class="text-center text-sm2 font-mono">${st ? `🔥 ${st}` : '<span class="text-muted">—</span>'}</td>
              <td class="text-right">${sparkline(trend, COLOR_HEX[h.color])}</td>
              <td class="text-right whitespace-nowrap"><button class="icon-btn !w-7 !h-7 ${h.remind?.mode ? '!text-primary' : 'opacity-0 group-hover:opacity-100'}" data-act="habit-edit" data-id="${h.id}" title="Напоминание">${ic(h.remind?.mode ? 'notifications_active' : 'notification_add', 'text-[18px]', !!h.remind?.mode)}</button><button class="icon-btn !w-7 !h-7 opacity-0 group-hover:opacity-100" data-act="habit-menu" data-id="${h.id}">${ic('more_vert', 'text-[18px]')}</button></td></tr>`;
          }).join('')}</tbody></table>
          <div class="text-[11px] text-muted mt-3">${window.RitmAndroid ? 'Нажмите на кружок — отметить. Для привычек с целью (например, 8 стаканов) нажатие добавляет +1, долгое нажатие — убавляет.' : 'Клик по кружку — отметить. Для привычек с целью (например, 8 стаканов) клик добавляет +1, правый клик — убавляет.'}</div>`
        : `<div class="py-12 text-center text-muted flex flex-col items-center gap-3">${ic('autorenew', 'text-[40px] text-sage')}Добавьте первую привычку<button class="btn-primary" data-act="habit-new">${ic('add', 'text-[18px]')}Новая привычка</button></div>`}
        </div>
        ${heatmap()}
      </div>
      <aside class="w-full @6xl:w-[340px] shrink-0 flex flex-col gap-4">
        <div class="flex items-center justify-between"><h3 class="text-h2">Цели</h3><button class="btn-primary !h-8" data-act="goal-new">${ic('add', 'text-[18px]')}Новая цель</button></div>
        ${goals.map(g => goalCard(g, true)).join('') || `<div class="card p-6 text-center text-muted">Целей пока нет</div>`}
        <a data-go="goals" class="text-label text-muted hover:text-ink text-center">Все цели →</a>
      </aside>
    </div>`;
  },
  mount(root) {
    mountViz(root);
    root.querySelectorAll('[data-act=habit-cell]').forEach(b => b.addEventListener('contextmenu', e => {
      e.preventDefault();
      const h = S.get('habits', b.dataset.id), k = b.dataset.d;
      if (!h.log?.[k]) return; h.log[k]--; if (!h.log[k]) delete h.log[k]; S.put('habits', h);
    }));
  },
};

export function habitModal(id) {
  const h = id ? S.get('habits', id) : { name: '', icon: 'check_circle', color: 'sage', target: 1, unit: '', log: {}, order: Date.now() };
  const r = h.remind || {};
  modal(`<form class="p-6 flex flex-col gap-4"><div class="text-h2">${id ? 'Привычка' : 'Новая привычка'}</div>
    <input name="name" class="inp text-title" placeholder="Например: Медитация" value="${esc(h.name)}" autofocus required>
    <div class="grid grid-cols-2 gap-3">
      <label><span class="lbl">Сколько раз в день</span><input type="number" min="1" name="target" class="inp" value="${h.target || 1}"></label>
      <label><span class="lbl">Единица (необязательно)</span><input name="unit" class="inp" value="${esc(h.unit || '')}" placeholder="стаканов, мин"></label>
    </div>
    <div><span class="lbl">Иконка</span><div class="grid grid-cols-9 gap-1" data-icons>${ICONS.map(i => `<button type="button" data-i="${i}" class="h-9 rounded flex items-center justify-center hover:bg-subtle ${h.icon === i ? 'bg-primary-c text-on-primary-c' : 'text-muted'}">${ic(i, 'text-[20px]')}</button>`).join('')}</div></div>
    <div><span class="lbl">Цвет</span><div class="flex gap-2" data-colors>${COLORS.map(c => `<button type="button" data-c="${c}" class="w-7 h-7 rounded-full d-${c} ${h.color === c ? 'ring-2 ring-offset-2 ring-primary ring-offset-card' : ''}"></button>`).join('')}</div></div>
    <div class="rounded-md border border-line p-4 flex flex-col gap-3">
      <div class="flex items-center gap-2 text-title">${ic('notifications_active', 'text-[20px] text-primary')}Напоминание</div>
      <select name="rmode" class="inp" data-rmode>
        <option value="" ${!r.mode ? 'selected' : ''}>Не напоминать</option>
        <option value="interval" ${r.mode === 'interval' ? 'selected' : ''}>С интервалом после последней отметки</option>
        <option value="times" ${r.mode === 'times' ? 'selected' : ''}>В определённое время</option>
      </select>
      <label class="${r.mode === 'interval' ? '' : 'hidden'}" data-r="interval"><span class="lbl">Напоминать через</span><select name="every" class="inp">${[[20, '20 минут'], [30, '30 минут'], [45, '45 минут'], [60, '1 час'], [90, '1,5 часа'], [120, '2 часа'], [180, '3 часа'], [240, '4 часа']].map(([v, n]) => `<option value="${v}" ${+(r.every || 60) === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="${r.mode === 'times' ? '' : 'hidden'}" data-r="times"><span class="lbl">Время через запятую</span><input name="times" class="inp" value="${esc((r.times || ['09:00']).join(', '))}" placeholder="09:00, 14:00, 21:00"></label>
      <div class="grid grid-cols-2 gap-3 ${r.mode ? '' : 'hidden'}" data-r="hours"><label><span class="lbl">Активно с</span><input type="time" name="from" class="inp" value="${r.from || '08:00'}"></label><label><span class="lbl">до</span><input type="time" name="to" class="inp" value="${r.to || '23:00'}"></label></div>
      <div class="text-[11px] text-muted">Напоминания приходят большим окном с кнопками «Ок» и «Потом» (повтор через 5 минут; на третий раз «Потом» будет убегать). Работают, пока приложение открыто (можно свернуть). Когда цель на день выполнена — затихают до завтра.</div>
      <button type="button" class="btn-ghost !h-8 self-start" data-x="preview">${ic('visibility', 'text-[16px]')}Посмотреть, как выглядит</button>
    </div>
    <div class="flex justify-end gap-2 pt-2"><button type="button" class="btn-ghost" data-x="no">Отмена</button><button class="btn-primary">Сохранить</button></div></form>`, {
    width: 480, bind: (b, close) => {
      b.querySelectorAll('[data-i]').forEach(x => x.onclick = () => { h.icon = x.dataset.i; b.querySelectorAll('[data-i]').forEach(y => y.className = y.className.replace('bg-primary-c text-on-primary-c', 'text-muted')); x.className = x.className.replace('text-muted', 'bg-primary-c text-on-primary-c'); });
      b.querySelectorAll('[data-c]').forEach(x => x.onclick = () => { h.color = x.dataset.c; b.querySelectorAll('[data-c]').forEach(y => y.classList.remove('ring-2', 'ring-offset-2', 'ring-primary', 'ring-offset-card')); x.classList.add('ring-2', 'ring-offset-2', 'ring-primary', 'ring-offset-card'); });
      b.querySelector('[data-x=no]').onclick = close;
      b.querySelector('[data-x=preview]').onclick = () => { const nm = b.querySelector('[name=name]').value.trim() || 'Привычка'; close(); previewReminder({ ...h, name: nm, icon: h.icon }, 0); };
      const rm = b.querySelector('[data-rmode]');
      rm.onchange = () => { b.querySelector('[data-r=interval]').classList.toggle('hidden', rm.value !== 'interval'); b.querySelector('[data-r=times]').classList.toggle('hidden', rm.value !== 'times'); b.querySelector('[data-r=hours]').classList.toggle('hidden', !rm.value); };
      b.querySelector('form').onsubmit = e => {
        e.preventDefault(); const f = new FormData(e.target);
        h.name = f.get('name').trim(); h.target = Math.max(1, +f.get('target') || 1); h.unit = f.get('unit');
        const mode = f.get('rmode');
        h.remind = mode ? { mode, every: +f.get('every') || 60, times: String(f.get('times') || '').split(/[,;\s]+/).map(x => x.trim()).filter(x => /^\d{1,2}:\d{2}$/.test(x)).map(x => x.padStart(5, '0')), from: f.get('from') || '08:00', to: f.get('to') || '23:00' } : null;
        S.put('habits', h); close();
        if (mode && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
      };
    },
  });
}

act('habit-new', () => habitModal());
act('habit-edit', (el) => habitModal(el.dataset.id));
act('habit-week', (el) => setUI({ habitWeek: addDays(ui.habitWeek || today(), +el.dataset.d) }));
act('habit-cell', (el) => {
  const h = S.get('habits', el.dataset.id), k = el.dataset.d, tg = h.target || 1;
  h.log = h.log || {};
  const v = h.log[k] || 0;
  h.log[k] = tg > 1 ? (v >= tg ? 0 : v + 1) : (v ? 0 : 1);
  if (h.log[k] > v && k === today()) h.lastTick = Date.now();
  if (!h.log[k]) delete h.log[k];
  S.put('habits', h);
});
act('habit-menu', (el) => {
  const h = S.get('habits', el.dataset.id);
  const hs = S.habits(), i = hs.findIndex(x => x.id === h.id);
  const swap = (j) => { const o = hs[j]; if (!o) return; const a = h.order; h.order = o.order; o.order = a; if (h.order === o.order) h.order += j > i ? 1 : -1; S.put('habits', o, true); S.put('habits', h); };
  menu(el, [
    { icon: 'edit', label: 'Изменить', onClick: () => habitModal(h.id) },
    { icon: 'arrow_upward', label: 'Выше', onClick: () => swap(i - 1) },
    { icon: 'arrow_downward', label: 'Ниже', onClick: () => swap(i + 1) },
    { icon: 'archive', label: 'В архив', onClick: () => { h.archived = true; S.put('habits', h); toast('Привычка в архиве', { undo: () => { h.archived = false; S.put('habits', h); } }); } },
    '-', { icon: 'delete', label: 'Удалить', danger: true, onClick: async () => { if (await confirmBox(`Удалить привычку «${h.name}» со всей историей?`)) S.del('habits', h.id); } },
  ], { align: 'right' });
});
