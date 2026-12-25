/* ==========================================================================
   Mamali Messenger — API & WebSocket integration tests
   Run with: npm test   (node --test test/)
   ========================================================================== */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { COOKIE_NAME } from '../src/auth.js';
import WebSocket from 'ws';

/* ------------------------------ Test harness ------------------------------ */
async function startServer() {
  const instance = createApp({ dbPath: ':memory:', quiet: true });
  await new Promise((resolve, reject) => {
    instance.server.once('error', reject);
    instance.server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = instance.server.address();
  const base = `http://127.0.0.1:${port}`;
  return { ...instance, port, base, wsUrl: `ws://127.0.0.1:${port}/ws` };
}

class Client {
  constructor(server) {
    this.server = server;
    this.cookie = '';
    this.lastSetCookie = null;
    this.ws = null;
    this.events = [];
    this.waiters = [];
    this.closed = null;
  }

  async req(method, path, body, { cookie } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const c = cookie !== undefined ? cookie : this.cookie;
    if (c) headers.Cookie = c;
    const res = await fetch(this.server.base + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      this.lastSetCookie = setCookie;
      const first = setCookie.split(';')[0];
      const eq = first.indexOf('=');
      const name = first.slice(0, eq);
      const value = first.slice(eq + 1);
      if (name === COOKIE_NAME) this.cookie = value ? `${name}=${value}` : '';
    }
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    return { status: res.status, data, text, headers: res.headers };
  }

  async register(username, displayName = username, password = 'password123') {
    const res = await this.req('POST', '/api/auth/register', { username, displayName, password });
    assert.equal(res.status, 201, `register ${username}: ${res.text}`);
    this.user = res.data.user;
    return res.data.user;
  }

  async login(username, password = 'password123') {
    const res = await this.req('POST', '/api/auth/login', { username, password });
    assert.equal(res.status, 200, `login ${username}: ${res.text}`);
    this.user = res.data.user;
    return res.data.user;
  }

  connect(headers = {}) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.server.wsUrl, {
        headers: { ...(this.cookie ? { Cookie: this.cookie } : {}), ...headers },
      });
      this.ws = ws;
      ws.on('message', (raw) => {
        let data;
        try {
          data = JSON.parse(raw.toString());
        } catch {
          return;
        }
        const idx = this.waiters.findIndex((w) => w.predicate(data));
        if (idx !== -1) {
          const [w] = this.waiters.splice(idx, 1);
          clearTimeout(w.timer);
          w.resolve(data);
        } else {
          this.events.push(data);
        }
      });
      this.closed = new Promise((res) => ws.on('close', (code, reason) => res({ code, reason: reason.toString() })));
      ws.once('open', () => resolve(this));
      ws.once('error', reject);
    });
  }

  send(payload) {
    this.ws.send(typeof payload === 'string' ? payload : JSON.stringify(payload));
  }

  waitFor(type, predicate = () => true, timeout = 3000) {
    const match = (e) => e.type === type && predicate(e);
    const idx = this.events.findIndex(match);
    if (idx !== -1) return Promise.resolve(this.events.splice(idx, 1)[0]);
    return new Promise((resolve, reject) => {
      const waiter = {
        predicate: match,
        resolve,
        timer: setTimeout(() => {
          const i = this.waiters.indexOf(waiter);
          if (i !== -1) this.waiters.splice(i, 1);
          reject(new Error(`Timed out waiting for WebSocket event: ${type}`));
        }, timeout),
      };
      this.waiters.push(waiter);
    });
  }

  /** Consume the initial hello event and return it. */
  async hello() {
    return this.waitFor('hello');
  }

  async expectNoEvent(type, ms = 150) {
    await sleep(ms);
    const idx = this.events.findIndex((e) => e.type === type);
    assert.equal(idx, -1, `did not expect WebSocket event: ${type} (${JSON.stringify(this.events[idx])})`);
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      /* ignore */
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Connect and wait for the hello frame (drains it from the queue). */
async function openSocket(client, headers) {
  await client.connect(headers);
  const hello = await client.hello();
  return hello;
}

/** Raw upgrade attempt without a cookie; resolves with the HTTP status code. */
function wsUpgradeStatus(wsUrl, headers = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl, { headers });
    const timer = setTimeout(() => reject(new Error('upgrade timeout')), 2000);
    ws.on('unexpected-response', (_req, res) => {
      clearTimeout(timer);
      const status = res.statusCode;
      res.resume();
      ws.terminate();
      resolve(status);
    });
    ws.on('open', () => {
      clearTimeout(timer);
      ws.close();
      resolve(101);
    });
    ws.on('error', () => {
      /* swallow: the status or timeout decides the outcome */
    });
  });
}

/* ================================== Tests ================================= */

test('HTTP basics, security headers and static frontend', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const c = new Client(server);

  const index = await c.req('GET', '/');
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-type'), /text\/html/);
  assert.match(index.text, /<html[^>]+lang="fa"[^>]+dir="rtl"/);
  assert.match(index.text, /پیام/);
  assert.equal(index.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(index.headers.get('x-frame-options'), 'DENY');
  assert.match(index.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(index.headers.get('x-powered-by'), null);

  const css = await c.req('GET', '/css/styles.css');
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type'), /text\/css/);
  const js = await c.req('GET', '/js/app.js');
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /javascript/);
  const font = await fetch(server.base + '/fonts/Vazirmatn-Variable.woff2');
  assert.equal(font.status, 200);
  assert.ok((await font.arrayBuffer()).byteLength > 1000);

  const missing = await c.req('GET', '/api/nope');
  assert.equal(missing.status, 404);
  assert.equal(missing.data.error.code, 'not_found');
  assert.ok(missing.data.error.message.length > 0);

  const badJson = await fetch(server.base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json',
  });
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).error.code, 'bad_json');
});

test('Register, login, profile, logout and session handling', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const alice = new Client(server);

  // --- validation errors on register
  const badUser = await alice.req('POST', '/api/auth/register', {
    username: 'A!',
    displayName: 'آلیس',
    password: 'password123',
  });
  assert.equal(badUser.status, 400);
  assert.equal(badUser.data.error.code, 'bad_username');

  const badPass = await alice.req('POST', '/api/auth/register', {
    username: 'alice',
    displayName: 'آلیس',
    password: '123',
  });
  assert.equal(badPass.status, 400);
  assert.equal(badPass.data.error.code, 'bad_password');

  const badName = await alice.req('POST', '/api/auth/register', {
    username: 'alice',
    displayName: '   ',
    password: 'password123',
  });
  assert.equal(badName.status, 400);
  assert.equal(badName.data.error.code, 'bad_display_name');

  // --- successful register
  const reg = await alice.req('POST', '/api/auth/register', {
    username: 'Alice',
    displayName: '  آلیس   احمدی ',
    password: 'password123',
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.username, 'alice');
  assert.equal(reg.data.user.displayName, 'آلیس احمدی');
  assert.equal(reg.data.user.bio, '');
  assert.equal(reg.data.user.password_hash, undefined);
  assert.equal(reg.data.user.passwordHash, undefined);
  assert.match(alice.lastSetCookie, /^mamali_sid=/);
  assert.match(alice.lastSetCookie, /HttpOnly/i);
  assert.match(alice.lastSetCookie, /SameSite=Lax/i);
  const firstUser = reg.data.user;
  alice.user = firstUser;

  // --- duplicate username (case-insensitive)
  const dup = await new Client(server).req('POST', '/api/auth/register', {
    username: 'ALICE',
    displayName: 'یکی دیگر',
    password: 'password123',
  });
  assert.equal(dup.status, 409);
  assert.equal(dup.data.error.code, 'username_taken');

  // --- /api/me needs a valid session
  const anon = new Client(server);
  assert.equal((await anon.req('GET', '/api/me')).status, 401);
  const me = await alice.req('GET', '/api/me');
  assert.equal(me.status, 200);
  assert.equal(me.data.user.id, firstUser.id);
  assert.equal(me.data.user.username, 'alice');

  // --- wrong credentials
  const wrong = await anon.req('POST', '/api/auth/login', { username: 'alice', password: 'nope-nope' });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.data.error.code, 'invalid_credentials');
  const unknown = await anon.req('POST', '/api/auth/login', { username: 'ghost', password: 'password123' });
  assert.equal(unknown.status, 401);
  assert.equal(unknown.data.error.code, 'invalid_credentials');
  const missing = await anon.req('POST', '/api/auth/login', { username: '', password: '' });
  assert.equal(missing.status, 400);
  assert.equal(missing.data.error.code, 'missing_fields');

  // --- login is case-insensitive on the username and creates a second session
  const sessionOneCookie = alice.cookie;
  const loginRes = await anon.req('POST', '/api/auth/login', { username: 'ALICE', password: 'password123' });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.data.user.id, firstUser.id);
  anon.user = loginRes.data.user;

  // the first session is still valid after logging in elsewhere
  assert.equal((await alice.req('GET', '/api/me', undefined, { cookie: sessionOneCookie })).status, 200);

  // --- profile update
  const patch = await alice.req('PATCH', '/api/me', { displayName: 'آلیس تازه', bio: 'سلام دنیا' });
  assert.equal(patch.status, 200);
  assert.equal(patch.data.user.displayName, 'آلیس تازه');
  assert.equal(patch.data.user.bio, 'سلام دنیا');

  const tooLongBio = await alice.req('PATCH', '/api/me', { bio: 'x'.repeat(161) });
  assert.equal(tooLongBio.status, 400);
  assert.equal(tooLongBio.data.error.code, 'bad_bio');
  const emptyName = await alice.req('PATCH', '/api/me', { displayName: '   ' });
  assert.equal(emptyName.status, 400);
  assert.equal(emptyName.data.error.code, 'bad_display_name');
  const noChanges = await alice.req('PATCH', '/api/me', {});
  assert.equal(noChanges.status, 400);
  assert.equal(noChanges.data.error.code, 'no_changes');

  // --- logout invalidates that session only and clears the cookie
  const logout = await alice.req('POST', '/api/auth/logout');
  assert.equal(logout.status, 200);
  assert.equal(logout.data.ok, true);
  assert.match(alice.lastSetCookie, /Max-Age=0/);
  assert.equal((await alice.req('GET', '/api/me', undefined, { cookie: sessionOneCookie })).status, 401);
  // the other session (anon) is still alive
  assert.equal((await anon.req('GET', '/api/me')).status, 200);
});

test('User search and direct chats', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const alice = new Client(server);
  const bob = new Client(server);
  const carol = new Client(server);
  await alice.register('alice', 'آلیس');
  await bob.register('bob', 'باب');
  await carol.register('carol', 'کارول');

  // search excludes the current user; empty query lists everyone else
  const all = await alice.req('GET', '/api/users');
  assert.equal(all.status, 200);
  assert.deepEqual(all.data.users.map((u) => u.username).sort(), ['bob', 'carol']);
  const filtered = await alice.req('GET', '/api/users?q=BO');
  assert.deepEqual(filtered.data.users.map((u) => u.username), ['bob']);
  const byDisplay = await alice.req('GET', '/api/users?q=' + encodeURIComponent('کارول'));
  assert.deepEqual(byDisplay.data.users.map((u) => u.username), ['carol']);
  const none = await alice.req('GET', '/api/users?q=zzzz');
  assert.deepEqual(none.data.users, []);
  assert.equal((await new Client(server).req('GET', '/api/users')).status, 401);

  // websockets: bob should be notified about a new direct chat
  await openSocket(bob);
  await openSocket(carol);

  const created = await alice.req('POST', '/api/chats/direct', { userId: bob.user.id });
  assert.equal(created.status, 201);
  const chat = created.data.chat;
  assert.equal(chat.type, 'direct');
  assert.equal(chat.members.length, 2);
  assert.deepEqual(chat.members.map((m) => m.id).sort(), [alice.user.id, bob.user.id].sort());
  assert.equal(chat.unread, 0);
  assert.equal(chat.lastMessage, null);

  const noticed = await bob.waitFor('chat:new', (e) => e.chat.id === chat.id);
  assert.equal(noticed.chat.id, chat.id);
  // carol is not a member and must not receive it
  await carol.expectNoEvent('chat:new');

  // idempotent: asking again returns the same chat with 200
  const again = await alice.req('POST', '/api/chats/direct', { userId: bob.user.id });
  assert.equal(again.status, 200);
  assert.equal(again.data.chat.id, chat.id);
  // ...and the same holds from the other side
  const fromBob = await bob.req('POST', '/api/chats/direct', { userId: alice.user.id });
  assert.equal(fromBob.status, 200);
  assert.equal(fromBob.data.chat.id, chat.id);

  // invalid targets
  const self = await alice.req('POST', '/api/chats/direct', { userId: alice.user.id });
  assert.equal(self.status, 400);
  assert.equal(self.data.error.code, 'self_chat');
  const ghost = await alice.req('POST', '/api/chats/direct', { userId: 9999 });
  assert.equal(ghost.status, 404);
  assert.equal(ghost.data.error.code, 'user_not_found');
  const bogus = await alice.req('POST', '/api/chats/direct', { userId: 'bob' });
  assert.equal(bogus.status, 400);

  // chat lists
  const aliceChats = await alice.req('GET', '/api/chats');
  assert.equal(aliceChats.data.chats.length, 1);
  assert.equal(aliceChats.data.chats[0].id, chat.id);
  const bobChats = await bob.req('GET', '/api/chats');
  assert.equal(bobChats.data.chats[0].id, chat.id);
  const carolChats = await carol.req('GET', '/api/chats');
  assert.deepEqual(carolChats.data.chats, []);

  // non-members cannot read the conversation
  const forbidden = await carol.req('GET', `/api/chats/${chat.id}/messages`);
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.data.error.code, 'forbidden');
  const notMember = await carol.req('GET', '/api/chats/424242/messages');
  assert.equal(notMember.status, 403);
});

test('Real-time messaging: delivery, unread counts, typing and read receipts', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const alice = new Client(server);
  const bob = new Client(server);
  const carol = new Client(server);
  await alice.register('alice', 'آلیس');
  await bob.register('bob', 'باب');
  await carol.register('carol', 'کارول');
  const chat = (await alice.req('POST', '/api/chats/direct', { userId: bob.user.id })).data.chat;

  // hello lists online users
  await openSocket(alice);
  const bobHello = await openSocket(bob);
  assert.ok(bobHello.online.includes(alice.user.id));
  assert.ok(bobHello.online.includes(bob.user.id));
  // alice is told that bob came online
  const presence = await alice.waitFor('presence', (e) => e.userId === bob.user.id && e.online === true);
  assert.equal(presence.lastSeenAt, null);

  // second witness for read receipts
  const bobSecond = new Client(server);
  await bobSecond.login('bob');
  await openSocket(bobSecond);

  // --- send a message
  const res1 = await alice.req('GET', '/api/me');
  assert.equal(res1.status, 200);
  alice.send({ type: 'message:send', chatId: chat.id, body: '  سلام باب!  ', clientId: 'client-1' });
  const [forAlice, forBob, forBob2] = await Promise.all([
    alice.waitFor('message:new'),
    bob.waitFor('message:new'),
    bobSecond.waitFor('message:new'),
  ]);
  for (const ev of [forAlice, forBob, forBob2]) {
    assert.equal(ev.message.body, 'سلام باب!');
    assert.equal(ev.message.senderId, alice.user.id);
    assert.equal(ev.message.chatId, chat.id);
    assert.equal(ev.message.editedAt, null);
    assert.equal(ev.message.deletedAt, null);
  }
  assert.equal(forAlice.clientId, 'client-1');
  const msg = forBob.message;
  assert.ok(Number.isInteger(msg.id) && msg.id > 0);

  // --- bob has one unread; the sender has none
  const bobChats = (await bob.req('GET', '/api/chats')).data.chats;
  assert.equal(bobChats[0].unread, 1);
  assert.equal(bobChats[0].lastMessage.id, msg.id);
  assert.equal(bobChats[0].lastMessage.body, 'سلام باب!');
  const senderMember = bobChats[0].members.find((m) => m.id === alice.user.id);
  const bobMember = bobChats[0].members.find((m) => m.id === bob.user.id);
  assert.equal(senderMember.lastReadMessageId, msg.id, 'sender implicitly reads own message');
  assert.equal(bobMember.lastReadMessageId, 0);
  const aliceChats = (await alice.req('GET', '/api/chats')).data.chats;
  assert.equal(aliceChats[0].unread, 0);

  // --- typing indicator goes to other members only
  alice.send({ type: 'typing', chatId: chat.id, isTyping: true });
  const typing = await bob.waitFor('typing');
  assert.deepEqual(typing, { type: 'typing', chatId: chat.id, userId: alice.user.id, isTyping: true });
  await bobSecond.waitFor('typing');
  alice.send({ type: 'typing', chatId: chat.id, isTyping: false });
  const stopped = await bob.waitFor('typing', (e) => e.isTyping === false);
  assert.equal(stopped.userId, alice.user.id);
  await bobSecond.waitFor('typing', (e) => e.isTyping === false);
  await alice.expectNoEvent('typing');

  // typing in a chat you do not belong to is silently ignored
  const carolWs = new Client(server);
  await carolWs.login('carol');
  await openSocket(carolWs);
  carolWs.send({ type: 'typing', chatId: chat.id, isTyping: true });
  await bob.expectNoEvent('typing', 150);

  // --- read receipt: bob reads the message
  bob.send({ type: 'read', chatId: chat.id, messageId: msg.id });
  const [readForAlice, readForBob, readForBob2] = await Promise.all([
    alice.waitFor('read'),
    bob.waitFor('read'),
    bobSecond.waitFor('read'),
  ]);
  for (const ev of [readForAlice, readForBob, readForBob2]) {
    assert.equal(ev.chatId, chat.id);
    assert.equal(ev.userId, bob.user.id);
    assert.equal(ev.messageId, msg.id);
  }
  const afterRead = (await bob.req('GET', '/api/chats')).data.chats[0];
  assert.equal(afterRead.unread, 0);
  assert.equal(afterRead.members.find((m) => m.id === bob.user.id).lastReadMessageId, msg.id);
  // Sending the same read again is a no-op (no duplicate broadcast)
  bob.send({ type: 'read', chatId: chat.id, messageId: msg.id });
  await alice.expectNoEvent('read', 150);

  // --- read message ids larger than the latest message are clamped to the newest message
  alice.send({ type: 'message:send', chatId: chat.id, body: 'پیام دوم' });
  const second = (await bob.waitFor('message:new', (e) => e.message.body === 'پیام دوم')).message;
  await bobSecond.waitFor('message:new', (e) => e.message.id === second.id);
  await alice.waitFor('message:new', (e) => e.message.id === second.id);
  bob.send({ type: 'read', chatId: chat.id, messageId: second.id + 1000 });
  const clamped = await alice.waitFor('read');
  assert.equal(clamped.messageId, second.id);
  await bob.waitFor('read', (e) => e.messageId === second.id);
  await bobSecond.waitFor('read', (e) => e.messageId === second.id);

  // --- validation errors
  const nextError = async (payload) => {
    alice.send(payload);
    return alice.waitFor('error');
  };
  assert.equal((await nextError({ type: 'message:send', chatId: chat.id, body: '   ' })).code, 'empty_message');
  assert.equal(
    (await nextError({ type: 'message:send', chatId: chat.id, body: 'x'.repeat(4001) })).code,
    'message_too_long'
  );
  assert.equal((await nextError({ type: 'message:send', chatId: 'abc', body: 'سلام' })).code, 'bad_chat');
  // a non-member cannot post into the chat either
  carolWs.send({ type: 'message:send', chatId: chat.id, body: 'نفوذی' });
  const carolError = await carolWs.waitFor('error');
  assert.equal(carolError.code, 'forbidden');
  await bob.expectNoEvent('message:new', 150);

  // non-string/bodyless payloads are rejected, malformed frames are ignored, ping gets pong
  assert.equal((await nextError({ type: 'message:send', chatId: chat.id, body: 42 })).code, 'empty_message');
  alice.send('this is not json');
  alice.send({ type: 'ping' });
  const pong = await alice.waitFor('pong');
  assert.ok(pong.t > 0);
});

test('Message pagination, editing and deleting', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const alice = new Client(server);
  const bob = new Client(server);
  const carol = new Client(server);
  await alice.register('alice', 'آلیس');
  await bob.register('bob', 'باب');
  await carol.register('carol', 'کارول');
  const chat = (await alice.req('POST', '/api/chats/direct', { userId: bob.user.id })).data.chat;
  await openSocket(alice);
  await openSocket(bob);
  await openSocket(carol);

  // --- send 5 messages
  for (let i = 1; i <= 5; i++) {
    alice.send({ type: 'message:send', chatId: chat.id, body: `پیام ${i}` });
    const ev = await bob.waitFor('message:new', (e) => e.message.body === `پیام ${i}`);
    assert.equal(ev.message.senderId, alice.user.id);
  }

  // --- pagination: newest page first, oldest→newest inside the page
  const page1 = await bob.req('GET', `/api/chats/${chat.id}/messages?limit=2`);
  assert.equal(page1.status, 200);
  assert.deepEqual(page1.data.messages.map((m) => m.body), ['پیام 4', 'پیام 5']);
  assert.equal(page1.data.hasMore, true);

  const page2 = await bob.req('GET', `/api/chats/${chat.id}/messages?limit=2&before=${page1.data.messages[0].id}`);
  assert.deepEqual(page2.data.messages.map((m) => m.body), ['پیام 2', 'پیام 3']);
  assert.equal(page2.data.hasMore, true);

  const page3 = await bob.req('GET', `/api/chats/${chat.id}/messages?limit=2&before=${page2.data.messages[0].id}`);
  assert.deepEqual(page3.data.messages.map((m) => m.body), ['پیام 1']);
  assert.equal(page3.data.hasMore, false);

  const defaults = await bob.req('GET', `/api/chats/${chat.id}/messages`);
  assert.equal(defaults.data.messages.length, 5);
  assert.equal(defaults.data.hasMore, false);
  const capped = await bob.req('GET', `/api/chats/${chat.id}/messages?limit=9999`);
  assert.equal(capped.status, 200);
  assert.equal(capped.data.messages.length, 5);
  const badBefore = await bob.req('GET', `/api/chats/${chat.id}/messages?before=oops`);
  assert.equal(badBefore.status, 400);
  assert.equal(badBefore.data.error.code, 'bad_before');

  const target = page1.data.messages[1]; // «پیام 5»
  const otherBobMessage = page1.data.messages[0]; // «پیام 4» (also sent by alice)

  // --- only the sender can edit or delete
  bob.send({ type: 'message:edit', chatId: chat.id, messageId: target.id, body: 'دستکاری' });
  assert.equal((await bob.waitFor('error')).code, 'forbidden');
  bob.send({ type: 'message:delete', chatId: chat.id, messageId: target.id });
  assert.equal((await bob.waitFor('error')).code, 'forbidden');
  // carol is not even a member of this chat
  carol.send({ type: 'message:edit', chatId: chat.id, messageId: target.id, body: 'نفوذی' });
  assert.equal((await carol.waitFor('error')).code, 'forbidden');
  await alice.expectNoEvent('message:updated', 150);

  // --- sender edits
  alice.send({ type: 'message:edit', chatId: chat.id, messageId: target.id, body: '  پیام ۵ ویرایش‌شده  ' });
  const editedBob = await bob.waitFor('message:updated');
  const editedAlice = await alice.waitFor('message:updated');
  for (const ev of [editedBob, editedAlice]) {
    assert.equal(ev.message.id, target.id);
    assert.equal(ev.message.body, 'پیام ۵ ویرایش‌شده');
    assert.ok(ev.message.editedAt >= target.createdAt);
    assert.equal(ev.message.deletedAt, null);
  }
  const stored = (await bob.req('GET', `/api/chats/${chat.id}/messages`)).data.messages.find((m) => m.id === target.id);
  assert.equal(stored.body, 'پیام ۵ ویرایش‌شده');
  assert.ok(stored.editedAt > 0);

  // editing to the same text sends no event
  alice.send({ type: 'message:edit', chatId: chat.id, messageId: target.id, body: 'پیام ۵ ویرایش‌شده' });
  await bob.expectNoEvent('message:updated', 150);

  // --- edit validation
  const editError = async (payload) => {
    alice.send({ type: 'message:edit', chatId: chat.id, messageId: target.id, ...payload });
    return alice.waitFor('error');
  };
  assert.equal((await editError({ body: '   ' })).code, 'empty_message');
  assert.equal((await editError({ body: 'y'.repeat(4001) })).code, 'message_too_long');
  alice.send({ type: 'message:edit', chatId: chat.id, messageId: 99999, body: 'سلام' });
  assert.equal((await alice.waitFor('error')).code, 'not_found');
  // messageId exists but in another chat
  const otherChat = (await alice.req('POST', '/api/chats/direct', { userId: carol.user.id })).data.chat;
  alice.send({ type: 'message:edit', chatId: otherChat.id, messageId: target.id, body: 'جابه‌جا' });
  assert.equal((await alice.waitFor('error')).code, 'not_found');

  // --- sender deletes (soft delete, keeps the id for pagination/ticks)
  alice.send({ type: 'message:delete', chatId: chat.id, messageId: target.id });
  const deleted = await bob.waitFor('message:updated');
  assert.equal(deleted.message.id, target.id);
  assert.equal(deleted.message.body, '');
  assert.ok(deleted.message.deletedAt > 0);
  await alice.waitFor('message:updated');
  const afterDelete = (await bob.req('GET', `/api/chats/${chat.id}/messages`)).data;
  assert.equal(afterDelete.messages.length, 5, 'deleted messages stay in the timeline');
  assert.equal(afterDelete.messages.at(-1).body, '');
  // the preview in the chat list now points to the tombstone
  const bobList = (await bob.req('GET', '/api/chats')).data.chats;
  const dm = bobList.find((c) => c.id === chat.id);
  assert.equal(dm.lastMessage.id, target.id);
  assert.ok(dm.lastMessage.deletedAt > 0);
  assert.equal(dm.lastMessage.body, '');

  // deleting twice / editing a deleted message
  alice.send({ type: 'message:delete', chatId: chat.id, messageId: target.id });
  await bob.expectNoEvent('message:updated', 150);
  alice.send({ type: 'message:edit', chatId: chat.id, messageId: target.id, body: 'زنده شدن' });
  assert.equal((await alice.waitFor('error')).code, 'deleted');
  // non-author cannot delete either
  bob.send({ type: 'message:delete', chatId: chat.id, messageId: otherBobMessage.id });
  assert.equal((await bob.waitFor('error')).code, 'forbidden');
  // deleting a message that does not exist
  alice.send({ type: 'message:delete', chatId: chat.id, messageId: 424242 });
  assert.equal((await alice.waitFor('error')).code, 'not_found');
});

test('Groups and live profile updates', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const alice = new Client(server);
  const bob = new Client(server);
  const carol = new Client(server);
  await alice.register('alice', 'آلیس');
  await bob.register('bob', 'باب');
  await carol.register('carol', 'کارول');
  await openSocket(alice);
  await openSocket(bob);
  await openSocket(carol);

  // --- validation
  const noTitle = await alice.req('POST', '/api/chats/group', { title: '  ', memberIds: [bob.user.id] });
  assert.equal(noTitle.status, 400);
  assert.equal(noTitle.data.error.code, 'bad_title');
  const longTitle = await alice.req('POST', '/api/chats/group', { title: 'x'.repeat(61), memberIds: [bob.user.id] });
  assert.equal(longTitle.status, 400);
  assert.equal(longTitle.data.error.code, 'bad_title');
  const noMembers = await alice.req('POST', '/api/chats/group', { title: 'گروه', memberIds: [] });
  assert.equal(noMembers.status, 400);
  assert.equal(noMembers.data.error.code, 'bad_members');
  const onlySelf = await alice.req('POST', '/api/chats/group', { title: 'گروه', memberIds: [alice.user.id] });
  assert.equal(onlySelf.status, 400);
  assert.equal(onlySelf.data.error.code, 'bad_members');
  const ghost = await alice.req('POST', '/api/chats/group', { title: 'گروه', memberIds: [bob.user.id, 7777] });
  assert.equal(ghost.status, 400);
  assert.equal(ghost.data.error.code, 'bad_members');

  // --- create a group; duplicates and the creator's own id are tolerated
  const created = await alice.req('POST', '/api/chats/group', {
    title: '  تیم   آزمایشی ',
    memberIds: [bob.user.id, bob.user.id, alice.user.id, carol.user.id],
  });
  assert.equal(created.status, 201);
  const group = created.data.chat;
  assert.equal(group.type, 'group');
  assert.equal(group.title, 'تیم آزمایشی');
  assert.deepEqual(group.members.map((m) => m.id).sort(), [alice.user.id, bob.user.id, carol.user.id].sort());
  assert.equal(group.createdBy, alice.user.id);

  for (const c of [alice, bob, carol]) {
    const ev = await c.waitFor('chat:new', (e) => e.chat.id === group.id);
    assert.equal(ev.chat.type, 'group');
    assert.equal(ev.chat.title, 'تیم آزمایشی');
  }

  // --- group message reaches every member except the sender, with senderId set
  bob.send({ type: 'message:send', chatId: group.id, body: 'سلام به همه' });
  const [ga, gc, gb] = await Promise.all([
    alice.waitFor('message:new', (e) => e.message.chatId === group.id),
    carol.waitFor('message:new', (e) => e.message.chatId === group.id),
    bob.waitFor('message:new', (e) => e.message.chatId === group.id),
  ]);
  assert.equal(ga.message.senderId, bob.user.id);
  assert.equal(gc.message.body, 'سلام به همه');
  assert.equal(gb.message.id, ga.message.id);
  const aliceGroup = (await alice.req('GET', '/api/chats')).data.chats.find((c) => c.id === group.id);
  assert.equal(aliceGroup.unread, 1);
  const bobGroup = (await bob.req('GET', '/api/chats')).data.chats.find((c) => c.id === group.id);
  assert.equal(bobGroup.unread, 0);

  // --- live profile update is broadcast to everyone
  const patch = await bob.req('PATCH', '/api/me', { displayName: 'باب تازه', bio: 'بیوگرافی جدید' });
  assert.equal(patch.status, 200);
  for (const c of [alice, carol, bob]) {
    const ev = await c.waitFor('user:updated', (e) => e.user.id === bob.user.id);
    assert.equal(ev.user.displayName, 'باب تازه');
    assert.equal(ev.user.bio, 'بیوگرافی جدید');
  }
  // the newer profile shows up inside chat member lists
  const refreshed = (await carol.req('GET', '/api/chats')).data.chats.find((c) => c.id === group.id);
  assert.equal(refreshed.members.find((m) => m.id === bob.user.id).displayName, 'باب تازه');
});

test('WebSocket authentication, origin check and logout disconnect', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const alice = new Client(server);
  await alice.register('alice', 'آلیس');

  // no cookie → 401, forged cookie → 401, bad origin → 403
  assert.equal(await wsUpgradeStatus(server.wsUrl), 401);
  assert.equal(await wsUpgradeStatus(server.wsUrl, { Cookie: 'mamali_sid=forged-token' }), 401);
  assert.equal(await wsUpgradeStatus(server.wsUrl, { Cookie: alice.cookie, Origin: 'http://evil.example' }), 403);
  // same-origin and non-browser (no Origin) clients are accepted
  const okOrigin = await wsUpgradeStatus(server.wsUrl, { Cookie: alice.cookie, Origin: server.base });
  assert.equal(okOrigin, 101);

  // HTTP session check also rejects the forged cookie
  const forged = await fetch(server.base + '/api/me', { headers: { Cookie: 'mamali_sid=forged-token' } });
  assert.equal(forged.status, 401);

  // logout closes live sockets of *that* session with code 4401
  const live = new Client(server);
  await live.login('alice');
  await openSocket(live);
  const otherSession = new Client(server);
  await otherSession.login('alice');
  await openSocket(otherSession);

  const liveCookie = live.cookie;
  const res = await live.req('POST', '/api/auth/logout');
  assert.equal(res.status, 200);
  const closed = await live.closed;
  assert.equal(closed.code, 4401);
  // the other session's socket must stay open
  await sleep(100);
  assert.equal(otherSession.ws.readyState, WebSocket.OPEN);
  // the logged-out cookie can no longer open a socket or call the API
  assert.equal(await wsUpgradeStatus(server.wsUrl, { Cookie: liveCookie }), 401);
  assert.equal((await live.req('GET', '/api/me', undefined, { cookie: liveCookie })).status, 401);
});

test('Rate limit: at most 25 messages per 10 seconds per user', async (t) => {
  const server = await startServer();
  t.after(() => server.close());
  const alice = new Client(server);
  const bob = new Client(server);
  await alice.register('alice', 'آلیس');
  await bob.register('bob', 'باب');
  const chat = (await alice.req('POST', '/api/chats/direct', { userId: bob.user.id })).data.chat;
  await openSocket(alice);
  await openSocket(bob);

  for (let i = 1; i <= 25; i++) {
    alice.send({ type: 'message:send', chatId: chat.id, body: `پیام ${i}` });
  }
  // all 25 must have been stored
  alice.send({ type: 'ping' });
  await alice.waitFor('pong'); // ordering guarantee: the 25 sends were processed first

  alice.send({ type: 'message:send', chatId: chat.id, body: 'پیام ۲۶' });
  const err = await alice.waitFor('error');
  assert.equal(err.code, 'rate_limited');

  const all = (await bob.req('GET', `/api/chats/${chat.id}/messages?limit=100`)).data.messages;
  assert.equal(all.length, 25);
  assert.equal(all.at(-1).body, 'پیام 25');

  // Bob has his own quota and is unaffected by Alice's limit
  bob.send({ type: 'message:send', chatId: chat.id, body: 'سلام از طرف باب' });
  const fromBob = await alice.waitFor('message:new', (e) => e.message.body === 'سلام از طرف باب');
  assert.equal(fromBob.message.senderId, bob.user.id);
});
