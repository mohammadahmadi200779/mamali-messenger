import { createApp } from './src/app.js';

// Load variables from .env when present (real environment variables take priority).
try {
  process.loadEnvFile?.();
} catch {
  /* no .env file — fall back to defaults */
}

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '0.0.0.0';

const instance = createApp();
const { server } = instance;

server.listen(port, host, () => {
  console.log(`\n  مملی مسنجر — پیام‌رسان متن‌باز`);
  console.log(`  ➜  http://localhost:${port}\n`);
});

let closing = false;
async function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log(`\n${signal} دریافت شد؛ در حال بستن سرور…`);
  await instance.close();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
