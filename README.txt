Raccoon Protocol 007 — Runtime 5.0.0-rc.1 / Unified R35
نسخهٔ آمادهٔ بازی‌آزمایی دونفره؛ کمپین اصلی ۱۵ مرحله‌ای + ماجرای مستقل مرکز نظارت.

شروع سریع روی یک رایانه (Node.js 22+):
  npm run start:persistent
  Main campaign: http://localhost:3000/
  Side adventure: http://localhost:3000/control-room.html

دو نفر از دو دستگاه:
- هر دو دستگاه باید به یک آدرس عمومی HTTPS برسند؛ اجرای localhost فقط روی همان رایانه در دسترس است.
- یک نفر اتاق می‌سازد و لینک دعوت را برای نفر دوم می‌فرستد.
- نفر دوم لینک را روی دستگاه/مرورگر خودش باز می‌کند.
- هر بازیکن سرنخ خصوصی خودش را می‌بیند؛ اشتراک مدرک فقط با انتخاب خود بازیکن انجام می‌شود.
- چت همیشه در دسترس است. تماس صوتی به HTTPS، اجازهٔ میکروفون و پشتیبانی WebRTC نیاز دارد؛ شبکه‌های محدود ممکن است به TURN نیاز داشته باشند.
- راهنما پنج پله دارد و نمایش راه‌حل کامل با تأیید جداگانه انجام می‌شود.
- زمان‌سنج اجباری یا جریمهٔ حدس اشتباه وجود ندارد.

ماندگاری:
- `npm run start:persistent` نشست‌ها را در `data/rooms.json` نگه می‌دارد.
- `docker compose up --build -d` سرور را با volume دائمی اجرا می‌کند؛ برای دسترسی عمومی آن را پشت reverse proxy با HTTPS قرار دهید.
- `DATA_FILE` می‌تواند مسیر فایل ذخیره‌سازی خصوصی را تعیین کند. فایل ذخیره شامل توکن‌های دسترسی اتاق است؛ آن را عمومی نکنید یا در ZIP قرار ندهید.

انتشار Cloudflare Workers + D1:
1. Node.js 22 و حساب Cloudflare لازم است.
2. در ریشه پروژه اجرا کنید: `npx wrangler login`
3. دیتابیس بسازید: `npx wrangler d1 create raccoon-protocol-007`
4. مقدار `database_id` برگشتی را به جای `REPLACE_WITH_YOUR_D1_DATABASE_ID` در `wrangler.toml` قرار دهید.
5. ساخت و migration: `npm run build` سپس `npx wrangler d1 migrations apply raccoon-protocol-007 --remote`
6. انتشار: `npx wrangler deploy` (یا `npm run deploy:worker`).
7. آدرس `*.workers.dev` خروجی را برای پارتنر بفرستید. در هر دو دستگاه از همان دامنه استفاده کنید.

آزمون‌ها:
  npm test
  npm run test:board
  npm run test:tandem
  npm run test:alternate
  npm run test:director
  npm run test:voice
  npm run test:hall-art
  npm run test:scene-play
  npm run test:story-journal
  npm run test:echo
  npm run test:film
  npm run test:tray
  npm run test:art-baseline
  npm run test:control-room
  npm run test:control-trace
  npm run test:control-room-ui-static
  npm run test:control-room-worker
  npm run test:live-server
  npm run test:release
  npm run build

دامنهٔ نسخه:
- کمپین اصلی ۱۵ قفل دونفره در ۸ محیط سینمایی دارد و ۶ پایان دارد.
- ماجرای مستقل «مرکز نظارت» یک مسیر server-backed جداگانه با دو زنجیرهٔ کشف دارد؛ نشست‌های آن با کمپین اصلی مخلوط نمی‌شوند.
- نسخهٔ نصب‌پذیر PWA است؛ پوسته و دارایی‌های ثابت می‌توانند cache شوند، اما API و وضعیت بازی هرگز آفلاین cache نمی‌شوند.
- همهٔ هشت پس‌زمینهٔ مصوب با SHA-256 محافظت شده‌اند؛ هیچ پس‌زمینهٔ جایگزین نشده است.

وضعیت کیفیت و محدودیت‌ها:
- تست‌های Node/API، Worker، ذخیره پس از restart و تست‌های مرورگر آفلاین در اندازه‌های مختلف اجرا می‌شوند.
- این بسته هنوز Release Candidate است، نه ادعای انتشار عمومی نهایی.
- بازی‌آزمایی انسانی با دو گوشی واقعی، دو شبکهٔ مستقل و کیفیت واقعی تماس صوتی هنوز لازم است.
- انتشار آنلاین نیازمند حساب/دسترسی میزبانی خود مالک است؛ هیچ سایت زنده در این بسته به‌صورت خودکار تغییر نمی‌کند.
- فقط پوشهٔ `public/` از سرور بازی برای بازیکن سرو می‌شود. سورس مخزن عمومی حاوی جزئیات و پاسخ معماهاست.
