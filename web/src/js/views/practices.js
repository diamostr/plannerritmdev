// «Практики»: Фокус + инструменты саморазвития (колесо баланса, ценности, икигай, 100 желаний, лучшее «я», WOOP,
// выгрузка мыслей, матрица Эйзенхауэра, дневник мыслей, GROW, аудит энергии).
// Всё хранится в коллекции `practices`, связано с задачами, привычками, целями и проектами; ИИ видит записи (ai.js → pageContext).
import * as S from '../store.js';
import { esc, uid, today, fmtShort, fmtDay, addDays, COLOR_HEX, plural, fmtDur } from '../util.js';
import { act, ic, ui, setUI, menu, toast, promptBox, confirmBox, navigate, taskModal } from '../ui.js';
import * as timer from '../timer.js';
import * as AI from '../ai.js';

// ---------- data ----------
const drafts = new Map();
const getE = (id) => S.get('practices', id) || drafts.get(id);
export const entries = (tool) => S.all('practices').filter(e => e.tool === tool && !e.draft).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
function save(e, silent) { drafts.delete(e.id); return S.put('practices', e, silent); }
function current(tool) {
  const T = TOOL[tool];
  if (T.single) return getE('p-' + tool) || draft({ id: 'p-' + tool, tool, date: today(), ...T.init?.() });
  const list = entries(tool);
  if (ui.practiceEntry) { const e = getE(ui.practiceEntry); if (e && e.tool === tool) return e; }
  return list[0] || draft({ id: uid(), tool, date: today(), ...T.init?.(list[0]) });
}
function draft(e) { if (!drafts.has(e.id)) drafts.set(e.id, e); return drafts.get(e.id); }
function newEntry(tool) {
  const T = TOOL[tool], prev = entries(tool)[0];
  const e = draft({ id: uid(), tool, date: today(), ...T.init?.(prev) });
  setUI({ practiceEntry: e.id });
}

// links to tasks / habits / goals created from a practice
function link(e, type, id) { e.links = [...(e.links || []), { type, id }]; save(e); }
function mkTask(e, title, anchor, extra = {}) {
  const create = (pid) => {
    const t = S.put('tasks', { title, projectId: pid, status: extra.due ? 'planned' : 'planned', due: extra.due || null, priority: extra.priority || 0, description: `Из практики «${TOOL[e.tool].name}»${extra.note ? '\n' + extra.note : ''}`, tags: ['Практики'], subtasks: [], comments: [], order: Date.now() }, true);
    link(e, 'task', t.id);
    toast(`Задача создана: «${title}»`, { undo: () => { S.del('tasks', t.id); e.links = (e.links || []).filter(l => l.id !== t.id); save(e); } });
  };
  const ps = S.projects();
  if (!ps.length || !anchor) return create('');
  menu(anchor, [{ header: 'В какой проект?' }, { icon: 'inbox', label: 'Входящие (без проекта)', onClick: () => create('') }, ...ps.map(p => ({ dot: p.color, label: p.name, onClick: () => create(p.id) }))]);
}
function mkHabit(e, name) { const h = S.put('habits', { name, icon: 'check_circle', color: 'sage', target: 1, unit: '', log: {}, order: Date.now() }, true); link(e, 'habit', h.id); toast(`Привычка добавлена: «${name}»`); }
function mkGoal(e, title) { const g = S.put('goals', { title, kind: 'milestones', color: 'lavender', milestones: [] }, true); link(e, 'goal', g.id); toast(`Цель создана: «${title}»`); return g; }

// ---------- small renderers ----------
const ta = (e, f, ph, rows = 3, cls = '') => `<textarea rows="${rows}" class="inp ${cls}" placeholder="${esc(ph)}" data-input="pr-f" data-change="pr-touch" data-id="${e.id}" data-f="${f}">${esc(e[f] || '')}</textarea>`;
const inp = (e, f, ph, cls = '') => `<input class="inp ${cls}" placeholder="${esc(ph)}" value="${esc(e[f] || '')}" data-input="pr-f" data-change="pr-touch" data-id="${e.id}" data-f="${f}">`;
const lbl = (t, hint = '') => `<div class="flex items-baseline gap-2 mb-1.5"><span class="text-title">${t}</span>${hint ? `<span class="text-label text-muted">${hint}</span>` : ''}</div>`;
const miniBtn = (actName, icon, title, data = '') => `<button class="icon-btn !w-8 !h-8 shrink-0" data-act="${actName}" ${data} title="${esc(title)}">${ic(icon, 'text-[18px]')}</button>`;
const chipBtn = (actName, icon, text, data = '') => `<button class="pill border border-line text-muted hover:text-ink hover:border-outline !py-1" data-act="${actName}" ${data}>${ic(icon, 'text-[14px]')}${text}</button>`;
const card = (inner, cls = '') => `<div class="card p-5 ${cls}">${inner}</div>`;

// ---------- tools ----------
const SPHERES = ['Здоровье', 'Работа и карьера', 'Финансы', 'Семья', 'Любовь', 'Друзья', 'Отдых и хобби', 'Развитие'];
const SPH_COLORS = ['#7C9A82', '#9DB8D3', '#D9C29C', '#E8B4A0', '#D88FA8', '#A89CC8', '#8CC7C1', '#B5A2E0'];
const VALUES = ['Семья', 'Любовь', 'Здоровье', 'Свобода', 'Безопасность', 'Развитие', 'Творчество', 'Честность', 'Дружба', 'Признание', 'Достаток', 'Помощь людям', 'Красота', 'Знания', 'Приключения', 'Спокойствие', 'Независимость', 'Справедливость', 'Вера', 'Профессионализм', 'Влияние', 'Удовольствие', 'Природа', 'Ответственность', 'Близость', 'Юмор', 'Порядок', 'Смелость', 'Стабильность', 'Самореализация', 'Благодарность', 'Принятие', 'Достижения', 'Традиции', 'Щедрость', 'Осознанность'];
const DISTORTIONS = [['Чёрно-белое мышление', 'всё или ничего'], ['Катастрофизация', 'ожидание худшего'], ['Чтение мыслей', '«он думает, что я…»'], ['Предсказание будущего', '«ничего не выйдет»'], ['Обесценивание позитивного', '«это не считается»'], ['Долженствование', '«я должна», «он обязан»'], ['Сверхобобщение', '«всегда», «никогда»'], ['Навешивание ярлыков', '«я неудачница»'], ['Персонализация', '«это из-за меня»'], ['Эмоциональное обоснование', '«чувствую — значит так и есть»'], ['Ментальный фильтр', 'видно только плохое'], ['Преувеличение / преуменьшение', 'бинокль наоборот']];

const TOOLS = [
  { id: 'focus', name: 'Фокус', icon: 'timer', color: 'sage', desc: 'Помодоро-таймер с фоновыми звуками и привязкой к задаче', min: '25 мин', group: 'Действие' },
  { id: 'dump', name: 'Выгрузка мыслей', icon: 'cloud_download', color: 'sky', desc: 'Вылить из головы всё, что крутится, и разложить по задачам', min: '10 мин', group: 'Действие', how: 'Пишите всё подряд, по одной мысли на строку: дела, тревоги, идеи, «не забыть». Не фильтруйте. Потом пройдитесь по списку: что-то станет задачей, что-то — записью в дневник, остальное можно просто отпустить.' },
  { id: 'eisen', name: 'Матрица Эйзенхауэра', icon: 'grid_view', color: 'peach', desc: 'Разложить открытые задачи по важности и срочности', min: '15 мин', group: 'Действие', live: true, how: 'Задачи раскладываются автоматически: важные — со средним и высоким приоритетом, срочные — со сроком в ближайшие 2 дня. Перетащите карточку в другой квадрат, если не согласны. Квадрант 1 — сделать сейчас, 2 — запланировать (главная зона роста), 3 — делегировать или сократить, 4 — убрать.' },
  { id: 'woop', name: 'WOOP', icon: 'rocket_launch', color: 'lavender', desc: 'Желание → результат → препятствие → план «если…, то…»', min: '10 мин', group: 'Цели и желания', how: 'Метод Габриэле Эттинген (мысленный контраст). Сначала ярко представьте желаемое и лучший результат, затем честно — главное внутреннее препятствие, и составьте план: «Если [препятствие], то я [действие]».' },
  { id: 'wishes', name: '100 желаний', icon: 'auto_awesome', color: 'peach', desc: 'Список из 100 желаний — больших и маленьких, без цензуры', min: '30–60 мин', group: 'Цели и желания', single: true, how: 'Пишите всё, чего хочется: от «выспаться» до «дом у моря». Первые 20–30 пойдут легко, дальше начнётся самое интересное — настоящие желания. Отмечайте исполненные, а важные превращайте в цели.' },
  { id: 'bps', name: 'Лучшее возможное «я»', icon: 'wb_twilight', color: 'sand', desc: 'Описать будущее, в котором всё сложилось наилучшим образом', min: '15 мин', group: 'Цели и желания', how: 'Представьте, что прошло время и всё сложилось так хорошо, как только возможно: вы много работали и достигли того, чего хотели. Опишите эту жизнь подробно, в настоящем времени, 15 минут. Метаанализ 34 исследований показывает: практика поднимает оптимизм и настроение.' },
  { id: 'grow', name: 'Самокоучинг GROW', icon: 'route', color: 'sky', desc: 'Цель → реальность → варианты → воля: распутать любой запрос', min: '20 мин', group: 'Цели и желания', how: 'Модель Джона Уитмора. Goal — чего хочу, Reality — что есть сейчас, Options — какие есть варианты (чем больше, тем лучше), Will — что конкретно сделаю и когда.' },
  { id: 'wheel', name: 'Колесо баланса', icon: 'donut_large', color: 'sage', desc: 'Оценить 8 сфер жизни от 1 до 10 и увидеть, что проседает', min: '10 мин', group: 'Самопознание', how: 'Оцените удовлетворённость каждой сферой от 1 до 10 — по ощущению, не по «как надо». Названия сфер можно поменять (нажмите на название). Повторяйте раз в месяц: пунктиром показано прошлое колесо.' },
  { id: 'values', name: 'Мои ценности', icon: 'diamond', color: 'lavender', desc: 'Выбрать 5–7 главных ценностей и сверить с ними жизнь', min: '15 мин', group: 'Самопознание', single: true, how: 'Выберите до 7 ценностей, без которых жизнь теряет смысл. Затем оцените, насколько сейчас живёте в согласии с каждой. Большой разрыв — подсказка, куда направить силы.' },
  { id: 'ikigai', name: 'Икигай', icon: 'join_inner', color: 'sage', desc: 'Найти пересечение: люблю, умею, нужно миру, за это платят', min: '20 мин', group: 'Самопознание', single: true, how: 'Заполните четыре круга списками, не оценивая. Потом ищите повторы и пересечения — то, что попадает в несколько кругов сразу. Это и есть кандидаты в «икигай».' },
  { id: 'thoughts', name: 'Дневник мыслей', icon: 'psychology', color: 'peach', desc: 'КПТ: ситуация → мысль → эмоция → искажение → альтернатива', min: '10 мин', group: 'Мышление', how: 'Когда эмоция накрыла — опишите ситуацию фактами, поймайте автоматическую мысль, оцените силу эмоции 0–100. Найдите когнитивные искажения, взвесьте доводы «за» и «против» и сформулируйте более сбалансированную мысль. Оцените эмоцию снова.' },
  { id: 'energy', name: 'Аудит энергии', icon: 'battery_charging_full', color: 'sand', desc: 'Что меня заряжает и что истощает — и что с этим сделать', min: '15 мин', group: 'Мышление', single: true, how: 'Выпишите всё, что даёт силы (люди, занятия, места, мелочи), и всё, что их забирает. Заряжающее превращайте в привычки, истощающее — в задачи «сократить / делегировать / договориться».' },
];
const TOOL = Object.fromEntries(TOOLS.map(t => [t.id, t]));
export const title = (id) => TOOL[id]?.name;
export const practiceTools = TOOLS;

TOOL.wheel.init = (prev) => ({ spheres: prev?.spheres || SPHERES.slice(), scores: {}, note: '' });
TOOL.values.init = () => ({ values: [], fit: {}, note: '' });
TOOL.ikigai.init = () => ({ love: '', good: '', world: '', paid: '', center: '' });
TOOL.wishes.init = () => ({ items: [] });
TOOL.bps.init = () => ({ horizon: '1 год', text: '' });
TOOL.woop.init = () => ({ wish: '', outcome: '', obstacle: '', plan: '' });
TOOL.dump.init = () => ({ text: '', handled: {} });
TOOL.thoughts.init = () => ({ situation: '', thought: '', belief: 70, emotion: '', before: 70, distortions: [], pro: '', con: '', alt: '', after: 40 });
TOOL.grow.init = () => ({ goal: '', reality: '', options: '', will: '', due: '' });
TOOL.energy.init = () => ({ charge: [], drain: [] });

// ---------- text for AI ----------
const listT = (arr) => (arr || []).map(x => x.text).filter(Boolean).join('; ');
TOOL.wheel.text = (e) => `Колесо баланса от ${e.date}: ` + e.spheres.map(s => `${s} ${e.scores[s] ?? '—'}/10`).join(', ') + (e.note ? `. Заметки: ${e.note}` : '');
TOOL.values.text = (e) => `Ценности: ${(e.values || []).map(v => `${v} (живу в согласии: ${e.fit?.[v] ?? '—'}/10)`).join(', ') || 'не выбраны'}${e.note ? `. Заметки: ${e.note}` : ''}`;
TOOL.ikigai.text = (e) => `Икигай. Люблю: ${e.love || '—'}. Умею: ${e.good || '—'}. Нужно миру: ${e.world || '—'}. Платят за: ${e.paid || '—'}. Моё пересечение: ${e.center || '—'}`;
TOOL.wishes.text = (e) => `100 желаний (${(e.items || []).length} записано, исполнено ${(e.items || []).filter(i => i.done).length}): ` + (e.items || []).map(i => (i.done ? '✓ ' : '') + i.text).join('; ');
TOOL.bps.text = (e) => `Лучшее возможное «я» (горизонт ${e.horizon}, ${e.date}): ${e.text || '—'}`;
TOOL.woop.text = (e) => `WOOP от ${e.date}. Желание: ${e.wish || '—'}. Лучший результат: ${e.outcome || '—'}. Препятствие: ${e.obstacle || '—'}. План «если…, то…»: ${e.plan || '—'}`;
TOOL.dump.text = (e) => `Выгрузка мыслей от ${e.date}:\n${e.text || '—'}`;
TOOL.thoughts.text = (e) => `Дневник мыслей от ${e.date}. Ситуация: ${e.situation || '—'}. Автоматическая мысль: ${e.thought || '—'} (вера ${e.belief}%). Эмоция: ${e.emotion || '—'} (${e.before}/100). Искажения: ${(e.distortions || []).join(', ') || '—'}. За: ${e.pro || '—'}. Против: ${e.con || '—'}. Альтернативная мысль: ${e.alt || '—'}. Эмоция после: ${e.after}/100`;
TOOL.grow.text = (e) => `GROW от ${e.date}. Цель: ${e.goal || '—'}. Реальность: ${e.reality || '—'}. Варианты: ${e.options || '—'}. Воля (шаг): ${e.will || '—'}${e.due ? ` до ${e.due}` : ''}`;
TOOL.energy.text = (e) => `Аудит энергии. Заряжает: ${listT(e.charge) || '—'}. Истощает: ${listT(e.drain) || '—'}`;
TOOL.eisen.text = () => {
  const q = quadrants();
  return 'Матрица Эйзенхауэра по открытым задачам: ' + QN.map((n, i) => `${n}: ${q[i].map(t => `${t.title} [${t.id}]`).join('; ') || 'пусто'}`).join(' | ');
};

// what the AI sees on the «Практики» screen
export function practicesContext() {
  const P = 'Проекты: ' + (S.projects().map(p => `${p.name} [${p.id}]`).join(', ') || 'нет');
  const H = 'Привычки: ' + (S.habits().map(h => `${h.name} (серия ${S.habitStreak(h)})`).join(', ') || 'нет');
  const G = 'Цели: ' + (S.all('goals').filter(g => !g.archived).map(g => g.title).join(', ') || 'нет');
  const tool = ui.practice && TOOL[ui.practice];
  if (tool && tool.id !== 'focus') {
    const e = tool.live ? null : current(tool.id);
    const prev = tool.single || tool.live ? [] : entries(tool.id).filter(x => x.id !== e?.id).slice(0, 3);
    const linked = e ? linkedItems(e).map(x => `${x.kind}: ${x.title}${x.done ? ' ✓' : ''}`).join('; ') : '';
    return [`Открыта практика «${tool.name}» в разделе «Практики». ${tool.how || ''}`, 'ТЕКУЩАЯ ЗАПИСЬ:', tool.text(e), linked ? `Уже создано из этой записи: ${linked}` : '',
      prev.length ? 'Прошлые записи:\n' + prev.map(x => '- ' + tool.text(x)).join('\n') : '', P, H, G,
      'Открытые задачи:', ...S.tasks().filter(t => !S.isDone(t)).slice(0, 40).map(t => `- [${t.id}] ${t.title}${t.due ? ` · срок ${t.due}` : ''}${t.priority ? ` · приоритет ${t.priority}` : ''}`)].filter(Boolean).join('\n');
  }
  return ['Открыт раздел «Практики» (инструменты саморазвития).', practicesBrief() || 'Практики ещё не заполнялись.', P, H, G].join('\n');
}
// short summary of the latest practices — also added to other screens' context
export function practicesBrief() {
  return TOOLS.filter(t => t.text && !t.live).map(t => { const e = t.single ? getE('p-' + t.id) : entries(t.id)[0]; return e && !e.draft ? '- ' + t.text(e).slice(0, 600) : ''; }).filter(Boolean).join('\n');
}

const AI_ASK = {
  wheel: 'Проанализируй моё колесо баланса: какие сферы проседают, что изменилось по сравнению с прошлым разом, где самый лёгкий рычаг. Предложи 3–5 маленьких конкретных шагов на ближайшие 2 недели и создай их задачами (и привычками, если уместно), привязав к подходящим проектам.',
  values: 'Посмотри на мои ценности и оценки согласия. Где самый большой разрыв? Сверь с моими задачами, привычками и целями: что им соответствует, а чего не хватает. Предложи 3 шага и создай задачи или привычки.',
  ikigai: 'Помоги найти пересечения в моём икигай: что повторяется в нескольких кругах, какие 2–3 направления выглядят самыми живыми. Предложи маленькие эксперименты, чтобы их проверить, и создай задачи.',
  wishes: 'Посмотри на мой список желаний: какие темы и потребности за ними стоят? Выбери 3 желания, которые можно приблизить уже в этом месяце, и создай для них цели с этапами или задачи.',
  bps: 'Прочитай моё «лучшее возможное я». Какие ценности и сильные стороны в нём видны? Выдели 3–5 конкретных шагов, которые приближают это будущее, и создай задачи; если уместно — цель с этапами.',
  woop: 'Разбери мой WOOP: достаточно ли конкретен план «если…, то…», реалистичен ли он, не упущены ли другие препятствия. Предложи улучшенный план и создай задачу или привычку для его исполнения.',
  dump: 'Разбери мою выгрузку мыслей: сгруппируй по темам, отдели дела от тревог. Дела оформи задачами (с проектами и сроками, где понятно), а про тревоги скажи пару бережных слов.',
  eisen: 'Посмотри на мою матрицу Эйзенхауэра. Что точно стоит сделать сегодня, что запланировать (предложи даты), что можно делегировать или убрать? Предложи изменения задач.',
  thoughts: 'Разбери мою запись в дневнике мыслей как КПТ-терапевт: верно ли найдены искажения, какие ещё могут быть, насколько сбалансирована альтернативная мысль. Предложи поведенческий эксперимент и, если уместно, создай задачу.',
  grow: 'Помоги довести мой GROW до действия: уточни цель (SMART), предложи ещё варианты, выбери самый сильный первый шаг. Создай задачи со сроками.',
  energy: 'Посмотри на мой аудит энергии. Что из заряжающего стоит сделать регулярным (создай привычки), а с истощающим что можно сделать — сократить, делегировать, договориться (создай задачи)? Учитывай профилактику выгорания.',
};

// ---------- linked items ----------
function linkedItems(e) {
  return (e.links || []).map(l => {
    if (l.type === 'task') { const t = S.get('tasks', l.id); return t && { kind: 'Задача', icon: 'check_box', title: t.title, done: S.isDone(t), act: 'pr-open-task', id: t.id }; }
    if (l.type === 'habit') { const h = S.get('habits', l.id); return h && { kind: 'Привычка', icon: 'autorenew', title: h.name, done: false, act: 'pr-go', id: 'habits', extra: `🔥${S.habitStreak(h)}` }; }
    if (l.type === 'goal') { const g = S.get('goals', l.id); return g && { kind: 'Цель', icon: 'flag', title: g.title, done: S.goalProgress(g) >= 1, act: 'pr-go', id: 'goals', extra: Math.round(S.goalProgress(g) * 100) + '%' }; }
  }).filter(Boolean);
}

// ---------- views of each tool ----------
const V = {};

V.wheel = (e) => {
  const prev = entries('wheel').find(x => x.id !== e.id && x.date <= e.date);
  const n = e.spheres.length, R = 140, cx = 170, cy = 170;
  const pt = (i, v) => { const a = (i + 0.5) / n * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(a) * R * v / 10, cy + Math.sin(a) * R * v / 10]; };
  const wedge = (i, v) => {
    if (!v) return '';
    const a0 = i / n * Math.PI * 2 - Math.PI / 2, a1 = (i + 1) / n * Math.PI * 2 - Math.PI / 2, r = R * v / 10;
    return `<path d="M${cx},${cy} L${cx + Math.cos(a0) * r},${cy + Math.sin(a0) * r} A${r},${r} 0 0 1 ${cx + Math.cos(a1) * r},${cy + Math.sin(a1) * r} Z" fill="${SPH_COLORS[i % 8]}" fill-opacity=".75" stroke="rgb(var(--card))" stroke-width="2"/>`;
  };
  const vals = e.spheres.map(s => +e.scores[s] || 0);
  const filled = vals.filter(Boolean);
  const avg = filled.length ? (filled.reduce((a, b) => a + b, 0) / filled.length).toFixed(1) : '—';
  const svg = `<svg viewBox="-50 -10 440 360" class="w-full max-w-[420px] mx-auto">
    ${[2, 4, 6, 8, 10].map(k => `<circle cx="${cx}" cy="${cy}" r="${R * k / 10}" fill="none" stroke="rgb(var(--line))" stroke-width="1"/>`).join('')}
    ${e.spheres.map((s, i) => { const a = i / n * Math.PI * 2 - Math.PI / 2; return `<line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(a) * R}" y2="${cy + Math.sin(a) * R}" stroke="rgb(var(--line))"/>`; }).join('')}
    ${vals.map((v, i) => wedge(i, v)).join('')}
    ${prev ? `<polygon points="${e.spheres.map((s, i) => pt(i, +prev.scores[s] || 0).join(',')).join(' ')}" fill="none" stroke="rgb(var(--ink))" stroke-opacity=".55" stroke-width="1.5" stroke-dasharray="4 4"/>` : ''}
    ${e.spheres.map((s, i) => { const [x, y] = pt(i, 11.6); return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" font-size="10.5" fill="rgb(var(--muted))">${esc(s.length > 18 ? s.slice(0, 17) + '…' : s)}</text>`; }).join('')}
    <circle cx="${cx}" cy="${cy}" r="22" fill="rgb(var(--card))" stroke="rgb(var(--line))"/><text x="${cx}" y="${cy + 1}" text-anchor="middle" dominant-baseline="middle" font-size="14" font-weight="600" fill="rgb(var(--ink))">${avg}</text>
  </svg>`;
  return `<div class="grid grid-cols-1 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-5">
    ${card(`${svg}<div class="text-center text-label text-muted mt-2">Среднее ${avg}${prev ? ` · пунктир — колесо от ${fmtShort(prev.date)}` : ''}</div>`)}
    ${card(`<div class="flex flex-col gap-3">${e.spheres.map((s, i) => {
      const v = e.scores[s], pv = prev?.scores?.[s], d = v != null && pv != null ? v - pv : null;
      return `<div class="flex items-center gap-3">
        <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${SPH_COLORS[i % 8]}"></span>
        <button class="w-[132px] text-left text-sm2 truncate hover:text-primary" data-act="pr-sphere-rename" data-id="${e.id}" data-i="${i}" title="Переименовать">${esc(s)}</button>
        <input type="range" min="0" max="10" step="1" value="${v ?? 0}" class="flex-1" data-change="pr-score" data-id="${e.id}" data-k="${esc(s)}" oninput="this.nextElementSibling.textContent=this.value">
        <span class="w-6 text-right font-mono text-sm2">${v ?? '—'}</span>
        <span class="w-8 text-right font-mono text-[11px] ${d > 0 ? 'text-primary' : d < 0 ? 'text-danger' : 'text-muted'}">${d ? (d > 0 ? '+' : '') + d : ''}</span>
        ${miniBtn('pr-wheel-task', 'add_task', 'Шаг для этой сферы → задача', `data-id="${e.id}" data-k="${esc(s)}"`)}</div>`;
    }).join('')}</div>
    <div class="mt-4">${lbl('Заметки', 'что для меня «10» в слабых сферах?')}${ta(e, 'note', 'Например: «Здоровье 10 — это сон 8 часов и спорт 3 раза в неделю»', 3)}</div>`)}
  </div>`;
};

V.values = (e) => {
  const sel = e.values || [];
  return `<div class="grid grid-cols-1 @4xl:grid-cols-2 gap-5">
    ${card(`${lbl('Выберите до 7 ценностей', `${sel.length} из 7`)}
      <div class="flex flex-wrap gap-1.5">${[...new Set([...VALUES, ...sel])].map(v => `<button class="pill border !py-1.5 !px-3 ${sel.includes(v) ? 't-lavender b-lavender font-semibold' : 'border-line text-muted hover:text-ink'}" data-act="pr-value" data-id="${e.id}" data-v="${esc(v)}">${esc(v)}</button>`).join('')}
      <button class="pill border border-dashed border-line text-muted hover:text-ink !py-1.5" data-act="pr-value-add" data-id="${e.id}">+ Своя</button></div>`)}
    ${card(`${lbl('Насколько я живу в согласии с ними', '1–10')}
      ${sel.length ? `<div class="flex flex-col gap-3">${sel.map((v, i) => `<div class="flex items-center gap-3"><span class="w-5 text-muted font-mono text-sm2">${i + 1}</span><span class="w-[130px] truncate font-semibold">${esc(v)}</span>
        <input type="range" min="0" max="10" value="${e.fit?.[v] ?? 5}" class="flex-1" data-change="pr-fit" data-id="${e.id}" data-k="${esc(v)}" oninput="this.nextElementSibling.textContent=this.value"><span class="w-6 text-right font-mono">${e.fit?.[v] ?? '—'}</span>
        ${miniBtn('pr-value-task', 'add_task', 'Шаг навстречу ценности → задача', `data-id="${e.id}" data-k="${esc(v)}"`)}</div>`).join('')}</div>` : '<div class="text-muted text-sm2">Сначала выберите ценности слева.</div>'}
      <div class="mt-4">${lbl('Как они проявляются в моей жизни')}${ta(e, 'note', 'Что я делаю, когда живу по своим ценностям? Где я от них отступаю?', 4)}</div>`)}
  </div>`;
};

V.ikigai = (e) => {
  const circ = [['love', 'Что я люблю', '#E8B4A0', 'Занятия, от которых теряю счёт времени'], ['good', 'Что я умею', '#9DB8D3', 'Навыки, таланты, за что меня хвалят'], ['world', 'Что нужно миру', '#7C9A82', 'Какие проблемы людей мне не всё равно решать'], ['paid', 'За что мне платят', '#D9C29C', 'Или могли бы платить']];
  return `<div class="grid grid-cols-1 @4xl:grid-cols-[300px_minmax(0,1fr)] gap-5">
    ${card(`<svg viewBox="0 0 260 260" class="w-full max-w-[280px] mx-auto">${[[130, 80], [180, 130], [130, 180], [80, 130]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="70" fill="${circ[i][2]}" fill-opacity=".38" stroke="${circ[i][2]}"/>`).join('')}
      ${[[130, 40], [228, 130], [130, 224], [32, 130]].map(([x, y], i) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="10.5" fill="rgb(var(--ink))">${circ[i][1].replace('Что ', '').replace('За что мне ', '')}</text>`).join('')}
      <text x="130" y="134" text-anchor="middle" font-size="13" font-weight="700" fill="rgb(var(--ink))">ИКИГАЙ</text></svg>
      <div class="mt-3">${lbl('Моё пересечение')}${ta(e, 'center', 'Что попадает сразу в 3–4 круга?', 4)}</div>`)}
    <div class="grid grid-cols-1 @2xl:grid-cols-2 gap-4">${circ.map(([f, n, c, ph]) => card(`<div class="flex items-center gap-2 mb-2"><span class="w-3 h-3 rounded-full" style="background:${c}"></span><span class="text-title">${n}</span></div>${ta(e, f, ph + ' — по одному пункту на строку', 6)}`, '!p-4')).join('')}</div>
  </div>`;
};

V.wishes = (e) => {
  const items = e.items || [];
  const done = items.filter(i => i.done).length;
  return card(`<div class="flex items-center gap-4 mb-4">
      <div class="flex-1"><div class="h-2 rounded-full bg-subtle overflow-hidden"><div class="h-full bg-primary" style="width:${Math.min(100, items.length)}%"></div></div></div>
      <span class="text-sm2"><b>${items.length}</b> из 100 · исполнено <b>${done}</b></span></div>
    <div class="grid grid-cols-1 @3xl:grid-cols-2 gap-x-6 gap-y-0.5">${items.map((it, i) => `<div class="group flex items-center gap-2 py-1 border-b border-line/60">
      <span class="w-7 text-right font-mono text-[12px] text-muted">${i + 1}</span>
      <span class="chk !w-[18px] !h-[18px] ${it.done ? 'on' : ''}" data-act="pr-wish-done" data-id="${e.id}" data-i="${i}">${it.done ? ic('check', 'text-[12px]') : ''}</span>
      <input class="flex-1 bg-transparent border-0 p-0 text-body focus:ring-0 ${it.done ? 'line-through text-muted' : ''}" value="${esc(it.text)}" data-input="pr-wish" data-id="${e.id}" data-i="${i}">
      ${it.goalId && S.get('goals', it.goalId) ? `<span class="pill t-lavender !py-0">${ic('flag', 'text-[12px]')}цель</span>` : ''}
      <span class="flex gap-0.5 opacity-25 group-hover:opacity-100 transition-opacity">${miniBtn('pr-wish-goal', 'flag', 'Сделать целью', `data-id="${e.id}" data-i="${i}"`)}${miniBtn('pr-wish-task', 'add_task', 'Создать задачу', `data-id="${e.id}" data-i="${i}"`)}${miniBtn('pr-wish-del', 'close', 'Удалить', `data-id="${e.id}" data-i="${i}"`)}</span></div>`).join('')}</div>
    <form class="flex items-center gap-2 mt-3" data-pr-add="wishes" data-id="${e.id}"><span class="w-7 text-right font-mono text-[12px] text-muted">${items.length + 1}</span>${ic('add', 'text-muted text-[18px]')}
      <input name="v" class="flex-1 bg-transparent outline-none text-body placeholder:text-muted" placeholder="Я хочу… (Enter — следующее)" data-refocus="pr-add-wishes" autocomplete="off"></form>
    ${items.length < 100 ? `<div class="text-label text-muted mt-3">${items.length < 30 ? 'Не останавливайтесь на очевидном — самые честные желания обычно после 40-го.' : items.length < 70 ? 'Отлично идёте! Можно вспомнить детские мечты, места, ощущения, людей.' : 'Почти! Последние пункты — часто самые неожиданные.'}</div>` : '<div class="text-label text-primary mt-3">100 желаний записано 🎉 Отметьте, какие хочется приблизить в этом году.</div>'}`);
};

V.bps = (e) => card(`<div class="flex items-center gap-3 mb-4 flex-wrap"><span class="text-title">Горизонт</span>
    <div class="seg">${['1 год', '3 года', '5 лет', '10 лет'].map(h => `<button class="${e.horizon === h ? 'on' : ''}" data-act="pr-set" data-id="${e.id}" data-f="horizon" data-v="${h}">${h}</button>`).join('')}</div>
    <span class="flex-1"></span>${chipBtn('pr-timer15', 'timer', 'Таймер 15 минут')}</div>
  <div class="text-sm2 text-muted mb-3">Подсказки: как выглядит обычный день? Кто рядом? Чем вы занимаетесь и за что вас ценят? Как вы себя чувствуете — в теле, в отношениях, в работе? Что вы преодолели? Пишите в настоящем времени: «Я просыпаюсь…»</div>
  ${ta(e, 'text', `Прошло ${e.horizon}. Всё сложилось наилучшим образом…`, 16, 'leading-relaxed')}`);

V.woop = (e) => {
  const step = (k, n, letter, ph, c) => card(`<div class="flex items-center gap-3 mb-2"><span class="w-8 h-8 rounded-full flex items-center justify-center font-bold t-${c}">${letter}</span><span class="text-title">${n}</span></div>${ta(e, k, ph, 3)}`, '!p-4');
  return `<div class="grid grid-cols-1 @3xl:grid-cols-2 gap-4">
    ${step('wish', 'Желание (Wish)', 'W', 'Чего я хочу добиться в ближайшие недели? Важное и достижимое.', 'lavender')}
    ${step('outcome', 'Результат (Outcome)', 'O', 'Каким будет лучший результат? Как я себя почувствую? Представьте ярко.', 'sky')}
    ${step('obstacle', 'Препятствие (Obstacle)', 'O', 'Что ВО МНЕ может помешать? Привычка, эмоция, мысль.', 'peach')}
    ${card(`<div class="flex items-center gap-3 mb-2"><span class="w-8 h-8 rounded-full flex items-center justify-center font-bold t-sage">P</span><span class="text-title">План (Plan)</span></div>
      ${ta(e, 'plan', 'Если [препятствие], то я [конкретное действие].', 3)}
      <div class="flex flex-wrap gap-2 mt-3">${chipBtn('pr-from', 'add_task', 'План → задача', `data-id="${e.id}" data-f="plan" data-to="task"`)}${chipBtn('pr-from', 'autorenew', 'План → привычка', `data-id="${e.id}" data-f="plan" data-to="habit"`)}${chipBtn('pr-from', 'flag', 'Желание → цель', `data-id="${e.id}" data-f="wish" data-to="goal"`)}</div>`, '!p-4')}
  </div>`;
};

V.dump = (e) => {
  const lines = (e.text || '').split('\n').map(s => s.trim()).filter(Boolean);
  const h = e.handled || {};
  const left = lines.filter(l => !h[l]).length;
  return `<div class="grid grid-cols-1 @4xl:grid-cols-2 gap-5">
    ${card(`${lbl('Всё, что в голове', 'по одной мысли на строку')}${ta(e, 'text', 'Позвонить маме\nТревожусь из-за отчёта\nИдея для поста про выгорание\nКупить витамины…', 18, 'font-[inherit] leading-relaxed')}`)}
    ${card(`<div class="flex items-center gap-2 mb-3"><span class="text-title flex-1">Разобрать</span><span class="text-label text-muted">${lines.length ? `осталось ${left} из ${lines.length}` : ''}</span>
      ${left ? chipBtn('pr-dump-all', 'playlist_add', 'Все в «Идеи»', `data-id="${e.id}"`) : ''}</div>
      ${lines.length ? `<div class="flex flex-col divide-y divide-line">${lines.map((l, i) => `<div class="flex items-center gap-2 py-1.5 ${h[l] ? 'opacity-50' : ''}">
        <span class="flex-1 text-sm2 ${h[l] ? 'line-through' : ''}">${esc(l)}</span>
        ${h[l] ? `<span class="text-label text-muted">${esc(h[l])}</span><button class="text-label text-muted hover:text-ink" data-act="pr-dump" data-id="${e.id}" data-i="${i}" data-to="undo">вернуть</button>` : `
        ${miniBtn('pr-dump', 'add_task', 'В задачи', `data-id="${e.id}" data-i="${i}" data-to="task"`)}${miniBtn('pr-dump', 'today', 'Задача на сегодня', `data-id="${e.id}" data-i="${i}" data-to="today"`)}${miniBtn('pr-dump', 'book_2', 'В дневник (сегодня)', `data-id="${e.id}" data-i="${i}" data-to="journal"`)}${miniBtn('pr-dump', 'air', 'Отпустить', `data-id="${e.id}" data-i="${i}" data-to="let"`)}`}</div>`).join('')}</div>`
      : '<div class="text-muted text-sm2">Слева появится текст — здесь его можно будет разложить: в задачи, на сегодня, в дневник или просто отпустить.</div>'}`)}
  </div>`;
};

const QN = ['Сделать сейчас', 'Запланировать', 'Делегировать / сократить', 'Убрать'];
const QD = ['Важно и срочно', 'Важно, не срочно', 'Срочно, не важно', 'Не важно и не срочно'];
const QC = ['peach', 'sage', 'sky', 'gray'];
function quadOf(t) {
  if (t.eis != null) return t.eis;
  const imp = (+t.priority || 0) >= 2, urg = t.due && t.due <= addDays(today(), 2);
  return imp ? (urg ? 0 : 1) : (urg ? 2 : 3);
}
function quadrants() {
  const q = [[], [], [], []];
  S.tasks().filter(t => !S.isDone(t) && (!ui.eisProject || ui.eisProject === 'all' || (ui.eisProject === 'none' ? !t.projectId : t.projectId === ui.eisProject))).forEach(t => q[quadOf(t)].push(t));
  q.forEach(l => l.sort((a, b) => (b.priority || 0) - (a.priority || 0) || (a.due || '9').localeCompare(b.due || '9')));
  return q;
}
V.eisen = () => {
  const q = quadrants();
  const p = ui.eisProject && ui.eisProject !== 'all' ? (ui.eisProject === 'none' ? { name: 'Без проекта' } : S.project(ui.eisProject)) : null;
  return `<div class="flex items-center gap-2 mb-4"><button class="btn-ghost !rounded-md !h-9" data-act="pr-eis-project">${ic('folder_open', 'text-[18px]')}${p ? esc(p.name) : 'Все проекты'}${ic('expand_more', 'text-[18px]')}</button>
    <span class="text-label text-muted">${window.RitmAndroid ? 'Удерживайте и перетаскивайте карточки между квадратами · долгое нажатие — меню задачи' : 'Перетаскивайте карточки между квадратами · ПКМ — меню задачи'}</span></div>
    <div class="grid grid-cols-1 @3xl:grid-cols-2 gap-4">${q.map((list, i) => `<div class="card p-4 flex flex-col min-h-[220px] eis-q" data-q="${i}">
      <div class="flex items-center gap-2 mb-3"><span class="pill t-${QC[i]} font-semibold">${i + 1}. ${QN[i]}</span><span class="text-label text-muted flex-1">${QD[i]}</span><span class="text-label text-muted font-mono">${list.length}</span></div>
      <div class="flex flex-col gap-1.5 overflow-y-auto scroll-thin max-h-[360px]">${list.slice(0, 40).map(t => `<div class="flex items-center gap-2 px-3 py-2 rounded-md border border-line bg-surface hover:border-outline cursor-grab" draggable="true" data-ctx="${t.id}" data-eis="${t.id}">
        <span class="chk !w-[18px] !h-[18px]" data-act="toggle-task" data-id="${t.id}"></span>
        <span class="flex-1 truncate text-sm2 cursor-pointer" data-act="pr-open-task" data-id="${t.id}">${esc(t.title)}</span>
        ${t.due ? `<span class="text-[11px] ${t.due < today() ? 'text-danger' : 'text-muted'}">${fmtShort(t.due)}</span>` : ''}${S.project(t.projectId) ? `<span class="w-2 h-2 rounded-full d-${S.projColor(t.projectId)}"></span>` : ''}</div>`).join('') || `<div class="text-label text-muted py-6 text-center">Пусто</div>`}</div>
      ${i === 3 && list.length ? `<div class="mt-3">${chipBtn('pr-eis-clean', 'delete_sweep', 'Убрать всё в «Идеи» без срока')}</div>` : ''}</div>`).join('')}</div>`;
};

V.thoughts = (e) => {
  const slider = (f, label) => `<div class="flex items-center gap-3 mt-2"><span class="text-label text-muted w-[120px]">${label}</span><input type="range" min="0" max="100" step="5" value="${e[f] ?? 50}" class="flex-1" data-change="pr-num" data-id="${e.id}" data-f="${f}" oninput="this.nextElementSibling.textContent=this.value"><span class="w-8 text-right font-mono text-sm2">${e[f] ?? 50}</span></div>`;
  const ds = e.distortions || [];
  return `<div class="grid grid-cols-1 @4xl:grid-cols-2 gap-4">
    ${card(`${lbl('1. Ситуация', 'только факты: где, когда, кто, что')}${ta(e, 'situation', 'Начальница не ответила на моё сообщение до вечера', 2)}`, '!p-4')}
    ${card(`${lbl('2. Автоматическая мысль', 'что пронеслось в голове')}${ta(e, 'thought', '«Она мной недовольна, меня уволят»', 2)}${slider('belief', 'Верю в неё, %')}`, '!p-4')}
    ${card(`${lbl('3. Эмоции и тело')}${inp(e, 'emotion', 'Тревога, стыд, ком в горле')}${slider('before', 'Сила эмоции')}`, '!p-4')}
    ${card(`${lbl('4. Когнитивные искажения', 'какие узнаёте?')}<div class="flex flex-wrap gap-1.5">${DISTORTIONS.map(([n, h]) => `<button class="pill border !py-1 ${ds.includes(n) ? 't-peach b-peach font-semibold' : 'border-line text-muted hover:text-ink'}" title="${esc(h)}" data-act="pr-distortion" data-id="${e.id}" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>`, '!p-4')}
    ${card(`${lbl('5. Доводы «за» мысль')}${ta(e, 'pro', 'Факты, которые её подтверждают', 3)}`, '!p-4')}
    ${card(`${lbl('6. Доводы «против»')}${ta(e, 'con', 'Факты, которые ей противоречат. Что бы я сказала подруге?', 3)}`, '!p-4')}
    ${card(`${lbl('7. Сбалансированная мысль')}${ta(e, 'alt', '«Она могла быть занята. Раньше она отвечала и хвалила мою работу»', 3)}${slider('after', 'Сила эмоции теперь')}
      ${e.before != null && e.after != null && e.after < e.before ? `<div class="text-label text-primary mt-2">Эмоция снизилась на ${e.before - e.after} пунктов 🌿</div>` : ''}
      <div class="flex flex-wrap gap-2 mt-3">${chipBtn('pr-from', 'science', 'Поведенческий эксперимент → задача', `data-id="${e.id}" data-f="alt" data-to="task" data-prefix="Проверить: "`)}</div>`, '!p-4 @4xl:col-span-2')}
  </div>`;
};

V.grow = (e) => `<div class="grid grid-cols-1 @3xl:grid-cols-2 gap-4">
  ${card(`${lbl('G — Цель', 'чего я хочу? как пойму, что достигла?')}${ta(e, 'goal', 'К концу месяца — 2 новых клиента из Telegram', 3)}<div class="mt-2">${chipBtn('pr-from', 'flag', 'Сделать целью', `data-id="${e.id}" data-f="goal" data-to="goal"`)}</div>`, '!p-4')}
  ${card(`${lbl('R — Реальность', 'что есть сейчас? что уже пробовала?')}${ta(e, 'reality', 'Сейчас 1 пост в неделю, заявок нет, мешает…', 3)}`, '!p-4')}
  ${card(`${lbl('O — Варианты', 'чем больше, тем лучше — по одному на строку')}${ta(e, 'options', 'Вариант 1…\nВариант 2…\nА если бы не было ограничений?', 5)}`, '!p-4')}
  ${card(`${lbl('W — Воля', 'что конкретно сделаю? когда?')}${ta(e, 'will', 'Напишу 3 поста и запущу рассылку', 3)}
    <div class="flex items-center gap-2 mt-2"><input type="date" class="inp !py-1.5 !w-auto" value="${e.due || ''}" data-change="pr-due" data-id="${e.id}">${chipBtn('pr-from', 'add_task', 'Шаг → задача', `data-id="${e.id}" data-f="will" data-to="task"`)}</div>`, '!p-4')}
</div>`;

V.energy = (e) => {
  const col = (k, name, icon, c, ph, actIcon, actTitle) => card(`<div class="flex items-center gap-2 mb-3">${ic(icon, `text-[22px] text-${c === 'sage' ? 'primary' : 'danger'}`)}<span class="text-title flex-1">${name}</span><span class="text-label text-muted">${(e[k] || []).length}</span></div>
    <div class="flex flex-col gap-0.5">${(e[k] || []).map((it, i) => `<div class="group flex items-center gap-2 py-1 border-b border-line/60">
      <input class="flex-1 bg-transparent border-0 p-0 text-body focus:ring-0" value="${esc(it.text)}" data-input="pr-li" data-id="${e.id}" data-k="${k}" data-i="${i}">
      ${it.linked ? `<span class="pill t-${c} !py-0">${ic(actIcon, 'text-[12px]')}</span>` : ''}
      <span class="flex gap-0.5 opacity-25 group-hover:opacity-100 transition-opacity">${miniBtn('pr-energy', actIcon, actTitle, `data-id="${e.id}" data-k="${k}" data-i="${i}"`)}${miniBtn('pr-li-del', 'close', 'Удалить', `data-id="${e.id}" data-k="${k}" data-i="${i}"`)}</span></div>`).join('')}</div>
    <form class="flex items-center gap-2 mt-2" data-pr-add="${k}" data-id="${e.id}">${ic('add', 'text-muted text-[18px]')}<input name="v" class="flex-1 bg-transparent outline-none text-body placeholder:text-muted" placeholder="${ph}" data-refocus="pr-add-${k}" autocomplete="off"></form>`);
  return `<div class="grid grid-cols-1 @3xl:grid-cols-2 gap-5">
    ${col('charge', 'Заряжает', 'bolt', 'sage', 'Прогулка без телефона, разговор с подругой…', 'autorenew', 'Сделать привычкой')}
    ${col('drain', 'Истощает', 'battery_alert', 'peach', 'Бесконечные чаты, бардак на столе…', 'add_task', 'Задача: сократить / делегировать')}
  </div>`;
};

// ---------- screen ----------
function grid() {
  const groups = [...new Set(TOOLS.map(t => t.group))];
  const stat = (t) => {
    if (t.id === 'focus') { const m = S.focusMinutes(today(), today()); return timer.T.running ? `идёт · ${timer.fmt(timer.left())}` : m ? `сегодня ${fmtDur(m)}` : ''; }
    if (t.id === 'eisen') { const q = quadrants(); return q[0].length ? `${q[0].length} ${plural(q[0].length, 'задача', 'задачи', 'задач')} «сейчас»` : ''; }
    if (t.single) { const e = getE('p-' + t.id); if (!e || e.draft) return ''; if (t.id === 'wishes') return `${(e.items || []).length} из 100`; if (t.id === 'values') return (e.values || []).slice(0, 3).join(', '); if (t.id === 'energy') return `+${(e.charge || []).length} / −${(e.drain || []).length}`; return 'заполнено'; }
    const list = entries(t.id); if (!list.length) return '';
    if (t.id === 'wheel') { const e = list[0]; const v = e.spheres.map(s => +e.scores[s]).filter(Boolean); return v.length ? `среднее ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)} · ${fmtShort(e.date)}` : ''; }
    return `${list.length} ${plural(list.length, 'запись', 'записи', 'записей')} · ${fmtShort(list[0].date)}`;
  };
  return `<div class="p-6 max-w-[1240px] mx-auto">
    <div class="mb-6"><div class="text-sm2 text-muted max-w-[720px]">Инструменты, которыми пользуются психологи, коучи и специалисты по тайм-менеджменту. Всё, что вы здесь пишете, связано с задачами, привычками, целями и проектами, а ассистент ${ic('auto_awesome', 'text-[15px] align-[-3px]')} видит записи и может предложить шаги.</div></div>
    ${groups.map(g => `<div class="mb-7"><div class="text-label text-muted mb-3 uppercase tracking-wider">${g}</div>
      <div class="grid grid-cols-1 @2xl:grid-cols-2 @5xl:grid-cols-3 gap-4">${TOOLS.filter(t => t.group === g).map(t => {
        const st = stat(t);
        return `<button class="card p-5 text-left flex gap-4 items-start hover:border-outline hover:shadow-pop transition group" data-act="pr-open" data-id="${t.id}">
          <span class="w-12 h-12 rounded-md shrink-0 flex items-center justify-center t-${t.color}">${ic(t.icon, 'text-[26px]')}</span>
          <span class="flex-1 min-w-0"><span class="flex items-center gap-2"><span class="text-title">${t.name}</span><span class="text-[11px] text-muted ml-auto whitespace-nowrap">${t.min}</span></span>
            <span class="block text-sm2 text-muted mt-1">${t.desc}</span>
            ${st ? `<span class="inline-flex items-center gap-1 mt-2 text-label text-primary">${ic('history', 'text-[14px]')}${esc(st)}</span>` : ''}</span></button>`;
      }).join('')}</div></div>`).join('')}
  </div>`;
}

function toolScreen(id) {
  const T = TOOL[id];
  const e = T.live ? null : current(id);
  const list = T.single || T.live ? [] : entries(id);
  const linked = e ? linkedItems(e) : [];
  return `<div class="p-6 max-w-[1240px] mx-auto">
    <div class="flex items-center gap-3 mb-4 flex-wrap">
      <button class="btn-ghost !rounded-md !h-9" data-act="pr-back">${ic('arrow_back', 'text-[18px]')}Все практики</button>
      <span class="w-9 h-9 rounded-md flex items-center justify-center t-${T.color}">${ic(T.icon, 'text-[20px]')}</span>
      <div class="min-w-0"><div class="text-h2 leading-tight">${T.name}</div><div class="text-label text-muted">${T.desc}</div></div>
      <span class="flex-1"></span>
      ${!T.single && !T.live ? `<button class="btn-ghost !rounded-md !h-9" data-act="pr-history">${ic('history', 'text-[18px]')}${e && !drafts.has(e.id) ? fmtShort(e.date) : 'Новая запись'}${list.length ? ` · ${list.length}` : ''}${ic('expand_more', 'text-[18px]')}</button>
        <button class="btn-ghost !rounded-md !h-9" data-act="pr-new" data-id="${id}">${ic('add', 'text-[18px]')}Новая</button>` : ''}
      <button class="btn-primary !h-9 !px-4" data-act="pr-ai" data-id="${id}">${ic('auto_awesome', 'text-[18px]')}Разобрать с ИИ</button>
    </div>
    ${T.how ? `<details class="card px-5 py-3 mb-5" ${ui.prHowClosed?.[id] ? '' : 'open'} data-how="${id}"><summary class="cursor-pointer text-label text-muted select-none">Как это работает</summary><div class="text-sm2 mt-2 max-w-[860px]">${T.how}</div></details>` : ''}
    ${V[id](e)}
    ${linked.length ? `<div class="card p-5 mt-5"><div class="text-title mb-3">Создано из этой практики</div><div class="flex flex-wrap gap-2">${linked.map(x => `<button class="pill border border-line !py-1.5 !px-3 hover:border-outline ${x.done ? 'opacity-60 line-through' : ''}" data-act="${x.act}" data-id="${x.id}">${ic(x.icon, 'text-[15px] text-muted')}${esc(x.title)}${x.extra ? `<span class="text-muted">${x.extra}</span>` : ''}</button>`).join('')}</div></div>` : ''}
    ${e && !T.single && !drafts.has(e.id) ? `<div class="flex justify-end mt-4"><button class="text-label text-muted hover:text-danger flex items-center gap-1" data-act="pr-del" data-id="${e.id}">${ic('delete', 'text-[16px]')}Удалить эту запись</button></div>` : ''}
  </div>`;
}

export default {
  title,
  html() { return ui.practice && TOOL[ui.practice] && ui.practice !== 'focus' ? toolScreen(ui.practice) : grid(); },
  mount(root) {
    root.querySelectorAll('[data-pr-add]').forEach(f => f.onsubmit = (ev) => {
      ev.preventDefault(); const v = f.v.value.trim(); if (!v) return;
      f.v.dataset.rerender = '1';
      const e = getE(f.dataset.id); const k = f.dataset.prAdd === 'wishes' ? 'items' : f.dataset.prAdd;
      e[k] = [...(e[k] || []), { id: uid(), text: v, done: false }]; save(e);
    });
    root.querySelectorAll('details[data-how]').forEach(d => d.addEventListener('toggle', () => { ui.prHowClosed = { ...(ui.prHowClosed || {}), [d.dataset.how]: !d.open }; try { localStorage.setItem('ritm-ui', JSON.stringify(ui)); } catch (er) { } }));
    // Eisenhower: drag between quadrants
    root.querySelectorAll('.eis-q').forEach(z => {
      z.addEventListener('dragover', (ev) => { ev.preventDefault(); z.classList.add('drop-hl'); });
      z.addEventListener('dragleave', (ev) => { if (!z.contains(ev.relatedTarget)) z.classList.remove('drop-hl'); });
      z.addEventListener('drop', (ev) => {
        ev.preventDefault(); z.classList.remove('drop-hl');
        const t = S.get('tasks', ev.dataTransfer.getData('text/task')); if (!t) return;
        const q = +z.dataset.q; t.eis = q;
        if (q <= 1 && (+t.priority || 0) < 2) t.priority = 2;
        if (q >= 2 && (+t.priority || 0) >= 2) t.priority = 1;
        window.__drag = false; S.put('tasks', t);
      });
    });
  },
};

// ---------- actions ----------
act('pr-open', (el) => { if (el.dataset.id === 'focus') return navigate('focus'); setUI({ practice: el.dataset.id, practiceEntry: null }); document.getElementById('main')?.scrollTo(0, 0); });
act('pr-back', () => setUI({ practice: null, practiceEntry: null }));
act('pr-go', (el) => navigate(el.dataset.id));
act('pr-open-task', (el) => taskModal({ id: el.dataset.id }));
act('pr-new', (el) => newEntry(el.dataset.id));
act('pr-history', (el) => {
  const list = entries(ui.practice);
  menu(el, [{ icon: 'add', label: 'Новая запись', onClick: () => newEntry(ui.practice) }, ...(list.length ? ['-', { header: 'История' }] : []),
    ...list.map(e => ({ icon: 'event_note', label: `${fmtDay(e.date)}${previewOf(e) ? ' — ' + previewOf(e) : ''}`, check: current(ui.practice).id === e.id, onClick: () => setUI({ practiceEntry: e.id }) }))], { align: 'right' }).style.maxHeight = '60vh';
});
function previewOf(e) {
  const s = e.tool === 'wheel' ? (() => { const v = e.spheres.map(x => +e.scores[x]).filter(Boolean); return v.length ? 'среднее ' + (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : ''; })()
    : e.wish || e.situation || e.goal || e.text || '';
  return s.length > 34 ? s.slice(0, 34) + '…' : s;
}
act('pr-del', async (el) => { if (await confirmBox('Удалить эту запись?')) { S.del('practices', el.dataset.id); setUI({ practiceEntry: null }); } });
act('pr-ai', (el) => {
  const id = el.dataset.id;
  if (id !== 'eisen') { const e = current(id); if (drafts.has(e.id) && !TOOL[id].single) return toast('Сначала заполните практику — потом ИИ её разберёт'); }
  AI.openChat(AI_ASK[id]);
});

act('pr-f', (el) => { const e = getE(el.dataset.id); e[el.dataset.f] = el.value; save(e, true); });
act('pr-touch', () => S.emit());
act('pr-set', (el) => { const e = getE(el.dataset.id); e[el.dataset.f] = el.dataset.v; save(e); });
act('pr-num', (el) => { const e = getE(el.dataset.id); e[el.dataset.f] = +el.value; save(e); });
act('pr-due', (el) => { const e = getE(el.dataset.id); e.due = el.value || ''; save(e); });
act('pr-score', (el) => { const e = getE(el.dataset.id); e.scores = { ...(e.scores || {}), [el.dataset.k]: +el.value }; save(e); });
act('pr-fit', (el) => { const e = getE(el.dataset.id); e.fit = { ...(e.fit || {}), [el.dataset.k]: +el.value }; save(e); });
act('pr-sphere-rename', async (el) => {
  const e = getE(el.dataset.id), i = +el.dataset.i, old = e.spheres[i];
  const n = (await promptBox('Название сферы', old) || '').trim(); if (!n || n === old || n.includes('.')) return;
  e.spheres = e.spheres.map((s, j) => j === i ? n : s);
  if (e.scores?.[old] != null) { e.scores[n] = e.scores[old]; delete e.scores[old]; }
  save(e);
});
act('pr-wheel-task', async (el) => { const e = getE(el.dataset.id); const v = await promptBox(`Маленький шаг для сферы «${el.dataset.k}»`, '', 'Например: лечь спать до 23:00 три дня подряд'); if (v) { save(e, true); mkTask(e, v, null, { note: `Сфера: ${el.dataset.k}` }); } });
act('pr-value', (el) => {
  const e = getE(el.dataset.id), v = el.dataset.v; const sel = e.values || [];
  if (sel.includes(v)) e.values = sel.filter(x => x !== v); else { if (sel.length >= 7) return toast('Не больше 7 — в этом весь смысл 🙂'); e.values = [...sel, v]; }
  save(e);
});
act('pr-value-add', async (el) => { const v = (await promptBox('Своя ценность') || '').trim(); if (!v) return; const e = getE(el.dataset.id); if ((e.values || []).length >= 7) return toast('Уже выбрано 7'); e.values = [...(e.values || []), v]; save(e); });
act('pr-value-task', async (el) => { const e = getE(el.dataset.id); const v = await promptBox(`Шаг навстречу ценности «${el.dataset.k}»`, '', 'Что сделаю на этой неделе?'); if (v) mkTask(e, v, null, { note: `Ценность: ${el.dataset.k}` }); });
act('pr-wish', (el) => { const e = getE(el.dataset.id); e.items[+el.dataset.i].text = el.value; save(e, true); });
act('pr-wish-done', (el) => { const e = getE(el.dataset.id); const it = e.items[+el.dataset.i]; it.done = !it.done; save(e); if (it.done) toast('Желание исполнено ✨'); });
act('pr-wish-del', (el) => { const e = getE(el.dataset.id); e.items.splice(+el.dataset.i, 1); save(e); });
act('pr-wish-goal', (el) => { const e = getE(el.dataset.id); const it = e.items[+el.dataset.i]; if (!it.text.trim()) return; const g = mkGoal(e, it.text); it.goalId = g.id; save(e); });
act('pr-wish-task', (el) => { const e = getE(el.dataset.id); const it = e.items[+el.dataset.i]; if (it.text.trim()) mkTask(e, it.text, el); });
act('pr-from', (el) => {
  const e = getE(el.dataset.id); const v = (e[el.dataset.f] || '').trim();
  if (!v) return toast('Сначала заполните поле');
  const text = (el.dataset.prefix || '') + v.split('\n')[0].slice(0, 140);
  save(e, true);
  if (el.dataset.to === 'task') mkTask(e, text, el, { due: e.due || null });
  if (el.dataset.to === 'habit') mkHabit(e, text);
  if (el.dataset.to === 'goal') mkGoal(e, text);
});
act('pr-distortion', (el) => { const e = getE(el.dataset.id); const ds = e.distortions || []; e.distortions = ds.includes(el.dataset.v) ? ds.filter(x => x !== el.dataset.v) : [...ds, el.dataset.v]; save(e); });
act('pr-timer15', () => { timer.setTask(null); timer.setMode('focus'); timer.T.remaining = 15 * 60; timer.T.startedAt = Date.now(); timer.start(); toast('Таймер на 15 минут запущен — пишите, не останавливаясь'); });
act('pr-dump', (el) => {
  const e = getE(el.dataset.id); const lines = (e.text || '').split('\n').map(s => s.trim()).filter(Boolean); const l = lines[+el.dataset.i]; if (!l) return;
  e.handled = { ...(e.handled || {}) };
  const to = el.dataset.to;
  if (to === 'undo') { delete e.handled[l]; return save(e); }
  if (to === 'task' || to === 'today') {
    const t = S.put('tasks', { title: l, projectId: '', status: to === 'today' ? 'planned' : 'idea', due: to === 'today' ? today() : null, priority: 0, tags: [], subtasks: [], comments: [], order: Date.now() }, true);
    e.links = [...(e.links || []), { type: 'task', id: t.id }]; e.handled[l] = to === 'today' ? 'на сегодня' : 'в задачах';
  }
  if (to === 'journal') { const j = S.journalDoc(today()); j.text = (j.text ? j.text + '\n' : '') + l; S.put('journal', j, true); e.handled[l] = 'в дневнике'; }
  if (to === 'let') e.handled[l] = 'отпущено';
  save(e);
});
act('pr-dump-all', (el) => {
  const e = getE(el.dataset.id); const lines = (e.text || '').split('\n').map(s => s.trim()).filter(Boolean);
  e.handled = { ...(e.handled || {}) }; let n = 0;
  lines.filter(l => !e.handled[l]).forEach((l, i) => { const t = S.put('tasks', { title: l, projectId: '', status: 'idea', due: null, priority: 0, tags: [], subtasks: [], comments: [], order: Date.now() + i }, true); e.links = [...(e.links || []), { type: 'task', id: t.id }]; e.handled[l] = 'в задачах'; n++; });
  save(e); toast(`В «Идеи» добавлено: ${n}`);
});
act('pr-eis-project', (el) => menu(el, [{ icon: 'folder_open', label: 'Все проекты', check: !ui.eisProject || ui.eisProject === 'all', onClick: () => setUI({ eisProject: 'all' }) }, ...S.projects().map(p => ({ dot: p.color, label: p.name, check: ui.eisProject === p.id, onClick: () => setUI({ eisProject: p.id }) })), { icon: 'inbox', label: 'Без проекта', check: ui.eisProject === 'none', onClick: () => setUI({ eisProject: 'none' }) }]));
act('pr-eis-clean', async () => {
  const list = quadrants()[3]; if (!(await confirmBox(`Перенести ${list.length} ${plural(list.length, 'задачу', 'задачи', 'задач')} в «Идеи» и убрать сроки?`, 'Перенести'))) return;
  list.forEach(t => { t.status = 'idea'; t.due = null; delete t.eis; S.put('tasks', t, true); }); S.emit(); toast('Готово — квадрант 4 расчищен');
});
act('pr-li', (el) => { const e = getE(el.dataset.id); e[el.dataset.k][+el.dataset.i].text = el.value; save(e, true); });
act('pr-li-del', (el) => { const e = getE(el.dataset.id); e[el.dataset.k].splice(+el.dataset.i, 1); save(e); });
act('pr-energy', (el) => {
  const e = getE(el.dataset.id); const it = e[el.dataset.k][+el.dataset.i]; if (!it.text.trim()) return;
  if (el.dataset.k === 'charge') { mkHabit(e, it.text); it.linked = true; save(e); }
  else { it.linked = true; save(e, true); mkTask(e, 'Сократить: ' + it.text, el); }
});

// the menu item always opens the list of practices
document.addEventListener('click', (ev) => { if (ev.target.closest('aside [data-go="practices"]') && ui.practice) { ui.practice = null; ui.practiceEntry = null; } }, true);
