<div align="center">

# 💬 Mamali Messenger — Open-Source Messaging App

**A lightweight, real-time, fully open-source messenger with a Persian RTL interface**

[English](README.md) | [فارسی](README.fa.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-0f766e.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.13-0f766e.svg)](https://nodejs.org)
[![No build step](https://img.shields.io/badge/build%20step-none-0f766e.svg)](#-quick-start)
[![Tests](https://img.shields.io/badge/tests-8%20passing-0f766e.svg)](#-tests)

<img src="docs/screenshots/chat.png" alt="Mamali Messenger conversation view" width="820" />

</div>

---

## ✨ What is Mamali Messenger?

**Mamali Messenger** (مملی مسنجر) is a complete, self-hosted messenger: create an account, start a direct or
group conversation, run broadcast channels, make voice/video calls and exchange messages in real time over
WebSocket. There is no build step and no external service — just one Node.js process and one SQLite file.
Run it on any server or VPS and point your domain at it.

- 🚀 **No build step** — the frontend is plain JavaScript (ES Modules) and CSS; no bundler, no framework.
- 🗄️ **No side services** — uses Node.js' built-in `node:sqlite`; a single file on disk (WAL mode).
- 🌙 **Persian RTL interface** — Vazirmatn font (self-hosted), light & dark themes, responsive mobile layout.
- 🔒 **Secure by default** — scrypt password hashing, `HttpOnly` session cookies, rate limiting, strict CSP, input validation, TOTP two-factor login.
- 🐳 **Easy deployment** — `Dockerfile` + `docker-compose.yml`, GHCR image, persistent volume, non-root container with healthcheck.
- 📱 **Installable PWA** — manifest, PNG/maskable icons and a service worker with an offline app shell.

## 🖼️ Screenshots

| Group chat | Dark theme |
| --- | --- |
| <img src="docs/screenshots/group.png" alt="Group chat" width="420" /> | <img src="docs/screenshots/dark.png" alt="Dark theme" width="420" /> |

| Channel (owner view) | Channel (member view) |
| --- | --- |
| <img src="docs/screenshots/channel.png" alt="Channel in Mamali Messenger" width="420" /> | <img src="docs/screenshots/channel-member.png" alt="Channel member view" width="420" /> |

| Video call | Profile & security (photo, recovery questions, 2FA) |
| --- | --- |
| <img src="docs/screenshots/call.png" alt="WebRTC video call" width="420" /> | <img src="docs/screenshots/settings.png" alt="Profile and security settings" width="420" /> |

| New chat (user search) | Channels in the new-chat dialog |
| --- | --- |
| <img src="docs/screenshots/new-chat.png" alt="New chat dialog" width="420" /> | <img src="docs/screenshots/channels.png" alt="Channel discovery" width="420" /> |

| Mobile (chat) | Mobile (channel) | Mobile (chat list) |
| --- | --- | --- |
| <img src="docs/screenshots/mobile-chat.png" alt="Mobile chat view" width="160" /> | <img src="docs/screenshots/mobile-channel.png" alt="Mobile channel view" width="160" /> | <img src="docs/screenshots/mobile-list.png" alt="Mobile chat list" width="160" /> |

> In the call screenshots, sample portrait images are used as both participants' camera feeds for the test environment.

<details>
<summary>Sign-in page</summary>
<br />
<img src="docs/screenshots/auth.png" alt="Mamali Messenger sign-in page" width="820" />
</details>

## ⚡ Features

- **Authentication:** register, login, logout, persistent sessions (30 days by default) and instant termination of live WebSocket connections on logout.
- **Profile:** edit display name and bio; changes are pushed to other users immediately. Upload/remove a profile photo (JPEG/PNG/WebP, auto-resized in the browser).
- **Direct chats:** find people by name or username; duplicate chat creation smartly returns the existing conversation. Users are only listed after typing a search query.
- **Groups:** create a named group and pick members (up to 50 people).
- **Channels:** public one-to-many broadcast channels with a title and description; create, discover, join and leave from *New chat → Channel*. Only the owner/admin can post; members receive messages. The owner cannot leave the channel.
- **Real-time messaging:** instant send/receive over WebSocket, delivery acknowledgement, automatic resync after server or network outages.
- **Typing indicator:** “typing…” in the conversation and in the chat list.
- **Online status & last seen:** green online dot and “last seen …” with Persian relative time.
- **Read receipts:** single tick (sent) and double tick (read by all other members), unread badges in the chat list and tab title.
- **Edit & delete messages:** edit text (marked “edited”) and soft-delete; deleted messages show “This message was deleted” to everyone.
- **Nice details:** Persian dates via `Intl`, day separators (Today/Yesterday/…), paginated older messages, per-chat drafts, emoji picker, Enter to send and Shift+Enter for a new line.
- **UI:** chat search, light/dark theme (saved in the browser), toast notifications, Escape-closable modals, mobile layout with list ↔ chat navigation.
- **Voice & video calls:** WebRTC peer-to-peer calls in direct chats with ringing, accept/decline, mute microphone, camera on/off, call duration timer and error feedback (offline, busy, no answer). Requires HTTPS and STUN for real-world internet use.
- **Password recovery:** set at least two security questions (birth date, father's name, city of birth) in *Profile & security* and reset the password via “Forgot your password?” on the sign-in page.
- **Two-factor authentication (2FA):** TOTP-compatible with authenticator apps (Google Authenticator, Aegis, 1Password, …) using 6-digit codes and a 30-second period; enable/disable in settings and a second login step.
- **PWA & phone install:** full web manifest, 192/512/maskable icons, a service worker for the offline app shell, and an “Install app” button where supported; on iOS use Safari's *Add to Home Screen*.

## 🚀 Quick start

**Prerequisite:** Node.js **22.13 or newer** (Node 24 LTS recommended). Because the app uses the built-in `node:sqlite` module, no separate database or build tooling is needed.

```bash
git clone https://github.com/mohammadahmadi200779/mamali-messenger.git
cd mamali-messenger

npm install          # install dependencies (only express and ws)

npm run seed         # (optional) create demo data for testing
npm start            # run on http://localhost:3000
```

For development with automatic restart on file changes:

```bash
npm run dev
```

### 👤 Demo accounts (only after `npm run seed`)

Recovery answers for all demo accounts (for testing password reset): birth date `1370/01/01`, father's name `احمد`, city of birth `تهران`.

| Username | Display name | Role in demo data |
| --- | --- | --- |
| `sara` | سارا احمدی | Main user with unread messages; owner of the demo channel |
| `ali` | علی رضایی | Direct chat with Sara; member of “اخبار مملی” channel |
| `maryam` | مریم کریمی | Member of “تیم پروژه” group |
| `reza` | رضا محمدی | Member of “تیم پروژه” group |
| `negar` | نگار حسینی | Direct chat with Sara |
| `amir` | امیر توکلی | Fellow traveler in “هم‌سفرها” group |

Password for all demo accounts: **`password123`** (override with the `SEED_PASSWORD` env var; `npm run seed -- --reset` wipes and re-seeds the database).

> ⚠️ If you publish the app on a public server, wipe the demo data with `--reset` after the launch or skip `seed` entirely and create an account through the sign-up page.

## ⚙️ Configuration

All settings are read from environment variables (or a `.env` file next to `server.js`). See [`.env.example`](.env.example):

```bash
cp .env.example .env
```

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP + WebSocket server port |
| `HOST` | `0.0.0.0` | Listen address |
| `DB_PATH` | `./data/mamali.db` | SQLite file path (parent directory is created automatically) |
| `SESSION_TTL_DAYS` | `30` | Login session lifetime in days |
| `COOKIE_SECURE` | `false` | Set to `true` when serving only over HTTPS so the session cookie is sent only over HTTPS |
| `TRUST_PROXY` | `false` | Set to `true` behind a trusted reverse proxy (nginx/Caddy) so the real client IP is used for rate limiting |

## 🐳 Running with Docker

```bash
docker compose up -d --build
```

- The app listens on port `3000` (change with `HOST_PORT`) and stores data in the named volume `mamali-data` at `/app/data/mamali.db`.
- To create demo data inside the container:

  ```bash
  docker compose exec mamali npm run seed
  ```

- To back up, simply copy the database file:

  ```bash
  docker compose cp mamali:/app/data/mamali.db ./mamali-backup-$(date +%F).db
  ```

- For HTTPS, put the container behind a reverse proxy and set `COOKIE_SECURE=true` and `TRUST_PROXY=true` (e.g. in `.env` next to `docker-compose.yml`).
- The container runs as a non-root user (`node`) and has a `HEALTHCHECK`.

**Prebuilt image (GHCR):**

```bash
docker pull ghcr.io/mohammadahmadi200779/mamali-messenger:latest
docker run -d --name mamali -p 3000:3000 -v mamali-data:/app/data \
  --restart unless-stopped ghcr.io/mohammadahmadi200779/mamali-messenger:latest
docker exec mamali npm run seed   # optional demo data
```

If port `3000` is already in use on your machine, map another host port (e.g. `-p 3210:3000`) and open `http://localhost:3210`. If the GHCR package is private, make it public in the package settings or use `docker compose up -d --build` instead.

## 🌐 Deploying on a server (without Docker)

On a VPS with Node.js 22.13+ (e.g. Node 24 from NodeSource), clone the project, run `npm ci --omit=dev` and run it as a systemd service:

```ini
# /etc/systemd/system/mamali.service
[Unit]
Description=Mamali Messenger
After=network.target

[Service]
Type=simple
User=mamali
WorkingDirectory=/opt/mamali
Environment=NODE_ENV=production
Environment=PORT=3000
Environment=DB_PATH=/var/lib/mamali/mamali.db
Environment=COOKIE_SECURE=true
Environment=TRUST_PROXY=true
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now mamali
```

Then put an HTTPS reverse proxy in front of it — **Caddy** obtains certificates automatically:

```caddy
chat.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

Or **nginx** (make sure to forward the `Upgrade` and `Connection` headers for WebSocket):

```nginx
server {
    listen 443 ssl http2;
    server_name chat.example.com;

    # ssl_certificate ... (e.g. with certbot)

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }
}
```

> 💡 A single Node.js process comfortably handles hundreds of concurrent users. However, online presence, rate limits and active calls live in that process's memory, so scaling horizontally requires a shared layer (e.g. Redis) — see the roadmap. Calls are peer-to-peer and use public STUN servers; for strict NATs you will need a TURN server.

## 🧱 Architecture & project structure

```
mamali-messenger/
├── server.js              # Entry point: loads .env, listens on PORT, graceful shutdown
├── src/
│   ├── app.js             # Express + WebSocket app (REST API, WS events, calls signalling, security, rate limits)
│   ├── db.js              # SQLite schema, migrations and queries (openDatabase / createStore)
│   ├── auth.js            # scrypt hashing, session tokens, cookie helpers
│   └── totp.js            # RFC 6238 TOTP helpers for two-factor login
├── public/                # Static frontend (no build step)
│   ├── index.html         # Page structure (auth + app)
│   ├── css/styles.css     # Styles, dark theme, responsive layout, call overlay, settings
│   ├── js/
│   │   ├── ui.js          # Shared helpers: DOM builder, icons, avatars, Persian formatting, modals, toasts, API, theme
│   │   ├── app.js         # Main logic: state, WebSocket, chat list, messages, editing, typing, emoji, channels
│   │   ├── modals.js      # “New chat” (direct/group/channel), profile & security, password recovery dialogs
│   │   └── calls.js       # WebRTC voice/video call manager (overlay, media, signalling)
│   ├── icons/             # PNG app icons (192/512/maskable/apple-touch)
│   ├── sw.js              # Service worker (network-first, offline app-shell fallback)
│   ├── manifest.webmanifest
│   ├── fonts/             # Vazirmatn font (self-hosted)
│   └── favicon.svg
├── scripts/seed.js        # Demo data generator
├── test/api.test.js       # API + WebSocket integration tests with node:test
├── docs/screenshots/      # Screenshots used in the READMEs
├── ROADMAP.md             # Known limitations & future plans (Persian)
├── README.md              # English (default)
├── README.fa.md           # Persian
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── LICENSE (MIT)
```

### Data flow

- The browser uses the **REST API** for auth, chat lists, message history, profile/settings, avatar upload, 2FA and password recovery
  (session cookie `mamali_sid`, `HttpOnly` + `SameSite=Lax`).
- Sending/editing/deleting messages, typing, read receipts, presence and **call signalling** go through the **WebSocket** at `/ws`
  (authenticated with the same cookie and an `Origin` check).
- SQLite runs in WAL mode and all writes happen in short transactions. Incoming request bodies are size-limited.

#### WebSocket events

| Client → Server | Server → Client |
| --- | --- |
| `message:send` (`chatId`, `body`, `clientId`) | `hello` (user + online list) |
| `message:edit` (`chatId`, `messageId`, `body`) | `message:new` / `message:updated` |
| `message:delete` (`chatId`, `messageId`) | `typing` (`chatId`, `userId`, `isTyping`) |
| `typing` (`chatId`, `isTyping`) | `read` (`chatId`, `userId`, `messageId`) |
| `read` (`chatId`, `messageId`) | `presence` (`userId`, `online`, `lastSeenAt`) |
| `ping` | `chat:new`, `chat:left`, `user:updated`, `error`, `pong` |
| `call:invite` (`callId`, `chatId`, `video`) | `call:ringing` |
| `call:accept` / `call:decline` (`callId`) | `call:incoming` (`callId`, `chatId`, `video`, `from`) |
| `call:signal` (`callId`, `signal`) | `call:accepted`, `call:declined`, `call:busy`, `call:stop-ringing` |
| `call:end` (`callId`, `reason`) | `call:signal`, `call:ended`, `call:error` |

#### REST endpoints

| Method & path | Purpose |
| --- | --- |
| `POST /api/auth/register` · `login` · `logout` | Register, log in (with optional TOTP `code`), log out |
| `POST /api/auth/reset/questions` · `POST /api/auth/reset` | Password recovery via security questions |
| `GET /api/me` · `PATCH /api/me` | Read/update profile (name, bio, security answers) |
| `POST /api/me/avatar` · `DELETE /api/me/avatar` | Upload (raw image body) or remove profile photo |
| `POST /api/me/2fa/setup` · `enable` · `disable` | Set up, enable or disable TOTP two-factor login |
| `GET /api/users?q=` | Search users (excluding yourself) |
| `GET /api/chats` | Chat list with members, roles, last message and unread count |
| `POST /api/chats/direct` · `POST /api/chats/group` · `POST /api/chats/channel` | Create a direct chat, group or channel |
| `GET /api/channels?q=` · `POST /api/channels/:id/join` · `leave` | Discover, join and leave public channels |
| `GET /api/chats/:id/messages?before=&limit=` | Paginated history (up to 100 messages per page) |

## 🧪 Tests

```bash
npm test
```

Tests run with `node:test` against an in-memory database (`:memory:`) and cover:
register/login/logout and session handling, user search and direct chats, real-time message delivery and unread counts,
typing indicator, read receipts, message pagination/editing/deleting, groups and live profile updates,
WebSocket authentication and Origin check, disconnect on logout, and message rate limiting.

Additional feature tests (channels, calls signalling, 2FA, password recovery, avatar upload, PWA assets) were verified with standalone API and browser (Playwright) test scripts during development; moving them into `test/` is on the roadmap.

## 🔐 Security

- Passwords are hashed with **scrypt** and a random salt (never stored or returned in plain text).
- Session tokens are 256-bit random values; only their SHA-256 hash is stored in the database.
- The session cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` when HTTPS is enabled (`COOKIE_SECURE=true`).
- Security headers include a strict `Content-Security-Policy` (no external or inline scripts; camera/microphone allowed only for same-origin),
  `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` and `Referrer-Policy`.
- Inputs are validated: username `[a-z0-9_]{3,20}`, messages up to 4000 characters, request body limit (32KB) and WebSocket message limit (16KB).
- Rate limits: at most 40 auth requests per 10 minutes per IP, and 25 messages per 10 seconds per user.
- **2FA:** TOTP (RFC 6238) secrets are verified with a ±1 step window; login returns `two_factor_required` until a valid code is supplied.
- **Security answers** are normalized (Persian/Arabic digits and letters, spacing, case) and hashed with scrypt before storage.
- **Avatar uploads** are validated by magic bytes (JPEG/PNG/WebP), capped at 512KB on the server and resized to 256px in the browser.
- Channel posting is enforced server-side (WebSocket `message:send` rejects non-owner/admin members with `forbidden`).
- The frontend inserts user data into the DOM using `textContent` only (no `innerHTML` for user content).
- Message deletion is “soft” so message IDs and read ticks stay consistent; deleted text is stripped from API and WebSocket payloads.
- **Deployment note:** the app does not terminate TLS itself; always put it behind an HTTPS reverse proxy in production. Camera/microphone access (calls) requires a secure context (`https://` or `localhost`).

## 🗺️ Roadmap

Known limitations of the current release and planned features live in a separate file:
👉 **[ROADMAP.md](ROADMAP.md)** *(in Persian)* — from TURN, group calls and Web Push to 2FA backup codes, file sharing, E2EE and an admin panel.

## 🤝 Contributing

Ideas, bug reports and pull requests are welcome! Please run `npm test` before submitting changes and follow the
existing code style (ESM, no extra dependencies, clear error messages). If you pick an item from the roadmap, open an issue first so we can coordinate.

## 📄 License

This project is released under the [MIT](LICENSE) license — free to use, modify and distribute.
