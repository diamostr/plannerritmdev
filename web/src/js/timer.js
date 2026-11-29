// Global Pomodoro engine: keeps running while you switch screens.
import * as S from './store.js';
import { today, pad } from './util.js';

const KEY = 'ritm-timer';
export const T = Object.assign({ mode: 'focus', running: false, endsAt: 0, remaining: null, taskId: null, cycle: 0, sound: null, volume: 0.5, startedAt: 0 },
  (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } })());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign({}, T, { sound: T.sound }))); } catch (e) { } };

// a session is in progress: running, or paused somewhere in the middle
export const active = () => T.running || (T.remaining != null && T.remaining < total());
// several windows: keep the timer in sync between them
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  try { const n = JSON.parse(e.newValue || '{}'); Object.assign(T, n); if (!T.running) sound.stop(); } catch (er) { }
  S.emit();
});

export const durations = () => { const s = S.settings(); return { focus: (s.focusMin || 25) * 60, short: (s.shortMin || 5) * 60, long: (s.longMin || 15) * 60 }; };
export const total = () => durations()[T.mode];
export function left() {
  if (T.running) return Math.max(0, Math.round((T.endsAt - Date.now()) / 1000));
  return T.remaining ?? total();
}
export const fmt = (sec) => `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;

export function start() {
  if (T.running) return;
  T.endsAt = Date.now() + left() * 1000;
  if (T.remaining == null || T.remaining === total()) T.startedAt = Date.now();
  T.running = true; T.remaining = null; save(); S.emit();
  if (T.sound) sound.play(T.sound);
}
export function pause() {
  if (!T.running) return;
  T.remaining = left(); T.running = false; save(); S.emit(); sound.stop();
}
export function toggle() { T.running ? pause() : start(); }
export function stop() {
  // log partial focus (>=1 min) when stopping
  if (T.mode === 'focus') {
    const spent = Math.round((total() - left()) / 60);
    if (spent >= 1) logSession(spent);
  }
  T.running = false; T.remaining = null; save(); sound.stop(); S.emit();
}
export function setMode(m) { T.mode = m; T.running = false; T.remaining = null; save(); sound.stop(); S.emit(); }
export function setTask(id) { T.taskId = id || null; save(); S.emit(); }
export function skip() { complete(true); }

function logSession(minutes) {
  S.put('focus', { date: today(), minutes, type: 'focus', taskId: T.taskId || null, at: Date.now() });
  if (T.taskId) {
    const t = S.get('tasks', T.taskId);
    if (t) { t.focusMin = (t.focusMin || 0) + minutes; S.put('tasks', t, true); }
  }
}

function complete(skipped) {
  const wasFocus = T.mode === 'focus';
  if (wasFocus && !skipped) logSession(Math.round(total() / 60));
  if (wasFocus) {
    T.cycle = (T.cycle + 1) % 4;
    T.mode = T.cycle === 0 ? 'long' : 'short';
  } else T.mode = 'focus';
  T.running = false; T.remaining = null; save(); sound.stop();
  if (!skipped) {
    chime();
    notify(wasFocus ? 'Фокус-сессия завершена 🌿' : 'Перерыв окончен', wasFocus ? 'Время немного отдохнуть.' : 'Можно возвращаться к делу.');
  }
  S.emit();
}

setInterval(() => {
  if (T.running && left() <= 0) complete(false);
  document.querySelectorAll('[data-timer]').forEach(el => { el.textContent = fmt(left()); });
  document.querySelectorAll('[data-timer-ring]').forEach(el => {
    const c = +el.getAttribute('stroke-dasharray');
    el.setAttribute('stroke-dashoffset', c * (left() / total()));
  });
  if (T.running) document.title = `${fmt(left())} · Ритм`; else if (document.title !== 'Ритм') document.title = 'Ритм';
}, 1000);

export function notify(title, body) {
  try {
    if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body, icon: 'icon.svg', silent: true });
  } catch (e) { }
}

// ---------- sound ----------
let ctx = null;
function ac() { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; }

export function chime() {
  try {
    const c = ac(), now = c.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, now + i * 0.18); g.gain.linearRampToValueAtTime(0.18, now + i * 0.18 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.18 + 1.4);
      o.connect(g).connect(c.destination); o.start(now + i * 0.18); o.stop(now + i * 0.18 + 1.5);
    });
  } catch (e) { }
}

// procedurally generated ambient noise (works offline)
export const sound = {
  nodes: [], gain: null, current: null,
  play(kind) {
    this.stop();
    const c = ac();
    this.current = kind;
    this.gain = c.createGain(); this.gain.gain.value = T.volume * 0.6; this.gain.connect(c.destination);
    const len = 4 * c.sampleRate;
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === 'white') d[i] = w * 0.35;
        else if (kind === 'rain') { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11; }
        else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } // brown: cafe / forest base
      }
    }
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    let node = src;
    if (kind === 'rain') { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 400; node.connect(f); node = f; }
    if (kind === 'forest') { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.4; node.connect(f); node = f; }
    if (kind === 'cafe') { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200; node.connect(f); node = f; }
    node.connect(this.gain); src.start();
    this.nodes.push(src);
    if (kind === 'forest') this.birds(c);
    if (kind === 'cafe') this.clinks(c);
  },
  birds(c) {
    const tick = () => {
      if (this.current !== 'forest') return;
      const now = c.currentTime;
      const n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) {
        const o = c.createOscillator(), g = c.createGain();
        const t0 = now + i * 0.12, f = 2600 + Math.random() * 1800;
        o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(f * (0.7 + Math.random() * 0.6), t0 + 0.09);
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.05, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.1);
        o.connect(g).connect(this.gain); o.start(t0); o.stop(t0 + 0.12);
      }
      this.timer = setTimeout(tick, 1500 + Math.random() * 4000);
    };
    tick();
  },
  clinks(c) {
    const tick = () => {
      if (this.current !== 'cafe') return;
      const now = c.currentTime, o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.value = 2000 + Math.random() * 2500;
      g.gain.setValueAtTime(0.03, now); g.gain.exponentialRampToValueAtTime(0.0005, now + 0.25);
      o.connect(g).connect(this.gain); o.start(now); o.stop(now + 0.3);
      this.timer = setTimeout(tick, 2000 + Math.random() * 6000);
    };
    tick();
  },
  stop() {
    clearTimeout(this.timer);
    this.nodes.forEach(n => { try { n.stop(); } catch (e) { } });
    this.nodes = []; this.current = null;
    if (this.gain) { try { this.gain.disconnect(); } catch (e) { } this.gain = null; }
  },
  setVolume(v) { T.volume = v; save(); if (this.gain) this.gain.gain.value = v * 0.6; },
};
export function setSound(kind) {
  T.sound = T.sound === kind ? null : kind; save();
  if (T.sound) sound.play(T.sound); else sound.stop();
  S.emit();
}
