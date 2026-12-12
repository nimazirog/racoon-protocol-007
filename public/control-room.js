'use strict';
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const KEY = 'raccoonControlRoomIdentity';
  const PENDING = 'raccoonControlRoomPending';
  const descriptions = {
    monitors: { name: 'نمایشگرها', kind: 'سامانه تصویری', text: 'صفحه‌ها خاموش‌اند و نور آبی ضعیفی از پشت شیشه‌ها دیده می‌شه. بررسیشون کن؛ شاید هنوز چیزی ثبت کرده باشن.' },
    lamp: { name: 'چراغ مطالعه', kind: 'وسیله محیطی', text: 'چراغ سبز قدیمی روی میز. می‌تونی روشن و خاموشش کنی.' },
    books: { name: 'کتاب‌های روی میز', kind: 'وسیله قابل بررسی', text: 'چند کتاب قطور و یک جاقلمی. ظاهرشون عادیه، ولی گردوغبار روی جلدها یکدست نیست.' },
    documents: { name: 'برگه‌های روی میز', kind: 'مدارک', text: 'چند برگه قدیمی زیر نور چراغ قرار گرفتن. یکی از آن‌ها ارزش بررسی دقیق داره.' },
    box: { name: 'جعبه فلزی', kind: 'قفل مکانیکی', text: 'یک جعبه کوچک با قفل فلزی. قبل از باز شدن محفظه اصلی، قفلش تکون نمی‌خوره.' },
    globe: { name: 'کره جغرافیا', kind: 'وسیله متحرک', text: 'کره‌ای قدیمی روی پایه برنجی. می‌تونی بچرخونیش.' },
    shelves: { name: 'قفسه پرونده‌ها', kind: 'محیط قابل جست‌وجو', text: 'پرونده‌ها با نظم عجیبی چیده شدن. چند جای خالی روی قفسه دیده می‌شه.' },
    drawers: { name: 'کشوی میز', kind: 'مکانیزم فیزیکی', text: 'کشوی وسط میز کمی لق می‌زنه، اما هنوز باز نمی‌شه. می‌تونی از نزدیک امتحانش کنی.' }
  };
  const positions = {
    monitors: [23, 20], lamp: [34, 43], books: [22, 62], documents: [50, 66],
    box: [68, 63], globe: [94, 42], shelves: [72, 28], drawers: [49, 86]
  };
  const toggleLabels = {
    lamp: s => s.lampOn ? 'خاموش کردن چراغ' : 'روشن کردن چراغ',
    monitors: s => s.monitorsOn ? 'خاموش کردن نمایشگرها' : 'روشن کردن نمایشگرها',
    globe: () => 'چرخاندن کره',
    box: s => s.boxOpen ? 'بستن جعبه' : 'امتحان کردن قفل جعبه'
  };
  let identity = null, state = null, selected = null, cameraMode = 'wide';
  let pollTimer = 0, polling = false, busy = false, voice = null, soundOn = false, latestSeq = -1;
  let chatSignature = '', lastReactionKey = '', localDrawerY = 0, drawerPointer = null, noteDirty = false;
  let sessionEpoch = 0;

  function randomHex(bytes) {
    const data = new Uint8Array(bytes);
    crypto.getRandomValues(data);
    return [...data].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  function escapeText(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
  }
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove('show'), 2200);
  }
  function sound(type = 'tap') {
    if (soundOn) window.RaccoonFoley?.play(type);
  }
  function setSound(value) {
    soundOn = !!value;
    try { localStorage.setItem('raccoonControlRoomSound', soundOn ? '1' : '0'); } catch {}
    window.RaccoonFoley?.setEnabled(soundOn);
    const button = $('#sound-toggle');
    button.textContent = soundOn ? '♪ صدا روشن' : '♪ صدا خاموش';
    button.setAttribute('aria-pressed', String(soundOn));
  }
  async function api(action, data = {}, who = identity) {
    if (!who) throw new Error('اول وارد اتاق شو.');
    const payload = { ...data, code: who.code, token: who.token };
    if (!['slice-create', 'slice-join', 'slice-state'].includes(action) && !payload.requestId) payload.requestId = randomHex(12);
    const response = await fetch('/api/' + action, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      cache: 'no-store', body: JSON.stringify(payload)
    });
    let body;
    try { body = await response.json(); } catch { body = {}; }
    if (!response.ok) {
      const error = new Error(body.error || 'ارتباط با اتاق برقرار نشد.');
      error.status = response.status;
      throw error;
    }
    return body;
  }
  function saveIdentity(value) {
    identity = value;
    try { localStorage.setItem(KEY, JSON.stringify(value)); } catch {}
  }
  function readIdentity() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
  }
  function showLobby(message = '') {
    sessionEpoch++;
    clearTimeout(pollTimer);
    polling = false;
    if (voice?.stream || voice?.pending) voice.hangup('', { notify: true });
    voice = null;
    state = null;
    identity = null;
    $('#game-screen').hidden = true;
    $('#lobby-screen').hidden = false;
    $('#lobby-error').hidden = !message;
    $('#lobby-error').textContent = message;
    const fromUrl = new URLSearchParams(location.search).get('room');
    if (fromUrl) $('#join-code').value = fromUrl.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 12);
  }
  function enterGame(response, who) {
    sessionEpoch++; noteDirty = false; chatSignature = ''; lastReactionKey = '';
    saveIdentity({ code: response.code || who.code, token: response.token || who.token, role: Number.isInteger(response.role) ? response.role : who.role });
    try { localStorage.removeItem(PENDING); } catch {}
    state = response.state;
    latestSeq = Number.isSafeInteger(response.seq) ? response.seq : (response.state?.seq ?? -1);
    $('#lobby-screen').hidden = true;
    $('#game-screen').hidden = false;
    $('#room-code').textContent = identity.code;
    selected = null;
    cameraMode = 'wide';
    if (voice) voice.hangup('', { notify: false });
    voice = typeof RoomVoice === 'function' ? new RoomVoice((a, d, i) => api(a, d, i), () => identity) : null;
    renderState(true);
    poll();
  }
  async function createRoom(event) {
    event?.preventDefault();
    if (busy) return;
    busy = true;
    const name = $('#create-name').value.trim() || 'کارآگاه';
    const who = { code: randomHex(6).toUpperCase(), token: randomHex(24), role: 0 };
    try { localStorage.setItem(PENDING, JSON.stringify({ action: 'create', ...who, name })); } catch {}
    setLobbyBusy(true);
    try {
      const response = await api('slice-create', { name }, who);
      enterGame(response, who);
      toast('اتاق ساخته شد؛ لینک دعوت رو برای همدستت بفرست.');
    } catch (error) {
      $('#lobby-error').hidden = false;
      $('#lobby-error').textContent = error.message;
    } finally { busy = false; setLobbyBusy(false); }
  }
  async function joinRoom(event) {
    event?.preventDefault();
    if (busy) return;
    const code = $('#join-code').value.toUpperCase().replace(/[^0-9A-F]/g, '');
    if (![7, 12].includes(code.length)) { $('#lobby-error').hidden = false; $('#lobby-error').textContent = 'کد دعوت باید ۷ یا ۱۲ رقم هگزادسیمال باشه.'; return; }
    busy = true;
    const name = $('#join-name').value.trim() || 'همدست';
    const who = { code, token: randomHex(24), role: 1, action: 'join', name };
    try { localStorage.setItem(PENDING, JSON.stringify(who)); } catch {}
    setLobbyBusy(true);
    try {
      const response = await api('slice-join', { name }, who);
      enterGame(response, who);
      toast('به اتاق همدستت وصل شدی.');
    } catch (error) {
      $('#lobby-error').hidden = false;
      $('#lobby-error').textContent = error.message;
    } finally { busy = false; setLobbyBusy(false); }
  }
  function setLobbyBusy(value) {
    $('#create-form button').disabled = value;
    $('#join-form button').disabled = value;
  }
  async function restore() {
    const saved = readIdentity();
    const queryCode = new URLSearchParams(location.search).get('room')?.toUpperCase().replace(/[^0-9A-F]/g, '');
    if (saved?.code && saved?.token && (!queryCode || queryCode === saved.code)) {
      try {
        const response = await api('slice-state', {}, saved);
        enterGame({ ...response, role: response.role }, saved);
        return;
      } catch (error) {
        if ([403,404,409].includes(error.status)) { try { localStorage.removeItem(KEY); } catch {} }
        else { showLobby('ارتباط قطع شده؛ نشست قبلی محفوظ است. بعد از برگشت اینترنت صفحه را تازه‌سازی کن.'); return; }
      }
    }
    let pending = null;
    try { pending = JSON.parse(localStorage.getItem(PENDING) || 'null'); } catch {}
    if (pending?.code && pending?.token && ['create', 'join'].includes(pending.action)) {
      try {
        const action = pending.action === 'create' ? 'slice-create' : 'slice-join';
        const response = await api(action, { name: pending.name || 'کارآگاه' }, pending);
        enterGame(response, pending);
        toast('اتاق قبلی بازیابی شد.');
        return;
      } catch (error) {
        if ([400,403,404,409].includes(error.status)) { try { localStorage.removeItem(PENDING); } catch {} }
        showLobby(error.message || 'بازیابی اتاق قبلی ممکن نشد.');
        return;
      }
    }
    if (queryCode) $('#join-code').value = queryCode;
  }
  async function poll() {
    if (!identity || polling) return;
    polling = true;
    const epoch = sessionEpoch;
    try {
      const response = await api('slice-state');
      if (!identity || epoch !== sessionEpoch) return;
      if (Number.isSafeInteger(response.seq) && response.seq >= latestSeq) {
        state = response.state;
        latestSeq = response.seq;
        renderState(false);
      }
      voice?.update(response.voice ?? state.voice, response.seq ?? state.seq);
      $('#connection-status').textContent = state.partnerOnline ? 'هر دو کارآگاه آنلاین هستین.' : 'منتظر حضور همدستت...';
    } catch (error) {
      if (epoch !== sessionEpoch) return;
      $('#connection-status').textContent = 'ارتباط ناپایدار؛ در حال تلاش دوباره...';
      if ([403, 404].includes(error.status)) {
        try { localStorage.removeItem(KEY); } catch {}
        showLobby('این نشست دیگه در دسترس نیست؛ با کد دعوت دوباره وارد شو.');
        return;
      }
    } finally {
      if (epoch === sessionEpoch) { polling = false; if (identity) pollTimer = setTimeout(poll, 2600); }
    }
  }
  async function act(action, data = {}, feedback = '') {
    if (!identity || busy) return null;
    busy = true;
    const epoch = sessionEpoch;
    try {
      const response = await api(action, data);
      if (epoch !== sessionEpoch) return null;
      if (!Number.isSafeInteger(response.seq) || response.seq >= latestSeq) {
        state = response.state;
        latestSeq = response.seq ?? state.seq ?? latestSeq;
        renderState(false);
      }
      if (response.blocked) sound('error');
      else if (action === 'slice-inspect') sound('paper');
      else if (action === 'slice-toggle') sound(data.object === 'globe' ? 'gear' : 'click');
      else if (action === 'slice-confirm') sound(response.completed ? 'win' : response.incorrect ? 'error' : 'send');
      else if (action === 'slice-pull') sound(response.blocked ? 'error' : 'drawer');
      else if (action === 'slice-share') sound('send');
      else sound('tap');
      if (feedback) toast(feedback);
      if (response.incorrect) toast('این ترکیب درست نبود؛ بدون جریمه دوباره امتحان کنین.');
      if (response.completed) toast('قفل باز شد!');
      if (response.traceCompleted) { sound('win'); toast('کشف تازه ثبت شد!'); }
      if (response.blocked && action === 'slice-pull') toast('کشو هنوز قفله. اول مکانیزم رو با هم حل کنین.');
      return response;
    } catch (error) {
      if (epoch === sessionEpoch) toast(error.message);
      return null;
    } finally { busy = false; }
  }
  function selectObject(id) {
    if (!descriptions[id]) return;
    selected = id;
    sound('tap');
    renderSelection();
    setCamera('explore');
  }
  function setCamera(mode) {
    cameraMode = mode;
    const frame = $('#scene-frame');
    const world = $('#scene-world');
    const scale = mode === 'wide' ? 1 : mode === 'explore' ? 1.36 : 1.78;
    const point = selected ? positions[selected] : [50, 50];
    const clamp = (v, size) => Math.min(0, Math.max(size * (1 - scale), v));
    const tx = mode === 'wide' ? 0 : clamp(frame.clientWidth / 2 - point[0] / 100 * frame.clientWidth * scale, frame.clientWidth);
    const ty = mode === 'wide' ? 0 : clamp(frame.clientHeight / 2 - point[1] / 100 * frame.clientHeight * scale, frame.clientHeight);
    world.style.transform = `translate(${tx}px,${ty}px) scale(${scale})`;
    $$('[data-camera]').forEach(button => {
      const active = button.dataset.camera === mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    $('#camera-label').textContent = mode === 'wide' ? 'نمای کامل · ۱×' : mode === 'explore' ? 'کاوش · ۱٫۳۶×' : 'نمای نزدیک · ۱٫۷۸×';
  }
  function renderSelection() {
    const item = selected ? descriptions[selected] : null;
    $('#object-title').textContent = item?.name ?? 'یک شیء رو انتخاب کن';
    $('#object-type').textContent = item?.kind ?? 'کاوش محیط';
    $('#object-number').textContent = selected ? String(Object.keys(descriptions).indexOf(selected) + 1).padStart(2, '0') : '—';
    $('#object-description').textContent = item?.text ?? 'روی یکی از نقاط آبی تصویر یا اسم یک شیء بزن تا از نزدیک بررسیش کنیم.';
    $('#inspect-object').disabled = !selected;
    $('#mark-object').disabled = !selected || !state?.partnerName;
    const selectedState = state?.objects.find(x => x.id === selected);
    $('#mark-object').textContent = selectedState?.markedByMe ? '✕ برداشتن علامت' : '📍 علامت برای همدست';
    const toggle = $('#toggle-object');
    if (selected && toggleLabels[selected]) {
      toggle.hidden = false;
      toggle.textContent = toggleLabels[selected](state ?? {});
      toggle.disabled = false;
    } else { toggle.hidden = true; toggle.disabled = true; }
    $('#share-clue').hidden = !state?.clue || state.clueShared;
    $('#drawer-lab').hidden = selected !== 'drawers';
    const t = state?.trace;
    $('#trace-read').hidden = !t?.available || t.read || selected !== (identity?.role === 0 ? 'drawers' : 'box');
    $('#trace-read').disabled = identity?.role === 0 ? (state?.drawerProgress < 50) : !state?.boxOpen;
    $('#trace-step').hidden = !t?.available || t.done || !t.read || !t.partnerRead || !['lamp','books','globe','shelves'].includes(selected);
    $('#trace-step').disabled = t?.turn !== identity?.role;
    if (state && selected) {
      const itemState = state.objects.find(x => x.id === selected);
      $('#object-status').textContent = itemState?.inspectedByMe ? 'این شیء رو بررسی کردی.' : itemState?.inspectedByPartner ? 'همدستت این شیء رو بررسی کرده.' : 'هنوز بررسی نشده.';
    } else $('#object-status').textContent = 'هنوز چیزی بررسی نشده.';
    $$('[data-object]').forEach(button => {
      const active = button.dataset.object === selected;
      button.classList.toggle('selected', active);
      if (button.classList.contains('hotspot')) {
        button.classList.toggle('inspected', !!state?.objects.find(x => x.id === button.dataset.object)?.inspectedByMe);
        button.classList.toggle('partner-mark', !!state?.objects.find(x => x.id === button.dataset.object)?.markedByPartner);
        button.setAttribute('aria-pressed', String(active));
      } else button.setAttribute('aria-pressed', String(active));
    });
  }
  function renderChat() {
    const messages = state.chat || [];
    const signature = messages.map(m => `${m.time}:${m.role}:${m.text}`).join('|');
    if (signature === chatSignature) return;
    const log = $('#chat-log');
    const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 32;
    chatSignature = signature;
    log.replaceChildren();
    if (!messages.length) {
      const empty = document.createElement('div'); empty.className = 'chat-empty'; empty.textContent = 'هنوز پیامی ردوبدل نشده. می‌تونی از اینجا با همدستت هماهنگ بشی.'; log.append(empty);
    } else {
      for (const message of messages) {
        const bubble = document.createElement('div');
        bubble.className = 'chat-message' + (message.role === identity.role ? ' mine' : '');
        const meta = document.createElement('small');
        meta.textContent = `${message.name} · ${message.role === identity.role ? 'تو' : 'همدست'}`;
        const text = document.createElement('span'); text.textContent = message.text;
        bubble.append(meta, text); log.append(bubble);
      }
    }
    $('#chat-count').textContent = String(messages.length).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
    if (nearBottom) log.scrollTop = log.scrollHeight;
  }
  function renderState(initial) {
    if (!state || !identity) return;
    $('#room-code').textContent = identity.code;
    const me = state.players?.[identity.role];
    const partner = state.players?.[1 - identity.role];
    $('#players-status').innerHTML = `<span class="player-pill me ${me?.online ? 'online' : ''}"><i></i> ${escapeText(me?.name || state.name)} · بازیکن ${identity.role === 0 ? 'A' : 'B'}</span><span class="player-pill ${partner?.online ? 'online' : ''}"><i></i> ${escapeText(partner?.name || 'منتظر همدست')} · ${partner?.online ? 'آنلاین' : 'آفلاین'}</span>`;
    $('#connection-status').textContent = state.partnerOnline ? 'هر دو کارآگاه آنلاین هستین.' : 'منتظر حضور همدستت...';
    $('#lamp-glow').classList.toggle('on', state.lampOn);
    $('#monitor-glow').classList.toggle('on', state.monitorsOn);
    $('#globe-mark').classList.toggle('on', state.globeRotation > 0);
    $('#globe-mark').style.rotate = `${state.globeRotation * 90}deg`;
    $('#dial-left').textContent = String(state.dials[0]).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
    $('#dial-right').textContent = String(state.dials[1]).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
    $('#dial-left-owner').textContent = identity.role === 0 ? 'کنترل تو' : 'کنترل همدست';
    $('#dial-right-owner').textContent = identity.role === 1 ? 'کنترل تو' : 'کنترل همدست';
    $('#dial-label').textContent = identity.role === 0 ? 'تنظیم نشانگر چپ (کنترل تو)' : 'تنظیم نشانگر راست (کنترل تو)';
    const dial = $('#dial-control');
    if (document.activeElement !== dial) dial.value = state.myDial;
    dial.disabled = state.unlocked || !state.partnerName;
    $('#confirm-dial').disabled = !state.clue || !state.partnerClueFound || state.unlocked || !state.partnerName || state.confirmed;
    $('#confirm-dial').textContent = state.confirmed ? '✓ تنظیم تو ثبت شد؛ منتظر همدست' : 'ثبت تنظیم من';
    const status = $('#confirm-status');
    status.innerHTML = `<span class="${state.confirmed ? 'ready' : ''}">${state.confirmed ? '✓' : '○'} تو</span><span class="${state.partnerConfirmed ? 'ready' : ''}">${state.partnerConfirmed ? '✓' : '○'} همدست</span>`;
    $('#private-clue').innerHTML = state.clue ? `<b>سرنخ شخصی تو</b><p>${escapeText(state.clue)}</p>` : '<b>سرنخ شخصی تو</b><p>هنوز کشف نشده؛ محیط رو با دقت بگرد.</p>';
    $('#private-clue').classList.toggle('empty', !state.clue);
    const partnerClue = $('#partner-clue');
    partnerClue.hidden = !state.partnerClue;
    partnerClue.innerHTML = state.partnerClue ? `<b>سرنخی که همدستت به اشتراک گذاشته</b><p>${escapeText(state.partnerClue)}</p>` : '';
    $('#share-clue').hidden = !state.clue || state.clueShared;
    $('#share-clue').disabled = !state.partnerName;
    $('#share-clue').textContent = state.clueShared ? '✓ سرنخ به اشتراک گذاشته شد' : '↗ اشتراک سرنخ';
    $('#hint-next').disabled = !state.clue || state.hintLevel >= 3 || state.unlocked;
    $('#hint-next').textContent = state.hintLevel === 0 ? 'راهنمای دور' : state.hintLevel === 1 ? 'راهنمای نزدیک‌تر' : state.hintLevel === 2 ? 'آخرین راهنما' : 'همه راهنماها دیده شد';
    $('#hint-text').hidden = !state.hint;
    $('#hint-text').textContent = state.hint || '';
    $('#attempt-note').hidden = !state.attempts;
    $('#lock-icon').textContent = state.unlocked ? '✓' : '◇';
    $('#scene-state').textContent = state.unlocked ? 'محفظه باز شده' : state.clue && state.partnerClueFound ? 'آماده هماهنگی' : 'در حال کاوش';
    $('#step-explore').classList.toggle('done', !!state.clue && state.partnerClueFound);
    $('#step-coop').classList.toggle('active', !!state.clue && state.partnerClueFound && !state.unlocked);
    $('#step-coop').classList.toggle('done', state.unlocked);
    $('#step-reveal').classList.toggle('active', state.unlocked);
    $('#step-reveal').classList.toggle('done', state.unlocked);
    $('#reveal-card').hidden = !state.unlocked;
    $('#reveal-text').textContent = state.reward || '';
    $('#replay-room').hidden = !(state.unlocked && identity.role === 0);
    $('#drawer-reward').hidden = !state.unlocked;
    if (!drawerPointer && document.activeElement !== $('#drawer-range')) $('#drawer-range').value = state.drawerProgress;
    $('#drawer-range').disabled = !state.unlocked;
    if (!drawerPointer) $('#drawer-viewport').style.setProperty('--drawer-y', `${state.drawerProgress * -.62}px`);
    $('#drawer-feedback').textContent = state.unlocked ? (state.drawerProgress > 50 ? 'کشو بازه؛ محفظه رو می‌تونی ببینی.' : 'کشو بسته است؛ برای باز کردن بکش.') : 'کشو قفله؛ بعد از هماهنگی باز می‌شه.';
    $('#note-status').textContent = noteDirty ? 'تغییرات ذخیره نشده' : state.notes ? 'یادداشت ذخیره شده' : 'ذخیره نشده';
    $('#save-note').disabled = false;
    $('#chat-input').disabled = !state.partnerName;
    $('#chat-form button').disabled = !state.partnerName;
    const note = $('#private-note');
    if (!noteDirty && document.activeElement !== note && note.value !== (state.notes || '')) note.value = state.notes || '';
    const shared = $('#shared-clues');
    shared.replaceChildren();
    if (state.partnerClue) {
      const card = document.createElement('div'); card.className = 'shared-clue'; card.textContent = `سرنخ همدست: ${state.partnerClue}`; shared.append(card);
    }
    const markers = state.markers || [];
    $$('[data-object].hotspot').forEach(button => {
      const marker = markers.some(m => m.id === button.dataset.object && m.role !== identity.role);
      button.classList.toggle('partner-mark', marker);
    });
    const t = state.trace;
    $('#trace-card').hidden = !t?.available;
    if (t?.available) {
      $('#trace-progress').textContent = `${t.progress} / 4`;
      $('#trace-status').textContent = t.done ? 'این ردّ به مقصد رسید.' : !t.read ? 'حالا بعضی محفظه‌های بازشده رو دوباره بررسی کن؛ هنوز چیزی برای کشف هست.' : !t.partnerRead ? 'همدستت هنوز مدرک خودش رو پیدا نکرده.' : t.turn === identity.role ? 'نوبت توئه؛ با همدستت هماهنگ کن و یکی از اشیای محیط رو آزمایش کن.' : 'نوبت همدستته؛ می‌تونی اطلاعاتت رو باهاش مقایسه کنی.';
      $('#trace-clue').hidden = !t.clue; $('#trace-clue').textContent = t.clue || '';
      $('#trace-partner').hidden = !t.partnerClue; $('#trace-partner').textContent = t.partnerClue || '';
      $('#trace-share').hidden = !t.read || t.shared; $('#trace-hint').hidden = !t.read || t.done;
      $('#trace-hint').disabled = t.hintLevel >= 3; $('#trace-hint').textContent = ['راهنمای دور','راهنمای نزدیک‌تر','آخرین راهنما','راهنماها دیده شدند'][t.hintLevel];
      $('#trace-hint-text').hidden = !t.hint || t.done; $('#trace-hint-text').textContent = t.hint || '';
      $('#trace-reward').hidden = !t.done; $('#trace-reward-text').textContent = t.reward || '';
    }
    renderChat();
    renderSelection();
    if (state.reaction) {
      const reactionKey = `${state.reaction.at}|${state.reaction.kind}|${state.reaction.text}`;
      if (reactionKey !== lastReactionKey) {
        lastReactionKey = reactionKey;
        $('#raccoon-line').textContent = state.reaction.text;
        $('.raccoon-card').dataset.kind = state.reaction.kind || 'curious';
        const face = ({curious:'01-neutral', whisper:'11-whisper', playful:'10-giggle', shy:'06-peek', win:'02-laugh'})[state.reaction.kind] || '01-neutral';
        $('#raccoon-face').src = `/assets/${face}.webp`;
      }
    }
    if (voice) voice.update(state.voice, state.seq);
  }
  async function inspectSelected() {
    if (!selected) return;
    await act('slice-inspect', { object: selected });
  }
  async function toggleSelected() {
    if (!selected || !toggleLabels[selected]) return;
    await act('slice-toggle', { object: selected });
  }
  async function shareClue() {
    await act('slice-share', {}, 'سرنخ با انتخاب خودت به اشتراک گذاشته شد.');
  }
  async function confirmDial() {
    await act('slice-confirm');
  }
  async function nextHint() {
    if (!state) return;
    await act('slice-hint', { level: state.hintLevel + 1 });
  }
  async function markSelected() {
    if (!selected) return;
    const response = await act('slice-mark', { object: selected });
    if (response) toast(response.marked ? 'نقطه برای همدستت علامت‌گذاری شد.' : 'علامت برداشته شد.');
  }
  async function saveNote() {
    const text = $('#private-note').value;
    const response = await act('slice-note', { text }, 'یادداشت خصوصی ذخیره شد.');
    if (response && $('#private-note').value === text) { noteDirty = false; renderState(false); }
  }
  async function sendChat(event) {
    event.preventDefault();
    const input = $('#chat-input');
    const text = input.value.trim();
    if (!text) return;
    const result = await act('slice-chat', { text });
    if (result) input.value = '';
  }
  async function copyInvite() {
    const url = `${location.origin}/control-room.html?room=${identity.code}`;
    try { await navigator.clipboard.writeText(url); toast('لینک دعوت کپی شد.'); }
    catch { prompt('این لینک رو برای همدستت بفرست:', url); }
  }
  function bindDrawer() {
    const area = $('#drawer-viewport');
    area.addEventListener('pointerdown', event => {
      if (drawerPointer || event.button !== 0) return;
      drawerPointer = { id: event.pointerId, y: event.clientY, start: state?.drawerProgress || 0, moved: false };
      localDrawerY = drawerPointer.start;
      area.setPointerCapture(event.pointerId);
      area.classList.add('dragging');
      event.preventDefault();
    });
    area.addEventListener('pointermove', event => {
      if (!drawerPointer || drawerPointer.id !== event.pointerId) return;
      const delta = drawerPointer.y - event.clientY;
      localDrawerY = Math.round(Math.max(0, Math.min(100, drawerPointer.start + delta / .62)));
      area.style.setProperty('--drawer-y', `${state?.unlocked ? -localDrawerY * .62 : 0}px`);
      drawerPointer.moved ||= Math.abs(delta) > 8;
    });
    const end = async (event, cancel = false) => {
      if (!drawerPointer || drawerPointer.id !== event.pointerId) return;
      const moved = drawerPointer.moved;
      const value = localDrawerY;
      drawerPointer = null;
      area.classList.remove('dragging');
      localDrawerY = 0;
      area.style.setProperty('--drawer-y', `${(state?.drawerProgress || 0) * -.62}px`);
      if (!cancel && moved) await act('slice-pull', { value });
    };
    area.addEventListener('pointerup', event => end(event, false));
    area.addEventListener('pointercancel', event => end(event, true));
    area.addEventListener('lostpointercapture', event => end(event, true));
    $('#drawer-range').addEventListener('change', event => act('slice-pull', { value: Number(event.target.value) }));
  }
  function bind() {
    $('#create-form').addEventListener('submit', createRoom);
    $('#join-form').addEventListener('submit', joinRoom);
    $('#join-code').addEventListener('input', event => { event.target.value = event.target.value.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 12); });
    $('#sound-toggle').addEventListener('click', () => { setSound(!soundOn); sound('click'); });
    $$('.hotspot,#object-grid [data-object]').forEach(button => button.addEventListener('click', () => selectObject(button.dataset.object)));
    $$('[data-camera]').forEach(button => button.addEventListener('click', () => { setCamera(button.dataset.camera); sound('tap'); }));
    $('#camera-reset').addEventListener('click', () => { setCamera('wide'); sound('tap'); });
    $('#inspect-object').addEventListener('click', inspectSelected);
    $('#toggle-object').addEventListener('click', toggleSelected);
    $('#share-clue').addEventListener('click', shareClue);
    $('#trace-read').addEventListener('click', () => act('slice-trace-read', {object:selected}));
    $('#trace-step').addEventListener('click', () => act('slice-trace-step', {object:selected}));
    $('#trace-share').addEventListener('click', () => act('slice-trace-share'));
    $('#trace-hint').addEventListener('click', () => act('slice-trace-hint', {level:state.trace.hintLevel+1}));
    $('#mark-object').addEventListener('click', markSelected);
    $('#dial-control').addEventListener('input', event => {
      const value = Number(event.target.value);
      if (identity?.role === 0) $('#dial-left').textContent = String(value).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
      else $('#dial-right').textContent = String(value).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
    });
    $('#dial-control').addEventListener('change', event => act('slice-set', { value: Number(event.target.value) }));
    $('#confirm-dial').addEventListener('click', confirmDial);
    $('#hint-next').addEventListener('click', nextHint);
    $('#save-note').addEventListener('click', saveNote);
    $('#private-note').addEventListener('input', () => { noteDirty = true; $('#note-status').textContent = 'تغییرات ذخیره نشده'; });
    $('#chat-form').addEventListener('submit', sendChat);
    $('#copy-invite').addEventListener('click', copyInvite);
    $('#replay-room').addEventListener('click', async () => {
      if (!confirm('اتاق از ابتدا شروع بشه؟ پیشرفت فعلی این نمونه پاک می‌شه.')) return;
      await act('slice-reset', {}, 'نمونه از ابتدا آماده شد.');
      selected = null; cameraMode = 'wide'; noteDirty = false; renderState(false); setCamera('wide');
    });
    $('#leave-room').addEventListener('click', () => {
      if (voice?.stream || voice?.pending) voice.hangup();
      try { localStorage.removeItem(KEY); localStorage.removeItem(PENDING); } catch {}
      history.replaceState(null, '', '/control-room.html');
      showLobby();
    });
    window.addEventListener('resize', () => setCamera(cameraMode));
    window.addEventListener('pagehide', () => { clearTimeout(pollTimer); if (voice?.stream || voice?.pending) voice.hangup('', { notify: true }); });
    bindDrawer();
  }

  try { soundOn = localStorage.getItem('raccoonControlRoomSound') === '1'; } catch {}
  window.RaccoonFoley?.setEnabled(soundOn);
  $('#sound-toggle').textContent = soundOn ? '♪ صدا روشن' : '♪ صدا خاموش';
  $('#sound-toggle').setAttribute('aria-pressed', String(soundOn));
  bind();
  restore();
})();
