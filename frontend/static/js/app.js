/* HabitFlow — application script. Talks to the FastAPI backend (see backend/). */
(() => {
'use strict';

/* =========================================================
   1. Constants
   ========================================================= */
const THEME_CACHE_KEY = 'habitflow:theme';
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const VIEW_IDS = ['dashboard', 'habits', 'calendar', 'stats', 'settings'];

const CATEGORIES = [
  { id: 'health', label: 'Health & Fitness' },
  { id: 'learning', label: 'Learning' },
  { id: 'productivity', label: 'Productivity' },
  { id: 'personal', label: 'Personal Development' },
  { id: 'meditation', label: 'Meditation' },
  { id: 'finance', label: 'Finance' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'custom', label: 'Custom' },
];
const CATEGORY_IDS = new Set(CATEGORIES.map(c => c.id));

const COLORS = ['#6366f1', '#8b5cf6', '#3b82f6', '#06b6d4', '#10b981', '#84cc16', '#f59e0b', '#f97316', '#f43f5e', '#ec4899'];

/* Inline SVG icon paths (24×24, stroke based). Trusted constants only. */
const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  habits: '<path d="M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17M11 6h10M11 12h10M11 18h10"/>',
  calendar: '<rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  calendarCheck: '<rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M9 15l2 2 4-4"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15v2M11 10v7M15 12v5M19 7v10"/>',
  trend: '<path d="M22 7l-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
  archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>',
  restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M8.2 13.3L7 22l5-3 5 3-1.2-8.7"/>',
  star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  layers: '<path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/>',
  sunrise: '<path d="M17 18a5 5 0 0 0-10 0M12 2v7M4.2 10.2l1.4 1.4M1 18h2M21 18h2M18.4 11.6l1.4-1.4M23 22H1M8 6l4-4 4 4"/>',
  chevronLeft: '<path d="M15 18l-6-6 6-6"/>',
  chevronRight: '<path d="M9 18l6-6-6-6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M3 21v-5h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01M9 13h6M8 16.5h8"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.3A5.7 5.7 0 0 0 22 9.7C22 5.4 17.5 2 12 2z"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  // Habit icons
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11"/>',
  bike: '<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  pen: '<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.6 7.6"/><circle cx="11" cy="11" r="2"/>',
  code: '<path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.3l7.8-7.8 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
  droplet: '<path d="M12 2.7l5.7 5.7a8 8 0 1 1-11.3 0z"/>',
  apple: '<path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06z"/><path d="M10 2c1 .5 2 2 2 5"/>',
  coffee: '<path d="M17 8h1a4 4 0 0 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z"/><path d="M6 2v2M10 2v2M14 2v2"/>',
  bed: '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  wallet: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20M16 15h2"/>',
  lightbulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
};
const HABIT_ICONS = ['activity', 'dumbbell', 'bike', 'book', 'pen', 'code', 'leaf', 'heart', 'droplet', 'apple', 'coffee', 'moon', 'bed', 'sun', 'music', 'wallet', 'lightbulb', 'smile', 'target', 'star'];

const ACHIEVEMENTS = [
  { id: 'first-step', icon: 'sparkles', title: 'First Step', desc: 'Complete a habit for the first time.', metric: 'total', goal: 1 },
  { id: 'on-fire', icon: 'flame', title: 'On Fire', desc: 'Reach a 7-day streak on any habit.', metric: 'streak', goal: 7 },
  { id: 'perfect-day', icon: 'star', title: 'Perfect Day', desc: 'Complete every scheduled habit in a day.', metric: 'perfectDays', goal: 1 },
  { id: 'early-bird', icon: 'sunrise', title: 'Early Bird', desc: 'Complete a habit before 8 AM.', metric: 'early', goal: 1 },
  { id: 'habit-builder', icon: 'layers', title: 'Habit Builder', desc: 'Track 5 active habits at once.', metric: 'active', goal: 5 },
  { id: 'half-century', icon: 'target', title: 'Half Century', desc: 'Log 50 completions.', metric: 'total', goal: 50 },
  { id: 'habit-formed', icon: 'award', title: 'Habit Formed', desc: 'Keep a 21-day streak going.', metric: 'streak', goal: 21 },
  { id: 'perfect-week', icon: 'calendarCheck', title: 'Perfect Week', desc: 'Seven perfect days in a row.', metric: 'perfectRun', goal: 7 },
  { id: 'centurion', icon: 'trophy', title: 'Centurion', desc: 'Log 100 completions.', metric: 'total', goal: 100 },
  { id: 'unstoppable', icon: 'flame', title: 'Unstoppable', desc: 'Hit a 30-day streak.', metric: 'streak', goal: 30 },
];
const ACHIEVEMENT_IDS = new Set(ACHIEVEMENTS.map(a => a.id));

const QUOTES = [
  'Consistency beats intensity. Show up today.',
  'A small step every day adds up to a giant leap.',
  'Progress, not perfection.',
  "Don't break the chain — one more day.",
  'Your future self is built by what you do today.',
  'Momentum loves a streak. Keep it going.',
  'Tiny wins compound into big change.',
  'Make it easy, make it obvious, make it daily.',
  'You are what you repeatedly do.',
  'Missed a day? Never miss two.',
];

/* =========================================================
   2. Small helpers & safe HTML templating
   ========================================================= */
class SafeHTML { constructor(v) { this.v = v; } toString() { return this.v; } }
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
const esc = s => String(s).replace(/[&<>"'`]/g, c => ESC_MAP[c]);
/** Converts any template value to HTML; strings are escaped unless wrapped in SafeHTML. */
function toHTML(v) {
  if (v === null || v === undefined || v === false) return '';
  if (v instanceof SafeHTML) return v.v;
  if (Array.isArray(v)) return v.map(toHTML).join('');
  return esc(v);
}
/** Tagged template: interpolations are auto-escaped (prevents HTML injection). */
function html(strings, ...vals) {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) out += toHTML(vals[i]) + strings[i + 1];
  return new SafeHTML(out);
}
const setHTML = (el, tpl) => { el.innerHTML = toHTML(tpl); };
const icon = (name, cls = '') => new SafeHTML(
  `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ICONS.target}</svg>`);

const $ = (sel, root = document) => root.querySelector(sel);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const pctOf = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const plural = (n, word, many = word + 's') => `${n.toLocaleString()} ${n === 1 ? word : many}`;
const uid = () => 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const isValidTime = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const timeToMinutes = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const cleanText = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

/* Per-render memo cache: cleared whenever state changes or we re-render. */
let memoCache = new Map();
const memo = (key, fn) => { if (!memoCache.has(key)) memoCache.set(key, fn()); return memoCache.get(key); };
const invalidate = () => { memoCache = new Map(); };

/* =========================================================
   3. Local-calendar date utilities (no UTC drift)
   Dates are handled as 'YYYY-MM-DD' keys in the user's local time zone.
   ========================================================= */
const pad = n => String(n).padStart(2, '0');
const toKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function parseKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || '');
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;
}
const isValidKey = k => typeof k === 'string' && parseKey(k) !== null;
const todayKey = () => toKey(new Date());
const addDays = (key, n) => { const d = parseKey(key); return toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
const dayOfWeek = key => parseKey(key).getDay();
function diffDays(a, b) { // whole days from a to b
  const da = parseKey(a), db = parseKey(b);
  return Math.round((Date.UTC(db.getFullYear(), db.getMonth(), db.getDate()) - Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) / 86400000);
}
const weekStartOf = (key, ws) => addDays(key, -((dayOfWeek(key) - ws + 7) % 7));
const monthStartOf = key => key.slice(0, 8) + '01';
const addMonths = (key, n) => { const d = parseKey(key); return toKey(new Date(d.getFullYear(), d.getMonth() + n, 1)); };
const fmtDate = (key, opts) => parseKey(key).toLocaleDateString(undefined, opts);
const fmtLong = key => fmtDate(key, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const fmtShort = key => fmtDate(key, { month: 'short', day: 'numeric' });
const fmtTime = hhmm => { const [h, m] = hhmm.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
const fmtClock = iso => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
function relTime(iso) {
  const diff = (Date.now() - Date.parse(iso)) / 1000;
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  const k = toKey(new Date(iso));
  return diffDays(k, todayKey()) === 1 ? 'Yesterday' : fmtShort(k);
}

/* =========================================================
   4. Server API client & in-memory store
   All data lives in SQLite on the server. The browser keeps a copy for rendering
   and talks to the FastAPI backend through this small client.
   ========================================================= */
class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data; }
}

const Api = (() => {
  let csrf = '';
  async function request(method, url, body) {
    const opts = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } };
    if (method !== 'GET') opts.headers['X-CSRF-Token'] = csrf;
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    let res;
    try { res = await fetch(url, opts); }
    catch (e) {
      setOffline(true);
      throw new ApiError("Can't reach the HabitFlow server. Check your connection and try again.", 0);
    }
    setOffline(false);
    let data = null;
    try { data = await res.json(); } catch (e) { /* empty or non-JSON body */ }
    if (res.status === 401) {
      sessionExpired();
      throw new ApiError((data && data.detail) || 'Please sign in again.', 401, data);
    }
    if (!res.ok) {
      const msg = data && typeof data.detail === 'string' ? data.detail : `Request failed (${res.status}).`;
      throw new ApiError(msg, res.status, data);
    }
    return data;
  }
  return {
    setCsrf(t) { csrf = t || ''; },
    get: url => request('GET', url),
    post: (url, body = {}) => request('POST', url, body),
    put: (url, body = {}) => request('PUT', url, body),
    patch: (url, body = {}) => request('PATCH', url, body),
    del: url => request('DELETE', url),
  };
})();

let offline = false;
function setOffline(v) {
  if (offline === v) return;
  offline = v;
  const banner = $('#storage-banner');
  if (!banner) return;
  banner.hidden = !v;
  $('#storage-banner-text').textContent = "Can't reach the HabitFlow server. Changes may not be saved until the connection is back.";
}

let redirecting = false;
function sessionExpired() {
  if (redirecting) return;
  redirecting = true;
  toast('Your session has ended. Redirecting to sign in…', 'warning');
  setTimeout(() => { location.href = '/login'; }, 1200);
}

/** The signed-in user's data, loaded from GET /api/state. */
const Store = (() => {
  let state = null;
  let loadedAt = 0;
  async function load() {
    const data = await Api.get('/api/state');
    Api.setCsrf(data.csrfToken);
    state = {
      user: data.user,
      profile: { name: data.user.name },
      settings: data.settings,
      habits: data.habits || [],
      completions: data.completions || {},
      achievements: data.achievements || {},
      inbox: data.inbox || [],
      reminderLog: loadReminderLog(data.user.id),
    };
    loadedAt = Date.now();
    cacheTheme();
    return state;
  }
  return { get: () => state, load, age: () => Date.now() - loadedAt };
})();
const S = () => Store.get();

/* Which reminders already fired today is device-specific, so that stays in this browser. */
const reminderKey = id => `habitflow:reminders:${id}`;
function loadReminderLog(userId) {
  try {
    const v = JSON.parse(localStorage.getItem(reminderKey(userId)) || 'null');
    if (v && isValidKey(v.date) && Array.isArray(v.fired)) return v;
  } catch (e) { /* storage unavailable */ }
  return { date: '', fired: [] };
}
function saveReminderLog() {
  try { localStorage.setItem(reminderKey(S().user.id), JSON.stringify(S().reminderLog)); } catch (e) { /* reminders may repeat */ }
}
/* The theme is cached locally so pages can apply it before the first paint (see theme.js). */
function cacheTheme() { try { localStorage.setItem(THEME_CACHE_KEY, S().settings.theme); } catch (e) { /* ignore */ } }

/** Browser-local date and timezone offset, sent with requests that create dated records. */
const clientDay = () => ({ today: todayKey(), tzOffset: new Date().getTimezoneOffset() });
/** The habit fields the server accepts. */
const habitPayload = h => ({
  name: h.name, description: h.description, category: h.category, customCategory: h.customCategory,
  icon: h.icon, color: h.color, frequency: h.frequency, scheduledDays: h.scheduledDays,
  timesPerWeek: h.timesPerWeek, target: h.target, reminderEnabled: h.reminderEnabled, reminderTime: h.reminderTime,
});
const apiFail = e => { if (e.status !== 401) toast(e.message, 'error', { duration: 6000 }); };

/* =========================================================
   5. Domain logic: schedules, streaks, statistics
   ========================================================= */
const activeHabits = () => S().habits.filter(h => !h.archived);
const findHabit = id => S().habits.find(h => h.id === id) || null;
const compOf = h => S().completions[h.id] || {};
const isDone = (h, key) => !!compOf(h)[key];
const categoryLabel = h => (h.category === 'custom' ? (h.customCategory || 'Custom') : (CATEGORIES.find(c => c.id === h.category) || {}).label || 'Custom');
const orderedDays = () => [0, 1, 2, 3, 4, 5, 6].map(i => (i + S().settings.weekStart) % 7);

/** Fixed-schedule check. Weekly-target habits have no fixed days. */
function isScheduledOn(h, key) {
  if (key < h.startDate) return false;
  if (h.frequency === 'daily') return true;
  if (h.frequency === 'specific') return h.scheduledDays.includes(dayOfWeek(key));
  return false;
}
/** Number of completions in the week starting at wStart (up to today). */
function weekCountFrom(h, wStart) {
  const comp = compOf(h), today = todayKey();
  let n = 0;
  for (let i = 0; i < 7; i++) {
    const k = addDays(wStart, i);
    if (k > today) break;
    if (k >= h.startDate && comp[k]) n++;
  }
  return n;
}
const weekCount = (h, key) => weekCountFrom(h, weekStartOf(key, S().settings.weekStart));
/** Should this habit appear in a day's to-do list? */
function isDueOn(h, key) {
  if (key < h.startDate) return false;
  if (h.frequency !== 'weekly') return isScheduledOn(h, key);
  return isDone(h, key) || weekCount(h, key) < h.timesPerWeek;
}
function frequencyLabel(h) {
  if (h.frequency === 'daily') return 'Every day';
  if (h.frequency === 'weekly') return `${h.timesPerWeek}× per week`;
  const d = h.scheduledDays.join(',');
  if (d === '1,2,3,4,5') return 'Weekdays';
  if (d === '0,6') return 'Weekends';
  return orderedDays().filter(x => h.scheduledDays.includes(x)).map(x => DAY_SHORT[x]).join(', ');
}

/**
 * Streaks.
 * Daily / specific-day habits: count consecutive *scheduled* days completed.
 * Non-scheduled days are skipped (never break a streak). Today, if not yet done,
 * doesn't break the streak because the day isn't over.
 * Weekly-target habits: consecutive weeks meeting the target (current week can't break it).
 */
function streakInfo(h) {
  return memo('streak:' + h.id, () => {
    const today = todayKey(), comp = compOf(h);
    let run = 0, longest = 0;
    if (h.frequency === 'weekly') {
      const ws = S().settings.weekStart, cur = weekStartOf(today, ws);
      for (let w = weekStartOf(h.startDate, ws); w <= cur; w = addDays(w, 7)) {
        if (weekCountFrom(h, w) >= h.timesPerWeek) { run++; longest = Math.max(longest, run); }
        else if (w !== cur) run = 0;
      }
      return { current: run, longest, unit: 'week' };
    }
    for (let k = h.startDate; k <= today; k = addDays(k, 1)) {
      if (!isScheduledOn(h, k)) continue;
      if (comp[k]) { run++; longest = Math.max(longest, run); }
      else if (k !== today) run = 0;
    }
    return { current: run, longest, unit: 'day' };
  });
}
const streakText = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/**
 * Consistency for a habit inside [from, to]. Today counts only once completed.
 * Returns { scheduled, completed, total, rate (0..1 | null) }.
 */
function performance(h, from, to) {
  return memo(`perf:${h.id}:${from}:${to}`, () => {
    const today = todayKey();
    if (to > today) to = today;
    const start = from > h.startDate ? from : h.startDate;
    const comp = compOf(h);
    let scheduled = 0, completed = 0, total = 0;
    if (start > to) return { scheduled, completed, total, rate: null };
    if (h.frequency !== 'weekly') {
      for (let k = start; k <= to; k = addDays(k, 1)) {
        const done = !!comp[k];
        if (done) total++;
        if (!isScheduledOn(h, k) || (k === today && !done)) continue;
        scheduled++;
        if (done) completed++;
      }
    } else {
      const ws = S().settings.weekStart, curWeek = weekStartOf(today, ws);
      for (let w = weekStartOf(start, ws); w <= to; w = addDays(w, 7)) {
        let days = 0, cnt = 0;
        for (let i = 0; i < 7; i++) {
          const k = addDays(w, i);
          if (k < start || k > to) continue;
          days++;
          if (comp[k]) cnt++;
        }
        total += cnt;
        let target = Math.ceil((h.timesPerWeek * days) / 7);
        if (w === curWeek && cnt < target) target = cnt; // week still in progress
        if (target <= 0) continue;
        scheduled += target;
        completed += Math.min(cnt, target);
      }
    }
    return { scheduled, completed, total, rate: scheduled ? completed / scheduled : null };
  });
}
function aggregateRate(habits, from, to) {
  let s = 0, c = 0, t = 0;
  for (const h of habits) { const p = performance(h, from, to); s += p.scheduled; c += p.completed; t += p.total; }
  return { scheduled: s, completed: c, total: t, rate: s ? c / s : null };
}

/** Completion status of a single calendar day for a set of habits. */
function dayStats(key, habits) {
  const today = todayKey();
  let scheduled = 0, done = 0;
  const doneHabits = [];
  for (const h of habits) {
    if (key < h.startDate) continue;
    const d = isDone(h, key);
    if (d) doneHabits.push(h);
    const counts = h.frequency === 'weekly'
      ? d || (key === today && weekCount(h, key) < h.timesPerWeek)
      : isScheduledOn(h, key);
    if (!counts) continue;
    scheduled++;
    if (d) done++;
  }
  let status;
  if (key > today) status = scheduled ? 'future' : 'none';
  else if (!scheduled) status = doneHabits.length ? 'full' : 'none';
  else if (done === scheduled) status = 'full';
  else if (key === today) status = done ? 'partial' : 'pending';
  else status = done ? 'partial' : 'missed';
  return { scheduled, done, doneHabits, status, pct: scheduled ? Math.round((done / scheduled) * 100) : null };
}
/** Aggregate day-level rate for [from,to]; today's unfinished items are not counted as misses. */
function periodRate(habits, from, to) {
  const today = todayKey();
  if (to > today) to = today;
  let s = 0, d = 0;
  for (let k = from; k <= to; k = addDays(k, 1)) {
    const st = dayStats(k, habits);
    if (k === today) { s += st.done; d += st.done; } else { s += st.scheduled; d += st.done; }
  }
  return { scheduled: s, done: d, pct: s ? Math.round((d / s) * 100) : null };
}
const earliestStart = habits => habits.reduce((m, h) => (h.startDate < m ? h.startDate : m), todayKey());
const totalCompletions = () => Object.values(S().completions).reduce((n, m) => n + Object.keys(m).length, 0);

/** Data that feeds achievements. */
function computeSummary() {
  return memo('summary', () => {
    const st = S(), active = activeHabits(), today = todayKey();
    let streak = 0;
    for (const h of st.habits) if (h.frequency !== 'weekly') streak = Math.max(streak, streakInfo(h).longest);
    let perfectDays = 0, run = 0, perfectRun = 0;
    for (let k = earliestStart(active); k <= today; k = addDays(k, 1)) {
      const ds = dayStats(k, active);
      if (!ds.scheduled) continue;
      if (ds.status === 'full') { perfectDays++; run++; perfectRun = Math.max(perfectRun, run); }
      else if (k !== today) run = 0;
    }
    let early = 0;
    for (const m of Object.values(st.completions)) {
      for (const [k, at] of Object.entries(m)) {
        const d = new Date(at);
        if (toKey(d) === k && d.getHours() < 8) { early = 1; break; }
      }
      if (early) break;
    }
    return { total: totalCompletions(), streak, perfectDays, perfectRun, early, active: active.length };
  });
}
function achievementProgress(a) {
  const v = computeSummary()[a.metric] || 0;
  return { value: Math.min(v, a.goal), goal: a.goal, done: v >= a.goal };
}
/** Unlocks newly earned achievements and saves them to the server. */
function evaluateAchievements(silent) {
  const st = S(), fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (st.achievements[a.id]) continue;
    if (achievementProgress(a).done) { st.achievements[a.id] = new Date().toISOString(); fresh.push(a); }
  }
  if (fresh.length) {
    Api.post('/api/achievements', { ids: fresh.map(a => a.id) })
      .then(map => { Object.assign(st.achievements, map); })
      .catch(() => { /* kept locally; re-sent the next time data is loaded */ });
  }
  if (!silent) {
    for (const a of fresh) {
      pushInbox('achievement', `Achievement unlocked: ${a.title}`, a.desc);
      toast(html`<strong>Achievement unlocked · ${a.title}</strong>${a.desc}`, 'achievement', { duration: 5000 });
    }
  }
  return fresh;
}
/** Adds an in-app notification locally and stores it on the server. */
function pushInbox(kind, title, body, habitId = null) {
  const st = S();
  const item = { id: uid(), kind, title: cleanText(title, 80), body: cleanText(body, 160), at: new Date().toISOString(), read: false, habitId };
  st.inbox.unshift(item);
  st.inbox = st.inbox.slice(0, 30);
  Api.post('/api/notifications', { kind, title: item.title, body: item.body, habitId })
    .then(saved => { Object.assign(item, saved); })
    .catch(() => { /* stays local for this session */ });
}

/* =========================================================
   6. UI primitives: toasts, modals, tooltip
   ========================================================= */
const TOAST_ICONS = { success: 'check', error: 'alert', warning: 'alert', info: 'info', achievement: 'trophy' };
function toast(message, type = 'info', opts = {}) {
  const box = $('#toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  setHTML(el, html`<span class="toast-ico">${icon(TOAST_ICONS[type] || 'info')}</span>
    <div class="toast-msg">${message}</div>
    ${opts.action ? html`<button type="button" class="toast-btn">${opts.action.label}</button>` : ''}
    <button type="button" class="toast-x" aria-label="Dismiss notification">${icon('x')}</button>`);
  let timer = null;
  const dismiss = () => {
    clearTimeout(timer);
    if (!el.isConnected || el.classList.contains('leaving')) return;
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 200);
  };
  const arm = () => { clearTimeout(timer); timer = setTimeout(dismiss, opts.duration || 4200); };
  el.querySelector('.toast-x').addEventListener('click', dismiss);
  if (opts.action) el.querySelector('.toast-btn').addEventListener('click', () => { opts.action.run(); dismiss(); });
  el.addEventListener('mouseenter', () => clearTimeout(timer));
  el.addEventListener('mouseleave', arm);
  box.appendChild(el);
  while (box.children.length > 4) box.firstElementChild.remove();
  arm();
}

const modalStack = [];
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
function openModal(content, { labelledBy = 'modal-title', wide = false, onClose } = {}) {
  hideTip();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  setHTML(overlay, html`<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="${labelledBy}">${content}</div>`);
  const entry = { overlay, prevFocus: document.activeElement, onClose };
  modalStack.push(entry);
  $('#modal-root').appendChild(overlay);
  document.body.classList.add('modal-open');
  overlay.addEventListener('mousedown', e => { if (e.target === overlay) closeModal(entry, false); });
  requestAnimationFrame(() => overlay.classList.add('open'));
  const first = overlay.querySelector('[autofocus]') || overlay.querySelector('.modal-body ' + FOCUSABLE) || overlay.querySelector(FOCUSABLE);
  if (first) first.focus();
  return entry;
}
function closeModal(entry = modalStack[modalStack.length - 1], result) {
  if (!entry) return;
  const i = modalStack.indexOf(entry);
  if (i === -1) return;
  modalStack.splice(i, 1);
  entry.overlay.remove();
  if (!modalStack.length) document.body.classList.remove('modal-open');
  if (entry.onClose) entry.onClose(result);
  if (entry.prevFocus && entry.prevFocus.isConnected) entry.prevFocus.focus();
}
const closeAllModals = () => { while (modalStack.length) closeModal(modalStack[modalStack.length - 1], false); };
function trapFocus(e) {
  const top = modalStack[modalStack.length - 1];
  const nodes = [...top.overlay.querySelectorAll(FOCUSABLE)].filter(n => n.offsetParent !== null);
  if (!nodes.length) return;
  const first = nodes[0], last = nodes[nodes.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  else if (!top.overlay.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
}
/** Promise-based confirmation dialog for destructive actions. */
function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false }) {
  return new Promise(resolve => {
    const entry = openModal(html`
      <div class="modal-head">
        <div class="confirm-ico ${danger ? 'danger' : ''}">${icon(danger ? 'alert' : 'info')}</div>
        <div><h2 id="confirm-title">${title}</h2></div>
      </div>
      <div class="modal-body"><p>${message}</p></div>
      <div class="modal-foot">
        <span class="spacer"></span>
        <button type="button" class="btn btn-ghost" data-action="modal-close" ${danger ? 'autofocus' : ''}>Cancel</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm ${danger ? '' : 'autofocus'}>${confirmLabel}</button>
      </div>`, { labelledBy: 'confirm-title', onClose: r => resolve(r === true) });
    entry.overlay.querySelector('[data-confirm]').addEventListener('click', () => closeModal(entry, true));
  });
}

let tipTarget = null;
function showTip(t) {
  const tip = $('#tooltip');
  tipTarget = t;
  tip.textContent = t.dataset.tip;
  tip.classList.add('show');
  const r = t.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  let top = r.top - h - 8;
  if (top < 8) top = r.bottom + 8;
  tip.style.top = `${top}px`;
  tip.style.left = `${clamp(r.left + r.width / 2 - w / 2, 8, window.innerWidth - w - 8)}px`;
}
function hideTip() { tipTarget = null; const tip = $('#tooltip'); if (tip) tip.classList.remove('show'); }

/* =========================================================
   7. Reusable rendering pieces (charts, badges, rows)
   ========================================================= */
const pageHead = (title, sub, actions) => html`
  <div class="page-head">
    <div><h2 class="page-title">${title}</h2><p class="page-sub">${sub}</p></div>
    ${actions ? html`<div class="page-actions">${actions}</div>` : ''}
  </div>`;

function flame(s, withTip = true) {
  const unit = s.unit === 'week' ? 'w' : 'd';
  const tip = `Current streak: ${streakText(s.current, s.unit)} · Best: ${streakText(s.longest, s.unit)}`;
  return html`<span class="flame ${s.current ? 'is-lit' : ''}" ${withTip ? html`data-tip="${tip}"` : ''} aria-label="${tip}">${icon('flame')}<b>${s.current}</b><small>${unit}</small></span>`;
}

function ring(pct, complete) {
  const size = 148, stroke = 12, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const off = c * (1 - clamp(pct, 0, 100) / 100);
  return html`<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle class="ring-track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/>
    <circle class="ring-fill ${complete ? 'complete' : ''}" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"
      stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
  </svg>`;
}

/** Vertical bar chart (completion %). items: { label, value: 0-100|null, tip, current } */
function barChart(items, { height = 160, label = 'Completion chart' } = {}) {
  const grid = [100, 50, 0];
  return html`<div class="bar-chart" style="--h:${height}px" role="group" aria-label="${label}">
    <div class="bc-axis" aria-hidden="true">${grid.map(v => html`<span style="top:${100 - v}%">${v}%</span>`)}</div>
    <div class="bc-plot">
      <div class="bc-grid" aria-hidden="true">${grid.map(v => html`<i class="${v === 0 ? 'base' : ''}" style="top:${100 - v}%"></i>`)}</div>
      <div class="bc-cols">${items.map(it => html`
        <div class="bc-col ${it.current ? 'is-current' : ''}" tabindex="0" data-tip="${it.tip}" aria-label="${it.tip}">
          <div class="bc-track">
            ${it.value === null ? html`<span class="bc-na">–</span>` : html`<div class="bc-bar" style="height:${it.value}%"></div>`}
            ${it.current && it.value !== null ? html`<span class="bc-val" style="bottom:${it.value}%">${it.value}%</span>` : ''}
          </div>
          <span class="bc-label">${it.label}</span>
        </div>`)}
      </div>
    </div>
  </div>`;
}

/** Line chart: SVG path stretched to the plot box; labels and hover targets are HTML. */
function lineChart(points, { label = 'Trend' } = {}) {
  const n = points.length;
  const X = i => ((i + 0.5) / n) * 1000;          // viewBox x (0..1000)
  const Y = v => 4 + (100 - v) * 0.92;            // viewBox y / % from top (0..100)
  let line = '', area = '', seg = [];
  const flush = () => {
    if (seg.length > 1) {
      const pts = seg.map(p => `${p[0].toFixed(1)},${p[1].toFixed(2)}`).join('L');
      line += `M${pts}`;
      area += `M${seg[0][0].toFixed(1)},96L${pts}L${seg[seg.length - 1][0].toFixed(1)},96Z`;
    }
    seg = [];
  };
  points.forEach((p, i) => { if (p.value === null) flush(); else seg.push([X(i), Y(p.value)]); });
  flush();
  const grid = [100, 75, 50, 25, 0];
  const ticks = Math.min(n, 6);
  const tickIdx = [...new Set(Array.from({ length: ticks }, (_, j) => (ticks === 1 ? 0 : Math.round((j * (n - 1)) / (ticks - 1)))))];
  const showDots = n <= 14;
  return html`<div class="line-chart" role="img" aria-label="${label}">
    <div class="lc-y" aria-hidden="true">${grid.map(v => html`<span style="top:${Y(v)}%">${v}%</span>`)}</div>
    <div class="lc-plot">
      ${grid.map(v => html`<i class="lc-grid ${v === 0 ? 'base' : ''}" style="top:${Y(v)}%"></i>`)}
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        <path class="lc-area" d="${area || 'M0,0'}"/><path class="lc-line" d="${line || 'M0,0'}"/>
      </svg>
      ${points.map((p, i) => html`<div class="lc-hit" style="left:${(i / n) * 100}%;width:${100 / n}%" data-tip="${p.tip}">
        ${p.value === null ? '' : html`<span class="lc-dot ${showDots ? 'show' : ''}" style="top:${Y(p.value)}%"></span>`}</div>`)}
    </div>
    <div class="lc-x" aria-hidden="true">${tickIdx.map((i, j) => html`<span class="${j === 0 && tickIdx.length > 1 ? 'first' : ''} ${j === tickIdx.length - 1 && tickIdx.length > 1 ? 'last' : ''}" style="left:${tickIdx.length > 1 && j === 0 ? 0 : tickIdx.length > 1 && j === tickIdx.length - 1 ? 100 : X(i) / 10}%">${points[i].label}</span>`)}</div>
  </div>`;
}

function emptyState({ iconName = 'sparkles', title, text, actions = '', compact = false }) {
  return html`<div class="empty ${compact ? 'compact' : ''}">
    <div class="empty-ico">${icon(iconName)}</div>
    <h3>${title}</h3><p>${text}</p>
    ${actions ? html`<div class="row">${actions}</div>` : ''}
  </div>`;
}

/** Row used in Today's list and the calendar day panel. */
function habitRow(h, key, { showEdit = true, status = null } = {}) {
  const done = isDone(h, key);
  const future = key > todayKey();
  const meta = [];
  if (h.target) meta.push(html`<span>${h.target}</span>`);
  meta.push(html`<span>${categoryLabel(h)}</span>`);
  if (h.frequency === 'weekly') meta.push(html`<span>${weekCount(h, key)}/${h.timesPerWeek} this week</span>`);
  if (h.reminderEnabled && !status) meta.push(html`<span>${icon('clock')}${fmtTime(h.reminderTime)}</span>`);
  const joined = meta.map((m, i) => (i ? html`<i class="dot-sep" aria-hidden="true"></i>${m}` : m));
  return html`<li class="habit-row ${done ? 'is-done' : ''}" style="--hc:${h.color}">
    <button type="button" class="check" data-action="toggle" data-id="${h.id}" data-date="${key}" data-fk="toggle-${h.id}-${key}"
      aria-pressed="${done ? 'true' : 'false'}" ${future ? 'disabled' : ''}
      aria-label="${future ? `${h.name} (upcoming)` : done ? `Undo completion of ${h.name}` : `Mark ${h.name} as complete`}"
      data-tip="${future ? 'Future dates cannot be completed yet' : done ? 'Undo' : 'Mark complete'}">${icon('check')}</button>
    <span class="chip-icon sm">${icon(h.icon)}</span>
    <div class="hr-main"><div class="hr-name">${h.name}</div><div class="hr-meta">${joined}</div></div>
    ${status || flame(streakInfo(h))}
    ${showEdit ? html`<button type="button" class="btn-icon sm hr-edit" data-action="edit-habit" data-id="${h.id}" aria-label="Edit ${h.name}" data-tip="Edit">${icon('edit')}</button>` : ''}
  </li>`;
}

function upcomingReminders() {
  const now = new Date(), today = toKey(now), mins = now.getHours() * 60 + now.getMinutes();
  return activeHabits()
    .filter(h => h.reminderEnabled && isValidTime(h.reminderTime) && isDueOn(h, today) && !isDone(h, today) && timeToMinutes(h.reminderTime) >= mins)
    .sort((a, b) => a.reminderTime.localeCompare(b.reminderTime));
}

/* =========================================================
   8. UI state (not persisted) & views
   ========================================================= */
const ui = {
  view: 'dashboard',
  query: '',
  category: 'all',
  status: 'all',
  sort: 'name',
  calMonth: monthStartOf(todayKey()),
  calSelected: todayKey(),
  calHabit: 'all',
  statsRange: '30',
  bellOpen: false,
};

function motivation(done, total) {
  if (!total) return ['Rest day', 'Nothing is scheduled for today. Recharge, or add a new habit.'];
  const p = done / total;
  if (p === 0) return ['Fresh start', 'Pick the easiest habit on your list and begin.'];
  if (p < 0.5) return ['Good start', "You're on your way. Keep the momentum going."];
  if (p < 1) return ['Almost there', `Only ${total - done} to go. Finish strong!`];
  return ['Perfect day!', 'Every habit is done. Your streaks thank you.'];
}
const dailyQuote = () => QUOTES[(diffDays('2024-01-01', todayKey()) % QUOTES.length + QUOTES.length) % QUOTES.length];

/* ---------- Dashboard ---------- */
function renderDashboard() {
  const st = S(), today = todayKey(), habits = activeHabits();
  const due = habits.filter(h => isDueOn(h, today));
  const doneToday = due.filter(h => isDone(h, today)).length;
  const pending = due.length - doneToday;
  const todayPct = pctOf(doneToday, due.length);
  const dayHabits = habits.filter(h => h.frequency !== 'weekly');
  const bestPool = dayHabits.length ? dayHabits : habits;
  const best = bestPool.map(h => ({ h, s: streakInfo(h) })).sort((a, b) => b.s.current - a.s.current || b.s.longest - a.s.longest)[0];
  const cur30 = aggregateRate(habits, addDays(today, -29), today);
  const prev30 = aggregateRate(habits, addDays(today, -59), addDays(today, -30));
  const overall = cur30.rate === null ? null : Math.round(cur30.rate * 100);
  // Only compare with the previous 30 days when at least a week of history exists there.
  const prevHasData = diffDays(earliestStart(habits), addDays(today, -30)) >= 7;
  const delta = overall !== null && prev30.rate !== null && prevHasData ? overall - Math.round(prev30.rate * 100) : null;
  const archivedCount = st.habits.length - habits.length;
  const catCount = new Set(habits.map(categoryLabel)).size;

  const stat = (label, ico, cls, value, foot) => html`<div class="card stat-card">
      <div class="stat-top"><span class="stat-label">${label}</span><span class="stat-ico ${cls}">${icon(ico)}</span></div>
      <div class="stat-value">${value}</div><div class="stat-foot">${foot}</div></div>`;

  const stats = html`<div class="stat-grid">
    ${stat('Total Habits', 'layers', 'primary', habits.length, archivedCount ? `${plural(catCount, 'category', 'categories')} · ${archivedCount} archived` : plural(catCount, 'category', 'categories'))}
    ${stat('Completed Today', 'check', 'success', html`${doneToday}<small>/ ${due.length}</small>`, html`<div class="meter" style="flex:1;--hc:var(--success)"><span style="width:${todayPct}%"></span></div>`)}
    ${stat('Pending', 'clock', 'warning', pending, pending ? 'still due today' : due.length ? 'all caught up' : 'nothing scheduled')}
    ${stat('Current Best Streak', 'flame', 'flame', best ? html`${best.s.current}<small>${best.s.unit === 'week' ? 'wks' : 'days'}</small>` : '0', best && best.s.current ? best.h.name : 'Complete a habit to start')}
    ${stat('Overall Completion', 'trend', 'primary', overall === null ? '—' : html`${overall}<small>%</small>`,
      html`${delta !== null ? html`<span class="delta ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}%</span>` : ''} last 30 days`)}
  </div>`;

  if (!habits.length) {
    return html`${stats}<div class="card">${emptyState({
      iconName: 'sparkles', title: 'No active habits yet',
      text: 'Create your first habit to start tracking streaks, progress and achievements. You can also load the sample habits to explore.',
      actions: html`<button type="button" class="btn btn-primary" data-action="add-habit">${icon('plus')}Create a habit</button>
        <button type="button" class="btn btn-secondary" data-action="restore-sample">${icon('refresh')}Load sample habits</button>`,
    })}</div>`;
  }

  // Today's list: pending first, then completed
  const sorted = [...due].sort((a, b) => isDone(a, today) - isDone(b, today));
  const notToday = habits.length - due.length;
  const todayCard = html`<section class="card" aria-labelledby="today-title">
    <div class="card-head">
      <div><h3 class="card-title" id="today-title">Today's habits</h3><p class="card-sub">${due.length ? `${doneToday} of ${due.length} completed` : 'Nothing scheduled today'}</p></div>
      <a class="btn btn-ghost btn-sm" href="#/habits">View all ${icon('chevronRight')}</a>
    </div>
    ${due.length ? html`<ul class="habit-list">${sorted.map(h => habitRow(h, today))}</ul>`
      : emptyState({ iconName: 'sun', title: 'A free day', text: 'None of your habits are scheduled for today.', compact: true })}
    ${notToday ? html`<p class="list-foot">${plural(notToday, 'habit')} not scheduled today${habits.some(h => h.frequency === 'weekly' && !isDueOn(h, today)) ? ' (or weekly target met)' : ''}.</p>` : ''}
  </section>`;

  // Weekly activity (last 7 days)
  const week = [];
  let wkDone = 0, bestDay = null;
  for (let i = 6; i >= 0; i--) {
    const k = addDays(today, -i), ds = dayStats(k, habits);
    wkDone += ds.done;
    if (ds.pct !== null && (!bestDay || ds.pct > bestDay.pct)) bestDay = { k, pct: ds.pct };
    week.push({ label: i === 0 ? 'Today' : DAY_SHORT[dayOfWeek(k)], value: ds.pct, current: i === 0,
      tip: `${fmtDate(k, { weekday: 'short', month: 'short', day: 'numeric' })} · ${ds.done}/${ds.scheduled} habits${ds.pct === null ? '' : ` · ${ds.pct}%`}` });
  }
  const wkRate = periodRate(habits, addDays(today, -6), today);
  const weeklyCard = html`<section class="card" aria-labelledby="weekly-title">
    <div class="card-head"><div><h3 class="card-title" id="weekly-title">Weekly activity</h3><p class="card-sub">Daily completion rate, last 7 days</p></div>
      <a class="btn btn-ghost btn-sm" href="#/stats">Statistics ${icon('chevronRight')}</a></div>
    ${barChart(week, { label: 'Completion rate for the last 7 days' })}
    <div class="chart-foot">
      <div><b>${wkRate.pct === null ? '—' : wkRate.pct + '%'}</b><span>7-day average</span></div>
      <div><b>${wkDone}</b><span>Check-ins this week</span></div>
      <div><b>${bestDay ? DAY_LONG[dayOfWeek(bestDay.k)] : '—'}</b><span>Best day${bestDay ? ` (${bestDay.pct}%)` : ''}</span></div>
    </div>
  </section>`;

  // Completion summary for the current week
  const ws = st.settings.weekStart, wStart = weekStartOf(today, ws);
  const summaryRows = habits.map(h => {
    let expected = 0, done = 0;
    if (h.frequency === 'weekly') { expected = h.timesPerWeek; done = Math.min(weekCountFrom(h, wStart), expected); }
    else {
      for (let i = 0; i < 7; i++) {
        const k = addDays(wStart, i);
        if (isScheduledOn(h, k)) { expected++; if (isDone(h, k)) done++; }
      }
    }
    return { h, expected, done };
  }).filter(r => r.expected > 0);
  const summaryCard = html`<section class="card" aria-labelledby="summary-title">
    <div class="card-head"><div><h3 class="card-title" id="summary-title">Habit completion summary</h3><p class="card-sub">This week · ${fmtShort(wStart)} – ${fmtShort(addDays(wStart, 6))}</p></div></div>
    ${summaryRows.length ? summaryRows.map(r => html`<div class="summary-row" style="--hc:${r.h.color}">
        <div class="sr-name"><span class="chip-icon sm">${icon(r.h.icon)}</span><span>${r.h.name}</span></div>
        <div class="meter" role="progressbar" aria-label="${r.h.name} weekly progress" aria-valuemin="0" aria-valuemax="${r.expected}" aria-valuenow="${r.done}"><span style="width:${pctOf(r.done, r.expected)}%"></span></div>
        <div class="sr-val">${r.done}/${r.expected}</div></div>`)
      : html`<p class="muted">No habits are scheduled this week.</p>`}
  </section>`;

  // Side column
  const [mTitle, mText] = motivation(doneToday, due.length);
  const progressCard = html`<section class="card progress-card" aria-labelledby="progress-title">
    <div class="card-head" style="width:100%;margin-bottom:0"><div style="text-align:left"><h3 class="card-title" id="progress-title">Daily progress</h3><p class="card-sub">${fmtDate(today, { weekday: 'long', month: 'short', day: 'numeric' })}</p></div></div>
    <div class="ring-wrap" role="img" aria-label="${todayPct}% of today's habits completed">${ring(todayPct, due.length > 0 && doneToday === due.length)}
      <div class="ring-center"><b>${todayPct}%</b><span>${doneToday} of ${due.length} done</span></div></div>
    <p class="motivation"><strong>${mTitle}</strong>${mText}</p>
    <div class="quote">“${dailyQuote()}”</div>
  </section>`;

  const upcoming = upcomingReminders();
  const remindersCard = html`<section class="card" aria-labelledby="rem-title">
    <div class="card-head"><div><h3 class="card-title" id="rem-title">Upcoming reminders</h3><p class="card-sub">Later today</p></div>
      <a class="btn btn-ghost btn-sm" href="#/settings">Manage</a></div>
    ${upcoming.length ? html`<ul class="mini-list">${upcoming.slice(0, 4).map(h => html`<li class="mini-item" style="--hc:${h.color}">
        <span class="chip-icon sm">${icon(h.icon)}</span>
        <div class="mi-main"><div class="mi-title">${h.name}</div><div class="mi-sub">${h.target || categoryLabel(h)}</div></div>
        <span class="time-badge">${fmtTime(h.reminderTime)}</span></li>`)}</ul>`
      : emptyState({ iconName: 'bell', title: 'No more reminders today', text: 'Enable reminders on a habit to get nudged at the right time.', compact: true })}
  </section>`;

  const unlocked = ACHIEVEMENTS.filter(a => st.achievements[a.id]).sort((a, b) => st.achievements[b.id].localeCompare(st.achievements[a.id]));
  const next = ACHIEVEMENTS.find(a => !st.achievements[a.id]);
  const nextP = next ? achievementProgress(next) : null;
  const achCard = html`<section class="card" aria-labelledby="ach-title">
    <div class="card-head"><div><h3 class="card-title" id="ach-title">Recent achievements</h3><p class="card-sub">${unlocked.length} of ${ACHIEVEMENTS.length} unlocked</p></div>
      <a class="btn btn-ghost btn-sm" href="#/stats">All</a></div>
    ${unlocked.length ? html`<ul class="mini-list">${unlocked.slice(0, 3).map(a => html`<li class="mini-item">
        <span class="badge-ico">${icon(a.icon)}</span>
        <div class="mi-main"><div class="mi-title">${a.title}</div><div class="mi-sub">${a.desc}</div></div>
        <span class="muted" style="font-size:11.5px;white-space:nowrap">${relTime(st.achievements[a.id])}</span></li>`)}</ul>`
      : html`<p class="muted">Complete habits to earn your first badge.</p>`}
    ${next ? html`<div class="next-goal"><span>Next: <strong>${next.title}</strong> — ${next.desc}</span>
        <div class="meter" role="progressbar" aria-label="Progress to ${next.title}" aria-valuemin="0" aria-valuemax="${nextP.goal}" aria-valuenow="${nextP.value}"><span style="width:${pctOf(nextP.value, nextP.goal)}%"></span></div>
        <span class="muted">${nextP.value} / ${nextP.goal}</span></div>` : ''}
  </section>`;

  return html`${stats}
    <div class="dash-cols">
      <div class="stack">${todayCard}${weeklyCard}${summaryCard}</div>
      <div class="stack dash-side">${progressCard}${remindersCard}${achCard}</div>
    </div>`;
}

/* ---------- My Habits ---------- */
function filteredHabits() {
  const today = todayKey(), q = ui.query.trim().toLowerCase();
  let list = ui.status === 'archived' ? S().habits.filter(h => h.archived) : activeHabits();
  if (q) list = list.filter(h => h.name.toLowerCase().includes(q));
  if (ui.category !== 'all') list = list.filter(h => h.category === ui.category);
  if (ui.status === 'completed') list = list.filter(h => isDone(h, today));
  if (ui.status === 'pending') list = list.filter(h => isDueOn(h, today) && !isDone(h, today));
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  const rate = h => { const r = performance(h, addDays(today, -29), today).rate; return r === null ? -1 : r; };
  const sorters = {
    name: byName,
    'name-desc': (a, b) => byName(b, a),
    streak: (a, b) => streakInfo(b).current - streakInfo(a).current || streakInfo(b).longest - streakInfo(a).longest || byName(a, b),
    consistency: (a, b) => rate(b) - rate(a) || byName(a, b),
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  };
  return [...list].sort(sorters[ui.sort] || byName);
}

function weekDots(h) {
  const today = todayKey();
  return html`<div class="hc-week" aria-label="Last 7 days">${Array.from({ length: 7 }, (_, j) => {
    const k = addDays(today, j - 6), done = isDone(h, k);
    const sched = h.frequency === 'weekly' ? k >= h.startDate : isScheduledOn(h, k);
    let cls = 'off', label = 'Not scheduled';
    if (done) { cls = 'done'; label = 'Completed'; }
    else if (k === today && isDueOn(h, k)) { cls = 'pending'; label = 'Due today'; }
    else if (sched && h.frequency !== 'weekly' && k < today) { cls = 'missed'; label = 'Missed'; }
    else if (sched && h.frequency === 'weekly') { cls = 'off'; label = 'Optional'; }
    return html`<div class="wd ${cls} ${k === today ? 'today' : ''}" data-tip="${fmtDate(k, { weekday: 'short', month: 'short', day: 'numeric' })} · ${label}">
      <i>${done ? icon('check') : ''}</i>${DAY_SHORT[dayOfWeek(k)].slice(0, 2)}</div>`;
  })}</div>`;
}

function habitCard(h) {
  const today = todayKey(), s = streakInfo(h), done = isDone(h, today), due = isDueOn(h, today);
  const p = performance(h, addDays(today, -29), today);
  const unit = s.unit === 'week' ? 'wk' : 'd';
  return html`<article class="card habit-card ${h.archived ? 'is-archived' : ''}" style="--hc:${h.color}" aria-labelledby="hc-${h.id}">
    <div class="hc-top">
      <span class="chip-icon lg">${icon(h.icon)}</span>
      <div class="hc-title"><h3 id="hc-${h.id}">${h.name}</h3><p>${categoryLabel(h)} · ${frequencyLabel(h)}</p></div>
      ${h.archived ? html`<span class="status-pill pill-neutral">${icon('archive')}Archived</span>`
        : html`<button type="button" class="check" data-action="toggle" data-id="${h.id}" data-date="${today}" data-fk="toggle-${h.id}-${today}"
            aria-pressed="${done ? 'true' : 'false'}" aria-label="${done ? `Undo today's completion of ${h.name}` : `Mark ${h.name} complete for today`}"
            data-tip="${done ? 'Completed today · click to undo' : due ? 'Mark complete for today' : 'Not scheduled today · complete anyway'}">${icon('check')}</button>`}
    </div>
    ${h.description ? html`<p class="hc-desc">${h.description}</p>` : ''}
    <div class="hc-tags">
      ${h.target ? html`<span class="chip">${icon('target')}${h.target}</span>` : ''}
      ${h.reminderEnabled ? html`<span class="chip">${icon('bell')}${fmtTime(h.reminderTime)}</span>` : ''}
      ${!h.archived && done ? html`<span class="chip" style="background:var(--success-soft);color:var(--success)">${icon('check')}Done today</span>` : ''}
      ${!h.archived && !done && due ? html`<span class="chip" style="background:var(--warning-soft);color:var(--warning)">${icon('clock')}Due today</span>` : ''}
    </div>
    ${weekDots(h)}
    <div class="hc-stats">
      <div><span>Current</span><b>${icon('flame')}${s.current}${unit}</b></div>
      <div><span>Longest</span><b>${s.longest}${unit}</b></div>
      <div><span>30-day rate</span><b>${p.rate === null ? '—' : Math.round(p.rate * 100) + '%'}</b></div>
    </div>
    <div class="hc-actions">
      ${h.archived
        ? html`<button type="button" class="btn btn-secondary btn-sm" data-action="unarchive" data-id="${h.id}">${icon('restore')}Restore</button>`
        : html`<button type="button" class="btn btn-secondary btn-sm" data-action="edit-habit" data-id="${h.id}">${icon('edit')}Edit</button>
               <button type="button" class="btn btn-ghost btn-sm" data-action="archive" data-id="${h.id}">${icon('archive')}Archive</button>`}
      <span class="spacer"></span>
      <span class="muted" style="font-size:12px">${plural(Object.keys(compOf(h)).length, 'check-in')}</span>
      <button type="button" class="btn-icon sm" data-action="delete" data-id="${h.id}" aria-label="Delete ${h.name}" data-tip="Delete">${icon('trash')}</button>
    </div>
  </article>`;
}

function renderHabits() {
  const st = S(), today = todayKey(), active = activeHabits();
  const list = filteredHabits();
  const counts = {
    all: active.length,
    completed: active.filter(h => isDone(h, today)).length,
    pending: active.filter(h => isDueOn(h, today) && !isDone(h, today)).length,
    archived: st.habits.length - active.length,
  };
  const statusBtn = (id, label) => html`<button type="button" data-action="set-status" data-status="${id}" data-fk="status-${id}" aria-pressed="${ui.status === id ? 'true' : 'false'}">${label}<span class="count">${counts[id]}</span></button>`;
  const filtersActive = ui.query || ui.category !== 'all' || ui.status !== 'all';
  return html`${pageHead('My Habits', `${plural(active.length, 'active habit')}${counts.archived ? ` · ${counts.archived} archived` : ''}`,
      html`<button type="button" class="btn btn-primary" data-action="add-habit">${icon('plus')}Add habit</button>`)}
    <div class="toolbar" role="toolbar" aria-label="Filter and sort habits">
      <div class="segmented" role="group" aria-label="Status filter">
        ${statusBtn('all', 'All')}${statusBtn('completed', 'Completed')}${statusBtn('pending', 'Pending')}${statusBtn('archived', 'Archived')}
      </div>
      <label class="sr-only" for="filter-category">Category</label>
      <select class="select sm" id="filter-category">
        <option value="all">All categories</option>
        ${CATEGORIES.map(c => html`<option value="${c.id}" ${ui.category === c.id ? 'selected' : ''}>${c.label}</option>`)}
      </select>
      <label class="sr-only" for="filter-sort">Sort by</label>
      <select class="select sm" id="filter-sort">
        ${[['name', 'Name (A–Z)'], ['name-desc', 'Name (Z–A)'], ['streak', 'Current streak'], ['consistency', 'Consistency'], ['newest', 'Newest first']]
          .map(([v, l]) => html`<option value="${v}" ${ui.sort === v ? 'selected' : ''}>Sort: ${l}</option>`)}
      </select>
      ${ui.query ? html`<span class="search-chip">Search: “${ui.query}”<button type="button" data-action="clear-search" aria-label="Clear search">${icon('x')}</button></span>` : ''}
      ${filtersActive ? html`<button type="button" class="btn btn-ghost btn-sm" data-action="clear-filters">Reset filters</button>` : ''}
    </div>
    ${list.length
      ? html`<div class="habit-grid">${list.map(habitCard)}
          ${ui.status !== 'archived' ? html`<button type="button" class="add-card" data-action="add-habit"><span class="chip-icon lg">${icon('plus')}</span>Add a new habit</button>` : ''}</div>`
      : html`<div class="card">${!st.habits.length
          ? emptyState({ iconName: 'sparkles', title: 'Start your first habit', text: 'Habits you create will appear here with their streaks and weekly progress.',
              actions: html`<button type="button" class="btn btn-primary" data-action="add-habit">${icon('plus')}Create a habit</button><button type="button" class="btn btn-secondary" data-action="restore-sample">Load sample habits</button>` })
          : ui.status === 'archived' && !ui.query && ui.category === 'all'
            ? emptyState({ iconName: 'archive', title: 'No archived habits', text: 'Archive habits you want to pause. Their history is kept safe.' })
            : emptyState({ iconName: 'search', title: 'No habits match', text: 'Try a different search term, category or status filter.',
                actions: html`<button type="button" class="btn btn-secondary" data-action="clear-filters">Reset filters</button>` })}</div>`}`;
}

/* ---------- Calendar ---------- */
const STATUS_TEXT = { full: 'All completed', partial: 'Partially completed', missed: 'Missed', pending: 'Pending', future: 'Upcoming', none: 'Nothing scheduled' };

function calHabits() {
  if (ui.calHabit !== 'all') {
    const h = findHabit(ui.calHabit);
    if (h && !h.archived) return [h];
    ui.calHabit = 'all';
  }
  return activeHabits();
}

function renderCalendar() {
  const today = todayKey(), ws = S().settings.weekStart, habits = calHabits();
  const first = ui.calMonth, last = addDays(addMonths(first, 1), -1);
  const gridStart = weekStartOf(first, ws);
  const gridEnd = addDays(weekStartOf(last, ws), 6);
  const cells = [];
  for (let k = gridStart; k <= gridEnd; k = addDays(k, 1)) {
    const ds = dayStats(k, habits), outside = k.slice(0, 7) !== first.slice(0, 7);
    const shown = ds.doneHabits.slice(0, 5);
    const label = `${fmtDate(k, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}: ${ds.scheduled ? `${ds.done} of ${ds.scheduled} completed, ` : ''}${STATUS_TEXT[ds.status]}`;
    cells.push(html`<button type="button" class="cal-cell is-${ds.status} ${outside ? 'is-outside' : ''} ${k === today ? 'is-today' : ''} ${k === ui.calSelected ? 'is-selected' : ''}"
        data-action="cal-select" data-date="${k}" data-fk="cal-${k}" aria-label="${label}" aria-pressed="${k === ui.calSelected ? 'true' : 'false'}" ${k === today ? 'aria-current="date"' : ''}>
      <span class="cal-num">${Number(k.slice(8))}</span>
      ${shown.length ? html`<span class="cal-dots" aria-hidden="true">${shown.map(h => html`<i style="--hc:${h.color}"></i>`)}${ds.doneHabits.length > 5 ? html`<em>+${ds.doneHabits.length - 5}</em>` : ''}</span>` : ''}
      ${ds.scheduled && ds.status !== 'none' ? html`<span class="cal-frac" aria-hidden="true">${ds.status === 'full' ? icon('check') : ''}${ds.status === 'future' ? html`${ds.scheduled}<span class="lbl">&nbsp;planned</span>` : `${ds.done}/${ds.scheduled}`}</span>` : ''}
    </button>`);
  }
  const monthLabel = fmtDate(first, { month: 'long', year: 'numeric' });
  const monthRate = periodRate(habits, first > earliestStart(habits) ? first : earliestStart(habits), last < today ? last : today);

  return html`${pageHead('Calendar', 'Review your history day by day. Click a date to see and update its habits.')}
    <div class="cal-layout">
      <section class="card" aria-labelledby="cal-month-label">
        <div class="cal-head">
          <button type="button" class="btn-icon outlined" data-action="cal-prev" aria-label="Previous month" data-fk="cal-prev">${icon('chevronLeft')}</button>
          <button type="button" class="btn-icon outlined" data-action="cal-next" aria-label="Next month" data-fk="cal-next">${icon('chevronRight')}</button>
          <h3 class="cal-month" id="cal-month-label" aria-live="polite">${monthLabel}</h3>
          <button type="button" class="btn btn-secondary btn-sm" data-action="cal-today" data-fk="cal-today">${icon('calendar')}Today</button>
          <label class="sr-only" for="cal-habit">Show habit</label>
          <select class="select sm" id="cal-habit">
            <option value="all">All habits</option>
            ${activeHabits().map(h => html`<option value="${h.id}" ${ui.calHabit === h.id ? 'selected' : ''}>${h.name}</option>`)}
          </select>
        </div>
        <div class="cal-weekdays" aria-hidden="true">${orderedDays().map(d => html`<span>${DAY_SHORT[d]}</span>`)}</div>
        <div class="cal-grid" role="group" aria-label="${monthLabel}">${cells}</div>
        <div class="legend" aria-label="Legend">
          <span><i class="lg-full"></i>All done</span><span><i class="lg-partial"></i>Partial</span>
          <span><i class="lg-missed"></i>Missed</span><span><i class="lg-future"></i>Upcoming</span><span><i class="lg-today"></i>Today</span>
          <span class="spacer"></span>
          <span class="muted">Month completion: <strong style="color:var(--text)">${monthRate.pct === null ? '—' : monthRate.pct + '%'}</strong></span>
        </div>
      </section>
      ${renderDayPanel(habits)}
    </div>`;
}

function renderDayPanel(habits) {
  const key = ui.calSelected, today = todayKey(), future = key > today;
  const ds = dayStats(key, habits);
  const relevant = habits.filter(h => key >= h.startDate && (isScheduledOn(h, key) || h.frequency === 'weekly' || isDone(h, key)));
  const off = habits.filter(h => key >= h.startDate && !relevant.includes(h));
  const notStarted = habits.filter(h => key < h.startDate).length;
  const statusFor = h => {
    const done = isDone(h, key), at = compOf(h)[key];
    if (done) {
      const sameDay = at && toKey(new Date(at)) === key;
      const bonus = h.frequency !== 'weekly' && !isScheduledOn(h, key);
      return html`<span class="status-pill pill-success">${icon('check')}${bonus ? 'Bonus' : sameDay ? fmtClock(at) : 'Done'}</span>`;
    }
    if (h.frequency === 'weekly') return html`<span class="status-pill pill-neutral">${future ? 'Flexible' : 'Optional'}</span>`;
    if (future) return html`<span class="status-pill pill-neutral">Upcoming</span>`;
    if (key === today) return html`<span class="status-pill pill-warning">Pending</span>`;
    return html`<span class="status-pill pill-danger">Missed</span>`;
  };
  const pill = { full: 'pill-success', partial: 'pill-warning', missed: 'pill-danger', pending: 'pill-warning', future: 'pill-neutral', none: 'pill-neutral' }[ds.status];
  return html`<aside class="card day-panel" aria-labelledby="day-title">
    <div class="card-head">
      <div><h3 class="card-title" id="day-title">${fmtDate(key, { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
        <p class="card-sub">${key === today ? 'Today' : future ? `In ${plural(diffDays(today, key), 'day')}` : `${plural(diffDays(key, today), 'day')} ago`}</p></div>
      <span class="status-pill ${pill}">${STATUS_TEXT[ds.status]}</span>
    </div>
    ${ds.scheduled ? html`<div class="day-summary"><b>${ds.done}/${ds.scheduled}</b>
        <div class="meter" style="--hc:${ds.status === 'full' ? 'var(--success)' : 'var(--primary)'}"><span style="width:${ds.pct || 0}%"></span></div>
        <span class="muted">${ds.pct}%</span></div>` : ''}
    ${relevant.length ? html`<ul class="day-list">${relevant.map(h => habitRow(h, key, { showEdit: false, status: statusFor(h) }))}</ul>`
      : emptyState({ iconName: 'calendar', title: notStarted && !off.length ? 'Before your habits started' : 'Nothing scheduled', text: notStarted && !off.length ? 'Your habits were created after this date.' : 'No habits are scheduled for this day.', compact: true })}
    ${off.length ? html`<p class="day-note">Not scheduled: ${off.map(h => h.name).join(', ')}</p>` : ''}
    ${future ? html`<p class="day-note">Future days can be viewed but not completed.</p>` : key < today && relevant.length ? html`<p class="day-note">Forgot to log something? You can update past days here.</p>` : ''}
  </aside>`;
}

/* ---------- Statistics ---------- */
function statsWindow() {
  const today = todayKey(), habits = activeHabits();
  if (ui.statsRange === 'all') return { from: earliestStart(habits), to: today };
  return { from: addDays(today, -(Number(ui.statsRange) - 1)), to: today };
}

function renderStats() {
  const st = S(), today = todayKey(), habits = activeHabits();
  const ranges = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['all', 'All time']];
  const rangeCtl = html`<div class="segmented" role="group" aria-label="Date range">${ranges.map(([v, l]) =>
    html`<button type="button" data-action="stats-range" data-range="${v}" data-fk="range-${v}" aria-pressed="${ui.statsRange === v ? 'true' : 'false'}">${l}</button>`)}</div>`;
  if (!habits.length) {
    return html`${pageHead('Statistics', 'Insights into your consistency and progress.', rangeCtl)}
      <div class="card">${emptyState({ iconName: 'chart', title: 'No data to analyze yet', text: 'Add a habit and complete it for a few days to unlock trends and insights.',
        actions: html`<button type="button" class="btn btn-primary" data-action="add-habit">${icon('plus')}Add habit</button>` })}</div>`;
  }
  const { from, to } = statsWindow();
  const rangeDays = diffDays(from, to) + 1;
  const agg = aggregateRate(habits, from, to);
  const perHabit = habits.map(h => ({ h, p: performance(h, from, to), s: streakInfo(h) }));
  const rated = perHabit.filter(x => x.p.rate !== null).sort((a, b) => b.p.rate - a.p.rate || b.s.current - a.s.current);
  const most = rated[0], least = rated.length > 1 ? rated[rated.length - 1] : null;
  const dayPool = perHabit.filter(x => x.s.unit === 'day');
  const bestCur = [...dayPool].sort((a, b) => b.s.current - a.s.current)[0];
  const bestLong = [...dayPool].sort((a, b) => b.s.longest - a.s.longest)[0];

  // Daily completion series
  const daily = [];
  for (let k = from; k <= to; k = addDays(k, 1)) {
    const ds = dayStats(k, habits);
    daily.push({ label: fmtShort(k), value: ds.pct, tip: `${fmtDate(k, { weekday: 'short', month: 'short', day: 'numeric' })} · ${ds.done}/${ds.scheduled}${ds.pct === null ? ' · nothing scheduled' : ` · ${ds.pct}%`}` });
  }
  const avgDaily = (() => { const v = daily.filter(d => d.value !== null); return v.length ? Math.round(v.reduce((s, d) => s + d.value, 0) / v.length) : null; })();

  // Weekly trend
  const ws = st.settings.weekStart, nWeeks = clamp(Math.ceil(rangeDays / 7), 4, 26), curW = weekStartOf(today, ws);
  const weekly = [];
  for (let i = nWeeks - 1; i >= 0; i--) {
    const w = addDays(curW, -7 * i), r = periodRate(habits, w, addDays(w, 6));
    weekly.push({ label: fmtShort(w), value: r.pct, current: i === 0, tip: `Week of ${fmtShort(w)} · ${r.done}/${r.scheduled}${r.pct === null ? '' : ` · ${r.pct}%`}` });
  }
  // Monthly trend
  const nMonths = clamp(Math.ceil(rangeDays / 30), 3, 12), curM = monthStartOf(today);
  const monthly = [];
  for (let i = nMonths - 1; i >= 0; i--) {
    const m = addMonths(curM, -i), r = periodRate(habits, m, addDays(addMonths(m, 1), -1));
    monthly.push({ label: fmtDate(m, { month: 'short' }), value: r.pct, current: i === 0, tip: `${fmtDate(m, { month: 'long', year: 'numeric' })} · ${r.done}/${r.scheduled}${r.pct === null ? '' : ` · ${r.pct}%`}` });
  }
  // Day-of-week performance within range
  const dow = Array.from({ length: 7 }, () => ({ s: 0, d: 0 }));
  for (let k = from; k <= to && k < today; k = addDays(k, 1)) {
    const ds = dayStats(k, habits), i = dayOfWeek(k);
    dow[i].s += ds.scheduled; dow[i].d += ds.done;
  }
  const dowItems = orderedDays().map(i => ({ label: DAY_SHORT[i], value: dow[i].s ? Math.round((dow[i].d / dow[i].s) * 100) : null, tip: `${DAY_LONG[i]}s · ${dow[i].d}/${dow[i].s}${dow[i].s ? ` · ${Math.round((dow[i].d / dow[i].s) * 100)}%` : ''}` }));
  const bestDow = dowItems.filter(x => x.value !== null).sort((a, b) => b.value - a.value)[0];
  if (bestDow) bestDow.current = true;

  const rangeName = ranges.find(r => r[0] === ui.statsRange)[1].toLowerCase();
  const kpi = (label, ico, cls, value, foot) => html`<div class="card stat-card">
    <div class="stat-top"><span class="stat-label">${label}</span><span class="stat-ico ${cls}">${icon(ico)}</span></div>
    <div class="stat-value">${value}</div><div class="stat-foot">${foot}</div></div>`;
  const highlight = (label, x, cls) => x ? html`<div class="highlight" style="--hc:${x.h.color}">
      <span class="chip-icon">${icon(x.h.icon)}</span>
      <div class="hl-main"><div class="hl-label">${label}</div><div class="hl-name">${x.h.name}</div></div>
      <span class="hl-val ${cls}">${Math.round(x.p.rate * 100)}%</span></div>`
    : html`<div class="highlight"><div class="hl-main"><div class="hl-label">${label}</div><div class="hl-name muted">Not enough data</div></div></div>`;

  return html`${pageHead('Statistics', `Insights for the ${rangeName} · ${fmtShort(from)} – ${fmtShort(to)}`, rangeCtl)}
    <div class="kpi-grid">
      ${kpi('Completion rate', 'trend', 'primary', agg.rate === null ? '—' : html`${Math.round(agg.rate * 100)}<small>%</small>`, `${agg.completed} of ${agg.scheduled} scheduled · avg daily ${avgDaily === null ? '—' : avgDaily + '%'}`)}
      ${kpi('Completions', 'check', 'success', agg.total.toLocaleString(), `${totalCompletions().toLocaleString()} all time`)}
      ${kpi('Best current streak', 'flame', 'flame', bestCur ? html`${bestCur.s.current}<small>days</small>` : '—', bestCur && bestCur.s.current ? bestCur.h.name : 'No active streak')}
      ${kpi('Longest streak', 'award', 'warning', bestLong ? html`${bestLong.s.longest}<small>days</small>` : '—', bestLong && bestLong.s.longest ? bestLong.h.name : '—')}
    </div>
    <section class="card" aria-labelledby="daily-title">
      <div class="card-head"><div><h3 class="card-title" id="daily-title">Daily completion</h3><p class="card-sub">Share of scheduled habits completed each day</p></div></div>
      ${lineChart(daily, { label: `Daily completion percentage, ${rangeName}. Average ${avgDaily === null ? 'not available' : avgDaily + '%'}.` })}
    </section>
    <div class="stats-grid-2">
      <section class="card" aria-labelledby="weekly-trend-title">
        <div class="card-head"><div><h3 class="card-title" id="weekly-trend-title">Weekly trend</h3><p class="card-sub">Last ${nWeeks} weeks</p></div></div>
        ${barChart(weekly, { height: 150, label: 'Weekly completion trend' })}
      </section>
      <section class="card" aria-labelledby="monthly-trend-title">
        <div class="card-head"><div><h3 class="card-title" id="monthly-trend-title">Monthly trend</h3><p class="card-sub">Last ${nMonths} months</p></div></div>
        ${barChart(monthly, { height: 150, label: 'Monthly completion trend' })}
      </section>
    </div>
    <div class="stats-grid-main">
      <section class="card" aria-labelledby="perf-title">
        <div class="card-head"><div><h3 class="card-title" id="perf-title">Habit performance</h3><p class="card-sub">Consistency for the ${rangeName}, ranked</p></div></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th scope="col">Habit</th><th scope="col">Consistency</th><th scope="col" class="num">Done</th><th scope="col" class="num">Current</th><th scope="col" class="num">Longest</th></tr></thead>
          <tbody>${[...rated, ...perHabit.filter(x => x.p.rate === null)].map(x => html`<tr style="--hc:${x.h.color}">
            <td><div class="t-habit"><span class="chip-icon sm">${icon(x.h.icon)}</span>${x.h.name}</div></td>
            <td><div class="t-bar"><div class="meter"><span style="width:${x.p.rate === null ? 0 : Math.round(x.p.rate * 100)}%"></span></div><b>${x.p.rate === null ? '—' : Math.round(x.p.rate * 100) + '%'}</b></div></td>
            <td class="num">${x.p.total}</td>
            <td class="num">${flame(x.s, false)}</td>
            <td class="num">${streakText(x.s.longest, x.s.unit)}</td></tr>`)}</tbody>
        </table></div>
      </section>
      <div class="stack">
        <section class="card" aria-labelledby="hl-title">
          <div class="card-head"><div><h3 class="card-title" id="hl-title">Consistency highlights</h3><p class="card-sub">Based on the ${rangeName}</p></div></div>
          ${highlight('Most consistent', most, '')}
          ${highlight('Least consistent', least, '')}
        </section>
        <section class="card" aria-labelledby="dow-title">
          <div class="card-head"><div><h3 class="card-title" id="dow-title">By day of week</h3><p class="card-sub">${bestDow ? `${DAY_LONG[orderedDays()[dowItems.indexOf(bestDow)]]} is your strongest day` : 'Completed days only'}</p></div></div>
          ${barChart(dowItems, { height: 110, label: 'Completion by day of week' })}
        </section>
      </div>
    </div>
    <section class="card" style="margin-top:20px" aria-labelledby="badges-title">
      <div class="card-head"><div><h3 class="card-title" id="badges-title">${icon('trophy')}Achievements</h3><p class="card-sub">${Object.keys(st.achievements).length} of ${ACHIEVEMENTS.length} badges earned</p></div></div>
      <div class="ach-grid">${ACHIEVEMENTS.map(a => {
        const p = achievementProgress(a), at = st.achievements[a.id];
        return html`<div class="ach ${at ? '' : 'locked'}">
          <span class="badge-ico">${icon(a.icon)}</span>
          <div class="ach-main"><span class="ach-title">${a.title}</span><span class="ach-desc">${at ? `Earned ${fmtShort(toKey(new Date(at)))}` : a.desc}</span>
            ${at ? '' : html`<div class="meter" aria-label="${p.value} of ${p.goal}"><span style="width:${pctOf(p.value, p.goal)}%"></span></div>`}</div>
        </div>`;
      })}</div>
    </section>`;
}

/* ---------- Settings ---------- */
function notifStatus() { return 'Notification' in window ? Notification.permission : 'unsupported'; }

function renderSettings() {
  const st = S(), set = st.settings, perm = notifStatus();
  const browserOn = set.notifyBrowser && perm === 'granted';
  const permPill = {
    granted: html`<span class="status-pill pill-success">${icon('check')}Allowed</span>`,
    denied: html`<span class="status-pill pill-danger">Blocked</span>`,
    default: html`<span class="status-pill pill-neutral">Not requested</span>`,
    unsupported: html`<span class="status-pill pill-neutral">Unsupported</span>`,
  }[perm];
  const active = activeHabits();
  const since = st.user.createdAt ? fmtDate(toKey(new Date(st.user.createdAt)), { month: 'long', day: 'numeric', year: 'numeric' }) : '';
  return html`${pageHead('Settings', 'Personalize HabitFlow, manage your data and keep your account secure.')}
    <div class="settings-grid">
      <div class="stack">
        <section class="card" aria-labelledby="set-profile">
          <div class="card-head"><div><h3 class="card-title" id="set-profile">${icon('user')}Profile</h3><p class="card-sub">Shown in the sidebar and greeting</p></div></div>
          <div class="set-row"><div class="sr-text"><label class="sr-title" for="profile-name">Display name</label><div class="sr-desc">Up to 40 characters</div></div>
            <input class="input" id="profile-name" maxlength="40" value="${st.profile.name}" autocomplete="nickname"></div>
          <div class="set-row"><div class="sr-text"><div class="sr-title">Email</div><div class="sr-desc">Used to sign in${since ? ` · member since ${since}` : ''}</div></div>
            <span class="account-email">${st.user.email}</span></div>
        </section>
        <section class="card" aria-labelledby="set-appearance">
          <div class="card-head"><div><h3 class="card-title" id="set-appearance">${icon('palette')}Appearance & calendar</h3><p class="card-sub">Theme preference and week layout</p></div></div>
          <div class="set-row"><div class="sr-text"><div class="sr-title" id="theme-label">Theme</div><div class="sr-desc">“System” follows your device setting</div></div>
            <div class="segmented" role="radiogroup" aria-labelledby="theme-label">
              ${[['light', 'Light', 'sun'], ['dark', 'Dark', 'moon'], ['system', 'System', 'monitor']].map(([v, l, ic]) =>
                html`<label>${icon(ic)}<input type="radio" name="theme-pref" value="${v}" ${set.theme === v ? 'checked' : ''}>${l}</label>`)}
            </div></div>
          <div class="set-row"><div class="sr-text"><label class="sr-title" for="week-start">Week starts on</label><div class="sr-desc">Used by the calendar, weekly goals and charts</div></div>
            <select class="select" id="week-start">${[[1, 'Monday'], [0, 'Sunday'], [6, 'Saturday']].map(([v, l]) => html`<option value="${v}" ${set.weekStart === v ? 'selected' : ''}>${l}</option>`)}</select></div>
        </section>
        <section class="card" aria-labelledby="set-notif">
          <div class="card-head"><div><h3 class="card-title" id="set-notif">${icon('bell')}Notifications</h3><p class="card-sub">How HabitFlow reminds you</p></div></div>
          <div class="set-row"><div class="sr-text"><div class="sr-title">In-app reminders</div><div class="sr-desc">Show a reminder inside HabitFlow while it is open</div></div>
            <label class="switch"><input type="checkbox" role="switch" id="notify-inapp" ${set.notifyInApp ? 'checked' : ''} aria-label="In-app reminders"><span class="switch-track"></span></label></div>
          <div class="set-row"><div class="sr-text"><div class="sr-title">Browser notifications ${permPill}</div>
            <div class="sr-desc">${perm === 'denied' ? 'Blocked by your browser. Allow notifications for this site in your browser settings, then try again.'
              : perm === 'unsupported' ? 'This browser does not support notifications.'
              : 'System notifications while this tab is open. Your browser will ask for permission.'}</div></div>
            <label class="switch"><input type="checkbox" role="switch" id="notify-browser" ${browserOn ? 'checked' : ''} ${perm === 'unsupported' ? 'disabled' : ''} aria-label="Browser notifications"><span class="switch-track"></span></label></div>
          ${browserOn ? html`<div class="set-row"><div class="sr-text"><div class="sr-title">Test</div><div class="sr-desc">Send a sample notification now</div></div>
            <button type="button" class="btn btn-secondary btn-sm" data-action="test-notification">${icon('bell')}Send test</button></div>` : ''}
          <p class="note">${icon('info')}<span>Reminders fire while HabitFlow is open in a tab. Browsers only allow notifications on secure origins such as localhost or HTTPS.</span></p>
        </section>
        <section class="card" aria-labelledby="set-rem">
          <div class="card-head"><div><h3 class="card-title" id="set-rem">${icon('clock')}Habit reminders</h3><p class="card-sub">Turn reminders on and set their time</p></div></div>
          ${active.length ? html`<div>${active.map(h => html`<div class="rem-row" style="--hc:${h.color}">
              <span class="chip-icon sm">${icon(h.icon)}</span><span class="rr-name">${h.name}</span>
              <label class="sr-only" for="rem-time-${h.id}">Reminder time for ${h.name}</label>
              <input type="time" class="input" id="rem-time-${h.id}" data-rem-time="${h.id}" value="${h.reminderTime}" ${h.reminderEnabled ? '' : 'disabled'}>
              <label class="switch"><input type="checkbox" role="switch" data-rem-toggle="${h.id}" id="rem-on-${h.id}" ${h.reminderEnabled ? 'checked' : ''} aria-label="Reminder for ${h.name}"><span class="switch-track"></span></label>
            </div>`)}</div>`
            : html`<p class="muted">No active habits yet.</p>`}
        </section>
      </div>
      <div class="stack">
        <section class="card" aria-labelledby="set-account">
          <div class="card-head"><div><h3 class="card-title" id="set-account">${icon('shield')}Account & security</h3><p class="card-sub">Signed in as ${st.user.email}</p></div></div>
          <div class="set-row"><div class="sr-text"><div class="sr-title">Password</div><div class="sr-desc">Changing it signs you out on all other devices</div></div>
            <button type="button" class="btn btn-secondary btn-sm" data-action="change-password">${icon('lock')}Change password</button></div>
          <div class="set-row"><div class="sr-text"><div class="sr-title">Other sessions</div><div class="sr-desc">Sign out of HabitFlow everywhere except this browser</div></div>
            <button type="button" class="btn btn-secondary btn-sm" data-action="logout-others">${icon('monitor')}Sign out others</button></div>
          <div class="set-row"><div class="sr-text"><div class="sr-title">Sign out</div><div class="sr-desc">End your session in this browser</div></div>
            <button type="button" class="btn btn-secondary btn-sm" data-action="logout">${icon('logout')}Sign out</button></div>
          <div class="set-row"><div class="sr-text"><div class="sr-title danger-label">Delete account</div><div class="sr-desc">Permanently delete your account and all of its data</div></div>
            <button type="button" class="btn btn-danger-soft btn-sm" data-action="delete-account">${icon('trash')}Delete account</button></div>
        </section>
        <section class="card" aria-labelledby="set-data">
          <div class="card-head"><div><h3 class="card-title" id="set-data">${icon('database')}Data</h3><p class="card-sub">Saved to your account on the HabitFlow server</p></div></div>
          <div class="data-actions">
            <button type="button" class="data-btn" data-action="export"><span class="chip-icon sm">${icon('download')}</span><span class="db-main"><span class="db-title">Export data</span><span class="db-desc">Download a JSON backup of habits, history and settings</span></span></button>
            <button type="button" class="data-btn" data-action="import"><span class="chip-icon sm">${icon('upload')}</span><span class="db-main"><span class="db-title">Import data</span><span class="db-desc">Restore from a previously exported JSON file</span></span></button>
            <button type="button" class="data-btn" data-action="restore-sample"><span class="chip-icon sm">${icon('refresh')}</span><span class="db-main"><span class="db-title">Load sample data</span><span class="db-desc">Replace your habits with the demo set and 30 days of history</span></span></button>
            <button type="button" class="data-btn danger" data-action="reset"><span class="chip-icon sm">${icon('trash')}</span><span class="db-main"><span class="db-title">Reset all data</span><span class="db-desc">Delete all habits, history and achievements (your account stays)</span></span></button>
          </div>
          <input type="file" id="import-file" accept="application/json,.json" hidden>
        </section>
        <section class="card" aria-labelledby="set-keys">
          <div class="card-head"><div><h3 class="card-title" id="set-keys">${icon('keyboard')}Keyboard shortcuts</h3></div></div>
          <div class="shortcut-list">
            <kbd>/</kbd><span>Search habits</span>
            <kbd>N</kbd><span>New habit</span>
            <kbd>Esc</kbd><span>Close dialogs and panels</span>
            <kbd>← → ↑ ↓</kbd><span>Move between calendar days</span>
          </div>
        </section>
      </div>
    </div>`;
}

/* =========================================================
   9. Habit form (add / edit)
   ========================================================= */
function openHabitModal(id) {
  const h = id ? findHabit(id) : null;
  if (id && !h) { toast('That habit could not be found. It may have been deleted.', 'error'); render(); return; }
  const v = h || { name: '', description: '', category: 'health', customCategory: '', icon: 'target', color: COLORS[0], frequency: 'daily', scheduledDays: [1, 2, 3, 4, 5], timesPerWeek: 3, target: '', reminderEnabled: false, reminderTime: '08:00' };
  const days = v.frequency === 'specific' ? v.scheduledDays : [1, 2, 3, 4, 5];
  const err = name => html`<p class="field-error" id="err-${name}" data-error-for="${name}" aria-live="polite"></p>`;
  openModal(html`<form id="habit-form" data-id="${h ? h.id : ''}" style="--hc:${v.color}" novalidate>
    <div class="modal-head">
      <span class="chip-icon lg" id="form-preview">${icon(v.icon)}</span>
      <div><h2 id="modal-title">${h ? 'Edit habit' : 'New habit'}</h2><p class="modal-sub">${h ? 'Update details, schedule and reminders.' : 'Start small. Make it something you can repeat.'}</p></div>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="Close dialog">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="field"><label for="f-name">Habit name</label>
        <input class="input" id="f-name" name="name" maxlength="60" value="${v.name}" placeholder="e.g. Morning walk" aria-describedby="err-name" autocomplete="off" required autofocus>${err('name')}</div>
      <div class="field"><label for="f-desc">Description <span class="opt">(optional)</span></label>
        <textarea class="textarea" id="f-desc" name="description" maxlength="200" rows="2" placeholder="Why does this habit matter to you?">${v.description}</textarea></div>
      <div class="grid-2">
        <div class="field"><label for="f-cat">Category</label>
          <select class="select" id="f-cat" name="category">${CATEGORIES.map(c => html`<option value="${c.id}" ${v.category === c.id ? 'selected' : ''}>${c.label}</option>`)}</select></div>
        <div class="field"><label for="f-target">Target <span class="opt">(optional)</span></label>
          <input class="input" id="f-target" name="target" maxlength="40" value="${v.target}" placeholder="e.g. 30 minutes, 8 glasses" autocomplete="off"></div>
      </div>
      <div class="field" id="custom-cat-field" ${v.category === 'custom' ? '' : 'hidden'}><label for="f-custom">Custom category name</label>
        <input class="input" id="f-custom" name="customCategory" maxlength="30" value="${v.customCategory}" placeholder="e.g. Creativity" aria-describedby="err-customCategory" autocomplete="off">${err('customCategory')}</div>
      <fieldset class="field"><legend>Icon</legend>
        <div class="icon-picker">${HABIT_ICONS.map(n => html`<label class="pick" data-tip="${n}"><input type="radio" name="icon" value="${n}" ${v.icon === n ? 'checked' : ''} aria-label="${n} icon"><span class="pi">${icon(n)}</span></label>`)}</div></fieldset>
      <fieldset class="field"><legend>Color</legend>
        <div class="color-picker">${COLORS.map((c, i) => html`<label class="pick"><input type="radio" name="color" value="${c}" ${v.color === c ? 'checked' : ''} aria-label="Color ${i + 1}"><span class="swatch" style="--sw:${c}">${icon('check')}</span></label>`)}</div></fieldset>
      <fieldset class="field"><legend>Frequency</legend>
        <div class="segmented" role="radiogroup" aria-label="Frequency">
          ${[['daily', 'Every day'], ['specific', 'Specific days'], ['weekly', 'Times per week']].map(([f, l]) => html`<label><input type="radio" name="frequency" value="${f}" ${v.frequency === f ? 'checked' : ''}>${l}</label>`)}
        </div>
        <div id="freq-specific" ${v.frequency === 'specific' ? '' : 'hidden'}>
          <div class="day-picker" role="group" aria-label="Scheduled days">${orderedDays().map(d => html`<label class="pick"><input type="checkbox" name="days" value="${d}" ${days.includes(d) ? 'checked' : ''} aria-label="${DAY_LONG[d]}"><span class="pi">${DAY_SHORT[d]}</span></label>`)}</div>
          ${err('days')}
        </div>
        <div id="freq-weekly" ${v.frequency === 'weekly' ? '' : 'hidden'}>
          <div class="freq-extra"><input class="input" type="number" name="timesPerWeek" id="f-tpw" min="1" max="7" step="1" value="${v.timesPerWeek}" aria-describedby="err-timesPerWeek"><label for="f-tpw">times per week, on any days you like</label></div>
          ${err('timesPerWeek')}
        </div>
      </fieldset>
      <fieldset class="field"><legend>Reminder</legend>
        <div class="rem-line">
          <label class="switch"><input type="checkbox" role="switch" name="reminderEnabled" id="f-rem" ${v.reminderEnabled ? 'checked' : ''}><span class="switch-track"></span><span>Remind me at</span></label>
          <input class="input" type="time" name="reminderTime" id="f-rem-time" value="${v.reminderTime}" ${v.reminderEnabled ? '' : 'disabled'} aria-label="Reminder time" aria-describedby="err-reminderTime">
        </div>${err('reminderTime')}
      </fieldset>
    </div>
    <div class="modal-foot">
      ${h ? html`<button type="button" class="btn btn-ghost danger-text" data-action="delete" data-id="${h.id}">${icon('trash')}Delete</button>` : ''}
      <span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-action="modal-close">Cancel</button>
      <button type="submit" class="btn btn-primary">${h ? 'Save changes' : 'Create habit'}</button>
    </div>
  </form>`, { wide: true });
}

/** Keeps conditional form sections in sync without re-rendering the form. */
function syncHabitForm(form, target) {
  const f = form.elements;
  if (target.name === 'frequency') {
    $('#freq-specific', form).hidden = f.frequency.value !== 'specific';
    $('#freq-weekly', form).hidden = f.frequency.value !== 'weekly';
  }
  if (target.name === 'category') $('#custom-cat-field', form).hidden = f.category.value !== 'custom';
  if (target.name === 'reminderEnabled') f.reminderTime.disabled = !target.checked;
  if (target.name === 'color') form.style.setProperty('--hc', target.value);
  if (target.name === 'icon') setHTML($('#form-preview', form), icon(target.value));
}

/** Shows field errors inside a form; returns true when there were errors. */
function showFormErrors(form, errors) {
  form.querySelectorAll('[data-error-for]').forEach(el => { el.textContent = errors[el.dataset.errorFor] || ''; });
  form.querySelectorAll('[aria-invalid]').forEach(el => el.setAttribute('aria-invalid', 'false'));
  for (const key of Object.keys(errors)) {
    const el = form.elements[key];
    if (el && el.setAttribute) el.setAttribute('aria-invalid', 'true');
  }
  const firstBad = Object.keys(errors)[0];
  if (!firstBad) return false;
  const el = firstBad === 'days' ? form.querySelector('input[name="days"]') : form.elements[firstBad];
  if (el && el.focus) el.focus();
  return true;
}

/** Runs an async form submission with the submit button disabled. */
async function withBusyForm(form, fn) {
  if (form.dataset.busy) return;
  const btn = form.querySelector('[type="submit"]');
  form.dataset.busy = '1';
  if (btn) btn.disabled = true;
  try { await fn(); } finally {
    delete form.dataset.busy;
    if (btn && btn.isConnected) btn.disabled = false;
  }
}

function handleHabitSubmit(form) {
  const st = S(), fd = new FormData(form), editingId = form.dataset.id || null;
  const errors = {};
  const name = cleanText(fd.get('name'), 61);
  if (!name) errors.name = 'Please give your habit a name.';
  else if (name.length > 60) errors.name = 'Keep the name under 60 characters.';
  else if (activeHabits().some(h => h.id !== editingId && h.name.toLowerCase() === name.toLowerCase())) errors.name = 'You already have an active habit with this name.';
  const category = String(fd.get('category'));
  const customCategory = cleanText(fd.get('customCategory'), 30);
  if (category === 'custom' && !customCategory) errors.customCategory = 'Name your custom category.';
  const frequency = String(fd.get('frequency') || 'daily');
  const scheduledDays = fd.getAll('days').map(Number).filter(d => d >= 0 && d <= 6).sort();
  if (frequency === 'specific' && !scheduledDays.length) errors.days = 'Pick at least one day.';
  const tpwRaw = String(fd.get('timesPerWeek') || '');
  const timesPerWeek = /^\d+$/.test(tpwRaw) ? Number(tpwRaw) : NaN;
  if (frequency === 'weekly' && !(timesPerWeek >= 1 && timesPerWeek <= 7)) errors.timesPerWeek = 'Enter a whole number from 1 to 7.';
  const reminderEnabled = fd.get('reminderEnabled') === 'on';
  const reminderTime = String(fd.get('reminderTime') || form.elements.reminderTime.value || '');
  if (reminderEnabled && !isValidTime(reminderTime)) errors.reminderTime = 'Enter a valid reminder time (HH:MM).';
  if (showFormErrors(form, errors)) return;

  const existing = editingId ? findHabit(editingId) : null;
  const data = {
    name, description: cleanText(fd.get('description'), 200),
    category: CATEGORIES.some(c => c.id === category) ? category : 'custom', customCategory: category === 'custom' ? customCategory : '',
    icon: HABIT_ICONS.includes(fd.get('icon')) ? fd.get('icon') : 'target',
    color: COLORS.includes(fd.get('color')) ? fd.get('color') : COLORS[0],
    frequency, scheduledDays: frequency === 'specific' ? scheduledDays : [],
    timesPerWeek: frequency === 'weekly' ? timesPerWeek : (existing ? existing.timesPerWeek : 3),
    target: cleanText(fd.get('target'), 40),
    reminderEnabled, reminderTime: isValidTime(reminderTime) ? reminderTime : '08:00',
  };

  return withBusyForm(form, async () => {
    try {
      if (editingId) {
        const saved = await Api.put(`/api/habits/${encodeURIComponent(editingId)}`, data);
        const h = findHabit(editingId);
        if (h) Object.assign(h, saved);
      } else {
        st.habits.push(await Api.post('/api/habits', { ...data, today: todayKey() }));
      }
    } catch (e) {
      if (e.status === 409) { showFormErrors(form, { name: e.message }); return; }
      if (e.status === 422) { toast(e.message, 'error', { duration: 6000 }); return; }
      if (e.status === 404) { closeAllModals(); toast(e.message, 'error'); reload(); return; }
      apiFail(e);
      return;
    }
    closeModal(undefined, true);
    refresh();
    toast(editingId ? `Saved changes to “${name}”` : `“${name}” added — you've got this!`, 'success');
    if (reminderEnabled && !st.settings.notifyInApp && !(st.settings.notifyBrowser && notifStatus() === 'granted')) {
      toast('Reminder saved, but all notification types are turned off in Settings.', 'warning', { duration: 6000 });
    }
  });
}

/* =========================================================
   10. Mutations & actions (each one is persisted through the API)
   ========================================================= */
/** Re-derive statistics, check achievements and redraw after any change. */
function refresh() {
  invalidate();
  evaluateAchievements(false);
  render();
}
/** Reloads all data from the server (after bulk operations, or when another device changed it). */
async function reload({ silent = true } = {}) {
  try {
    await Store.load();
    invalidate();
    evaluateAchievements(true);
    render();
  } catch (e) {
    if (!silent) apiFail(e);
  }
}

const pendingToggles = new Set();
/** Completing is optimistic: the UI updates immediately and rolls back if the server rejects it. */
async function toggleCompletion(id, key, { silent = false } = {}) {
  const h = findHabit(id);
  if (!h) { toast('That habit no longer exists.', 'error'); render(); return; }
  if (!isValidKey(key)) { toast('That date is not valid.', 'error'); return; }
  if (key > todayKey()) { toast("You can't complete a habit in the future.", 'warning'); return; }
  if (key < h.startDate) { toast(`“${h.name}” wasn't being tracked on that date.`, 'warning'); return; }
  const lock = `${id}|${key}`;
  if (pendingToggles.has(lock)) return;
  pendingToggles.add(lock);
  const st = S();
  const map = st.completions[h.id] || (st.completions[h.id] = {});
  const wasDone = !!map[key];
  const previous = map[key];
  if (wasDone) delete map[key]; else map[key] = new Date().toISOString();
  refresh();
  try {
    const url = `/api/habits/${encodeURIComponent(h.id)}/completions/${key}`;
    if (wasDone) await Api.del(url);
    else map[key] = (await Api.put(url)).completedAt;
  } catch (e) {
    if (wasDone) map[key] = previous; else delete map[key];
    refresh();
    apiFail(e);
    return;
  } finally {
    pendingToggles.delete(lock);
  }
  if (silent) return;
  if (wasDone) {
    toast(`“${h.name}” marked as not done`, 'info', { action: { label: 'Undo', run: () => { if (!isDone(h, key)) toggleCompletion(id, key, { silent: true }); } } });
    return;
  }
  const s = streakInfo(h);
  const msg = s.current > 1 && key === todayKey() ? `${h.name} done · ${streakText(s.current, s.unit)} streak` : `${h.name} completed`;
  toast(msg, 'success', { action: { label: 'Undo', run: () => { if (isDone(h, key)) toggleCompletion(id, key, { silent: true }); } } });
  const ds = dayStats(key, activeHabits());
  if (key === todayKey() && ds.scheduled > 1 && ds.done === ds.scheduled) toast(html`<strong>Perfect day!</strong>Every habit scheduled for today is complete.`, 'achievement');
}

async function setArchived(id, archived, { silent = false } = {}) {
  const h = findHabit(id);
  if (!h) { toast('That habit no longer exists.', 'error'); render(); return; }
  try {
    Object.assign(h, await Api.patch(`/api/habits/${encodeURIComponent(id)}/archive`, { archived }));
  } catch (e) { apiFail(e); return; }
  refresh();
  if (!silent) {
    toast(archived ? `“${h.name}” archived. History is kept.` : `“${h.name}” restored`, 'success',
      { action: { label: 'Undo', run: () => setArchived(id, !archived, { silent: true }) } });
  }
}

async function deleteHabit(id) {
  const h = findHabit(id);
  if (!h) { toast('That habit no longer exists.', 'error'); render(); return; }
  const n = Object.keys(compOf(h)).length;
  const ok = await confirmDialog({
    title: `Delete “${h.name}”?`,
    message: `This permanently removes the habit and ${plural(n, 'completion record')}. This can't be undone — archive it instead if you only want to pause it.`,
    confirmLabel: 'Delete habit', danger: true,
  });
  if (!ok) return;
  try { await Api.del(`/api/habits/${encodeURIComponent(id)}`); }
  catch (e) { apiFail(e); if (e.status === 404) reload(); return; }
  const st = S();
  st.habits = st.habits.filter(x => x.id !== id);
  delete st.completions[id];
  closeAllModals();
  refresh();
  toast(`“${h.name}” deleted`, 'info');
}

/** Settings are saved optimistically and reverted if the server rejects them. */
async function saveSettings(patch) {
  const st = S(), before = { ...st.settings };
  Object.assign(st.settings, patch);
  cacheTheme();
  render();
  try {
    await Api.put('/api/settings', st.settings);
    return true;
  } catch (e) {
    st.settings = before;
    cacheTheme();
    render();
    apiFail(e);
    return false;
  }
}

async function exportData() {
  try {
    const res = await fetch('/api/export', { credentials: 'same-origin' });
    if (res.status === 401) { sessionExpired(); return; }
    if (!res.ok) throw new Error();
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url; a.download = `habitflow-backup-${todayKey()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast(`Exported ${plural(S().habits.length, 'habit')} with their history`, 'success');
  } catch (e) {
    toast('Export failed. Please try again.', 'error');
  }
}

async function importFile(file) {
  if (!file) return;
  if (file.size > MAX_IMPORT_BYTES) { toast('That file is too large to be a HabitFlow backup (max 5 MB).', 'error'); return; }
  let text;
  try { text = await file.text(); } catch (e) { toast('Could not read the selected file.', 'error'); return; }
  try { JSON.parse(text); } catch (e) { toast('Import failed: the file is not valid JSON.', 'error', { duration: 6000 }); return; }
  let preview;
  try { preview = await Api.post('/api/import?dryRun=true', text); }
  catch (e) { apiFail(e); return; }
  const r = preview.report;
  const extra = [r.skipped ? `${plural(r.skipped, 'invalid habit')} will be skipped.` : '', r.invalidCompletions ? `${plural(r.invalidCompletions, 'invalid record')} will be ignored.` : ''].filter(Boolean).join(' ');
  const ok = await confirmDialog({
    title: 'Replace your data?',
    message: `Importing “${file.name}” will replace your current habits with ${plural(r.habits, 'habit')} and ${plural(r.completions, 'completion record')}. ${extra}`,
    confirmLabel: 'Import and replace', danger: true,
  });
  if (!ok) return;
  try { await Api.post('/api/import', text); }
  catch (e) { apiFail(e); return; }
  await reload({ silent: false });
  toast('Data imported successfully', 'success');
}

async function resetData() {
  const ok = await confirmDialog({ title: 'Reset all data?', message: 'Every habit, completion record, achievement and notification will be permanently deleted, and settings return to their defaults. Your account stays. Export a backup first if you might want it later.', confirmLabel: 'Reset everything', danger: true });
  if (!ok) return;
  try { await Api.post('/api/reset'); } catch (e) { apiFail(e); return; }
  ui.query = ''; $('#global-search').value = ''; ui.calHabit = 'all';
  await reload({ silent: false });
  toast('All data has been reset', 'info');
}

async function restoreSample() {
  if (S().habits.length) {
    const ok = await confirmDialog({ title: 'Load sample data?', message: 'This replaces your current habits and history with the six sample habits and 30 days of example history. Your profile and settings are kept.', confirmLabel: 'Load sample data', danger: true });
    if (!ok) return;
  }
  try { await Api.post('/api/sample', clientDay()); } catch (e) { apiFail(e); return; }
  await reload({ silent: false });
  toast('Sample habits loaded', 'success');
}

async function setBrowserNotifications(input) {
  const perm = notifStatus();
  if (!input.checked) { saveSettings({ notifyBrowser: false }); return; }
  if (perm === 'unsupported') { input.checked = false; toast('This browser does not support notifications.', 'error'); return; }
  if (perm === 'denied') { input.checked = false; toast('Notifications are blocked for this site. Allow them in your browser settings first.', 'error', { duration: 6000 }); render(); return; }
  let result = perm;
  if (perm === 'default') {
    try { result = await Notification.requestPermission(); } catch (e) { result = 'denied'; }
  }
  if (result === 'granted') {
    if (await saveSettings({ notifyBrowser: true })) toast('Browser notifications enabled', 'success');
  } else {
    input.checked = false;
    saveSettings({ notifyBrowser: false });
    toast(result === 'denied' ? 'Permission was denied, so browser notifications stay off.' : 'Permission was not granted. Browser notifications stay off.', 'warning', { duration: 6000 });
  }
}

function sendBrowserNotification(title, body, tag) {
  if (!S().settings.notifyBrowser || notifStatus() !== 'granted') return false;
  try { new Notification(title, { body, tag }); return true; } catch (e) { return false; }
}

/* ---------- Account actions ---------- */
async function logout() {
  try { await Api.post('/api/auth/logout'); }
  catch (e) { if (e.status !== 401) { apiFail(e); return; } }
  location.replace('/login?signedout=1');
}

async function logoutOthers() {
  const ok = await confirmDialog({ title: 'Sign out other sessions?', message: 'HabitFlow will be signed out on every other browser and device. You stay signed in here.', confirmLabel: 'Sign out others' });
  if (!ok) return;
  try {
    const r = await Api.post('/api/auth/logout-others');
    toast(r.signedOut ? `Signed out of ${plural(r.signedOut, 'other session')}` : 'There were no other active sessions', 'success');
  } catch (e) { apiFail(e); }
}

const fieldError = name => html`<p class="field-error" id="err-${name}" data-error-for="${name}" aria-live="polite"></p>`;

function openPasswordModal() {
  openModal(html`<form id="password-form" novalidate>
    <div class="modal-head">
      <div class="confirm-ico">${icon('lock')}</div>
      <div><h2 id="modal-title">Change password</h2><p class="modal-sub">You stay signed in here; other devices are signed out.</p></div>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="Close dialog">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="field"><label for="pw-current">Current password</label>
        <input class="input" type="password" id="pw-current" name="currentPassword" maxlength="128" autocomplete="current-password" aria-describedby="err-currentPassword" autofocus>${fieldError('currentPassword')}</div>
      <div class="field"><label for="pw-new">New password</label>
        <input class="input" type="password" id="pw-new" name="newPassword" maxlength="128" autocomplete="new-password" aria-describedby="pw-hint err-newPassword">
        <p class="field-hint" id="pw-hint">At least 8 characters, including a letter and a number.</p>${fieldError('newPassword')}</div>
      <div class="field"><label for="pw-confirm">Confirm new password</label>
        <input class="input" type="password" id="pw-confirm" name="confirmPassword" maxlength="128" autocomplete="new-password" aria-describedby="err-confirmPassword">${fieldError('confirmPassword')}</div>
    </div>
    <div class="modal-foot"><span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-action="modal-close">Cancel</button>
      <button type="submit" class="btn btn-primary">Update password</button></div>
  </form>`);
}

function handlePasswordSubmit(form) {
  const f = form.elements, errors = {};
  const current = f.currentPassword.value, next = f.newPassword.value, confirm = f.confirmPassword.value;
  if (!current) errors.currentPassword = 'Enter your current password.';
  if (next.length < 8) errors.newPassword = 'Use at least 8 characters.';
  else if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) errors.newPassword = 'Include at least one letter and one number.';
  else if (next === current) errors.newPassword = 'Choose a password different from your current one.';
  if (!errors.newPassword && confirm !== next) errors.confirmPassword = "Passwords don't match.";
  if (showFormErrors(form, errors)) return;
  return withBusyForm(form, async () => {
    try { await Api.post('/api/auth/password', { currentPassword: current, newPassword: next }); }
    catch (e) {
      if (e.status === 400 && /current/i.test(e.message)) showFormErrors(form, { currentPassword: e.message });
      else if (e.status === 400 || e.status === 422) showFormErrors(form, { newPassword: e.message });
      else apiFail(e);
      return;
    }
    closeModal(undefined, true);
    toast('Password updated. Other devices have been signed out.', 'success');
  });
}

function openDeleteAccountModal() {
  openModal(html`<form id="delete-account-form" novalidate>
    <div class="modal-head">
      <div class="confirm-ico danger">${icon('alert')}</div>
      <div><h2 id="modal-title">Delete your account?</h2><p class="modal-sub">This can't be undone.</p></div>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="Close dialog">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <p>Your account (${S().user.email}), ${plural(S().habits.length, 'habit')}, all completion history and achievements will be permanently deleted. Export a backup first if you might want it later.</p>
      <div class="field"><label for="del-password">Enter your password to confirm</label>
        <input class="input" type="password" id="del-password" name="password" maxlength="128" autocomplete="current-password" aria-describedby="err-password" autofocus>${fieldError('password')}</div>
    </div>
    <div class="modal-foot"><span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-action="modal-close">Cancel</button>
      <button type="submit" class="btn btn-danger">Delete my account</button></div>
  </form>`);
}

function handleDeleteAccount(form) {
  const password = form.elements.password.value;
  if (showFormErrors(form, password ? {} : { password: 'Enter your password.' })) return;
  return withBusyForm(form, async () => {
    try { await Api.post('/api/auth/delete-account', { password }); }
    catch (e) {
      if (e.status === 400) showFormErrors(form, { password: e.message });
      else apiFail(e);
      return;
    }
    location.replace('/login?deleted=1');
  });
}

/* =========================================================
   11. Reminders
   ========================================================= */
function checkReminders() {
  const st = S(), now = new Date(), today = toKey(now), mins = now.getHours() * 60 + now.getMinutes();
  if (st.reminderLog.date !== today) st.reminderLog = { date: today, fired: [] };
  let changed = false;
  for (const h of activeHabits()) {
    if (!h.reminderEnabled || !isValidTime(h.reminderTime) || st.reminderLog.fired.includes(h.id)) continue;
    const t = timeToMinutes(h.reminderTime);
    if (mins < t || mins > t + 30) continue;           // fire within a 30-minute window
    if (!isDueOn(h, today) || isDone(h, today)) continue;
    st.reminderLog.fired.push(h.id);
    changed = true;
    const body = `Time for “${h.name}”${h.target ? ` · ${h.target}` : ''}`;
    if (st.settings.notifyInApp) {
      pushInbox('reminder', 'Habit reminder', body, h.id);
      toast(html`<strong>Reminder · ${fmtTime(h.reminderTime)}</strong>${body}`, 'info', { duration: 10000,
        action: { label: 'Mark done', run: () => { if (!isDone(h, todayKey())) toggleCompletion(h.id, todayKey()); } } });
    }
    sendBrowserNotification('HabitFlow reminder', body, `habitflow-${h.id}`);
  }
  if (changed) { saveReminderLog(); renderChrome(); if (ui.bellOpen) renderBell(); }
}

/* =========================================================
   12. Chrome: sidebar, header, notification panel
   ========================================================= */
const viewEl = $('#view');
const effectiveTheme = () => {
  const t = S().settings.theme;
  if (t !== 'system') return t;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

function renderChrome() {
  const st = S(), today = todayKey(), theme = effectiveTheme();
  document.documentElement.dataset.theme = theme;
  const tt = $('#theme-toggle');
  tt.setAttribute('aria-checked', theme === 'dark' ? 'true' : 'false');
  setHTML($('#theme-toggle-icon'), icon(theme === 'dark' ? 'moon' : 'sun'));
  document.querySelectorAll('.nav-item').forEach(a => {
    if (a.dataset.view === ui.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  $('#nav-count-habits').textContent = activeHabits().length || '';
  const name = st.profile.name || 'Friend';
  const hour = new Date().getHours();
  $('#greeting').textContent = `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}, ${name.split(' ')[0]}`;
  $('#today-label').textContent = fmtLong(today);
  const total = totalCompletions();
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'U';
  setHTML($('#profile'), html`<span class="avatar" aria-hidden="true">${initials}</span>
    <span class="profile-meta"><span class="profile-name">${name}</span><span class="profile-sub">Level ${Math.floor(total / 25) + 1} · ${plural(total, 'check-in')}</span></span>`);
  const due = activeHabits().filter(h => isDueOn(h, today)), done = due.filter(h => isDone(h, today)).length;
  setHTML($('#motto'), html`<strong>${icon('sparkles')}Today</strong>${due.length ? `${done} of ${due.length} habits done. ${done === due.length ? 'Brilliant work!' : 'Keep going!'}` : 'No habits scheduled today.'}`);
  const unread = st.inbox.filter(n => !n.read).length;
  const badge = $('#bell-badge');
  badge.hidden = !unread;
  badge.textContent = unread > 9 ? '9+' : String(unread);
  $('#bell-btn').setAttribute('aria-label', unread ? `Notifications, ${unread} unread` : 'Notifications');
}

function renderBell() {
  const st = S(), panel = $('#bell-panel'), upcoming = upcomingReminders().slice(0, 4), items = st.inbox.slice(0, 15);
  const kindIcon = { reminder: 'bell', achievement: 'trophy', info: 'info' };
  setHTML(panel, html`<div class="bp-head"><h3>Notifications</h3>
      ${items.some(n => !n.read) ? html`<button type="button" class="btn btn-ghost btn-sm" data-action="bell-read">Mark all read</button>` : ''}</div>
    <div class="bp-section"><div class="bp-label">Upcoming today</div>
      ${upcoming.length ? html`<ul class="bp-list">${upcoming.map(h => html`<li class="bp-item kind-reminder" style="--hc:${h.color}">
          <span class="chip-icon sm">${icon(h.icon)}</span><div class="bp-main"><div class="bp-title">${h.name}</div><div class="bp-time">${fmtTime(h.reminderTime)}</div></div></li>`)}</ul>`
        : html`<p class="bp-empty">No more reminders scheduled for today.</p>`}</div>
    <div class="bp-section"><div class="bp-label">Recent</div>
      ${items.length ? html`<ul class="bp-list">${items.map(n => html`<li class="bp-item kind-${n.kind} ${n.read ? '' : 'unread'}">
          <span class="bp-ico">${icon(kindIcon[n.kind])}</span>
          <div class="bp-main"><div class="bp-title">${n.title}</div>${n.body ? html`<div class="bp-body">${n.body}</div>` : ''}<div class="bp-time">${relTime(n.at)}</div></div></li>`)}</ul>`
        : html`<p class="bp-empty">You're all caught up. Reminders and achievements will show up here.</p>`}</div>
    <div class="bp-foot"><a href="#/settings" data-action="bell-close-link">Reminder settings</a>
      ${items.length ? html`<button type="button" class="btn btn-ghost btn-sm" data-action="bell-clear">Clear all</button>` : ''}</div>`);
}
function toggleBell(open = !ui.bellOpen) {
  ui.bellOpen = open;
  const panel = $('#bell-panel');
  $('#bell-btn').setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) { renderBell(); panel.hidden = false; }
  else panel.hidden = true;
}

/* =========================================================
   13. Rendering & routing
   ========================================================= */
const VIEWS = { dashboard: renderDashboard, habits: renderHabits, calendar: renderCalendar, stats: renderStats, settings: renderSettings };
const VIEW_TITLES = { dashboard: 'Dashboard', habits: 'My Habits', calendar: 'Calendar', stats: 'Statistics', settings: 'Settings' };

function render() {
  invalidate();
  renderChrome();
  // Preserve keyboard focus across re-renders.
  const a = document.activeElement;
  const focusKey = a && viewEl.contains(a) ? (a.dataset.fk ? `fk:${a.dataset.fk}` : a.id ? `id:${a.id}` : null) : null;
  hideTip();
  setHTML(viewEl, VIEWS[ui.view]());
  if (focusKey) {
    const el = focusKey.startsWith('fk:') ? viewEl.querySelector(`[data-fk="${CSS.escape(focusKey.slice(3))}"]`) : document.getElementById(focusKey.slice(3));
    if (el) el.focus({ preventScroll: true });
  }
  if (ui.bellOpen) renderBell();
}

function routeFromHash() {
  const v = (location.hash.match(/^#\/?([\w-]+)/) || [])[1];
  const next = VIEW_IDS.includes(v) ? v : 'dashboard';
  const changed = next !== ui.view;
  ui.view = next;
  document.title = `${VIEW_TITLES[next]} · HabitFlow`;
  $('#app').classList.remove('sidebar-open');
  toggleBell(false);
  render();
  if (changed) {
    viewEl.classList.remove('view-enter'); void viewEl.offsetWidth; viewEl.classList.add('view-enter');
    window.scrollTo(0, 0);
  }
}
const navigate = view => { if (location.hash !== `#/${view}`) location.hash = `#/${view}`; else routeFromHash(); };

/* =========================================================
   14. Event delegation (registered once)
   ========================================================= */
const ACTIONS = {
  'add-habit': () => openHabitModal(),
  'edit-habit': t => openHabitModal(t.dataset.id),
  toggle: t => toggleCompletion(t.dataset.id, t.dataset.date),
  archive: t => setArchived(t.dataset.id, true),
  unarchive: t => setArchived(t.dataset.id, false),
  delete: t => deleteHabit(t.dataset.id),
  'modal-close': () => closeModal(undefined, false),
  'theme-toggle': () => saveSettings({ theme: effectiveTheme() === 'dark' ? 'light' : 'dark' }),
  'open-sidebar': () => { $('#app').classList.add('sidebar-open'); $('.nav-item').focus(); },
  'close-sidebar': () => $('#app').classList.remove('sidebar-open'),
  bell: () => {
    toggleBell();
    if (ui.bellOpen && S().inbox.some(n => !n.read)) {
      S().inbox.forEach(n => { n.read = true; });
      renderChrome();
      Api.post('/api/notifications/read').catch(() => { /* not critical */ });
    }
  },
  'bell-read': () => {
    S().inbox.forEach(n => { n.read = true; });
    renderChrome(); renderBell();
    Api.post('/api/notifications/read').catch(apiFail);
  },
  'bell-clear': async () => {
    try { await Api.del('/api/notifications'); } catch (e) { apiFail(e); return; }
    S().inbox = [];
    renderChrome(); renderBell();
  },
  'bell-close-link': () => toggleBell(false),
  'set-status': t => { ui.status = t.dataset.status; render(); },
  'clear-search': () => { ui.query = ''; $('#global-search').value = ''; render(); },
  'clear-filters': () => { ui.query = ''; ui.category = 'all'; ui.status = 'all'; $('#global-search').value = ''; render(); },
  'cal-prev': () => { ui.calMonth = addMonths(ui.calMonth, -1); render(); },
  'cal-next': () => { ui.calMonth = addMonths(ui.calMonth, 1); render(); },
  'cal-today': () => { ui.calMonth = monthStartOf(todayKey()); ui.calSelected = todayKey(); render(); },
  'cal-select': t => selectCalendarDay(t.dataset.date),
  'stats-range': t => { ui.statsRange = t.dataset.range; render(); },
  export: exportData,
  import: () => { const f = $('#import-file'); if (f) { f.value = ''; f.click(); } },
  reset: resetData,
  'restore-sample': restoreSample,
  'test-notification': () => {
    if (sendBrowserNotification('HabitFlow', 'Notifications are working. Small habits, big transformations!', 'habitflow-test')) toast('Test notification sent', 'success');
    else toast('The browser did not show the notification. Check its permission settings.', 'error');
  },
  logout,
  'logout-others': logoutOthers,
  'change-password': openPasswordModal,
  'delete-account': openDeleteAccountModal,
  'retry-load': () => location.reload(),
};

function selectCalendarDay(key) {
  if (!isValidKey(key)) { toast('That date is not valid.', 'error'); return; }
  ui.calSelected = key;
  if (key.slice(0, 7) !== ui.calMonth.slice(0, 7)) ui.calMonth = monthStartOf(key);
  render();
}

document.addEventListener('click', e => {
  if (ui.bellOpen && !e.target.closest('.bell-wrap')) toggleBell(false);
  const t = e.target.closest('[data-action]');
  if (!t || t.disabled) return;
  const name = t.dataset.action;
  const fn = ACTIONS[name];
  if (!fn || (!S() && name !== 'retry-load')) return; // ignore clicks until data has loaded
  if (t.tagName !== 'A') e.preventDefault();
  fn(t, e);
});

const FORM_HANDLERS = { 'habit-form': handleHabitSubmit, 'password-form': handlePasswordSubmit, 'delete-account-form': handleDeleteAccount };
document.addEventListener('submit', e => {
  const handler = FORM_HANDLERS[e.target.id];
  if (!handler) return;
  e.preventDefault();
  handler(e.target);
});

/** Saves a single-habit change (used by the reminder controls in Settings). */
async function saveHabitPatch(h, patch, successMsg) {
  const before = { ...h };
  Object.assign(h, patch);
  render();
  try {
    Object.assign(h, await Api.put(`/api/habits/${encodeURIComponent(h.id)}`, habitPayload(h)));
    toast(successMsg, 'success');
  } catch (e) {
    Object.assign(h, before);
    render();
    apiFail(e);
  }
}

document.addEventListener('change', async e => {
  const t = e.target, st = S();
  if (!st) return;
  const form = t.closest('#habit-form');
  if (form) { syncHabitForm(form, t); return; }
  if (t.id === 'filter-category') { ui.category = t.value; render(); }
  else if (t.id === 'filter-sort') { ui.sort = t.value; render(); }
  else if (t.id === 'cal-habit') { ui.calHabit = t.value; render(); }
  else if (t.name === 'theme-pref') saveSettings({ theme: t.value });
  else if (t.id === 'week-start') {
    if (await saveSettings({ weekStart: Number(t.value) })) { refresh(); toast(`Weeks now start on ${DAY_LONG[st.settings.weekStart]}`, 'success'); }
  }
  else if (t.id === 'notify-inapp') {
    if (await saveSettings({ notifyInApp: t.checked })) toast(t.checked ? 'In-app reminders on' : 'In-app reminders off', 'info');
  }
  else if (t.id === 'notify-browser') setBrowserNotifications(t);
  else if (t.id === 'profile-name') {
    const name = cleanText(t.value, 40);
    if (!name) { toast('Your name cannot be empty.', 'error'); t.value = st.profile.name; return; }
    try { await Api.put('/api/profile', { name }); }
    catch (err) { t.value = st.profile.name; apiFail(err); return; }
    st.profile.name = name; st.user.name = name;
    renderChrome();
    toast('Profile updated', 'success');
  }
  else if (t.id === 'import-file') importFile(t.files && t.files[0]);
  else if (t.dataset.remToggle) {
    const h = findHabit(t.dataset.remToggle);
    if (!h) { toast('That habit no longer exists.', 'error'); render(); return; }
    const time = isValidTime(h.reminderTime) ? h.reminderTime : '08:00';
    saveHabitPatch(h, { reminderEnabled: t.checked, reminderTime: time },
      t.checked ? `Reminder for “${h.name}” at ${fmtTime(time)}` : `Reminder for “${h.name}” turned off`);
  }
  else if (t.dataset.remTime) {
    const h = findHabit(t.dataset.remTime);
    if (!h) { toast('That habit no longer exists.', 'error'); render(); return; }
    if (!isValidTime(t.value)) { toast('Please enter a valid time (HH:MM).', 'error'); t.value = h.reminderTime; return; }
    if (st.reminderLog.date === todayKey()) { st.reminderLog.fired = st.reminderLog.fired.filter(x => x !== h.id); saveReminderLog(); }
    saveHabitPatch(h, { reminderTime: t.value }, `“${h.name}” reminder set for ${fmtTime(t.value)}`);
  }
});

const searchInput = $('#global-search');
searchInput.addEventListener('input', () => {
  if (!S()) return;
  ui.query = searchInput.value.slice(0, 60);
  if (ui.view !== 'habits') { ui.status = ui.status === 'archived' ? 'archived' : 'all'; navigate('habits'); }
  else render();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (modalStack.length) { e.preventDefault(); closeModal(undefined, false); return; }
    if (ui.bellOpen) { toggleBell(false); $('#bell-btn').focus(); return; }
    if ($('#app').classList.contains('sidebar-open')) { $('#app').classList.remove('sidebar-open'); return; }
    if (e.target === searchInput && searchInput.value) { searchInput.value = ''; ui.query = ''; render(); return; }
    return;
  }
  if (e.key === 'Tab' && modalStack.length) { trapFocus(e); return; }
  if (!S()) return;
  // Arrow-key navigation inside the calendar grid
  if (e.target.classList && e.target.classList.contains('cal-cell') && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault();
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    selectCalendarDay(addDays(e.target.dataset.date, step));
    const cell = viewEl.querySelector(`[data-fk="cal-${ui.calSelected}"]`);
    if (cell) cell.focus();
    return;
  }
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  if (typing || modalStack.length || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === '/') { e.preventDefault(); searchInput.focus(); searchInput.select(); }
  else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); openHabitModal(); }
});

// Tooltips (delegated)
document.addEventListener('mouseover', e => { const t = e.target.closest('[data-tip]'); if (t && t !== tipTarget) showTip(t); });
document.addEventListener('mouseout', e => { const t = e.target.closest('[data-tip]'); if (t && !t.contains(e.relatedTarget)) hideTip(); });
document.addEventListener('focusin', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && e.target.matches(':focus-visible')) showTip(t); });
document.addEventListener('focusout', () => hideTip());
window.addEventListener('scroll', hideTip, { passive: true });
window.addEventListener('hashchange', () => { if (S()) routeFromHash(); });

// Follow the OS theme when the preference is "system"
if (window.matchMedia) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onTheme = () => { if (S() && S().settings.theme === 'system') renderChrome(); };
  if (mq.addEventListener) mq.addEventListener('change', onTheme); else if (mq.addListener) mq.addListener(onTheme);
}

/* =========================================================
   15. Boot
   ========================================================= */
let lastDay = todayKey();
function tick() {
  const k = todayKey();
  if (k !== lastDay) {
    if (ui.calSelected === lastDay) ui.calSelected = k;
    lastDay = k;
    render();
  }
  checkReminders();
}

document.querySelectorAll('[data-icon]').forEach(el => setHTML(el, icon(el.dataset.icon)));
setHTML(viewEl, html`<div class="loading" role="status"><span class="spinner" aria-hidden="true"></span>Loading your habits…</div>`);

(async () => {
  try {
    await Store.load();
  } catch (e) {
    if (e.status === 401) return; // redirecting to sign in
    setHTML(viewEl, html`<div class="card">${emptyState({ iconName: 'alert', title: "Couldn't load your data", text: e.message,
      actions: html`<button type="button" class="btn btn-primary" data-action="retry-load">${icon('refresh')}Try again</button>` })}</div>`);
    return;
  }
  invalidate();
  evaluateAchievements(true);
  routeFromHash();
  if (!S().habits.length && !sessionStorage.getItem('habitflow:welcomed')) {
    toast(html`<strong>Welcome to HabitFlow!</strong>Create your first habit, or load the sample habits from Settings.`, 'info', { duration: 7000 });
  }
  try { sessionStorage.setItem('habitflow:welcomed', '1'); } catch (e) { /* ignore */ }
  tick();
  setInterval(tick, 30000);
  // Pick up changes made on other devices when the tab becomes active again.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    tick();
    if (Store.age() > 60000 && !modalStack.length) reload();
  });
})();
})();
