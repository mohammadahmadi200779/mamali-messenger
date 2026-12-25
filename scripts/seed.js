/**
 * Seeds the database with demo users, chats, groups and messages.
 * Usage: npm run seed
 * All demo accounts share the password below (override with SEED_PASSWORD).
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase, createStore } from '../src/db.js';
import { hashPassword } from '../src/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'mamali.db');
const PASSWORD = process.env.SEED_PASSWORD || 'password123';
const now = Date.now();
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

if (process.argv.includes('--reset')) {
  const fs = await import('node:fs');
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.rmSync(dbPath + suffix, { force: true });
    } catch {
      /* ignore */
    }
  }
}

const db = openDatabase(dbPath);
const store = createStore(db);

if (store.getUserByUsername('sara')) {
  console.log('داده‌های نمونه از قبل وجود دارند. برای ساخت دوباره: npm run seed -- --reset');
  process.exit(0);
}

const passwordHash = await hashPassword(PASSWORD);

const people = [
  { username: 'sara', displayName: 'سارا احمدی', bio: 'طراح رابط کاربری و عاشق نرم‌افزار آزاد ✨', activity: 2 * MIN },
  { username: 'ali', displayName: 'علی رضایی', bio: 'توسعه‌دهنده بک‌اند', activity: 18 * MIN },
  { username: 'maryam', displayName: 'مریم کریمی', bio: 'مدیر پروژه', activity: 12 * MIN },
  { username: 'reza', displayName: 'رضا محمدی', bio: 'تحلیلگر داده', activity: 3 * HOUR },
  { username: 'negar', displayName: 'نگار حسینی', bio: 'دانشجوی مهندسی کامپیوتر', activity: 5 * HOUR },
  { username: 'amir', displayName: 'امیر توکلی', bio: 'برنامه‌نویس فرانت‌اند', activity: 1 * DAY },
];

const ids = {};
for (const p of people) {
  const user = store.createUser({
    username: p.username,
    displayName: p.displayName,
    passwordHash,
    createdAt: now - 20 * DAY,
  });
  ids[p.username] = user.id;
  store.updateUser(user.id, { bio: p.bio });
  store.setLastSeen(user.id, now - p.activity);
}

// All demo accounts share the same recovery answers (shown in README for testing):
// تاریخ تولد: 1370/01/01 — نام پدر: احمد — شهر تولد: تهران
const demoAnswers = { birth_date: '1370/01/01', father_name: 'احمد', birth_city: 'تهران' };
const storedAnswers = [];
for (const [id, answer] of Object.entries(demoAnswers)) {
  storedAnswers.push({ id, hash: await hashPassword(answer) });
}
for (const p of people) {
  store.updateSecurityQuestions(ids[p.username], JSON.stringify(storedAnswers));
}

const setLastRead = db.prepare(
  'UPDATE chat_members SET last_read_message_id = ? WHERE chat_id = ? AND user_id = ?'
);

/**
 * Create a chat and its messages.
 * `messages` items: [authorUsername, body, ageMsBeforeNow]
 * `readUpTo`: username -> array index (in messages) they have read up to (inclusive).
 */
function seedChat({ type, title = null, dmKey = null, createdBy, memberUsernames, messages, readUpTo = {} }) {
  let chat;
  if (type === 'direct') {
    chat = store.createDirectChat({
      dmKey,
      createdBy: ids[createdBy],
      createdAt: now - messages[0][2],
      memberIds: memberUsernames.map((u) => ids[u]),
    }).chat;
  } else {
    chat = store.createGroupChat({
      title,
      createdBy: ids[createdBy],
      createdAt: now - messages[0][2] - 5 * MIN,
      memberIds: memberUsernames.map((u) => ids[u]),
    });
  }
  const messageIds = messages.map(([author, body, age]) =>
    store.createMessage({
      chatId: chat.id,
      senderId: ids[author],
      body,
      createdAt: now - age,
    }).id
  );
  for (const uname of memberUsernames) {
    const idx = readUpTo[uname];
    const lastId = idx === undefined ? messageIds[messageIds.length - 1] : messageIds[idx];
    setLastRead.run(lastId ?? 0, chat.id, ids[uname]);
    if (idx === undefined) {
      // Everyone is considered to have read up to their own last message at least.
    }
  }
  return chat;
}

// 1) سارا و علی — یک پیام خوانده‌نشده برای سارا
seedChat({
  type: 'direct',
  dmKey: [ids.ali, ids.sara].sort((a, b) => a - b).join(':'),
  createdBy: 'ali',
  memberUsernames: ['sara', 'ali'],
  messages: [
    ['ali', 'سلام سارا! طرح اولیه صفحه دوره‌ها رو آماده کردم، یه نگاه بنداز 🎨', 3 * HOUR],
    ['sara', 'سلام علی جان، عالیه! الان می‌بینم 👀', 3 * HOUR - 5 * MIN],
    ['sara', 'راستی رنگ دکمه‌ها رو می‌تونی یه کم تیره‌تر کنی که کنتراست بهتر بشه؟', 3 * HOUR - 8 * MIN],
    ['ali', 'حتماً، الان اصلاحش می‌کنم و می‌فرستم.', 2 * HOUR + 40 * MIN],
    ['ali', 'نسخه نهایی آماده شد ✅ نظرت چیه؟', 25 * MIN],
  ],
  readUpTo: { sara: 3 },
});

// 2) سارا و مریم — همه خوانده شده
seedChat({
  type: 'direct',
  dmKey: [ids.maryam, ids.sara].sort((a, b) => a - b).join(':'),
  createdBy: 'sara',
  memberUsernames: ['sara', 'maryam'],
  messages: [
    ['sara', 'مریم جان، فایل تمرین‌های جلسه قبل رو داری؟', 90 * MIN],
    ['maryam', 'سلام! آره الان برات می‌فرستم 📎', 80 * MIN],
    ['maryam', 'فرستادم، اگه سوالی بود بگو.', 78 * MIN],
    ['sara', 'مرسی عزیزم، لطف کردی 🌷', 75 * MIN],
  ],
});

// 3) گروه تیم پروژه — دو پیام خوانده‌نشده برای سارا
seedChat({
  type: 'group',
  title: 'تیم پروژه',
  createdBy: 'sara',
  memberUsernames: ['sara', 'ali', 'maryam', 'reza'],
  messages: [
    ['sara', 'سلام تیم! نسخه اولیه صفحه اصلی رو آماده کردم. لطفاً بازبینی کنید 🙏', 5 * HOUR],
    ['reza', 'دستت درد نکنه سارا، خیلی خوب شده 👏', 4 * HOUR + 50 * MIN],
    ['maryam', 'فقط یه نکته: فونت تیترها یه کم بزرگ‌تر بشه بهتره.', 4 * HOUR + 30 * MIN],
    ['ali', 'موافقم، الان اصلاحش می‌کنم.', 4 * HOUR + 10 * MIN],
    ['maryam', 'آخرین تغییرات رو هم اعمال کردم؛ فردا ساعت ۱۰ جلسه بذاریم؟', 15 * MIN],
    ['maryam', 'لطفاً همه تأیید کنید تا تسک رو ببندم ✅', 14 * MIN],
  ],
  readUpTo: { sara: 3, reza: 3 },
});

// 4) سارا و نگار — دیروز
seedChat({
  type: 'direct',
  dmKey: [ids.negar, ids.sara].sort((a, b) => a - b).join(':'),
  createdBy: 'negar',
  memberUsernames: ['sara', 'negar'],
  messages: [
    ['negar', 'سلام سارا! کلاس بعدی از کجا شروع می‌شه؟', DAY + 3 * HOUR],
    ['sara', 'سلام نگار جان! از فصل سوم، بخش توابع.', DAY + 2 * HOUR + 50 * MIN],
    ['negar', 'ممنونم 🌹', DAY + 2 * HOUR + 45 * MIN],
  ],
});

// 5) سارا و امیر — امروز صبح
seedChat({
  type: 'direct',
  dmKey: [ids.amir, ids.sara].sort((a, b) => a - b).join(':'),
  createdBy: 'sara',
  memberUsernames: ['sara', 'amir'],
  messages: [
    ['sara', 'سلام امیر، تمرین سری قبل رو حل کردی؟', 6 * HOUR],
    ['amir', 'سلام! آره، فقط سوال ۴ رو نتونستم.', 5 * HOUR + 55 * MIN],
    ['sara', 'اون رو سر کلاس با هم حل می‌کنیم 👍', 5 * HOUR + 50 * MIN],
  ],
});

// 6) گروه هم‌سفرها — دو روز پیش
seedChat({
  type: 'group',
  title: 'هم‌سفرها',
  createdBy: 'negar',
  memberUsernames: ['sara', 'negar', 'amir'],
  messages: [
    ['negar', 'بچه‌ها بلیط‌ها رو گرفتین؟', 2 * DAY + 5 * HOUR],
    ['amir', 'آره، من گرفتم. ساعت ۸ حرکت می‌کنیم 🚌', 2 * DAY + 4 * HOUR + 50 * MIN],
    ['sara', 'عالیه! پس فردا صبح می‌بینمتون.', 2 * DAY + 4 * HOUR],
  ],
});

// 7) علی و رضا
seedChat({
  type: 'direct',
  dmKey: [ids.ali, ids.reza].sort((a, b) => a - b).join(':'),
  createdBy: 'ali',
  memberUsernames: ['ali', 'reza'],
  messages: [
    ['ali', 'رضا جان، گزارش رو آماده کردی؟', 2 * HOUR],
    ['reza', 'دارم تمومش می‌کنم، تا یک ساعت دیگه می‌فرستم.', 110 * MIN],
    ['reza', 'فرستادم ✅', 60 * MIN],
  ],
});

// 8) کانال نمونه «اخبار مملی»
const channel = store.createChannel({
  title: 'اخبار مملی',
  description: 'اطلاعیه‌ها و تازه‌های مملی مسنجر',
  createdBy: ids.sara,
  createdAt: now - 3 * DAY,
});
for (const uname of ['ali', 'maryam', 'reza', 'negar']) {
  store.addMember(channel.id, ids[uname], now - 2 * DAY, 'member');
}
const channelMessages = [
  ['sara', 'به کانال رسمی مملی مسنجر خوش آمدید! 📣', 3 * DAY - 20 * MIN],
  ['sara', 'تماس صوتی و تصویری، کانال‌ها، ورود دو مرحله‌ای و نصب روی گوشی اضافه شدند.', 3 * DAY - 10 * MIN],
];
for (const [author, body, age] of channelMessages) {
  store.createMessage({ chatId: channel.id, senderId: ids[author], body, createdAt: now - age });
}
setLastRead.run(0, channel.id, ids.sara);

console.log('✔ داده‌های نمونه با موفقیت ساخته شدند.');
console.log('  کاربران نمونه: ' + people.map((p) => p.username).join('، '));
console.log(`  رمز عبور همه: ${PASSWORD}`);
db.close();
