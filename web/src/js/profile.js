// Avatar + the profile/appearance panel behind the round button in the top-right corner.
import * as S from './store.js';
import { esc, isWebView } from './util.js';
import { act, ic, toast } from './ui.js';
import { THEMES, themeOf } from './themes.js';

export const AVATAR_EMOJI = ['🌿', '🌸', '☕', '🐱', '🦊', '🐻', '🌙', '☀️', '🍓', '📚', '🧘', '🌊', '💎', '🎧', '🕊️', '🍀'];
export const AVATAR_BG = ['#E8F0E9', '#FBE3DA', '#ECE6F7', '#E3EEF9', '#FFF1C9', '#F3E9DC', '#DDF4F1', '#FFD3E1', '#2F4A3A', '#1A1A1A'];

const darkBg = (c) => { const n = parseInt(c.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 120; };

// size in px; returns a circle with photo, emoji or the first letter of the name
export function avatar(s = S.settings(), size = 32, extra = '') {
  const a = s.avatar || {};
  const st = `width:${size}px;height:${size}px`;
  if (a.type === 'img' && a.data) return `<span class="avatar shrink-0 rounded-full overflow-hidden inline-block ${extra}" style="${st}"><img src="${a.data}" alt="" class="w-full h-full object-cover"></span>`;
  const bg = a.bg || '';
  const style = `${st};${bg ? `background:${bg};color:${darkBg(bg) ? '#fff' : '#2B2B2E'}` : ''}`;
  if (a.type === 'emoji' && a.v) return `<span class="avatar shrink-0 rounded-full inline-flex items-center justify-center ${bg ? '' : 'bg-lavender-t'} ${extra}" style="${style};font-size:${Math.round(size * .52)}px;line-height:1">${a.v}</span>`;
  return `<span class="avatar shrink-0 rounded-full inline-flex items-center justify-center font-semibold ${bg ? '' : 'bg-lavender-t text-on-lavender-t'} ${extra}" style="${style};font-size:${Math.round(size * .4)}px">${esc((s.name || 'Я').trim().slice(0, 1).toUpperCase())}</span>`;
}

function setAvatar(a) { const s = S.settings(); s.avatar = a; S.put('settings', s); }

// read a picture, crop to a square and shrink to 192px so settings stay small
export function imageFileToAvatar(file) {
  if (!file || !/^image\//.test(file.type)) { toast('Нужна картинка: JPG, PNG или HEIC'); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const n = 192, c = document.createElement('canvas'); c.width = c.height = n;
    const k = Math.min(img.width, img.height), sx = (img.width - k) / 2, sy = (img.height - k) / 2;
    c.getContext('2d').drawImage(img, sx, sy, k, k, 0, 0, n, n);
    URL.revokeObjectURL(url);
    setAvatar({ type: 'img', data: c.toDataURL('image/jpeg', 0.86) });
    toast('Аватар обновлён');
    refresh();
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Не получилось открыть картинку'); };
  img.src = url;
}

// shared editor: used in the popover and in Settings → Внешний вид
export function avatarEditor(s = S.settings(), big = 72) {
  const a = s.avatar || {};
  return `<div class="flex items-start gap-4">
    <div class="relative group shrink-0" data-avatar-drop title="Перетащите сюда фото или вставьте из буфера">${avatar(s, big, 'ring-4 ring-card shadow-soft')}
      ${isWebView ? '' : `<label class="absolute inset-0 rounded-full bg-black/35 text-white opacity-0 group-hover:opacity-100 transition flex items-center justify-center cursor-pointer">${ic('photo_camera', 'text-[22px]')}<input type="file" accept="image/*" class="hidden" data-change="avatar-file"></label>`}</div>
    <div class="min-w-0 flex-1">
      <div class="grid grid-cols-8 gap-1">${AVATAR_EMOJI.map(e => `<button class="w-8 h-8 rounded-full flex items-center justify-center text-[17px] hover:bg-subtle ${a.type === 'emoji' && a.v === e ? 'ring-2 ring-primary bg-subtle' : ''}" data-act="avatar-emoji" data-v="${e}">${e}</button>`).join('')}</div>
      <div class="flex items-center gap-1.5 mt-2 flex-wrap">${AVATAR_BG.map(c => `<button class="w-5 h-5 rounded-full border border-line ${a.bg === c ? 'ring-2 ring-offset-2 ring-offset-card ring-primary' : ''}" style="background:${c}" data-act="avatar-bg" data-v="${c}" title="Фон"></button>`).join('')}
        <span class="flex-1"></span>
        ${a.type ? `<button class="text-label text-muted hover:text-ink" data-act="avatar-reset">Буква имени</button>` : ''}</div>
      <div class="text-[11px] text-muted mt-2">${isWebView ? 'Фото: перетащите картинку на кружок или вставьте её (⌘V), пока это окно открыто' : 'Фото: нажмите на кружок, перетащите картинку или вставьте её из буфера'}</div>
    </div></div>`;
}

export function themeSwatch(t, on, compact = false) {
  const [bg, side, acc, ink] = t.sw;
  const font = { tiffany: "'Cormorant Garamond',serif", oldmoney: "'Playfair Display',serif", kawaii: "Nunito,sans-serif" }[t.id] || 'Manrope,sans-serif';
  return `<button class="theme-card group text-left rounded-lg border-2 transition ${on ? 'border-primary' : 'border-transparent hover:border-line'} p-1" data-act="theme" data-v="${t.id}" title="${esc(t.name)}">
    <div class="rounded-md overflow-hidden border border-black/5 flex ${compact ? 'h-14' : 'h-24'}" style="background:${bg}">
      <div class="w-[22%]" style="background:${side}"><div class="m-1.5 h-1.5 rounded-full" style="background:${acc};opacity:.8"></div><div class="mx-1.5 mt-1 h-1 rounded-full" style="background:${ink};opacity:.2"></div><div class="mx-1.5 mt-1 h-1 rounded-full" style="background:${ink};opacity:.2"></div></div>
      <div class="flex-1 p-1.5 flex flex-col gap-1">
        <div style="font-family:${font};color:${ink};font-size:${compact ? 13 : 18}px;line-height:1;font-weight:600">Аа</div>
        ${compact ? '' : `<div class="h-1 w-3/4 rounded-full" style="background:${ink};opacity:.18"></div><div class="h-1 w-1/2 rounded-full" style="background:${ink};opacity:.18"></div>`}
        <div class="mt-auto flex items-center gap-1"><span class="h-2.5 ${compact ? 'w-6' : 'w-10'} rounded-full" style="background:${acc}"></span><span class="h-2.5 w-2.5 rounded-full border" style="border-color:${ink};opacity:.35"></span></div>
      </div></div>
    <div class="flex items-center gap-1.5 px-1 pt-1.5 ${compact ? 'text-[11px]' : 'text-sm2'} ${on ? 'text-ink font-semibold' : 'text-muted'}">${compact ? '' : ic(t.icon, 'text-[16px]')}<span class="truncate">${esc(t.name)}</span>${on && !compact ? ic('check', 'text-[14px] text-primary ml-auto') : ''}</div>
  </button>`;
}

// ---------- popover ----------
let pop = null, anchorEl = null;
function panelHtml() {
  const s = S.settings();
  return `<div class="p-4 border-b border-line">
      <div class="text-label text-muted mb-3">Профиль</div>
      ${avatarEditor(s, 64)}
      <input class="inp mt-3" value="${esc(s.name || '')}" placeholder="Как к вам обращаться" data-change="set-field" data-f="name">
    </div>
    <div class="p-4 border-b border-line">
      <div class="flex items-center justify-between mb-2"><div class="text-label text-muted">Тема</div><div class="text-label text-ink">${esc(themeOf(s.theme).name)}</div></div>
      <div class="grid grid-cols-5 gap-1">${THEMES.map(t => themeSwatch(t, (s.theme || 'light') === t.id, true)).join('')}</div>
    </div>
    <div class="p-2">
      <a data-go="settings" class="menu-item" data-pop-close>${ic('tune', 'text-[18px] text-muted')}<span class="flex-1">Все настройки</span>${ic('chevron_right', 'text-[18px] text-muted')}</a>
    </div>`;
}
export function refresh() { if (pop) pop.innerHTML = panelHtml(); }
export function closeProfile() { if (pop) { pop.remove(); pop = null; anchorEl = null; } }
export function openProfile(anchor) {
  if (pop) { closeProfile(); return; }
  anchorEl = anchor;
  pop = document.createElement('div');
  pop.className = 'menu fixed z-[60] fade-in !p-0 w-[400px] max-w-[94vw]';
  pop.innerHTML = panelHtml();
  document.body.appendChild(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.top = (r.bottom + 8) + 'px';
  pop.style.left = Math.max(8, Math.min(r.right - pop.offsetWidth, innerWidth - pop.offsetWidth - 8)) + 'px';
  pop.addEventListener('click', e => { if (e.target.closest('[data-pop-close]')) closeProfile(); });
}
document.addEventListener('mousedown', e => { if (pop && !pop.contains(e.target) && !(anchorEl && anchorEl.contains(e.target))) closeProfile(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && pop) closeProfile(); });

// photo by drag-and-drop or paste — works even where the file dialog doesn't (macOS window)
const avatarTargetVisible = () => pop || location.hash.startsWith('#/settings');
document.addEventListener('dragover', e => { if (e.target.closest && e.target.closest('[data-avatar-drop]')) e.preventDefault(); });
document.addEventListener('drop', e => {
  const z = e.target.closest && e.target.closest('[data-avatar-drop]'); if (!z) return;
  e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) imageFileToAvatar(f);
});
document.addEventListener('paste', e => {
  if (!avatarTargetVisible()) return;
  const ae = document.activeElement; if (ae && ae.matches('input,textarea,[contenteditable=true]')) return;
  const it = [...(e.clipboardData ? e.clipboardData.items : [])].find(i => i.type.startsWith('image/'));
  if (it) { e.preventDefault(); imageFileToAvatar(it.getAsFile()); }
});

act('profile-open', (el) => openProfile(el));
act('avatar-file', (el) => { const f = el.files && el.files[0]; if (f) imageFileToAvatar(f); el.value = ''; });
act('avatar-emoji', (el) => { const a = S.settings().avatar || {}; setAvatar({ type: 'emoji', v: el.dataset.v, bg: a.bg }); refresh(); });
act('avatar-bg', (el) => { const a = S.settings().avatar || {}; setAvatar({ ...(a.type === 'img' ? {} : a), type: a.type === 'emoji' ? 'emoji' : 'letter', bg: el.dataset.v }); refresh(); });
act('avatar-reset', () => { setAvatar(null); refresh(); });
