<div align="center">

# 💬 مملی مسنجر — پیام‌رسان متن‌باز

**یک پیام‌رسان سبک، لحظه‌ای و کاملاً متن‌باز با رابط فارسی و راست‌به‌چپ**

[![License: MIT](https://img.shields.io/badge/License-MIT-0f766e.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.13-0f766e.svg)](https://nodejs.org)
[![No build step](https://img.shields.io/badge/build%20step-none-0f766e.svg)](#-اجرای-سریع)
[![Tests](https://img.shields.io/badge/tests-8%20passing-0f766e.svg)](#-تست‌ها)

<img src="docs/screenshots/chat.png" alt="نمای گفتگو در مملی مسنجر" width="820" />

</div>

---

## ✨ مملی مسنجر چیست؟

**مملی مسنجر** یک پیام‌رسان کامل و خودمیزبان است: حساب کاربری بسازید، گفتگوی دونفره یا گروهی راه بیندازید و
پیام‌ها را همان لحظه با WebSocket رد و بدل کنید. نه مرحلهٔ build دارد، نه سرویس جانبی؛ فقط یک
پروسهٔ Node.js و یک فایل SQLite. کافی است روی هر سرور یا VPS اجرایش کنید و دامنهٔ خودتان را به آن بدهید.

- 🚀 **بدون build** — فرانت‌اند با JavaScript خالص (ES Modules) و CSS نوشته شده؛ نه bundler لازم است نه فریم‌ورک.
- 🗄️ **بدون سرویس جانبی** — از `node:sqlite` داخلی Node.js استفاده می‌کند؛ فقط یک فایل روی دیسک.
- 🌙 **رابط فارسی و RTL** — با فونت وزیرمتن (میزبانی‌شده روی خود پروژه)، تم روشن و تاریک، و طراحی واکنش‌گرا برای موبایل.
- 🔒 **امنیت از پایه** — رمزنگاری رمز عبور با scrypt، کوکی `HttpOnly`، محدودیت نرخ درخواست، CSP و اعتبارسنجی ورودی‌ها.
- 🐳 **استقرار آسان** — `Dockerfile` و `docker-compose.yml` آماده؛ داده‌ها روی volume ماندگار می‌مانند.

## 🖼️ تصاویر

| گفتگوی گروهی | تم تاریک |
| --- | --- |
| <img src="docs/screenshots/group.png" alt="گفتگوی گروهی" width="420" /> | <img src="docs/screenshots/dark.png" alt="تم تاریک" width="420" /> |

| ساخت گفتگوی جدید | موبایل |
| --- | --- |
| <img src="docs/screenshots/new-chat.png" alt="پنجرهٔ گفتگوی جدید" width="420" /> | <img src="docs/screenshots/mobile-chat.png" alt="نمای موبایل" width="160" /> <img src="docs/screenshots/mobile-list.png" alt="فهرست گفتگوها در موبایل" width="160" /> |

<details>
<summary>صفحهٔ ورود</summary>
<br />
<img src="docs/screenshots/auth.png" alt="صفحهٔ ورود مملی مسنجر" width="820" />
</details>

## ⚡ امکانات

- **احراز هویت:** ثبت‌نام، ورود، خروج، نشست‌های ماندگار (پیش‌فرض ۳۰ روز) و خروج از حساب با بستن فوری اتصال‌های زنده.
- **پروفایل:** ویرایش نام نمایشی و بیوگرافی؛ تغییرات همان لحظه برای بقیه نمایش داده می‌شود.
- **گفتگوی دونفره:** با جستجو در کاربران؛ ایجاد گفتگوی تکراری هوشمندانه همان گفتگوی قبلی را برمی‌گرداند.
- **گروه‌ها:** ساخت گروه با نام دلخواه و انتخاب چند عضو (تا ۵۰ نفر).
- **پیام‌رسانی لحظه‌ای:** ارسال و دریافت بی‌درنگ با WebSocket، تأیید تحویل، و بازیابی خودکار اتصال پس از قطعی سرور یا اینترنت.
- **نشانگر تایپ:** «در حال نوشتن…» هم در گفتگو و هم در فهرست گفتگوها.
- **وضعیت آنلاین و آخرین بازدید:** نقطهٔ سبز آنلاین و «آخرین بازدید: …» با زمان نسبی فارسی.
- **خوانده‌شدن پیام‌ها:** تیک تک (ارسال‌شده) و تیک دو (خوانده‌شده توسط همهٔ اعضای دیگر)، همراه با شمارندهٔ پیام‌های خوانده‌نشده در فهرست گفتگوها و عنوان تب.
- **ویرایش و حذف پیام:** ویرایش متن (با برچسب «ویرایش‌شده») و حذف نرم؛ پیام حذف‌شده برای همه به‌صورت «این پیام حذف شد» نمایش داده می‌شود.
- **جزئیات کاربردی:** تاریخ‌های شمسی با `Intl`، جداکنندهٔ روز (امروز/دیروز/…)، بارگذاری پیام‌های قدیمی‌تر به‌صورت صفحه‌بندی، پیش‌نویس هر گفتگو، انتخابگر ایموجی، ارسال با Enter و خط جدید با Shift+Enter.
- **رابط:** جستجو در گفتگوها، تم روشن/تاریک (ذخیره در مرورگر)، اعلان‌های toast، پنجره‌های modal با بستن از طریق Escape، طراحی موبایل با جابه‌جایی بین فهرست و گفتگو.
- **PWA سبک:** مانیفست و آیکون SVG برای افزودن به صفحهٔ اصلی.

## 🚀 اجرای سریع

**پیش‌نیاز:** Node.js نسخهٔ **22.13 یا بالاتر** (توصیه: Node 24 LTS). چون از ماژول داخلی `node:sqlite` استفاده می‌شود، به هیچ پایگاه‌داده یا ابزار build جداگانه‌ای نیازی نیست.

```bash
git clone https://github.com/<username>/mamali-messenger.git
cd mamali-messenger

npm install          # نصب وابستگی‌ها (فقط express و ws)

npm run seed         # (اختیاری) ساخت داده‌های نمونه برای آزمایش
npm start            # اجرا روی http://localhost:3000
```

برای توسعه با راه‌اندازی خودکار پس از تغییر فایل‌ها:

```bash
npm run dev
```

### 👤 حساب‌های نمونه (فقط بعد از `npm run seed`)

| نام کاربری | نام نمایشی | نقش در گفتگوهای نمونه |
| --- | --- | --- |
| `sara` | سارا احمدی | کاربر اصلی با پیام‌های خوانده‌نشده |
| `ali` | علی رضایی | گفتگوی دونفره با سارا |
| `maryam` | مریم کریمی | عضو گروه «تیم پروژه» |
| `reza` | رضا محمدی | عضو گروه «تیم پروژه» |
| `negar` | نگار حسینی | گفتگوی دونفره با سارا |
| `amir` | امیر توکلی | هم‌سفر در گروه «هم‌سفرها» |

رمز عبور همهٔ حساب‌های نمونه: **`password123`** (با متغیر `SEED_PASSWORD` قابل تغییر است؛ `npm run seed -- --reset` پایگاه‌داده را پاک و دوباره پر می‌کند.)

> ⚠️ اگر پروژه را روی سرور عمومی منتشر می‌کنید، داده‌های نمونه را با `--reset` بعد از انتشار پاک کنید یا اصلاً `seed` را اجرا نکنید و از صفحهٔ ثبت‌نام حساب بسازید.

## ⚙️ پیکربندی

همهٔ تنظیمات از طریق متغیرهای محیطی (یا فایل `.env` در کنار `server.js`) خوانده می‌شوند. یک نمونه در [`.env.example`](.env.example) هست:

```bash
cp .env.example .env
```

| متغیر | پیش‌فرض | توضیح |
| --- | --- | --- |
| `PORT` | `3000` | پورت سرور HTTP و WebSocket |
| `HOST` | `0.0.0.0` | نشانی شنود سرور |
| `DB_PATH` | `./data/mamali.db` | مسیر فایل SQLite (پوشهٔ آن خودکار ساخته می‌شود) |
| `SESSION_TTL_DAYS` | `30` | مدت اعتبار نشست ورود، به روز |
| `COOKIE_SECURE` | `false` | اگر سایت را فقط با HTTPS ارائه می‌دهید `true` بگذارید تا کوکی نشست فقط روی HTTPS فرستاده شود |
| `TRUST_PROXY` | `false` | اگر پشت پروکسی معکوس مطمئن (nginx/Caddy) هستید `true` بگذارید تا IP واقعی کاربر برای محدودیت نرخ تشخیص داده شود |

## 🐳 اجرا با Docker

```bash
docker compose up -d --build
```

- برنامه روی پورت `3000` (قابل تغییر با `HOST_PORT`) بالا می‌آید و داده‌ها در volume نام‌دار `mamali-data` روی مسیر `/app/data/mamali.db` ذخیره می‌شوند.
- برای ساخت داده‌های نمونه داخل کانتینر:

  ```bash
  docker compose exec mamali npm run seed
  ```

- برای پشتیبان‌گیری کافی است فایل پایگاه‌داده را کپی کنید:

  ```bash
  docker compose cp mamali:/app/data/mamali.db ./mamali-backup-$(date +%F).db
  ```

- برای HTTPS، کانتینر را پشت یک پروکسی معکوس بگذارید و `COOKIE_SECURE=true` و `TRUST_PROXY=true` را تنظیم کنید (مثلاً در `.env` کنار `docker-compose.yml`).
- کانتینر با کاربر غیر‌root (`node`) اجرا می‌شود و `HEALTHCHECK` دارد.

## 🌐 استقرار روی سرور (بدون Docker)

روی یک VPS با Node.js 22.13+ (مثلاً نصب Node 24 از NodeSource) پروژه را کلون کنید، `npm ci --omit=dev` بزنید و آن را به‌صورت سرویس systemd اجرا کنید:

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

سپس یک پروکسی معکوس با HTTPS (مثلاً **Caddy** که گواهی را خودکار می‌گیرد) جلوی آن بگذارید:

```caddy
chat.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

یا با **nginx** (توجه کنید که برای WebSocket باید هدرهای `Upgrade` و `Connection` را عبور دهید):

```nginx
server {
    listen 443 ssl http2;
    server_name chat.example.com;

    # ssl_certificate ... (مثلاً با certbot)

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

> 💡 چون تماس صوتی/تصویری یا فایل سنگینی در کار نیست، یک پروسهٔ Node.js برای صدها کاربر هم‌زمان کافی است؛ ولی وضعیت آنلاین و محدودیت نرخ در حافظهٔ همان پروسه نگه داشته می‌شوند، پس برنامه برای اجرای چندنمونه‌ای (scale افقی) بدون Redis/صف پیام طراحی نشده است.

## 🧱 معماری و ساختار پروژه

```
mamali-messenger/
├── server.js              # نقطهٔ شروع: خواندن .env، اجرا روی PORT و خاموشی نرم
├── src/
│   ├── app.js             # برنامهٔ Express + WebSocket (REST API، رویدادها، امنیت، محدودیت نرخ)
│   ├── db.js              # schema و کوئری‌های SQLite (openDatabase / createStore)
│   └── auth.js            # هش scrypt، توکن نشست، توابع کوکی
├── public/                # فرانت‌اند استاتیک (بدون build)
│   ├── index.html         # ساختار صفحه (ورود + اپ)
│   ├── css/styles.css     # استایل‌ها، تم تاریک، واکنش‌گرایی
│   ├── js/
│   │   ├── ui.js          # ابزارهای مشترک: DOM builder، آیکون‌ها، آواتار، قالب‌بندی فارسی، modal، toast، API، تم
│   │   ├── app.js         # منطق اصلی: وضعیت، WebSocket، فهرست گفتگوها، پیام‌ها، ویرایش، تایپ، ایموجی
│   │   └── modals.js      # پنجره‌های «گفتگوی جدید» و «پروفایل من»
│   ├── fonts/             # فونت وزیرمتن (self-hosted)
│   ├── favicon.svg
│   └── manifest.webmanifest
├── scripts/seed.js        # ساخت داده‌های نمونه
├── test/api.test.js       # تست‌های یکپارچهٔ API و WebSocket با node:test
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── LICENSE (MIT)
```

### جریان داده

- مرورگر برای ورود/ثبت‌نام، فهرست گفتگوها، تاریخچهٔ پیام‌ها و پروفایل از **REST API** استفاده می‌کند
  (نشست با کوکی `mamali_sid`، `HttpOnly` + `SameSite=Lax`).
- ارسال/ویرایش/حذف پیام، تایپ، خوانده‌شدن و وضعیت آنلاین از طریق **WebSocket** در مسیر `/ws` انجام می‌شود
  (احراز هویت با همان کوکی و بررسی هم‌مبدأ بودن `Origin`).
- پایگاه‌داده SQLite با حالت WAL اجرا می‌شود و همهٔ نوشتن‌ها در تراکنش‌های کوتاه انجام می‌گیرند.

#### رویدادهای WebSocket

| از کلاینت → سرور | از سرور → کلاینت |
| --- | --- |
| `message:send` (`chatId`, `body`, `clientId`) | `hello` (کاربر + فهرست آنلاین‌ها) |
| `message:edit` (`chatId`, `messageId`, `body`) | `message:new` / `message:updated` |
| `message:delete` (`chatId`, `messageId`) | `typing` (`chatId`, `userId`, `isTyping`) |
| `typing` (`chatId`, `isTyping`) | `read` (`chatId`, `userId`, `messageId`) |
| `read` (`chatId`, `messageId`) | `presence` (`userId`, `online`, `lastSeenAt`) |
| `ping` | `chat:new` ، `user:updated` ، `error` ، `pong` |

#### مسیرهای REST

| متد و مسیر | کار |
| --- | --- |
| `POST /api/auth/register` · `login` · `logout` | ثبت‌نام، ورود، خروج |
| `GET /api/me` · `PATCH /api/me` | خواندن و ویرایش پروفایل |
| `GET /api/users?q=` | جستجوی کاربران (به‌جز خودتان) |
| `GET /api/chats` | فهرست گفتگوها با اعضا، آخرین پیام و تعداد خوانده‌نشده |
| `POST /api/chats/direct` · `POST /api/chats/group` | ساخت گفتگوی دونفره یا گروه |
| `GET /api/chats/:id/messages?before=&limit=` | تاریخچهٔ صفحه‌بندی‌شده (حداکثر ۱۰۰ پیام در هر صفحه) |

## 🧪 تست‌ها

```bash
npm test
```

تست‌ها با `node:test` و روی پایگاه‌دادهٔ درون‌حافظه‌ای (`:memory:`) اجرا می‌شوند و شامل این مواردند:
ثبت‌نام/ورود/خروج و مدیریت نشست، جستجوی کاربران و گفتگوی دونفره، تحویل لحظه‌ای پیام و شمارنده‌های
خوانده‌نشده، نشانگر تایپ، رسید خوانده‌شدن، صفحه‌بندی/ویرایش/حذف پیام، گروه‌ها و به‌روزرسانی زندهٔ پروفایل،
احراز هویت WebSocket و بررسی Origin، قطع اتصال پس از خروج، و محدودیت نرخ ارسال پیام.

## 🔐 امنیت

- رمز عبورها با **scrypt** و salt تصادفی هش می‌شوند (هرگز ذخیره یا برگردانده نمی‌شوند).
- توکن نشست تصادفی ۲۵۶ بیتی است و فقط هش SHA-256 آن در پایگاه‌داده ذخیره می‌شود.
- کوکی نشست `HttpOnly`، `SameSite=Lax` و در حالت HTTPS (`COOKIE_SECURE=true`) با پرچم `Secure` است.
- سربرگ‌های امنیتی شامل `Content-Security-Policy` سخت‌گیرانه (بدون اسکریپت خارجی/درون‌خطی)،
  `X-Frame-Options: DENY`، `X-Content-Type-Options: nosniff` و `Referrer-Policy` ارسال می‌شوند.
- ورودی‌ها اعتبارسنجی می‌شوند: نام کاربری `[a-z0-9_]{3,20}`، پیام حداکثر ۴۰۰۰ کاراکتر، محدودیت اندازهٔ بدنهٔ درخواست (۳۲KB) و پیام WebSocket (۱۶KB).
- محدودیت نرخ: حداکثر ۴۰ درخواست احراز هویت در ۱۰ دقیقه برای هر IP، و حداکثر ۲۵ پیام در ۱۰ ثانیه برای هر کاربر.
- فرانت‌اند داده‌های کاربران را فقط با `textContent` در DOM درج می‌کند (بدون `innerHTML` برای محتوای کاربر).
- حذف پیام «نرم» است تا شمارهٔ پیام‌ها و تیک‌های خوانده‌شدن به هم نریزد؛ متن پیام حذف‌شده از پاسخ API و WebSocket حذف می‌شود.
- **نکته برای استقرار:** برنامه خودش گواهی HTTPS نمی‌گیرد؛ برای محیط عمومی حتماً آن را پشت پروکسی معکوس با TLS بگذارید.

## 🤝 مشارکت

ایده، گزارش باگ و Pull Request پذیرفته می‌شود! لطفاً قبل از ارسال تغییرات، `npm test` را اجرا کنید و
سبک کدنویسی موجود (ESM، بدون وابستگی اضافه، متن‌های فارسی با پیام‌های خطای روشن) را حفظ کنید.

## 📄 مجوز

این پروژه تحت مجوز [MIT](LICENSE) منتشر شده است — آزادانه استفاده، تغییر و توزیع کنید.
