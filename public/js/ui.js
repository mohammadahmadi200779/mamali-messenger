/* ==========================================================================
   Mamali Messenger — shared UI helpers
   DOM builder, icons, avatars, Persian formatting, toasts, modals, API, theme
   ========================================================================== */

export const ic = (paths, size = 16, sw = 2) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

const USERS_PATH =
  '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>';
const USER_PATH =
  '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>';

export const ICONS = {
  singleCheck: ic('<path d="M20 6 9 17l-5-5"/>', 16, 2.8),
  doubleCheck: ic('<path d="M1.5 12.5 6 17l8.5-9"/><path d="M9.5 16.5 10 17l9.5-9.5"/>', 16, 2.6),
  smallCheck: ic('<path d="M20 6 9 17l-5-5"/>', 13, 3.2),
  edit: ic('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>', 14, 2.1),
  trash: ic(
    '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>',
    14,
    2.1
  ),
  user: ic(USER_PATH, 16, 2),
  users: ic(USERS_PATH, 16, 2),
  x: ic('<path d="M18 6 6 18M6 6l12 12"/>', 18, 2.2),
  chevronUp: ic('<path d="m18 15-6-6-6 6"/>', 14, 2.4),
  sun: ic(
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
    20,
    2
  ),
  moon: ic('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>', 20, 2),
  logout: ic('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>', 16, 2),
  plus: ic('<path d="M12 5v14M5 12h14"/>', 17, 2.4),
  shield: ic('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>', 16, 2),
  phone: ic('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z"/>', 18, 2),
  phoneOff: ic('<path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.4 19.4 0 0 1-3.33-2.67M5.1 9.9a16 16 0 0 1-.83-1.35A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91"/><path d="m2 2 20 20"/>', 20, 2.1),
  video: ic('<path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2.5"/>', 18, 2),
  videoOff: ic('<path d="M10.66 6H14a2 2 0 0 1 2 2v2.5l1.79-1.2a1 1 0 0 1 1.58.83V13M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h1.34M22 8l-6 4 6 4V8Z"/><path d="m2 2 20 20"/>', 20, 2.1),
  mic: ic('<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>', 20, 2.1),
  micOff: ic('<path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V5a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23M12 19v3"/><path d="m2 2 20 20"/>', 20, 2.1),
  megaphone: ic('<path d="m3 11 18-5v12L3 14v-3Z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>', 16, 2),
  camera: ic('<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z"/><circle cx="12" cy="13" r="3"/>', 18, 2),
  key: ic('<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 8.8-8.8M17 6l3 3M14 9l2 2"/>', 16, 2),
};

/* ------------------------------- DOM builder ------------------------------ */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') node.value = v;
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, v);
  }
  appendChildren(node, children);
  return node;
}

function appendChildren(node, children) {
  for (const child of children) {
    if (child == null || child === false || child === true) continue;
    if (Array.isArray(child)) appendChildren(node, child);
    else if (child instanceof Node) node.appendChild(child);
    else node.appendChild(document.createTextNode(String(child)));
  }
}

/* --------------------------------- Avatars -------------------------------- */
const PALETTES = [
  ['#0f766e', '#2dd4bf'],
  ['#4338ca', '#818cf8'],
  ['#be185d', '#f472b6'],
  ['#b45309', '#fbbf24'],
  ['#6d28d9', '#a78bfa'],
  ['#0369a1', '#38bdf8'],
  ['#15803d', '#4ade80'],
  ['#9f1239', '#fb7185'],
  ['#0e7490', '#22d3ee'],
  ['#a21caf', '#e879f9'],
];
const AVATAR_PX = { sm: 32, md: 44, lg: 52, xl: 64 };

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (!parts.length) return '؟';
  return parts.map((p) => Array.from(p)[0]).join('');
}

/**
 * Fill an element with an avatar: uploaded photo, colored initials, group icon or
 * channel (megaphone) icon.
 */
export function fillAvatar(
  node,
  { name, seed, size = 'md', online = false, group = false, channel = false, avatar = '', className = '' }
) {
  const px = AVATAR_PX[size] || 44;
  const colors = PALETTES[hashStr(String(seed || name || '?')) % PALETTES.length];
  const kind = channel ? ' avatar-channel' : group ? ' avatar-group' : '';
  const base = `avatar avatar-${size}${kind}${className ? ' ' + className : ''}`;
  if (avatar && !channel) {
    node.className = base + ' avatar-photo';
    node.style.background = '';
    const img = el('img', { class: 'av-img', src: avatar, alt: '', loading: 'lazy', draggable: 'false' });
    node.replaceChildren(img);
  } else {
    node.className = base;
    node.style.background = `linear-gradient(135deg, ${colors[0]}, ${colors[1]})`;
    const path = channel ? '<path d="m3 11 18-5v12L3 14v-3Z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>' : USERS_PATH;
    node.replaceChildren(
      channel || group
        ? el('span', { class: 'av-text', html: ic(path, Math.round(px * 0.44), 2) })
        : el('span', { class: 'av-text' }, initials(name))
    );
  }
  if (online && !group && !channel) node.append(el('span', { class: 'online-dot', 'aria-label': 'آنلاین' }));
}

/* ------------------------------- Formatting ------------------------------- */
const FA = 'fa-IR';
const DAY_MS = 86_400_000;

export const fmtTime = new Intl.DateTimeFormat(FA, { hour: '2-digit', minute: '2-digit' });
const fmtWeekday = new Intl.DateTimeFormat(FA, { weekday: 'long' });
const fmtDayMonth = new Intl.DateTimeFormat(FA, { day: 'numeric', month: 'long' });
const fmtFull = new Intl.DateTimeFormat(FA, { day: 'numeric', month: 'long', year: 'numeric' });

export function fmtNum(n) {
  return Number(n).toLocaleString(FA);
}

export function sameDay(a, b) {
  const da = new Date(a);
  const db = new Date(b);
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}

export function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Label for the sticky day separator inside a conversation. */
export function formatDay(ts) {
  const now = Date.now();
  if (sameDay(ts, now)) return 'امروز';
  if (sameDay(ts, now - DAY_MS)) return 'دیروز';
  const d = new Date(ts);
  if (now - ts < 6 * DAY_MS) return `${fmtWeekday.format(d)} ${fmtDayMonth.format(d)}`;
  if (d.getFullYear() === new Date(now).getFullYear()) return fmtDayMonth.format(d);
  return fmtFull.format(d);
}

/** Compact timestamp shown in the chat list. */
export function formatChatTime(ts) {
  const now = Date.now();
  if (sameDay(ts, now)) return fmtTime.format(ts);
  if (sameDay(ts, now - DAY_MS)) return 'دیروز';
  if (now - ts < 7 * DAY_MS) return fmtWeekday.format(ts);
  const d = new Date(ts);
  if (d.getFullYear() === new Date(now).getFullYear()) return fmtDayMonth.format(ts);
  return fmtFull.format(ts);
}

export function formatLastSeen(ts) {
  if (!ts) return 'آخرین بازدید: نامشخص';
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'آخرین بازدید: لحظاتی پیش';
  if (diff < 3_600_000) return `آخرین بازدید: ${fmtNum(Math.floor(diff / 60_000))} دقیقه پیش`;
  if (sameDay(ts, Date.now())) return `آخرین بازدید: امروز ${fmtTime.format(ts)}`;
  if (sameDay(ts, Date.now() - DAY_MS)) return `آخرین بازدید: دیروز ${fmtTime.format(ts)}`;
  return `آخرین بازدید: ${fmtDayMonth.format(ts)}`;
}

/* ---------------------------------- Toasts -------------------------------- */
export function toast(message, kind = 'info', duration = 3800) {
  const host = document.getElementById('toasts');
  if (!host) return;
  const node = el('div', { class: `toast ${kind}`, role: 'status' }, message);
  host.append(node);
  setTimeout(() => {
    node.classList.add('out');
    setTimeout(() => node.remove(), 220);
  }, duration);
}

/* ---------------------------------- Modals -------------------------------- */
const openModals = new Set();

export function openModalShell({ title = '', onClose } = {}) {
  const backdrop = el('div', { class: 'modal-backdrop' });
  const modal = el('div', {
    class: 'modal',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': title,
  });
  const closeBtn = el('button', {
    type: 'button',
    class: 'icon-btn modal-close',
    'aria-label': 'بستن',
    html: ICONS.x,
  });
  const head = el('div', { class: 'modal-head' }, el('h3', {}, title), closeBtn);
  const body = el('div', { class: 'modal-body' });
  modal.append(head, body);
  backdrop.append(modal);

  let closed = false;
  const shell = { backdrop, modal, head, body, close };
  function close() {
    if (closed) return;
    closed = true;
    openModals.delete(shell);
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    onClose?.();
  }
  function onKey(e) {
    if (e.key === 'Escape') close();
  }
  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) close();
  });
  document.addEventListener('keydown', onKey);
  openModals.add(shell);
  document.getElementById('modal-root').append(backdrop);
  return shell;
}

export function closeAllModals() {
  for (const shell of [...openModals]) shell.close();
}

export function confirmDialog({
  title,
  message,
  confirmText = 'تأیید',
  cancelText = 'انصراف',
  danger = false,
}) {
  return new Promise((resolve) => {
    const shell = openModalShell({ title, onClose: () => resolve(false) });
    shell.body.append(el('p', { class: 'modal-text' }, message));
    const cancelBtn = el('button', { type: 'button', class: 'btn btn-ghost' }, cancelText);
    const okBtn = el(
      'button',
      { type: 'button', class: `btn ${danger ? 'btn-danger' : 'btn-primary'}` },
      confirmText
    );
    cancelBtn.addEventListener('click', () => shell.close());
    okBtn.addEventListener('click', () => {
      resolve(true);
      shell.close();
    });
    shell.modal.append(el('div', { class: 'modal-foot' }, el('span', { class: 'spacer' }), cancelBtn, okBtn));
    setTimeout(() => cancelBtn.focus(), 20);
  });
}

/* ----------------------------------- API ---------------------------------- */
export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

let unauthorizedHandler = null;
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError('ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید.', 0, 'network');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON response */
  }
  if (!res.ok) {
    const err = new ApiError(
      data?.error?.message || 'خطایی رخ داد. لطفاً دوباره تلاش کنید.',
      res.status,
      data?.error?.code || 'error'
    );
    if (res.status === 401 && !path.startsWith('/api/auth/') && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw err;
  }
  return data;
}

/* ---------------------------------- Theme --------------------------------- */
const THEME_KEY = 'mamali-theme';
const darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export function storedTheme() {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'light' || t === 'dark') return t;
  } catch {
    /* storage may be unavailable */
  }
  return darkQuery?.matches ? 'dark' : 'light';
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const btn = document.getElementById('btn-theme');
  if (btn) btn.innerHTML = theme === 'dark' ? ICONS.sun : ICONS.moon;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0a1315' : '#0f766e');
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* ignore */
  }
}
