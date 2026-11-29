import * as S from '../store.js';
import { esc, today, addDays, fmtDur, weekStart, WD, parseD } from '../util.js';
import { act, ic, menu, toast } from '../ui.js';
import * as timer from '../timer.js';

export default {
  fullBleed: true,
  html() {
    const T = timer.T, tot = timer.total(), l = timer.left();
    const task = T.taskId && S.get('tasks', T.taskId);
    const r = 130, c = 2 * Math.PI * r;
    const fm = S.focusMinutes(today(), today());
    const s = S.settings();
    const sessions = S.all('focus').filter(f => f.date === today() && f.type === 'focus').sort((a, b) => b.at - a.at);
    const ws = weekStart();
    const week = [0, 1, 2, 3, 4, 5, 6].map(i => S.focusMinutes(addDays(ws, i), addDays(ws, i)));
    const maxW = Math.max(30, ...week);
    const modes = [['focus', `Фокус ${s.focusMin || 25}`], ['short', `Перерыв ${s.shortMin || 5}`], ['long', `Длинный перерыв ${s.longMin || 15}`]];
    const sounds = [['rain', 'rainy', 'Дождь'], ['cafe', 'local_cafe', 'Кафе'], ['forest', 'forest', 'Лес'], ['white', 'graphic_eq', 'Белый шум']];
    return `<div class="absolute inset-0 focus-bg flex flex-col">
      <div class="flex items-center justify-center pt-6 relative">
        <a data-go="practices" class="absolute left-6 top-6 pill bg-card/80 border border-line !py-1.5 !px-3 text-muted hover:text-ink">${ic('arrow_back', 'text-[16px]')}Практики</a>
        <div class="flex bg-card/80 backdrop-blur border border-line rounded-full p-1 shadow-soft">${modes.map(([m, n]) => `<button class="px-4 py-1.5 rounded-full text-label ${T.mode === m ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'}" data-act="tm-mode" data-v="${m}">${n}</button>`).join('')}</div>
        <div class="absolute right-6 top-6 pill bg-card/80 border border-line !py-1.5 !px-3 text-ink">${ic('timer', 'text-[16px] text-primary')}${fmtDur(fm)} в фокусе сегодня</div>
      </div>
      <div class="flex-1 flex flex-col items-center justify-center gap-7">
        <div class="relative ${document.documentElement.classList.contains('kawaii') ? 'timer-ears' : ''}" style="width:${r * 2 + 24}px;height:${r * 2 + 24}px">
          <svg width="${r * 2 + 24}" height="${r * 2 + 24}" class="absolute inset-0">
            <circle cx="${r + 12}" cy="${r + 12}" r="${r}" fill="rgb(var(--card))" stroke="rgb(var(--line))" stroke-width="8"/>
            <circle data-timer-ring cx="${r + 12}" cy="${r + 12}" r="${r}" fill="none" stroke="${T.mode === 'focus' ? '#7C9A82' : '#9DB8D3'}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (l / tot)}" transform="rotate(-90 ${r + 12} ${r + 12})" style="transition:stroke-dashoffset 1s linear"/>
          </svg>
          <div class="absolute inset-0 flex flex-col items-center justify-center gap-3">
            <div class="text-[64px] leading-none font-semibold tracking-tight tabular-nums" data-timer>${timer.fmt(l)}</div>
            <div class="flex gap-2">${[0, 1, 2, 3].map(i => `<span class="w-2.5 h-2.5 rounded-full ${i < T.cycle ? 'bg-primary' : i === T.cycle && T.mode === 'focus' ? 'bg-primary-c border border-primary' : 'border border-outline'}"></span>`).join('')}</div>
            <div class="text-label text-muted">${T.mode === 'focus' ? 'Время сосредоточиться' : 'Время отдохнуть'}</div>
          </div>
        </div>
        <button class="flex items-center gap-2 bg-card border border-line rounded-full px-5 py-2.5 shadow-soft hover:border-outline max-w-[480px]" data-act="tm-task">
          <span class="w-2.5 h-2.5 rounded-full d-${task ? S.projColor(task.projectId) : 'gray'}"></span><span class="text-title truncate">${task ? esc(task.title) : 'Выбрать задачу для фокуса'}</span>${ic('expand_more', 'text-[18px] text-muted')}</button>
        <div class="flex items-center gap-5">
          <button class="w-12 h-12 rounded-full bg-card border border-line flex items-center justify-center hover:bg-subtle" data-act="tm-stop" title="Стоп (сохранит прошедшее время)">${ic('stop', 'text-[22px]')}</button>
          <button class="w-[72px] h-[72px] rounded-full bg-primary text-on-primary flex items-center justify-center shadow-pop hover:brightness-110" data-act="timer-toggle" title="Пробел">${ic(T.running ? 'pause' : 'play_arrow', 'text-[38px]', true)}</button>
          <button class="w-12 h-12 rounded-full bg-card border border-line flex items-center justify-center hover:bg-subtle" data-act="tm-skip" title="Пропустить">${ic('skip_next', 'text-[22px]')}</button>
        </div>
        ${task && !S.isDone(task) ? `<button class="text-label text-muted hover:text-primary flex items-center gap-1" data-act="tm-done">${ic('task_alt', 'text-[16px]')}Задача выполнена</button>` : ''}
      </div>
      <div class="flex items-end justify-between px-6 pb-6 gap-6">
        <div class="card p-4 w-[260px] hidden @5xl:block"><div class="text-label text-muted mb-3">Фокус за неделю</div>
          <div class="flex items-end gap-2 h-20">${week.map((v, i) => `<div class="flex-1 flex flex-col items-center gap-1"><div class="w-full rounded-t ${addDays(ws, i) === today() ? 'bg-primary' : 'bg-primary/40'}" style="height:${Math.max(3, v / maxW * 64)}px" title="${fmtDur(v)}"></div><span class="text-[10px] text-muted">${WD[i]}</span></div>`).join('')}</div></div>
        <div class="flex items-center gap-2 bg-card/90 backdrop-blur border border-line rounded-full px-3 py-2 shadow-soft">
          ${sounds.map(([k, i, n]) => `<button class="pill !py-1.5 !px-3 ${T.sound === k ? 't-sage border border-sage' : 'text-muted hover:text-ink'}" data-act="tm-sound" data-v="${k}">${ic(i, 'text-[16px]')}${n}</button>`).join('')}
          <span class="w-px h-6 bg-line mx-1"></span>${ic('volume_up', 'text-[18px] text-muted')}
          <input type="range" min="0" max="1" step="0.05" value="${T.volume}" class="w-24" data-input="tm-vol">
        </div>
        <div class="card p-4 w-[260px] hidden @5xl:block"><div class="text-label text-muted mb-2">Сессии сегодня · ${sessions.length}</div>
          <div class="flex flex-col gap-1.5 max-h-24 overflow-y-auto scroll-thin">${sessions.map(f => { const t = f.taskId && S.get('tasks', f.taskId); return `<div class="flex items-center gap-2 text-sm2"><span class="font-mono text-muted text-[11px]">${new Date(f.at).toTimeString().slice(0, 5)}</span><span class="flex-1 truncate">${t ? esc(t.title) : 'Без задачи'}</span><span class="font-mono text-[11px]">${f.minutes}м</span></div>`; }).join('') || '<div class="text-sm2 text-muted">Пока нет — начните первую 🌱</div>'}</div></div>
      </div>
    </div>`;
  },
};

act('tm-mode', (el) => timer.setMode(el.dataset.v));
act('tm-stop', () => { timer.stop(); toast('Таймер остановлен'); });
act('tm-skip', () => timer.skip());
act('tm-sound', (el) => timer.setSound(el.dataset.v));
act('tm-vol', (el) => timer.sound.setVolume(+el.value));
act('tm-done', () => { const id = timer.T.taskId; S.toggleTask(id); timer.setTask(null); toast('Отлично! Задача выполнена 🎉'); });
act('tm-task', (el) => {
  const list = [...S.tasksForDay(today()), ...S.tasks().filter(t => t.status === 'doing')].filter((t, i, a) => !S.isDone(t) && a.indexOf(t) === i);
  const others = S.tasks().filter(t => !S.isDone(t) && !list.includes(t)).slice(0, 10);
  menu(el, [
    { header: 'Сегодня и в работе' }, ...list.map(t => ({ label: t.title, dot: S.projColor(t.projectId), check: timer.T.taskId === t.id, onClick: () => timer.setTask(t.id) })),
    ...(others.length ? [{ header: 'Другие' }, ...others.map(t => ({ label: t.title, dot: S.projColor(t.projectId), onClick: () => timer.setTask(t.id) }))] : []),
    '-', { icon: 'block', label: 'Без задачи', onClick: () => timer.setTask(null) },
  ]).style.maxHeight = '60vh';
});
