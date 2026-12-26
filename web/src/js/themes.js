// Available themes: id = class on <html> (light has none)
export const THEMES = [
  { id: 'aurora', name: 'Жидкое стекло', icon: 'auto_awesome', sw: ['#070F1C', '#122A4A', '#7CC4FF', '#EAF4FF'] },
  { id: 'liquid', name: 'Стекло · светлое', icon: 'water_drop', sw: ['#EAF4FF', '#FFFFFF', '#2E8BEA', '#172C45'] },
  { id: 'light', name: 'Светлая', icon: 'light_mode', sw: ['#FAF8F5', '#7C9A82', '#E8B4A0', '#2B2B2E'] },
  { id: 'dark', name: 'Тёмная', icon: 'dark_mode', sw: ['#0A1020', '#101A30', '#4C8DFF', '#E6ECF8'] },
  { id: 'kawaii', name: 'Хэлоу, Ника!', icon: 'pets', sw: ['#FFF6F9', '#FFD3E1', '#E83E6C', '#6B2D42'] },
  { id: 'tiffany', name: 'Бирюза', icon: 'diamond', sw: ['#FFFFFF', '#E2F5F3', '#0ABAB5', '#0C1E1D'] },
  { id: 'animation', name: 'Animation', icon: 'local_florist', sw: ['#272e45', '#e9b6aa', '#8eb69d', '#c6b9e8'] },
  { id: 'spectrum', name: 'Спектр', icon: 'palette', sw: ['#edf3fb', '#ffffff', '#315bb5', '#1b263b'] },
  { id: 'atlas', name: 'Атлас', icon: 'explore', sw: ['#192946', '#F6EEDC', '#557FC4', '#DDA587'] },
  { id: 'oldmoney', name: 'Old Money', icon: 'local_library', sw: ['#F5F0E8', '#2F4A3A', '#B8955A', '#2B2620'] },
];
export const themeOf = (id) => THEMES.find(t => t.id === id) || THEMES[0];

// themes that use the dark palette (the `dark` class is added together with the theme class)
export const isDarkTheme = (id) => id === 'dark' || id === 'aurora' || id === 'animation';


// ---------- «Жидкое стекло»: палитра по одному оттенку ----------
export const GLASS_PRESETS = [
  { h: 205, n: 'Океан' }, { h: 178, n: 'Бирюза' }, { h: 150, n: 'Изумруд' }, { h: 262, n: 'Фиолет' },
  { h: 322, n: 'Роза' }, { h: 12, n: 'Коралл' }, { h: 38, n: 'Янтарь' },
];
export const GLASS_DEFAULT_HUE = 205;
const isGlass = (t) => t === 'aurora' || t === 'liquid';
const GLASS_KEYS = ['--surface', '--card', '--sidebar', '--subtle', '--ink', '--muted', '--outline', '--line', '--primary', '--on-primary-c', '--primary-c'];
function hslRgb(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `${Math.round(f(0) * 255)} ${Math.round(f(8) * 255)} ${Math.round(f(4) * 255)}`;
}
// Ставит оттенок и пересчитывает палитру (цвета-«токены» приложения) под выбранный оттенок.
export function applyGlass(theme, hue) {
  const st = document.documentElement.style;
  if (!isGlass(theme)) { GLASS_KEYS.forEach(k => st.removeProperty(k)); st.removeProperty('--gh'); return; }
  const h = Number.isFinite(+hue) ? ((+hue % 360) + 360) % 360 : GLASS_DEFAULT_HUE;
  st.setProperty('--gh', String(h));
  const P = theme === 'aurora' ? {
    '--surface': [h, 55, 7], '--card': [h, 44, 19], '--sidebar': [h, 53, 11], '--subtle': [h, 40, 27],
    '--ink': [h, 100, 96], '--muted': [h, 30, 73], '--outline': [h, 25, 54], '--line': [h, 36, 33],
    '--primary': [h, 100, 76], '--primary-c': [h, 51, 33], '--on-primary-c': [h, 100, 92],
  } : {
    '--surface': [h, 100, 96], '--card': [0, 0, 100], '--sidebar': [h, 100, 98], '--subtle': [h, 100, 97],
    '--ink': [h, 50, 18], '--muted': [h, 20, 47], '--outline': [h, 45, 70], '--line': [h, 70, 89],
    '--primary': [h, 80, 52], '--primary-c': [h, 100, 93], '--on-primary-c': [h, 60, 28],
  };
  for (const [k, [a, b, c]] of Object.entries(P)) st.setProperty(k, hslRgb(a, b, c));
  // цвет «стеклянных» градиентов в CSS берётся из --gh; для шапки и браузера
  try { localStorage.setItem('ritm-gh', String(h)); } catch (e) { }
}

// «Спектр»: самостоятельная светлая тема с собственной палитрой.
// RGB-токены используются существующими компонентами на всех экранах.
export const SPECTRUM_DEFAULT_HUE = 220;
export const SPECTRUM_PRESETS = [
  { h: 220, n: 'Океан' }, { h: 178, n: 'Бирюза' }, { h: 150, n: 'Изумруд' },
  { h: 262, n: 'Сирень' }, { h: 322, n: 'Роза' }, { h: 12, n: 'Коралл' }, { h: 38, n: 'Янтарь' },
];
export function spectrumHue(hue) {
  return hue != null && hue !== '' && Number.isFinite(+hue) ? ((+hue % 360) + 360) % 360 : SPECTRUM_DEFAULT_HUE;
}
function relativeLuminance(rgb) {
  return rgb.split(' ').map(Number).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
}
export function spectrumPalette(hue) {
  const h = spectrumHue(hue);
  // Keep white button labels legible even at bright yellow/green hues.
  let light = 37;
  while (light > 20 && relativeLuminance(hslRgb(h, 65, light)) > .175) light--;
  const tone = {
    '--surface': [h, 48, 95], '--card': [h, 20, 99], '--sidebar': [h, 34, 97], '--subtle': [h, 43, 93],
    '--ink': [h, 29, 15], '--muted': [h, 15, 39], '--outline': [h, 22, 59], '--line': [h, 27, 87],
    '--primary': [h, 65, light], '--on-primary-c': [h, 63, 22], '--primary-c': [h, 70, 90],
  };
  return Object.fromEntries(Object.entries(tone).map(([key, args]) => [key, hslRgb(...args)]));
}
export function applySpectrum(theme, hue) {
  if (theme !== 'spectrum') return; // applyGlass already clears the previous inline color tokens.
  const st = document.documentElement.style;
  for (const [key, color] of Object.entries(spectrumPalette(hue))) st.setProperty(key, color);
}
