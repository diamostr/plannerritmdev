// Weather widget data: location (auto / chosen city) + forecast, fetched through the local server.
import * as S from './store.js';
import { esc, pad, debounce } from './util.js';
import { ic, modal, toast } from './ui.js';

export const W = { data: null, loc: null, err: null, loading: false, at: 0, key: '' };

const api = async (u) => { const r = await fetch(u); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `ошибка ${r.status}`); return j; };

async function autoLocation() {
  try { const c = JSON.parse(localStorage.getItem('ritm-geo2') || 'null'); if (c && Date.now() - c.at < 6 * 3600000) return c; } catch (e) { }
  let loc = null;
  // 1) Windows location through the browser (asks permission once)
  try {
    const pos = await new Promise((res, rej) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(res, rej, { timeout: 8000, maximumAge: 3600000 }) : rej(0));
    loc = { lat: pos.coords.latitude, lon: pos.coords.longitude, name: '' };
    try { loc.name = (await api(`/api/geo/reverse?lat=${loc.lat}&lon=${loc.lon}`)).name; } catch (e) { }
  } catch (e) { }
  // 2) by internet connection
  if (!loc) loc = await api('/api/geo/ip');
  loc.at = Date.now();
  try { localStorage.setItem('ritm-geo2', JSON.stringify(loc)); } catch (e) { }
  return loc;
}

export async function loadWeather(force) {
  const s = S.settings();
  const key = s.geoAuto === false && s.loc ? `${s.loc.lat},${s.loc.lon}` : 'auto';
  if (W.loading || (!force && W.key === key && Date.now() - W.at < 15 * 60000)) return;
  W.loading = true; W.key = key;
  try {
    W.loc = s.geoAuto === false && s.loc ? s.loc : await autoLocation();
    W.data = await api(`/api/weather?lat=${W.loc.lat}&lon=${W.loc.lon}`);
    W.err = null;
  } catch (e) { W.err = e.message || 'нет связи'; }
  W.at = Date.now(); W.loading = false;
  S.emit();
}

// WMO weather codes → icon + text
export function wcode(c, day = true) {
  if (c === 0) return [day ? 'clear_day' : 'clear_night', day ? 'Ясно' : 'Ясная ночь'];
  if (c === 1) return [day ? 'partly_cloudy_day' : 'partly_cloudy_night', 'Преимущественно ясно'];
  if (c === 2) return [day ? 'partly_cloudy_day' : 'partly_cloudy_night', 'Переменная облачность'];
  if (c === 3) return ['cloud', 'Пасмурно'];
  if (c === 45 || c === 48) return ['foggy', 'Туман'];
  if (c >= 51 && c <= 57) return ['rainy_light', 'Морось'];
  if (c >= 61 && c <= 67) return ['rainy', c >= 65 ? 'Сильный дождь' : 'Дождь'];
  if (c >= 71 && c <= 77) return ['weather_snowy', c >= 75 ? 'Сильный снег' : 'Снег'];
  if (c >= 80 && c <= 82) return ['rainy_heavy', 'Ливень'];
  if (c === 85 || c === 86) return ['weather_snowy', 'Снегопад'];
  if (c >= 95) return ['thunderstorm', 'Гроза'];
  return ['cloud', 'Облачно'];
}
const DIRS = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
const windDir = (deg) => DIRS[Math.round(((deg % 360) / 45)) % 8];
export function dayPart(h) { return h < 5 ? ['Ночь', 'bedtime'] : h < 12 ? ['Утро', 'wb_twilight'] : h < 18 ? ['День', 'wb_sunny'] : h < 23 ? ['Вечер', 'nights_stay'] : ['Ночь', 'bedtime']; }
const t = (v) => `${Math.round(v) > 0 ? '+' : ''}${Math.round(v)}°`;

export function weatherCard() {
  loadWeather();
  const now = new Date(), [part, partIc] = dayPart(now.getHours());
  const d = W.data, loc = W.loc;
  const name = loc ? (loc.name || 'Рядом с вами') : (W.loading ? 'Определяю…' : 'Местоположение');
  const head = `<div class="flex items-center justify-between gap-3 mb-4">
      <button class="flex items-center gap-1.5 text-label text-muted hover:text-ink min-w-0" data-act="weather-loc" title="Изменить город">${ic(S.settings().geoAuto === false ? 'location_on' : 'near_me', 'text-[16px]')}<span class="truncate">${esc(name)}</span>${ic('expand_more', 'text-[16px]')}</button>
      <span class="flex items-center gap-1.5 text-label text-muted whitespace-nowrap">${ic(partIc, 'text-[16px]')}${part} · <span class="font-mono text-ink" data-clock>${pad(now.getHours())}:${pad(now.getMinutes())}</span></span></div>`;
  if (!d) return `<div class="card p-6 h-full flex flex-col">${head}
    <div class="flex-1 flex flex-col items-center justify-center text-center gap-2 text-muted">${W.err ? `${ic('cloud_off', 'text-[32px]')}<div class="text-sm2">Погода не загрузилась</div><div class="text-[11px] max-w-[260px]">${esc(W.err)}</div><div class="flex gap-2 mt-1"><button class="btn-ghost !h-8" data-act="weather-retry">Повторить</button><button class="btn-ghost !h-8" data-act="weather-loc">Выбрать город</button></div>` : `${ic('progress_activity', 'text-[28px] animate-spin')}<div class="text-sm2">Загружаю погоду…</div>`}</div></div>`;
  const [wi, wt] = wcode(d.code, d.isDay);
  const chip = (icon, label, val) => `<div class="flex items-center gap-2 rounded-md bg-subtle/70 px-2.5 py-2 min-w-0" title="${label}">${ic(icon, 'text-[18px] text-muted shrink-0')}<div class="min-w-0"><div class="text-[11px] text-muted leading-3">${label}</div><div class="text-sm2 font-semibold truncate">${val}</div></div></div>`;
  return `<div class="card p-6 h-full flex flex-col">${head}
    <div class="flex items-center gap-4 mb-4">
      ${ic(wi, '!text-[56px] text-sand', true)}
      <div class="flex-1 min-w-0"><div class="text-[40px] leading-[44px] font-semibold tracking-tight">${t(d.temp)}</div>
        <div class="text-sm2 truncate">${esc(d.desc || wt)}</div></div>
      <div class="text-right text-label text-muted leading-5"><div>ощущается ${t(d.feels)}</div><div>${t(d.min)} … ${t(d.max)}</div></div>
    </div>
    <div class="grid grid-cols-2 gap-2 mb-4">
      ${chip('air', 'Ветер', `${Math.round(d.wind)} м/с ${windDir(d.windDir)}${d.gusts > d.wind + 3 ? `, до ${Math.round(d.gusts)}` : ''}`)}
      ${chip('umbrella', 'Осадки сегодня', `${Math.round(d.rainProb || 0)}%${d.precip ? ` · ${d.precip} мм` : ''}`)}
      ${chip('humidity_percentage', 'Влажность', `${Math.round(d.humidity)}%`)}
      ${chip('compress', 'Давление', `${Math.round(d.pressure)} мм рт. ст.`)}
    </div>
    ${(d.hourly || []).length ? `<div class="grid grid-cols-6 gap-1 text-center mt-auto">${d.hourly.slice(0, 6).map(h => `<div class="rounded-md py-1.5 ${h === d.hourly[0] ? 'bg-primary-c/50' : ''}"><div class="text-[11px] text-muted font-mono">${h.time}</div>${ic(wcode(h.code, h.day)[0], 'text-[20px] my-0.5')}<div class="text-[12px] font-semibold">${t(h.temp)}</div><div class="text-[10px] ${h.prob >= 50 ? 'text-sky font-semibold' : 'text-muted'}">${Math.round(h.prob)}%</div></div>`).join('')}</div>` : ''}
    ${d.sunrise ? `<div class="flex justify-between text-[11px] text-muted mt-3"><span>${ic('wb_twilight', 'text-[14px]')} восход ${d.sunrise}</span><span>закат ${d.sunset} ${ic('nights_stay', 'text-[14px]')}</span></div>` : ''}
  </div>`;
}

// compact chip for the Today strip: icon, temperature, city
export function weatherMini() {
  loadWeather();
  const d = W.data, loc = W.loc;
  const name = loc ? (loc.name || 'Рядом') : (W.loading ? '…' : 'Город');
  if (!d) return `<button class="flex items-center gap-2 rounded-full border border-line px-3 h-10 text-sm2 text-muted hover:border-outline" data-act="${W.err ? 'weather-retry' : 'weather-loc'}" title="${esc(W.err || 'Загружаю погоду')}">${ic(W.err ? 'cloud_off' : 'progress_activity', 'text-[18px] ' + (W.err ? '' : 'animate-spin'))}${esc(name)}</button>`;
  const [wi, wt] = wcode(d.code, d.isDay);
  const tip = `${d.desc || wt}, ощущается ${t(d.feels)} · ветер ${Math.round(d.wind)} м/с · осадки ${Math.round(d.rainProb || 0)}%`;
  return `<button class="flex items-center gap-2 rounded-full bg-subtle/80 hover:bg-subtle px-3.5 h-10 shrink-0" data-act="weather-loc" title="${esc(tip)} — нажмите, чтобы сменить город">
    ${ic(wi, '!text-[22px] text-sand', true)}<span class="text-title">${t(d.temp)}</span><span class="text-sm2 text-muted max-w-[140px] truncate">${esc(name)}</span></button>`;
}

// tick the clock without re-rendering the page
setInterval(() => { const n = new Date(); document.querySelectorAll('[data-clock]').forEach(el => el.textContent = `${pad(n.getHours())}:${pad(n.getMinutes())}`); }, 15000);

export function locationModal() {
  const s = S.settings();
  modal(`<div class="p-6 flex flex-col gap-4">
    <div class="text-h2">Город для погоды</div>
    <button class="flex items-center gap-3 rounded-md border ${s.geoAuto !== false ? 'border-primary bg-primary-c/30' : 'border-line'} px-4 py-3 text-left hover:border-outline" data-auto>${ic('near_me', 'text-[22px] text-primary')}<div><div class="text-title">Определять автоматически</div><div class="text-label text-muted">По геолокации Windows, а если она выключена — по интернет-подключению</div></div></button>
    <div class="relative"><span class="lbl">Или найдите город — начните вводить название</span>
      <div class="relative">${ic('search', 'absolute left-3 top-1/2 -translate-y-1/2 text-muted text-[20px]')}<input class="inp !pl-10" placeholder="Например: Нижний Новгород, Казань, Париж" autofocus data-q value="${s.geoAuto === false && s.loc ? esc(s.loc.name) : ''}"></div>
      <div class="mt-2 flex flex-col max-h-[320px] overflow-y-auto scroll-thin" data-res></div></div>
  </div>`, {
    width: 520, bind: (b, close) => {
      b.querySelector('[data-auto]').onclick = () => { s.geoAuto = true; try { localStorage.removeItem('ritm-geo2'); } catch (e) { } S.put('settings', s); close(); loadWeather(true); };
      const out = b.querySelector('[data-res]'), inp = b.querySelector('[data-q]');
      let results = [];
      const search = debounce(async () => {
        const q = inp.value.trim();
        if (q.length < 2) { out.innerHTML = ''; return; }
        out.innerHTML = `<div class="text-sm2 text-muted px-3 py-2">Ищу…</div>`;
        try {
          results = await api('/api/geo/search?q=' + encodeURIComponent(q));
          out.innerHTML = results.map((p, i) => `<button class="flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-subtle text-left" data-i="${i}">${ic('location_on', 'text-[20px] text-muted')}<div class="min-w-0"><div class="truncate">${esc(p.name)}</div><div class="text-label text-muted truncate">${esc([p.admin, p.country].filter(Boolean).join(', '))}</div></div></button>`).join('') || `<div class="text-sm2 text-muted px-3 py-2">Ничего не нашлось</div>`;
        } catch (e) { out.innerHTML = `<div class="text-sm2 text-danger px-3 py-2">${esc(e.message)}</div>`; }
      }, 280);
      inp.addEventListener('input', search);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter' && results[0]) { e.preventDefault(); pick(results[0]); } });
      out.addEventListener('click', e => { const x = e.target.closest('[data-i]'); if (x) pick(results[+x.dataset.i]); });
      function pick(p) { s.geoAuto = false; s.loc = p; s.city = p.name; S.put('settings', s); close(); toast(`Погода: ${p.name}`); loadWeather(true); }
      if (inp.value) search();
    },
  });
}
