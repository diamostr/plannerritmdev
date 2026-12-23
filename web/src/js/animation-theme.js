// Animation is deliberately independent of the existing themes and of the database.
export const ANIMATION_PHASES = [
  { id: 'morning', label: 'Утро', greeting: 'Доброе утро', icon: 'wb_twilight' },
  { id: 'day', label: 'День', greeting: 'Добрый день', icon: 'wb_sunny' },
  { id: 'evening', label: 'Вечер', greeting: 'Добрый вечер', icon: 'nights_stay' },
  { id: 'night', label: 'Ночь', greeting: 'Доброй ночи', icon: 'dark_mode' },
];
export function animationPhase(hour = new Date().getHours(), mode = 'auto') {
  if (ANIMATION_PHASES.some(p => p.id === mode)) return mode;
  return hour >= 5 && hour < 10 ? 'morning' : hour >= 10 && hour < 17 ? 'day' : hour >= 17 && hour < 21 ? 'evening' : 'night';
}
export function applyAnimationPhase(root, theme, mode, hour = new Date().getHours()) {
  if (theme !== 'animation') { root.removeAttribute('data-animation-phase'); return false; }
  const phase = animationPhase(hour, mode), changed = root.dataset.animationPhase !== phase;
  root.dataset.animationPhase = phase;
  return changed;
}
const FLOWERS = ['#f2c981','#c9b8ee','#e7a6ba','#a9d9e1','#d1df9a','#edb0a3','#b6cde9','#f0dfa5'];
const TREES = [
  ['#4d8764','#78ad77','#c5db92'], ['#427b78','#79b6a0','#cce5b5'],
  ['#597e59','#92b675','#dcdfa4'], ['#55766a','#72a38d','#d0e7b3'],
  ['#687759','#9bad71','#e3dca1'], ['#3b7b6e','#73af94','#c2db9c']
];
function stableHash(value) {
  let n = 2166136261;
  for (const ch of String(value ?? '')) n = Math.imul(n ^ ch.codePointAt(0), 16777619) >>> 0;
  return n;
}
const STAGES = 21;
export const HABIT_TREE_DAYS = STAGES;

// One fully completed local calendar day advances the tree by one stage.
// The journal is the source of truth: edits/undo automatically adjust the tree,
// and days missed do not destroy past growth. Partial days and future dates do not count.
export function habitGrowthStage(h, dateKey) {
  const target = Math.max(1, Number(h?.target) || 1);
  return Math.min(STAGES, Object.entries(h?.log || {}).filter(([date, value]) =>
    /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= dateKey && Number(value) >= target
  ).length);
}
export function treeStageLabel(stage) {
  return stage <= 0 ? 'Семя посажено' : stage >= STAGES ? 'Дерево выросло' : stage < 5 ? 'Росток' : stage < 11 ? 'Саженец' : 'Молодое дерево';
}

// A single deterministic vector renderer generates every stage without downloading
// 21 separate images. The trunk, branches and layered foliage grow independently.
export function habitTreeSvg(key, stage, fresh = false) {
  const day = Math.max(0, Math.min(STAGES, Math.floor(Number(stage) || 0)));
  const hash = stableHash(key), [dark, light, accent] = TREES[hash % TREES.length];
  const sway = (hash % 5) - 2;
  const n = x => Math.round(x * 10) / 10;
  const base = '<ellipse cx="50" cy="108" rx="32" ry="5" fill="#263d30" opacity=".19"/><ellipse cx="50" cy="106" rx="24" ry="5" fill="#8a6550"/><path d="M28 105 Q50 99 72 105" fill="none" stroke="#c0996b" stroke-width="1.2" opacity=".8"/>';
  const seed = '<ellipse cx="50" cy="102" rx="5" ry="3" transform="rotate(-18 50 102)" fill="#e6bd83" stroke="#906348" stroke-width=".8"/><path d="M48 101q3-2 5 0" stroke="#f8dba6" fill="none" stroke-linecap="round"/>';
  if (!day) return `<svg class="an-tree an-seed" data-tree-stage="0" viewBox="0 0 100 116" aria-hidden="true" focusable="false">${base}${seed}</svg>`;
  const h = 7 + 68 * Math.pow(day / STAGES, .9), tip = 104-h, x = 50+sway*(day/STAGES);
  const trunk = day <= 3 ? '#719b66' : '#977252', width = 1.7+day*.31;
  const branches = [];
  // The first leaves appear close to the soil, progressively higher shoots are added.
  const pairCount = Math.min(5, Math.ceil(day/3));
  for (let i=0;i<pairCount;i++) {
    const u=(day>=7?.28+.6*(i+1)/(pairCount+1):(i+1)/(pairCount+1)), y=103-h*u, side=i%2===0?-1:1;
    const reach=(4+day*.72)*(1-u*.42), bx=50+reach*side, by=y-(3+day*.22);
    branches.push(`<path d="M50 ${n(y)} Q${n(50+reach*.36*side)} ${n(y-3)} ${n(bx)} ${n(by)}" stroke="${trunk}" stroke-width="${n(Math.max(1,width*.37))}" stroke-linecap="round" fill="none"/>`);
    const leafSize=3+day*.23;
    if(day>=8) {
      const r=2.2+(day-7)*.42;
      branches.push(`<circle cx="${n(bx)}" cy="${n(by)}" r="${n(r)}" fill="${dark}"/><circle cx="${n(bx+side*r*.5)}" cy="${n(by-r*.35)}" r="${n(r*.8)}" fill="${light}"/>`);
    }
    branches.push(`<ellipse cx="${n(bx)}" cy="${n(by)}" rx="${n(leafSize*1.4)}" ry="${n(leafSize*.65)}" transform="rotate(${side*31} ${n(bx)} ${n(by)})" fill="${light}"/><ellipse cx="${n(bx+side*2)}" cy="${n(by-1.2)}" rx="${n(leafSize*.55)}" ry="${n(leafSize*.28)}" fill="${accent}" opacity=".8"/>`);
  }
  const canopy = [];
  if (day > 4) {
    const radius=3+(day-4)*1.22, count=Math.min(9, 1+Math.floor((day-4)/2)), cy=tip+radius*.65;
    // Irregular silhouette and overlapping flat shapes suggest a leafy crown.
    for (let i=0;i<count;i++) {
      const a=[-1.6,-2.35,-.85,-3,.02,-1.25,-1.95,-2.75,-.3][i];
      const r=radius*(.56+(i%3)*.07), cx=x+Math.cos(a)*radius*.92, yy=cy+Math.sin(a)*radius*.82;
      canopy.push(`<circle cx="${n(cx)}" cy="${n(yy)}" r="${n(r)}" fill="${i%2?light:dark}"/>`);
    }
    canopy.push(`<ellipse cx="${n(x-radius*.24)}" cy="${n(cy-radius*.58)}" rx="${n(radius*.72)}" ry="${n(radius*.54)}" fill="${light}"/>`);
    if(day>=9) {
      for(let i=0;i<day-8;i++) {
        const a=(i*2.399963 + (hash%31))%6.283185, r=radius*(.28+.55*((i*7%13)/13));
        canopy.push(`<ellipse cx="${n(x+Math.cos(a)*r)}" cy="${n(cy-radius*.5+Math.sin(a)*r*.65)}" rx="${n(1.2+day*.06)}" ry="${n(.7+day*.04)}" fill="${accent}" opacity=".65"/>`);
      }
    }
    if(day===STAGES) canopy.push('<path d="M83 32v8m-4-4h8 M15 55v5m-2.5-2.5h5" stroke="#f4dfa1" stroke-width="1.4" stroke-linecap="round" opacity=".9"/>');
  } else {
    canopy.push(`<path d="M${n(x)} ${n(tip+3)}q-13 0 -10 -8q8-2 10 8m0 0q10-10 16-3q-5 7-16 3" fill="${light}"/>`);
  }
  return `<svg class="an-tree${fresh ? ' an-tree-fresh' : ''}${day===STAGES?' an-tree-grown':''}" data-tree-stage="${day}" viewBox="0 0 100 116" aria-hidden="true" focusable="false">${base}<g class="an-tree-crown"><path d="M50 104Q${n(49+sway*.6)} ${n(103-h*.6)} ${n(x)} ${n(tip)}" stroke="${trunk}" stroke-width="${n(width)}" stroke-linecap="round" fill="none"/>${branches.join('')}${canopy.join('')}</g></svg>`;
}

// A task receives a stable pseudo-random species/color from its persistent ID.
// Returning a task to the list removes its flower; recompleting it restores the
// very same flower. Nothing extra needs to be persisted.
export function taskFlowerSvg(key, fresh = false) {
  const hash=stableHash(key), i=hash%FLOWERS.length, color=FLOWERS[i], species=(hash>>>8)%5;
  const petals = species===0 ? 6 : species===1 ? 5 : species===2 ? 8 : 4;
  const bloom = species===3
    ? `<path d="M14 21Q13 41 33 45Q53 41 52 21L44 30 33 17 22 30Z" fill="${color}"/><path d="M24 26v8q0 8 9 11" fill="none" stroke="#fff6df" stroke-width="1" opacity=".5"/>`
    : `${Array.from({length:petals}, (_, n) => `<ellipse cx="33" cy="${species===4?21:18}" rx="${species===2?5.7:8}" ry="${species===4?13.5:12}" fill="${color}" transform="rotate(${n * 360/petals + species*4} 33 32)"/>`).join('')}<circle cx="33" cy="32" r="${species===2?8:6.5}" fill="#f7df9d"/><circle cx="31" cy="30" r="2" fill="#fff2c7" opacity=".6"/>`;
  return `<svg class="an-plant an-bloom an-task-bloom${fresh?' an-fresh':''}" data-flower-species="${species}" viewBox="0 0 64 100" aria-hidden="true" focusable="false"><path d="M32 96 Q29 65 33 33" fill="none" stroke="#78aa8e" stroke-width="3.5" stroke-linecap="round"/><path d="M32 79 Q8 81 9 62 Q25 58 32 79 M31 65 Q55 67 55 46 Q37 47 31 65" fill="#87b59a"/><g class="an-flower">${bloom}</g></svg>`;
}
export function landscapeSvg() {
  return `<svg class="an-scene" viewBox="0 0 1200 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="an-sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--an-sky-top)"/><stop offset=".62" stop-color="var(--an-sky-mid)"/><stop offset="1" stop-color="var(--an-sky-low)"/></linearGradient>
    <linearGradient id="an-lake" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--an-water-top)"/><stop offset="1" stop-color="var(--an-water-bottom)"/></linearGradient>
    <radialGradient id="an-glow"><stop stop-color="var(--an-orb)" stop-opacity=".4"/><stop offset="1" stop-color="var(--an-orb)" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1200" height="250" fill="url(#an-sky)"/>
  <g class="an-stars" fill="#fff0cb">${[[474,38],[518,81],[652,42],[735,23],[1004,27],[1068,79],[1136,43],[594,61],[820,38],[951,66],[1095,100]].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i%3===0?1.9:1.2}"/>`).join('')}<path d="M764 71v11m-5-5h10m210-27v9m-4.5-4.5h9" stroke="#fff0cb" stroke-width="1.2" fill="none"/></g>
  <g class="an-clouds" fill="#fff5ed" opacity=".62"><path class="an-cloud" d="M470 63q13-13 27-4q13-12 29 0q13-1 24 6h-82z"/><path class="an-cloud" d="M1000 44q16-13 34-1q13-9 25 0h18v7h-80z"/></g>
  <g class="an-orb"><circle cx="865" cy="85" r="90" fill="url(#an-glow)"/><circle cx="865" cy="85" r="29" fill="var(--an-orb)"/><g class="an-craters" fill="#ddd2c5"><ellipse cx="856" cy="78" rx="7" ry="4"/><circle cx="873" cy="93" r="4"/></g></g>
  <path d="M0 139Q97 107 220 133T476 118T691 143T934 118T1200 121V250H0Z" fill="var(--an-hill)"/>
  <path d="M0 151Q82 127 210 149T449 146T635 140T889 147T1200 137V250H0Z" fill="url(#an-lake)"/>
  <g class="an-ripples" stroke="var(--an-orb)" stroke-linecap="round" opacity=".48"><path d="M842 156h50m-63 8h84m-73 8h67m-102 10h120m-91 8h53" fill="none"/></g>
  <path d="M0 203Q176 177 328 195T603 196T831 180T1200 187V250H0Z" fill="var(--an-field)"/>
  <path d="M0 222Q240 193 480 219T855 209T1200 214V250H0Z" fill="var(--an-ground)"/>
  <g fill="var(--an-trees)"><path d="M1040 178l17-40 17 40zM1090 181l12-31 12 31zM1118 180l18-46 18 46z"/></g>
  <g transform="translate(972,141)"><rect y="12" width="35" height="29" rx="2" fill="var(--an-house)"/><path d="M-5 14L17 -3 40 14Z" fill="var(--an-roof)"/><rect x="7" y="22" width="9" height="11" fill="var(--an-window)"/><rect x="22" y="22" width="7" height="10" fill="var(--an-window)"/></g>
  </svg>`;
}
