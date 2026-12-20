// ---------- helpers ----------
export const isMac = /Mac/i.test(navigator.platform || navigator.userAgent);
// the native macOS window (WKWebView) has no download UI and no file picker
export const isWebView = isMac && !/Safari\//.test(navigator.userAgent) && !/Chrome|Edg|Firefox/.test(navigator.userAgent);
export const MOD = isMac ? '⌘' : 'Ctrl';
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const pad = (n) => String(n).padStart(2, '0');

// local date key YYYY-MM-DD
export const dkey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => dkey(new Date());
export const parseD = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (k, n) => { const d = parseD(k); d.setDate(d.getDate() + n); return dkey(d); };
export const diffDays = (a, b) => Math.round((parseD(a) - parseD(b)) / 86400000);
export const weekStart = (k = today()) => { const d = parseD(k); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return dkey(d); };
export const weekDays = (k) => { const s = weekStart(k); return [0, 1, 2, 3, 4, 5, 6].map(i => addDays(s, i)); };
export const monthKey = (k) => k.slice(0, 7);

export const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const MONTHS_N = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
export const MONTHS_S = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
export const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export const WD_FULL = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
export const WD_LOW = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];

export const fmtLong = (k) => { const d = parseD(k); return `${WD_FULL[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
export const fmtDay = (k) => { const d = parseD(k); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
export const fmtShort = (k) => { const d = parseD(k); return `${d.getDate()} ${MONTHS_S[d.getMonth()]}`; };
export const fmtDayWd = (k) => { const d = parseD(k); return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${WD_LOW[d.getDay()]}`; };
export const fmtRange = (a, b) => {
  const A = parseD(a), B = parseD(b);
  if (A.getMonth() === B.getMonth()) return `${A.getDate()} – ${B.getDate()} ${MONTHS[B.getMonth()]}`;
  return `${A.getDate()} ${MONTHS[A.getMonth()]} – ${B.getDate()} ${MONTHS[B.getMonth()]}`;
};

export const toMin = (hm) => { if (!hm) return 0; const [h, m] = hm.split(':').map(Number); return h * 60 + (m || 0); };
export const toHM = (min) => { min = Math.max(0, Math.min(24 * 60 - 1, Math.round(min))); return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`; };
export const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
export const fmtDur = (min) => {
  min = Math.round(min);
  if (min < 60) return `${min} мин`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} ч ${m} мин` : `${h} ч`;
};

export const plural = (n, a, b, c) => {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return a;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return b;
  return c;
};

export const COLORS = ['lavender', 'peach', 'sky', 'sand', 'sage'];
export const COLOR_HEX = { lavender: '#A89CC8', peach: '#E8B4A0', sky: '#9DB8D3', sand: '#D9C29C', sage: '#7C9A82', gray: '#ABAAB0' };

export const MOODS = [
  { v: 5, e: '😌', t: 'Спокойно' },
  { v: 4, e: '🙂', t: 'Хорошо' },
  { v: 3, e: '😐', t: 'Нормально' },
  { v: 2, e: '😔', t: 'Грустно' },
  { v: 1, e: '😴', t: 'Устала' },
];
export const moodEmoji = (v) => (MOODS.find(m => m.v === v) || {}).e || '';

export const EMOTIONS = [
  { n: 'спокойствие', c: 'sage' }, { n: 'тревога', c: 'gray' }, { n: 'радость', c: 'sand' },
  { n: 'усталость', c: 'lavender' }, { n: 'вдохновение', c: 'sky' }, { n: 'раздражение', c: 'peach' },
  { n: 'благодарность', c: 'sage' }, { n: 'грусть', c: 'sky' },
];
export const emotionColor = (n) => (EMOTIONS.find(e => e.n === n) || { c: 'gray' }).c;

export const debounce = (fn, ms = 400) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const ring = (pct, size = 44, stroke = 4, color = 'rgb(var(--primary))', label = '') => {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, off = c * (1 - clamp(pct, 0, 1));
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="shrink-0 ring-svg" style="color:${color}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgb(var(--line))" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    ${label ? `<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-size="${size > 50 ? 13 : 10}" font-family="Fragment Mono, monospace" fill="rgb(var(--ink))">${label}</text>` : ''}
  </svg>`;
};

export const sparkline = (vals, color = '#7C9A82', w = 54, h = 18) => {
  if (!vals.length) return '';
  const max = Math.max(1, ...vals), min = Math.min(0, ...vals);
  const pts = vals.map((v, i) => `${(i / Math.max(1, vals.length - 1)) * w},${h - ((v - min) / (max - min || 1)) * (h - 2) - 1}`).join(' ');
  return `<svg width="${w}" height="${h}"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
};

export const greeting = () => {
  const h = new Date().getHours();
  if (h < 5) return 'Доброй ночи';
  if (h < 12) return 'Доброе утро';
  if (h < 18) return 'Добрый день';
  return 'Добрый вечер';
};

export const QUOTES = [
  'Маленькие шаги каждый день складываются в большой и спокойный путь.',
  'Не нужно успевать всё. Нужно успевать главное.',
  'Отдых — это тоже часть плана.',
  'Бережность к себе — лучший двигатель продуктивности.',
  'Сделанное лучше идеального.',
  'Сегодня достаточно быть в процессе.',
  'Ритм важнее скорости.',
];
