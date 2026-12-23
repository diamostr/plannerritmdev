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
function stableIndex(value) {
  let n = 0; for (const ch of String(value || '')) n = (Math.imul(n, 31) + ch.charCodeAt(0)) >>> 0;
  return n % FLOWERS.length;
}
export function plantSvg(key, done, fresh = false) {
  const i = stableIndex(key), color = FLOWERS[i], petals = i % 2 === 0 ? 6 : 5;
  return `<svg class="an-plant ${done ? 'an-bloom' : 'an-sprout'}${fresh && done ? ' an-fresh' : ''}" viewBox="0 0 64 100" aria-hidden="true" focusable="false">
    <path d="M32 96 Q29 65 33 33" fill="none" stroke="#78aa8e" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M32 79 Q8 81 9 62 Q25 58 32 79 M31 65 Q55 67 55 46 Q37 47 31 65" fill="#87b59a"/>
    <g class="an-flower">${Array.from({length:petals}, (_, n) => `<ellipse cx="33" cy="20" rx="8" ry="13" fill="${color}" transform="rotate(${n * 360/petals} 33 32)"/>`).join('')}<circle cx="33" cy="32" r="7" fill="#f7df9d"/><circle cx="31" cy="30" r="2" fill="#fff2c7" opacity=".6"/></g>
    <path class="an-bud" d="M33 42 Q18 30 33 20 Q48 30 33 42" fill="#8eb79b"/>
  </svg>`;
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
