// Available themes: id = class on <html> (light has none)
export const THEMES = [
  { id: 'aurora', name: 'Аврора', icon: 'auto_awesome', sw: ['#0B081A', '#241A4A', '#B084FF', '#F0ECFF'] },
  { id: 'liquid', name: 'Жидкое стекло', icon: 'water_drop', sw: ['#EAF0FF', '#FFFFFF', '#5450EC', '#1B1E42'] },
  { id: 'light', name: 'Светлая', icon: 'light_mode', sw: ['#FAF8F5', '#7C9A82', '#E8B4A0', '#2B2B2E'] },
  { id: 'dark', name: 'Тёмная', icon: 'dark_mode', sw: ['#0A1020', '#101A30', '#4C8DFF', '#E6ECF8'] },
  { id: 'kawaii', name: 'Хэлоу, Ника!', icon: 'pets', sw: ['#FFF6F9', '#FFD3E1', '#E83E6C', '#6B2D42'] },
  { id: 'tiffany', name: 'Бирюза', icon: 'diamond', sw: ['#FFFFFF', '#E2F5F3', '#0ABAB5', '#0C1E1D'] },
  { id: 'oldmoney', name: 'Old Money', icon: 'local_library', sw: ['#F5F0E8', '#2F4A3A', '#B8955A', '#2B2620'] },
];
export const themeOf = (id) => THEMES.find(t => t.id === id) || THEMES[0];

// themes that use the dark palette (the `dark` class is added together with the theme class)
export const isDarkTheme = (id) => id === 'dark' || id === 'aurora';
