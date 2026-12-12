'use strict';

// Server-authoritative state for the private two-player Control Room vertical slice.
// Hidden target values and unshared clues are never returned by controlRoomView().
const OBJECTS = Object.freeze({
  monitors: { name: 'نمایشگرها', reaction: 'نور آبی نمایشگرها انگار چیزی رو از پشت شیشه یادآوری می‌کنه.' },
  lamp: { name: 'چراغ مطالعه', reaction: 'چراغ سبز هنوز از اون چراغ‌هاییه که انگار راز خودش رو داره.' },
  books: { name: 'کتاب‌های روی میز', reaction: 'لای کتاب‌ها فقط بوی کاغذ کهنه و چوب مونده.' },
  documents: { name: 'برگه‌های روی میز', reaction: 'یکی از برگه‌ها انگار دقیقاً منتظر بود پیداش کنی.' },
  box: { name: 'جعبه فلزی', reaction: 'جعبه یه قفل ریز داره. فعلاً بهتره بهش زور نیاریم.' },
  globe: { name: 'کره جغرافیا', reaction: 'کره جغرافیا با یه چرخش کوتاه صدای فلز نرمی می‌ده.' },
  shelves: { name: 'قفسه پرونده‌ها', reaction: 'رد چند پرونده جابه‌جا شده روی گردوغبار مونده.' },
  drawers: { name: 'کشوی میز', reaction: 'کشو تکون می‌خوره، اما یه چیزی از داخل نگهش داشته.' }
});

const CLUE_HINTS = Object.freeze([
  [
    'به‌جای حدس زدن هر نشانگر، به مجموع دو عدد فکر کن.',
    'یادداشت تو درباره جمع دو نشانگره؛ رابطه‌ی همدستت بخش دیگه‌ی ماجراست.',
    'وقتی مجموع رو با فاصله‌ی دو نشانگر ترکیب کنی، فقط یک جفت عدد باقی می‌مونه.'
  ],
  [
    'فقط فاصله‌ی دو نشانگر مهم نیست؛ جهت اختلاف هم مهمه.',
    'نشانگر سمت راست باید دقیقاً یک خانه جلوتر از نشانگر سمت چپ باشه.',
    'این رابطه رو با عدد مجموعی که همدستت دیده ترکیب کن.'
  ]
]);

const faNumber = value => String(value).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);

// A second, environment-driven discovery: each role holds a different representation.
const TRACE_OBJECTS = ['lamp', 'books', 'globe', 'shelves'];
const TRACE_SYMBOLS = ['☾', '◇', '✦', '◎'];
function traceNew(seed) {
  // Deterministic permutation; no solution is sent to the browser.
  const value = Math.abs(Number.isInteger(seed) ? seed : 0);
  function permute(items, n) { const pool = [...items], out = []; while (pool.length) { const i = n % pool.length; n = Math.floor(n / pool.length); out.push(pool.splice(i, 1)[0]); } return out; }
  return { order: permute(TRACE_OBJECTS, value % 24), symbols: permute(TRACE_SYMBOLS, Math.floor(value / 24) % 24), read: [false, false], shared: [false, false], steps: [], hints: [0, 0], errors: 0, done: false };
}
function traceClue(t, role) {
  return role === 0 ? t.symbols.join('  ·  ') : TRACE_OBJECTS.map(id => `${t.symbols[t.order.indexOf(id)]} = ${OBJECTS[id].name}`).join(' / ');
}
// Do not mutate during a read; legacy saves acquire this state on their first trace action.
function traceState(s) { return s.trace || traceNew(s.targetLeft); }
function traceView(s, role) {
  const t = traceState(s);
  return { available: s.unlocked, read: t.read[role], partnerRead: t.read[1-role], clue: t.read[role] ? traceClue(t, role) : null,
    shared: t.shared[role], partnerClue: t.shared[1-role] ? traceClue(t, 1-role) : null,
    progress: t.steps.length, turn: t.steps.length % 2, done: t.done, errors: t.errors, hintLevel: t.hints[role],
    hint: t.hints[role] ? ['به جزئیات دو مدرک توجه کنین؛ هر کدوم یه بخش از تصویر رو دارین.', 'ترتیب نشانه‌ها رو با نام اشیا تطبیق بدین و نوبتی عمل کنین.', `در نوبت ${t.steps.length + 1}، فقط شیء متناظر با نشانه همان جایگاه را انتخاب کنین.`][t.hints[role]-1] : null,
    reward: t.done ? 'راکون برگه را برمی‌گرداند: پشت آن یک یادداشت دست‌نویس از نگهبان قبلی جا مانده. «هیچ‌کس همه چیز را به تنهایی نمی‌بیند.» او با جدیت ساختگی می‌گوید: این بخش در گزارش رسمی ثبت نمی‌شه... مگر اینکه بخواین!' : null };
}

function controlRoomNew(leftTarget = 3, traceSeed = leftTarget) {
  const left = Math.max(1, Math.min(4, Number.isInteger(leftTarget) ? leftTarget : 3));
  return {
    schema: 1,
    trace: traceNew(traceSeed),
    targetLeft: left,
    targetRight: left + 1,
    targetSum: left * 2 + 1,
    dials: [0, 0],
    clues: [null, null],
    clueShared: [false, false],
    inspected: [[], []],
    confirmed: [false, false],
    attempts: 0,
    hints: [0, 0],
    notes: ['', ''],
    markers: [],
    chat: [],
    lampOn: false,
    monitorsOn: false,
    globeRotation: 0,
    boxOpen: false,
    drawerProgress: 0,
    unlocked: false,
    completedAt: null,
    reaction: { role: null, text: 'شیش... این اتاق یه چیزی رو قایم کرده. موهیهیهی.', kind: 'curious', at: Date.now() }
  };
}

function controlRoomView(room, role, now = Date.now()) {
  const s = room?.controlRoom;
  if (!s || !room.players?.[role]) return null;
  const partner = room.players[1 - role];
  const clue = s.clues[role] ?? null;
  const partnerClue = s.clueShared[1 - role] ? s.clues[1 - role] : null;
  return {
    schema: 1,
    code: room.code,
    role,
    name: room.players[role].name,
    partnerName: partner?.name ?? null,
    partnerOnline: !!partner && now - partner.last < 14000,
    seq: room.seq,
    objects: Object.keys(OBJECTS).map(id => ({
      id,
      name: OBJECTS[id].name,
      inspectedByMe: s.inspected[role].includes(id),
      inspectedByPartner: s.inspected[1 - role].includes(id),
      markedByMe: s.markers.some(m => m.id === id && m.role === role),
      markedByPartner: s.markers.some(m => m.id === id && m.role === 1 - role)
    })),
    clue,
    myClueFound: !!clue,
    partnerClueFound: !!s.clues[1 - role],
    clueShared: s.clueShared[role],
    partnerClue,
    notes: s.notes[role],
    markers: s.markers.map(m => ({ id: m.id, role: m.role })),
    chat: s.chat.slice(-40),
    dials: [...s.dials],
    myDial: s.dials[role],
    myDialName: role === 0 ? 'نشانگر چپ' : 'نشانگر راست',
    confirmed: s.confirmed[role],
    partnerConfirmed: s.confirmed[1 - role],
    attempts: s.attempts,
    hintLevel: s.hints[role],
    hint: s.hints[role] ? CLUE_HINTS[role][s.hints[role] - 1] : null,
    lampOn: s.lampOn,
    monitorsOn: s.monitorsOn,
    globeRotation: s.globeRotation,
    boxOpen: s.boxOpen,
    drawerProgress: s.drawerProgress,
    unlocked: s.unlocked,
    completedAt: s.completedAt,
    trace: traceView(s, role),
    reward: s.unlocked ? 'داخل محفظه، یک نشان کوچک نقره‌ای با رد پنجه و یک کارت کوتاه پیدا می‌کنی: «این‌جا فقط با دو نگاه باز شد.»' : null,
    reaction: s.reaction,
    players: room.players.map((p, index) => p ? {
      role: index,
      name: p.name,
      online: now - p.last < 14000,
      ready: s.confirmed[index]
    } : null),
    voice: room.voice ? { id: room.voice.id, caller: room.voice.caller, joined: room.voice.joined, epoch: room.voice.epoch ?? 0 } : null
  };
}

function setReaction(s, role, text, kind = 'curious') {
  s.reaction = { role, text, kind, at: Date.now() };
}

function controlRoomMutate(room, role, action, payload, result, nextTarget = 3, nextTraceSeed = nextTarget) {
  const s = room.controlRoom;
  if (!s) return { status: 409, body: { error: 'این اتاق برای نمونه مرکز نظارت ساخته نشده؛ یک اتاق تازه بساز.' } };
  const partnerRequired = new Set(['slice-set', 'slice-confirm', 'slice-share', 'slice-mark', 'slice-chat']);
  if (partnerRequired.has(action) && !room.players[1]) return { status: 409, body: { error: 'برای ادامه، اول همدستت وارد اتاق بشه.' } };
  if (action === 'slice-inspect') {
    const id = typeof payload.object === 'string' ? payload.object : '';
    if (!Object.hasOwn(OBJECTS, id)) return { status: 400, body: { error: 'این شیء در اتاق وجود نداره.' } };
    if (!s.inspected[role].includes(id)) s.inspected[role].push(id);
    if (role === 0 && id === 'documents' && !s.clues[0]) {
      s.clues[0] = `مجموع دو نشانگر باید ${faNumber(s.targetSum)} باشد.`;
      setReaction(s, role, 'اوه! یه برگه پیدا شد. این یکی رو با دقت بخون؛ شاید به دردتون بخوره.', 'whisper');
      result.clueFound = true;
    } else if (role === 1 && id === 'monitors' && !s.clues[1]) {
      s.clues[1] = 'نشانگر سمت راست دقیقاً یک واحد بیشتر از نشانگر سمت چپ باشد.';
      setReaction(s, role, 'موهیهیهی... صفحه بالاخره یه چیزی گفت. اینو یادت نگه دار.', 'whisper');
      result.clueFound = true;
    } else {
      setReaction(s, role, OBJECTS[id].reaction, id === 'books' ? 'playful' : 'curious');
    }
    result.inspected = id;
    return null;
  }

  if (action === 'slice-toggle') {
    const id = payload.object;
    if (id === 'lamp') {
      s.lampOn = !s.lampOn;
      setReaction(s, role, s.lampOn ? 'چراغ رو روشن کردی. حالا اتاق یه ذره کمتر اخموئه.' : 'چراغ خاموش شد. من که چیزی ندیدم.', 'playful');
    } else if (id === 'monitors') {
      s.monitorsOn = !s.monitorsOn;
      setReaction(s, role, s.monitorsOn ? 'نمایشگرها روشن شدن. نورشون یه لحظه روی میز افتاد.' : 'نمایشگرها خاموش شدن. سکوت برگشت.', 'curious');
    } else if (id === 'globe') {
      s.globeRotation = (s.globeRotation + 1) % 4;
      setReaction(s, role, 'کره یه ربع چرخید. من فقط نگاه می‌کردم، قسم می‌خورم.', 'playful');
    } else if (id === 'box') {
      if (!s.unlocked) {
        setReaction(s, role, 'جعبه قفله. فعلاً سراغ قفل اصلی بریم، کارآگاه.', 'shy');
        result.blocked = true;
      } else {
        s.boxOpen = !s.boxOpen;
        setReaction(s, role, s.boxOpen ? 'جعبه باز شد. چیز مهمی نبود... احتمالاً.' : 'جعبه رو بستم. نظم باید حفظ بشه.', 'playful');
      }
    } else {
      return { status: 400, body: { error: 'این شیء کنترل متحرک نداره.' } };
    }
    result.object = id;
    return null;
  }

  if (action === 'slice-pull') {
    const value = payload.value;
    if (!Number.isInteger(value) || value < 0 || value > 100) return { status: 400, body: { error: 'مقدار حرکت کشو نامعتبره.' } };
    if (!s.unlocked) {
      s.drawerProgress = 0;
      setReaction(s, role, 'کشو قفل شده؛ یه تقه زد و برگشت سر جاش. اول باید با هم هماهنگ بشین.', 'shy');
      result.blocked = true;
    } else {
      s.drawerProgress = value;
      setReaction(s, role, value > 50 ? 'آروم‌تر... آها! حالا باز شد.' : 'کشو رو می‌تونی دوباره ببندی.', 'curious');
    }
    return null;
  }

  if (action === 'slice-set') {
    if (s.unlocked) return { status: 409, body: { error: 'مکانیزم باز شده؛ تنظیم‌ها دیگه تغییر نمی‌کنن.' } };
    const value = payload.value;
    if (!Number.isInteger(value) || value < 0 || value > 5) return { status: 400, body: { error: 'نشانگر باید بین صفر تا پنج باشه.' } };
    const dial = role;
    if (s.dials[dial] !== value) {
      s.dials[dial] = value;
      s.confirmed = [false, false];
      setReaction(s, role, 'صدای چرخ‌دنده اومد. هر تغییری رو با همدستت چک کن.', 'curious');
    }
    result.dial = dial;
    result.value = value;
    return null;
  }

  if (action === 'slice-confirm') {
    if (s.unlocked) return { status: 409, body: { error: 'این مکانیزم قبلاً باز شده.' } };
    if (!s.clues[role]) return { status: 409, body: { error: 'اول سرنخ مخصوص خودت رو در اتاق پیدا کن.' } };
    if (!s.clues[1 - role]) return { status: 409, body: { error: 'همدستت هنوز سرنخ خودش رو پیدا نکرده.' } };
    s.confirmed[role] = true;
    if (s.confirmed.every(Boolean)) {
      if (s.dials[0] === s.targetLeft && s.dials[1] === s.targetRight) {
        s.unlocked = true;
        s.drawerProgress = 100;
        s.completedAt = Date.now();
        setReaction(s, role, 'موهیهیهییی! دو تا نگاه، یه قفل باز. من از اول بهتون ایمان داشتم. تقریباً.', 'win');
        result.completed = true;
      } else {
        s.attempts++;
        s.confirmed = [false, false];
        setReaction(s, role, 'اوه... این دو تا عدد هنوز با هم جور نیستن. عجله‌ای نیست؛ دوباره امتحان کنین.', 'shy');
        result.incorrect = true;
      }
    } else {
      setReaction(s, role, 'تنظیمت ثبت شد. حالا منتظر تأیید همدستتیم.', 'curious');
    }
    return null;
  }

  if (action === 'slice-share') {
    if (!s.clues[role]) return { status: 409, body: { error: 'هنوز سرنخی برای اشتراک‌گذاری پیدا نکردی.' } };
    s.clueShared[role] = true;
    setReaction(s, role, 'سرنخ فرستاده شد. حالا هر دو یه تکه از تصویر رو دارین.', 'whisper');
    result.shared = true;
    return null;
  }

  if (action === 'slice-hint') {
    if (!s.clues[role]) return { status: 409, body: { error: 'اول شیء مربوط به سرنخ خودت رو بررسی کن.' } };
    const level = payload.level;
    if (!Number.isInteger(level) || level < 1 || level > 3 || level > s.hints[role] + 1) return { status: 400, body: { error: 'راهنما رو پله‌پله جلو ببر.' } };
    s.hints[role] = Math.max(s.hints[role], level);
    result.hintLevel = s.hints[role];
    setReaction(s, role, 'اگه خواستی، یه اشاره‌ی کوچیک‌تر هم دارم. ولی خودتون باهوشین.', 'playful');
    return null;
  }

  if (action === 'slice-mark') {
    const id = payload.object;
    if (!Object.hasOwn(OBJECTS, id)) return { status: 400, body: { error: 'این نقطه در اتاق وجود نداره.' } };
    const index = s.markers.findIndex(m => m.id === id && m.role === role);
    if (index >= 0) s.markers.splice(index, 1);
    else s.markers.push({ id, role });
    result.marked = index < 0;
    return null;
  }

  if (action === 'slice-note') {
    const note = typeof payload.text === 'string' ? payload.text.trim().slice(0, 600) : '';
    s.notes[role] = note;
    result.saved = true;
    return null;
  }

  if (action === 'slice-chat') {
    const text = typeof payload.text === 'string' ? payload.text.trim().slice(0, 240) : '';
    if (!text) return { status: 400, body: { error: 'پیامت خالیه.' } };
    s.chat.push({ role, name: room.players[role].name, text, time: Date.now() });
    if (s.chat.length > 40) s.chat.splice(0, s.chat.length - 40);
    result.sent = true;
    return null;
  }

  if (action.startsWith('slice-trace-')) {
    if (!s.unlocked || !room.players[1]) return { status: 409, body: { error: 'برای این کشف، ابتدا محفظه را با هم باز کنین.' } };
    const t = s.trace ??= traceNew(s.targetLeft);
    if (action === 'slice-trace-read') {
      if (payload.object !== (role === 0 ? 'drawers' : 'box')) return { status: 409, body: { error: 'این مدرک مربوط به نگاه تو نیست.' } };
      if ((role === 0 && s.drawerProgress < 50) || (role === 1 && !s.boxOpen)) return { status: 409, body: { error: 'اول محفظه را باز کن.' } };
      if (!t.read[role]) { t.read[role] = true; setReaction(s, role, 'عه! پشت این یکی هم چیزی جا مونده بود. این بار خودتون بررسی کنین.', 'whisper'); }
      result.read = true;
      return null;
    }
    if (!t.read[role]) return { status: 409, body: { error: 'اول مدرک اختصاصی خودت رو پیدا کن.' } };
    if (action === 'slice-trace-share') { t.shared[role] = true; result.shared = true; return null; }
    if (action === 'slice-trace-hint') {
      const level = payload.level;
      if (!Number.isInteger(level) || level < 1 || level > 3 || level > t.hints[role] + 1) return { status: 400, body: { error: 'راهنما رو پله‌پله جلو ببر.' } };
      t.hints[role] = Math.max(t.hints[role], level); return null;
    }
    if (action === 'slice-trace-step') {
      if (t.done || !t.read.every(Boolean) || t.steps.length % 2 !== role) return { status: 409, body: { error: 'الان نوبت این حرکت نیست.' } };
      const id = payload.object;
      if (!TRACE_OBJECTS.includes(id)) return { status: 400, body: { error: 'این شیء در مسیر بررسی نیست.' } };
      if (id !== t.order[t.steps.length]) {
        t.errors++; result.incorrect = true;
        setReaction(s, role, 'هیس... این بار واکنشی نیومد. چیزی از دست نرفت؛ دوباره نگاه کنین.', 'shy'); return null;
      }
      t.steps.push(id); result.traceStep = true;
      t.done = t.steps.length === t.order.length;
      if (t.done) { setReaction(s, role, 'موهیهیهی! حتی منم فکر نمی‌کردم این رو پیدا کنین.', 'win'); result.traceCompleted = true; }
      else setReaction(s, role, 'یه تقه کوچیک شنیدم! حالا نوبت همدستته.', 'curious');
      return null;
    }
  }

  if (action === 'slice-reset') {
    if (role !== 0) return { status: 403, body: { error: 'فقط سازنده اتاق می‌تونه نمونه رو دوباره شروع کنه.' } };
    if (!s.unlocked) return { status: 409, body: { error: 'اول این اتاق رو کامل کن.' } };
    room.controlRoom = controlRoomNew(nextTarget, nextTraceSeed);
    result.reset = true;
    return null;
  }

  return { status: 400, body: { error: 'عملیات اتاق مرکزی شناخته نشد.' } };
}

module.exports = { controlRoomNew, controlRoomView, controlRoomMutate, CONTROL_ROOM_OBJECTS: OBJECTS };
