// Updates from GitHub Releases (the local server downloads and swaps the app).
import * as S from './store.js';
import { toast, goSettings } from './ui.js';

export const DEFAULT_REPO = 'diamostr/plannerritmdev';
export const UPD = { info: null, error: '', busy: '', current: '' };
const repo = () => (S.settings().updateRepo || DEFAULT_REPO).trim();
const token = () => (S.settings().githubToken || '').trim();

fetch('/api/ping').then(r => r.json()).then(j => { UPD.current = j.version || ''; }).catch(() => { });

const netErr = (e) => /load failed|failed to fetch|networkerror/i.test(e.message || '') ? 'Нет связи с «Ритмом»: закройте приложение полностью (⌘Q) и откройте снова' : (e.message || String(e));

export async function checkUpdate(manual, startup) {
  if (!repo()) return;
  if (!manual && !startup) { const last = +localStorage.getItem('ritm-upd-at') || 0; if (Date.now() - last < 6 * 3600000) return; }
  UPD.busy = 'check'; UPD.error = ''; if (manual) S.emit();
  try {
    const r = await fetch('/api/update/check?repo=' + encodeURIComponent(repo()), { headers: token() ? { 'X-GitHub-Token': token() } : {} });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || r.status);
    UPD.info = j;
    localStorage.setItem('ritm-upd-at', Date.now());
    if (!manual && j.newer && j.asset && localStorage.getItem('ritm-upd-told') !== j.latest) {
      localStorage.setItem('ritm-upd-told', j.latest);
      toast(`Доступна новая версия ${j.latest}`, { action: { label: 'Обновить', fn: () => goSettings('upd') }, ms: 12000 });
    }
  } catch (e) { if (manual) UPD.error = netErr(e); }
  UPD.busy = ''; S.emit();
}

export async function installUpdate() {
  UPD.busy = 'install'; UPD.error = ''; S.emit();
  try {
    const r = await fetch('/api/update/install', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ repo: repo(), token: token() }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || r.status);
    if (j.apk) { // Android: hand the downloaded .apk to the system installer
      UPD.busy = ''; S.emit();
      if (window.RitmAndroid) window.RitmAndroid.installApk(); else UPD.error = 'Откройте скачанный файл обновления вручную';
      return;
    }
    toast('Обновление установлено, перезапускаю…', { ms: 8000 });
    // wait for the new version to come up, then reload the page
    const t0 = Date.now();
    const wait = async () => {
      try { const p = await (await fetch('/api/ping', { cache: 'no-store' })).json(); if (p.version && p.version !== UPD.current) { location.reload(); return; } } catch (e) { }
      if (Date.now() - t0 < 60000) setTimeout(wait, 1500); else { UPD.busy = ''; UPD.error = 'Перезапустите приложение вручную'; S.emit(); }
    };
    setTimeout(wait, 2500);
  } catch (e) { UPD.busy = ''; UPD.error = netErr(e); S.emit(); }
}

export const updateAvailable = () => !!(UPD.info && UPD.info.newer && UPD.info.asset);
// cartoon «!» next to the logo when a newer version is out
export function updBadge(mini) {
  if (!updateAvailable()) return '';
  return `<button class="upd-badge ${mini ? 'upd-badge-mini' : ''}" data-act="go-settings" data-id="upd" aria-label="Доступно обновление ${UPD.info.latest || ''}">
    <svg viewBox="0 0 40 40" width="${mini ? 20 : 26}" height="${mini ? 20 : 26}" aria-hidden="true"><path d="M20 3c5 0 8.5 1.6 11.4 4.6C34.4 10.5 37 14.6 37 20s-2.3 9.6-5.4 12.6C28.6 35.5 25 37 20 37s-8.8-1.6-11.8-4.6C5.2 29.4 3 25.4 3 20s2.4-9.5 5.4-12.4C11.4 4.6 15 3 20 3z" fill="#FFC531" stroke="#3A2A05" stroke-width="2.6"/><path d="M14 9.5c2-1.2 4.2-1.7 6.6-1.6" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".75"/><path d="M20.2 10.5c1.9 0 3 1.2 2.9 3l-.9 10.4c-.1 1.2-.9 1.9-2 1.9s-1.9-.7-2-1.9l-.9-10.4c-.1-1.8 1-3 2.9-3z" fill="#3A2A05"/><circle cx="20.2" cy="30" r="2.6" fill="#3A2A05"/></svg>
    <span class="upd-tip">Доступно обновление${UPD.info.latest ? ' ' + UPD.info.latest : ''}</span></button>`;
}
