import * as S from '../store.js';
import { esc, today, addDays, fmtDayWd, fmtDay, MOODS, moodEmoji, EMOTIONS, emotionColor, parseD, MONTHS_N, dkey } from '../util.js';
import { act, ic, ui, navigate, toast } from '../ui.js';
import * as AI from '../ai.js';
import { isKawaii, moodFace } from '../mascot.js';

const QUESTIONS = [
  ['good', 'Что сегодня получилось?'],
  ['worry', 'Что меня беспокоит?'],
  ['learn', 'Чему я научилась?'],
  ['gratitude', 'Три благодарности'],
];
let openQ = new Set(['good']);
let savedAt = 0;
let filterMood = 0;
let renderedDate = null;

// Plain journal navigation always follows the local day. An explicit date in
// a journal link is a deliberate historical selection, not a persisted default.
export function journalDateForRoute(hash, now = today()) {
  const [route, query = ''] = String(hash).replace(/^#\/?/, '').split('?');
  if (route !== 'journal') return now;
  const date = new URLSearchParams(query).get('date');
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= now && dkey(parseD(date)) === date) return date;
  return now;
}

function openDate(date) {
  const now = today();
  if (!date || date > now || !/^\d{4}-\d{2}-\d{2}$/.test(date) || dkey(parseD(date)) !== date) return;
  navigate(date === now ? 'journal' : 'journal?date=' + date);
}

const MOOD_BG = { 5: 'bg-primary', 4: 'bg-sage', 3: 'bg-sand', 2: 'bg-lavender', 1: 'bg-peach' };

function moodChart(entries) {
  const days = 30, t = today();
  const pts = [];
  for (let i = days - 1; i >= 0; i--) { const k = addDays(t, -i); const j = S.get('journal', k); if (j && j.mood) pts.push([days - 1 - i, j.mood]); }
  if (pts.length < 2) return `<div class="h-24 flex items-center justify-center text-sm2 text-muted">Отмечайте настроение — здесь появится график</div>`;
  const W = 240, H = 90;
  const x = (i) => i / (days - 1) * W, y = (v) => H - (v - 1) / 4 * (H - 10) - 5;
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H + 14}" class="w-full h-auto">
    ${[1, 3, 5].map(v => `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="rgb(var(--line))" stroke-dasharray="3 3"/>`).join('')}
    <path d="${d} L${x(pts[pts.length - 1][0])},${H} L${x(pts[0][0])},${H} Z" fill="#7C9A82" opacity=".12"/>
    <path d="${d}" fill="none" stroke="#7C9A82" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map(p => `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="2.5" fill="#49654F"/>`).join('')}
    <text x="0" y="${H + 12}" font-size="9" fill="rgb(var(--muted))">30 дней назад</text><text x="${W}" y="${H + 12}" font-size="9" text-anchor="end" fill="rgb(var(--muted))">сегодня</text></svg>`;
}

function donut(entries) {
  const cnt = {};
  entries.forEach(j => (j.emotions || []).forEach(e => cnt[e] = (cnt[e] || 0) + 1));
  const total = Object.values(cnt).reduce((a, b) => a + b, 0);
  if (!total) return `<div class="text-sm2 text-muted">Выбирайте эмоции в записях — здесь появится статистика</div>`;
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const hex = { sage: '#7C9A82', lavender: '#A89CC8', peach: '#E8B4A0', sky: '#9DB8D3', sand: '#D9C29C', gray: '#ABAAB0' };
  let acc = 0; const r = 30, c = 2 * Math.PI * r;
  const segs = top.map(([e, n]) => { const len = n / total * c; const s = `<circle r="${r}" cx="40" cy="40" fill="none" stroke="${hex[emotionColor(e)]}" stroke-width="14" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-acc}" transform="rotate(-90 40 40)"/>`; acc += len; return s; }).join('');
  return `<div class="flex items-center gap-4"><svg width="80" height="80"><circle r="${r}" cx="40" cy="40" fill="none" stroke="rgb(var(--subtle))" stroke-width="14"/>${segs}</svg>
    <div class="flex flex-col gap-1">${top.map(([e, n]) => `<div class="flex items-center gap-2 text-sm2"><span class="w-2 h-2 rounded-full" style="background:${hex[emotionColor(e)]}"></span>${e[0].toUpperCase() + e.slice(1)} ${Math.round(n / total * 100)}%</div>`).join('')}</div></div>`;
}

// find the habit whose completion best correlates with mood
function insight(entries) {
  const withMood = entries.filter(j => j.mood);
  if (withMood.length < 7) return 'Ведите дневник хотя бы неделю — я найду связи между привычками и настроением.';
  let best = null;
  for (const h of S.habits()) {
    const on = withMood.filter(j => S.habitDone(h, j.date)), off = withMood.filter(j => !S.habitDone(h, j.date));
    if (on.length < 3 || off.length < 3) continue;
    const a = on.reduce((s, j) => s + j.mood, 0) / on.length, b = off.reduce((s, j) => s + j.mood, 0) / off.length;
    const diff = (a - b) / b;
    if (!best || Math.abs(diff) > Math.abs(best.diff)) best = { h, diff };
  }
  if (!best || Math.abs(best.diff) < 0.05) return 'Пока явных связей между привычками и настроением не видно — продолжайте отмечать.';
  const pct = Math.round(Math.abs(best.diff) * 100);
  return best.diff > 0 ? `В дни, когда есть «${esc(best.h.name)}», настроение выше на ${pct}%.` : `В дни с «${esc(best.h.name)}» настроение ниже на ${pct}% — интересно, почему?`;
}

function aiCard(k, j) {
  const busy = AI.journalSummaryState(k) === 'busy';
  const has = j.ai && j.ai.text;
  if (!AI.aiReady()) return `<div class="mt-6 rounded-lg border border-dashed border-line p-4 text-sm2 text-muted flex items-center gap-3">${ic('auto_awesome', 'text-[20px] text-primary')}<span>Подключите ИИ в <a data-act="go-settings" data-id="ai" class="underline cursor-pointer">Настройках</a> — и после каждого заполненного дня здесь появится короткое резюме с позиции психолога и коуча.</span></div>`;
  return `<div class="mt-6 rounded-lg t-sage p-5">
    <div class="flex items-center justify-between mb-2"><div class="flex items-center gap-2 text-title">${ic('auto_awesome', 'text-[20px]', true)}Взгляд психолога и коуча</div>
      ${has && !busy ? `<div class="flex gap-1"><button class="icon-btn !w-8 !h-8 !text-current" data-act="j-ai-chat" title="Обсудить в чате">${ic('forum', 'text-[18px]')}</button><button class="icon-btn !w-8 !h-8 !text-current" data-act="j-ai-sum" title="Обновить резюме">${ic('refresh', 'text-[18px]')}</button></div>` : ''}</div>
    ${busy ? `<div class="text-sm2 opacity-80 flex items-center gap-2">${ic('progress_activity', 'text-[18px] animate-spin')}Анализирую день…</div>`
      : has ? `<div class="text-sm2 leading-relaxed">${AI.md(j.ai.text)}</div>`
        : `<div class="text-sm2 opacity-80 mb-3">${AI.dayHasContent(k) ? 'Резюме ещё нет.' : 'Заполните настроение и пару строк о дне — и попросите резюме.'}</div><button class="btn-primary !h-8" data-act="j-ai-sum">Получить резюме дня</button>`}
  </div>`;
}

export default {
  fullBleed: true,
  mount() { AI.maybeAutoSummary(ui.journalDate || today()); },
  html() {
    const k = journalDateForRoute(location.hash);
    if (renderedDate !== k) savedAt = 0;
    // Editing handlers and AI act on the visible date. When a midnight refresh
    // is deferred while typing, that text is still saved to the visible day.
    renderedDate = ui.journalDate = k;
    const j = S.journalDoc(k);
    const entries = S.all('journal').filter(x => x.mood || x.text || (x.emotions || []).length || Object.values(x.answers || {}).some(Boolean)).sort((a, b) => b.date.localeCompare(a.date));
    const list = filterMood ? entries.filter(e => e.mood === filterMood) : entries;
    if (!list.some(e => e.date === today())) list.unshift(entries.find(e => e.date === today()) || { date: today(), placeholder: true });
    const t = today(), D = parseD(t);
    const monthDays = new Date(D.getFullYear(), D.getMonth() + 1, 0).getDate();
    const g = j.gratitude || ['', '', ''];
    const analytics = `        <h3 class="text-h2">Аналитика</h3>
        <div class="flex items-center gap-2"><span class="text-label text-muted flex items-center gap-1">${ic('auto_awesome', 'text-[16px] text-primary')}Анализ ИИ:</span><button class="btn-ghost !h-8 !px-3 flex-1" data-act="j-ai-period" data-d="7">неделя</button><button class="btn-ghost !h-8 !px-3 flex-1" data-act="j-ai-period" data-d="30">месяц</button></div>
        <div class="card p-5"><div class="text-title mb-3">Настроение за 30 дней</div>${moodChart(entries)}</div>
        <div class="card p-5"><div class="text-title mb-3">Частые эмоции</div>${donut(entries.filter(e => e.date >= addDays(today(), -30)))}</div>
        <div class="rounded-lg p-5 t-sage flex gap-3 text-sm2">${ic('auto_awesome', 'text-[20px] shrink-0')}<span>${insight(entries)}</span></div>
        <div class="card p-5 text-sm2"><div class="text-title mb-2">Средние значения</div>${(() => { const w = entries.filter(e => e.date >= addDays(today(), -7)); const mm = w.filter(e => e.mood); const ee = w.filter(e => e.energy); return `<div class="flex justify-between py-1"><span class="text-muted">Настроение (7 дней)</span><span class="font-mono">${mm.length ? (mm.reduce((s, e) => s + e.mood, 0) / mm.length).toFixed(1) : '—'} / 5</span></div><div class="flex justify-between py-1"><span class="text-muted">Энергия (7 дней)</span><span class="font-mono">${ee.length ? (ee.reduce((s, e) => s + e.energy, 0) / ee.length).toFixed(1) : '—'} / 10</span></div><div class="flex justify-between py-1"><span class="text-muted">Записей всего</span><span class="font-mono">${entries.length}</span></div>`; })()}</div>
`;
    return `<div class="h-full flex">
      <div class="w-[250px] @5xl:w-[320px] shrink-0 border-r border-line flex flex-col p-4 gap-3 overflow-y-auto scroll-thin" data-keep-scroll="jlist">
        <div class="card p-4"><div class="text-label text-muted mb-2">${MONTHS_N[D.getMonth()]} ${D.getFullYear()} · настроение</div>
          <div class="grid grid-cols-10 gap-1.5">${Array.from({ length: monthDays }, (_, i) => { const dk = dkey(new Date(D.getFullYear(), D.getMonth(), i + 1)); const e = S.get('journal', dk); return `<button class="h-3.5 rounded-full ${e && e.mood ? MOOD_BG[e.mood] : 'bg-subtle'} ${dk === k ? 'ring-2 ring-primary ring-offset-1 ring-offset-card' : ''}" title="${i + 1}" data-act="j-open" data-d="${dk}"></button>`; }).join('')}</div></div>
        <div class="flex gap-1 justify-between">${[0, ...MOODS.map(m => m.v)].map(v => `<button class="flex-1 h-8 rounded-md text-[16px] ${filterMood === v ? 'bg-primary-c' : 'hover:bg-subtle'}" data-act="j-filter" data-v="${v}" title="${v ? 'Только с этим настроением' : 'Все записи'}">${v ? moodEmoji(v) : '<span class="text-label">Все</span>'}</button>`).join('')}</div>
        ${list.map(e => {
          const txt = e.placeholder ? 'Новая запись на сегодня…' : (e.text || Object.values(e.answers || {}).find(Boolean) || (e.gratitude || []).find(Boolean) || 'Без текста');
          return `<button class="text-left card p-4 hover:border-outline ${e.date === k ? '!border-primary !border-2' : ''}" data-act="j-open" data-d="${e.date}">
          <div class="flex items-center justify-between mb-1"><span class="text-title">${e.date === t ? 'Сегодня' : e.date === addDays(t, -1) ? 'Вчера' : fmtDay(e.date)}</span><span class="text-[20px]">${moodEmoji(e.mood)}</span></div>
          <div class="text-sm2 text-muted line-clamp-2 mb-2">${esc(txt)}</div>
          <div class="flex flex-wrap gap-1">${(e.emotions || []).slice(0, 3).map(x => `<span class="pill t-${emotionColor(x)}">${esc(x)}</span>`).join('')}</div></button>`;
        }).join('')}
        <input type="date" class="inp mt-2" value="${k}" max="${t}" data-change="j-date" title="Открыть любую дату">
      </div>
      <div class="flex-1 min-w-0 overflow-y-auto scroll-thin p-6" data-keep-scroll="jedit">
        <div class="card p-7 max-w-[760px] mx-auto">
          <div class="flex items-center justify-between mb-5 pb-5 border-b border-line">
            <h2 class="text-h1">${fmtDayWd(k)}</h2>
            <span class="text-label text-muted flex items-center gap-1" data-saved>${savedAt ? ic('cloud_done', 'text-[16px]') + 'Сохранено' : ''}</span>
          </div>
          <div class="flex items-center justify-between gap-4 flex-wrap mb-4">
            <div class="flex gap-2">${MOODS.map(m => `<button class="w-11 h-11 rounded-full text-[22px] flex items-center justify-center transition ${j.mood === m.v ? 'bg-primary-c ring-2 ring-primary' : 'bg-subtle hover:scale-105'}" title="${m.t}" data-act="j-mood" data-v="${m.v}">${isKawaii() ? moodFace(m.v, 32) : m.e}</button>`).join('')}</div>
            <label class="flex items-center gap-3 text-sm2 text-muted">Энергия<input type="range" min="1" max="10" value="${j.energy || 5}" class="w-32" data-input="j-energy"><span class="font-mono text-ink w-10" data-energy>${j.energy || 5}/10</span></label>
          </div>
          <div class="flex flex-wrap gap-2 mb-6">${EMOTIONS.map(e => { const on = (j.emotions || []).includes(e.n); return `<button class="pill !py-1 !px-3 border ${on ? 't-' + e.c + ' b-' + e.c : 'border-line text-muted hover:text-ink'}" data-act="j-emo" data-n="${e.n}">${e.n}</button>`; }).join('')}</div>
          <div class="flex flex-col gap-3 mb-5">${QUESTIONS.map(([key, q]) => {
            const open = openQ.has(key);
            const filled = key === 'gratitude' ? g.some(Boolean) : (j.answers || {})[key];
            return `<div class="rounded-md border border-line bg-subtle/40">
              <button class="w-full flex items-center gap-2 px-4 py-3 text-title text-left" data-act="j-q" data-k="${key}">${ic(open ? 'arrow_drop_down' : 'arrow_right', 'text-[22px]')}${q}${filled && !open ? ic('check', 'text-[16px] text-primary ml-auto') : ''}</button>
              ${open ? (key === 'gratitude'
                ? `<div class="px-4 pb-3 flex flex-col">${[0, 1, 2].map(i => `<input class="bg-transparent border-0 border-b border-line px-0 py-2 text-body focus:ring-0 focus:border-primary placeholder:text-muted/70" placeholder="${i + 1}." value="${esc(g[i] || '')}" data-input="j-grat" data-i="${i}">`).join('')}</div>`
                : `<textarea rows="3" class="w-full bg-transparent border-0 px-4 pb-3 pt-0 text-body focus:ring-0 resize-none placeholder:text-muted/70" placeholder="Несколько слов…" data-input="j-ans" data-k="${key}">${esc((j.answers || {})[key] || '')}</textarea>`) : ''}
            </div>`;
          }).join('')}</div>
          <textarea rows="8" class="inp !bg-transparent leading-7" placeholder="Свободные мысли. Что хочется запомнить об этом дне?" data-input="j-text">${esc(j.text || '')}</textarea>
          ${k === today() ? (() => { const done = S.tasks().filter(x => x.doneAt && new Date(x.doneAt).toDateString() === new Date().toDateString()); const fm = S.focusMinutes(k, k); return done.length || fm ? `<div class="mt-5 pt-4 border-t border-line text-sm2 text-muted flex flex-wrap gap-x-5 gap-y-1">${done.length ? `<span>${ic('task_alt', 'text-[16px] text-primary')} Сделано задач: ${done.length}</span>` : ''}${fm ? `<span>${ic('timer', 'text-[16px] text-primary')} В фокусе: ${fm} мин</span>` : ''}${S.habits().filter(h => S.habitDone(h, k)).length ? `<span>${ic('autorenew', 'text-[16px] text-primary')} Привычек: ${S.habits().filter(h => S.habitDone(h, k)).length}/${S.habits().length}</span>` : ''}</div>` : ''; })() : ''}
          ${aiCard(k, j)}
        </div>
        <div class="@6xl:hidden max-w-[760px] mx-auto mt-6 flex flex-col gap-4">${analytics}</div>
      </div>
      <aside class="hidden @6xl:flex w-[300px] shrink-0 border-l border-line p-5 flex-col gap-4 overflow-y-auto scroll-thin">
${analytics}      </aside>
    </div>`;
  },
};

function save(j, silent = true) {
  S.put('journal', j, silent);
  savedAt = Date.now();
  const el = document.querySelector('[data-saved]');
  if (el) el.innerHTML = ic('cloud_done', 'text-[16px]') + 'Сохранено';
}
const doc = () => S.journalDoc(ui.journalDate || today());

act('j-open', (el) => openDate(el.dataset.d));
act('j-date', (el) => openDate(el.value));
act('j-filter', (el) => { filterMood = +el.dataset.v; S.emit(); });
act('j-mood', (el) => { const j = doc(); j.mood = j.mood === +el.dataset.v ? 0 : +el.dataset.v; save(j, false); });
act('j-emo', (el) => { const j = doc(); const s = new Set(j.emotions || []); s.has(el.dataset.n) ? s.delete(el.dataset.n) : s.add(el.dataset.n); j.emotions = [...s]; save(j, false); });
act('j-q', (el) => { const k = el.dataset.k; openQ.has(k) ? openQ.delete(k) : openQ.add(k); S.emit(); });
act('j-energy', (el) => { const j = doc(); j.energy = +el.value; document.querySelector('[data-energy]').textContent = `${j.energy}/10`; save(j); });
act('j-ans', (el) => { const j = doc(); j.answers = j.answers || {}; j.answers[el.dataset.k] = el.value; save(j); });
act('j-grat', (el) => { const j = doc(); j.gratitude = j.gratitude || ['', '', '']; j.gratitude[+el.dataset.i] = el.value; save(j); });
act('j-text', (el) => { const j = doc(); j.text = el.value; save(j); });

act('j-ai-sum', () => AI.summarizeDay(ui.journalDate || today(), true));
act('j-ai-period', (el) => AI.analyzePeriod(+el.dataset.d));
act('j-ai-chat', () => AI.openChat('Давай обсудим этот день подробнее. Что мне стоит заметить?'));
