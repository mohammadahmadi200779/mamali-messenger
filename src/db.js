import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name  TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  bio           TEXT NOT NULL DEFAULT '',
  avatar        TEXT NOT NULL DEFAULT '',
  security_questions TEXT NOT NULL DEFAULT '',
  totp_secret   TEXT NOT NULL DEFAULT '',
  two_factor_enabled INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  last_seen_at  INTEGER
);

CREATE TABLE IF NOT EXISTS sessions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS chats (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  type        TEXT NOT NULL CHECK (type IN ('direct', 'group', 'channel')),
  title       TEXT,
  description TEXT NOT NULL DEFAULT '',
  dm_key      TEXT UNIQUE,
  created_by  INTEGER NOT NULL REFERENCES users(id),
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_members (
  chat_id              INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  user_id              INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at            INTEGER NOT NULL,
  role                 TEXT NOT NULL DEFAULT 'member',
  last_read_message_id INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (chat_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_chat_members_user ON chat_members(user_id);

CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id    INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  sender_id  INTEGER NOT NULL REFERENCES users(id),
  body       TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  edited_at  INTEGER,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id, id);
`;

/**
 * Brings databases created by older versions up to the current schema:
 * adds channel support, member roles, descriptions, avatars, 2FA and recovery questions.
 */
function migrate(db) {
  const tableSql = (name) =>
    db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").get(name)?.sql || '';
  const columns = (name) => db.prepare(`PRAGMA table_info(${name})`).all().map((c) => c.name);

  const chatsSql = tableSql('chats');
  const userCols = columns('users');
  const memberCols = columns('chat_members');
  const chatNeedsRebuild = !chatsSql.includes("'channel'");
  const chatNeedsDescription = !chatsSql.includes('description');
  const userAdds = [
    ['avatar', "TEXT NOT NULL DEFAULT ''"],
    ['security_questions', "TEXT NOT NULL DEFAULT ''"],
    ['totp_secret', "TEXT NOT NULL DEFAULT ''"],
    ['two_factor_enabled', 'INTEGER NOT NULL DEFAULT 0'],
  ].filter(([name]) => !userCols.includes(name));
  const memberNeedsRole = !memberCols.includes('role');

  if (!chatNeedsRebuild && !chatNeedsDescription && !memberNeedsRole && !userAdds.length) return;

  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    db.exec('BEGIN');
    if (chatNeedsRebuild) {
      db.exec(`
        CREATE TABLE chats_new (
          id          INTEGER PRIMARY KEY AUTOINCREMENT,
          type        TEXT NOT NULL CHECK (type IN ('direct', 'group', 'channel')),
          title       TEXT,
          description TEXT NOT NULL DEFAULT '',
          dm_key      TEXT UNIQUE,
          created_by  INTEGER NOT NULL REFERENCES users(id),
          created_at  INTEGER NOT NULL
        );
        INSERT INTO chats_new (id, type, title, description, dm_key, created_by, created_at)
          SELECT id, type, title, '', dm_key, created_by, created_at FROM chats;
        DROP TABLE chats;
        ALTER TABLE chats_new RENAME TO chats;
      `);
    } else if (chatNeedsDescription) {
      db.exec("ALTER TABLE chats ADD COLUMN description TEXT NOT NULL DEFAULT ''");
    }
    if (memberNeedsRole) {
      db.exec("ALTER TABLE chat_members ADD COLUMN role TEXT NOT NULL DEFAULT 'member'");
      db.exec(`UPDATE chat_members SET role = 'owner'
               WHERE user_id = (SELECT created_by FROM chats WHERE chats.id = chat_members.chat_id)
                 AND (SELECT type FROM chats WHERE chats.id = chat_members.chat_id) IN ('group', 'channel')`);
    }
    for (const [name, def] of userAdds) {
      db.exec(`ALTER TABLE users ADD COLUMN ${name} ${def}`);
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      /* ignore rollback failures */
    }
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

/** Opens (and if needed creates / migrates) the SQLite database. */
export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
  }
  db.exec(SCHEMA);
  migrate(db);
  db.exec('PRAGMA foreign_keys = ON;');
  return db;
}

/** Thin data-access layer on top of the raw SQLite connection. */
export function createStore(db) {
  const s = {
    // users
    insertUser: db.prepare(
      'INSERT INTO users (username, display_name, password_hash, created_at) VALUES (?, ?, ?, ?)'
    ),
    userById: db.prepare('SELECT * FROM users WHERE id = ?'),
    userByUsername: db.prepare('SELECT * FROM users WHERE username = ?'),
    listRecentUsers: db.prepare(
      `SELECT * FROM users WHERE id != ?
       ORDER BY (last_seen_at IS NULL) ASC, last_seen_at DESC, created_at DESC, id DESC
       LIMIT ?`
    ),
    searchUsers: db.prepare(
      `SELECT * FROM users
       WHERE id != ? AND (username LIKE ? ESCAPE '!' OR display_name LIKE ? ESCAPE '!')
       ORDER BY (last_seen_at IS NULL) ASC, last_seen_at DESC, display_name COLLATE NOCASE ASC
       LIMIT ?`
    ),
    updateDisplayName: db.prepare('UPDATE users SET display_name = ? WHERE id = ?'),
    updateBio: db.prepare('UPDATE users SET bio = ? WHERE id = ?'),
    updateAvatar: db.prepare('UPDATE users SET avatar = ? WHERE id = ?'),
    updateSecurity: db.prepare('UPDATE users SET security_questions = ? WHERE id = ?'),
    updatePassword: db.prepare('UPDATE users SET password_hash = ? WHERE id = ?'),
    updateTotpSecret: db.prepare('UPDATE users SET totp_secret = ? WHERE id = ?'),
    setTwoFactor: db.prepare('UPDATE users SET two_factor_enabled = ? WHERE id = ?'),
    deleteSessionsForUser: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
    setLastSeen: db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?'),

    // sessions
    insertSession: db.prepare(
      'INSERT INTO sessions (user_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?)'
    ),
    sessionByHash: db.prepare(
      `SELECT s.id AS session_id, s.expires_at AS session_expires_at, u.*
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    ),
    deleteSessionByHash: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    deleteExpiredSessions: db.prepare('DELETE FROM sessions WHERE expires_at <= ?'),

    // chats
    insertChat: db.prepare(
      'INSERT INTO chats (type, title, description, dm_key, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ),
    listChannels: db.prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM chat_members cm WHERE cm.chat_id = c.id) AS member_count,
              EXISTS(SELECT 1 FROM chat_members cm2 WHERE cm2.chat_id = c.id AND cm2.user_id = ?) AS joined
       FROM chats c
       WHERE c.type = 'channel' AND c.title LIKE ? ESCAPE '!'
       ORDER BY joined DESC, c.created_at DESC, c.id DESC
       LIMIT ?`
    ),
    leaveChannel: db.prepare(
      "DELETE FROM chat_members WHERE chat_id = ? AND user_id = ? AND role != 'owner'"
    ),
    chatById: db.prepare('SELECT * FROM chats WHERE id = ?'),
    chatByDmKey: db.prepare('SELECT * FROM chats WHERE dm_key = ?'),
    chatsForUser: db.prepare(
      `SELECT c.* FROM chats c JOIN chat_members cm ON cm.chat_id = c.id WHERE cm.user_id = ?`
    ),
    insertMember: db.prepare(
      'INSERT OR IGNORE INTO chat_members (chat_id, user_id, joined_at, role) VALUES (?, ?, ?, ?)'
    ),
    memberRow: db.prepare('SELECT * FROM chat_members WHERE chat_id = ? AND user_id = ?'),
    memberIds: db.prepare('SELECT user_id FROM chat_members WHERE chat_id = ? ORDER BY joined_at, user_id'),
    members: db.prepare(
      `SELECT u.*, cm.last_read_message_id, cm.role
       FROM chat_members cm JOIN users u ON u.id = cm.user_id
       WHERE cm.chat_id = ? ORDER BY cm.joined_at, u.id`
    ),
    updateLastRead: db.prepare(
      `UPDATE chat_members SET last_read_message_id = ?
       WHERE chat_id = ? AND user_id = ? AND last_read_message_id < ?`
    ),

    // messages
    insertMessage: db.prepare(
      'INSERT INTO messages (chat_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)'
    ),
    messageById: db.prepare('SELECT * FROM messages WHERE id = ?'),
    lastMessage: db.prepare('SELECT * FROM messages WHERE chat_id = ? ORDER BY id DESC LIMIT 1'),
    messagesPage: db.prepare(
      'SELECT * FROM messages WHERE chat_id = ? AND id < ? ORDER BY id DESC LIMIT ?'
    ),
    countUnread: db.prepare(
      'SELECT COUNT(*) AS n FROM messages WHERE chat_id = ? AND id > ? AND sender_id != ?'
    ),
    maxMessageId: db.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM messages WHERE chat_id = ?'),
    updateMessageBody: db.prepare(
      'UPDATE messages SET body = ?, edited_at = ? WHERE id = ? AND sender_id = ? AND deleted_at IS NULL'
    ),
    softDeleteMessage: db.prepare(
      "UPDATE messages SET body = '', deleted_at = ? WHERE id = ? AND sender_id = ? AND deleted_at IS NULL"
    ),
  };

  function tx(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* ignore rollback failures */
      }
      throw err;
    }
  }

  return {
    db,
    tx,

    // ---------- users ----------
    createUser({ username, displayName, passwordHash, createdAt }) {
      const info = s.insertUser.run(username, displayName, passwordHash, createdAt);
      return s.userById.get(Number(info.lastInsertRowid));
    },
    getUserById(id) {
      return s.userById.get(id);
    },
    getUserByUsername(username) {
      return s.userByUsername.get(username);
    },
    searchUsers(query, excludeId, limit = 30) {
      if (!query) return s.listRecentUsers.all(excludeId, limit);
      const escaped = query.replace(/[!%_]/g, (ch) => '!' + ch);
      const like = `%${escaped}%`;
      return s.searchUsers.all(excludeId, like, like, limit);
    },
    updateUser(id, { displayName, bio, avatar }) {
      if (displayName !== undefined) s.updateDisplayName.run(displayName, id);
      if (bio !== undefined) s.updateBio.run(bio, id);
      if (avatar !== undefined) s.updateAvatar.run(avatar, id);
      return s.userById.get(id);
    },
    updateSecurityQuestions(id, json) {
      s.updateSecurity.run(json, id);
      return s.userById.get(id);
    },
    updatePassword(id, passwordHash) {
      s.updatePassword.run(passwordHash, id);
      s.deleteSessionsForUser.run(id);
      return s.userById.get(id);
    },
    updateTotpSecret(id, secret) {
      s.updateTotpSecret.run(secret, id);
      return s.userById.get(id);
    },
    setTwoFactorEnabled(id, enabled) {
      s.setTwoFactor.run(enabled ? 1 : 0, id);
      return s.userById.get(id);
    },
    setLastSeen(id, ts) {
      s.setLastSeen.run(ts, id);
    },

    // ---------- sessions ----------
    createSession({ userId, tokenHash, createdAt, expiresAt }) {
      s.insertSession.run(userId, tokenHash, createdAt, expiresAt);
    },
    getSession(tokenHash, now) {
      return s.sessionByHash.get(tokenHash, now);
    },
    deleteSession(tokenHash) {
      s.deleteSessionByHash.run(tokenHash);
    },
    deleteExpiredSessions(now) {
      s.deleteExpiredSessions.run(now);
    },

    // ---------- chats ----------
    getChat(id) {
      return s.chatById.get(id);
    },
    getChatByDmKey(dmKey) {
      return s.chatByDmKey.get(dmKey);
    },
    getChatsForUser(userId) {
      return s.chatsForUser.all(userId);
    },
    addMember(chatId, userId, joinedAt, role = 'member') {
      return s.insertMember.run(chatId, userId, joinedAt, role).changes > 0;
    },
    getMemberRow(chatId, userId) {
      return s.memberRow.get(chatId, userId);
    },
    isMember(chatId, userId) {
      return Boolean(s.memberRow.get(chatId, userId));
    },
    getMemberIds(chatId) {
      return s.memberIds.all(chatId).map((r) => r.user_id);
    },
    getMembers(chatId) {
      return s.members.all(chatId);
    },
    updateLastRead(chatId, userId, messageId) {
      return s.updateLastRead.run(messageId, chatId, userId, messageId).changes > 0;
    },
    createDirectChat({ dmKey, createdBy, createdAt, memberIds }) {
      return tx(() => {
        const existing = s.chatByDmKey.get(dmKey);
        if (existing) return { chat: existing, created: false };
        const info = s.insertChat.run('direct', null, '', dmKey, createdBy, createdAt);
        const chatId = Number(info.lastInsertRowid);
        for (const uid of memberIds) s.insertMember.run(chatId, uid, createdAt, 'member');
        return { chat: s.chatById.get(chatId), created: true };
      });
    },
    createGroupChat({ title, createdBy, createdAt, memberIds }) {
      return tx(() => {
        const info = s.insertChat.run('group', title, '', null, createdBy, createdAt);
        const chatId = Number(info.lastInsertRowid);
        for (const uid of memberIds) {
          s.insertMember.run(chatId, uid, createdAt, uid === createdBy ? 'owner' : 'member');
        }
        return s.chatById.get(chatId);
      });
    },
    createChannel({ title, description, createdBy, createdAt }) {
      return tx(() => {
        const info = s.insertChat.run('channel', title, description, null, createdBy, createdAt);
        const chatId = Number(info.lastInsertRowid);
        s.insertMember.run(chatId, createdBy, createdAt, 'owner');
        return s.chatById.get(chatId);
      });
    },
    listChannels(viewerId, query = '', limit = 50) {
      const escaped = String(query).replace(/[!%_]/g, (ch) => '!' + ch);
      return s.listChannels.all(viewerId, `%${escaped}%`, limit);
    },
    leaveChannel(chatId, userId) {
      return s.leaveChannel.run(chatId, userId).changes > 0;
    },

    // ---------- messages ----------
    createMessage({ chatId, senderId, body, createdAt }) {
      const info = s.insertMessage.run(chatId, senderId, body, createdAt);
      return s.messageById.get(Number(info.lastInsertRowid));
    },
    getMessage(id) {
      return s.messageById.get(id);
    },
    getLastMessage(chatId) {
      return s.lastMessage.get(chatId);
    },
    getMessagesPage(chatId, before, limit) {
      return s.messagesPage.all(chatId, before ?? Number.MAX_SAFE_INTEGER, limit);
    },
    countUnread(chatId, userId, lastReadId) {
      return s.countUnread.get(chatId, lastReadId, userId).n;
    },
    getMaxMessageId(chatId) {
      return s.maxMessageId.get(chatId).m;
    },
    editMessage(id, senderId, body, editedAt) {
      return s.updateMessageBody.run(body, editedAt, id, senderId).changes > 0;
    },
    deleteMessage(id, senderId, deletedAt) {
      return s.softDeleteMessage.run(deletedAt, id, senderId).changes > 0;
    },
  };
}
