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
    F({ s: [90, 92], h: 90, ...both([0, 0]), ...legs([0, -90, -90]) }),
    F({ s: [74, 112], h: 125, ...both([0, 0]), ...legs([0, -90, -90]) }),
    F({ s: [106, 66], h: 35, ...both([0, 0]), ...legs([0, -90, -90]) })] },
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
    F({ s: [108, 80], h: 75, ...both([90, 90]), ln: [75, -95, -95], lf: [-90, -90, -90] })] },
  y_lunge: { f: [
    F({ s: [180, 180], an: [60, 20], af: [60, 20], ln: [80, 0, 90], lf: [-6, -90, -90] }),
    F({ s: [180, 178], h: 175, ...both([178, 180]), ln: [80, 0, 90], lf: [-6, -90, -90] })] },
  y_forward: { f: [
    F({ s: [180, 180], ...both([90, 90]), ln: [90, 90, 170], lf: [90, 90, 170] }),
    F({ s: [98, 78], h: 70, ...both([90, 90]), ln: [90, 90, 170], lf: [90, 90, 170] })] },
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
const CAPS = {"y_tadasana": ["Встаньте ровно, стопы вместе, руки вдоль тела", "На вдохе поднимайте руки в стороны и вверх", "Руки вверх, тянитесь макушкой, 5 вдохов"], "y_catcow": ["На четвереньках, спина ровная", "Вдох: прогнитесь, взгляд вверх", "Выдох: округлите спину, подбородок к груди"], "y_downdog": ["Встаньте на четвереньки", "На выдохе поднимайте таз вверх", "Таз вверх, пятки тянутся к полу, спина длинная"], "y_child": ["Сядьте на пятки", "Наклоняйтесь вперёд, руки скользят по коврику", "Лоб на коврике, дышите в спину"], "y_warrior1": ["Встаньте прямо", "Шаг назад, переднее колено сгибается", "Колено над стопой, руки вверх, взгляд вперёд"], "y_warrior2": ["Встаньте, ноги шире плеч", "Согните переднее колено, руки в стороны", "Колено над стопой, плечи расслаблены"], "y_triangle": ["Ноги широко, руки в стороны", "Наклонитесь вбок, не заваливаясь вперёд", "Нижняя рука на голени, верхняя тянется вверх"], "y_cobra": ["Лягте на живот, ладони под плечами", "Мягко приподнимите грудь", "Грудь вперёд и вверх, плечи вниз, таз на полу"], "y_locust": ["Лёжа на животе, руки вдоль тела", "Оторвите грудь от пола", "Грудь и ноги вверх, шея длинная"], "y_bridge": ["Лёжа, колени согнуты, стопы у таза", "Выдох: поднимайте таз", "Таз вверх, колени смотрят вперёд"], "y_pigeon": ["Из упора на четвереньках выведите колено вперёд", "Опустите таз, задняя нога вытянута", "Наклонитесь вперёд, расслабьте таз"], "y_lunge": ["Шаг вперёд, заднее колено на пол", "Таз мягко вперёд и вниз", "Руки вверх, корпус вертикально"], "y_forward": ["Сядьте, ноги вытянуты вперёд", "Вдох: вытяните позвоночник", "Выдох: тянитесь грудью к ногам"], "y_twist": ["Сядьте ровно, одно колено согнуто", "Вдох: вытянитесь вверх", "Выдох: скрутитесь, взгляд за плечо"], "y_boat": ["Сядьте, колени согнуты, руки вперёд", "Откиньтесь назад, спина прямая", "Выпрямите ноги в «V», держите баланс"], "y_plank": ["Из упора на коленях", "Отведите ноги назад", "Тело прямой линией, пресс напряжён"], "y_chair": ["Встаньте, стопы вместе", "Согните колени, таз назад", "Руки вверх, вес на пятках"], "y_tree": ["Встаньте на одну ногу", "Стопу — к внутренней стороне бедра", "Руки вверх, смотрите в одну точку"], "y_legswall": ["Лягте, таз у стены", "Поднимайте ноги вдоль стены", "Ноги вверх, расслабьте плечи"], "y_savasana": ["Лягте на спину, ноги свободно", "Расслабьте руки и лицо", "Дышите ровно, 5–10 минут"], "y_happybaby": ["Лёжа на спине, колени к груди", "Возьмитесь за стопы", "Колени к подмышкам, покачивайтесь"], "y_neck": ["Сядьте ровно", "Опустите подбородок к груди", "Рука мягко тянет голову, 5 вдохов"], "y_garland": ["Встаньте, стопы шире таза", "Опускайтесь в присед", "Глубокий присед, ладони у груди"], "y_thread": ["На четвереньках", "Проведите руку под грудью", "Плечо на пол, взгляд под руку"], "y_bound": ["Сядьте, подошвы вместе", "Колени мягко опускаются в стороны", "Спина прямая, дышите в бёдра"], "y_suptwist": ["Лягте, руки в стороны", "Согните колени", "Колени в одну сторону, взгляд в другую"], "y_breath": ["Сядьте удобно, ладони на живот", "Вдох на 4 счёта: живот и рёбра расширяются", "Выдох на 6 счётов, медленно"], "y_sun": ["Руки вверх, вдох", "Наклон вперёд, выдох", "Планка", "Кобра", "Собака мордой вниз", "Вернитесь в стойку"], "y_eagle": ["Встаньте ровно", "Согните колени, обвейте ногу", "Скрестите руки, локти на уровне груди"], "y_sphinx": ["Лягте на живот", "Поднимите грудь", "Предплечья на полу, локти под плечами"], "y_hamstring": ["Лягте на спину, ремень на стопе", "Поднимайте ногу вверх", "Нога вытянута, колено прямое"]};
for (const [k, v] of Object.entries(CAPS)) POSES[k].c = v;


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
// у большинства поз два крайних кадра: добавляем средний, чтобы получилось 3 контрольных точки
for (const P of Object.values(POSES)) if (P.f.length === 2 && P.c && P.c.length === 3) P.f = [P.f[0], mix(P.f[0], P.f[1], .5), P.f[1]];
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
  return FIT[id] = { cx: cx / P.f.length, s: Math.min(1.7, 196 / maxW, 134 / maxH) };
}

const W = 220, H = 170, GROUND = 150;
const path = (p) => 'M' + p.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L');

const HOLD = 2.0, TW = 0.4;
// слайдшоу: каждая контрольная точка держится HOLD секунд, между ними короткий плавный переход
function frameAt(id, tsec) {
  const f = POSES[id].f, n = f.length, per = HOLD + TW, u = tsec % (per * n), i = Math.floor(u / per), v = u - i * per;
  const fr = v < HOLD ? f[i] : mix(f[i], f[(i + 1) % n], ease((v - HOLD) / TW));
  return { fr, i: v < HOLD ? i : (i + 1) % n };
}

const SUPINE = new Set(['y_bridge', 'y_legswall', 'y_savasana', 'y_happybaby', 'y_suptwist', 'y_hamstring']);
const f1 = (n) => n.toFixed(1);
// ограниченная «кость»: усечённый конус с круглыми концами
function bone(p, q, w0, w1, cls, extra = '') {
  const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  const a = [p[0] + nx * w0 / 2, p[1] + ny * w0 / 2], b = [p[0] - nx * w0 / 2, p[1] - ny * w0 / 2];
  const c = [q[0] - nx * w1 / 2, q[1] - ny * w1 / 2], d = [q[0] + nx * w1 / 2, q[1] + ny * w1 / 2];
  return `<path d="M${f1(a[0])} ${f1(a[1])}L${f1(d[0])} ${f1(d[1])}L${f1(c[0])} ${f1(c[1])}L${f1(b[0])} ${f1(b[1])}Z" class="${cls}" ${extra}/><circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(w0 / 2)}" class="${cls}" ${extra}/><circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="${f1(w1 / 2)}" class="${cls}" ${extra}/>`;
}
// контур по опорным точкам с переменной шириной (торс, талия)
function shape(pts, ws, cls) {
  const L = [], R = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    L.push([p[0] + nx * ws[i], p[1] + ny * ws[i]]); R.push([p[0] - nx * ws[i], p[1] - ny * ws[i]]);
  });
  const all = [...L, ...R.reverse()];
  return `<path d="M${all.map(q => f1(q[0]) + ' ' + f1(q[1])).join('L')}Z" class="${cls}" stroke-linejoin="round"/>`;
}
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function figInner(id, tsec = 1.6) {
  const P = POSES[id]; if (!P) return '';
  let { fr } = frameAt(id, tsec);
  const br = Math.sin(tsec * 1.7); // лёгкое «дыхание»
  fr = { ...fr, s: [fr.s[0], fr.s[1] + br * 1.2] };
  const m = fk(fr, P.front, P.top), ft = fit(id), sc = ft.s;
  let low = -1e9; for (const p of pts(m)) low = Math.max(low, p[1]);
  low += 3;
  const tr = (p) => [W / 2 + (p[0] - ft.cx) * sc, GROUND + (p[1] - low) * sc];
  const T = (a) => a.map(tr);
  const spine = T(m.spine), head = tr(m.head), an = T(m.an), af = T(m.af), ln = T(m.ln), lf = T(m.lf);
  const k = sc, hip = spine[0], mid = spine[1], neck = spine[2];
  const wall = P.wall ? `<rect x="${f1(hip[0] - 16)}" y="12" width="6" height="${GROUND - 9}" rx="3" class="yf-wall"/>` : '';
  const ring = P.ring ? `<circle cx="${f1((mid[0] + neck[0]) / 2)}" cy="${f1((mid[1] + neck[1]) / 2)}" r="${f1(18 + (br + 1) * 8)}" class="yf-ring" opacity="${(0.6 - (br + 1) * 0.25).toFixed(2)}"/>` : '';
  const r = 7.8 * k, rot = 180 - fr.h, flip = SUPINE.has(id) ? -1 : 1;
  const sh = lerp2(mid, neck, .8);
  const face = `<g transform="translate(${f1(head[0])} ${f1(head[1])}) rotate(${rot.toFixed(1)}) scale(${flip} 1)">
      <path d="M${f1(-r * .5)} ${f1(-r * .95)}C${f1(-r * 2.1)} ${f1(-r * 1.2)} ${f1(-r * 2.6)} ${f1(r * .6)} ${f1(-r * 1.7)} ${f1(r * 1.9)}C${f1(-r * 1.6)} ${f1(r * 1.1)} ${f1(-r * 1.1)} ${f1(r * .2)} ${f1(-r * .6)} ${f1(-r * .3)}Z" class="yf-hair"/>
      <circle cx="${f1(-r * .12)}" cy="${f1(-r * .06)}" r="${f1(r * 1.1)}" class="yf-hair"/>
      <circle cx="${f1(-r * .3)}" cy="${f1(-r * 1.28)}" r="${f1(r * .5)}" class="yf-hair"/>
      <ellipse cx="${f1(r * .04)}" cy="${f1(r * .06)}" rx="${f1(r * .92)}" ry="${f1(r)}" class="yf-skin"/>
      <path d="M${f1(-r * 1.0)} ${f1(-r * .05)}C${f1(-r * 1.0)} ${f1(-r * 1.1)} ${f1(r * .7)} ${f1(-r * 1.15)} ${f1(r * .98)} ${f1(-r * .5)}C${f1(r * .6)} ${f1(-r * .7)} ${f1(r * .1)} ${f1(-r * .35)} ${f1(-r * .5)} ${f1(-r * .12)}Z" class="yf-hair"/>
      <path d="M${f1(r * .2)} ${f1(r * .0)}q${f1(r * .22)} ${f1(-r * .26)} ${f1(r * .44)} 0" class="yf-face" stroke-width="${f1(1.2 * k)}"/>
      <path d="M${f1(r * .3)} ${f1(r * .5)}q${f1(r * .18)} ${f1(r * .18)} ${f1(r * .36)} 0" class="yf-face" stroke-width="${f1(1 * k)}"/>
      <circle cx="${f1(r * .5)}" cy="${f1(r * .3)}" r="${f1(r * .2)}" class="yf-blush"/></g>`;
  const arm = (a, d) => `${bone(a[0], a[1], 5.4 * k, 4.4 * k, 'yf-skin', d)}${bone(a[1], a[2], 4.4 * k, 3.6 * k, 'yf-skin', d)}<ellipse cx="${f1(a[2][0])}" cy="${f1(a[2][1])}" rx="${f1(3.3 * k)}" ry="${f1(3.6 * k)}" class="yf-skin"/>`;
  const leg = (l) => `${bone(l[0], l[1], 10 * k, 7.6 * k, 'yf-pants')}${bone(l[1], l[2], 7.6 * k, 5.4 * k, 'yf-pants')}${bone(l[2], l[3], 4.6 * k, 3.4 * k, 'yf-skin')}`;
  const torso = [hip, mid, sh, neck];
  return `<rect x="10" y="${GROUND + 3}" width="${W - 20}" height="6" rx="3" class="yf-mat"/>${wall}${ring}
    <g class="yf-far">${arm(af, '')}${leg(lf)}</g>
    ${shape(torso, [6.8 * k, 5 * k, 6.4 * k, 2.6 * k], 'yf-skin')}
    ${shape([lerp2(mid, sh, .0), sh, neck], [5.6 * k, 6.7 * k, 3.4 * k], 'yf-top')}
    ${shape([hip, lerp2(hip, mid, .55)], [7.9 * k, 6.1 * k], 'yf-pants')}
    ${leg(ln)}
    ${bone(neck, head, 3.6 * k, 3.4 * k, 'yf-skin')}${face}
    ${arm(an, '')}<circle cx="${f1(sh[0])}" cy="${f1(sh[1])}" r="${f1(4.2 * k)}" class="yf-top-f"/>`;
}

// html фигурки: картинка + подпись шага + точки-индикаторы; шаги переключает общий цикл
const dots = (n, i) => Array.from({ length: n }, (_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
const capHtml = (id, i) => { const P = POSES[id]; return `<span class="yf-step">${i + 1}/${P.f.length}</span><span class="yf-txt">${P.c ? P.c[i] : ''}</span><span class="yf-dots">${dots(P.f.length, i)}</span>`; };
export function fig(id, cls = '') {
  if (!hasFig(id)) return '';
  const src = new URL('./yoga-art/' + id + '.webp', import.meta.url).href;
  const phase = POSES[id].f.length - 1;
  return `<div class="yfw ${cls}">
    <img class="yf-art" src="${src}" width="480" height="360" alt="" loading="lazy" decoding="async">
    <details class="yf-motion"><summary>Показать движение</summary>
      <figure class="yf-demo"><svg class="yf" data-fig="${id}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Движение в позе">${figInner(id, phase * (HOLD + TW) + .2)}</svg><figcaption class="yf-cap" data-cap="${phase}">${capHtml(id, phase)}</figcaption></figure>
    </details>
  </div>`;
}

let raf = 0, last = 0;
const T0 = performance.now();
function tick(now) {
  raf = requestAnimationFrame(tick);
  if (now - last < 33) return;
  last = now;
  const t = (now - T0) / 1000;
  document.querySelectorAll('svg.yf[data-fig]').forEach(el => {
    if (!el.closest('details[open]') || !el.getBoundingClientRect().width) {
      delete el.dataset.startedAt;
      return;
    }
    if (!el.dataset.startedAt) el.dataset.startedAt = String(t);
    const elapsed = t - Number(el.dataset.startedAt), id = el.dataset.fig;
    el.innerHTML = figInner(id, elapsed);
    const cap = el.nextElementSibling, i = frameAt(id, elapsed).i;
    if (cap && cap.dataset.cap !== String(i)) { cap.dataset.cap = String(i); cap.innerHTML = capHtml(id, i); }
  });
}
if (typeof window !== 'undefined') {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sync = () => {
    if (media.matches) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    } else if (!raf) raf = requestAnimationFrame(tick);
  };
  media.addEventListener('change', sync);
  sync();
}
export const FIG_IDS = Object.keys(POSES);
export { figInner as _inner };
