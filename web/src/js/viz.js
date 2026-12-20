// Красивые визуальные блоки: стакан воды, графики с градиентом, столбики.
import * as S from './store.js';
import { esc, today, addDays, fmtShort, diffDays, clamp, WD, parseD } from './util.js';
import { act, ic, toast } from './ui.js';

// ---------------------------------------------------------------- вода
export const isWater = (h) => !!h && (h.icon === 'water_drop' || /вод|water/i.test(h.name || '')) && (h.target || 1) > 1;
export const waterHabit = () => S.habits().find(isWater);

const GLASS = 'M22 22 L39 192 Q41 205 54 205 L106 205 Q119 205 121 192 L138 22 Z';
const H_RANGE = 176; // высота, на которую поднимается вода (от дна до верхнего уровня)
const prevLvl = new Map();
let gid = 0;

const wavePath = (amp, len = 60, n = 9) => { // горизонтально повторяющаяся волна, период = len
  let d = `M0 0`; for (let i = 0; i < n; i++) d += ` q${len / 4} ${-amp} ${len / 2} 0 t${len / 2} 0`;
  return d + ` V60 H0 Z`;
};

export function waterGlass(h, k = today(), width = 150) {
  const tg = h.target || 8, v = clamp(S.habitVal(h, k), 0, tg), f = v / tg;
  const prev = prevLvl.has(h.id) ? prevLvl.get(h.id) : 0;
  const id = 'wg' + (++gid);
  const phase = (Date.now() % 4600) / 1000, phase2 = (Date.now() % 6400) / 1000;
  const bubbles = [[58, 120, 0], [84, 150, 1.4], [104, 110, 2.6], [72, 170, 3.5], [96, 185, .7]].map(([x, y, d]) => `<circle class="wg-bubble" cx="${x}" cy="${y}" r="${2 + (x % 3)}" fill="#fff" style="animation-delay:${d}s"/>`).join('');
  const ticks = [0.25, 0.5, 0.75].map(t => { const y = 205 - t * H_RANGE; return `<line x1="${128 - (1 - t) * 4}" x2="${138 - (1 - t) * 4}" y1="${y}" y2="${y}" stroke="currentColor" stroke-opacity=".35" stroke-width="1.5" stroke-linecap="round"/>`; }).join('');
  return `<svg class="wg" viewBox="0 0 160 226" width="${width}" height="${width * 226 / 160}" data-water-svg="${h.id}" style="color:rgb(var(--ink))">
    <defs>
      <clipPath id="${id}c"><path d="${GLASS}"/></clipPath>
      <linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7DD3FC"/><stop offset=".55" stop-color="#38BDF8"/><stop offset="1" stop-color="#4F6BF0"/></linearGradient>
      <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#fff" stop-opacity=".18"/></linearGradient>
      <filter id="${id}s" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>
    </defs>
    <ellipse cx="80" cy="212" rx="52" ry="7" fill="#38BDF8" opacity="${0.12 + f * 0.28}" filter="url(#${id}s)"/>
    <path d="${GLASS}" fill="url(#${id}g)" opacity=".9"/>
    <g clip-path="url(#${id}c)">
      <g class="wg-water" data-wg="${h.id}" data-f="${f}" style="transform:translateY(${(1 - prev) * H_RANGE}px)">
        <rect x="0" y="32" width="160" height="220" fill="url(#${id}w)" opacity=".92"/>
        <g class="wg-wavebox" style="transform-origin:80px 32px">
          <g transform="translate(-60,26)"><g class="wg-wave2" style="animation-delay:-${phase2}s"><path d="${wavePath(5)}" fill="#BAE6FD" opacity=".45"/></g></g>
          <g transform="translate(-60,30)"><g class="wg-wave1" style="animation-delay:-${phase}s"><path d="${wavePath(6)}" fill="url(#${id}w)"/></g></g>
        </g>
        <g transform="translate(0,40)">${bubbles}</g>
        <rect x="0" y="32" width="160" height="14" fill="#fff" opacity=".10"/>
      </g>
    </g>
    <path d="${GLASS}" fill="none" stroke="currentColor" stroke-opacity=".55" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M30 28 L44 168" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round" fill="none"/>
    <path d="M132 40 L128 90" stroke="#fff" stroke-opacity=".28" stroke-width="3" stroke-linecap="round" fill="none"/>
    <ellipse cx="80" cy="22" rx="58" ry="5.5" fill="#fff" fill-opacity=".10" stroke="currentColor" stroke-opacity=".5" stroke-width="2"/>
    ${ticks}
    <text x="80" y="126" text-anchor="middle" font-size="34" font-weight="800" fill="#fff" stroke="rgba(8,30,80,.35)" stroke-width="3" paint-order="stroke" font-family="Manrope,system-ui,sans-serif">${v}</text>
    <text x="80" y="148" text-anchor="middle" font-size="12" font-weight="700" fill="#fff" stroke="rgba(8,30,80,.35)" stroke-width="3" paint-order="stroke" font-family="Manrope,system-ui,sans-serif">из ${tg}</text>
  </svg>`;
}

const mlOf = (h, v) => /стак/i.test(h.unit || '') ? v * 0.25 : null;
const fmtL = (x) => String(+x.toFixed(2)).replace('.', ',') + ' л';

export function waterCard(k = today(), { big = false } = {}) {
  const h = waterHabit();
  if (!h) return `<div class="card p-6 flex flex-col items-center justify-center text-center gap-3 min-h-[260px]">
    <div class="text-sky">${ic('water_drop', 'text-[44px]', true)}</div><div class="text-title">Вода</div>
    <div class="text-sm2 text-muted">Стакан наполняется с каждым выпитым стаканом</div>
    <button class="btn-primary" data-act="water-create">${ic('add', 'text-[18px]')}Включить трекер воды</button></div>`;
  const tg = h.target || 8, v = clamp(S.habitVal(h, k), 0, tg), left = tg - v, l = mlOf(h, v);
  const hint = left <= 0 ? 'Норма выполнена 🎉' : `Ещё ${left} ${left === 1 ? 'стакан' : left < 5 ? 'стакана' : 'стаканов'} до нормы`;
  const days = Array.from({ length: 7 }, (_, i) => addDays(k, i - 6));
  const week = big ? `<div class="flex items-end gap-1.5 h-14 mt-1">${days.map(d => { const x = clamp(S.habitVal(h, d) / tg, 0, 1); return `<div class="flex flex-col items-center gap-1 flex-1" title="${fmtShort(d)}: ${S.habitVal(h, d)}/${tg}"><div class="w-full rounded-md bg-subtle overflow-hidden flex items-end" style="height:38px"><div class="w-full rounded-md" style="height:${Math.max(x * 100, x ? 8 : 0)}%;background:linear-gradient(180deg,#7DD3FC,#4F6BF0)"></div></div><span class="text-[10px] text-muted">${WD[(parseD(d).getDay() + 6) % 7]}</span></div>`; }).join('')}</div>` : '';
  return `<div class="card p-5 flex ${big ? 'flex-row items-center gap-6' : 'flex-col items-center'} water-card">
    <div class="relative cursor-pointer select-none shrink-0" data-act="water-add" title="Клик — добавить стакан">${waterGlass(h, k, big ? 150 : 120)}</div>
    <div class="flex-1 min-w-0 w-full flex flex-col ${big ? '' : 'items-center text-center'} gap-1">
      <div class="flex items-center gap-2"><h3 class="h-title">Вода</h3>${l != null ? `<span class="pill t-sky font-mono">${fmtL(l)}</span>` : ''}</div>
      <div class="text-sm2 text-muted">${hint}</div>
      <div class="flex items-center gap-3 my-2">
        <button class="wg-btn" data-act="water-sub" title="Убрать стакан">${ic('remove', 'text-[20px]')}</button>
        <button class="wg-btn wg-add !w-12 !h-12" data-act="water-add" title="Выпит стакан">${ic('add', 'text-[26px]')}</button>
      </div>
      ${week}
    </div></div>`;
}

export function mountViz(root) {
  root.querySelectorAll('[data-wg]').forEach(g => {
    const id = g.dataset.wg, f = +g.dataset.f, prev = prevLvl.has(id) ? prevLvl.get(id) : 0;
    void g.getBoundingClientRect();
    requestAnimationFrame(() => { g.style.transform = `translateY(${(1 - f) * H_RANGE}px)`; });
    if (Math.abs(prev - f) > 1e-6) {
      const svg = g.closest('svg');
      if (f > prev && svg) { svg.classList.add('splash'); setTimeout(() => svg.classList.remove('splash'), 1100); }
    }
    prevLvl.set(id, f);
  });
}

function addGlass(delta) {
  const h = waterHabit(); if (!h) return;
  const k = today(), tg = h.target || 8, v = S.habitVal(h, k);
  const nv = clamp(v + delta, 0, tg);
  if (nv === v) { if (delta > 0) toast('Норма воды на сегодня выполнена 🎉'); return; }
  h.log = h.log || {};
  h.log[k] = nv; if (!nv) delete h.log[k];
  if (delta > 0) h.lastTick = Date.now();
  S.put('habits', h);
  if (delta > 0 && nv === tg) toast('Стакан полон — норма воды выполнена 💧');
}
act('water-add', () => addGlass(1));
act('water-sub', () => addGlass(-1));
act('water-create', () => {
  const ex = S.habits().find(x => x.icon === 'water_drop' || /вод/i.test(x.name));
  if (ex) { ex.target = Math.max(ex.target || 1, 8); ex.unit = ex.unit || 'стак.'; S.put('habits', ex); return; }
  S.put('habits', { name: 'Пить воду', icon: 'water_drop', color: 'sky', target: 8, unit: 'стак.', log: {}, order: Date.now() });
});

// ---------------------------------------------------------------- графики
let cid = 0;
export function lineChart(pts, { h = 200, color = '#A78BFA', goal = null, fmt = (v) => String(+v.toFixed(1)), unit = '' } = {}) {
  if (!pts.length) return `<div class="flex items-center justify-center text-muted text-sm2" style="height:${h}px">Пока нет данных</div>`;
  const W = 640, L = 46, R = 16, T = 16, B = 30, id = 'spg' + (++cid);
  let ys = pts.map(p => p.y); if (goal != null) ys = ys.concat(goal);
  let mn = Math.min(...ys), mx = Math.max(...ys);
  if (mx - mn < 1e-6) { mn -= 1; mx += 1; }
  const padY = (mx - mn) * 0.12; mn -= padY; mx += padY;
  const d0 = pts[0].k, span = Math.max(1, diffDays(pts[pts.length - 1].k, d0));
  const X = (p) => pts.length === 1 ? (L + W - R) / 2 : L + (diffDays(p.k, d0) / span) * (W - L - R);
  const Y = (v) => T + (1 - (v - mn) / (mx - mn)) * (h - T - B);
  const P = pts.map(p => [X(p), Y(p.y)]);
  let line = `M${P[0][0]} ${P[0][1]}`;
  for (let i = 1; i < P.length; i++) { const [x0, y0] = P[i - 1], [x1, y1] = P[i], cx = (x0 + x1) / 2; line += ` C${cx} ${y0} ${cx} ${y1} ${x1} ${y1}`; }
  const area = `${line} L${P[P.length - 1][0]} ${h - B} L${P[0][0]} ${h - B} Z`;
  const grid = [0, 1, 2, 3].map(i => { const v = mn + (mx - mn) * i / 3, y = Y(v); return `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="currentColor" stroke-opacity=".10"/><text x="${L - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="currentColor" fill-opacity=".55" font-family="Fragment Mono,monospace">${fmt(v)}</text>`; }).join('');
  const xl = [pts[0], pts.length > 2 ? pts[Math.floor(pts.length / 2)] : null, pts.length > 1 ? pts[pts.length - 1] : null].filter(Boolean)
    .map((p, i, a) => `<text x="${X(p)}" y="${h - 8}" text-anchor="${i === 0 && a.length > 1 ? 'start' : i === a.length - 1 && a.length > 1 ? 'end' : 'middle'}" font-size="11" fill="currentColor" fill-opacity=".55">${fmtShort(p.k)}</text>`).join('');
  const gl = goal != null ? `<line x1="${L}" x2="${W - R}" y1="${Y(goal)}" y2="${Y(goal)}" stroke="#34D399" stroke-width="1.5" stroke-dasharray="5 5"/><text x="${W - R}" y="${Y(goal) - 6}" text-anchor="end" font-size="11" font-weight="700" fill="#34D399">цель ${fmt(goal)}${unit ? ' ' + unit : ''}</text>` : '';
  return `<svg class="sp-chart w-full" viewBox="0 0 ${W} ${h}" style="color:rgb(var(--ink))">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".45"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>
    <filter id="${id}f"><feGaussianBlur stdDeviation="3"/></filter></defs>
    ${grid}${gl}
    <path d="${area}" fill="url(#${id})"/>
    <path d="${line}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" opacity=".35" filter="url(#${id}f)"/>
    <path d="${line}" fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
    ${P.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${i === P.length - 1 ? 5.5 : 3.5}" fill="${i === P.length - 1 ? '#fff' : color}" stroke="${color}" stroke-width="${i === P.length - 1 ? 3 : 0}"><title>${fmtShort(pts[i].k)}: ${fmt(pts[i].y)}${unit ? ' ' + unit : ''}</title></circle>`).join('')}
    ${xl}</svg>`;
}

export function bars(values, labels, { h = 120, max } = {}) {
  const m = max || Math.max(1, ...values);
  return `<div class="flex items-end gap-2" style="height:${h}px">${values.map((v, i) => `<div class="flex-1 flex flex-col items-center justify-end gap-1 h-full" title="${esc(labels[i])}: ${v}">
    <span class="text-[10px] font-mono text-muted">${v || ''}</span>
    <div class="w-full ${v ? 'sp-bar' : 'bg-subtle rounded-md'}" style="height:${v ? Math.max(8, v / m * (h - 34)) : 4}px"></div>
    <span class="text-[10px] text-muted truncate max-w-full">${esc(labels[i])}</span></div>`).join('')}</div>`;
}
