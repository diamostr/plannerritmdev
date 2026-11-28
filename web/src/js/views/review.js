import * as S from '../store.js';
import { esc, today, addDays, weekStart, fmtRange, fmtDur, moodEmoji, plural, fmtShort, WD } from '../util.js';
import { act, ic, ui, setUI, projPill, toast, navigate } from '../ui.js';
import * as AI from '../ai.js';
let aiBusy = false;

let week = null;
let carry = null; // Set of task ids selected for carry-over

const ws = () => week || weekStart();
export const reviewDoc = (k) => S.get('reviews', k) || { id: k, good: '', improve: '', nextPriorities: ['', '', ''], done: false };

function stats(k) {
  const end = addDays(k, 6);
  const inWeek = (ts) => { if (!ts) return false; const d = new Date(ts); const dk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return dk >= k && dk <= end; };
  const done = S.tasks().filter(t => S.isDone(t) && inWeek(t.doneAt));
  const planned = S.tasks().filter(t => (t.due && t.due >= k && t.due <= end) || (t.scheduled && t.scheduled.date >= k && t.scheduled.date <= end));
  const total = new Set([...done, ...planned].map(t => t.id)).size;
  const fm = S.focusMinutes(k, end);
  const hs = S.habits();
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(k, i)).filter(d => d <= today());
  const hp = hs.length && days.length ? hs.reduce((s, h) => s + days.filter(d => S.habitDone(h, d)).length, 0) / (hs.length * days.length) : 0;
  const moods = days.map(d => S.get('journal', d)).filter(j => j && j.mood);
  const mood = moods.length ? moods.reduce((s, j) => s + j.mood, 0) / moods.length : 0;
  const perDay = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDays(k, i); return S.tasks().filter(t => S.isDone(t) && t.doneAt && new Date(t.doneAt).toDateString() === new Date(d + 'T12:00').toDateString()).length; });
  return { done: done.length, total, fm, hp, mood, perDay, doneList: done };
}

export default {
  html() {
    const k = ws(), r = reviewDoc(k), st = stats(k), t = today();
    const end = addDays(k, 6);
    const unfinished = S.tasks().filter(x => !S.isDone(x) && ((x.due && x.due <= end) || (x.scheduled && x.scheduled.date <= end)));
    if (!carry) carry = new Set(unfinished.map(x => x.id));
    const prev = reviewDoc(addDays(k, -7));
    const prevPr = (prev.nextPriorities || []).filter(Boolean);
    const maxD = Math.max(1, ...st.perDay);
    return `<div class="p-6 max-w-[860px] mx-auto flex flex-col gap-6 fade-in">
      <div class="card p-6">
        <div class="flex items-center justify-between mb-5"><h3 class="h-title">Итоги недели ${r.done ? `<span class="pill t-sage ml-2">${ic('check', 'text-[14px]')}обзор завершён</span>` : ''}</h3>
          <div class="flex items-center gap-1"><button class="icon-btn !w-8 !h-8" data-act="rv-week" data-d="-7">${ic('chevron_left', 'text-[18px]')}</button><span class="text-label text-muted w-40 text-center">${fmtRange(k, end)} ${k.slice(0, 4)}</span><button class="icon-btn !w-8 !h-8 ${k >= weekStart() ? 'opacity-30 pointer-events-none' : ''}" data-act="rv-week" data-d="7">${ic('chevron_right', 'text-[18px]')}</button></div></div>
        <div class="grid grid-cols-2 @3xl:grid-cols-4 gap-4">
          ${[['Задачи выполнены', `${st.done} / ${Math.max(st.total, st.done)}`, ''], ['Часы фокуса', st.fm >= 60 ? `${Math.floor(st.fm / 60)} ч ${st.fm % 60} м` : `${st.fm} м`, 'font-mono'], ['Привычки', `${Math.round(st.hp * 100)}%`, ''], ['Настроение', st.mood ? `${moodEmoji(Math.round(st.mood))} ${st.mood.toFixed(1)} / 5` : '—', '']].map(([a, b, c]) => `<div class="rounded-md border border-line bg-subtle/50 p-4"><div class="text-label text-muted mb-1">${a}</div><div class="text-h2 ${c}">${b}</div></div>`).join('')}
        </div>
        <div class="flex items-end gap-3 h-16 mt-5">${st.perDay.map((v, i) => `<div class="flex-1 flex flex-col items-center gap-1"><div class="w-full rounded-t ${addDays(k, i) === t ? 'bg-primary' : 'bg-sage/50'}" style="height:${Math.max(3, v / maxD * 44)}px" title="${v} ${plural(v, 'задача', 'задачи', 'задач')}"></div><span class="text-[10px] text-muted">${WD[i]}</span></div>`).join('')}</div>
      </div>
      ${prevPr.length ? `<div class="card p-5"><div class="text-title mb-2">Приоритеты, которые вы ставили на эту неделю</div>${prevPr.map((p, i) => `<div class="text-sm2 py-0.5"><span class="text-primary font-semibold mr-2">${i + 1}.</span>${esc(p)}</div>`).join('')}</div>` : ''}
      <div class="rounded-lg t-sage p-5">
        <div class="flex items-center justify-between ${r.ai?.text || aiBusy ? 'mb-2' : ''}"><div class="flex items-center gap-2 text-title">${ic('auto_awesome', 'text-[20px]', true)}Итоги недели от ИИ</div>
          ${AI.aiReady() ? (aiBusy ? `<span class="text-label flex items-center gap-1">${ic('progress_activity', 'text-[16px] animate-spin')}анализирую…</span>` : `<button class="btn-primary !h-8" data-act="rv-ai">${r.ai?.text ? 'Обновить' : 'Проанализировать неделю'}</button>`) : `<button class="btn-primary !h-8" data-act="go-settings" data-id="ai">Подключить ИИ</button>`}</div>
        ${r.ai?.text ? `<div class="text-sm2 leading-relaxed">${AI.md(r.ai.text)}</div>` : ''}
      </div>
      <div class="grid grid-cols-1 @3xl:grid-cols-2 gap-6">
        <div class="card p-6"><h3 class="h-title mb-3">Что прошло хорошо</h3><textarea rows="5" class="inp" placeholder="Чем я горжусь на этой неделе?" data-input="rv-field" data-f="good">${esc(r.good || '')}</textarea></div>
        <div class="card p-6"><h3 class="h-title mb-3">Что можно улучшить</h3><textarea rows="5" class="inp" placeholder="Что сделаю иначе?" data-input="rv-field" data-f="improve">${esc(r.improve || '')}</textarea></div>
      </div>
      <div class="card p-6">
        <div class="flex items-center justify-between mb-4"><h3 class="h-title">Перенести на следующую неделю</h3><span class="text-label text-muted">${unfinished.length} ${plural(unfinished.length, 'незавершённая задача', 'незавершённые задачи', 'незавершённых задач')}</span></div>
        <div class="flex flex-col gap-2">${unfinished.map(x => `<div class="flex items-center gap-3 rounded-md border border-line bg-subtle/40 px-4 py-3">
          <span class="chk ${carry.has(x.id) ? 'on' : ''}" data-act="rv-carry" data-id="${x.id}">${carry.has(x.id) ? ic('check', 'text-[14px]') : ''}</span>
          <span class="flex-1">${esc(x.title)}</span><span class="text-label text-muted">${x.due ? fmtShort(x.due) : ''}</span>${projPill(x.projectId)}</div>`).join('') || '<div class="text-sm2 text-muted">Все задачи недели закрыты — отличная работа! 🌿</div>'}</div>
        ${unfinished.length ? `<div class="text-[11px] text-muted mt-3">Отмеченные задачи получат срок на понедельник следующей недели. Остальные останутся как есть.</div>` : ''}
      </div>
      <div class="card p-6"><h3 class="h-title mb-4">Приоритеты на следующую неделю</h3>
        ${[0, 1, 2].map(i => `<div class="flex items-center gap-4 mb-3"><span class="text-[22px] font-semibold text-primary w-5">${i + 1}</span><input class="inp" placeholder="${['Главный фокус недели…', 'Второй приоритет…', 'Третий фокус недели…'][i]}" value="${esc((r.nextPriorities || [])[i] || '')}" data-input="rv-pr" data-i="${i}"></div>`).join('')}
        <div class="text-[11px] text-muted">Приоритеты появятся на экране «Сегодня» в карточке «Фокус недели».</div>
      </div>
      <div class="flex justify-end pb-6"><button class="btn-primary !h-12 !px-8 !text-body" data-act="rv-finish">Завершить обзор ${ic('check', 'text-[20px]')}</button></div>
    </div>`;
  },
};

const doc = () => reviewDoc(ws());
act('rv-week', (el) => { week = addDays(ws(), +el.dataset.d); carry = null; S.emit(); });
act('rv-field', (el) => { const r = doc(); r[el.dataset.f] = el.value; S.put('reviews', r, true); });
act('rv-pr', (el) => { const r = doc(); r.nextPriorities = r.nextPriorities || ['', '', '']; r.nextPriorities[+el.dataset.i] = el.value; S.put('reviews', r, true); });
act('rv-carry', (el) => { carry.has(el.dataset.id) ? carry.delete(el.dataset.id) : carry.add(el.dataset.id); S.emit(); });
act('rv-finish', () => {
  const r = doc(), nextMon = addDays(ws(), 7);
  let n = 0;
  (carry || new Set()).forEach(id => { const t = S.get('tasks', id); if (t && !S.isDone(t)) { t.due = nextMon > today() ? nextMon : today(); if (t.scheduled && t.scheduled.date < nextMon) t.scheduled = null; S.put('tasks', t, true); n++; } });
  r.done = true; r.doneAt = Date.now();
  S.put('reviews', r);
  carry = null;
  toast(`Обзор завершён${n ? ` · перенесено задач: ${n}` : ''} 🌿`);
  navigate('today');
});

act('rv-ai', async () => {
  if (!AI.requireAI()) return;
  const k = ws(); aiBusy = true; S.emit();
  try { const text = await AI.weekAnalysis(k); const r = reviewDoc(k); r.ai = { text: text.replace(/```ritm-actions[\s\S]*?```/g, '').trim(), at: Date.now() }; S.put('reviews', r, true); }
  catch (e) { toast('ИИ: ' + e.message); }
  aiBusy = false; S.emit();
});
