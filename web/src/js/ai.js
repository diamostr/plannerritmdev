// AI assistant (DeepSeek, OpenRouter, GigaChat, Ollama — all OpenAI-style chat): chat panel, page context, actions, journal summaries.
import * as S from './store.js';
import { esc, uid, today, addDays, weekStart, fmtDay, fmtShort, fmtDayWd, moodEmoji, toHM, toMin, weekDays } from './util.js';
import { act, ic, ui, setUI, toast, navigate, goSettings } from './ui.js';
import { practicesContext, practicesBrief } from './views/practices.js';
import { sportContext } from './views/sport.js';

export const DEFAULT_PROMPT = `Ты — тёплый и внимательный ассистент в личном планере «Ритм». Сочетаешь подход психолога (КПТ, бережное отношение к себе, профилактика выгорания) и коуча (ясные цели, маленькие шаги, приоритизация).
Правила:
— Пиши по-русски, просто и по делу, без воды. Обращайся на «ты».
— Опирайся только на данные, которые видишь. Не придумывай факты.
— Не ставь диагнозов и не давай медицинских рекомендаций.
— Замечай ресурсы и успехи, мягко подсвечивай перегруз и когнитивные искажения.
— Предлагай 1–3 конкретных небольших шага, а не длинные списки.`;

export const DEFAULT_JOURNAL_PROMPT = `Сделай краткое резюме дня (4–6 предложений) с позиции психолога и коуча:
1) эмоциональное состояние и энергия;
2) что поддержало и что получилось;
3) что могло истощать (если видно);
4) одна мягкая рекомендация на завтра.
Без заголовков и списков, тёплым живым текстом.`;

const ACTIONS_HELP = `
ТЫ УМЕЕШЬ МЕНЯТЬ ПЛАНЕР. Ты встроен в приложение «Ритм» и можешь создавать, переносить, менять и удалять задачи, события, привычки, цели и ветки майндмапа. Никогда не отвечай, что не можешь управлять приложением, таблицей или экраном, и не предлагай пользователю сделать это вручную — вместо этого предложи действия.
Как: в КОНЦЕ ответа добавь блок ровно в таком формате (JSON-массив):
\`\`\`ritm-actions
[{"type":"create_task","title":"Пример","due":"YYYY-MM-DD"}]
\`\`\`
Пользователь увидит список и сам нажмёт «Применить». Доступные действия:
{"type":"create_task","title":"...","projectId":"id или пусто","due":"YYYY-MM-DD","priority":0-3,"description":"...","subtasks":["..."]}
{"type":"add_subtasks","taskId":"id","items":["...","..."]}
{"type":"update_task","taskId":"id","title":"...","due":"YYYY-MM-DD","priority":0-3,"status":"idea|planned|doing|done","projectId":"id"}
{"type":"delete_task","taskId":"id"}
{"type":"schedule_task","taskId":"id","date":"YYYY-MM-DD","start":"HH:MM","duration":минуты}
{"type":"create_event","title":"...","date":"YYYY-MM-DD","start":"HH:MM","end":"HH:MM"}
{"type":"update_event","eventId":"id","title":"...","date":"YYYY-MM-DD","start":"HH:MM","end":"HH:MM"}
{"type":"delete_event","eventId":"id"}
{"type":"event_to_task","eventId":"id","due":"YYYY-MM-DD","projectId":"id или пусто"} — перенести событие из расписания в задачи (событие удалится)
{"type":"add_mindmap_nodes","mapId":"id","parentId":"id узла","items":["текст" или {"text":"...","children":[...]}]}
{"type":"create_habit","name":"...","target":1,"unit":""}
{"type":"create_goal","title":"...","milestones":["..."]}
id бери только из данных на экране (они в квадратных скобках). Не добавляй блок, если действий не нужно.`;

const cfg = () => S.settings();

// ---------- providers ----------
// Catalogue of AI providers. Everything except GigaChat and Ollama speaks the OpenAI chat API, so a provider
// is just a base URL + key; `custom` providers added by the user live in settings.aiCustom.
// group: free | router | official | local | custom; tags: free (есть бесплатное), ru (работает из РФ без VPN), rub (оплата в рублях)
export const PROVIDERS = {
  // — бесплатно или с бесплатным тарифом —
  gigachat: { group: 'free', tags: ['free', 'ru'], name: 'GigaChat', model: 'GigaChat-2', models: ['GigaChat-2', 'GigaChat-2-Pro', 'GigaChat-2-Max'], keyLabel: 'Ключ авторизации', keyHint: 'developers.sber.ru → Studio → проект GigaChat API → «Ключ авторизации». Freemium для физлиц бесплатный', placeholder: 'длинный ключ, оканчивается на ==', where: 'серверы Сбера (Россия)', free: 'Freemium для физлиц' },
  openrouter: { group: 'free', tags: ['free'], name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', model: 'openrouter/free', models: ['openrouter/free'], keyHint: 'openrouter.ai → Keys (бесплатно). Модели с «:free» в названии ничего не стоят: 50 запросов в день', placeholder: 'sk-or-…', where: 'OpenRouter и сервис выбранной модели', free: 'сотни моделей, есть :free' },
  groq: { group: 'free', tags: ['free'], name: 'Groq', base: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', keyUrl: 'https://console.groq.com/keys', site: 'console.groq.com', placeholder: 'gsk_…', where: 'серверы Groq (США)', free: 'бесплатный тариф, очень быстрый' },
  gemini: { group: 'free', tags: ['free'], name: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-flash-latest', keyUrl: 'https://aistudio.google.com/apikey', site: 'aistudio.google.com', placeholder: 'AIza…', where: 'серверы Google', free: 'бесплатный тариф', note: 'Из России без VPN не работает' },
  mistral: { group: 'free', tags: ['free'], name: 'Mistral', base: 'https://api.mistral.ai/v1', model: 'mistral-small-latest', keyUrl: 'https://console.mistral.ai/api-keys', site: 'console.mistral.ai', where: 'серверы Mistral (Франция)', free: 'бесплатный тариф Experiment' },
  cerebras: { group: 'free', tags: ['free'], name: 'Cerebras', base: 'https://api.cerebras.ai/v1', model: '', keyUrl: 'https://cloud.cerebras.ai', site: 'cloud.cerebras.ai', placeholder: 'csk-…', where: 'серверы Cerebras (США)', free: 'бесплатный тариф' },
  github: { group: 'free', tags: ['free', 'ru'], name: 'GitHub Models', base: 'https://models.github.ai/inference', model: 'openai/gpt-4.1-mini', keyLabel: 'Токен GitHub', keyUrl: 'https://github.com/settings/personal-access-tokens/new', site: 'github.com', placeholder: 'github_pat_…', where: 'серверы GitHub / Microsoft', free: 'бесплатно с лимитами по GitHub-токену', modelHint: 'Названия моделей — в каталоге github.com/marketplace/models (например openai/gpt-4.1-mini, deepseek/DeepSeek-V3-0324)', steps: ['Откройте создание токена на GitHub (fine-grained token)', 'В разделе Permissions → Account permissions выберите «Models: Read-only»', 'Создайте токен, скопируйте и вставьте ниже'] },
  zhipu: { group: 'free', tags: ['free', 'ru'], name: 'GLM (Zhipu)', base: 'https://open.bigmodel.cn/api/paas/v4', model: '', keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys', site: 'open.bigmodel.cn', where: 'серверы Zhipu (Китай)', free: 'есть бесплатные Flash-модели' },
  // — роутеры: много моделей по одному ключу —
  teamorouter: { group: 'router', tags: ['free'], name: 'TeamoRouter', base: 'https://api.teamorouter.com/v1', model: '', keyUrl: 'https://teamorouter.com/dashboard?tab=api-keys', site: 'teamorouter.com', where: 'TeamoRouter и сервис выбранной модели', free: 'Claude, GPT, Gemini и др., есть Free-модели' },
  aitunnel: { group: 'router', tags: ['ru', 'rub'], name: 'AITUNNEL', base: 'https://api.aitunnel.ru/v1', model: '', keyUrl: 'https://aitunnel.ru', site: 'aitunnel.ru', placeholder: 'sk-aitunnel-…', where: 'AITUNNEL (Россия) и сервис выбранной модели', free: 'GPT, Claude, Gemini — оплата в рублях' },
  proxyapi: { group: 'router', tags: ['ru', 'rub'], name: 'ProxyAPI', base: 'https://api.proxyapi.ru/openai/v1', model: '', keyUrl: 'https://console.proxyapi.ru/keys', site: 'proxyapi.ru', where: 'ProxyAPI (Россия) и OpenAI', free: 'модели OpenAI — оплата в рублях' },
  together: { group: 'router', tags: ['free'], name: 'Together AI', base: 'https://api.together.xyz/v1', model: '', keyUrl: 'https://api.together.ai/settings/api-keys', site: 'together.ai', where: 'серверы Together (США)', free: 'открытые модели, стартовые кредиты' },
  huggingface: { group: 'router', tags: ['free'], name: 'Hugging Face', base: 'https://router.huggingface.co/v1', model: '', keyLabel: 'Токен', keyUrl: 'https://huggingface.co/settings/tokens', site: 'huggingface.co', placeholder: 'hf_…', where: 'Hugging Face и провайдеры моделей', free: 'бесплатные кредиты каждый месяц' },
  nvidia: { group: 'router', tags: ['free'], name: 'NVIDIA NIM', base: 'https://integrate.api.nvidia.com/v1', model: '', keyUrl: 'https://build.nvidia.com', site: 'build.nvidia.com', placeholder: 'nvapi-…', where: 'серверы NVIDIA', free: 'бесплатные кредиты' },
  // — официальные API —
  deepseek: { group: 'official', tags: ['ru'], name: 'DeepSeek', model: 'deepseek-flash', models: ['deepseek-flash', 'deepseek-v4-pro'], keyHint: 'platform.deepseek.com → API keys', placeholder: 'sk-…', where: 'серверы DeepSeek (Китай)', free: 'платно, но недорого' },
  openai: { group: 'official', tags: [], name: 'OpenAI', base: 'https://api.openai.com/v1', model: '', keyUrl: 'https://platform.openai.com/api-keys', site: 'platform.openai.com', placeholder: 'sk-…', where: 'серверы OpenAI (США)', free: 'GPT, платно', note: 'Из России без VPN не работает' },
  anthropic: { group: 'official', tags: [], name: 'Anthropic Claude', base: 'https://api.anthropic.com/v1', model: 'claude-haiku-5-5', keyUrl: 'https://console.anthropic.com/settings/keys', site: 'console.anthropic.com', placeholder: 'sk-ant-…', where: 'серверы Anthropic (США)', free: 'Claude, платно', note: 'Из России без VPN не работает' },
  xai: { group: 'official', tags: [], name: 'xAI Grok', base: 'https://api.x.ai/v1', model: '', keyUrl: 'https://console.x.ai', site: 'console.x.ai', placeholder: 'xai-…', where: 'серверы xAI (США)', free: 'Grok, платно' },
  moonshot: { group: 'official', tags: [], name: 'Kimi (Moonshot)', base: 'https://api.moonshot.ai/v1', model: '', keyUrl: 'https://platform.moonshot.ai/console/api-keys', site: 'platform.moonshot.ai', where: 'серверы Moonshot (Китай)', free: 'недорого' },
  qwen: { group: 'official', tags: [], name: 'Qwen (Alibaba)', base: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', model: '', keyUrl: 'https://modelstudio.console.alibabacloud.com', site: 'alibabacloud.com', where: 'серверы Alibaba Cloud', free: 'есть бесплатная квота' },
  // — на своём компьютере —
  ollama: { group: 'local', tags: ['free', 'ru'], name: 'Ollama', model: '', models: [], noKey: true, where: '', free: 'бесплатно, на этом компьютере' },
  lmstudio: { group: 'local', tags: ['free', 'ru'], name: 'LM Studio', base: 'http://127.0.0.1:1234/v1', model: '', noKey: true, local: true, keyUrl: 'https://lmstudio.ai', where: '', free: 'бесплатно, на этом компьютере', steps: ['Скачайте и установите LM Studio', 'Скачайте модель внутри LM Studio (например Qwen3 8B)', 'Откройте вкладку Developer и включите «Start server»', 'Нажмите ⟳ рядом с «Модель» и выберите её'] },
};
export const PROVIDER_GROUPS = [['free', 'Бесплатно или с бесплатным тарифом'], ['router', 'Роутеры — много моделей по одному ключу'], ['official', 'Официальные API'], ['local', 'На своём компьютере'], ['custom', 'Свои подключения']];
// all providers including the ones added by the user
export function allProviders() {
  const out = { ...PROVIDERS };
  for (const c of (cfg().aiCustom || [])) out[c.id] = { group: 'custom', tags: c.noKey ? ['free'] : [], name: c.name || 'Свой сервис', base: c.base || '', model: '', custom: true, noKey: !!c.noKey, local: /^http:\/\/(127\.0\.0\.1|localhost)/.test(c.base || ''), where: (c.base || '').replace(/^https?:\/\//, '').split('/')[0] || 'выбранный сервис', free: (c.base || '').replace(/^https?:\/\//, '').split('/')[0] || 'OpenAI-совместимый' };
  return out;
}
export const P_ = (p = provider()) => allProviders()[p] || PROVIDERS.deepseek;
// generic connection guide for providers without their own
export function guideFor(p) {
  if (GUIDES[p]) return GUIDES[p];
  const P = P_(p);
  if (P.custom) return { steps: ['Подойдёт любой сервис, совместимый с OpenAI API (раздел «OpenAI-compatible» в его документации)', 'Укажите адрес API — обычно он оканчивается на /v1', 'Вставьте ключ, нажмите ⟳ рядом с «Модель» и выберите модель'], links: [] };
  return { steps: P.steps || [`Зарегистрируйтесь на ${P.site || 'сайте сервиса'}`, `Создайте ${(P.keyLabel || 'API-ключ').toLowerCase()} и скопируйте его`, 'Вставьте его в поле ниже, нажмите ⟳ рядом с «Модель», выберите модель и проверьте подключение'], links: P.keyUrl ? [[P.noKey ? `Открыть ${P.name}` : 'Получить ключ', P.keyUrl]] : [] };
}
// step-by-step connection guides shown in Settings → AI
export const GUIDES = {
  deepseek: { steps: ['Зарегистрируйтесь на platform.deepseek.com (почта или Google)', 'Пополните баланс — хватит пары долларов на месяцы', 'Откройте «API keys» → «Create new API key» и скопируйте ключ', 'Вставьте ключ в поле ниже и нажмите «Проверить подключение»'],
    links: [['Открыть DeepSeek', 'https://platform.deepseek.com/api_keys']] },
  openrouter: { steps: ['Войдите на openrouter.ai — через Google или почту, бесплатно', 'Откройте «Keys» → «Create Key», название любое, лимит можно не ставить', 'Скопируйте ключ (sk-or-…) и вставьте в поле ниже', 'Модель openrouter/free уже выбрана — она бесплатная. Нажмите «Проверить подключение»'],
    links: [['Открыть OpenRouter', 'https://openrouter.ai/keys']] },
  gigachat: { steps: ['Войдите в личный кабинет Сбера для разработчиков по Сбер ID', 'Создайте проект «GigaChat API» для физлица — подключится бесплатный Freemium', 'В настройках проекта нажмите «Получить ключ» и скопируйте «Ключ авторизации» (он показывается один раз)', 'Вставьте его в поле ниже и нажмите «Проверить подключение»', 'Если появится ошибка сертификата — установите сертификат Минцифры с Госуслуг и перезапустите Ритм'],
    links: [['Открыть кабинет Сбера', 'https://developers.sber.ru/studio/workspaces'], ['Инструкция Сбера', 'https://developers.sber.ru/docs/ru/gigachat/individuals-quickstart'], ['Сертификат Минцифры', 'https://www.gosuslugi.ru/crt']] },
  ollama: { steps: ['Скачайте и установите Ollama — она бесплатная', 'Скачайте модель: в Терминале (Mac) или PowerShell (Windows) выполните ollama pull qwen3:8b — хорошо понимает русский. Для слабого компьютера: ollama pull qwen3:4b', 'Оставьте Ollama запущенной и нажмите ⟳ рядом с «Модель»'],
    links: [['Скачать Ollama', 'https://ollama.com/download']] },
};
export async function openExternal(url) {
  try { const j = await (await fetch('/api/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) })).json(); if (j.ok) return; } catch (e) { }
  window.open(url, '_blank');
}
act('open-ext', (el) => openExternal(el.dataset.url));

export const provider = () => allProviders()[cfg().aiProvider] ? cfg().aiProvider : 'deepseek';
export const providerName = () => P_().name;
// DeepSeek keeps the old top-level fields (aiKey/aiModel/aiBase) for compatibility; others live in aiCfg[provider]
export function pcfg(p = provider()) {
  const s = cfg();
  if (p === 'deepseek') return { key: s.aiKey || '', model: s.aiModel || '', base: s.aiBase || '' };
  return { key: '', model: '', base: '', scope: '', ...((s.aiCfg || {})[p] || {}) };
}
export function setPcfg(field, value, p = provider()) {
  const s = cfg();
  if (p === 'deepseek') { s[{ key: 'aiKey', model: 'aiModel', base: 'aiBase' }[field] || field] = value; }
  else { s.aiCfg = s.aiCfg || {}; s.aiCfg[p] = { ...(s.aiCfg[p] || {}), [field]: value }; }
  S.put('settings', s);
}
export const aiReady = () => { const P = P_(), c = pcfg(); return P.noKey ? !!c.model : !!(c.key || '').trim() && !!(c.model || P.model); };
// if no AI is connected: show a hint and open Settings → AI; returns false so callers stop
export function requireAI() {
  if (aiReady()) return true;
  chat.open = false;
  toast(P_().noKey ? `${providerName()} подключён не до конца — выберите модель` : (pcfg().key ? 'Выберите модель ИИ в настройках' : 'Сначала подключите ИИ — это займёт пару минут'));
  goSettings('ai');
  return false;
}
export const notReadyText = () => P_().noKey || pcfg().key ? `Выберите модель ${providerName()} в Настройках` : `Добавьте ${(P_().keyLabel || 'API-ключ').toLowerCase()} ${providerName()} в Настройках`;
const reqBase = () => { const p = provider(), c = pcfg(), P = P_(p); return { provider: ['deepseek', 'openrouter', 'gigachat', 'ollama'].includes(p) ? p : 'openai', base: c.base || P.base || '', key: (c.key || '').trim(), scope: c.scope || '' }; };
export async function aiModels() {
  const p = provider();
  const r = await fetch('/api/ai/models', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(reqBase()) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || j.message || r.status);
  let list = (j.data || j.models || []).map(m => m.id || m.name).filter(Boolean);
  if (p === 'openrouter') list = ['openrouter/free', ...list.filter(id => id.endsWith(':free')).sort()];
  if (p === 'gigachat') list = list.filter(id => !/embed/i.test(id));
  list = list.filter(id => !/embed|whisper|tts|dall-e|moderation|rerank|transcri|audio|image-|imagen|guard/i.test(id));
  return list;
}

// ---------- low-level call (streaming through the local server) ----------
export async function aiStream(messages, onDelta, { signal, temperature = 0.7 } = {}) {
  const s = cfg();
  if (!aiReady()) throw new Error(notReadyText());
  const p = provider(), P = P_(p);
  const body = { model: pcfg().model || P.model, messages, stream: true, temperature };
  if (p === 'deepseek' && !s.aiThinking) body.thinking = { type: 'disabled' };
  if (p === 'gigachat') body.temperature = Math.max(0.01, temperature);
  const r = await fetch('/api/ai/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...reqBase(), body }), signal });
  if (!r.ok) {
    let msg = `Ошибка ${r.status}`;
    try { const j = await r.json(); msg = j.error?.message || j.message || (typeof j.error === 'string' ? j.error : '') || msg; } catch (e) { }
    if (r.status === 401 && p !== 'gigachat') msg = `Неверный ключ ${P.name} (401)`;
    if (r.status === 402) msg = p === 'openrouter' ? 'Эта модель OpenRouter платная — выберите модель с «:free» (402)' : `На балансе ${P.name} закончились средства (402)`;
    if (r.status === 429) msg = p === 'openrouter' ? 'OpenRouter: лимит бесплатных запросов (50 в день или перегрузка модели). Попробуйте позже или другую модель :free' : p === 'gigachat' ? 'GigaChat: слишком много запросов или закончились токены Freemium (429)' : `${P.name}: слишком много запросов (429)`;
    if (r.status === 404 && p === 'ollama') msg = `В Ollama нет модели «${body.model}». Скачайте её: ollama pull ${body.model}`;
    if (r.status === 400 && /thinking/i.test(msg) && body.thinking) { s.aiThinking = true; S.put('settings', s, true); return aiStream(messages, onDelta, { signal, temperature }); }
    throw new Error(msg);
  }
  const ct = r.headers.get('Content-Type') || '';
  if (!ct.includes('event-stream')) { // non-streaming fallback
    const j = await r.json(); const t = j.choices?.[0]?.message?.content || ''; onDelta && onDelta(t, t); return t;
  }
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = '', full = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') continue;
      try {
        const j = JSON.parse(data);
        const d = j.choices?.[0]?.delta?.content || '';
        if (d) { full += d; onDelta && onDelta(d, full); }
      } catch (e) { }
    }
  }
  return full;
}
export async function aiOnce(messages, opts) { return aiStream(messages, null, opts); }

// ---------- data → text for the model ----------
const prj = (id) => S.project(id)?.name || '';
const taskLine = (t) => `- [${t.id}] ${S.isDone(t) ? '✓ ' : ''}${t.title}${prj(t.projectId) ? ` · проект: ${prj(t.projectId)}` : ''}${t.due ? ` · срок ${t.due}` : ''}${t.priority ? ` · приоритет ${t.priority}` : ''} · статус ${t.status}${(t.subtasks || []).length ? ` · подзадачи ${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}` : ''}`;

export function dayText(k, full = true) {
  const j = S.get('journal', k);
  const lines = [`Дата: ${fmtDayWd(k)} (${k})`];
  if (j) {
    if (j.mood) lines.push(`Настроение: ${j.mood}/5 ${moodEmoji(j.mood)}`);
    if (j.energy) lines.push(`Энергия: ${j.energy}/10`);
    if ((j.emotions || []).length) lines.push(`Эмоции: ${j.emotions.join(', ')}`);
    const a = j.answers || {};
    if (a.good) lines.push(`Что получилось: ${a.good}`);
    if (a.worry) lines.push(`Что беспокоит: ${a.worry}`);
    if (a.learn) lines.push(`Чему научилась: ${a.learn}`);
    if ((j.gratitude || []).some(Boolean)) lines.push(`Благодарности: ${j.gratitude.filter(Boolean).join('; ')}`);
    if (j.text) lines.push(`Свободные мысли: ${j.text}`);
  }
  if (full) {
    const done = S.tasks().filter(t => t.doneAt && new Date(t.doneAt).toDateString() === new Date(k + 'T12:00').toDateString());
    if (done.length) lines.push(`Выполнено задач: ${done.map(t => t.title).join('; ')}`);
    const hs = S.habits();
    if (hs.length) lines.push(`Привычки: ${hs.map(h => `${h.name} ${S.habitDone(h, k) ? '✓' : '✗'}`).join(', ')}`);
    const fm = S.focusMinutes(k, k); if (fm) lines.push(`Минут в фокусе: ${fm}`);
    const ev = S.itemsForDay(k).filter(i => i.kind === 'event'); if (ev.length) lines.push(`События: ${ev.map(e => `${e.start || 'весь день'} ${e.title}`).join('; ')}`);
  }
  return lines.join('\n');
}
export const dayHasContent = (k) => { const j = S.get('journal', k); return !!(j && (j.text || Object.values(j.answers || {}).some(Boolean) || (j.gratitude || []).some(Boolean) || (j.mood && (j.emotions || []).length))); };

export function periodText(days, end) {
  const t = end && end < today() ? end : today(), from = addDays(end || today(), -(days - 1));
  const out = [`Период: ${from} — ${t} (${days} дн.)`];
  const js = S.all('journal').filter(j => j.date >= from && j.date <= t).sort((a, b) => a.date.localeCompare(b.date));
  const mm = js.filter(j => j.mood);
  if (mm.length) out.push(`Среднее настроение: ${(mm.reduce((s, j) => s + j.mood, 0) / mm.length).toFixed(1)}/5 по ${mm.length} дням`);
  const done = S.tasks().filter(x => x.doneAt && new Date(x.doneAt) >= new Date(from + 'T00:00') && new Date(x.doneAt) <= new Date(t + 'T23:59'));
  out.push(`Выполнено задач: ${done.length}`);
  out.push(`Минут в фокусе: ${S.focusMinutes(from, t)}`);
  const hs = S.habits();
  if (hs.length) {
    const ds = Array.from({ length: days }, (_, i) => addDays(from, i));
    out.push('Привычки (выполнено дней): ' + hs.map(h => `${h.name} ${ds.filter(d => S.habitDone(h, d)).length}/${days}`).join(', '));
  }
  const open = S.tasks().filter(x => !S.isDone(x) && x.due && x.due < t);
  if (open.length) out.push(`Просрочено задач: ${open.length}`);
  out.push('\nДневник по дням:');
  for (const j of js) {
    const bits = [j.date, j.mood ? `настр. ${j.mood}/5` : '', j.energy ? `энерг. ${j.energy}/10` : '', (j.emotions || []).join(', '), j.answers?.good ? `получилось: ${j.answers.good}` : '', j.answers?.worry ? `беспокоит: ${j.answers.worry}` : '', j.text ? `мысли: ${j.text.slice(0, 400)}` : ''].filter(Boolean);
    out.push('- ' + bits.join(' · '));
  }
  return out.join('\n');
}

function pageContext() {
  const r = (location.hash.replace(/^#\/?/, '') || 'today').split('?')[0];
  const t = today();
  const P = 'Проекты: ' + (S.projects().map(p => `${p.name} [${p.id}]`).join(', ') || 'нет');
  switch (r) {
    case 'today': {
      const items = S.itemsForDay(t);
      return ['Открыт экран «Сегодня».', P, dayText(t), 'Расписание:', ...items.map(i => `- [${i.id}] ${i.start || 'весь день'}${i.end ? '–' + i.end : ''} ${i.title} (${i.kind === 'task' ? 'задача' : 'событие'})`), 'Задачи на сегодня:', ...S.tasksForDay(t).map(taskLine),
        'Главные 3: ' + (S.dayDoc(t).top3 || []).map(id => S.get('tasks', id)?.title).filter(Boolean).join('; ')].join('\n');
    }
    case 'tasks': {
      const list = S.tasks().filter(x => ui.taskProject === 'all' || x.projectId === ui.taskProject);
      const open = ui.openTask && S.get('tasks', ui.openTask);
      return [`Открыт экран «Задачи»${ui.taskProject !== 'all' ? `, проект «${prj(ui.taskProject)}»` : ''}.`, P, `Колонки: ${S.settings().columns.map(c => `${c.name} (${c.id})`).join(', ')}`,
        open ? `\nОТКРЫТАЯ ЗАДАЧА [${open.id}]: ${open.title}\nОписание: ${open.description || '—'}\nПодзадачи: ${(open.subtasks || []).map(s => (s.done ? '✓ ' : '') + s.title).join('; ') || 'нет'}\nКомментарии: ${(open.comments || []).map(c => c.text).join(' | ') || 'нет'}\n` : '',
        'Задачи:', ...list.slice(0, 120).map(taskLine)].join('\n');
    }
    case 'calendar': {
      const days = ui.calView === 'day' ? [ui.calDate] : weekDays(ui.calDate);
      return ['Открыт «Календарь».', P, ...days.map(k => `${fmtDayWd(k)} (${k}): ` + (S.itemsForDay(k).map(i => `[${i.id}] ${i.start || 'весь день'}${i.end ? '–' + i.end : ''} ${i.title} (${i.kind === 'task' ? 'задача' : 'событие'})`).join('; ') || 'свободно')),
        'Незапланированные задачи:', ...S.tasks().filter(x => !S.isDone(x) && !x.scheduled).slice(0, 40).map(x => taskLine(x) + (x.estimate ? ` · оценка ${x.estimate} мин` : ''))].join('\n');
    }
    case 'mindmap': {
      const m = S.get('mindmaps', ui.mindmap) || S.all('mindmaps')[0];
      if (!m) return 'Открыт «Майндмап», карт нет.';
      const lines = [`Открыт «Майндмап»: карта «${m.title}» [${m.id}]${m.projectId ? `, проект «${prj(m.projectId)}»` : ''}. Структура (id узла в скобках):`];
      const walk = (pid, d) => m.nodes.filter(n => n.parent === pid).forEach(n => { lines.push(`${'  '.repeat(d)}- ${n.emoji || ''}${n.text} [${n.id}]${n.taskId ? ' (есть задача)' : ''}${n.done ? ' ✓' : ''}`); walk(n.id, d + 1); });
      const root = m.nodes.find(n => !n.parent); lines.push(`${root.text} [${root.id}]`); walk(root.id, 1);
      return lines.join('\n') + '\n' + P;
    }
    case 'habits': case 'goals': {
      const hs = S.habits();
      return ['Открыт экран «Привычки и цели».', 'Привычки (последние 14 дней):', ...hs.map(h => `- ${h.name}: серия ${S.habitStreak(h)}, лучшая ${S.habitBest(h)}, за 14 дней ${Array.from({ length: 14 }, (_, i) => addDays(t, -i)).filter(d => S.habitDone(h, d)).length}/14`),
        'Цели:', ...S.all('goals').filter(g => !g.archived).map(g => `- ${g.title}: прогресс ${Math.round(S.goalProgress(g) * 100)}%${g.deadline ? `, срок ${g.deadline}` : ''}; этапы: ${(g.milestones || []).map(m => (m.done ? '✓' : '○') + m.title).join(', ')}`)].join('\n');
    }
    case 'journal': return ['Открыт «Дневник».', dayText(ui.journalDate || t), '\nКонтекст последних 14 дней:', periodText(14), practicesBrief() ? '\nПоследние записи в «Практиках»:\n' + practicesBrief() : ''].join('\n');
    case 'practices': return practicesContext();
    case 'sport': return sportContext();
    case 'focus': return ['Открыт «Фокус» (помодоро).', `Сегодня в фокусе: ${S.focusMinutes(t, t)} мин.`, 'Задачи на сегодня:', ...S.tasksForDay(t).map(taskLine)].join('\n');
    case 'review': return ['Открыт «Обзор недели».', periodText(7), practicesBrief() ? '\nПоследние записи в «Практиках»:\n' + practicesBrief() : ''].join('\n');
    default: return 'Открыт экран настроек.';
  }
}

function systemMessage() {
  const s = cfg();
  return [(s.aiPrompt || DEFAULT_PROMPT), `\nСегодня ${fmtDayWd(today())} (${today()}), время ${toHM(new Date().getHours() * 60 + new Date().getMinutes())}. Пользователя зовут ${s.name || ''}.`, ACTIONS_HELP, '\n=== ЧТО СЕЙЧАС НА ЭКРАНЕ ===\n' + pageContext()].join('\n');
}

// ---------- actions ----------
const ACT_TYPES = ['create_task', 'add_subtasks', 'update_task', 'delete_task', 'schedule_task', 'create_event', 'update_event', 'delete_event', 'event_to_task', 'add_mindmap_nodes', 'create_habit', 'create_goal'];
function tryJSON(src) {
  if (!src) return null;
  const clean = src.trim().replace(/,\s*([\]}])/g, '$1');
  try { const a = JSON.parse(clean); const list = (Array.isArray(a) ? a : a && Array.isArray(a.actions) ? a.actions : [a]).filter(x => x && ACT_TYPES.includes(x.type)); return list.length ? list : null; } catch (e) { return null; }
}
// weaker models don't always follow the format: accept ```ritm-actions, ```json and a bare JSON array of actions
export function parseActions(text) {
  if (!text) return null;
  const blocks = [...text.matchAll(/```(?:ritm-actions|json|javascript|js)?\s*([\s\S]*?)```/g)].map(m => m[1]);
  for (const b of blocks) { const a = tryJSON(b); if (a) return a; }
  const bare = text.match(/\[\s*\{[\s\S]*"type"\s*:[\s\S]*\}\s*\]/);
  return bare ? tryJSON(bare[0]) : null;
}
function describe(a) {
  const T = (id) => S.get('tasks', id)?.title || 'задача';
  const E = (id) => S.get('events', id)?.title || 'событие';
  switch (a.type) {
    case 'create_task': return `Создать задачу «${a.title}»${a.due ? ` на ${fmtShort(a.due)}` : ''}${(a.subtasks || []).length ? ` (+${a.subtasks.length} подзадач)` : ''}`;
    case 'add_subtasks': return `Добавить ${a.items?.length || 0} подзадач к «${T(a.taskId)}»`;
    case 'update_task': return `Изменить «${T(a.taskId)}»${a.title ? ` → «${a.title}»` : ''}${a.due ? `: срок ${fmtShort(a.due)}` : ''}${a.status ? `, статус ${a.status}` : ''}`;
    case 'delete_task': return `Удалить задачу «${T(a.taskId)}»`;
    case 'update_event': return `Изменить событие «${E(a.eventId)}»${a.date ? ` → ${fmtShort(a.date)}` : ''}${a.start ? ` ${a.start}` : ''}`;
    case 'delete_event': return `Удалить событие «${E(a.eventId)}»`;
    case 'event_to_task': return `Перенести «${E(a.eventId)}» из расписания в задачи${a.due ? ` (срок ${fmtShort(a.due)})` : ''}`;
    case 'schedule_task': return `Запланировать «${T(a.taskId)}» на ${fmtShort(a.date)} ${a.start}`;
    case 'create_event': return `Событие «${a.title}» ${fmtShort(a.date)} ${a.start || ''}`;
    case 'add_mindmap_nodes': return `Добавить ${a.items?.length || 0} веток в майндмап`;
    case 'create_habit': return `Новая привычка «${a.name}»`;
    case 'create_goal': return `Новая цель «${a.title}»`;
    default: return `Неизвестное действие ${a.type}`;
  }
}
function apply(list) {
  let n = 0;
  for (const a of list) {
    try {
      if (a.type === 'create_task') { S.put('tasks', { title: a.title, projectId: S.project(a.projectId) ? a.projectId : '', due: a.due || null, priority: +a.priority || 0, status: 'planned', description: a.description || '', tags: [], comments: [], subtasks: (a.subtasks || []).map(x => ({ id: uid(), title: String(x), done: false })), order: Date.now() + n }, true); n++; }
      if (a.type === 'add_subtasks') { const t = S.get('tasks', a.taskId); if (t) { t.subtasks = [...(t.subtasks || []), ...(a.items || []).map(x => ({ id: uid(), title: String(x), done: false }))]; S.put('tasks', t, true); n++; } }
      if (a.type === 'delete_task') { if (S.get('tasks', a.taskId)) { S.del('tasks', a.taskId); n++; } }
      if (a.type === 'delete_event') { if (S.get('events', a.eventId)) { S.del('events', a.eventId); n++; } }
      if (a.type === 'update_event') { const e = S.get('events', a.eventId); if (e) { if (a.title) e.title = a.title; if (a.date) e.date = a.date; if (a.start) { e.start = a.start; e.allDay = false; e.end = a.end || toHM(toMin(a.start) + 60); } else if (a.end) e.end = a.end; S.put('events', e, true); n++; } }
      if (a.type === 'event_to_task') { const e = S.get('events', a.eventId); if (e) { S.put('tasks', { title: e.title, projectId: S.project(a.projectId) ? a.projectId : (e.projectId || ''), due: a.due || e.date || null, priority: 0, status: 'planned', description: e.notes || '', tags: [], comments: [], subtasks: [], order: Date.now() + n }, true); S.del('events', e.id); n++; } }
      if (a.type === 'update_task') { const t = S.get('tasks', a.taskId); if (t) { if (a.title) t.title = a.title; if (a.projectId != null && (a.projectId === '' || S.project(a.projectId))) t.projectId = a.projectId; if (a.due) t.due = a.due; if (a.priority != null) t.priority = +a.priority; if (a.status) { t.status = a.status; t.doneAt = a.status === 'done' ? Date.now() : null; } S.put('tasks', t, true); n++; } }
      if (a.type === 'schedule_task') { const t = S.get('tasks', a.taskId); if (t) { t.scheduled = { date: a.date, start: a.start, duration: +a.duration || t.estimate || 30 }; S.put('tasks', t, true); n++; } }
      if (a.type === 'create_event') { S.put('events', { title: a.title, date: a.date, start: a.start || '', end: a.end || (a.start ? toHM(toMin(a.start) + 60) : ''), allDay: !a.start, remind: 15 }, true); n++; }
      if (a.type === 'create_habit') { S.put('habits', { name: a.name, icon: 'check_circle', color: 'sage', target: +a.target || 1, unit: a.unit || '', log: {}, order: Date.now() }, true); n++; }
      if (a.type === 'create_goal') { S.put('goals', { title: a.title, kind: 'milestones', color: 'sage', milestones: (a.milestones || []).map(x => ({ id: uid(), title: String(x), done: false })) }, true); n++; }
      if (a.type === 'add_mindmap_nodes') {
        const m = S.get('mindmaps', a.mapId) || S.get('mindmaps', ui.mindmap); if (!m) continue;
        const parent = m.nodes.find(x => x.id === a.parentId) || m.nodes.find(x => !x.parent);
        const root = m.nodes.find(x => !x.parent);
        const add = (pnode, items, depth) => items.forEach((it, i) => {
          const text = typeof it === 'string' ? it : it.text;
          const dir = Math.sign(pnode.x - root.x) || (i % 2 ? -1 : 1);
          const kids = m.nodes.filter(x => x.parent === pnode.id).length;
          const node = { id: uid(), parent: pnode.id, text, x: Math.round(pnode.x + dir * (pnode.parent ? 230 : 320)), y: Math.round(pnode.y + (kids - (items.length - 1) / 2) * 70) };
          if (!pnode.parent) { const ang = (kids * 2.399) % (Math.PI * 2); node.x = Math.round(pnode.x + Math.cos(ang) * 320); node.y = Math.round(pnode.y + Math.sin(ang) * 200); }
          m.nodes.push(node);
          if (it.children) add(node, it.children, depth + 1);
        });
        add(parent, a.items || [], 1); S.put('mindmaps', m, true); n++;
      }
    } catch (e) { console.warn(e); }
  }
  S.emit();
  toast(n ? `Готово: применено действий — ${n}` : 'Не удалось применить действия');
}

// ---------- tiny markdown ----------
export function md(text) {
  text = text.replace(/```ritm-actions[\s\S]*?(```|$)/g, '').replace(/```(?:json|javascript|js)?\s*([\s\S]*?)```/g, (m, b) => tryJSON(b) ? '' : m).trim();
  const lines = esc(text).split('\n');
  let html = '', list = null;
  const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code class="bg-subtle px-1 rounded text-[12px]">$1</code>');
  for (const l of lines) {
    const ul = l.match(/^\s*[-*•]\s+(.*)/), ol = l.match(/^\s*\d+[.)]\s+(.*)/), h = l.match(/^#{1,4}\s+(.*)/);
    if (ul || ol) { const tag = ul ? 'ul' : 'ol'; if (list !== tag) { if (list) html += `</${list}>`; html += `<${tag} class="${tag === 'ul' ? 'list-disc' : 'list-decimal'} pl-5 my-1 space-y-0.5">`; list = tag; } html += `<li>${inline((ul || ol)[1])}</li>`; continue; }
    if (list) { html += `</${list}>`; list = null; }
    if (h) html += `<div class="font-semibold mt-2 mb-1">${inline(h[1])}</div>`;
    else if (l.trim()) html += `<p class="my-1">${inline(l)}</p>`;
  }
  if (list) html += `</${list}>`;
  return html;
}

// ---------- chat panel ----------
const chat = { open: false, msgs: [], busy: false, ctrl: null };
try { chat.msgs = JSON.parse(localStorage.getItem('ritm-ai-chat') || '[]'); } catch (e) { }
const saveChat = () => { try { localStorage.setItem('ritm-ai-chat', JSON.stringify(chat.msgs.slice(-40))); } catch (e) { } };

const SUGGEST = {
  today: ['Помоги спланировать остаток дня', 'Что из задач главное сегодня?', 'Я устала — что можно отложить?'],
  tasks: ['Разбей открытую задачу на шаги', 'Расставь приоритеты по задачам', 'Что просрочено и как это разгрести?'],
  calendar: ['Распредели незапланированные задачи по неделе', 'Не перегружена ли неделя?', 'Где окна для отдыха?'],
  mindmap: ['Проанализируй карту — что упущено?', 'Предложи следующие шаги по каждой ветке', 'Добавь идеи в карту'],
  habits: ['Как удержать привычки, которые проседают?', 'Какую привычку добавить для энергии?'],
  goals: ['Разбей цель на этапы', 'Реалистичны ли сроки целей?'],
  journal: ['Проанализируй мою неделю', 'Проанализируй месяц', 'Какие паттерны ты видишь в настроении?'],
  focus: ['Помоги начать — я прокрастинирую', 'Что сделать за следующие 25 минут?'],
  practices: ['Какую практику мне сейчас стоит сделать?', 'Что ты видишь в моих практиках?', 'Предложи шаги по моим записям'],
  review: ['Подведи итоги недели', 'Сформулируй 3 приоритета на следующую неделю'],
};
const routeName = () => ({ today: 'Сегодня', calendar: 'Календарь', tasks: 'Задачи', mindmap: 'Майндмап', habits: 'Привычки', goals: 'Цели', journal: 'Дневник', focus: 'Фокус', practices: 'Практики', review: 'Обзор недели', settings: 'Настройки' })[(location.hash.replace(/^#\/?/, '') || 'today').split('?')[0]] || 'Сегодня';

export function chatPanel() {
  if (!chat.open) return '';
  const r = (location.hash.replace(/^#\/?/, '') || 'today').split('?')[0];
  const sugg = SUGGEST[r] || SUGGEST.today;
  return `<div class="fixed top-0 right-0 bottom-0 w-[440px] max-w-[96vw] z-40 bg-card border-l border-line shadow-pop flex flex-col slide-in" data-ai-panel>
    <div class="h-16 shrink-0 flex items-center justify-between px-5 border-b border-line">
      <div class="flex items-center gap-3"><span class="w-9 h-9 rounded-full bg-primary-c text-on-primary-c flex items-center justify-center">${ic('auto_awesome', 'text-[20px]', true)}</span>
        <div><div class="text-title">Ассистент</div><div class="text-[11px] text-muted">${esc(providerName())} · видит экран «${routeName()}»</div></div></div>
      <div class="flex"><button class="icon-btn" data-act="ai-clear" title="Новый разговор">${ic('edit_square')}</button><button class="icon-btn" data-act="ai-close" title="Закрыть (Esc)">${ic('close')}</button></div>
    </div>
    <div class="flex-1 overflow-y-auto scroll-thin px-5 py-4 flex flex-col gap-4" data-ai-msgs data-keep-scroll="ai">
      ${!aiReady() ? `<div class="rounded-md t-peach p-4 text-sm2">Чтобы ассистент заработал, подключите ИИ (DeepSeek, OpenRouter, GigaChat или Ollama) в <a data-act="go-settings" data-id="ai" class="underline font-semibold cursor-pointer">Настройках</a>.</div>` : ''}
      ${chat.msgs.length ? '' : `<div class="text-sm2 text-muted text-center py-6">Спросите что угодно о том, что сейчас на экране. Ассистент может предложить действия — создать задачи, разбить их на шаги, дополнить майндмап.</div>`}
      ${chat.msgs.map((m, i) => m.role === 'user'
    ? `<div class="self-end max-w-[85%] rounded-2xl rounded-br-sm bg-primary text-on-primary px-4 py-2.5 text-sm2 whitespace-pre-wrap">${esc(m.content)}</div>`
    : `<div class="self-start max-w-[95%] text-sm2 leading-relaxed ${m.error ? 'text-danger' : ''}">${m.error ? esc(m.content) : md(m.content) || '<span class="inline-flex gap-1"><span class="w-1.5 h-1.5 rounded-full bg-muted animate-bounce"></span><span class="w-1.5 h-1.5 rounded-full bg-muted animate-bounce [animation-delay:.15s]"></span><span class="w-1.5 h-1.5 rounded-full bg-muted animate-bounce [animation-delay:.3s]"></span></span>'}
        ${(() => { const a = !m.error && !chat.busy && parseActions(m.content); return a ? `<div class="mt-2 rounded-md border border-line bg-subtle/60 p-3"><div class="text-label text-muted mb-1.5">Предложенные действия</div>${a.map(x => `<div class="flex gap-2 py-0.5">${ic('chevron_right', 'text-[16px] text-primary')}${esc(describe(x))}</div>`).join('')}
          ${m.applied ? `<div class="text-label text-primary mt-2">${ic('check', 'text-[14px]')} Применено</div>` : `<button class="btn-primary !h-8 mt-2" data-act="ai-apply" data-i="${i}">Применить</button>`}</div>` : ''; })()}</div>`).join('')}
    </div>
    <div class="px-4 pb-4 pt-2 border-t border-line">
      <div class="flex gap-1.5 flex-wrap mb-2">${sugg.map(s => `<button class="pill border border-line text-muted hover:text-ink hover:border-outline !py-1" data-act="ai-suggest" data-t="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <form class="flex items-end gap-2" data-ai-form>
        <textarea rows="1" class="inp !py-2.5 resize-none max-h-40" placeholder="Напишите сообщение… (Enter — отправить)" data-ai-input></textarea>
        ${chat.busy ? `<button type="button" class="btn-ghost !h-11 !w-11 !px-0" data-act="ai-stop" title="Остановить">${ic('stop')}</button>` : `<button class="btn-primary !h-11 !w-11 !px-0">${ic('arrow_upward')}</button>`}
      </form>
    </div>
  </div>`;
}

// rendered into its own root so typing in the page and in the chat don't block each other
export function renderChat() {
  const root = document.getElementById('ai-root'); if (!root) return;
  const old = root.querySelector('[data-ai-input]');
  const keep = old ? { v: old.value, focus: document.activeElement === old, a: old.selectionStart, b: old.selectionEnd } : null;
  const oldBox = root.querySelector('[data-ai-msgs]');
  const stick = !oldBox || oldBox.scrollHeight - oldBox.scrollTop - oldBox.clientHeight < 60;
  const prevTop = oldBox ? oldBox.scrollTop : 0;
  const wasOpen = !!oldBox;
  root.innerHTML = chatPanel();
  if (wasOpen) root.querySelectorAll('.slide-in').forEach(el => el.classList.remove('slide-in'));
  const ta = root.querySelector('[data-ai-input]');
  if (ta && keep) { ta.value = keep.v; if (keep.focus) { ta.focus(); try { ta.setSelectionRange(keep.a, keep.b); } catch (e) { } } }
  const box = root.querySelector('[data-ai-msgs]');
  if (box) box.scrollTop = stick ? box.scrollHeight : prevTop;
  mountChat();
}
function mountChat() {
  const panel = document.querySelector('[data-ai-panel]'); if (!panel) return;
  const f = panel.querySelector('[data-ai-form]'), ta = panel.querySelector('[data-ai-input]');
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; });
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } });
  f.onsubmit = (e) => { e.preventDefault(); const v = ta.value.trim(); if (!v || chat.busy) return; ta.value = ''; send(v); };
  if (chat.justOpened) { chat.justOpened = false; setTimeout(() => ta.focus(), 30); }
}

// the user asked to change something (or the model refused) — worth asking for the actions explicitly
const ACTION_WORDS = /(созда|добав|перенес|перемест|удали|убер|запланир|постав|измени|поменя|отмет|запиши|впиши|внеси|сделай задач|в задачи|в календар|в таблиц|в расписан|назнач|сдвин|раздели на|подзадач|заведи|оформи)/i;
const REFUSAL = /(не могу|не умею|недоступн|нет возможности|не имею возможности|не получится|вручную|самостоятельно открыть|не в силах)/i;
const wantsAction = (q, a) => ACTION_WORDS.test(q) || (REFUSAL.test(a) && ACTION_WORDS.test(a));
const EXTRACT_PROMPT = `Ты — модуль приложения-планера «Ритм», который превращает просьбу пользователя в действия. Отвечай ТОЛЬКО одним блоком без пояснений:
\`\`\`ritm-actions
[ ...JSON-массив действий... ]
\`\`\`
Если действия не нужны — верни \`\`\`ritm-actions\n[]\n\`\`\`.
` + ACTIONS_HELP.split('Доступные действия:')[1];

export async function send(text, { system } = {}) {
  if (!requireAI()) return;
  chat.open = true;
  chat.msgs.push({ role: 'user', content: text });
  const reply = { role: 'assistant', content: '' };
  chat.msgs.push(reply);
  chat.busy = true; S.emit();
  chat.ctrl = new AbortController();
  const history = chat.msgs.slice(0, -1).filter(m => !m.error).slice(-16).map(m => ({ role: m.role, content: m.content }));
  try {
    await aiStream([{ role: 'system', content: system || systemMessage() }, ...history], (d, full) => {
      reply.content = full;
      const box = document.querySelector('[data-ai-msgs]');
      const last = box && box.lastElementChild;
      if (last) { last.innerHTML = md(full); box.scrollTop = box.scrollHeight; }
    }, { signal: chat.ctrl.signal });
    if (!reply.content) reply.content = '(пустой ответ)';
    else if (!parseActions(reply.content) && wantsAction(text, reply.content)) {
      reply.thinking = true; S.emit();
      try {
        const out = await aiOnce([{ role: 'system', content: EXTRACT_PROMPT + '\n\n=== ДАННЫЕ ПЛАНЕРА ===\n' + pageContext() + `\nСегодня ${today()}.` },
          { role: 'user', content: `Просьба пользователя: ${text}\n\nОтвет ассистента: ${reply.content.slice(0, 2000)}\n\nВерни только блок ritm-actions.` }], { signal: chat.ctrl.signal, temperature: 0.1 });
        const acts = parseActions(out);
        if (acts) {
          if (REFUSAL.test(reply.content)) reply.content = 'Сделаю. Проверь список и нажми «Применить».';
          reply.content += '\n\n```ritm-actions\n' + JSON.stringify(acts) + '\n```';
        }
      } catch (er) { }
      reply.thinking = false;
    }
  } catch (e) {
    if (e.name === 'AbortError') reply.content += reply.content ? '\n\n_(остановлено)_' : '(остановлено)';
    else { reply.content = e.message || 'Ошибка'; reply.error = true; }
  }
  chat.busy = false; saveChat(); S.emit();
}

export const isChatOpen = () => chat.open;
export function openChat(prefill) { if (!requireAI()) return; if (!chat.open) chat.justOpened = true; chat.open = true; S.emit(); if (prefill) setTimeout(() => send(prefill), 50); }

act('ai-open', () => { if (!chat.open && !requireAI()) return; chat.open = !chat.open; chat.justOpened = chat.open; S.emit(); });
act('ai-close', () => { chat.open = false; S.emit(); });
act('ai-clear', () => { if (chat.ctrl) chat.ctrl.abort(); chat.msgs = []; saveChat(); S.emit(); });
act('ai-stop', () => chat.ctrl && chat.ctrl.abort());
act('ai-suggest', (el) => { if (!chat.busy) send(el.dataset.t); });
act('ai-apply', (el) => { const m = chat.msgs[+el.dataset.i]; const a = parseActions(m.content); if (a) { apply(a); m.applied = true; saveChat(); S.emit(); } });
export const closeChat = () => { if (chat.open) { chat.open = false; S.emit(); return true; } return false; };

// ---------- journal summary ----------
const generating = new Set();
export function journalSummaryState(k) { return generating.has(k) ? 'busy' : null; }
export async function summarizeDay(k, force) {
  const j = S.journalDoc(k);
  if (generating.has(k) || (!force && j.ai?.text)) return;
  if (!aiReady()) { if (force) requireAI(); return; }
  generating.add(k); S.emit();
  try {
    const s = cfg();
    const text = await aiOnce([
      { role: 'system', content: (s.aiPrompt || DEFAULT_PROMPT) + `\nПользователя зовут ${s.name || ''}.` },
      { role: 'user', content: `${s.aiJournalPrompt || DEFAULT_JOURNAL_PROMPT}\n\nДанные дня:\n${dayText(k)}` },
    ], { temperature: 0.6 });
    const cur = S.journalDoc(k);
    cur.ai = { text: text.replace(/```ritm-actions[\s\S]*?```/g, '').trim(), at: Date.now() };
    S.put('journal', cur, true);
  } catch (e) {
    failedAt.set(k, Date.now());
    const net = S.isOffline() || /load failed|failed to fetch|networkerror/i.test(e.message);
    if (force || !net) toast(net ? 'ИИ недоступен: нет связи с «Ритмом». Записи сохраняются на устройстве' : 'ИИ: ' + e.message);
  }
  generating.delete(k); S.emit();
}
const failedAt = new Map(); // day -> time of the last failed automatic summary (no retry loop)
// automatic: a filled past day without summary (or today after 20:00)
export function maybeAutoSummary(k) {
  const s = cfg();
  if (!aiReady() || s.aiAutoSummary === false || S.isOffline()) return;
  if (Date.now() - (failedAt.get(k) || 0) < 15 * 60000) return;
  const j = S.get('journal', k);
  if (!j || j.ai?.text || !dayHasContent(k)) return;
  if (k < today() || (k === today() && new Date().getHours() >= 20)) summarizeDay(k);
}

// ---------- period analysis (week / month) ----------
export function analyzePeriod(days) {
  const label = days <= 7 ? 'неделю' : 'месяц';
  openChat();
  send(`Проанализируй мою ${label}: настроение, энергия, привычки, продуктивность. Какие паттерны и связи ты видишь? Что меня поддерживает, что истощает? Дай 3 мягкие рекомендации на следующий период.`, {
    system: (cfg().aiPrompt || DEFAULT_PROMPT) + `\nСегодня ${today()}.\n\n=== ДАННЫЕ ЗА ${label.toUpperCase()} ===\n` + periodText(days),
  });
}

export async function weekAnalysis(weekKey, onDone) {
  const end = addDays(weekKey, 6);
  const s = cfg();
  return aiOnce([
    { role: 'system', content: (s.aiPrompt || DEFAULT_PROMPT) + `\nПользователя зовут ${s.name || ''}.` },
    { role: 'user', content: `Подведи итоги недели ${weekKey} — ${end} как психолог и коуч: 1) общая картина (настроение, энергия, продуктивность); 2) что получилось и что поддерживало; 3) что истощало или мешало; 4) три конкретных приоритета/шага на следующую неделю. Коротко, тёплым языком, можно маркированными пунктами.\n\nДанные:\n${periodText(7, end)}` },
  ], { temperature: 0.6 });
}
