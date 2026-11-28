import * as S from '../store.js';
import { esc, uid, today, fmtDay, diffDays, COLORS, COLOR_HEX, ring, plural, addDays } from '../util.js';
import { act, ic, ui, setUI, modal, menu, confirmBox, toast, navigate, taskModal } from '../ui.js';

export function goalCard(g, compact) {
  const p = S.goalProgress(g);
  const hex = COLOR_HEX[g.color] || '#7C9A82';
  const ms = g.milestones || [];
  const linked = S.tasks().filter(t => t.goalId === g.id);
  const habits = (g.habitIds || []).map(id => S.get('habits', id)).filter(Boolean);
  const daysLeft = g.deadline ? diffDays(g.deadline, today()) : null;
  const sub = g.kind === 'number' ? `${g.current || 0} / ${g.target} ${esc(g.unit || '')}` : `${ms.filter(m => m.done).length + linked.filter(S.isDone).length} из ${ms.length + linked.length} этапов`;
  return `<div class="card p-5 ${compact ? '' : 'flex flex-col'}">
    <div class="flex items-center gap-4 ${compact ? 'pb-4 border-b border-line mb-3' : 'mb-4'}">
      ${ring(p, compact ? 48 : 64, compact ? 4 : 5, hex, Math.round(p * 100) + '%')}
      <div class="flex-1 min-w-0"><div class="text-title ${compact ? '' : 'text-h2'} truncate">${esc(g.title)}</div>
        <div class="text-sm2 text-muted">${sub}${daysLeft != null ? ` · ${daysLeft >= 0 ? `ещё ${daysLeft} ${plural(daysLeft, 'день', 'дня', 'дней')}` : 'срок прошёл'}` : ''}</div></div>
      <button class="icon-btn !w-8 !h-8" data-act="goal-menu" data-id="${g.id}">${ic('more_vert', 'text-[18px]')}</button>
    </div>
    ${g.kind === 'number' ? `<div class="flex items-center gap-2 ${compact ? 'mb-2' : 'mb-4'}"><button class="btn-ghost !h-8 !px-3" data-act="goal-num" data-id="${g.id}" data-d="-1">−1</button><div class="flex-1 h-2 rounded-full bg-subtle overflow-hidden"><div class="h-full rounded-full" style="width:${p * 100}%;background:${hex}"></div></div><button class="btn-ghost !h-8 !px-3" data-act="goal-num" data-id="${g.id}" data-d="1">+1</button></div>` : ''}
    <div class="flex flex-col gap-1.5">
      ${ms.map((m, i) => `<div class="flex items-center gap-2.5 text-sm2 group"><span class="chk !w-[18px] !h-[18px] ${m.done ? 'on' : ''}" data-act="goal-ms" data-id="${g.id}" data-i="${i}">${m.done ? ic('check', 'text-[12px]') : ''}</span><span class="flex-1 ${m.done ? 'line-through text-muted' : ''}">${esc(m.title)}</span>${compact ? '' : `<button class="opacity-0 group-hover:opacity-100 text-muted hover:text-danger" data-act="goal-ms-del" data-id="${g.id}" data-i="${i}">${ic('close', 'text-[16px]')}</button>`}</div>`).join('')}
      ${linked.slice(0, compact ? 3 : 50).map(t => `<div class="flex items-center gap-2.5 text-sm2"><span class="chk !w-[18px] !h-[18px] ${S.isDone(t) ? 'on' : ''}" data-act="toggle-task" data-id="${t.id}">${S.isDone(t) ? ic('check', 'text-[12px]') : ''}</span><span class="flex-1 truncate cursor-pointer hover:text-primary ${S.isDone(t) ? 'line-through text-muted' : ''}" data-act="open-task" data-id="${t.id}">${esc(t.title)}</span>${ic('task_alt', 'text-[14px] text-muted')}</div>`).join('')}
      ${compact && linked.length > 3 ? `<div class="text-label text-muted">и ещё ${linked.length - 3} задач</div>` : ''}
    </div>
    ${compact ? '' : `
      <form class="flex items-center gap-2 mt-2" data-ms-add="${g.id}">${ic('add', 'text-muted text-[18px]')}<input name="m" class="flex-1 bg-transparent outline-none text-sm2 placeholder:text-muted" placeholder="Добавить этап" data-refocus="ms-${g.id}"></form>
      <div class="flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-line">
        ${habits.map(h => `<span class="pill t-${h.color}">${ic(h.icon, 'text-[14px]')}${esc(h.name)} · 🔥${S.habitStreak(h)}</span>`).join('')}
        <button class="pill border border-dashed border-line text-muted hover:text-ink" data-act="goal-link-habit" data-id="${g.id}">${ic('autorenew', 'text-[14px]')}Привязать привычку</button>
        <button class="pill border border-dashed border-line text-muted hover:text-ink" data-act="goal-add-task" data-id="${g.id}">${ic('add_task', 'text-[14px]')}Задача к цели</button>
      </div>`}
  </div>`;
}

export function goalModal(id) {
  const g = id ? S.get('goals', id) : { title: '', kind: 'milestones', color: 'sage', milestones: [], target: 10, current: 0, unit: '', deadline: '' };
  modal(`<form class="p-6 flex flex-col gap-4"><div class="text-h2">${id ? 'Цель' : 'Новая цель'}</div>
    <input name="title" class="inp text-title" placeholder="Например: Запустить курс" value="${esc(g.title)}" autofocus required>
    <div><span class="lbl">Как измерять прогресс</span><div class="seg w-full" data-kind>
      <button type="button" class="flex-1 ${g.kind !== 'number' ? 'on' : ''}" data-k="milestones">Этапы и задачи</button><button type="button" class="flex-1 ${g.kind === 'number' ? 'on' : ''}" data-k="number">Число (например, 24 книги)</button></div></div>
    <div class="grid grid-cols-3 gap-3 ${g.kind === 'number' ? '' : 'hidden'}" data-num>
      <label><span class="lbl">Сейчас</span><input type="number" name="current" class="inp" value="${g.current || 0}"></label>
      <label><span class="lbl">Цель</span><input type="number" name="target" class="inp" value="${g.target || 10}"></label>
      <label><span class="lbl">Единица</span><input name="unit" class="inp" value="${esc(g.unit || '')}" placeholder="книг"></label></div>
    <label class="${g.kind === 'number' ? 'hidden' : ''}" data-ms><span class="lbl">Этапы — каждый с новой строки</span><textarea name="ms" rows="4" class="inp" placeholder="Программа курса&#10;Запись уроков&#10;Лендинг">${esc((g.milestones || []).map(m => m.title).join('\n'))}</textarea></label>
    <div class="grid grid-cols-2 gap-3"><label><span class="lbl">Срок</span><input type="date" name="deadline" class="inp" value="${g.deadline || ''}"></label>
      <div><span class="lbl">Цвет</span><div class="flex gap-2 pt-1.5" data-colors>${COLORS.map(c => `<button type="button" data-c="${c}" class="w-7 h-7 rounded-full d-${c} ${g.color === c ? 'ring-2 ring-offset-2 ring-primary ring-offset-card' : ''}"></button>`).join('')}</div></div></div>
    <div class="flex justify-end gap-2 pt-2"><button type="button" class="btn-ghost" data-x="no">Отмена</button><button class="btn-primary">Сохранить</button></div></form>`, {
    width: 520, bind: (b, close) => {
      b.querySelectorAll('[data-k]').forEach(x => x.onclick = () => { g.kind = x.dataset.k; b.querySelectorAll('[data-k]').forEach(y => y.classList.toggle('on', y === x)); b.querySelector('[data-num]').classList.toggle('hidden', g.kind !== 'number'); b.querySelector('[data-ms]').classList.toggle('hidden', g.kind === 'number'); });
      b.querySelectorAll('[data-c]').forEach(x => x.onclick = () => { g.color = x.dataset.c; b.querySelectorAll('[data-c]').forEach(y => y.classList.remove('ring-2', 'ring-offset-2', 'ring-primary', 'ring-offset-card')); x.classList.add('ring-2', 'ring-offset-2', 'ring-primary', 'ring-offset-card'); });
      b.querySelector('[data-x=no]').onclick = close;
      b.querySelector('form').onsubmit = e => {
        e.preventDefault(); const f = new FormData(e.target);
        g.title = f.get('title').trim(); g.deadline = f.get('deadline') || null;
        g.current = +f.get('current') || 0; g.target = Math.max(1, +f.get('target') || 1); g.unit = f.get('unit');
        const lines = f.get('ms').split('\n').map(s => s.trim()).filter(Boolean);
        const old = g.milestones || [];
        g.milestones = lines.map(l => old.find(m => m.title === l) || { id: uid(), title: l, done: false });
        S.put('goals', g); close();
      };
    },
  });
}

export default {
  html() {
    const goals = S.all('goals').sort((a, b) => (a.archived - b.archived) || (a.createdAt || 0) - (b.createdAt || 0));
    const active = goals.filter(g => !g.archived), arch = goals.filter(g => g.archived);
    const avg = active.length ? active.reduce((s, g) => s + S.goalProgress(g), 0) / active.length : 0;
    return `<div class="p-6 max-w-[1300px] mx-auto fade-in">
      <div class="flex items-center justify-between mb-6">
        <div class="flex items-center gap-4">${ring(avg, 56, 5, '#7C9A82', Math.round(avg * 100) + '%')}<div><div class="text-h2">Средний прогресс по целям</div><div class="text-sm2 text-muted">${active.length} ${plural(active.length, 'активная цель', 'активные цели', 'активных целей')} · задачи и привычки влияют на прогресс автоматически</div></div></div>
        <button class="btn-primary" data-act="goal-new">${ic('add', 'text-[18px]')}Новая цель</button>
      </div>
      <div class="grid grid-cols-1 @4xl:grid-cols-2 gap-6">${active.map(g => goalCard(g, false)).join('') || `<div class="card p-12 text-center text-muted col-span-2 flex flex-col items-center gap-3">${ic('flag', 'text-[40px] text-sage')}Поставьте первую цель — большую или маленькую<button class="btn-primary" data-act="goal-new">Новая цель</button></div>`}</div>
      ${arch.length ? `<div class="mt-10"><div class="text-label text-muted mb-3">Достигнутые и архив</div><div class="grid grid-cols-1 @4xl:grid-cols-3 gap-4 opacity-70">${arch.map(g => `<div class="card p-4 flex items-center gap-3">${ic('emoji_events', 'text-sand text-[24px]')}<span class="flex-1">${esc(g.title)}</span><button class="text-label text-muted hover:text-ink" data-act="goal-unarchive" data-id="${g.id}">вернуть</button></div>`).join('')}</div></div>` : ''}
    </div>`;
  },
  mount(root) {
    root.querySelectorAll('[data-ms-add]').forEach(f => f.onsubmit = e => {
      e.preventDefault(); const v = f.m.value.trim(); if (!v) return;
      f.m.dataset.rerender = '1';
      const g = S.get('goals', f.dataset.msAdd); g.milestones = [...(g.milestones || []), { id: uid(), title: v, done: false }]; S.put('goals', g);
    });
  },
};

act('goal-new', () => goalModal());
act('goal-num', (el) => { const g = S.get('goals', el.dataset.id); g.current = Math.max(0, (g.current || 0) + +el.dataset.d); S.put('goals', g); if (g.current >= g.target && +el.dataset.d > 0) toast('Цель достигнута! 🎉'); });
act('goal-ms', (el) => { const g = S.get('goals', el.dataset.id); const m = g.milestones[+el.dataset.i]; m.done = !m.done; S.put('goals', g); if (S.goalProgress(g) >= 1) toast('Все этапы пройдены! 🎉'); });
act('goal-ms-del', (el) => { const g = S.get('goals', el.dataset.id); g.milestones.splice(+el.dataset.i, 1); S.put('goals', g); });
act('goal-unarchive', (el) => { const g = S.get('goals', el.dataset.id); g.archived = false; S.put('goals', g); });
act('goal-add-task', (el) => taskModal({ goalId: el.dataset.id }));
act('goal-link-habit', (el) => {
  const g = S.get('goals', el.dataset.id);
  menu(el, S.habits().map(h => ({ label: h.name, icon: h.icon, check: (g.habitIds || []).includes(h.id), onClick: () => { const s = new Set(g.habitIds || []); s.has(h.id) ? s.delete(h.id) : s.add(h.id); g.habitIds = [...s]; S.put('goals', g); } })));
});
act('goal-menu', (el) => {
  const g = S.get('goals', el.dataset.id);
  menu(el, [
    { icon: 'edit', label: 'Изменить', onClick: () => goalModal(g.id) },
    { icon: 'add_task', label: 'Добавить задачу к цели', onClick: () => taskModal({ goalId: g.id }) },
    { icon: 'emoji_events', label: 'Отметить достигнутой / в архив', onClick: () => { g.archived = true; S.put('goals', g); toast('Цель перенесена в архив 🎉'); } },
    '-', { icon: 'delete', label: 'Удалить', danger: true, onClick: async () => { if (await confirmBox(`Удалить цель «${g.title}»?`)) { S.tasks().filter(t => t.goalId === g.id).forEach(t => { t.goalId = null; S.put('tasks', t, true); }); S.del('goals', g.id); } } },
  ], { align: 'right' });
});
