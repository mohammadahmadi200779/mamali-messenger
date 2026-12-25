/* ==========================================================================
   Mamali Messenger — frontend application (vanilla ES modules, no build step)
   ========================================================================== */
import {
  api,
  applyTheme,
  closeAllModals,
  confirmDialog,
  dayKey,
  el,
  fillAvatar,
  fmtNum,
  fmtTime,
  formatChatTime,
  formatDay,
  formatLastSeen,
  ICONS,
  setUnauthorizedHandler,
  storedTheme,
  toast,
} from './ui.js';
import { openNewChatModal, openProfileModal, openResetModal, fillUserAvatar } from './modals.js';
import { createCallManager } from './calls.js';

const $ = (id) => document.getElementById(id);

const dom = {
  authView: $('auth-view'),
  authForm: $('auth-form'),
  authSubmit: $('auth-submit'),
  authError: $('auth-error'),
  authTitle: $('auth-title'),
  authDesc: $('auth-desc'),
  username: $('auth-username'),
  password: $('auth-password'),
  displayName: $('auth-display-name'),
  fieldDisplayName: $('field-display-name'),
  appView: $('app-view'),
  btnTheme: $('btn-theme'),
  btnNewChat: $('btn-new-chat'),
  btnEmptyNewChat: $('btn-empty-new-chat'),
  meBar: $('me-bar'),
  meAvatar: $('me-avatar'),
  meName: $('me-name'),
  meUsername: $('me-username'),
  chatSearch: $('chat-search'),
  chatList: $('chat-list'),
  emptyState: $('empty-state'),
  chatView: $('chat-view'),
  btnBack: $('btn-back'),
  chatHeadAvatar: $('chat-head-avatar'),
  chatHeadTitle: $('chat-head-title'),
  chatHeadSub: $('chat-head-sub'),
  messages: $('messages'),
  btnJumpNew: $('btn-jump-new'),
  typingBar: $('typing-bar'),
  composer: $('composer'),
  editBanner: $('edit-banner'),
  btnCancelEdit: $('btn-cancel-edit'),
  msgInput: $('msg-input'),
  btnEmoji: $('btn-emoji'),
  emojiPicker: $('emoji-picker'),
  btnSend: $('btn-send'),
  connBanner: $('conn-banner'),
  field2fa: $('field-2fa'),
  auth2faCode: $('auth-2fa-code'),
  btnForgot: $('btn-forgot'),
  chatHeadActions: $('chat-head-actions'),
  channelBar: $('channel-bar'),
  channelBarText: $('channel-bar-text'),
  btnLeaveChannel: $('btn-leave-channel'),
  composerWrap: $('composer-wrap'),
  btnInstall: $('btn-install'),
  callRoot: $('call-root'),
};

const state = {
  me: null,
  chats: new Map(),
  activeChatId: null,
  messages: new Map(),
  hasMore: new Map(),
  loadingOlder: new Set(),
  deferred: new Map(),
  online: new Set(),
  typing: new Map(),
  drafts: new Map(),
  filter: '',
  editing: null,
  ws: null,
  wsEverOpened: false,
  lastRenderedDay: null,
};

const BASE_TITLE = 'مملی مسنجر | پیام‌رسان متن‌باز';
const isMobile = () => window.innerWidth <= 860;

const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

const callManager = createCallManager({
  root: dom.callRoot,
  getMe: () => state.me,
  getChat: (id) => state.chats.get(id),
  isOnline: (id) => state.online.has(id),
  sendWS: (payload) => sendWS(payload),
});

/* ================================ Auth view ================================ */
const AUTH_COPY = {
  login: {
    title: 'خوش آمدید 👋',
    desc: 'برای ادامه وارد حساب کاربری‌تان شوید.',
    submit: 'ورود به مملی مسنجر',
    autocomplete: 'current-password',
  },
  register: {
    title: 'ساخت حساب جدید ✨',
    desc: 'در چند ثانیه عضو مملی مسنجر شوید و گفتگو را شروع کنید.',
    submit: 'ثبت‌نام و ورود',
    autocomplete: 'new-password',
  },
};
let authMode = 'login';
let authBusy = false;
let twoFactorPending = false;

function hideAuthError() {
  dom.authError.classList.add('hidden');
  dom.authError.textContent = '';
}

function showAuthError(message) {
  dom.authError.textContent = message;
  dom.authError.classList.remove('hidden');
  dom.authError.style.animation = 'none';
  void dom.authError.offsetWidth;
  dom.authError.style.animation = '';
}

function setAuthMode(mode) {
  authMode = mode === 'register' ? 'register' : 'login';
  document.querySelectorAll('.auth-tab').forEach((tab) => {
    const active = tab.dataset.authTab === authMode;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  dom.fieldDisplayName.classList.toggle('hidden', authMode !== 'register');
  const copy = AUTH_COPY[authMode];
  dom.authTitle.textContent = copy.title;
  dom.authDesc.textContent = copy.desc;
  dom.username.setAttribute('autocomplete', 'username');
  dom.password.setAttribute('autocomplete', copy.autocomplete);
  dom.authSubmit.textContent = copy.submit;
  if (mode !== 'login' || !twoFactorPending) {
    twoFactorPending = false;
    dom.field2fa.classList.add('hidden');
    dom.auth2faCode.value = '';
  }
  hideAuthError();
}

function authSubmitLabel() {
  if (twoFactorPending) return 'تأیید کد و ورود';
  return AUTH_COPY[authMode].submit;
}

function setAuthBusy(busy) {
  authBusy = busy;
  dom.authSubmit.disabled = busy;
  dom.authSubmit.textContent = busy ? 'لطفاً صبر کنید…' : authSubmitLabel();
}

async function onAuthSubmit(e) {
  e.preventDefault();
  if (authBusy) return;
  hideAuthError();
  const username = dom.username.value.trim().toLowerCase();
  const password = dom.password.value;
  const displayName = dom.displayName.value.trim().replace(/\s+/g, ' ');

  if (authMode === 'register') {
    if (!displayName) return showAuthError('لطفاً نام نمایشی خود را وارد کنید.');
    if (displayName.length > 40) return showAuthError('نام نمایشی حداکثر ۴۰ کاراکتر می‌تواند باشد.');
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      return showAuthError('نام کاربری باید ۳ تا ۲۰ کاراکتر و شامل حروف انگلیسی کوچک، عدد یا _ باشد.');
    }
    if (password.length < 6) return showAuthError('رمز عبور باید حداقل ۶ کاراکتر باشد.');
  } else if (!username || !password) {
    return showAuthError('نام کاربری و رمز عبور را وارد کنید.');
  }

  setAuthBusy(true);
  try {
    const payload =
      authMode === 'register' ? { username, displayName, password } : { username, password };
    if (authMode === 'login' && (twoFactorPending || dom.auth2faCode.value.trim())) {
      payload.code = dom.auth2faCode.value.trim();
    }
    let data;
    try {
      data = await api(`/api/auth/${authMode}`, { method: 'POST', body: payload });
    } catch (err) {
      if (err.code === 'two_factor_required' || err.code === 'invalid_two_factor') {
        twoFactorPending = true;
        dom.field2fa.classList.remove('hidden');
        dom.auth2faCode.focus();
      }
      throw err;
    }
    const wasRegister = authMode === 'register';
    twoFactorPending = false;
    dom.field2fa.classList.add('hidden');
    dom.auth2faCode.value = '';
    dom.password.value = '';
    await enterApp(data.user);
    toast(
      wasRegister ? 'حساب شما ساخته شد؛ به مملی مسنجر خوش آمدید! 🎉' : `سلام ${data.user.displayName} 👋`,
      'success'
    );
  } catch (err) {
    showAuthError(err.message);
  } finally {
    setAuthBusy(false);
  }
}

/* ============================== App lifecycle ============================== */
let reconnectTimer = null;
let reconnectAttempts = 0;
let typingStopTimer = null;
let typingSentFor = null;
let typingSentAt = 0;
let logoutBusy = false;

setUnauthorizedHandler(() => handleSessionExpired());

function isConnected() {
  return Boolean(state.ws && state.ws.readyState === WebSocket.OPEN);
}

function sendWS(payload) {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) return false;
  try {
    state.ws.send(JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

function stopTypingNow() {
  clearTimeout(typingStopTimer);
  typingStopTimer = null;
  if (typingSentFor != null) {
    const chatId = typingSentFor;
    typingSentFor = null;
    sendWS({ type: 'typing', chatId, isTyping: false });
  }
}

function resetClientState() {
  stopTypingNow();
  state.me = null;
  state.chats.clear();
  state.messages.clear();
  state.hasMore.clear();
  state.loadingOlder.clear();
  state.deferred.clear();
  state.online.clear();
  state.typing.clear();
  state.drafts.clear();
  state.activeChatId = null;
  state.filter = '';
  state.editing = null;
  state.lastRenderedDay = null;
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  reconnectAttempts = 0;
  const socket = state.ws;
  state.ws = null;
  state.wsEverOpened = false;
  if (socket) {
    socket.onopen = null;
    socket.onmessage = null;
    socket.onclose = null;
    socket.onerror = null;
    try {
      socket.close(1000, 'reset');
    } catch {
      /* ignore */
    }
  }
  dom.appView.classList.remove('chat-open');
  dom.chatView.classList.add('hidden');
  dom.emptyState.classList.remove('hidden');
  dom.connBanner.classList.add('hidden');
  dom.chatSearch.value = '';
  dom.chatList.replaceChildren();
  dom.messages.replaceChildren();
  dom.msgInput.value = '';
  dom.msgInput.style.height = '';
  dom.typingBar.replaceChildren();
  dom.editBanner.classList.add('hidden');
  dom.emojiPicker.classList.add('hidden');
  dom.btnJumpNew.classList.add('hidden');
  callManager.endAll(false);
  dom.channelBar.classList.add('hidden');
  dom.chatHeadActions.replaceChildren();
  dom.composerWrap.classList.remove('hidden');
  closeAllModals();
  dom.authForm.reset();
  document.title = BASE_TITLE;
}

function showAuth() {
  resetClientState();
  document.body.classList.remove('in-app');
  dom.appView.classList.add('hidden');
  dom.authView.classList.remove('hidden');
  setAuthMode('login');
  setAuthBusy(false);
}

function handleSessionExpired() {
  if (!state.me) return;
  showAuth();
  toast('نشست شما به پایان رسیده است؛ لطفاً دوباره وارد شوید.', 'error', 5000);
}

async function logout() {
  if (logoutBusy) return;
  logoutBusy = true;
  showAuth();
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch {
    /* the local session is already cleared */
  }
  logoutBusy = false;
  toast('با موفقیت از حساب خارج شدید.', 'success');
}

async function enterApp(user) {
  state.me = user;
  document.body.classList.add('in-app');
  dom.authView.classList.add('hidden');
  dom.appView.classList.remove('hidden');
  dom.appView.classList.remove('chat-open');
  dom.chatView.classList.add('hidden');
  dom.emptyState.classList.remove('hidden');
  dom.connBanner.classList.add('hidden');
  closeAllModals();
  state.wsEverOpened = false;
  renderMe();
  connectSocket();
  await loadChats();
}

function renderMe() {
  if (!state.me) return;
  fillUserAvatar(dom.meAvatar, state.me, { size: 'md' });
  dom.meName.textContent = state.me.displayName;
  dom.meUsername.textContent = '@' + state.me.username;
}

/* ================================ WebSocket ================================ */
function scheduleReconnect() {
  if (!state.me) return;
  clearTimeout(reconnectTimer);
  const delay = Math.min(12000, 700 * 2 ** Math.min(reconnectAttempts, 4)) + Math.random() * 300;
  reconnectAttempts += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectSocket();
  }, delay);
}

function connectSocket() {
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  if (!state.me) return;
  if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  let socket;
  try {
    socket = new WebSocket(`${proto}://${location.host}/ws`);
  } catch {
    scheduleReconnect();
    return;
  }
  state.ws = socket;

  socket.onopen = () => {
    if (state.ws !== socket) return;
    const wasReconnect = state.wsEverOpened;
    state.wsEverOpened = true;
    reconnectAttempts = 0;
    dom.connBanner.classList.add('hidden');
    if (wasReconnect) resyncAfterReconnect();
  };

  socket.onmessage = (ev) => {
    if (state.ws !== socket) return;
    let data;
    try {
      data = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (data && typeof data.type === 'string') handleSocketEvent(data);
  };

  socket.onclose = (ev) => {
    if (state.ws !== socket) return;
    state.ws = null;
    callManager.handleSocketClose();
    if (!state.me) return;
    if (ev.code === 4401) {
      handleSessionExpired();
      return;
    }
    dom.connBanner.classList.remove('hidden');
    scheduleReconnect();
  };

  socket.onerror = () => {
    /* onclose takes care of reconnecting */
  };
}

async function resyncAfterReconnect() {
  if (!state.me) return;
  try {
    const data = await api('/api/chats');
    if (!state.me) return;
    state.chats = new Map(data.chats.map((c) => [c.id, c]));
  } catch {
    return;
  }
  const activeId = state.activeChatId;
  if (activeId && state.chats.has(activeId)) {
    state.deferred.delete(activeId);
    try {
      const data = await api(`/api/chats/${activeId}/messages?limit=50`);
      if (!state.me) return;
      if (state.activeChatId === activeId) {
        state.messages.set(activeId, data.messages);
        state.hasMore.set(activeId, data.hasMore);
        renderMessages({ scroll: 'bottom' });
        dom.btnJumpNew.classList.add('hidden');
        markRead(activeId);
      }
    } catch {
      /* keep the cached messages */
    }
  } else if (activeId) {
    closeActiveChatToEmpty();
  }
  renderChatList();
  updateChatHeader();
  renderTypingBar();
  updateTitle();
}

function handleSocketEvent(data) {
  switch (data.type) {
    case 'hello': {
      state.online.clear();
      for (const id of data.online || []) state.online.add(id);
      state.online.add(state.me.id);
      refreshPresenceUI();
      break;
    }
    case 'presence': {
      const online = Boolean(data.online);
      if (online) state.online.add(data.userId);
      else state.online.delete(data.userId);
      if (data.lastSeenAt) {
        for (const chat of state.chats.values()) {
          for (const member of chat.members) {
            if (member.id === data.userId) member.lastSeenAt = data.lastSeenAt;
          }
        }
      }
      refreshPresenceUI();
      break;
    }
    case 'message:new':
      onNewMessage(data.message);
      break;
    case 'message:updated':
      onUpdatedMessage(data.message);
      break;
    case 'read':
      onRead(data);
      break;
    case 'typing':
      onTypingEvent(data);
      break;
    case 'chat:new':
      onChatNew(data.chat);
      break;
    case 'chat:left':
      onChatLeft(data.chatId);
      break;
    case 'user:updated':
      onUserUpdated(data.user);
      break;
    case 'error':
      toast(data.message || 'خطایی رخ داد.', 'error');
      break;
    default:
      if (data.type.startsWith('call:')) callManager.handleEvent(data);
      break;
  }
}

/* ================================= Chats ================================= */
function chatOther(chat) {
  return chat.members.find((m) => m.id !== state.me.id) || null;
}

function chatTitle(chat) {
  if (chat.type === 'group') return chat.title || 'گروه بدون نام';
  if (chat.type === 'channel') return chat.title || 'کانال بدون نام';
  const other = chatOther(chat);
  return other ? other.displayName : 'کاربر حذف‌شده';
}

function chatAvatarSpec(chat) {
  if (chat.type === 'group') {
    return { name: chat.title || 'گروه', seed: `group-${chat.id}`, group: true, online: false };
  }
  if (chat.type === 'channel') {
    return { name: chat.title || 'کانال', seed: `channel-${chat.id}`, channel: true, online: false };
  }
  const other = chatOther(chat) || { displayName: '؟', username: 'unknown', id: 0 };
  return {
    name: other.displayName,
    seed: other.username,
    avatar: other.avatar || '',
    group: false,
    online: state.online.has(other.id),
  };
}

function canPostIn(chat) {
  if (!chat) return false;
  if (chat.type !== 'channel') return true;
  return chat.viewerRole === 'owner' || chat.viewerRole === 'admin';
}

function memberName(chat, userId) {
  if (userId === state.me.id) return state.me.displayName;
  const member = chat.members.find((m) => m.id === userId);
  return member ? member.displayName : 'کاربر';
}

function typingUsers(chatId) {
  const map = state.typing.get(chatId);
  if (!map || !map.size) return [];
  const chat = state.chats.get(chatId);
  if (!chat) return [];
  return [...map.keys()]
    .map((userId) => chat.members.find((m) => m.id === userId))
    .filter(Boolean);
}

function sortedChats() {
  return [...state.chats.values()].sort(
    (a, b) =>
      (b.lastMessage?.createdAt ?? b.createdAt) - (a.lastMessage?.createdAt ?? a.createdAt)
  );
}

function previewFor(chat) {
  if (typingUsers(chat.id).length) return { text: 'در حال نوشتن…', typing: true };
  const last = chat.lastMessage;
  if (!last) {
    return {
      text: chat.type === 'channel' ? 'هنوز پیامی در کانال منتشر نشده است.' : 'هنوز پیامی فرستاده نشده؛ گفتگو را شروع کنید.',
      muted: true,
    };
  }
  if (last.deletedAt) return { text: 'پیام حذف شد', muted: true };
  let prefix = null;
  if (last.senderId === state.me.id) prefix = 'شما';
  else if (chat.type !== 'direct') prefix = memberName(chat, last.senderId);
  return { text: last.body.replace(/\s+/g, ' ').trim(), prefix };
}

function renderChatList() {
  if (!state.me) return;
  const filter = state.filter.trim().toLowerCase();
  let chats = sortedChats();
  if (filter) {
    chats = chats.filter((chat) => {
      const haystack = [
        chatTitle(chat),
        ...chat.members.map((m) => `${m.displayName} ${m.username}`),
        chat.lastMessage?.body || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(filter);
    });
  }

  dom.chatList.replaceChildren();
  if (!chats.length) {
    dom.chatList.append(
      el(
        'p',
        { class: 'chat-list-empty' },
        state.chats.size === 0
          ? 'هنوز گفتگویی ندارید. با دکمه + در بالای صفحه یک گفتگوی تازه شروع کنید.'
          : 'گفتگویی با این عبارت پیدا نشد.'
      )
    );
    return;
  }

  const frag = document.createDocumentFragment();
  for (const chat of chats) {
    const active = chat.id === state.activeChatId;
    const preview = previewFor(chat);
    const spec = chatAvatarSpec(chat);
    const avatar = el('span');
    fillAvatar(avatar, { ...spec, size: 'md' });

    const previewEl = el('span', {
      class: `ci-preview${preview.typing ? ' typing' : ''}${preview.muted ? ' muted-italic' : ''}`,
    });
    if (preview.prefix) previewEl.append(el('span', { class: 'ci-prefix' }, `${preview.prefix}: `));
    previewEl.append(preview.text);

    const unread = active ? 0 : chat.unread || 0;
    const time = chat.lastMessage?.createdAt ?? chat.createdAt;

    const item = el(
      'button',
      {
        type: 'button',
        class: `chat-item${active ? ' active' : ''}`,
        dataset: { chatId: String(chat.id) },
        'aria-current': active ? 'true' : 'false',
        onclick: () => openChat(chat.id),
      },
      avatar,
      el(
        'span',
        { class: 'ci-main' },
        el(
          'span',
          { class: 'ci-top' },
          el('span', { class: 'ci-title' }, chatTitle(chat)),
          el('span', { class: 'ci-time' }, formatChatTime(time))
        ),
        el(
          'span',
          { class: 'ci-bottom' },
          previewEl,
          unread > 0
            ? el(
                'span',
                { class: 'ci-badge', 'aria-label': `${unread} پیام خوانده‌نشده` },
                unread > 99 ? '۹۹+' : fmtNum(unread)
              )
            : null
        )
      )
    );
    frag.append(item);
  }
  dom.chatList.append(frag);
}

function updateTitle() {
  const total = [...state.chats.values()].reduce((sum, chat) => sum + (chat.unread || 0), 0);
  document.title = total > 0 ? `(${fmtNum(total)}) مملی مسنجر` : BASE_TITLE;
}

function updateModalPresence() {
  document.querySelectorAll('#modal-root .user-row[data-user-id]').forEach((row) => {
    const avatar = row.querySelector('.avatar');
    if (!avatar) return;
    fillAvatar(avatar, {
      name: row.dataset.name || 'کاربر',
      seed: row.dataset.seed || 'x',
      avatar: row.dataset.avatar || '',
      size: 'md',
      online: state.online.has(Number(row.dataset.userId)),
    });
  });
}

function refreshPresenceUI() {
  if (!state.me) return;
  renderChatList();
  updateChatHeader();
  updateModalPresence();
}

function closeActiveChatToEmpty() {
  state.activeChatId = null;
  dom.appView.classList.remove('chat-open');
  dom.chatView.classList.add('hidden');
  dom.emptyState.classList.remove('hidden');
  dom.btnJumpNew.classList.add('hidden');
}

async function loadChats() {
  try {
    const data = await api('/api/chats');
    if (!state.me) return;
    state.chats = new Map(data.chats.map((chat) => [chat.id, chat]));
    if (state.activeChatId) {
      if (state.chats.has(state.activeChatId)) {
        updateChatHeader();
        renderTypingBar();
        updateTicks(state.chats.get(state.activeChatId));
      } else {
        closeActiveChatToEmpty();
      }
    }
    renderChatList();
    updateTitle();
  } catch (err) {
    if (state.me) toast(err.message, 'error');
  }
}

function updateChatHeader() {
  if (!state.me) return;
  const chat = state.chats.get(state.activeChatId);
  if (!chat) return;
  fillAvatar(dom.chatHeadAvatar, { ...chatAvatarSpec(chat), size: 'md' });
  dom.chatHeadTitle.textContent = chatTitle(chat);
  updateHeadActions(chat);
  updateChannelUI(chat);
  const sub = dom.chatHeadSub;
  sub.replaceChildren();

  if (chat.type === 'direct') {
    const other = chatOther(chat);
    if (other && state.online.has(other.id)) {
      sub.append(el('span', { class: 'sub-online' }, 'آنلاین'));
    } else {
      sub.append(other ? formatLastSeen(other.lastSeenAt) : 'آفلاین');
    }
  } else if (chat.type === 'channel') {
    sub.append(`${fmtNum(chat.members.length)} عضو${chat.description ? ' • ' + chat.description : ''}`);
  } else {
    const parts = [`${fmtNum(chat.members.length)} عضو`];
    const onlineCount = chat.members.filter((m) => state.online.has(m.id)).length;
    if (onlineCount > 0) parts.push(`${fmtNum(onlineCount)} نفر آنلاین`);
    sub.append(parts.join(' • '));
  }
}

function updateHeadActions(chat) {
  dom.chatHeadActions.replaceChildren();
  if (chat.type !== 'direct') return;
  const mk = (icon, label, video) => {
    const btn = el('button', {
      type: 'button',
      class: 'icon-btn call-action',
      title: label,
      'aria-label': label,
      html: icon,
    });
    btn.addEventListener('click', () => callManager.start(chat, video));
    return btn;
  };
  dom.chatHeadActions.append(mk(ICONS.phone, 'تماس صوتی', false), mk(ICONS.video, 'تماس تصویری', true));
}

function updateChannelUI(chat) {
  const isChannel = chat?.type === 'channel';
  dom.channelBar.classList.toggle('hidden', !isChannel);
  if (!isChannel) {
    dom.composerWrap.classList.remove('hidden');
    return;
  }
  const canPost = canPostIn(chat);
  dom.composerWrap.classList.toggle('hidden', !canPost);
  dom.channelBarText.textContent = canPost
    ? 'شما مدیر این کانال هستید؛ پیام‌های شما برای همهٔ اعضا منتشر می‌شود.'
    : 'فقط مدیران کانال می‌توانند پیام ارسال کنند.';
  dom.btnLeaveChannel.classList.toggle('hidden', chat.viewerRole === 'owner');
}

async function openChat(chatId) {
  const chat = state.chats.get(chatId);
  if (!chat || !state.me) return;

  if (state.activeChatId !== chatId) {
    stopTypingNow();
    if (state.editing) cancelEdit();
    closeEmojiPicker();
  }
  state.activeChatId = chatId;
  dom.appView.classList.add('chat-open');
  dom.emptyState.classList.add('hidden');
  dom.chatView.classList.remove('hidden');
  dom.btnJumpNew.classList.add('hidden');
  chat.unread = 0;
  dom.msgInput.value = state.drafts.get(chatId) || '';
  autoGrowInput();
  updateSendBtn();
  updateChatHeader();
  renderTypingBar();
  renderChatList();
  updateTitle();

  let list = state.messages.get(chatId);
  if (!list) {
    dom.messages.replaceChildren(el('p', { class: 'messages-loading' }, 'در حال بارگذاری پیام‌ها…'));
    try {
      const data = await api(`/api/chats/${chatId}/messages?limit=50`);
      if (!state.me) return;
      const extra = state.deferred.get(chatId) || [];
      state.deferred.delete(chatId);
      let loaded = data.messages;
      if (extra.length) {
        const ids = new Set(loaded.map((m) => m.id));
        loaded = [...loaded, ...extra.filter((m) => !ids.has(m.id))].sort((a, b) => a.id - b.id);
      }
      if (!state.messages.has(chatId)) {
        state.messages.set(chatId, loaded);
        state.hasMore.set(chatId, data.hasMore);
      }
      list = state.messages.get(chatId);
      if (state.activeChatId !== chatId) return;
    } catch (err) {
      if (state.activeChatId === chatId) {
        dom.messages.replaceChildren(
          el('p', { class: 'messages-empty' }, `بارگذاری پیام‌ها ناموفق بود: ${err.message}`)
        );
      }
      return;
    }
  }

  if (state.activeChatId !== chatId) return;
  renderMessages({ scroll: 'bottom' });
  markRead(chatId);
  if (!isMobile() && window.matchMedia('(hover: hover)').matches) dom.msgInput.focus();
}

function closeChatOnMobile() {
  stopTypingNow();
  if (state.editing) cancelEdit();
  closeEmojiPicker();
  state.activeChatId = null;
  dom.appView.classList.remove('chat-open');
  dom.chatView.classList.add('hidden');
  dom.emptyState.classList.remove('hidden');
  dom.btnJumpNew.classList.add('hidden');
  renderChatList();
  updateTitle();
}

/* ================================ Messages =============================== */
function renderMessages({ scroll } = {}) {
  const chatId = state.activeChatId;
  const chat = state.chats.get(chatId);
  if (!chat) return;
  const list = state.messages.get(chatId) || [];
  const prevHeight = dom.messages.scrollHeight;
  const prevTop = dom.messages.scrollTop;
  const frag = document.createDocumentFragment();

  if (state.hasMore.get(chatId)) frag.append(buildLoadMore());
  if (!list.length) {
    const channel = chat.type === 'channel';
    frag.append(
      el(
        'div',
        { class: 'messages-empty' },
        el('strong', {}, channel ? 'کانال هنوز پیامی ندارد' : 'شروع یک گفتگوی تازه'),
        channel
          ? canPostIn(chat)
            ? 'اولین پیام کانال را شما منتشر کنید! 📣'
            : 'به‌محض انتشار اولین پیام توسط مدیران، اینجا نمایش داده می‌شود.'
          : 'هنوز پیامی در این گفتگو نیست. اولین پیام را شما بفرستید! 🌱'
      )
    );
  }

  let lastDay = null;
  for (const msg of list) {
    const dk = dayKey(msg.createdAt);
    if (dk !== lastDay) {
      frag.append(el('div', { class: 'day-sep' }, formatDay(msg.createdAt)));
      lastDay = dk;
    }
    frag.append(buildMessageEl(msg, chat));
  }
  state.lastRenderedDay = lastDay;
  dom.messages.replaceChildren(frag);
  updateTicks(chat);

  if (scroll === 'bottom') dom.messages.scrollTop = dom.messages.scrollHeight;
  else if (scroll === 'preserve') {
    dom.messages.scrollTop = prevTop + (dom.messages.scrollHeight - prevHeight);
  }
}

function buildLoadMore() {
  return el(
    'button',
    { type: 'button', class: 'load-more', onclick: loadOlderMessages },
    el('span', { class: 'lm-ico', html: ICONS.chevronUp }),
    el('span', { class: 'lm-label' }, 'پیام‌های قدیمی‌تر')
  );
}

function buildMessageEl(msg, chat) {
  const own = msg.senderId === state.me.id;
  const deleted = Boolean(msg.deletedAt);
  const row = el('div', {
    class: `msg-row ${own ? 'own' : 'other'}`,
    dataset: { messageId: String(msg.id) },
  });

  if (!own && chat.type !== 'direct') {
    const sender = chat.members.find((m) => m.id === msg.senderId) || { displayName: 'کاربر', username: 'unknown' };
    const avatar = el('span');
    fillUserAvatar(avatar, sender, { size: 'sm', className: 'msg-avatar' });
    row.append(avatar);
  }

  const bubble = el('div', { class: `bubble${deleted ? ' deleted' : ''}` });
  if (!own && chat.type !== 'direct') {
    bubble.append(el('div', { class: 'msg-sender' }, memberName(chat, msg.senderId)));
  }
  bubble.append(el('div', { class: 'msg-text' }, deleted ? 'این پیام حذف شد' : msg.body));

  const meta = el('div', { class: 'msg-meta' });
  if (msg.editedAt && !deleted) meta.append(el('span', { class: 'msg-edited' }, 'ویرایش‌شده'));
  meta.append(el('span', { class: 'msg-time' }, fmtTime.format(msg.createdAt)));
  if (own && !deleted && chat.type !== 'channel') meta.append(el('span', { class: 'ticks', html: ICONS.singleCheck }));
  bubble.append(meta);

  if (own && !deleted) {
    const editBtn = el('button', {
      type: 'button',
      class: 'msg-action',
      title: 'ویرایش پیام',
      'aria-label': 'ویرایش پیام',
      html: ICONS.edit,
    });
    const delBtn = el('button', {
      type: 'button',
      class: 'msg-action danger',
      title: 'حذف پیام',
      'aria-label': 'حذف پیام',
      html: ICONS.trash,
    });
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      startEdit(msg);
    });
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteMessage(msg);
    });
    bubble.append(el('div', { class: 'msg-actions' }, editBtn, delBtn));
    bubble.addEventListener('click', () => {
      if (window.matchMedia('(hover: none)').matches) row.classList.toggle('show-actions');
    });
  }

  row.append(bubble);
  return row;
}

function updateTicks(chat) {
  if (!chat || state.activeChatId !== chat.id || !state.me) return;
  if (chat.type === 'channel') return;
  const list = state.messages.get(chat.id) || [];
  const byId = new Map(list.map((m) => [m.id, m]));
  const others = chat.members.filter((m) => m.id !== state.me.id);
  dom.messages.querySelectorAll('.msg-row.own[data-message-id]').forEach((row) => {
    const ticks = row.querySelector('.ticks');
    if (!ticks) return;
    const msg = byId.get(Number(row.dataset.messageId));
    if (!msg) return;
    const read = others.length > 0 && others.every((m) => (m.lastReadMessageId || 0) >= msg.id);
    if (ticks.classList.contains('read') !== read) {
      ticks.classList.toggle('read', read);
      ticks.innerHTML = read ? ICONS.doubleCheck : ICONS.singleCheck;
    }
  });
}

function appendMessageToDom(msg, chat) {
  const empty = dom.messages.querySelector('.messages-empty');
  if (empty) empty.remove();
  const dk = dayKey(msg.createdAt);
  if (dk !== state.lastRenderedDay) {
    dom.messages.append(el('div', { class: 'day-sep' }, formatDay(msg.createdAt)));
    state.lastRenderedDay = dk;
  }
  dom.messages.append(buildMessageEl(msg, chat));
  updateTicks(chat);
}

async function loadOlderMessages() {
  const chatId = state.activeChatId;
  if (!chatId || state.loadingOlder.has(chatId) || !state.hasMore.get(chatId)) return;
  const list = state.messages.get(chatId) || [];
  if (!list.length) return;
  const before = list[0].id;
  state.loadingOlder.add(chatId);
  const btn = dom.messages.querySelector('.load-more');
  if (btn) {
    btn.disabled = true;
    const label = btn.querySelector('.lm-label');
    if (label) label.textContent = 'در حال بارگذاری…';
  }
  try {
    const data = await api(`/api/chats/${chatId}/messages?limit=50&before=${before}`);
    if (!state.me) return;
    const existing = state.messages.get(chatId) || [];
    const ids = new Set(existing.map((m) => m.id));
    const older = data.messages.filter((m) => !ids.has(m.id));
    state.messages.set(chatId, [...older, ...existing]);
    state.hasMore.set(chatId, data.hasMore);
    state.loadingOlder.delete(chatId);
    if (state.activeChatId === chatId) renderMessages({ scroll: 'preserve' });
  } catch (err) {
    state.loadingOlder.delete(chatId);
    toast(err.message, 'error');
    if (btn) {
      btn.disabled = false;
      const label = btn.querySelector('.lm-label');
      if (label) label.textContent = 'پیام‌های قدیمی‌تر';
    }
  }
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function upsertChat(chat) {
  if (!chat || !state.me) return;
  const existing = state.chats.get(chat.id);
  state.chats.set(
    chat.id,
    existing ? { ...chat, unread: Math.max(chat.unread || 0, existing.unread || 0) } : chat
  );
}

function onNewMessage(msg) {
  if (!state.me) return;
  const chat = state.chats.get(msg.chatId);
  if (!chat) {
    loadChats();
    return;
  }
  const list = state.messages.get(msg.chatId);
  if (!list) {
    const pending = state.deferred.get(msg.chatId) || [];
    if (!pending.some((m) => m.id === msg.id)) pending.push(msg);
    state.deferred.set(msg.chatId, pending);
  } else if (!list.some((m) => m.id === msg.id)) {
    list.push(msg);
  }
  chat.lastMessage = msg;

  const own = msg.senderId === state.me.id;
  if (removeTypingUser(msg.chatId, msg.senderId)) afterTypingChanged(msg.chatId);

  const isActive = state.activeChatId === msg.chatId;
  const visible = document.visibilityState === 'visible';

  if (isActive) {
    if (list) {
      const nearBottom =
        dom.messages.scrollHeight - dom.messages.scrollTop - dom.messages.clientHeight < 90;
      appendMessageToDom(msg, chat);
      if (nearBottom) {
        dom.messages.scrollTop = dom.messages.scrollHeight;
        dom.btnJumpNew.classList.add('hidden');
      } else if (!own) {
        dom.btnJumpNew.classList.remove('hidden');
      }
    }
    if (own || visible) markRead(msg.chatId);
    else if (!own) chat.unread = (chat.unread || 0) + 1;
  } else if (!own) {
    chat.unread = (chat.unread || 0) + 1;
  }

  renderChatList();
  updateTitle();
}

function onUpdatedMessage(msg) {
  if (!state.me) return;
  const chat = state.chats.get(msg.chatId);
  if (!chat) return;
  const list = state.messages.get(msg.chatId);
  if (list) {
    const idx = list.findIndex((m) => m.id === msg.id);
    if (idx !== -1) list[idx] = msg;
  }
  if (chat.lastMessage && chat.lastMessage.id === msg.id) chat.lastMessage = msg;
  if (state.editing && state.editing.messageId === msg.id && msg.deletedAt) cancelEdit();

  if (state.activeChatId === msg.chatId && list) {
    const oldRow = dom.messages.querySelector(`.msg-row[data-message-id="${msg.id}"]`);
    if (oldRow) {
      const newRow = buildMessageEl(msg, chat);
      if (oldRow.classList.contains('show-actions')) newRow.classList.add('show-actions');
      oldRow.replaceWith(newRow);
      updateTicks(chat);
    }
  }
  renderChatList();
}

function markRead(chatId) {
  const chat = state.chats.get(chatId);
  if (!chat || !state.me) return;
  const list = state.messages.get(chatId);
  chat.unread = 0;
  if (!list || !list.length) return;
  const mine = chat.members.find((m) => m.id === state.me.id);
  if (!mine) return;
  const lastId = list[list.length - 1].id;
  if ((mine.lastReadMessageId || 0) >= lastId) return;
  const prev = mine.lastReadMessageId || 0;
  mine.lastReadMessageId = lastId;
  if (!sendWS({ type: 'read', chatId, messageId: lastId })) mine.lastReadMessageId = prev;
}

function onRead({ chatId, userId, messageId }) {
  const chat = state.chats.get(chatId);
  if (!chat) return;
  const member = chat.members.find((m) => m.id === userId);
  if (!member) return;
  if ((member.lastReadMessageId || 0) < messageId) member.lastReadMessageId = messageId;
  if (state.activeChatId === chatId) updateTicks(chat);
}

function onUserUpdated(user) {
  if (!state.me || !user) return;
  if (user.id === state.me.id) {
    state.me = { ...state.me, ...user };
    renderMe();
  }
  for (const chat of state.chats.values()) {
    for (let i = 0; i < chat.members.length; i++) {
      if (chat.members[i].id === user.id) {
        chat.members[i] = {
          ...chat.members[i],
          displayName: user.displayName,
          username: user.username,
          bio: user.bio,
          avatar: user.avatar || '',
        };
      }
    }
  }
  renderChatList();
  updateChatHeader();
  if (state.activeChatId && state.messages.has(state.activeChatId)) {
    renderMessages({ scroll: 'preserve' });
  }
}

function onChatNew(chat) {
  if (!state.me || !chat) return;
  const isNew = !state.chats.has(chat.id);
  upsertChat(chat);
  if (isNew && chat.type === 'direct' && chat.createdBy !== state.me.id) {
    const other = chat.members.find((m) => m.id !== state.me.id);
    if (other) toast(`گفتگوی جدید با ${other.displayName} 💬`, 'info');
  }
  renderChatList();
  updateTitle();
  if (state.activeChatId === chat.id) updateChatHeader();
}

function onChatLeft(chatId) {
  if (!state.me) return;
  state.chats.delete(chatId);
  state.messages.delete(chatId);
  state.hasMore.delete(chatId);
  state.deferred.delete(chatId);
  state.typing.delete(chatId);
  state.drafts.delete(chatId);
  if (state.activeChatId === chatId) {
    if (state.editing?.chatId === chatId) {
      state.editing = null;
      dom.editBanner.classList.add('hidden');
    }
    state.activeChatId = null;
    dom.appView.classList.remove('chat-open');
    dom.chatView.classList.add('hidden');
    dom.emptyState.classList.remove('hidden');
    dom.msgInput.value = '';
  }
  renderChatList();
  updateTitle();
}

async function leaveActiveChannel() {
  const chat = state.chats.get(state.activeChatId);
  if (!chat || chat.type !== 'channel') return;
  const ok = await confirmDialog({
    title: 'ترک کانال',
    message: `آیا می‌خواهید کانال «${chatTitle(chat)}» را ترک کنید؟ برای دنبال کردن دوبارهٔ کانال باید مجدداً عضو شوید.`,
    confirmText: 'ترک کانال',
    cancelText: 'انصراف',
    danger: true,
  });
  if (!ok) return;
  try {
    await api(`/api/channels/${chat.id}/leave`, { method: 'POST' });
    onChatLeft(chat.id);
    toast('کانال را ترک کردید.', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

/* ================================ Typing ================================= */
function removeTypingUser(chatId, userId) {
  const map = state.typing.get(chatId);
  if (!map) return false;
  const entry = map.get(userId);
  if (!entry) return false;
  clearTimeout(entry.timer);
  map.delete(userId);
  if (!map.size) state.typing.delete(chatId);
  return true;
}

function afterTypingChanged(chatId) {
  if (state.activeChatId === chatId) renderTypingBar();
  renderChatList();
}

function onTypingEvent({ chatId, userId, isTyping }) {
  if (!state.me || userId === state.me.id) return;
  if (!state.chats.has(chatId)) return;
  if (!isTyping) {
    if (removeTypingUser(chatId, userId)) afterTypingChanged(chatId);
    return;
  }
  let map = state.typing.get(chatId);
  if (!map) {
    map = new Map();
    state.typing.set(chatId, map);
  }
  const prev = map.get(userId);
  if (prev) clearTimeout(prev.timer);
  const timer = setTimeout(() => {
    if (removeTypingUser(chatId, userId)) afterTypingChanged(chatId);
  }, 5000);
  map.set(userId, { timer });
  afterTypingChanged(chatId);
}

function typingLabel(chatId) {
  const users = typingUsers(chatId);
  if (!users.length) return '';
  if (users.length === 1) return `${users[0].displayName} در حال نوشتن است`;
  if (users.length === 2) return `${users[0].displayName} و ${users[1].displayName} در حال نوشتن هستند`;
  return `${users[0].displayName} و ${fmtNum(users.length - 1)} نفر دیگر در حال نوشتن هستند`;
}

function renderTypingBar() {
  const bar = dom.typingBar;
  bar.replaceChildren();
  if (!state.activeChatId) return;
  const label = typingLabel(state.activeChatId);
  if (!label) return;
  bar.append(
    el('span', { class: 'typing-dots', 'aria-hidden': 'true' }, el('span'), el('span'), el('span')),
    el('span', {}, label + '…')
  );
}

function scheduleTyping() {
  const chatId = state.activeChatId;
  if (!chatId || !state.me || state.editing) return;
  const chat = state.chats.get(chatId);
  if (chat && (chat.type === 'channel' || !canPostIn(chat))) return;
  if (typingSentFor != null && typingSentFor !== chatId) stopTypingNow();
  if (!dom.msgInput.value.trim()) {
    stopTypingNow();
    return;
  }
  const now = Date.now();
  if (typingSentFor !== chatId || now - typingSentAt > 2200) {
    typingSentFor = chatId;
    typingSentAt = now;
    if (!sendWS({ type: 'typing', chatId, isTyping: true })) typingSentFor = null;
  }
  clearTimeout(typingStopTimer);
  typingStopTimer = setTimeout(stopTypingNow, 2600);
}

/* ============================ Editing & deleting ========================== */
function startEdit(msg) {
  if (!state.activeChatId || !state.me || msg.deletedAt || msg.senderId !== state.me.id) return;
  if (state.editing) cancelEdit();
  state.drafts.set(state.activeChatId, dom.msgInput.value);
  state.editing = { chatId: msg.chatId, messageId: msg.id };
  dom.editBanner.classList.remove('hidden');
  dom.msgInput.value = msg.body;
  autoGrowInput();
  updateSendBtn();
  closeEmojiPicker();
  stopTypingNow();
  dom.messages.querySelectorAll('.msg-row.show-actions').forEach((r) => r.classList.remove('show-actions'));
  dom.msgInput.focus();
  try {
    dom.msgInput.setSelectionRange(dom.msgInput.value.length, dom.msgInput.value.length);
  } catch {
    /* ignore */
  }
}

function cancelEdit(restore = true) {
  if (!state.editing) return;
  const { chatId } = state.editing;
  state.editing = null;
  dom.editBanner.classList.add('hidden');
  if (restore && state.activeChatId === chatId) {
    dom.msgInput.value = state.drafts.get(chatId) || '';
    autoGrowInput();
    updateSendBtn();
  }
}

async function deleteMessage(msg) {
  const ok = await confirmDialog({
    title: 'حذف پیام',
    message:
      'آیا از حذف این پیام مطمئن هستید؟ این کار قابل بازگشت نیست و پیام برای همه به‌صورت «حذف‌شده» نمایش داده می‌شود.',
    confirmText: 'حذف پیام',
    cancelText: 'انصراف',
    danger: true,
  });
  if (!ok || !state.me) return;
  if (!sendWS({ type: 'message:delete', chatId: msg.chatId, messageId: msg.id })) {
    toast('اتصال به سرور برقرار نیست. کمی بعد دوباره تلاش کنید.', 'error');
    return;
  }
  if (state.editing && state.editing.messageId === msg.id) cancelEdit();
}

/* ================================ Composer =============================== */
function autoGrowInput() {
  const input = dom.msgInput;
  input.style.height = 'auto';
  const next = Math.min(input.scrollHeight || 40, 150);
  input.style.height = next + 'px';
}

function updateSendBtn() {
  dom.btnSend.disabled = !dom.msgInput.value.trim();
}

function onComposerChanged() {
  autoGrowInput();
  updateSendBtn();
  const chatId = state.activeChatId;
  if (chatId && !state.editing) state.drafts.set(chatId, dom.msgInput.value);
  scheduleTyping();
}

function onComposerSubmit(e) {
  e.preventDefault();
  if (!state.me) return;
  const body = dom.msgInput.value.trim();
  if (!body) return;

  if (state.editing) {
    const { chatId, messageId } = state.editing;
    if (body.length > 4000) {
      toast('متن پیام حداکثر می‌تواند ۴۰۰۰ کاراکتر باشد.', 'error');
      return;
    }
    if (!sendWS({ type: 'message:edit', chatId, messageId, body })) {
      toast('اتصال به سرور برقرار نیست. کمی بعد دوباره تلاش کنید.', 'error');
      return;
    }
    state.editing = null;
    dom.editBanner.classList.add('hidden');
    dom.msgInput.value = state.drafts.get(chatId) || '';
    autoGrowInput();
    updateSendBtn();
    closeEmojiPicker();
    dom.msgInput.focus();
    return;
  }

  const chatId = state.activeChatId;
  if (!chatId) return;
  if (!sendWS({ type: 'message:send', chatId, body, clientId: uid() })) {
    toast('اتصال به سرور برقرار نیست؛ در حال تلاش برای اتصال مجدد…', 'error');
    return;
  }
  state.drafts.delete(chatId);
  dom.msgInput.value = '';
  autoGrowInput();
  updateSendBtn();
  closeEmojiPicker();
  stopTypingNow();
  dom.messages.scrollTop = dom.messages.scrollHeight;
  dom.btnJumpNew.classList.add('hidden');
}

function onInputKeydown(e) {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
  const touch = window.matchMedia('(pointer: coarse)').matches;
  if (touch && isMobile()) return; // on phones Enter inserts a new line
  e.preventDefault();
  if (!dom.btnSend.disabled) dom.composer.requestSubmit();
}

/* --------------------------------- Emoji --------------------------------- */
const EMOJIS = [
  '😀', '😁', '😂', '🤣', '😊', '😍', '🥰', '😘', '😎', '🤩', '🥳', '😅',
  '🙂', '🙃', '😉', '😌', '😴', '🤔', '🤨', '😐', '😬', '🙄', '😢', '😭',
  '😤', '😡', '🤯', '🥺', '🤗', '🤭', '🤫', '😇', '🫡', '🤝', '👍', '👎',
  '👏', '🙌', '🙏', '💪', '✌️', '👌', '🤞', '👋', '💯', '🔥', '✨', '🎉',
  '🎊', '🎁', '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '💔', '🌹', '🌸',
  '🌷', '🌱', '🌟', '☀️', '🌙', '⚡', '✅', '❌', '⏰', '📌', '📎', '📚',
  '💻', '📱', '🎧', '🎨', '🚀', '🏆', '☕', '🍕', '🍰', '🍎', '🌍', '💬',
];

function buildEmojiPicker() {
  const frag = document.createDocumentFragment();
  for (const emoji of EMOJIS) {
    const btn = el('button', { type: 'button', 'aria-label': emoji }, emoji);
    btn.addEventListener('click', () => insertAtCursor(emoji));
    frag.append(btn);
  }
  dom.emojiPicker.replaceChildren(frag);
}

function insertAtCursor(text) {
  const input = dom.msgInput;
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  input.value = input.value.slice(0, start) + text + input.value.slice(end);
  const pos = start + text.length;
  input.focus();
  try {
    input.setSelectionRange(pos, pos);
  } catch {
    /* ignore */
  }
  onComposerChanged();
}

function toggleEmojiPicker(force) {
  const picker = dom.emojiPicker;
  const show = force ?? picker.classList.contains('hidden');
  picker.classList.toggle('hidden', !show);
  dom.btnEmoji.setAttribute('aria-expanded', String(show));
}

function closeEmojiPicker() {
  toggleEmojiPicker(false);
}

/* ----------------------------- Misc handlers ----------------------------- */
function onMessagesScroll() {
  const nearBottom =
    dom.messages.scrollHeight - dom.messages.scrollTop - dom.messages.clientHeight < 45;
  if (nearBottom) dom.btnJumpNew.classList.add('hidden');
}

function jumpToLatest(smooth) {
  dom.btnJumpNew.classList.add('hidden');
  dom.messages.scrollTo({
    top: dom.messages.scrollHeight,
    behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto',
  });
  const chatId = state.activeChatId;
  if (!chatId) return;
  const chat = state.chats.get(chatId);
  if (!chat) return;
  const hadUnread = (chat.unread || 0) > 0;
  chat.unread = 0;
  markRead(chatId);
  if (hadUnread) {
    renderChatList();
    updateTitle();
  }
}

function onVisibilityChange() {
  if (document.visibilityState !== 'visible' || !state.me || !state.activeChatId) return;
  const chat = state.chats.get(state.activeChatId);
  if (!chat) return;
  chat.unread = 0;
  markRead(chat.id);
  renderChatList();
  updateTitle();
}

/* ============================== Modal wiring ============================= */
function openNewChat() {
  if (!state.me) return;
  openNewChatModal({
    online: state.online,
    onChatCreated: (chat) => {
      upsertChat(chat);
      renderChatList();
      updateTitle();
    },
    onOpenChat: (chatId) => {
      openChat(chatId);
    },
  });
}

function openMyProfile() {
  if (!state.me) return;
  openProfileModal({
    user: state.me,
    onUpdated: (user) => onUserUpdated(user),
    onLogout: () => {
      logout();
    },
  });
}

/* ============================== Bootstrap ================================ */
function bindStaticEvents() {
  document
    .querySelectorAll('.auth-tab')
    .forEach((tab) => tab.addEventListener('click', () => setAuthMode(tab.dataset.authTab)));
  dom.authForm.addEventListener('submit', onAuthSubmit);

  dom.btnTheme.addEventListener('click', () => {
    applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });
  dom.btnForgot.addEventListener('click', () => {
    openResetModal({
      onDone: (username) => {
        setAuthMode('login');
        dom.username.value = username;
        dom.password.value = '';
        dom.password.focus();
      },
    });
  });
  dom.btnLeaveChannel.addEventListener('click', leaveActiveChannel);
  dom.btnInstall.addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    try {
      await installPrompt.userChoice;
    } catch {
      /* ignore */
    }
    installPrompt = null;
    dom.btnInstall.classList.add('hidden');
  });
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
    dom.btnInstall.classList.remove('hidden');
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    dom.btnInstall.classList.add('hidden');
  });
  dom.btnNewChat.addEventListener('click', openNewChat);
  dom.btnEmptyNewChat.addEventListener('click', openNewChat);
  dom.meBar.addEventListener('click', openMyProfile);
  dom.chatSearch.addEventListener('input', () => {
    state.filter = dom.chatSearch.value;
    renderChatList();
  });

  dom.btnBack.addEventListener('click', closeChatOnMobile);
  dom.composer.addEventListener('submit', onComposerSubmit);
  dom.msgInput.addEventListener('input', onComposerChanged);
  dom.msgInput.addEventListener('keydown', onInputKeydown);
  dom.btnEmoji.addEventListener('click', () => toggleEmojiPicker());
  dom.btnCancelEdit.addEventListener('click', () => {
    cancelEdit();
    dom.msgInput.focus();
  });
  dom.btnJumpNew.addEventListener('click', () => jumpToLatest(true));
  dom.messages.addEventListener('scroll', onMessagesScroll, { passive: true });

  document.addEventListener('click', (e) => {
    if (dom.emojiPicker.classList.contains('hidden')) return;
    if (e.target.closest('#emoji-picker') || e.target.closest('#btn-emoji')) return;
    closeEmojiPicker();
  });
  document.addEventListener('visibilitychange', onVisibilityChange);
}

let installPrompt = null;
let booted = false;
async function boot() {
  if (booted) return;
  booted = true;
  applyTheme(storedTheme());
  bindStaticEvents();
  buildEmojiPicker();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  try {
    const data = await api('/api/me');
    await enterApp(data.user);
  } catch (err) {
    showAuth();
    if (err && err.status !== 401) {
      toast('ارتباط با سرور برقرار نشد؛ لطفاً اتصال خود را بررسی کنید.', 'error', 5000);
    }
  }
}

boot();
