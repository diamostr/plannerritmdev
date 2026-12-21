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
    F({ s: [52, 52], h: 30, ...both([39, 39]), ...legs([-28, -28, 62]) })] },
  y_child: { f: [
    F({ s: [180, 180], ...both([0, 0]), ...legs([0, -90, -90]) }),
    F({ s: [100, 85], h: 70, ...both([81, 80]), ...legs([68, -92, -90]) })] },
  y_warrior1: { f: [F({}),
    F({ s: [180, 180], h: 175, ...both([180, 180]), ln: [66, 0, 90], lf: [-52, -52, 70] })] },
  y_warrior2: { front: 1, f: [F({ ln: [0, 0, 90], lf: [0, 0, 90] }),
    F({ s: [180, 180], an: [90, 90], af: [-90, -90], ln: [58, 0, 90], lf: [-41, -41, -90] })] },
  y_triangle: { front: 1, f: [
    F({ an: [90, 90], af: [-90, -90], ln: [38, 38, 90], lf: [-38, -38, -90] }),
    F({ s: [112, 110], h: 120, an: [172, 180], af: [0, 6], ln: [38, 38, 90], lf: [-38, -38, -90] })] },
  y_cobra: { f: [
    F({ s: [92, 90], h: 90, an: [-70, 30], af: [-70, 30], ...legs([-90, -90, -90]) }),
    F({ s: [112, 150], h: 160, an: [-52, 38], af: [-52, 38], ...legs([-90, -90, -90]) })] },
  y_locust: { f: [
    F({ s: [90, 90], h: 90, ...both([-90, -90]), ...legs([-90, -90, -90]) }),
    F({ s: [96, 118], h: 130, ...both([-104, -104]), ...legs([-103, -103, -103]) })] },
  y_bridge: { f: [
    F({ s: [90, 90], h: 90, ...both([-92, -92]), ...legs([-122, 4, 90]) }),
    F({ s: [65, 25], h: 90, ...both([-76, -74]), ...legs([-72, 8, 90]) })] },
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
    F({ s: [180, 180], an: [155, 191], af: [-155, -191], ln: [0, 0, 90], lf: [-70, 136, 90] })] },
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
    F({ s: [112, 150], h: 160, an: [-52, 38], af: [-52, 38], ...legs([-90, -90, -90]) }),
    F({ s: [52, 52], h: 30, ...both([39, 39]), ...legs([-28, -28, 62]) }),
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
const FIT = new Map();
const W = 220, H = 170, GROUND = 149;

// Include the entire animated sweep, not just the keyframes. A single camera
// per pose prevents the view from jumping and leaves room for hair and hands.
function fit(id) {
  if (FIT.has(id)) return FIT.get(id);
  const P = POSES[id];
  let left = Infinity, right = -Infinity, height = 0;
  P.f.forEach((a, i) => {
    const b = P.f[(i + 1) % P.f.length];
    for (let step = 0; step <= 12; step++) {
      const fr = mix(a, b, step / 12);
      const points = pts(fk(fr, P.front, P.top));
      const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
      left = Math.min(left, ...xs);
      right = Math.max(right, ...xs);
      height = Math.max(height, Math.max(...ys) - Math.min(...ys));
    }
  });
  const camera = { cx: (left + right) / 2, s: Math.min(1.72, 177 / Math.max(1, right - left), 119 / Math.max(1, height)) };
  FIT.set(id, camera);
  return camera;
}

const HOLD = 2.0, TW = 0.4;
// слайдшоу: каждая контрольная точка держится HOLD секунд, между ними короткий плавный переход
function frameAt(id, tsec) {
  const f = POSES[id].f, n = f.length, per = HOLD + TW, u = tsec % (per * n), i = Math.floor(u / per), v = u - i * per;
  const fr = v < HOLD ? f[i] : mix(f[i], f[(i + 1) % n], ease((v - HOLD) / TW));
  return { fr, i: v < HOLD ? i : (i + 1) % n };
}

const SUPINE = new Set(['y_bridge', 'y_legswall', 'y_savasana', 'y_happybaby', 'y_suptwist', 'y_hamstring']);
const f1 = (n) => n.toFixed(1);
const xy = (p) => p.map(f1).join(' ');
const blend = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
const ellipse = (p, rx, ry, cls) => '<ellipse cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" rx="' + f1(rx) + '" ry="' + f1(ry) + '" class="' + cls + '"/>';
const drawn = (d, cls) => '<path d="' + d + '" class="' + cls + '"/>';

// One continuous tapered silhouette per limb: soften the outlines, without
// drawing separate discs at the joints or changing the underlying movement.
function silhouette(points, radii, cls) {
  const sides = [[], []];
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    if (Math.hypot(dx, dy) < .1 && i > 0) { dx = p[0] - a[0]; dy = p[1] - a[1]; }
    const len = Math.hypot(dx, dy) || 1, rx = -dy / len * radii[i], ry = dx / len * radii[i];
    sides[0].push([p[0] + rx, p[1] + ry]); sides[1].push([p[0] - rx, p[1] - ry]);
  });
  const curve = (arr) => {
    let d = '';
    for (let i = 1; i < arr.length - 1; i++) {
      d += 'Q' + xy(arr[i]) + ' ' + xy(blend(arr[i], arr[i + 1], .84));
    }
    return d + 'L' + xy(arr.at(-1));
  };
  return drawn('M' + xy(sides[0][0]) + curve(sides[0]) + 'L' + xy(sides[1].at(-1)) + curve(sides[1].reverse()) + 'Z', cls);
}
function sheet(ground, wall, hipX, shadowW) {
  return '<g aria-hidden="true">' +
    '<ellipse cx="110" cy="89" rx="56" ry="53" class="yf-halo"/>' +
    '<path d="M29 119h20m122-64h16m-8-8v16M48 49h8m-4-4v8" class="yf-glint"/>' +
    '<circle cx="166" cy="113" r="2" class="yf-glint-dot"/>' +
    (wall ? '<path d="M' + f1(hipX - 5) + ' 27V' + ground + '" class="yf-wall"/>' : '') +
    ellipse([110, ground + 5], 80, 5, 'yf-mat-shadow') +
    '<path d="M35 154L185 154L193 148H27Z" class="yf-mat"/>' +
    '<path d="M35 154h150" class="yf-mat-edge"/>' +
    ellipse([110, ground + .5], shadowW, 2.1, 'yf-contact') + '</g>';
}

export function figInner(id, tsec = 1.6) {
  const P = POSES[id]; if (!P) return '';
  const { fr } = frameAt(id, tsec);
  const m = fk(fr, P.front, P.top), ft = fit(id), k = ft.s;
  const points = pts(m), low = Math.max(...points.map(p => p[1]));
  const tr = (p) => [W / 2 + (p[0] - ft.cx) * k, GROUND - 2 + (p[1] - low) * k];
  const T = (a) => a.map(tr);
  const [hip, mid, neck] = T(m.spine), head = tr(m.head), an = T(m.an), af = T(m.af), ln = T(m.ln), lf = T(m.lf);
  const chest = blend(mid, neck, .73), waist = blend(hip, mid, .47);
  const width = (rs) => rs.map(r => r * k);
  const segment = (p, rs, cls) => silhouette(p, width(rs), cls);
  const arm = (a) => segment(a, [3.8,2.9,2.15], 'yf-skin') + ellipse(a[2],2.45*k,2.75*k,'yf-skin');
  const foot = (l) => segment(l.slice(2), [2.35,2.1], 'yf-skin') + ellipse(l[3],2.32*k,2.20*k,'yf-skin');
  const leg = (l) => foot(l) + segment(l.slice(0,3), [6.7,4.65,2.9], 'yf-pants');
  const side = SUPINE.has(id) ? -1 : 1;
  const ring = P.ring ? ellipse([chest[0],chest[1]+2],25 + 5 * Math.sin(tsec * 1.7),22 + 5 * Math.sin(tsec * 1.7),'yf-ring') : '';
  const face = '<g transform="translate(' + xy(head) + ') rotate(' + f1(180 - fr.h) + ') scale(' + (k * side).toFixed(3) + ' ' + k.toFixed(3) + ')">' +
    '<circle cx="-6.7" cy="-7.7" r="3.7" class="yf-hair"/>' +
    '<path d="M-5 7C-10 2-10-7-4-8.7C.7-11 7.4-7.6 8.2-2.3L7.6 5Z" class="yf-hair"/>' +
    '<path d="M-5.5-2.3C-2.8-3.5 2.4-4.4 4.8-6C7-4.4 7.5-1.4 7.4.1L8.7 1.7 7.1 2.8C6.4 6.8 3.7 8-1.2 7.3C-4.5 6.2-6.1 2.6-5.5-2.3Z" class="yf-skin"/>' +
    '<path d="M-5-5.7q4.5-4.1 9-1.9M3.1-.4q1.2-1 2.3 0M4.4 4.1q1.1.7 2 0" class="yf-face"/>' +
    '<circle cx="3.4" cy="2.2" r="1.15" class="yf-blush"/></g>';
  const shadowW = Math.min(76, Math.max(17, Math.abs(ln[3][0] - an[2][0]) * .54));
  return sheet(GROUND, P.wall, hip[0], shadowW) + ring +
    '<g class="yf-far">' + leg(lf) + arm(af) + '</g>' +
    segment([neck,head],[3.5,3.3],'yf-skin') +
    segment([hip,waist,chest,neck],[7.3,5.35,7.35,3.15],'yf-top') +
    leg(ln) + segment([hip,waist],[7.6,5.9],'yf-pants') + ellipse(hip,6.3*k,5.7*k,'yf-pants') + face + arm(an) +
    ellipse(an[0],3.65*k,3.35*k,'yf-top') +
    drawn('M' + xy(blend(hip,chest,.57)) + 'Q' + xy(blend(mid,chest,.75)) + ' ' + xy(blend(chest,neck,.35)),'yf-seam');
}

// html фигурки: картинка + подпись шага + точки-индикаторы; шаги переключает общий цикл
const dots = (n, i) => Array.from({ length: n }, (_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
const capHtml = (id, i) => { const P = POSES[id]; return `<span class="yf-step">${i + 1}/${P.f.length}</span><span class="yf-txt">${P.c ? P.c[i] : ''}</span><span class="yf-dots">${dots(P.f.length, i)}</span>`; };
export function fig(id, cls = '') {
  if (!POSES[id]) return '';
  const i = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? POSES[id].f.length - 1 : 0;
  return `<figure class="yfw ${cls}"><svg class="yf" data-fig="${id}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Поза">${figInner(id, i * (HOLD + TW) + .2)}</svg><figcaption class="yf-cap" data-cap="${i}">${capHtml(id, i)}</figcaption></figure>`;
}

let raf = 0, last = 0;
const T0 = performance.now();
function tick(now) {
  raf = requestAnimationFrame(tick);
  if (now - last < 33) return;
  last = now;
  const t = (now - T0) / 1000;
  document.querySelectorAll('svg.yf[data-fig]').forEach(el => {
    if (!el.getBoundingClientRect().width) return;
    const id = el.dataset.fig;
    el.innerHTML = figInner(id, t);
    const cap = el.nextElementSibling, i = frameAt(id, t).i;
    if (cap && cap.dataset.cap !== String(i)) { cap.dataset.cap = String(i); cap.innerHTML = capHtml(id, i); }
  });
}
if (typeof window !== 'undefined' && !raf) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sync = () => {
    if (motion.matches) { if (raf) cancelAnimationFrame(raf); raf = 0; }
    else if (!raf) raf = requestAnimationFrame(tick);
  };
  motion.addEventListener('change', sync);
  sync();
}
export const FIG_IDS = Object.keys(POSES);
export { figInner as _inner };
