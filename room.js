const {trayView,trayMutate}=require('./tray');
const {filmView,filmMutate}=require('./film');
const {echoView,echoMutate}=require('./echo');
const {scenePlayNew,scenePlayView,scenePlayMutate}=require('./scene-play');
const {directorInit,directorFingerprint,directorRecord,directorView,directorMutate}=require('./director');
const {altNew,altView,altMutate}=require('./alternate');
const {tandemNew,tandemReady,tandemView,tandemMutate}=require('./tandem');
const {boardView,boardMutate}=require('./collaboration');
const {narrativeJournal,narrativeNew,narrativeView,narrativeMutate,narrativeNext,narrativeScene,narrativeEnding}=require('./narrative');
const {workshopNew,workshopReady,workshopView,workshopMutate}=require('./workshop');
const {surveyNew,surveyInit,surveyReady,surveyView,surveyMutate}=require('./survey');
const {huntNew,huntView,huntMutate}=require('./hunt');
const { phases, choices, endings, makeRound, normalize } = require('./game');
const { GUIDE_LIMIT, unlockedGuide } = require('./guide');
const { controlRoomNew, controlRoomView, controlRoomMutate } = require('./control-room');

const ROOM_TTL = 30 * 24 * 60 * 60 * 1000;
const CODE_PATTERN = /^(?:[0-9A-F]{7}|[0-9A-F]{12})$/;
const TOKEN_PATTERN = /^[0-9a-f]{48}$/;
const VOICE_IDLE = 90000;
const LINK_STAGE = 11;
const SPECIAL_STAGES = new Set([6, 10]);
const STATIONS = ['پنل ورودی', 'کشوی میز', 'نقشهٔ دیواری', 'دفتر دستور غذا', 'نوار بلیت', 'حلقهٔ پروژکتور', 'ترازوی پیشخوان', 'جعبهٔ کابل‌ها', 'کنسول چراغ', 'گیرندهٔ صوتی', 'قاب چراغ‌ها', 'رادیوی رومیزی', 'ریل نشانه‌ها', 'جعبهٔ قفل', 'پنل خروج'];
const randomHex = size => Array.from(crypto.getRandomValues(new Uint8Array(size)), byte => byte.toString(16).padStart(2, '0')).join('');

function newPlayer(name, accessToken = randomHex(24)) {
  return { name: name.trim().slice(0, 24) || 'کارآگاه', token: accessToken, last: Date.now() };
}

function newRoom(name, code, token) {
  const room = {
    code, players: [newPlayer(name, token), null], index: 0, round: makeRound(0),
    solved: [false, false], hints: [0, 0], attempts: [0, 0], evidence: [false, false],
    votes: [null, null], confirmations: [false, false], sharedVotes: [false, false], chat: [], seq: 0, ending: null,
    hunt: huntNew(), searched: [false, false], notebook: [[], []], recent: [[], []], updated: Date.now(), survey:surveyNew(), surveyArchive:{}, workshopEnabled:true, workshop:null, workshopHistory:[[],[]], narrativeEnabled:true,narrative:null,narrativeHistory:[],narrativeDiscoveries:[], tandemEnabled:true,tandem:tandemNew(0),alternateEnabled:true,alternate:altNew(0)
  };
  room.director=directorInit(0);surveyInit(room);return room;
}

function currentVoice(room, now = Date.now()) {
  const call = room.voice;
  return call && call.touched.some(time => time && now - time < VOICE_IDLE) &&
    call.touched.every((time, index) => !call.joined[index] || now - time < VOICE_IDLE) ? call : null;
}

function voiceSummary(room) {
  const call = currentVoice(room);
  return call ? { id:call.id, caller:call.caller, joined:call.joined, epoch:call.epoch??0 } : null;
}

function voiceChange(room, role, payload) {
  if (!room.players[1]) return fail(409, 'برای تماس منتظر ورود همدستت باش.');
  const now=Date.now();
  let call=currentVoice(room,now);
  const command=payload.command;
  if (command==='start' && !call) {
    call={id:randomHex(12),caller:role,epoch:0,joined:[false,false],touched:[0,0],descriptions:[null,null],candidates:[[],[]]};
    room.voice=call;
  }
  if(!call || (command!=='start' && payload.callId!==call.id)) {
    if(command==='hangup')return;
    return fail(409,'تماس قبلی تموم شده. دوباره تماس بگیر.');
  }
  if(command==='start'||command==='accept') {
    call.joined[role]=true;
    call.touched[role]=now;
  } else if(command==='hangup') {
    room.voice=null;
  } else if(command==='heartbeat' && call.joined[role]) {
    call.touched[role]=now;
  } else if(command==='recover' && call.joined.every(Boolean)) {
    const epoch=call.epoch??0;
    if(!Number.isInteger(payload.epoch)||payload.epoch<0||payload.epoch>epoch)return fail(409,'نسخه تماس نامعتبر است.');
    // Duplicate or simultaneous recovery requests for an old epoch coalesce.
    if(payload.epoch===epoch){
      if(epoch>=3)return fail(409,'امکان بازیابی بیشتر نیست.');
      call.epoch=epoch+1;
      call.descriptions=[null,null];call.candidates=[[],[]];
    }
    call.touched[role]=now;
  } else if(command==='signal' && call.joined.every(Boolean)) {
    if((payload.epoch??0)!==(call.epoch??0))return fail(409,'سیگنال قدیمی تماس.');
    const {description,candidates}=payload;
    const type=role===call.caller?'offer':'answer';
    if(description) {
      if(description.type!==type || typeof description.sdp!=='string' || description.sdp.length>9000 || !description.sdp.startsWith('v=0')) {
        return fail(400,'تنظیم تماس نامعتبر است.');
      }

    }
    if(candidates!==undefined) {
      if(!Array.isArray(candidates)||candidates.length>16)return fail(400,'تنظیم شبکهٔ تماس نامعتبر است.');
      for(const entry of candidates) {
        if(typeof entry?.candidate!=='string'||entry.candidate.length>1000||
           (entry.sdpMid!==null&&(typeof entry.sdpMid!=='string'||entry.sdpMid.length>50))||
           (entry.sdpMLineIndex!==null&&(!Number.isInteger(entry.sdpMLineIndex)||entry.sdpMLineIndex<0||entry.sdpMLineIndex>8))) {
          return fail(400,'تنظیم شبکهٔ تماس نامعتبر است.');
        }
      }
      const merged=new Map([...call.candidates[role],...candidates.map(({candidate,sdpMid,sdpMLineIndex})=>({candidate,sdpMid,sdpMLineIndex}))].map(entry=>[entry.candidate+'|'+entry.sdpMid,entry]));
      call.candidates[role]=[...merged.values()].slice(0,40);
    }
    if(description)call.descriptions[role]={type,sdp:description.sdp};
    call.touched[role]=now;
  } else {
    return fail(400,'درخواست تماس نامعتبر است.');
  }
}

function voiceSignals(room, role) {
  const call=currentVoice(room);
  if(!call) return { call:null, seq:room.seq };
  const authorized=call.joined.every(Boolean);
  return {
    call:voiceSummary(room), seq:room.seq,
    remote:authorized?{description:call.descriptions[1-role],candidates:call.candidates[1-role]}:null
  };
}

function view(room, role, now = Date.now()) {
  const phase = phases[room.index];
  const player = room.players[role];
  const other = room.players[1 - role];
  const searched = room.searched?.[role] ?? false;
  let round = null;
  if (phase && room.round) {
    const { answer, clue, hint, ...puzzle } = room.round[role];
    round = {
      ...puzzle,
      guide: unlockedGuide(room.round[role], room.hints?.[role] ?? 0),
      partnerClue: searched ? room.round[1 - role].clue : undefined,
      hint: room.hints[role] > 1 ? hint : undefined,
      firstHint: room.hints[role] ? 'سرنخ این قفل در یادداشت همدستت دیده می‌شه. ازش بخواه برات بفرستتش.' : undefined
    };
  }
  const ending = room.ending;
  return {
    code: room.code, role, me: player.name, partner: other?.name ?? null,
    online: !!other && now - other.last < 14000, index: room.index, total: phases.length,
    phase: phase ? { room: phase.room, icon: phase.icon, ...narrativeScene(room,phase), face: phase.face, station: STATIONS[room.index] ?? 'جعبهٔ مشترک' } : null,
    round, storyJournal:narrativeJournal(room), scenePlay:scenePlayView(room), echo:echoView(room,role), film:filmView(room,role), tray:trayView(room,role), director:directorView(room,role), narrative:narrativeView(room,role), hunt: huntView(room,role), survey:surveyView(room,role), workshop:workshopView(room,role), tandem:tandemView(room,role), alternate:altView(room,role), voice: voiceSummary(room), solved: room.solved, linkReady: room.index === LINK_STAGE && room.solved.every(Boolean), confirmations: room.confirmations ?? [false, false], attempts: room.attempts[role], evidence: room.evidence[role],
    secretAvailable: SPECIAL_STAGES.has(room.index), votes: room.votes,
    choices: room.index === phases.length && !ending ? choices : null,
    sharedVotes: room.sharedVotes ?? [false, false],
    ending: ending ? { title: ending[0], text: ending[1], face: ending[2] } : null,
    notebook: room.notebook?.[role] ?? [], board:boardView(room), chat: room.chat, seq: room.seq,
    map: [...new Set(phases.slice(0, room.index + 1).map(phase => phase.room))]
  };
}

const fail = (status, error) => ({ status, body: { error } });
const okay = body => ({ status: 200, body });
const str = value => typeof value === 'string' ? value : '';
const ACTIONS = new Set(['slice-create','slice-join','slice-state','slice-inspect','slice-toggle','slice-pull','slice-set','slice-confirm','slice-share','slice-hint','slice-mark','slice-note','slice-chat','slice-reset','slice-trace-read','slice-trace-share','slice-trace-step','slice-trace-hint','create', 'join', 'state', 'chat', 'search', 'answer', 'hint', 'evidence', 'vote', 'delegate', 'confirm', 'voice', 'voice-state', 'inspect-object', 'send-tool', 'combine-objects', 'unlock-object', 'deep-interact','deep-combine','deep-solve','deep-talk','survey-open','survey-drawer','survey-collect','survey-unlock','workshop-scan','workshop-solve','workshop-talk','workshop-hint','case-inspect','case-share','case-solve','case-vote','case-talk','case-hint','board-add','board-share','board-pin','board-link','board-remove','board-unlink','extra-interact','tandem-share','tandem-move','tandem-confirm','tandem-hint','alt-read','alt-solve','alt-hint','director-hint','scene-mood','scene-gesture','scene-replay','echo-share','echo-tune','echo-hint','echo-talk','film-share','film-cut','film-hint','film-talk','tray-share','tray-place','tray-hint','tray-talk']);

async function processRoom(action, payload, storage) {
  if (!ACTIONS.has(action) || !payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return fail(400, 'درخواست نامعتبر است.');
  }
  if (action.startsWith('slice-')) return processControlRoom(action, payload, storage);
  const accessToken = str(payload.token);
  let code = str(payload.code).trim().toUpperCase();
  if (action === 'create' && !code) code = randomHex(6).toUpperCase();
  if (!CODE_PATTERN.test(code)) return fail(400, 'کد اتاق را بررسی کن.');
  if (action === 'create') {
    const room = newRoom(str(payload.name), code, TOKEN_PATTERN.test(accessToken) ? accessToken : undefined);
    if (await storage.create(room)) return okay({ token: room.players[0].token, state: view(room, 0) });
    const existing = (await storage.read(code))?.room;
    if (!existing?.controlRoomSession && existing?.players[0].token === accessToken) return okay({ token: accessToken, state: view(existing, 0) });
    return fail(409, 'کد اتاق در دسترس نیست. دوباره امتحان کن.');
  }

  for (let retry = 0; retry < 10; retry++) {
    const record = await storage.read(code);
    if (!record || Date.now() - record.room.updated >= ROOM_TTL) return fail(404, 'اتاق پیدا نشد یا مهلت نگهداریش تموم شده.');
    const { room } = record;
    if (room.controlRoomSession && !['voice','voice-state'].includes(action)) return fail(409, 'برای این اتاق از صفحه مرکز نظارت استفاده کن.');
    if (action === 'join') {
      if (room.players[1]?.token === accessToken && accessToken) return okay({ token: accessToken, state: view(room, 1) });
      if (room.players[1] || accessToken === room.players[0].token) return fail(409, 'اتاق پر است. اگر قبلاً عضو شدی، از همان مرورگر ادامه بده.');
      room.players[1] = newPlayer(str(payload.name), TOKEN_PATTERN.test(accessToken) ? accessToken : undefined);
      room.seq++;
      room.updated = Date.now();
      if (await storage.write(record)) return okay({ token: room.players[1].token, state: view(room, 1) });
      continue;
    }

    const role = room.players.findIndex(player => player && player.token === accessToken);
    if (role < 0) return fail(403, 'دسترسی نامعتبر است.');
    if(action==='voice-state')return okay(voiceSignals(room,role));
    if (action === 'state' && Date.now() - room.players[role].last < 5500) return okay(stateResponse(room, role, payload.knownSeq));
    room.players[role].last = room.updated = Date.now();
    if(room.voice && !currentVoice(room))room.voice=null;
    const id = str(payload.requestId);
    if (id && !/^[0-9a-f]{24}$/.test(id)) return fail(400, 'شناسه درخواست نامعتبر است.');
    room.recent ??= [[], []];
    const previous = id && room.recent[role].find(entry => entry.id === id);
    if (previous) return okay(action === 'voice' ? voiceSignals(room, role) : { state: view(room, role), ...previous.result });
    const result = {};
    if (action !== 'state') {
      const before=room.director?directorFingerprint(room,role):null,oldIndex=room.index;
      const error = action==='voice'?voiceChange(room,role,payload):mutate(room,role,action,payload,result);
      if (error) return error;
      if(action!=='voice'&&action!=='director-hint'&&action!=='chat'&&!action.startsWith('slice-')&&!action.startsWith('board-')&&!action.startsWith('scene-')&&!action.endsWith('hint'))directorRecord(room,role,action,result,before,oldIndex);
      if(action!=='voice'||payload.command!=='heartbeat')room.seq++;
      if (id) room.recent[role] = [...room.recent[role].slice(-31), { id, result }];
    }
    if (await storage.write(record)) {
      return action === 'state'
        ? okay(stateResponse(room, role, payload.knownSeq))
        : okay(action==='voice'?voiceSignals(room,role):{ state: view(room, role), ...result });
    }
  }
  return fail(503, 'ارتباط شلوغه. دوباره امتحان کن.');
}


async function processControlRoom(action, payload, storage) {
  const accessToken = str(payload.token);
  let code = str(payload.code).trim().toUpperCase();
  const now = Date.now();
  if (action === 'slice-create') {
    code = code || randomHex(4).slice(0, 7).toUpperCase();
    if (!CODE_PATTERN.test(code)) return fail(400, 'کد اتاق رو بررسی کن.');
    const room = newRoom(str(payload.name), code, TOKEN_PATTERN.test(accessToken) ? accessToken : undefined);
    room.controlRoomSession = true;
    room.controlRoom = controlRoomNew(1 + parseInt(randomHex(2), 16) % 4, parseInt(randomHex(4), 16));
    if (await storage.create(room)) return okay({ code, token: room.players[0].token, role: 0, seq: room.seq, state: controlRoomView(room, 0) });
    const existing = (await storage.read(code))?.room;
    if (existing?.controlRoomSession && existing.controlRoom && existing.players[0].token === accessToken && accessToken) return okay({ code, token: accessToken, role: 0, seq: existing.seq, state: controlRoomView(existing, 0) });
    return fail(409, 'این کد اتاق در دسترس نیست؛ دوباره بساز.');
  }
  if (!CODE_PATTERN.test(code)) return fail(400, 'کد دعوت کامل نیست.');

  for (let retry = 0; retry < 10; retry++) {
    const record = await storage.read(code);
    if (!record || now - record.room.updated >= ROOM_TTL) return fail(404, 'اتاق پیدا نشد یا مهلت نگهداریش تموم شده.');
    const { room } = record;
    if (!room.controlRoomSession || !room.controlRoom) return fail(409, 'این اتاق برای بازی اصلی ساخته شده؛ برای نمونه مرکز نظارت یک اتاق تازه بساز.');

    if (action === 'slice-join') {
      if (room.players[1]?.token === accessToken && accessToken) return okay({ code, token: accessToken, role: 1, seq: room.seq, state: controlRoomView(room, 1) });
      if (room.players[1] || accessToken === room.players[0].token) return fail(409, 'اتاق پره یا با همین مرورگر قبلاً وارد شدی.');
      room.players[1] = newPlayer(str(payload.name), TOKEN_PATTERN.test(accessToken) ? accessToken : undefined);
      room.seq++;
      room.updated = now;
      if (await storage.write(record)) return okay({ code, token: room.players[1].token, role: 1, seq: room.seq, state: controlRoomView(room, 1) });
      continue;
    }

    const role = room.players.findIndex(player => player && player.token === accessToken);
    if (role < 0) return fail(403, 'دسترسی این اتاق معتبر نیست.');
    if (action === 'slice-state') {
      if (now - room.players[role].last >= 5500) {
        room.players[role].last = room.updated = now;
        if (!(await storage.write(record))) continue;
      }
      return okay({ code, role, seq: room.seq, state: controlRoomView(room, role), voice: voiceSummary(room) });
    }

    room.players[role].last = room.updated = now;
    const id = str(payload.requestId);
    if (id && !/^[0-9a-f]{24}$/.test(id)) return fail(400, 'شناسه درخواست نامعتبره.');
    room.recent ??= [[], []];
    const previous = id && room.recent[role].find(entry => entry.id === id);
    if (previous) return okay({ code, role, seq: room.seq, state: controlRoomView(room, role), ...previous.result });
    const result = {};
    const error = controlRoomMutate(room, role, action, payload, result, 1 + parseInt(randomHex(2), 16) % 4, parseInt(randomHex(4), 16));
    if (error) return error;
    room.seq++;
    if (id) room.recent[role] = [...room.recent[role].slice(-31), { id, result }];
    if (await storage.write(record)) return okay({ code, role, seq: room.seq, state: controlRoomView(room, role), ...result });
  }
  return fail(503, 'ارتباط شلوغه. دوباره امتحان کن.');
}

function advance(room) {
  room.index++;
  room.scenePlay=scenePlayNew(room.index);
  if(room.alternateEnabled)room.alternate=altNew(room.index);
  if(room.tandemEnabled)room.tandem=tandemNew(room.index);
  if(room.workshopEnabled)room.workshop=workshopNew(room.index);
  room.round = room.index < phases.length ? makeRound(room.index,narrativeNext(room)?.next) : null;
  if(room.narrativeEnabled)room.narrative=narrativeNew(room.index);
  room.solved = [false, false];
  room.hints = [0, 0];
  room.attempts = [0, 0];
  room.searched = [false, false];
  if(room.hunt) room.hunt=huntNew(!!room.hunt.deep);
  if(room.survey&&room.round){room.survey=surveyNew();surveyInit(room);}
  room.confirmations = [false, false];
}

function stateResponse(room, role, knownSeq) {
  if (Number.isSafeInteger(knownSeq) && knownSeq === room.seq) {
    const other = room.players[1 - role];
    return { unchanged: true, seq: room.seq, online: !!other && Date.now() - other.last < 14000, voice:voiceSummary(room) };
  }
  return { state: view(room, role) };
}

function mutate(room, role, action, payload, result) {
  if (action === 'chat') {
    const text = str(payload.message).trim().slice(0, 360);
    if (!text) return fail(400, 'پیام خالی است.');
    const entry = { role, name: room.players[role].name, text, time: Date.now(), seq: room.seq + 1 };
    if (payload.purpose === 'clue-request') {
      if (!room.round || !room.players[1] || payload.index !== room.index) {
        return fail(409, 'مرحله عوض شده؛ درخواست سرنخ رو برای مرحلهٔ فعلی بفرست.');
      }
      entry.purpose = 'clue-request';
      entry.stage = room.index;
    }
    room.chat = [...room.chat.slice(-59), entry];
    return;
  }
  if (!room.players[1]) return fail(409, 'منتظر نفر دوم باش.');
  if(action.startsWith('board-'))return boardMutate(room,role,action,payload,result);
  if (payload.index !== room.index) return fail(409, 'مرحله عوض شده؛ دوباره امتحان کن.');
  if(action.startsWith('tray-'))return trayMutate(room,role,action,payload,result);
  if(action.startsWith('film-'))return filmMutate(room,role,action,payload,result);
  if(action.startsWith('echo-'))return echoMutate(room,role,action,payload,result);
  if(action.startsWith('scene-'))return scenePlayMutate(room,role,action,payload);
  if(action==='director-hint')return directorMutate(room,role,payload);
  if(action.startsWith('alt-'))return altMutate(room,role,action,payload,result);
  if(action.startsWith('tandem-'))return tandemMutate(room,role,action,payload,result);
  if(action==='send-tool'&&room.hunt?.deep?.solved[role]&&!tandemReady(room))return fail(409,'اول دستگاه مشترک را با همدستت فعال کن.');
  if(action.startsWith('case-'))return narrativeMutate(room,role,action,payload,result);
  if(action.startsWith('workshop-'))return workshopMutate(room,role,action,payload,result);
  if(action==='send-tool'&&room.hunt?.deep?.solved[role]&&!workshopReady(room,role))return fail(409,'اول دستگاه ویژه این مرحله را کامل کن.');
  if(action.startsWith('survey-'))return surveyMutate(room,role,action,payload,result);
  if(action==='send-tool'&&room.hunt?.deep?.solved[role]&&!surveyReady(room,role))return fail(409,'اول بررسی نمای جانبی و بایگانی را کامل کن.');
  if (action.startsWith('deep-')||['inspect-object','send-tool','combine-objects','unlock-object','extra-interact'].includes(action)) return huntMutate(room,role,action,payload,result);
  if (action === 'search' && room.round) {
    if(room.hunt) return fail(400,'سرنخ را با ترکیب اشیا پیدا کن.');
    room.searched ??= [false, false];
    room.notebook ??= [[], []];
    if (!room.searched[role]) {
      room.searched[role] = true;
      room.notebook[role].push({ stage: room.index + 1, title: STATIONS[room.index] ?? 'جعبهٔ مشترک', text: room.round[1 - role].clue });
    }
  } else if (action === 'answer' && room.round) {
    if(room.hunt&&!room.hunt.combined.every(Boolean))return fail(409,'هر دو نفر باید میز کارشان را کامل کنند.');
    const puzzle = room.round[role];
    result.correct = room.solved[role] || normalize(payload.answer, puzzle.kind) === puzzle.answer;
    if (!result.correct) {
      room.attempts[role]++;
    } else {
      room.solved[role] = true;
      if (room.solved.every(Boolean) && room.index !== LINK_STAGE) advance(room);
    }
  } else if (action === 'confirm' && room.index === LINK_STAGE && room.solved.every(Boolean)) {
    room.confirmations ??= [false, false];
    room.confirmations[role] = true;
    if (room.confirmations.every(Boolean)) advance(room);
  } else if (action === 'hint' && room.round) {
    const current = room.hints[role];
    // Older clients can still request the original two hints.
    const level = payload.level ?? Math.min(2, current + 1);
    if (!Number.isInteger(level) || level < 1 || level > GUIDE_LIMIT || level > current + 1) {
      return fail(400, 'راهنما رو پله‌پله جلو ببر.');
    }
    if (level === GUIDE_LIMIT && payload.confirmSolution !== true) {
      return fail(400, 'برای دیدن راه‌حل کامل تأیید کن.');
    }
    room.hints[role] = Math.max(current, level);
  } else if (action === 'evidence' && SPECIAL_STAGES.has(room.index)) {
    room.evidence[role] = true;
    room.notebook ??= [[], []];
    if (!room.notebook[role].some(entry => entry.evidence)) room.notebook[role].push({ evidence: true, stage: room.index + 1, title: 'یادداشت اضافه' });
  } else if (room.index === phases.length && !room.ending && (action === 'vote' || action === 'delegate')) {
    room.sharedVotes ??= [false, false];
    if (action === 'vote') {
      if (!choices.some(choice => choice.id === payload.choice)) return fail(400, 'انتخاب نامعتبر است.');
      room.sharedVotes[role] = false;
      room.votes[role] = payload.choice;
    } else {
      if (!room.votes[1 - role]) return fail(400, 'همدستت هنوز انتخابی نکرده.');
      room.sharedVotes[role] = true;
      room.votes[role] = room.votes[1 - role];
    }
    if (room.votes[0] && room.votes[0] === room.votes[1]) {
      room.ending = narrativeEnding(room,endings[room.votes[0] + Number(room.evidence.every(Boolean)||(room.narrativeHistory||[]).filter(h=>h.choice==='trace').length>=2)]);
    }
  } else {
    return fail(400, 'عملیات نامعتبر است.');
  }
}

function allowRequest(buckets, key, action, now = Date.now()) {
  const group = ['create', 'join', 'slice-create', 'slice-join'].includes(action) ? 'admission' : 'play';
  const limit = group === 'admission' ? 45 : 360;
  if (buckets.size > 2000) {
    for (const [id, bucket] of buckets) if (bucket.until < now) buckets.delete(id);
    if (buckets.size > 4000) return false;
  }
  const id = group + ':' + key;
  let bucket = buckets.get(id);
  if (!bucket || bucket.until < now) {
    bucket = { until: now + 60000, count: 0 };
    buckets.set(id, bucket);
  }
  return ++bucket.count <= limit;
}

module.exports = { processRoom, view, allowRequest, ROOM_TTL };
