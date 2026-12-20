// Анимированные фигурки для поз йоги: скелет из углов + прямая кинематика, рисуется в SVG.
// Угол сегмента — от направления «вниз», по часовой к +x: 0 вниз, 90 вправо, 180 вверх, −90 влево.
// Кадр: { s:[нижняя часть спины, верхняя], h:голова, an:[плечо,предплечье], af:[...], ln:[бедро,голень,стопа], lf:[...] }
// Земля подбирается автоматически (самая низкая точка тела ложится на коврик).

const L = { t1: 20, t2: 20, neck: 12, ua: 18, fa: 17, th: 28, sh: 26, ft: 9 };
const D = (a) => { const r = a * Math.PI / 180; return [Math.sin(r), Math.cos(r)]; };
const add = (p, a, l) => { const d = D(a); return [p[0] + d[0] * l, p[1] + d[1] * l]; };

const STAND = { s: [180, 180], h: 180, an: [0, 0], af: [0, 0], ln: [0, 0, 90], lf: [0, 0, 90] };
const F = (o) => Object.assign({}, STAND, o);
const both = (a) => ({ an: a, af: a });
const legs = (a) => ({ ln: a, lf: a });

// пары/последовательности кадров; front — вид спереди (дальние конечности без сдвига)
const POSES = {
  y_tadasana: { f: [F({}), F({ ...both([176, 180]) , an: [178, 180], af: [178, 180] })] },
  y_catcow: { f: [
    F({ s: [106, 66], h: 35, ...both([0, 0]), ...legs([0, -90, -90]) }),
    F({ s: [74, 112], h: 125, ...both([0, 0]), ...legs([0, -90, -90]) })] },
  y_downdog: { f: [
    F({ s: [92, 92], h: 90, ...both([2, 0]), ...legs([0, -90, -90]) }),
    F({ s: [52, 52], h: 30, ...both([50, 50]), ...legs([-28, -28, 62]) })] },
  y_child: { f: [
    F({ s: [180, 180], ...both([0, 0]), ...legs([0, -90, -90]) }),
    F({ s: [100, 85], h: 70, ...both([95, 92]), ...legs([68, -92, -90]) })] },
  y_warrior1: { f: [F({}),
    F({ s: [180, 180], h: 175, ...both([180, 180]), ln: [66, 0, 90], lf: [-52, -52, 70] })] },
  y_warrior2: { front: 1, f: [F({ ln: [0, 0, 90], lf: [0, 0, 90] }),
    F({ s: [180, 180], an: [90, 90], af: [-90, -90], ln: [58, 0, 90], lf: [-58, -58, -90] })] },
  y_triangle: { front: 1, f: [
    F({ an: [90, 90], af: [-90, -90], ln: [38, 38, 90], lf: [-38, -38, -90] }),
    F({ s: [112, 110], h: 120, an: [172, 180], af: [0, 6], ln: [38, 38, 90], lf: [-38, -38, -90] })] },
  y_cobra: { f: [
    F({ s: [92, 90], h: 90, an: [-70, 30], af: [-70, 30], ...legs([-90, -90, -90]) }),
    F({ s: [112, 150], h: 160, an: [-10, 20], af: [-10, 20], ...legs([-90, -90, -90]) })] },
  y_locust: { f: [
    F({ s: [90, 90], h: 90, ...both([-90, -90]), ...legs([-90, -90, -90]) }),
    F({ s: [96, 118], h: 130, ...both([-104, -104]), ...legs([-103, -103, -103]) })] },
  y_bridge: { f: [
    F({ s: [90, 90], h: 90, ...both([-92, -92]), ...legs([-122, 4, 90]) }),
    F({ s: [64, 56], h: 80, ...both([-92, -92]), ...legs([-72, 8, 90]) })] },
  y_pigeon: { f: [
    F({ s: [176, 172], h: 172, ...both([4, 4]), ln: [75, -95, -95], lf: [-90, -90, -90] }),
    F({ s: [108, 80], h: 60, ...both([90, 90]), ln: [75, -95, -95], lf: [-90, -90, -90] })] },
  y_lunge: { f: [
    F({ s: [180, 180], an: [60, 20], af: [60, 20], ln: [80, 0, 90], lf: [-6, -90, -90] }),
    F({ s: [180, 178], h: 175, ...both([178, 180]), ln: [80, 0, 90], lf: [-6, -90, -90] })] },
  y_forward: { f: [
    F({ s: [180, 180], ...both([90, 90]), ln: [90, 90, 170], lf: [90, 90, 170] }),
    F({ s: [100, 70], h: 35, ...both([90, 90]), ln: [90, 90, 170], lf: [90, 90, 170] })] },
  y_twist: { f: [
    F({ s: [180, 180], ...both([90, 90]), ln: [125, 5, 90], lf: [90, 90, 170] }),
    F({ s: [182, 186], h: 205, an: [-60, -30], af: [130, 60], ln: [125, 5, 90], lf: [90, 90, 170] })] },
  y_boat: { f: [
    F({ s: [180, 178], ...both([95, 95]), ln: [125, 10, 90], lf: [125, 10, 90] }),
    F({ s: [-156, -160], h: -168, ...both([96, 96]), ln: [126, 126, 160], lf: [126, 126, 160] })] },
  y_plank: { f: [
    F({ s: [92, 92], h: 90, ...both([0, 0]), ...legs([0, -90, -90]) }),
    F({ s: [112, 112], h: 108, ...both([0, 0]), ...legs([-68, -68, -20]) })] },
  y_chair: { f: [F({}),
    F({ s: [158, 164], h: 168, ...both([150, 160]), ln: [72, -12, 90], lf: [72, -12, 90] })] },
  y_tree: { front: 1, f: [F({}),
    F({ s: [180, 180], an: [160, 188], af: [-160, -188], ln: [0, 0, 90], lf: [-70, 136, 90] })] },
  y_legswall: { wall: 1, f: [
    F({ s: [90, 90], h: 90, ...both([-95, -95]), ...legs([-122, 4, 90]) }),
    F({ s: [90, 90], h: 90, ...both([-60, -60]), ...legs([180, 180, 90]) })] },
  y_savasana: { f: [
    F({ s: [90, 89], h: 90, ...both([-96, -94]), ...legs([-88, -88, 172]) }),
    F({ s: [90, 92], h: 90, ...both([-96, -94]), ...legs([-88, -88, 172]) })] },
  y_happybaby: { f: [
    F({ s: [90, 90], h: 90, ...both([-90, -90]), ln: [118, 15, 90], lf: [118, 15, 90] }),
    F({ s: [90, 90], h: 90, an: [-140, -170], af: [-146, -172], ln: [140, 178, 90], lf: [146, 182, 90] })] },
  y_neck: { f: [
    F({ s: [180, 180], h: 180, ...both([0, 0]), ln: [84, -100, -100], lf: [84, -100, -100] }),
    F({ s: [180, 182], h: 130, an: [0, 0], af: [150, 100], ln: [84, -100, -100], lf: [84, -100, -100] })] },
  y_garland: { f: [F({}),
    F({ s: [150, 160], h: 165, ...both([92, 90]), ln: [96, -28, 80], lf: [96, -28, 80] })] },
  y_thread: { f: [
    F({ s: [92, 92], h: 90, ...both([0, 0]), ...legs([0, -90, -90]) }),
    F({ s: [88, 62], h: 50, an: [0, 0], af: [100, 100], ...legs([0, -90, -90]) })] },
  y_bound: { front: 1, f: [
    F({ s: [180, 180], an: [20, -30], af: [-20, 30], ln: [82, -80, 90], lf: [-82, 80, -90] }),
    F({ s: [180, 180], an: [12, -38], af: [-12, 38], ln: [90, -72, 90], lf: [-90, 72, -90] })] },
  y_suptwist: { top: 1, f: [
    F({ s: [90, 90], h: 90, an: [180, 180], af: [0, 0], ...legs([-90, -90, -90]) }),
    F({ s: [90, 90], h: 90, an: [180, 180], af: [0, 0], ln: [-50, -112, -112], lf: [-44, -108, -108] })] },
  y_breath: { ring: 1, f: [
    F({ s: [180, 184], h: 182, ...both([20, 70]), ln: [84, -100, -100], lf: [84, -100, -100] }),
    F({ s: [180, 177], h: 178, ...both([20, 70]), ln: [84, -100, -100], lf: [84, -100, -100] })] },
  y_sun: { loop: 1, f: [
    F({ ...both([180, 180]) }),
    F({ s: [96, 68], h: 30, ...both([6, 6]) }),
    F({ s: [112, 112], h: 108, ...both([0, 0]), ...legs([-68, -68, -20]) }),
    F({ s: [112, 150], h: 160, an: [-10, 20], af: [-10, 20], ...legs([-90, -90, -90]) }),
    F({ s: [52, 52], h: 30, ...both([50, 50]), ...legs([-28, -28, 62]) }),
    F({ ...both([180, 180]) })] },
  y_eagle: { f: [F({}),
    F({ s: [168, 172], h: 175, an: [95, 168], af: [88, 160], ln: [34, -16, 90], lf: [78, -105, -100] })] },
  y_sphinx: { f: [
    F({ s: [92, 90], h: 90, an: [20, 90], af: [20, 90], ...legs([-90, -90, -90]) }),
    F({ s: [108, 128], h: 150, an: [2, 92], af: [2, 92], ...legs([-90, -90, -90]) })] },
  y_hamstring: { f: [
    F({ s: [90, 90], h: 90, ...both([-92, -92]), ln: [-90, -90, 172], lf: [-90, -90, 172] }),
    F({ s: [90, 90], h: 90, an: [-168, -172], af: [-168, -172], ln: [158, 158, 178], lf: [-90, -90, 172] })] },
};
POSES.y_tadasana.f[1] = F({ an: [176, 178], af: [176, 178] });

export const hasFig = (id) => !!POSES[id];

function fk(fr, front, top) {
  const hip = [0, 0];
  const p1 = add(hip, fr.s[0], L.t1), neck = add(p1, fr.s[1], L.t2), head = add(neck, fr.h, L.neck);
  const sh = add(p1, fr.s[1], 16);
  const farD = front || top ? [0, 0] : [-5, -1];
  const arm = (a, d) => { const e = add(sh, a[0], L.ua), h = add(e, a[1], L.fa); return [[sh[0] + d[0], sh[1] + d[1]], [e[0] + d[0], e[1] + d[1]], [h[0] + d[0], h[1] + d[1]]]; };
  const leg = (a, d) => { const k = add(hip, a[0], L.th), an = add(k, a[1], L.sh), t = add(an, a[2], L.ft); return [[hip[0] + d[0], hip[1] + d[1]], [k[0] + d[0], k[1] + d[1]], [an[0] + d[0], an[1] + d[1]], [t[0] + d[0], t[1] + d[1]]]; };
  return { spine: [hip, p1, neck], head, an: arm(fr.an, [0, 0]), af: arm(fr.af, farD), ln: leg(fr.ln, [0, 0]), lf: leg(fr.lf, farD) };
}
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
function mix(a, b, t) {
  const o = {};
  for (const k of Object.keys(a)) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => lerp(v, b[k][i], t)) : lerp(a[k], b[k], t);
  return o;
}
function pts(m) { return [...m.spine, m.head, ...m.an, ...m.af, ...m.ln, ...m.lf]; }
function bbox(m) {
  const P = pts(m); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  return { x0: x0 - 8, x1: x1 + 8, y0: y0 - 10, y1: y1 + 4 };
}
// масштаб и сдвиг по горизонтали считаем один раз на позу, чтобы фигура не дрожала
const FIT = {};
function fit(id) {
  if (FIT[id]) return FIT[id];
  const P = POSES[id]; let cx = 0, maxW = 0, maxH = 0;
  P.f.forEach(fr => { const b = bbox(fk(fr, P.front, P.top)); cx += (b.x0 + b.x1) / 2; maxW = Math.max(maxW, b.x1 - b.x0); maxH = Math.max(maxH, b.y1 - b.y0); });
  return FIT[id] = { cx: cx / P.f.length, s: Math.min(1.7, 196 / maxW, 106 / maxH) };
}

const W = 220, H = 140, GROUND = 124;
const path = (p) => 'M' + p.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L');

function frameAt(id, tsec) {
  const P = POSES[id], f = P.f, HOLD = 1.6, TW = 0.9;
  let fr;
  if (P.loop) {
    const n = f.length - 1, per = HOLD * .5 + TW, i = Math.floor((tsec % (per * n)) / per), u = ((tsec % (per * n)) % per);
    fr = u < HOLD * .5 ? f[i] : mix(f[i], f[i + 1], ease((u - HOLD * .5) / TW));
  } else {
    const cyc = HOLD * .4 + TW + HOLD * 1.6 + TW, u = tsec % cyc;
    if (u < HOLD * .4) fr = f[0];
    else if (u < HOLD * .4 + TW) fr = mix(f[0], f[1], ease((u - HOLD * .4) / TW));
    else if (u < HOLD * .4 + TW + HOLD * 1.6) fr = f[1];
    else fr = mix(f[1], f[0], ease((u - HOLD * .4 - TW - HOLD * 1.6) / TW));
  }
  return fr;
}

const SUPINE = new Set(['y_bridge', 'y_legswall', 'y_savasana', 'y_happybaby', 'y_suptwist', 'y_hamstring']);
const pl = (p, w, cls, extra = '') => `<path d="${path(p)}" stroke-width="${w.toFixed(1)}" class="${cls}" ${extra}/>`;

export function figInner(id, tsec = 1.6) {
  const P = POSES[id]; if (!P) return '';
  let fr = frameAt(id, tsec);
  const br = Math.sin(tsec * 1.7); // лёгкое «дыхание»
  fr = { ...fr, s: [fr.s[0], fr.s[1] + br * 1.2] };
  const m = fk(fr, P.front, P.top), ft = fit(id), sc = ft.s;
  let low = -1e9; for (const p of pts(m)) low = Math.max(low, p[1]);
  low += 3;
  const tr = (p) => [W / 2 + (p[0] - ft.cx) * sc, GROUND + (p[1] - low) * sc];
  const T = (a) => a.map(tr);
  const spine = T(m.spine), head = tr(m.head), an = T(m.an), af = T(m.af), ln = T(m.ln), lf = T(m.lf);
  const wall = P.wall ? `<rect x="${(spine[0][0] - 16).toFixed(1)}" y="12" width="6" height="${GROUND - 9}" rx="3" class="yf-wall"/>` : '';
  const ring = P.ring ? `<circle cx="${((spine[1][0] + spine[2][0]) / 2).toFixed(1)}" cy="${((spine[1][1] + spine[2][1]) / 2).toFixed(1)}" r="${(18 + (br + 1) * 8).toFixed(1)}" class="yf-ring" opacity="${(0.6 - (br + 1) * 0.25).toFixed(2)}"/>` : '';
  const r = 7.6 * sc, rot = 180 - fr.h, flip = SUPINE.has(id) ? -1 : 1;
  const k = sc;
  const face = `<g transform="translate(${head[0].toFixed(1)} ${head[1].toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${flip} 1)">
      <circle cx="${(-r * .22).toFixed(1)}" cy="${(-r * .05).toFixed(1)}" r="${(r * 1.12).toFixed(1)}" class="yf-hair"/>
      <circle cx="${(-r * .42).toFixed(1)}" cy="${(-r * 1.2).toFixed(1)}" r="${(r * .5).toFixed(1)}" class="yf-hair"/>
      <circle r="${r.toFixed(1)}" class="yf-skin"/>
      <path d="M${(-r * 1.02).toFixed(1)} ${(-r * .1).toFixed(1)}A${(r * 1.04).toFixed(1)} ${(r * 1.04).toFixed(1)} 0 0 1 ${(r * .92).toFixed(1)} ${(-r * .5).toFixed(1)}Q${(r * .1).toFixed(1)} ${(-r * .15).toFixed(1)} ${(-r * 1.02).toFixed(1)} ${(-r * .1).toFixed(1)}Z" class="yf-hair"/>
      <path d="M${(r * .12).toFixed(1)} ${(r * .02).toFixed(1)}q${(r * .2).toFixed(1)} ${(-r * .24).toFixed(1)} ${(r * .4).toFixed(1)} 0M${(r * .22).toFixed(1)} ${(r * .42).toFixed(1)}q${(r * .2).toFixed(1)} ${(r * .2).toFixed(1)} ${(r * .4).toFixed(1)} 0" class="yf-face" stroke-width="${(1.1 * k).toFixed(2)}"/>
      <circle cx="${(r * .5).toFixed(1)}" cy="${(r * .32).toFixed(1)}" r="${(r * .2).toFixed(1)}" class="yf-blush"/></g>`;
  const foot = (l) => pl(l.slice(2), 4.4 * k, 'yf-skin-s');
  const hand = (a) => `<circle cx="${a[2][0].toFixed(1)}" cy="${a[2][1].toFixed(1)}" r="${(3.1 * k).toFixed(1)}" class="yf-skin"/>`;
  return `<rect x="10" y="${GROUND + 3}" width="${W - 20}" height="6" rx="3" class="yf-mat"/>${wall}${ring}
    <g class="yf-far">${pl(af, 4.8 * k, 'yf-skin-s')}${hand(af)}${pl(lf.slice(0, 3), 8 * k, 'yf-pants')}${foot(lf)}</g>
    ${pl(spine, 14 * k, 'yf-top')}
    <circle cx="${spine[0][0].toFixed(1)}" cy="${spine[0][1].toFixed(1)}" r="${(7.4 * k).toFixed(1)}" class="yf-pants-f"/>
    ${pl(ln.slice(0, 3), 8.6 * k, 'yf-pants')}${foot(ln)}
    ${pl([spine[2], head], 4.2 * k, 'yf-skin-s')}${face}
    <circle cx="${((spine[1][0] * .3 + spine[2][0] * .7)).toFixed(1)}" cy="${((spine[1][1] * .3 + spine[2][1] * .7)).toFixed(1)}" r="0" />
    ${pl(an, 5.2 * k, 'yf-skin-s')}<circle cx="${(spine[1][0] * .2 + spine[2][0] * .8).toFixed(1)}" cy="${(spine[1][1] * .2 + spine[2][1] * .8).toFixed(1)}" r="${(5.6 * k).toFixed(1)}" class="yf-top-f"/>${hand(an)}`;
}

// html фигурки: внутри — кадр «в позе», дальше его оживляет общий цикл
export function fig(id, cls = '') {
  if (!POSES[id]) return '';
  return `<svg class="yf ${cls}" data-fig="${id}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Поза">${figInner(id, 1.7)}</svg>`;
}

let raf = 0, last = 0;
const T0 = performance.now();
function tick(now) {
  raf = requestAnimationFrame(tick);
  if (now - last < 33) return;
  last = now;
  const els = document.querySelectorAll('svg.yf[data-fig]');
  const t = (now - T0) / 1000;
  els.forEach(el => { if (el.getBoundingClientRect().width) el.innerHTML = figInner(el.dataset.fig, t); });
}
if (typeof window !== 'undefined' && !raf) raf = requestAnimationFrame(tick);
export const FIG_IDS = Object.keys(POSES);
export { figInner as _inner };
