const GUIDE_LIMIT = 5;
const guideDigits = value => String(value).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[digit]);
const guideList = items => items.join('، ');
const guideMark = value => value === '1' ? 'روشن' : 'خاموش';

const guideMethods = {
  dial: [
    'سرنخ این قفل چهار رقم داره. از همدستت بخواه اون‌ها رو به همون ترتیب بخونه.',
    'عدد روی قفل رو به هر رقمِ گزارش جداگانه اضافه کن. اگه از ۹ گذشتی، شمارش رو از صفر ادامه بده.'
  ],
  glyph: [
    'دنبال شکل‌ها بگرد. جای شکل‌ها روی قفل با جای اون‌ها در گزارش فرق داره.',
    'از همدستت بخواه شکل‌ها رو یکی‌یکی بخونه. هر شکل رو پیدا کن و قبل از رفتن سراغ شکل بعدی لمسش کن.'
  ],
  route: [
    'نقطهٔ روشن مبدأته. مسیر رو با خوندن جهت‌ها از همدستت بگیر.',
    'از نقطهٔ روشن فقط به خانهٔ کناری برو. جهت بعدی رو از جایی حساب کن که الان ایستادی.'
  ],
  order: [
    'همهٔ روابط گزارش به یه صف واحد اشاره می‌کنن. اول دنبال یه جایگاه قطعی بگرد.',
    'اگر گزارشت «دقیقاً قبل از» داره، دو کارت رو کنار هم بذار. اگر «اول» یا «آخر» داره، اون جای ثابت رو پر کن و بعد سراغ کارت‌های وسط برو.'
  ],
  wires: [
    'گزارش همدستت اسم رنگ‌ها رو داره. اسم روی هر ترمینال هم نوشته شده.',
    'رنگ‌ها رو به همون ترتیبی که همدستت می‌خونه لمس کن. نوار انتخاب‌ها ترتیب ثبت‌شده رو نشون می‌ده.'
  ],
  weights: [
    'عدد لازم رو از همدستت بگیر و به جرم نوشته‌شده زیر هر وزنه نگاه کن.',
    'یکی از وزنه‌ها رو از عدد لازم کم کن. اگر وزنهٔ دیگه‌ای با مقدار باقی‌مونده هست، اون دوتا رو انتخاب کن.'
  ],
  cipher: [
    'سرنخ همدستت گروه‌هایی داره که هر کدوم به یک حرف تبدیل می‌شن.',
    'گروه اول رو در ستون نشانه‌ها پیدا کن و حرف لاتین کنارش رو بنویس. همین کار رو با گروه‌های بعدی تکرار کن.'
  ],
  rings: [
    'نشونهٔ هدف هر حلقه جداست. از همدستت ترتیب بیرون به داخل رو بپرس.',
    'یه حلقه رو بچرخون تا نشونهٔ مربوط به همون حلقه زیر علامت بالای پنل بیاد. بعد سراغ حلقهٔ بعدی برو.'
  ],
  lights: [
    'از همدستت بپرس چه نشونه‌هایی باید روشن باشن.',
    'همون چراغ‌ها رو روشن کن. می‌تونی چراغ اضافه رو با لمس دوباره خاموش کنی.'
  ],
  logic: [
    'هر گزارش یکی از ویژگی‌های پروندهٔ درست رو می‌گه. به دو گزارش همدستت گوش کن.',
    'با یکی از ویژگی‌ها گزینه‌ها رو محدود کن. بعد فقط گزینه‌ای رو نگه دار که ویژگی دوم رو هم داره.'
  ],
  matrix: [
    'از همدستت شکل نهایی رو ردیف‌به‌ردیف بگیر. چراغ‌های فعلی رو با اون تصویر مقایسه کن.',
    'هر لمس خود خانه و همسایه‌های مستقیمش رو عوض می‌کنه. دوبار لمسِ یک خانه اثر هم رو خنثی می‌کنه.'
  ],
  frequency: [
    'هر کانال یک عدد ثابت داره. عدد گزارشِ همون کانال رو جدا از همدستت بپرس.',
    'عدد ثابتِ روی کانال رو از عدد گزارش کم کن. نتیجه رو بر ۲ تقسیم کن تا درجهٔ همون کانال به دست بیاد.'
  ],
  grid: [
    'دکمه‌ها رو از روی عدد روی خودشون بشناس. موقعیت روی صفحه مهم نیست.',
    'عددهای گزارش رو به ترتیب بخون و دکمهٔ هر عدد رو جدا پیدا کن. نوار بالا انتخاب‌های ثبت‌شده رو نشون می‌ده.'
  ],
  mirrors: [
    'به جهت خط روی هر آینه نگاه کن. همدستت الگوی چهار آینه رو داره.',
    'آینه‌ها رو با شمارهٔ زیرشون تطبیق بده. بعد از چیدن چهار جهت، یک بار شماره و خط مورب هر آینه رو با گزارش همدستت چک کن.'
  ]
};

function guideParts(puzzle) {
  const values = puzzle.answer.includes('|') ? puzzle.answer.split('|') : [...puzzle.answer];
  if (puzzle.kind === 'route' || puzzle.kind === 'grid') return values.map(value => guideDigits(Number(value) + 1));
  if (puzzle.kind === 'weights') return values.map(value => puzzle.options.find(option => String(option.id) === value).label);
  if (puzzle.kind === 'mirrors') return values.map(value => value === '1' ? '╱' : '╲');
  if (puzzle.kind === 'matrix') return values.map(guideMark);
  return values.map(guideDigits);
}

function guideMatrixMoves(puzzle) {
  const target = puzzle.answer;
  for (let mask = 0; mask < 512; mask++) {
    const lights = puzzle.start.slice();
    const moves = [];
    for (let cell = 0; cell < 9; cell++) {
      if (!(mask & (1 << cell))) continue;
      moves.push(guideDigits(cell + 1));
      for (let index = 0; index < 9; index++) {
        const distance = Math.abs(Math.floor(cell / 3) - Math.floor(index / 3)) + Math.abs(cell % 3 - index % 3);
        if (distance <= 1) lights[index] ^= 1;
      }
    }
    if (lights.join('') === target) return moves;
  }
  return [];
}

function guideClose(puzzle, parts) {
  const first = parts[0];
  const two = guideList(parts.slice(0, 2));
  switch (puzzle.kind) {
    case 'dial': return ['رقم اول قفل «' + first + '» می‌شه. برای سه رقم دیگه همون محاسبه رو تکرار کن.', 'دو رقم اول، از چپ به راست، «' + two + '» هستن. دو رقم آخر رو با گزارش همدستت دربیار.'];
    case 'route': return ['اول به خانهٔ «' + first + '» برو. شمارهٔ خانه‌ها رو از بالا و چپ به راست بشمار.', 'دو توقف اول به ترتیب خانه‌های «' + two + '» هستن. از خانهٔ دوم مسیر گزارش رو ادامه بده.'];
    case 'weights': return ['یکی از وزنه‌های درست «' + first + '»ـه. جرمش رو بخون.', 'جرم «' + first + '» رو از عدد گزارش کم کن. از میان وزنه‌های باقی‌مونده دنبال همون مقدار بگرد.'];
    case 'logic': {
      const match = puzzle.options.find(option => String(option.id) === puzzle.answer);
      return ['دستهٔ درست پرونده‌ها «' + match.animal + '»ـه.', 'فقط پرونده‌های «' + match.animal + '» رو نگه دار. حالا از همدستت بخواه فقط نام وسیلهٔ گزارش دوم رو دوباره بخونه.'];
    }
    case 'matrix': return ['در الگوی نهایی، خانهٔ ۱ باید ' + first + ' باشه. خانهٔ ۱ بالا و سمت چپه.', 'ردیف بالای الگوی نهایی از چپ به راست اینه: ' + guideList(parts.slice(0,3)) + '. دو ردیف دیگه رو با گزارش همدستت چک کن.'];
    case 'mirrors': return ['جهت آینهٔ ۱ باید «' + first + '» باشه.', 'جهت‌های آینهٔ ۱ و ۲ به ترتیب «' + two + '» هستن. دو آینهٔ دیگه رو از روی گزارش تنظیم کن.'];
    case 'frequency': return ['درجهٔ کانال اول «' + first + '» می‌شه.', 'کانال اول و دوم به ترتیب «' + two + '» هستن. درجهٔ کانال سوم رو با فرمول پیدا کن.'];
    default: {
      const firstText = puzzle.kind === 'rings' ? 'نشونهٔ حلقهٔ بیرونی' : puzzle.kind === 'cipher' ? 'حرف اول' : 'اولین انتخاب';
      return [firstText + ' «' + first + '»ـه.', 'دو جای اول به ترتیب «' + two + '» هستن. بقیه رو با گزارش همدستت کامل کن.'];
    }
  }
}

function guideSolution(puzzle, parts) {
  switch (puzzle.kind) {
    case 'logic': {
      const match = puzzle.options.find(option => String(option.id) === puzzle.answer);
      return 'پروندهٔ «' + match.animal + ' + ' + match.item + '» رو انتخاب کن.';
    }
    case 'matrix': {
      const moves = guideMatrixMoves(puzzle);
      if (!moves.length) return 'روی «پاک کردن» بزن و الگوی شروع رو ثبت کن.';
      return 'اول روی «پاک کردن» بزن. بعد هر کدوم از این خانه‌ها رو فقط یک بار لمس کن: ' + guideList(moves) + '.';
    }
    case 'route': return 'از خانهٔ روشن شروع کن و بعد این خانه‌ها رو به ترتیب لمس کن: ' + guideList(parts) + '.';
    case 'rings': return 'حلقهٔ بیرونی، میانی و داخلی رو به ترتیب روی این نشونه‌ها بذار: ' + guideList(parts) + '.';
    case 'frequency': return 'کانال‌های ۱، ۲ و ۳ رو به ترتیب روی این درجه‌ها بذار: ' + guideList(parts) + '.';
    case 'mirrors': return 'آینه‌های شمارهٔ ۱ تا ۴ باید به ترتیب این جهت‌ها رو داشته باشن: ' + guideList(parts) + '.';
    case 'dial': return 'رقم‌ها رو از چپ به راست به این ترتیب وارد کن: ' + guideList(parts) + '.';
    case 'cipher': return 'این حروف لاتین رو بدون فاصله وارد کن: ' + puzzle.answer + '.';
    default: return 'این انتخاب‌ها رو ثبت کن: ' + guideList(parts) + '.';
  }
}

function unlockedGuide(puzzle, level) {
  if (level < 1) return [];
  const method = guideMethods[puzzle.kind] ?? ['گزارش همدستت رو با پنل مقایسه کن.', puzzle.hint];
  const entries = method.slice(0, Math.min(2, level));
  if (level < 3) return entries;
  const parts = guideParts(puzzle);
  entries.push(...guideClose(puzzle, parts).slice(0, Math.min(2, level - 2)));
  if (level === GUIDE_LIMIT) entries.push(guideSolution(puzzle, parts));
  return entries;
}

module.exports = { GUIDE_LIMIT, unlockedGuide };
