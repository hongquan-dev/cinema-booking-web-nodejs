/**
 * Giả lập SePay báo "đã nhận tiền" cho một đơn đang chờ thanh toán, để thử trên máy local mà không cần chuyển khoản
 * thật và không cần URL công khai. Gửi đúng định dạng và chữ ký HMAC-SHA256 của webhook SePay.
 *
 *   node scripts/sepay-test-webhook.mjs <nội dung chuyển khoản> <số tiền>
 *   node scripts/sepay-test-webhook.mjs VE261214ABCDEFGH1234 150000
 *
 * Tùy chọn: --id=<số> (gửi lại cùng một id để thử webhook trùng), --url=<địa chỉ backend>.
 * Đọc SEPAY_WEBHOOK_SECRET và SEPAY_ACCOUNT_NUMBER từ .env ở gốc repo. Chỉ gửi tới localhost.
 */
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const env = {};
try {
  for (const line of readFileSync(new URL('../.env', import.meta.url), 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line);
    if (m) env[m[1]] = m[2].trim();
  }
} catch {
  fail('Không đọc được file .env ở gốc repo');
}

const args = process.argv.slice(2);
const option = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const [content, amountText] = args.filter((a) => !a.startsWith('--'));
const amount = Number(amountText);
if (!content || !Number.isInteger(amount)) fail('Cách dùng: node scripts/sepay-test-webhook.mjs <nội dung CK> <số tiền>');
if (!env.SEPAY_WEBHOOK_SECRET || !env.SEPAY_ACCOUNT_NUMBER) {
  fail('Thiếu SEPAY_WEBHOOK_SECRET hoặc SEPAY_ACCOUNT_NUMBER trong .env');
}

const base = new URL(option('url', env.APP_URL || 'http://localhost:8080'));
if (!['localhost', '127.0.0.1'].includes(base.hostname)) fail('Script này chỉ dùng cho localhost');

const now = new Date();
const vietnamTime = new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');
const body = JSON.stringify({
  id: Number(option('id', now.getTime())),
  gateway: 'MBBank',
  transactionDate: vietnamTime,
  accountNumber: env.SEPAY_ACCOUNT_NUMBER,
  subAccount: null,
  code: null,
  content: `${content} GIA LAP CHUYEN KHOAN`,
  transferType: 'in',
  description: 'Giao dich gia lap',
  transferAmount: amount,
  accumulated: 0,
  referenceCode: `TEST${now.getTime()}`,
});
const timestamp = String(Math.floor(now.getTime() / 1000));
const signature = createHmac('sha256', env.SEPAY_WEBHOOK_SECRET).update(`${timestamp}.${body}`).digest('hex');

const res = await fetch(new URL('/api/payment/sepay-webhook', base), {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-SePay-Timestamp': timestamp,
    'X-SePay-Signature': `sha256=${signature}`,
  },
  body,
});
console.log(`HTTP ${res.status}`, await res.text());
process.exitCode = res.ok ? 0 : 1;
