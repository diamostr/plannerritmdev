// Updates from GitHub Releases (the local server downloads and swaps the app).
import * as S from './store.js';
import { toast, navigate } from './ui.js';

export const DEFAULT_REPO = 'diamostr/plannerritmdev';
export const UPD = { info: null, error: '', busy: '', current: '' };
const repo = () => (S.settings().updateRepo || DEFAULT_REPO).trim();
const token = () => (S.settings().githubToken || '').trim();

fetch('/api/ping').then(r => r.json()).then(j => { UPD.current = j.version || ''; }).catch(() => { });

export async function checkUpdate(manual) {
  if (!repo()) return;
  if (!manual) { const last = +localStorage.getItem('ritm-upd-at') || 0; if (Date.now() - last < 6 * 3600000) return; }
  UPD.busy = 'check'; UPD.error = ''; if (manual) S.emit();
  try {
    const r = await fetch('/api/update/check?repo=' + encodeURIComponent(repo()), { headers: token() ? { 'X-GitHub-Token': token() } : {} });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || r.status);
    UPD.info = j;
    localStorage.setItem('ritm-upd-at', Date.now());
    if (!manual && j.newer && j.asset && localStorage.getItem('ritm-upd-told') !== j.latest) {
      localStorage.setItem('ritm-upd-told', j.latest);
      toast(`Доступна новая версия ${j.latest}`, { action: { label: 'Обновить', fn: () => navigate('settings') }, ms: 12000 });
    }
  } catch (e) { if (manual) UPD.error = e.message; }
  UPD.busy = ''; S.emit();
}

export async function installUpdate() {
  UPD.busy = 'install'; UPD.error = ''; S.emit();
  try {
    const r = await fetch('/api/update/install', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ repo: repo(), token: token() }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || r.status);
    toast('Обновление установлено, перезапускаю…', { ms: 8000 });
    // wait for the new version to come up, then reload the page
    const t0 = Date.now();
    const wait = async () => {
      try { const p = await (await fetch('/api/ping', { cache: 'no-store' })).json(); if (p.version && p.version !== UPD.current) { location.reload(); return; } } catch (e) { }
      if (Date.now() - t0 < 60000) setTimeout(wait, 1500); else { UPD.busy = ''; UPD.error = 'Перезапустите приложение вручную'; S.emit(); }
    };
    setTimeout(wait, 2500);
  } catch (e) { UPD.busy = ''; UPD.error = e.message; S.emit(); }
}
