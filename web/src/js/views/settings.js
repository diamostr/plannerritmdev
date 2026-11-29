import * as S from '../store.js';
import { esc, today } from '../util.js';
import { act, ic, toast, confirmBox, projectModal } from '../ui.js';
import * as AI from '../ai.js';
import { THEMES, themeOf } from '../themes.js';
import { avatar, avatarEditor, themeSwatch } from '../profile.js';
import { MOD, isMac, isWebView } from '../util.js';
import { checkUpdate, installUpdate, UPD, DEFAULT_REPO } from '../update.js';
let backups = null;
let autostart = null, models = [], testing = false;
fetch('/api/autostart').then(r => r.json()).then(j => { autostart = j; }).catch(() => { });

export default {
  html() {
    const s = S.settings();
    const counts = { tasks: S.all('tasks').length, events: S.all('events').length, journal: S.all('journal').length, habits: S.all('habits').length };
    const row = (label, ctrl, hint = '') => `<div class="flex items-center justify-between gap-6 py-4 border-b border-line last:border-0"><div><div class="text-body">${label}</div>${hint ? `<div class="text-label text-muted">${hint}</div>` : ''}</div><div class="shrink-0">${ctrl}</div></div>`;
    const sec = (id, icon, title, sub, extra = '') => `<div class="flex items-start gap-3 mb-3" id="set-${id}"><span class="w-10 h-10 rounded-md bg-primary-c text-on-primary-c flex items-center justify-center shrink-0">${ic(icon, 'text-[22px]', true)}</span><div class="flex-1 min-w-0"><div class="flex items-center gap-2"><h3 class="h-title">${title}</h3>${extra}</div><div class="text-sm2 text-muted">${sub}</div></div></div>`;
    const NAV = [['look', 'palette', 'Внешний вид'], ['general', 'tune', 'Общее'], ['cal', 'calendar_month', 'Календарь'], ['ai', 'auto_awesome', 'ИИ'], ['proj', 'folder', 'Проекты'], ['data', 'database', 'Данные'], ['upd', 'system_update', 'Обновления'], ['keys', 'keyboard', 'Клавиши']];
    const th = themeOf(s.theme);
    return `<div class="p-6 max-w-[1080px] mx-auto flex gap-8 fade-in">
      <nav class="hidden @4xl:flex flex-col gap-0.5 w-[200px] shrink-0 sticky top-6 self-start">
        <div class="text-label text-muted px-3 mb-2">Настройки</div>
        ${NAV.map(([id, icon, t]) => `<button class="nav-item !h-9 text-left" data-act="set-jump" data-id="${id}">${ic(icon, 'text-[19px]')}<span class="flex-1">${t}</span></button>`).join('')}
      </nav>
      <div class="flex-1 min-w-0 flex flex-col gap-6">
      <div class="card overflow-hidden" id="set-look">
        <div class="relative px-6 pt-6 pb-5 bg-gradient-to-br from-primary-c/70 via-card to-card">
          <div class="flex items-center gap-5 flex-wrap">
            ${avatar(s, 84, 'ring-4 ring-card shadow-soft')}
            <div class="min-w-0 flex-1">
              <div class="text-label text-muted">Внешний вид</div>
              <div class="text-h1 truncate">${esc(s.name || 'Без имени')}</div>
              <div class="text-sm2 text-muted">Тема «${esc(th.name)}» · ${isMac ? 'macOS' : 'Windows'}</div>
            </div>
          </div>
        </div>
        <div class="px-6 pb-6 grid @3xl:grid-cols-[1fr_1fr] gap-6">
          <div><div class="text-body font-semibold mb-1">Аватар</div><div class="text-label text-muted mb-3">Эмодзи, цвет фона или своё фото</div>${avatarEditor(s, 72)}</div>
          <div><div class="text-body font-semibold mb-1">Как к вам обращаться</div><div class="text-label text-muted mb-3">Имя в приветствии на экране «Сегодня»</div>
            <input class="inp" value="${esc(s.name || '')}" data-change="set-field" data-f="name" placeholder="Имя">
            <div class="text-label text-muted mt-4">Профиль и тему можно быстро сменить кнопкой с аватаром в правом верхнем углу.</div></div>
        </div>
        <div class="px-6 pb-6"><div class="text-body font-semibold mb-1">Тема оформления</div><div class="text-label text-muted mb-3">Цвета, шрифты и мелкие детали интерфейса</div>
          <div class="grid grid-cols-2 @3xl:grid-cols-3 @5xl:grid-cols-5 gap-3">${THEMES.map(t => themeSwatch(t, (s.theme || 'light') === t.id)).join('')}</div></div>
      </div>
      <div class="card p-6">${sec('general', 'tune', 'Общее', 'Погода и запуск')}
        ${row('Город для погоды', `<button class="btn-ghost" data-act="weather-loc">${ic(s.geoAuto === false ? 'location_on' : 'near_me', 'text-[18px]')}${s.geoAuto === false && s.loc ? esc(s.loc.name) : 'Автоматически'}</button>`, 'Можно выбрать любой город мира или определять автоматически')}
        ${autostart && autostart.supported ? row(isMac ? 'Запускать при входе в macOS' : 'Запускать вместе с Windows', `<button class="w-11 h-6 rounded-full relative transition ${autostart.enabled ? 'bg-primary' : 'bg-line'}" data-act="set-autostart"><span class="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${autostart.enabled ? 'left-[22px]' : 'left-0.5'}"></span></button>`, 'Чтобы напоминания о привычках и событиях приходили с самого утра') : ''}
      </div>
      <div class="card p-6">${sec('cal', 'calendar_month', 'Календарь и фокус', 'Границы дня и помодоро')}
        ${row('Начало дня в календаре', `<select class="inp w-28" data-change="set-num" data-f="dayStart">${Array.from({ length: 13 }, (_, i) => `<option ${+s.dayStart === i ? 'selected' : ''} value="${i}">${String(i).padStart(2, '0')}:00</option>`).join('')}</select>`)}
        ${row('Конец дня в календаре', `<select class="inp w-28" data-change="set-num" data-f="dayEnd">${Array.from({ length: 10 }, (_, i) => i + 14).map(i => `<option ${+s.dayEnd === i ? 'selected' : ''} value="${i}">${i}:00</option>`).join('')}</select>`)}
        ${row('Длительность фокуса, мин', `<input type="number" min="5" max="120" class="inp w-28" value="${s.focusMin || 25}" data-change="set-num" data-f="focusMin">`)}
        ${row('Короткий перерыв, мин', `<input type="number" min="1" max="60" class="inp w-28" value="${s.shortMin || 5}" data-change="set-num" data-f="shortMin">`)}
        ${row('Длинный перерыв, мин', `<input type="number" min="5" max="60" class="inp w-28" value="${s.longMin || 15}" data-change="set-num" data-f="longMin">`)}
        ${isMac ? '' : row('Уведомления Windows', `<button class="btn-ghost" data-act="set-notif">${'Notification' in window && Notification.permission === 'granted' ? ic('check', 'text-[18px] text-primary') + 'Включены' : 'Разрешить'}</button>`, 'Напоминания о событиях и окончании фокуса')}
      </div>
      <div class="card p-6">${sec('ai', 'auto_awesome', 'Ассистент ИИ', `${esc(AI.providerName())}: чат, резюме дня, итоги недели`, AI.aiReady() ? '<span class="pill t-sage">подключён</span>' : '')}
        <div class="text-sm2 text-muted mb-3">Чат с ассистентом (кнопка ${ic('auto_awesome', 'text-[16px]')} вверху или ${MOD}+J) видит текущий экран. В дневнике он пишет резюме дня, в обзоре — итоги недели.</div>
        <div class="grid grid-cols-2 @3xl:grid-cols-4 gap-2 mb-3">${Object.entries(AI.PROVIDERS).map(([id, P]) => `<button class="text-left rounded-md border px-3 py-2.5 transition ${AI.provider() === id ? 'border-primary bg-primary-c/40' : 'border-line hover:border-outline'}" data-act="set-ai-provider" data-p="${id}"><div class="text-body font-semibold">${P.name}</div><div class="text-label text-muted">${P.free}</div></button>`).join('')}</div>
        ${(() => {
          const p = AI.provider(), P = AI.PROVIDERS[p], c = AI.pcfg();
          const list = models.length ? models : P.models;
          const modelRow = row('Модель', `<div class="flex gap-2"><input class="inp w-56 font-mono text-[13px]" list="ai-models" value="${esc(c.model || P.model)}" placeholder="${p === 'ollama' ? 'нажмите ⟳' : ''}" data-change="set-ai-cfg" data-f="model"><datalist id="ai-models">${list.map(m => `<option value="${esc(m)}">`).join('')}</datalist><button class="btn-ghost !h-9" data-act="set-models" title="Загрузить список моделей">${ic('sync', 'text-[18px]')}</button></div>`,
            { deepseek: 'deepseek-flash — быстрая и недорогая, deepseek-v4-pro — умнее, но дороже', openrouter: 'openrouter/free сам выбирает свободную бесплатную модель. ⟳ — показать все модели :free', gigachat: 'GigaChat-2 (Lite) — 250 млн бесплатных токенов в год, Pro и Max умнее, но токенов меньше', ollama: 'Модели, скачанные в Ollama. ⟳ — обновить список' }[p]);
          const keyRow = P.keyLabel ? row(P.keyLabel, `<div class="flex gap-2"><input type="password" class="inp w-72 font-mono" value="${esc(c.key || '')}" placeholder="${esc(P.placeholder)}" data-change="set-ai-cfg" data-f="key" data-key-input><button class="icon-btn" data-act="set-showkey" title="Показать">${ic('visibility')}</button></div>`, P.keyHint) : '';
          const G = AI.GUIDES[p];
          const guide = `<div class="rounded-md border border-line bg-subtle/60 p-4 mb-3">
            <div class="flex items-center gap-2 mb-2 text-body font-semibold">${ic('menu_book', 'text-[18px] text-primary')}Как подключить ${esc(P.name)}</div>
            <ol class="list-decimal pl-5 space-y-1 text-sm2">${G.steps.map(t => `<li>${esc(t).replace(/(ollama pull [\w.:-]+)/g, '<span class="font-mono text-[12px] bg-card border border-line rounded px-1">$1</span>')}</li>`).join('')}</ol>
            <div class="flex flex-wrap gap-2 mt-3">${G.links.map(([t, u], i) => `<button class="${i ? 'btn-ghost' : 'btn-primary'} !h-9" data-act="open-ext" data-url="${esc(u)}">${ic('open_in_new', 'text-[17px]')}${esc(t)}</button>`).join('')}</div>
          </div>`;
          const privacy = p === 'ollama'
            ? `<div class="rounded-md t-sage px-3 py-2 text-[12px] mb-2">${ic('lock', 'text-[15px]')} Модель работает прямо на этом компьютере — тексты никуда не отправляются, интернет не нужен.</div>`
            : `<div class="rounded-md t-peach px-3 py-2 text-[12px] mb-2">${ic('shield', 'text-[15px]')} Тексты, которые видит ассистент, отправляются на ${P.where}. Не вносите в планер персональные данные клиентов (ФИО, детали случаев) — или выберите Ollama.</div>`;
          const extra = p === 'deepseek'
            ? row('Режим размышления', `<button class="w-11 h-6 rounded-full relative transition ${s.aiThinking ? 'bg-primary' : 'bg-line'}" data-act="set-toggle" data-f="aiThinking"><span class="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${s.aiThinking ? 'left-[22px]' : 'left-0.5'}"></span></button>`, 'Модель дольше думает перед ответом — глубже, но медленнее и дороже')
              + row('Адрес API', `<input class="inp w-72 font-mono text-[12px]" value="${esc(c.base || 'https://api.deepseek.com')}" data-change="set-ai-cfg" data-f="base">`, 'Менять не нужно. Подойдёт любой OpenAI-совместимый сервис')
            : p === 'ollama' ? row('Адрес Ollama', `<input class="inp w-72 font-mono text-[12px]" value="${esc(c.base || 'http://127.0.0.1:11434')}" data-change="set-ai-cfg" data-f="base">`, 'Менять не нужно, если Ollama на этом компьютере')
            : p === 'gigachat' ? row('Версия API', `<select class="inp w-56" data-change="set-ai-cfg" data-f="scope">${[['GIGACHAT_API_PERS', 'Физлицо'], ['GIGACHAT_API_B2B', 'ИП / юрлицо, предоплата'], ['GIGACHAT_API_CORP', 'ИП / юрлицо, постоплата']].map(([v, t]) => `<option value="${v}" ${(c.scope || 'GIGACHAT_API_PERS') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`, 'Указана в личном кабинете рядом с ключом. Для Freemium — «Физлицо»') : '';
          return guide + privacy + keyRow + modelRow + extra;
        })()}
        ${row('Резюме дня автоматически', `<button class="w-11 h-6 rounded-full relative transition ${s.aiAutoSummary !== false ? 'bg-primary' : 'bg-line'}" data-act="set-toggle" data-f="aiAutoSummary"><span class="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${s.aiAutoSummary !== false ? 'left-[22px]' : 'left-0.5'}"></span></button>`, 'Для заполненных прошедших дней (и сегодняшнего после 20:00) при открытии дневника')}
        <div class="py-4 border-b border-line"><div class="flex items-center justify-between mb-2"><div><div class="text-body">Системный промт ассистента</div><div class="text-label text-muted">Кто он, как говорит, на что опирается. Действует во всех ответах</div></div><button class="btn-text !h-8" data-act="set-prompt-reset" data-f="aiPrompt">Вернуть стандартный</button></div>
          <textarea rows="9" class="inp text-sm2 leading-6" data-change="set-field" data-f="aiPrompt">${esc(s.aiPrompt || AI.DEFAULT_PROMPT)}</textarea></div>
        <div class="py-4 border-b border-line"><div class="flex items-center justify-between mb-2"><div><div class="text-body">Инструкция для резюме дня</div><div class="text-label text-muted">Что именно писать в дневнике после заполненного дня</div></div><button class="btn-text !h-8" data-act="set-prompt-reset" data-f="aiJournalPrompt">Вернуть стандартный</button></div>
          <textarea rows="6" class="inp text-sm2 leading-6" data-change="set-field" data-f="aiJournalPrompt">${esc(s.aiJournalPrompt || AI.DEFAULT_JOURNAL_PROMPT)}</textarea></div>
        <div class="pt-4 flex items-center gap-3"><button class="btn-primary" data-act="set-ai-test" ${testing ? 'disabled' : ''}>${ic(testing ? 'progress_activity' : 'bolt', 'text-[18px] ' + (testing ? 'animate-spin' : ''))}Проверить подключение</button><span class="text-sm2 text-muted" data-ai-test-result></span></div>
      </div>
      <div class="card p-6">${sec('proj', 'folder', 'Проекты', 'Цвета и названия — используются в задачах, майндмапе и быстрой мысли')}
        ${S.projects().map(p => row(`<span class="inline-flex items-center gap-2"><span class="w-3 h-3 rounded-full d-${p.color}"></span>${esc(p.name)}</span>`, `<button class="btn-text" data-act="edit-project" data-id="${p.id}">Изменить</button>`)).join('')}
        <button class="btn-ghost mt-3" data-act="new-project">${ic('add', 'text-[18px]')}Новый проект</button>
      </div>
      <div class="card p-6">${sec('data', 'database', 'Данные', 'Всё хранится локально, без облака')}
        <div class="text-sm2 text-muted mb-2">Все данные хранятся только на этом компьютере${S.dataDir ? `, в папке:<div class="font-mono text-[12px] text-ink bg-subtle rounded px-2 py-1 mt-1 break-all">${esc(S.dataDir)}</div>` : '.'} Резервная копия делается автоматически раз в день (хранятся 30 последних).</div>
        <div class="text-label text-muted mb-4">Задач: ${counts.tasks} · событий: ${counts.events} · записей в дневнике: ${counts.journal} · привычек: ${counts.habits}</div>
        <div class="flex flex-wrap gap-2">
          <button class="btn-ghost" data-act="set-export">${ic('download', 'text-[18px]')}Скачать резервную копию</button>
          ${isWebView ? '' : `<label class="btn-ghost cursor-pointer">${ic('upload', 'text-[18px]')}Восстановить из файла<input type="file" accept=".json" class="hidden" data-change="set-import"></label>`}
          <button class="btn-ghost" data-act="set-backups">${ic('history', 'text-[18px]')}Автокопии</button>
          <button class="btn-danger" data-act="set-wipe">${ic('delete_sweep', 'text-[18px]')}Очистить всё и начать с нуля</button>
        </div>
      </div>
      ${backups ? `<div class="card p-6"><div class="flex items-center justify-between mb-3"><h3 class="h-title">Автоматические копии</h3><button class="icon-btn" data-act="set-backups-close">${ic('close')}</button></div>
        <div class="text-sm2 text-muted mb-3">Все изменения записываются в базу сразу. Копии: каждые 10 минут, пока вы что-то меняете (последние 48), и одна за каждый день (30 дней). Перед восстановлением текущие данные тоже сохранятся в копию.</div>
        <div class="flex flex-col divide-y divide-line">${backups.map(b => `<div class="flex items-center justify-between py-2 text-sm2"><span class="flex-1">${new Date(b.time * 1000).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} <span class="text-muted">· ${b.name.startsWith('auto-') ? 'автосохранение' : b.name.startsWith('ritm-') ? 'копия за день' : b.name.startsWith('before-') ? 'до восстановления' : esc(b.name.replace('.json', ''))}</span></span><span class="text-muted">${Math.round(b.size / 1024)} КБ</span><button class="btn-text !h-8" data-act="set-restore" data-n="${esc(b.name)}">Восстановить</button></div>`).join('') || '<div class="text-muted py-2">Копий пока нет</div>'}</div></div>` : ''}
      <div class="card p-6">${sec('upd', 'system_update', 'Обновления', 'Новые версии приходят из GitHub Releases')}
        ${row('Установленная версия', `<span class="font-mono">${UPD.current || '1.7.2'} · ${isMac ? 'macOS' : 'Windows'}</span>`)}
        ${row('Репозиторий GitHub', `<input class="inp w-72 font-mono text-[12px]" value="${esc(s.updateRepo || DEFAULT_REPO)}" data-change="set-field" data-f="updateRepo" placeholder="владелец/репозиторий">`, 'Обновления берутся из раздела Releases')}
        ${row('Токен GitHub', `<input type="password" class="inp w-72 font-mono text-[12px]" value="${esc(s.githubToken || '')}" data-change="set-field" data-f="githubToken" placeholder="только для закрытого репозитория">`, 'Нужен, только если репозиторий закрытый: GitHub → Settings → Developer settings → Fine-grained tokens, доступ Contents: Read-only')}
        <div class="pt-4 flex items-center gap-3 flex-wrap">
          <button class="btn-ghost" data-act="upd-check" ${UPD.busy ? 'disabled' : ''}>${ic(UPD.busy === 'check' ? 'progress_activity' : 'sync', 'text-[18px] ' + (UPD.busy === 'check' ? 'animate-spin' : ''))}Проверить обновления</button>
          ${UPD.info && UPD.info.newer ? `<button class="btn-primary" data-act="upd-install" ${UPD.busy ? 'disabled' : ''}>${ic(UPD.busy === 'install' ? 'progress_activity' : 'download', 'text-[18px] ' + (UPD.busy === 'install' ? 'animate-spin' : ''))}${UPD.busy === 'install' ? 'Скачиваю и устанавливаю…' : 'Обновить до ' + esc(UPD.info.latest)}</button>` : ''}
          <span class="text-sm2 ${UPD.error ? 'text-danger' : 'text-muted'}">${esc(UPD.error || (UPD.info ? (UPD.info.newer ? (UPD.info.asset ? `Доступна версия ${UPD.info.latest}` : `Есть версия ${UPD.info.latest}, но без файла для ${isMac ? 'Mac' : 'Windows'}`) : 'У вас последняя версия ✓') : ''))}</span>
        </div>
        ${UPD.info && UPD.info.newer && UPD.info.notes ? `<div class="mt-3 rounded-md bg-subtle p-3 text-sm2 whitespace-pre-wrap max-h-48 overflow-y-auto">${esc(UPD.info.notes)}</div>` : ''}
      </div>
      <div class="card p-6 text-sm2">${sec('keys', 'keyboard', 'Горячие клавиши', 'Чтобы не тянуться к мышке')}
        <div class="grid grid-cols-2 gap-y-2 gap-x-6">${[[`${MOD} + K`, 'Поиск и переходы'], [`${MOD} + J`, 'Ассистент ИИ'], [`${MOD} + плюс / минус`, 'Масштаб интерфейса'], ['N', 'Новая задача'], [`${MOD} + Shift + Пробел`, 'Быстрая запись'], [isMac ? '⌥ + 1…9' : 'Alt + 1…9', 'Переключение разделов'], ['Пробел (в «Фокусе»)', 'Старт / пауза таймера'], ['Esc', 'Закрыть окно или панель'], ['Tab / Enter (майндмап)', 'Новая ветка / соседний узел'], ['Delete (майндмап)', 'Удалить узел']].map(([k, d]) => `<div class="flex items-center gap-3"><span class="font-mono text-[12px] bg-subtle border border-line rounded px-2 py-0.5 whitespace-nowrap">${k}</span><span class="text-muted">${d}</span></div>`).join('')}</div>
      </div>
      <div class="text-center text-label text-muted pb-4">Ритм · личный планер · версия ${UPD.current || '1.7.2'}</div>
    </div></div>`;
  },
};

act('set-backups', async () => { try { backups = await (await fetch('/api/backups')).json(); } catch (e) { backups = []; } S.emit(); });
act('set-backups-close', () => { backups = null; S.emit(); });
act('set-restore', async (el) => {
  if (!(await confirmBox(`Восстановить данные из копии «${el.dataset.n}»?`, 'Восстановить'))) return;
  const r = await fetch('/api/backups/restore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: el.dataset.n }) });
  if (r.ok) { await S.load({ fresh: true }); backups = null; S.emit(); toast('Данные восстановлены'); } else toast('Не удалось восстановить');
});
act('upd-check', () => checkUpdate(true));
act('upd-install', () => installUpdate());
act('set-jump', (el) => { const t = document.getElementById('set-' + el.dataset.id); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
act('set-field', (el) => { const s = S.settings(); s[el.dataset.f] = el.dataset.f.startsWith('aiPrompt') || el.dataset.f === 'aiJournalPrompt' ? el.value : el.value.trim(); S.put('settings', s); });
act('set-toggle', (el) => { const s = S.settings(), f = el.dataset.f; s[f] = f === 'aiAutoSummary' ? s[f] === false : !s[f]; S.put('settings', s); });
act('set-geo', (el) => { const s = S.settings(); s.geoAuto = el.dataset.v === '1'; S.put('settings', s); try { localStorage.removeItem('ritm-geo'); } catch (e) { } });
act('set-showkey', () => { const i = document.querySelector('[data-key-input]'); if (i) i.type = i.type === 'password' ? 'text' : 'password'; });
act('set-prompt-reset', (el) => { const s = S.settings(); s[el.dataset.f] = ''; S.put('settings', s); toast('Возвращён стандартный текст'); });
act('set-autostart', async () => {
  const r = await fetch('/api/autostart', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: !(autostart && autostart.enabled) }) });
  autostart = await r.json(); if (!autostart.ok) toast('Не получилось: ' + (autostart.error || '')); S.emit();
});
act('set-models', async () => {
  try {
    models = await AI.aiModels();
    if (!models.length) { toast(AI.provider() === 'ollama' ? 'В Ollama нет скачанных моделей — выполните ollama pull qwen3:8b' : 'Список моделей пуст'); return; }
    if (AI.provider() === 'ollama' && !AI.pcfg().model) AI.setPcfg('model', models[0]);
    toast(`Найдено моделей: ${models.length}. Выберите в поле «Модель»`); S.emit();
  } catch (e) { toast('Не удалось получить список: ' + e.message); }
});
act('set-ai-provider', (el) => { const s = S.settings(); if (s.aiProvider === el.dataset.p) return; s.aiProvider = el.dataset.p; models = []; S.put('settings', s); if (el.dataset.p === 'ollama' && !AI.pcfg('ollama').model) setTimeout(() => document.querySelector('[data-act="set-models"]')?.click(), 50); });
act('set-ai-cfg', (el) => AI.setPcfg(el.dataset.f, el.value.trim()));
act('set-ai-test', async () => {
  testing = true; S.emit();
  let msg;
  try { const t = await AI.aiOnce([{ role: 'user', content: 'Ответь одним коротким дружелюбным предложением по-русски: связь есть?' }], { temperature: 0.3 }); msg = '✓ ' + t.slice(0, 140); }
  catch (e) { msg = '✗ ' + e.message; }
  testing = false; S.emit();
  setTimeout(() => { const el = document.querySelector('[data-ai-test-result]'); if (el) { el.textContent = msg; el.className = 'text-sm2 ' + (msg.startsWith('✓') ? 'text-primary' : 'text-danger'); } }, 50);
});
act('set-num', (el) => { const s = S.settings(); s[el.dataset.f] = +el.value; S.put('settings', s); });
act('set-notif', async () => { if ('Notification' in window) { const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Уведомления включены' : 'Уведомления запрещены в браузере'); S.emit(); } });
act('set-export', async () => { const { download } = await import('../ui.js'); download(`ritm-backup-${today()}.json`, JSON.stringify(S.exportAll(), null, 1), 'application/json'); });
act('set-import', async (el) => {
  const f = el.files[0]; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data.tasks && !data.settings) throw new Error('bad');
    if (!(await confirmBox('Заменить все текущие данные содержимым файла?', 'Восстановить'))) return;
    const r = await fetch('/api/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    if (!r.ok) throw new Error('server');
    await S.load({ fresh: true }); S.emit(); toast('Данные восстановлены');
  } catch (e) { toast('Не удалось прочитать файл резервной копии'); }
});
act('set-wipe', async () => {
  if (!(await confirmBox('Удалить все задачи, события, привычки, цели, дневник и карты? Перед очисткой будет сохранена резервная копия.', 'Очистить всё'))) return;
  const s = S.settings();
  const keep = { settings: [{ ...s }], projects: S.projects() };
  const r = await fetch('/api/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(keep) });
  if (r.ok) { await S.load({ fresh: true }); S.emit(); toast('Готово. Чистый лист 🌿'); }
});
