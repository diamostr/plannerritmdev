// Original illustrations: the kitten of the «Хэлоу, Ника!» theme, mood faces, a glass of water.
export const isKawaii = () => document.documentElement.classList.contains('kawaii');

const INK = '#5A2D42';

function eyes(mood) {
  switch (mood) {
    case 'calm': return `
      <path d="M33 60 Q38 55 43 60" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><path d="M57 60 Q62 55 67 60" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M44 67 Q50 74 56 67 Z" fill="${INK}"/><path d="M46.5 69.5 Q50 72.5 53.5 69.5" fill="#FF8FB1"/>`;
    case 'meh': return `
      <ellipse cx="38" cy="60" rx="3.2" ry="3.6" fill="${INK}"/><ellipse cx="62" cy="60" rx="3.2" ry="3.6" fill="${INK}"/>
      <circle cx="39.2" cy="58.8" r="1.1" fill="#fff"/><circle cx="63.2" cy="58.8" r="1.1" fill="#fff"/>
      <path d="M45 70 L55 70" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'sad': return `
      <ellipse cx="38" cy="60" rx="3.2" ry="3.6" fill="${INK}"/><ellipse cx="62" cy="60" rx="3.2" ry="3.6" fill="${INK}"/>
      <circle cx="39.2" cy="58.8" r="1.1" fill="#fff"/><circle cx="63.2" cy="58.8" r="1.1" fill="#fff"/>
      <path d="M31 52 L42 49" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/><path d="M69 52 L58 49" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M44 72 Q50 67 56 72" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M66 64 q-3 6 0 8 q3 -2 0 -8z" fill="#7EC8F2"/>`;
    case 'cry': return `
      <path d="M33 59 Q38 55 43 59" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><path d="M57 59 Q62 55 67 59" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M30 51 L42 47" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/><path d="M70 51 L58 47" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M36 61 q-2 10 1 16" fill="none" stroke="#7EC8F2" stroke-width="3.5" stroke-linecap="round"/><path d="M64 61 q2 10 -1 16" fill="none" stroke="#7EC8F2" stroke-width="3.5" stroke-linecap="round"/>
      <ellipse cx="50" cy="72" rx="5" ry="4" fill="${INK}"/><ellipse cx="50" cy="73.5" rx="3" ry="1.6" fill="#FF8FB1"/>`;
    case 'angry': return `
      <path d="M31 50 L43 55" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/><path d="M69 50 L57 55" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
      <ellipse cx="38" cy="61" rx="3.2" ry="3" fill="${INK}"/><ellipse cx="62" cy="61" rx="3.2" ry="3" fill="${INK}"/>
      <path d="M43 73 Q50 68 57 73" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
      <g transform="translate(73 38)" stroke="#E5484D" stroke-width="2.6" stroke-linecap="round"><path d="M-5 -2 q4 2 3 6"/><path d="M5 -2 q-4 2 -3 6"/><path d="M-5 9 q4 -2 3 -6"/><path d="M5 9 q-4 -2 -3 -6"/></g>`;
    default: return `
      <ellipse cx="38" cy="60" rx="3.2" ry="3.8" fill="${INK}"/><ellipse cx="62" cy="60" rx="3.2" ry="3.8" fill="${INK}"/>
      <circle cx="39.3" cy="58.6" r="1.2" fill="#fff"/><circle cx="63.3" cy="58.6" r="1.2" fill="#fff"/>
      <path d="M44.5 67 q2.75 3.5 5.5 0 q2.75 3.5 5.5 0" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
}
const cheeks = (mood) => `<ellipse cx="29" cy="68" rx="6" ry="3.6" fill="${mood === 'angry' ? '#FF7A8A' : '#FFB3C9'}" opacity=".85"/><ellipse cx="71" cy="68" rx="6" ry="3.6" fill="${mood === 'angry' ? '#FF7A8A' : '#FFB3C9'}" opacity=".85"/>`;

// "Ника" theme mascot: an original cream tabby kitten (own design)
export function kitty(mood = 'happy', size = 64, extra = '') {
  const W = '#FFF6EC';
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" class="shrink-0 ${extra}" aria-hidden="true">
    <g stroke="${INK}" stroke-width="2.6" stroke-linejoin="round">
      <path d="M17 54 L21 15 Q23 10 28 13 L47 34 Z" fill="${W}"/>
      <path d="M83 54 L79 15 Q77 10 72 13 L53 34 Z" fill="${W}"/>
    </g>
    <path d="M23 45 L25 22 L39 35 Z" fill="#FFB3C9"/><path d="M77 45 L75 22 L61 35 Z" fill="#FFB3C9"/>
    <ellipse cx="50" cy="61" rx="36" ry="29" fill="${W}" stroke="${INK}" stroke-width="2.6"/>
    <g stroke="#F2A97E" stroke-width="3.2" stroke-linecap="round"><path d="M43 35 L44.5 42"/><path d="M50 33.5 L50 41.5"/><path d="M57 35 L55.5 42"/></g>
    <g stroke="${INK}" stroke-width="1.7" stroke-linecap="round"><path d="M22 63 L7 59"/><path d="M22 67.5 L6 68"/><path d="M23 72 L9 77"/><path d="M78 63 L93 59"/><path d="M78 67.5 L94 68"/><path d="M77 72 L91 77"/></g>
    ${cheeks(mood)}${eyes(mood)}
    <path d="M47.2 62.6 Q50 61.6 52.8 62.6 L50 65.6 Z" fill="#FF7FA5" stroke="#E2557F" stroke-width="1" stroke-linejoin="round"/>
  </svg>`;
}
export const bunny = kitty; // old name kept for callers

// round face for the light/dark themes
export function blob(mood = 'happy', size = 28, extra = '') {
  const fill = { happy: '#D9F9DD', sad: '#E7F2FF', cry: '#DCE6F7', angry: '#FFDCD2' }[mood] || '#D9F9DD';
  return `<svg width="${size}" height="${size}" viewBox="14 24 72 72" class="shrink-0 ${extra}" aria-hidden="true">
    <circle cx="50" cy="62" r="33" fill="${fill}" stroke="${INK}" stroke-width="2.6"/>${cheeks(mood)}${eyes(mood)}</svg>`;
}

export const face = (mood, size, extra) => isKawaii() ? kitty(mood, size, extra) : blob(mood, size, extra);

// mood picker faces (1..5) in the pink theme
export function moodFace(v, size = 30) {
  const m = { 5: 'calm', 4: 'happy', 3: 'meh', 2: 'sad', 1: 'cry' }[v] || 'happy';
  return bunny(m, size);
}

// how a habit "feels" about being skipped
export function missMood(days) { return days >= 7 ? 'angry' : days >= 3 ? 'cry' : days >= 1 ? 'sad' : 'happy'; }
export function missText(name, days) {
  if (days >= 7) return `«${name}» — уже ${days} дн. без тебя. Я сержусь!`;
  if (days >= 3) return `«${name}» — ${days} дня без тебя. Мне очень грустно…`;
  if (days >= 1) return `Вчера не было «${name}». Немножко грустно`;
  return '';
}

export function glass(size = 220) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 200 200" aria-hidden="true">
    <defs><linearGradient id="gw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE6FF"/><stop offset="1" stop-color="#7CC4F5"/></linearGradient>
      <clipPath id="gc"><path d="M52 38 L148 38 L136 176 Q135 184 126 184 L74 184 Q65 184 64 176 Z"/></clipPath></defs>
    <ellipse cx="100" cy="188" rx="58" ry="7" fill="#000" opacity=".06"/>
    <g clip-path="url(#gc)">
      <rect x="40" y="30" width="120" height="160" fill="#F4FBFF"/>
      <path d="M40 82 Q70 72 100 82 T160 82 L160 200 L40 200Z" fill="url(#gw)"><animate attributeName="d" dur="3s" repeatCount="indefinite" values="M40 82 Q70 72 100 82 T160 82 L160 200 L40 200Z;M40 82 Q70 92 100 82 T160 82 L160 200 L40 200Z;M40 82 Q70 72 100 82 T160 82 L160 200 L40 200Z"/></path>
      <circle cx="82" cy="150" r="5" fill="#fff" opacity=".7"><animate attributeName="cy" from="170" to="90" dur="2.6s" repeatCount="indefinite"/></circle>
      <circle cx="112" cy="130" r="3.5" fill="#fff" opacity=".7"><animate attributeName="cy" from="175" to="95" dur="3.4s" repeatCount="indefinite"/></circle>
      <circle cx="98" cy="160" r="2.5" fill="#fff" opacity=".8"><animate attributeName="cy" from="178" to="92" dur="2.1s" repeatCount="indefinite"/></circle>
      <path d="M66 46 L60 170" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".7"/>
    </g>
    <path d="M52 38 L148 38 L136 176 Q135 184 126 184 L74 184 Q65 184 64 176 Z" fill="none" stroke="#5A6B7A" stroke-width="4" stroke-linejoin="round"/>
    <ellipse cx="100" cy="38" rx="48" ry="6" fill="none" stroke="#5A6B7A" stroke-width="4"/>
    <g transform="translate(100 128)"><ellipse cx="-14" cy="0" rx="3" ry="3.6" fill="#2F4A5E"/><ellipse cx="14" cy="0" rx="3" ry="3.6" fill="#2F4A5E"/><path d="M-5 8 q5 5 10 0" fill="none" stroke="#2F4A5E" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="-22" cy="7" rx="5" ry="3" fill="#FF9EBB" opacity=".7"/><ellipse cx="22" cy="7" rx="5" ry="3" fill="#FF9EBB" opacity=".7"/></g>
    <path d="M160 52 q-8 12 0 18 q8 -6 0 -18z" fill="#7CC4F5"><animateTransform attributeName="transform" type="translate" values="0 0;0 6;0 0" dur="1.6s" repeatCount="indefinite"/></path>
  </svg>`;
}
