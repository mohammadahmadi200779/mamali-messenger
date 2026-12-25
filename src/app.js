import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { openDatabase, createStore } from './db.js';
import {
  COOKIE_NAME,
  hashPassword,
  verifyPassword,
  verifyDummyPassword,
  newSessionToken,
  hashToken,
  parseCookies,
  sessionCookie,
} from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

export const LIMITS = {
  messageMax: 4000,
  bioMax: 160,
  displayNameMax: 40,
  groupTitleMax: 60,
  groupMembersMax: 50,
  pageSize: 50,
  pageSizeMax: 100,
};

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const isInt = (v) => Number.isInteger(v) && v > 0 && v < 2 ** 31;

function fail(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}

/**
 * Builds the whole Mamali Messenger application (HTTP API + static frontend + WebSocket server).
 * Returns handles so tests can start/stop it on an ephemeral port.
 */
export function createApp({
  dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'mamali.db'),
  sessionTtlDays = Number(process.env.SESSION_TTL_DAYS) || 30,
  cookieSecure = process.env.COOKIE_SECURE === 'true',
  trustProxy = process.env.TRUST_PROXY === 'true',
  quiet = false,
} = {}) {
  const now = () => Date.now();
  const db = openDatabase(dbPath);
  const store = createStore(db);
  const sessionTtlMs = sessionTtlDays * 24 * 60 * 60 * 1000;

  // ---------------------------------------------------------------------------
  // Presence & live connections (in-memory; single-process design)
  // ---------------------------------------------------------------------------
  /** @type {Map<number, Set<import('ws').WebSocket>>} */
  const connections = new Map();

  function isOnline(userId) {
    const set = connections.get(userId);
    return Boolean(set && set.size > 0);
  }

  function send(ws, payload) {
    if (ws.readyState === 1) ws.send(JSON.stringify(payload));
  }

  function sendToUser(userId, payload) {
    const set = connections.get(userId);
    if (!set) return;
    for (const ws of set) send(ws, payload);
  }

  function broadcastAll(payload, excludeUserId = null) {
    for (const [uid, set] of connections) {
      if (uid === excludeUserId) continue;
      for (const ws of set) send(ws, payload);
    }
  }

  function sendToChat(chatId, payload) {
    for (const uid of store.getMemberIds(chatId)) sendToUser(uid, payload);
  }

  function closeSessionSockets(sessionId) {
    for (const set of connections.values()) {
      for (const ws of set) {
        if (ws.sessionId === sessionId) {
          try {
            ws.close(4401, 'session ended');
          } catch {
            /* ignore */
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // DTO helpers
  // ---------------------------------------------------------------------------
  function publicUser(row) {
    return {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      bio: row.bio || '',
      createdAt: row.created_at,
      lastSeenAt: row.last_seen_at ?? null,
      online: isOnline(row.id),
    };
  }

  function messageDTO(row) {
    return {
      id: row.id,
      chatId: row.chat_id,
      senderId: row.sender_id,
      body: row.deleted_at ? '' : row.body,
      createdAt: row.created_at,
      editedAt: row.edited_at ?? null,
      deletedAt: row.deleted_at ?? null,
    };
  }

  function buildChat(chatRow, viewerId) {
    const memberRows = store.getMembers(chatRow.id);
    const members = memberRows.map((m) => ({
      ...publicUser(m),
      lastReadMessageId: m.last_read_message_id,
    }));
    const last = store.getLastMessage(chatRow.id);
    const viewer = memberRows.find((m) => m.id === viewerId);
    return {
      id: chatRow.id,
      type: chatRow.type,
      title: chatRow.title ?? null,
      createdBy: chatRow.created_by,
      createdAt: chatRow.created_at,
      members,
      lastMessage: last ? messageDTO(last) : null,
      unread: viewer ? store.countUnread(chatRow.id, viewerId, viewer.last_read_message_id) : 0,
    };
  }

  const sortChats = (a, b) =>
    (b.lastMessage?.createdAt ?? b.createdAt) - (a.lastMessage?.createdAt ?? a.createdAt);

  // ---------------------------------------------------------------------------
  // Sessions
  // ---------------------------------------------------------------------------
  function createSessionFor(userId) {
    const token = newSessionToken();
    const createdAt = now();
    store.deleteExpiredSessions(createdAt);
    store.createSession({
      userId,
      tokenHash: hashToken(token),
      createdAt,
      expiresAt: createdAt + sessionTtlMs,
    });
    return { token, expiresAt: createdAt + sessionTtlMs };
  }

  function readSession(req) {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[COOKIE_NAME];
    if (!token) return null;
    const tokenHash = hashToken(token);
    const row = store.getSession(tokenHash, now());
    if (!row) return null;
    return { sessionId: row.session_id, expiresAt: row.session_expires_at, tokenHash, user: row };
  }

  function setSessionCookie(res, token) {
    res.setHeader(
      'Set-Cookie',
      sessionCookie(token, { maxAgeSec: sessionTtlMs / 1000, secure: cookieSecure })
    );
  }

  // ---------------------------------------------------------------------------
  // Rate limiting (simple in-memory fixed windows)
  // ---------------------------------------------------------------------------
  const rateBuckets = new Map();

  function rateLimit(key, max, windowMs) {
    const t = now();
    if (rateBuckets.size > 5000) {
      for (const [k, b] of rateBuckets) if (b.reset <= t) rateBuckets.delete(k);
    }
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.reset <= t) {
      rateBuckets.set(key, { count: 1, reset: t + windowMs });
      return true;
    }
    if (bucket.count >= max) return false;
    bucket.count += 1;
    return true;
  }

  function authLimiter(req, res, next) {
    const key = `auth:${req.ip || req.socket.remoteAddress || 'unknown'}`;
    if (!rateLimit(key, 40, 10 * 60 * 1000)) {
      res.setHeader('Retry-After', '600');
      return fail(res, 429, 'rate_limited', 'تلاش‌های بیش از حد؛ لطفاً چند دقیقه دیگر دوباره امتحان کنید.');
    }
    next();
  }

  // ---------------------------------------------------------------------------
  // HTTP app
  // ---------------------------------------------------------------------------
  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
        "font-src 'self'; connect-src 'self' ws: wss:; manifest-src 'self'; base-uri 'self'; " +
        "form-action 'self'; frame-ancestors 'none'"
    );
    next();
  });

  app.use(express.json({ limit: '32kb' }));

  app.use(
    express.static(PUBLIC_DIR, {
      index: 'index.html',
      etag: true,
      setHeaders(res, filePath) {
        // Always revalidate the HTML shell so new deployments are picked up.
        if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
      },
    })
  );

  app.use((req, res, next) => {
    req.auth = readSession(req);
    next();
  });

  function requireAuth(req, res, next) {
    if (!req.auth) return fail(res, 401, 'unauthorized', 'برای این کار ابتدا وارد حساب کاربری خود شوید.');
    next();
  }

  // ---------- Auth ----------
  app.post('/api/auth/register', authLimiter, async (req, res) => {
    const body = req.body ?? {};
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const displayName =
      typeof body.displayName === 'string' ? body.displayName.trim().replace(/\s+/g, ' ') : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!USERNAME_RE.test(username)) {
      return fail(
        res,
        400,
        'bad_username',
        'نام کاربری باید ۳ تا ۲۰ کاراکتر و شامل حروف انگلیسی کوچک، عدد یا _ باشد.'
      );
    }
    if (displayName.length < 1 || displayName.length > LIMITS.displayNameMax) {
      return fail(res, 400, 'bad_display_name', 'نام نمایشی باید بین ۱ تا ۴۰ کاراکتر باشد.');
    }
    if (password.length < 6 || password.length > 128) {
      return fail(res, 400, 'bad_password', 'رمز عبور باید بین ۶ تا ۱۲۸ کاراکتر باشد.');
    }
    if (store.getUserByUsername(username)) {
      return fail(res, 409, 'username_taken', 'این نام کاربری قبلاً ثبت شده است؛ نام دیگری انتخاب کنید.');
    }

    const passwordHash = await hashPassword(password);
    let user;
    try {
      user = store.createUser({ username, displayName, passwordHash, createdAt: now() });
    } catch (err) {
      if (String(err?.message).includes('UNIQUE')) {
        return fail(res, 409, 'username_taken', 'این نام کاربری قبلاً ثبت شده است؛ نام دیگری انتخاب کنید.');
      }
      throw err;
    }

    const { token } = createSessionFor(user.id);
    setSessionCookie(res, token);
    res.status(201).json({ user: publicUser(user) });
  });

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    const body = req.body ?? {};
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username || !password) {
      return fail(res, 400, 'missing_fields', 'نام کاربری و رمز عبور را وارد کنید.');
    }

    const user = store.getUserByUsername(username);
    if (!user) {
      await verifyDummyPassword(password);
      return fail(res, 401, 'invalid_credentials', 'نام کاربری یا رمز عبور اشتباه است.');
    }
    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) return fail(res, 401, 'invalid_credentials', 'نام کاربری یا رمز عبور اشتباه است.');

    const { token } = createSessionFor(user.id);
    setSessionCookie(res, token);
    res.json({ user: publicUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (req.auth) {
      store.deleteSession(req.auth.tokenHash);
      closeSessionSockets(req.auth.sessionId);
    } else {
      const cookies = parseCookies(req.headers.cookie);
      if (cookies[COOKIE_NAME]) store.deleteSession(hashToken(cookies[COOKIE_NAME]));
    }
    res.setHeader('Set-Cookie', sessionCookie('', { maxAgeSec: 0, secure: cookieSecure }));
    res.json({ ok: true });
  });

  // ---------- Profile ----------
  app.get('/api/me', requireAuth, (req, res) => {
    res.json({ user: publicUser(req.auth.user) });
  });

  app.patch('/api/me', requireAuth, (req, res) => {
    const body = req.body ?? {};
    const patch = {};
    if (body.displayName !== undefined) {
      const dn =
        typeof body.displayName === 'string' ? body.displayName.trim().replace(/\s+/g, ' ') : '';
      if (dn.length < 1 || dn.length > LIMITS.displayNameMax) {
        return fail(res, 400, 'bad_display_name', 'نام نمایشی باید بین ۱ تا ۴۰ کاراکتر باشد.');
      }
      patch.displayName = dn;
    }
    if (body.bio !== undefined) {
      const bio = typeof body.bio === 'string' ? body.bio.trim() : '';
      if (bio.length > LIMITS.bioMax) {
        return fail(res, 400, 'bad_bio', 'بیوگرافی حداکثر می‌تواند ۱۶۰ کاراکتر باشد.');
      }
      patch.bio = bio;
    }
    if (!Object.keys(patch).length) {
      return fail(res, 400, 'no_changes', 'هیچ تغییری برای ذخیره ارسال نشده است.');
    }
    const user = store.updateUser(req.auth.user.id, patch);
    const dto = publicUser(user);
    broadcastAll({ type: 'user:updated', user: dto });
    res.json({ user: dto });
  });

  // ---------- Users ----------
  app.get('/api/users', requireAuth, (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
    const rows = store.searchUsers(q, req.auth.user.id, 30);
    res.json({ users: rows.map(publicUser) });
  });

  // ---------- Chats ----------
  app.get('/api/chats', requireAuth, (req, res) => {
    const chats = store
      .getChatsForUser(req.auth.user.id)
      .map((c) => buildChat(c, req.auth.user.id))
      .sort(sortChats);
    res.json({ chats });
  });

  app.post('/api/chats/direct', requireAuth, (req, res) => {
    const me = req.auth.user;
    const targetId = Number(req.body?.userId);
    if (!isInt(targetId)) return fail(res, 400, 'bad_user', 'کاربر انتخاب‌شده معتبر نیست.');
    if (targetId === me.id) {
      return fail(res, 400, 'self_chat', 'نمی‌توانید با خودتان گفتگوی دونفره بسازید.');
    }
    const target = store.getUserById(targetId);
    if (!target) return fail(res, 404, 'user_not_found', 'کاربر مورد نظر پیدا نشد.');

    const dmKey = [me.id, targetId].sort((a, b) => a - b).join(':');
    let result;
    try {
      result = store.createDirectChat({
        dmKey,
        createdBy: me.id,
        createdAt: now(),
        memberIds: [me.id, targetId],
      });
    } catch (err) {
      if (String(err?.message).includes('UNIQUE')) {
        result = { chat: store.getChatByDmKey(dmKey), created: false };
      } else {
        throw err;
      }
    }
    if (!result.chat) return fail(res, 500, 'server_error', 'ساخت گفتگو با خطا مواجه شد.');

    if (result.created) {
      sendToUser(targetId, { type: 'chat:new', chat: buildChat(result.chat, targetId) });
      sendToUser(me.id, { type: 'chat:new', chat: buildChat(result.chat, me.id) });
    }
    res.status(result.created ? 201 : 200).json({ chat: buildChat(result.chat, me.id) });
  });

  app.post('/api/chats/group', requireAuth, (req, res) => {
    const me = req.auth.user;
    const body = req.body ?? {};
    const title = typeof body.title === 'string' ? body.title.trim().replace(/\s+/g, ' ') : '';
    if (title.length < 1 || title.length > LIMITS.groupTitleMax) {
      return fail(res, 400, 'bad_title', 'نام گروه باید بین ۱ تا ۶۰ کاراکتر باشد.');
    }
    if (!Array.isArray(body.memberIds)) {
      return fail(res, 400, 'bad_members', 'فهرست اعضای گروه معتبر نیست.');
    }
    const ids = [...new Set(body.memberIds.map(Number).filter((v) => isInt(v) && v !== me.id))];
    if (ids.length < 1) {
      return fail(res, 400, 'bad_members', 'حداقل یک عضو دیگر برای ساخت گروه انتخاب کنید.');
    }
    if (ids.length > LIMITS.groupMembersMax - 1) {
      return fail(res, 400, 'too_many_members', 'تعداد اعضای گروه بیش از حد مجاز است.');
    }
    if (ids.some((id) => !store.getUserById(id))) {
      return fail(res, 400, 'bad_members', 'برخی از کاربران انتخاب‌شده پیدا نشدند.');
    }

    const chatRow = store.createGroupChat({
      title,
      createdBy: me.id,
      createdAt: now(),
      memberIds: [me.id, ...ids],
    });
    for (const uid of ids) {
      sendToUser(uid, { type: 'chat:new', chat: buildChat(chatRow, uid) });
    }
    sendToUser(me.id, { type: 'chat:new', chat: buildChat(chatRow, me.id) });
    res.status(201).json({ chat: buildChat(chatRow, me.id) });
  });

  app.get('/api/chats/:id/messages', requireAuth, (req, res) => {
    const me = req.auth.user;
    const chatId = Number(req.params.id);
    if (!isInt(chatId)) return fail(res, 400, 'bad_chat', 'شناسه گفتگو معتبر نیست.');
    if (!store.isMember(chatId, me.id)) {
      return fail(res, 403, 'forbidden', 'شما عضو این گفتگو نیستید.');
    }
    const rawLimit = Number(req.query.limit);
    const limit = isInt(rawLimit) ? Math.min(rawLimit, LIMITS.pageSizeMax) : LIMITS.pageSize;
    let before = null;
    if (req.query.before !== undefined && req.query.before !== '') {
      before = Number(req.query.before);
      if (!isInt(before)) return fail(res, 400, 'bad_before', 'پارامتر before معتبر نیست.');
    }
    const rows = store.getMessagesPage(chatId, before, limit + 1);
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit).reverse();
    res.json({ messages: page.map(messageDTO), hasMore });
  });

  // ---------- Fallbacks & error handling ----------
  app.use('/api', (req, res) => fail(res, 404, 'not_found', 'مسیر مورد نظر پیدا نشد.'));
  app.use((req, res) => fail(res, 404, 'not_found', 'صفحه مورد نظر پیدا نشد.'));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err?.type === 'entity.parse.failed') {
      return fail(res, 400, 'bad_json', 'ساختار درخواست ارسالی معتبر نیست.');
    }
    if (err?.type === 'entity.too.large') {
      return fail(res, 413, 'too_large', 'حجم درخواست بیش از حد مجاز است.');
    }
    if (!quiet) console.error(err);
    if (res.headersSent) return;
    fail(res, 500, 'server_error', 'خطای غیرمنتظره‌ای در سرور رخ داد. لطفاً دوباره تلاش کنید.');
  });

  // ---------------------------------------------------------------------------
  // WebSocket server
  // ---------------------------------------------------------------------------
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024, perMessageDeflate: false });

  const sendBuckets = new Map(); // userId -> timestamps of recent outgoing messages

  function allowMessageSend(userId) {
    const t = now();
    let arr = sendBuckets.get(userId);
    if (!arr) {
      arr = [];
      sendBuckets.set(userId, arr);
    }
    while (arr.length && t - arr[0] > 10_000) arr.shift();
    if (arr.length >= 25) return false;
    arr.push(t);
    return true;
  }

  function wsError(ws, code, message) {
    send(ws, { type: 'error', code, message });
  }

  function onMessageSend(ws, user, data) {
    const chatId = Number(data.chatId);
    if (!isInt(chatId)) return wsError(ws, 'bad_chat', 'شناسه گفتگو معتبر نیست.');
    if (!store.isMember(chatId, user.id)) {
      return wsError(ws, 'forbidden', 'شما عضو این گفتگو نیستید.');
    }
    if (!allowMessageSend(user.id)) {
      return wsError(ws, 'rate_limited', 'پیام‌ها را کمی آهسته‌تر بفرستید.');
    }
    const body = typeof data.body === 'string' ? data.body.trim() : '';
    if (!body) return wsError(ws, 'empty_message', 'متن پیام نمی‌تواند خالی باشد.');
    if (body.length > LIMITS.messageMax) {
      return wsError(ws, 'message_too_long', 'متن پیام بیش از حد طولانی است (حداکثر ۴۰۰۰ کاراکتر).');
    }
    const row = store.createMessage({ chatId, senderId: user.id, body, createdAt: now() });
    // The sender has obviously read their own message.
    store.updateLastRead(chatId, user.id, row.id);
    const payload = { type: 'message:new', message: messageDTO(row) };
    if (typeof data.clientId === 'string' && data.clientId.length <= 64) {
      payload.clientId = data.clientId;
    }
    sendToChat(chatId, payload);
  }

  function onMessageEdit(ws, user, data) {
    const chatId = Number(data.chatId);
    const messageId = Number(data.messageId);
    if (!isInt(chatId) || !isInt(messageId)) {
      return wsError(ws, 'bad_request', 'درخواست ویرایش معتبر نیست.');
    }
    const body = typeof data.body === 'string' ? data.body.trim() : '';
    if (!body) return wsError(ws, 'empty_message', 'متن پیام نمی‌تواند خالی باشد.');
    if (body.length > LIMITS.messageMax) {
      return wsError(ws, 'message_too_long', 'متن پیام بیش از حد طولانی است (حداکثر ۴۰۰۰ کاراکتر).');
    }
    const msg = store.getMessage(messageId);
    if (!msg || msg.chat_id !== chatId) {
      return wsError(ws, 'not_found', 'پیام مورد نظر پیدا نشد.');
    }
    if (msg.sender_id !== user.id) {
      return wsError(ws, 'forbidden', 'فقط فرستنده می‌تواند پیام را ویرایش کند.');
    }
    if (msg.deleted_at) return wsError(ws, 'deleted', 'این پیام حذف شده است.');
    if (msg.body === body) return; // nothing changed
    store.editMessage(messageId, user.id, body, now());
    sendToChat(chatId, {
      type: 'message:updated',
      message: messageDTO(store.getMessage(messageId)),
    });
  }

  function onMessageDelete(ws, user, data) {
    const chatId = Number(data.chatId);
    const messageId = Number(data.messageId);
    if (!isInt(chatId) || !isInt(messageId)) {
      return wsError(ws, 'bad_request', 'درخواست حذف معتبر نیست.');
    }
    const msg = store.getMessage(messageId);
    if (!msg || msg.chat_id !== chatId) {
      return wsError(ws, 'not_found', 'پیام مورد نظر پیدا نشد.');
    }
    if (msg.sender_id !== user.id) {
      return wsError(ws, 'forbidden', 'فقط فرستنده می‌تواند پیام را حذف کند.');
    }
    if (msg.deleted_at) return;
    store.deleteMessage(messageId, user.id, now());
    sendToChat(chatId, {
      type: 'message:updated',
      message: messageDTO(store.getMessage(messageId)),
    });
  }

  function onTyping(ws, user, data) {
    const chatId = Number(data.chatId);
    if (!isInt(chatId) || !store.isMember(chatId, user.id)) return;
    const payload = { type: 'typing', chatId, userId: user.id, isTyping: Boolean(data.isTyping) };
    for (const uid of store.getMemberIds(chatId)) {
      if (uid !== user.id) sendToUser(uid, payload);
    }
  }

  function onRead(ws, user, data) {
    const chatId = Number(data.chatId);
    if (!isInt(chatId) || !store.isMember(chatId, user.id)) return;
    const raw = Number(data.messageId);
    if (!Number.isFinite(raw) || raw <= 0) return;
    const maxId = store.getMaxMessageId(chatId);
    const target = Math.min(Math.floor(raw), maxId);
    if (target <= 0) return;
    if (store.updateLastRead(chatId, user.id, target)) {
      sendToChat(chatId, { type: 'read', chatId, userId: user.id, messageId: target });
    }
  }

  function handleClientMessage(ws, user, raw) {
    if (ws.sessionExpiresAt <= now()) {
      ws.close(4401, 'session expired');
      return;
    }
    let data;
    try {
      data = JSON.parse(raw.toString('utf8'));
    } catch {
      return;
    }
    if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;
    switch (data.type) {
      case 'ping':
        send(ws, { type: 'pong', t: now() });
        break;
      case 'message:send':
        onMessageSend(ws, user, data);
        break;
      case 'message:edit':
        onMessageEdit(ws, user, data);
        break;
      case 'message:delete':
        onMessageDelete(ws, user, data);
        break;
      case 'typing':
        onTyping(ws, user, data);
        break;
      case 'read':
        onRead(ws, user, data);
        break;
      default:
        break;
    }
  }

  server.on('upgrade', (req, socket, head) => {
    let pathname = '';
    try {
      pathname = new URL(req.url, 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname !== '/ws') {
      socket.destroy();
      return;
    }
    // Basic same-origin protection for browser clients.
    const origin = req.headers.origin;
    if (origin) {
      try {
        if (new URL(origin).host !== req.headers.host) {
          socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
          socket.destroy();
          return;
        }
      } catch {
        socket.destroy();
        return;
      }
    }
    const session = readSession(req);
    if (!session) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req, session));
  });

  wss.on('connection', (ws, req, session) => {
    const user = session.user;
    ws.userId = user.id;
    ws.sessionId = session.sessionId;
    ws.sessionExpiresAt = session.expiresAt;
    ws.isAlive = true;

    let set = connections.get(user.id);
    const wasOnline = Boolean(set && set.size);
    if (!set) {
      set = new Set();
      connections.set(user.id, set);
    }
    set.add(ws);

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    send(ws, {
      type: 'hello',
      user: publicUser(user),
      online: [...connections.keys()],
      serverTime: now(),
    });
    if (!wasOnline) {
      broadcastAll({ type: 'presence', userId: user.id, online: true, lastSeenAt: null }, user.id);
    }

    ws.on('message', (raw) => {
      try {
        handleClientMessage(ws, user, raw);
      } catch (err) {
        if (!quiet) console.error('WebSocket message error:', err);
        wsError(ws, 'server_error', 'خطایی در پردازش درخواست رخ داد.');
      }
    });

    ws.on('close', () => {
      const current = connections.get(user.id);
      if (current) {
        current.delete(ws);
        if (!current.size) {
          connections.delete(user.id);
          sendBuckets.delete(user.id);
        }
      }
      if (!connections.has(user.id)) {
        const ts = now();
        try {
          store.setLastSeen(user.id, ts);
        } catch {
          /* database may already be closed during shutdown */
        }
        broadcastAll({ type: 'presence', userId: user.id, online: false, lastSeenAt: ts });
      }
    });

    ws.on('error', () => {
      /* close handler cleans up */
    });
  });

  // Ping/pong heartbeat to drop dead sockets.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      try {
        ws.ping();
      } catch {
        /* ignore */
      }
    }
  }, 30_000);
  heartbeat.unref?.();

  // Housekeeping: remove expired sessions hourly.
  try {
    store.deleteExpiredSessions(now());
  } catch {
    /* ignore */
  }
  const cleanup = setInterval(() => {
    try {
      store.deleteExpiredSessions(now());
    } catch {
      /* ignore */
    }
  }, 60 * 60 * 1000);
  cleanup.unref?.();

  function close() {
    clearInterval(heartbeat);
    clearInterval(cleanup);
    for (const ws of wss.clients) {
      try {
        ws.terminate();
      } catch {
        /* ignore */
      }
    }
    wss.close();
    return new Promise((resolve) => {
      server.close(() => {
        try {
          db.close();
        } catch {
          /* ignore */
        }
        resolve();
      });
      server.closeAllConnections?.();
    });
  }

  return { app, server, wss, db, store, close };
}
