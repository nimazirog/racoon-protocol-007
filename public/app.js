const $ = selector => document.querySelector(selector);
const app = $('#app');
let session = null, state = null, phaseKey = '', screen = 'intro';
let selection = [], digits = [0,0,0,0], rings = [0,0,0], textValue = '';
let matrix = [], freq = [0,0,0], sound = false, audioCtx = null;
let poll = null, busy = false, toastTimer;
let connectionMode = 'connected', transportSuccess = 0;

const voice = new RoomVoice(api,()=>session&&state?{...session,role:state.role}:null);
window.addEventListener('pagehide',()=>{
  if(voice.stream||voice.pending)voice.hangup('',{notify:true});
});

function tone(type='tap'){if(sound)void RaccoonFoley.play(type)}
function toggleSound(){sound=!sound;RaccoonFoley.setEnabled(sound);try{localStorage.setItem('raccoonSound',sound?'1':'0')}catch{};document.querySelectorAll('.sound-toggle').forEach(e=>{e.textContent=sound?'♪ صدا روشن':'♪ صدا خاموش';e.setAttribute('aria-pressed',String(sound))});tone()}
try{sound=localStorage.getItem('raccoonSound')==='1'}catch{}
RaccoonFoley.setEnabled(sound);
const soundButton=()=>`<button class="small ghost sound-toggle" aria-pressed="${sound}">${sound?'♪ صدا روشن':'♪ صدا خاموش'}</button>`;
function bindSound(){document.querySelectorAll('.sound-toggle').forEach(b=>b.onclick=toggleSound)}
const locations = {
  'ورودی عمارت': {art:'hall', spot:[84,63]},
  'مرکز نظارت': {art:'control', spot:[52,57]},
  'آشپزخانه': {art:'kitchen', spot:[56,59]},
  'سینمای مخفی': {art:'cinema', spot:[86,56]},
  'گاوصندوق شیرینی': {art:'vault', spot:[61,63]},
  'آزمایشگاه آبی': {art:'lab', spot:[59,53]},
  'مخفیگاه': {art:'hideout', spot:[44,53]},
  'محموله ۰۰۷': {art:'final', spot:[20,76]}
};
const roomView = room => locations[room] ?? locations['ورودی عمارت'];
function scene(phase, searched) {
  const {art, spot} = roomView(phase.room);
  return `<figure class="scene">
    <img class="scene-art" src="${RaccoonArt.roomAsset(art)}" alt="نمای ${esc(phase.room)}" width="883" height="439" decoding="async">
    <button id="inspect" class="hotspot ${searched?'found':''}" style="--x:${spot[0]}%;--y:${spot[1]}%" aria-label="بررسی ${esc(phase.station)}" title="${esc(phase.station)}"><span aria-hidden="true">${searched?'✓':'⌕'}</span></button>
    <figcaption><span>${esc(phase.room)}</span><button type="button" class="scene-zoom" id="scene-zoom" aria-label="بزرگ‌نمایی صحنه">⤢</button></figcaption>
  </figure>`;
}
const mobile = window.matchMedia('(max-width: 760px)');
let mobileTab = 'story', previousChat = null, unread = 0;
const tabNames = [
  {id:'story', label:'صحنه', icon:'⌕'},
  {id:'puzzle', label:'قفل', icon:'◇'},
  {id:'messages', label:'چت', icon:'◌'},
  {id:'journal', label:'دفترچه', icon:'▤'}
];

const guideTitles = ['راهنمای دور', 'روش حل', 'قدم اول', 'نزدیک به جواب', 'راه‌حل کامل'];
let guideOpen = false;
let confirmGuide = false;
let guidePending = false;
let chapterChanged = false;
let requestingClue = false;
let clueRequestAck = null;

function guideMarkup() {
  return `<dialog id="guide-dialog" class="guide-dialog" aria-labelledby="guide-title">
    <div class="row spread guide-heading"><h2 id="guide-title">راهنمای راکون</h2><button id="guide-close" type="button" class="ghost small">بستن</button></div>
    <div id="guide-content"></div>
  </dialog>`;
}

function bindGuide() {
  const dialog=$('#guide-dialog');
  if(!dialog)return;
  document.querySelectorAll('[data-open-guide]').forEach(button=>button.onclick=openGuide);
  $('#guide-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if(!dialog.isConnected)return;
    guideOpen=false;
    confirmGuide=false;
  });
  if(guideOpen)openGuide();
}

function openGuide() {
  const dialog=$('#guide-dialog');
  if(!dialog)return;
  guideOpen=true;
  renderGuide();
  if(!dialog.open)dialog.showModal();
}

function guideContext(s) {
  if(!s.partner)return 'لینک دعوت رو برای همدستت بفرست. وقتی وارد اتاق شد، قفل اول و راهنماهای مخصوصش در دسترس می‌شن.';
  if(s.linkReady)return 'هر کدومتون یک کلید اتصال دارین. هر دو باید «اتصال مدار من» رو بزنین تا مسیر باز بشه.';
  if(!s.phase)return 'هر نفر می‌تونه خودش انتخاب کنه یا انتخاب همدستش رو بپذیره. اگر انتخاب‌هاتون فرق داره، هنوز می‌تونین عوضش کنین.';
  if(s.solved[s.role])return 'قفل تو باز شده. به صحنه برگرد و سرنخی که برای قفل همدستته براش بخون یا بفرست.';
  return '';
}

function renderGuide() {
  const content=$('#guide-content');
  if(!content||!state)return;
  const context=guideContext(state);
  if(context){content.innerHTML=`<p class="guide-context">${esc(context)}</p>`;return;}
  const entries=state.round.guide ?? [];
  const count=entries.length;
  const next=guideTitles[count];
  const rendered=`<p class="guide-intro">${count?'هر وقت خواستی پلهٔ بعدی رو بگیر.':'از یه اشارهٔ کوچیک شروع کن. گرفتن راهنما جریمه نداره.'}</p>
    <ol class="guide-levels" aria-label="پله‌های راهنما">${guideTitles.map((title,index)=>`<li class="${index<count?'seen':index===count?'next':''}" ${index===count?'aria-current="step"':''}><span aria-hidden="true">${fa(index+1)}</span><span>${title}</span></li>`).join('')}</ol>
    <div class="guide-entries" aria-live="polite">${entries.map((text,index)=>`<details data-guide-step="${index+1}" ${index===count-1?'open':''}><summary>${guideTitles[index]}</summary><p dir="auto">${esc(text)}</p></details>`).join('')}</div>
    ${next?(confirmGuide?`<div class="guide-confirm"><p>این پله جواب قفل خودت رو کامل نشون می‌ده. می‌خوای ببینیش؟</p><div class="row"><button id="guide-reveal" class="primary" ${guidePending?'disabled':''}>آره، راه‌حل رو نشون بده</button><button id="guide-cancel" class="ghost">هنوز خودم امتحان می‌کنم</button></div></div>`:`<button id="guide-more" class="primary full" ${guidePending?'disabled':''}>${guidePending?'در حال گرفتن راهنما…':count===0?'گرفتن راهنمای دور':count===4?'دیدن راه‌حل کامل':'راهنمای نزدیک‌تر · '+next}</button>`):''}`;
  if(content.dataset.rendered===rendered)return;
  content.dataset.rendered=rendered;
  content.innerHTML=rendered;
  $('#guide-more')?.addEventListener('click',()=>{
    if(count===4){confirmGuide=true;renderGuide();$('#guide-cancel')?.focus();return;}
    requestGuide(count+1);
  });
  $('#guide-cancel')?.addEventListener('click',()=>{confirmGuide=false;renderGuide();$('#guide-more')?.focus();});
  $('#guide-reveal')?.addEventListener('click',()=>requestGuide(5,true));
}

async function requestGuide(level, confirmSolution=false) {
  if(guidePending||busy)return;
  guidePending=true;
  renderGuide();
  if(await action('hint',{level,confirmSolution}))confirmGuide=false;
  guidePending=false;
  if(guideOpen){
    renderGuide();
    document.querySelector('.guide-entries details[open] summary')?.focus({preventScroll:true});
  }
}

function updateTeam() {
  const status=$('#team-status');
  const s=state;
  if(!status||!s)return;
  const labels=[s.role,1-s.role].map(role=>{
    if(s.linkReady)return s.confirmations[role]?'وصل شد':'منتظر اتصال';
    if(s.solved[role])return 'قفل باز شد';
    return 'در حال حل';
  });
  const html=labels.map((label,index)=>`<span class="team-seat ${label==='قفل باز شد'||label==='وصل شد'?'done':''}"><span>${index===0?'تو':'همدستت'}</span><strong>${label}</strong></span>`).join('');
  if(status.dataset.team===html)return;
  status.dataset.team=html;
  status.innerHTML=html;
}

function updateClueRequest() {
  const button=$('#ask-clue');
  if(!button||!state)return;
  const waiting=clueRequestAck?.code===state.code && clueRequestAck.index===state.index && clueRequestAck.until>Date.now();
  button.disabled=requestingClue||waiting;
  button.textContent=requestingClue?'در حال فرستادن درخواست…':waiting?'✓ درخواست فرستاده شد':'درخواست سرنخ از همدست';
}

async function askForClue() {
  if(requestingClue||!state)return;
  const {code,index}=state;
  requestingClue=true;
  updateClueRequest();
  const sent=await action('chat',{message:'سرنخ این مرحله رو برام می‌فرستی؟',purpose:'clue-request',index});
  requestingClue=false;
  if(sent&&state?.code===code&&state.index===index){
    clueRequestAck={code,index,until:Date.now()+12000};
    setTimeout(updateClueRequest,12000);
  }
  updateClueRequest();
}

function panelNav() {
  return `<nav class="game-nav" aria-label="بخش‌های بازی">${tabNames.map(tab=>`<button data-panel="${tab.id}" aria-controls="${tab.id}"><span class="nav-icon" aria-hidden="true">${tab.icon}</span><span>${tab.label}</span>${tab.id==='messages'?'<span class="unread" hidden id="unread"></span>':''}</button>`).join('')}</nav>`;
}

mobile.addEventListener?.('change',()=>{if(screen==='game')showPanel(mobileTab);});
window.addEventListener('online',()=>{if(screen==='game'&&session){setConnectionMode('recovering');startPoll(true);}});
window.addEventListener('offline',()=>{if(screen==='game'&&session){stopPoll();setConnectionMode('offline');}});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&screen==='game'&&session)startPoll(true);
});

function showPanel(panel, scroll=false) {
  const board=$('.game-grid');
  if(!board)return;
  mobileTab=panel;
  board.dataset.active=panel;
  if(panel==='messages' || !mobile.matches)unread=0;
  if(panel==='journal' && scroll && mobile.matches){
    notebookOpen=true;
    const notebook=$('#notebook');
    if(notebook)notebook.open=true;
  }
  for(const button of document.querySelectorAll('[data-panel]')){
    if(button.dataset.panel===panel) button.setAttribute('aria-current','true');
    else button.removeAttribute('aria-current');
  }
  updateUnread();
  if(scroll){
    const target=document.getElementById(panel);
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'start',behavior:'instant'});
  }
}

function updateUnread(){
  const badge=$('#unread');
  if(!badge)return;
  badge.hidden=!unread;
  badge.textContent=fa(Math.min(unread,99));
}

function showSceneZoom(phase) {
  const dialog=$('#scene-dialog');
  if(!dialog?.showModal)return;
  const image=dialog.querySelector('img');
  const current=$('.scene-art');
  image.src=current.currentSrc||current.src;
  image.alt=current.alt;
  dialog.querySelector('h2').textContent=phase.room;
  dialog.showModal();
}
const randomId = size => Array.from(crypto.getRandomValues(new Uint8Array(size)), byte => byte.toString(16).padStart(2,'0')).join('');
const latinDigits = value => String(value ?? '').replace(/[۰-۹٠-٩]/g,digit=>{
  const code=digit.codePointAt(0);
  return String(code-(code>=0x6f0?0x6f0:0x660));
});
function parseRoomCode(value) {
  let text=String(value??'').trim();
  if(/^https?:\/\//i.test(text)){
    try{
      const link=new URL(text);
      if(link.origin!==location.origin)return '';
      text=link.searchParams.get('room')??'';
    }catch{return '';}
  }
  const code=latinDigits(text).replace(/[\s\u200e\u200f-]/g,'').toUpperCase();
  return /^(?:[0-9A-F]{7}|[0-9A-F]{12})$/.test(code)?code:'';
}
function setRoomAddress(code) {
  const url=new URL(location.href);
  url.searchParams.delete('room');
  url.searchParams.delete('lobby');
  if(code)url.searchParams.set('room',code);
  else url.searchParams.set('lobby','1');
  history.replaceState(null,'',url);
}
let pendingEntry = null, notebookOpen = false, mirrors = [0,0,0,0];
function inviteLink(code) { return new URL('/?room='+encodeURIComponent(code),location.origin).href; }
function restoreEntry() { try { return JSON.parse(localStorage.getItem('raccoonPending')||'null'); } catch { return null; } }
function saveEntry(entry) { try { if(entry) localStorage.setItem('raccoonPending',JSON.stringify(entry)); else localStorage.removeItem('raccoonPending'); } catch {} }


const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),fa=s=>String(s).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]),asset=s=>'/assets/'+s+'.webp';
function toast(s){let e=$('#toast');e.textContent=s;e.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove('show'),2800)}
function loadLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function writeLocal(key,value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key,JSON.stringify(value));
  } catch {}
}
function roomSessions() {
  const saved=loadLocal('raccoonRooms',[]);
  return Array.isArray(saved)?saved.filter(entry=>parseRoomCode(entry?.code)===entry?.code && /^[a-f0-9]{48}$/.test(entry?.token??'')):[];
}
function remember(identity) {
  writeLocal('raccoon007',identity);
  writeLocal('raccoonRooms',[identity,...roomSessions().filter(entry=>entry.code!==identity.code)].slice(0,10));
}
function forget(identity) {
  if (!identity) return;
  const last=loadLocal('raccoon007',null);
  if(last?.code===identity.code && last.token===identity.token) writeLocal('raccoon007',null);
  writeLocal('raccoonRooms',roomSessions().filter(entry=>entry.code!==identity.code || entry.token!==identity.token));
}
function draftKey(identity=session) {
  return identity ? 'raccoonDraft:'+identity.code+':'+(state?.role??0) : '';
}
function persistDraft() {
  if(!session||!state?.round)return;
  writeLocal(draftKey(),{index:state.index,selection,digits,rings,textValue,matrix,freq,mirrors});
}
function restoreDraft() {
  const draft = loadLocal(draftKey(),null);
  selection=[];digits=[0,0,0,0];rings=[0,0,0];textValue='';freq=[0,0,0];mirrors=[0,0,0,0];
  matrix=state.round?.kind==='matrix'?[...state.round.start]:[];
  if(draft?.index!==state.index || !state.round)return;
  const bounded = (values,length,maximum) => Array.isArray(values) && values.length===length &&
    values.every(value=>Number.isInteger(value)&&value>=0&&value<=maximum);
  if(Array.isArray(draft.selection))selection=draft.selection.slice(0,16).filter(value=>typeof value==='number'||typeof value==='string');
  if(bounded(draft.digits,4,9))digits=draft.digits;
  if(bounded(draft.rings,3,7))rings=draft.rings;
  if(bounded(draft.matrix,9,1))matrix=draft.matrix;
  if(bounded(draft.freq,3,9))freq=draft.freq;
  if(bounded(draft.mirrors,4,1))mirrors=draft.mirrors;
  if(typeof draft.textValue==='string')textValue=draft.textValue.slice(0,12);
}
function mutationKey(identity=session) { return identity?'raccoonRequest:'+identity.code:''; }
let retryMemory={key:'',entries:[]};
function saveRetries(identity,entries){
  const key=mutationKey(identity);
  retryMemory={key,entries};
  writeLocal(key,entries.length?entries:null);
}
function retryLedger(identity) {
  const key=mutationKey(identity);
  const saved=loadLocal(key,retryMemory.key===key?retryMemory.entries:[]);
  // Migrate the request ID written by older clients if a response was lost during an update.
  if(Array.isArray(saved))return saved.filter(entry=>typeof entry?.key==='string' && typeof entry?.id==='string');
  return typeof saved?.key==='string' && typeof saved?.id==='string'?[saved]:[];
}
function mutationPayload(name,data,index) {
  if(name==='chat'&&data.purpose!=='clue-request')return data;
  return {index,...data};
}
function retryKey(name,payload){
  const keyPayload={...payload};
  if(name==='chat'&&payload.purpose!=='clue-request')delete keyPayload.index;
  return JSON.stringify([name,keyPayload]);
}
function sendId(name,payload,identity){
  const key=retryKey(name,payload);
  const records=retryLedger(identity);
  const prior=records.find(entry=>{
    if(entry.key===key)return true;
    try{
      const [oldName,oldPayload]=JSON.parse(entry.key);
      return retryKey(oldName,oldPayload)===key;
    } catch {return false;}
  });
  const entry=prior??{key,id:randomId(12)};
  if(!prior)saveRetries(identity,[entry,...records].slice(0,12));
  return entry.id;
}
function clearRetry(id,identity){
  const next=retryLedger(identity).filter(entry=>entry.id!==id);
  saveRetries(identity,next);
}
function chatKey() { return state?'raccoonChat:'+state.code+':'+state.role:''; }
async function api(action,data={}, identity=session, cancellation=null) {
  const controller = new AbortController();
  const abort=()=>controller.abort();
  if(cancellation?.aborted)abort();
  else cancellation?.addEventListener('abort',abort,{once:true});
  const timeout = setTimeout(()=>controller.abort(),9000);
  try {
    const res = await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...identity,...data}),signal:controller.signal});
    let result;
    try { result = await res.json(); } catch { throw new Error('پاسخ سرور قابل دریافت نیست.'); }
    if (!res.ok) {
      const error = new Error(result.error||'خطای اتصال');
      error.status = res.status;
      throw error;
    }
    return result;
  } catch (error) {
    if (error.status) throw error;
    throw new Error('ارتباط برقرار نشد. دوباره امتحان کن.');
  } finally { clearTimeout(timeout); cancellation?.removeEventListener('abort',abort); }
}
async function copyInvite() {
  const url = inviteLink(state.code);
  try { await navigator.clipboard.writeText(url); toast('لینک کپی شد'); }
  catch {
    const field = $('#invite-url');
    if (field) { field.hidden = false; field.focus(); field.select(); }
    else toast('برای اشتراک، کد اتاق را برای همدستت بفرست.');
  }
}
function setButtons(disabled) {
  document.querySelectorAll('#create,#join,#resume,[data-saved-room],#back-to-lobby,#leave').forEach(button=>button.disabled=disabled);
}

function intro(){screen='intro';app.innerHTML=`<section class="intro panel stack appear"><div class="row spread"><div class="eyebrow">A RACCOON ADVENTURE</div>${soundButton()}</div><img id="rac" src="${asset('intro')}" alt="راکون شیطون" tabindex="0" role="button"><h1>موهیهیهیهیهیهیهی</h1><p>بیا تا یچیز در گوشت بگم...</p><button class="primary" id="next">بگو ببینم 👀</button><span class="muted">یه ماجرای دونفره، با یه مظنون پشمالو.</span></section>`;let r=$('#rac');function laugh(){tone('laugh');r.classList.remove('giggle');void r.offsetWidth;r.classList.add('giggle')}r.onclick=laugh;r.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();laugh()}};$('#next').onclick=whisper;bindSound()}
function whisper(){app.innerHTML=`<section class="intro panel stack appear"><div class="eyebrow">CASE FILE / 007</div><img src="${asset('whisper')}" alt="راکون در حال راز گفتن"><h1>یه خرابکاری کوچولو کردم...</h1><p>البته از نظر قانونی هنوز ثابت نشده. 🌚</p><p class="muted">برای جمع کردن این قضیه، به دو نفر نیاز دارم.</p><button class="primary" id="next">باشه، بریم</button></section>`;$('#next').onclick=lobby}
function lobby() {
  RaccoonExperience.sceneRoom(null);
  screen='lobby';
  stopPoll();
  const invite=parseRoomCode(new URLSearchParams(location.search).get('room'));
  const saved=roomSessions();
  app.innerHTML=`<section class="lobby panel stack appear">
    <div class="eyebrow">RACCOON PROTOCOL • 007</div>
    <h1>ورود به عمارت آبی</h1>
    <details class="how-to-play"><summary>قبل از شروع؛ چطور دونفره بازی کنیم؟</summary>
      <ol><li>یک نفر «ساخت اتاق خصوصی» را می‌زند و لینک دعوت را می‌فرستد.</li>
      <li>نفر دوم لینک را روی گوشی و مرورگر خودش باز می‌کند.</li>
      <li>هر نفر سرنخ متفاوتی می‌بیند؛ با چت یا تماس صوتی اطلاعات را با هم ترکیب کنید.</li>
      <li>اگر گیر کردید، راهنما از اشارهٔ دور تا راه‌حل کامل مرحله‌به‌مرحله باز می‌شود.</li></ol>
      <p>زمان‌سنج اجباری یا جریمهٔ حدس اشتباه ندارید؛ هر وقت خواستید مکث کنید.</p>
    </details>
    <label class="fields">اسم یا لقب<input id="name" maxlength="24" placeholder="مثلاً کارآگاه" autocomplete="nickname"></label>
    <button id="create" class="primary full">ساخت اتاق خصوصی</button>
    <a class="control-room-entry" href="/control-room.html">ماجراجویی مستقل · مرکز نظارت ←</a>
    <div class="divider"></div>
    <form id="join-form" class="stack">
      <label class="fields">لینک یا کد دعوت<input class="code" id="code" maxlength="512" value="${esc(invite)}" placeholder="لینک یا کد رو اینجا بچسبون" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <button id="join" class="full" type="submit">ورود به اتاق</button>
    </form>
    ${saved.length?`<section class="saved-rooms stack"><h2>ادامهٔ اتاق‌های قبلی</h2>${saved.map(entry=>`<button class="ghost saved-room" data-saved-room="${esc(entry.code)}">ادامهٔ بازی <bdi dir="ltr">${esc(entry.code)}</bdi></button>`).join('')}</section>`:''}
  </section>`;
  $('#create').onclick=()=>enter('create');
  const input=$('#code');
  input.onpaste=event=>{
    const code=parseRoomCode(event.clipboardData?.getData('text'));
    if(!code)return;
    event.preventDefault();
    input.value=code;
  };
  $('#join-form').onsubmit=event=>{event.preventDefault();enter('join');};
  document.querySelectorAll('[data-saved-room]').forEach(button=>button.onclick=()=>{
    input.value=button.dataset.savedRoom;
    enter('join',{savedOnly:true});
  });
}

function activateRoom(identity, snapshot) {
  session=identity;
  connectionMode='connected';transportSuccess++;
  remember(identity);
  setRoomAddress(identity.code);
  pendingEntry=null;
  saveEntry(null);
  receive(snapshot,true);
  startPoll();
}

async function enter(action,{savedOnly=false}={}) {
  if (busy) return;
  const name = $('#name').value.trim() || 'کارآگاه';
  const code = action === 'join' ? parseRoomCode($('#code').value) : '';
  if(action==='join'&&!code){toast('لینک یا کد کامل این بازی رو وارد کن.');$('#code').focus();return;}
  pendingEntry ??= restoreEntry();
  if (pendingEntry?.action !== action || (code && pendingEntry.code !== code)) {
    pendingEntry={action,name,code:code||randomId(6).toUpperCase(),token:randomId(24)};
    saveEntry(pendingEntry);
  }
  busy=true;
  setButtons(true);
  try {
    const prior=action==='join'&&roomSessions().find(entry=>entry.code===code);
    if(prior){
      try {
        const cached=await api('state',{},prior);
        activateRoom(prior,cached.state);
        return;
      } catch(error) {
        if(![403,404].includes(error.status))throw error;
        forget(prior);
        if(savedOnly){lobby();throw error;}
      }
    }
    const result = await api(action,pendingEntry,null);
    activateRoom({code:result.state.code,token:result.token},result.state);
  } catch (error) {
    if (error.status && error.status < 500 && error.status !== 429) { pendingEntry=null; saveEntry(null); }
    toast(error.message);
  } finally { busy=false; setButtons(false); }
}
let pollController=null, pollFailures=0, pollingGeneration=0;
function stopPoll(){
  clearTimeout(poll);poll=null;pollingGeneration++;
  pollController?.abort();pollController=null;
}
function setConnectionMode(mode){
  connectionMode=mode;
  updatePresence();
}
function markConnected(){
  transportSuccess++;
  pollFailures=0;
  setConnectionMode(navigator.onLine===false?'offline':'connected');
}
function retryConnection(){
  if(!session||screen!=='game')return;
  if(navigator.onLine===false){setConnectionMode('offline');return;}
  setConnectionMode('recovering');startPoll(true);
}
function startPoll(immediate=false) {
  stopPoll();
  if(navigator.onLine===false){setConnectionMode('offline');return;}
  const generation=pollingGeneration, identity=session;
  const current=()=>session===identity && generation===pollingGeneration && screen==='game';
  function schedule(ms){if(current())poll=setTimeout(tick,ms);}
  async function tick() {
    if(!current())return;
    if(navigator.onLine===false){setConnectionMode('offline');return;}
    if(busy){schedule(250);return;}
    const controller=new AbortController();pollController=controller;updatePresence();
    const successAtStart=transportSuccess;
    try {
      const result=await api('state',{knownSeq:state?.seq},identity,controller.signal);
      if(!current()||controller.signal.aborted)return;
      markConnected();
      if(result.unchanged){
        if(state?.seq===result.seq){state.online=result.online;updatePresence();RaccoonDirector.render(state);voice.update(result.voice??null,result.seq);}
      }else receive(result.state);
    } catch(error) {
      if(!current()||controller.signal.aborted)return;
      if([403,404].includes(error.status)){leave();toast(error.message);return;}
      if(successAtStart===transportSuccess){pollFailures++;setConnectionMode(navigator.onLine===false?'offline':'recovering');}
    } finally {if(pollController===controller){pollController=null;updatePresence();}}
    schedule(document.hidden?6500:Math.min(8500,1600*(1+pollFailures)));
  }
  schedule(immediate?0:1100);
}
function receive(s,force=false){if(!s)return;if(!force&&state&&s.seq<state.seq)return;let old=state;state=s;voice.update(s.voice??null,s.seq);let k=s.code+':'+s.index+':'+!!s.partner+':'+!!s.ending;if(force||phaseKey!==k){
  if(old?.index!==s.index)confirmGuide=false;
  chapterChanged=Boolean(old?.code===s.code && old.phase && s.phase && old.phase.room!==s.phase.room);
  phaseKey=k;restoreDraft();if(screen==='paused'&&!force)return;render();return}if(screen==='paused')return;if(old&&old.seq!==s.seq){if(old.round?.partnerClue!==s.round?.partnerClue||JSON.stringify(old.hunt)!==JSON.stringify(s.hunt)||JSON.stringify(old.survey)!==JSON.stringify(s.survey)||JSON.stringify(old.workshop)!==JSON.stringify(s.workshop)||JSON.stringify(old.tandem)!==JSON.stringify(s.tandem)||JSON.stringify(old.alternate)!==JSON.stringify(s.alternate)||JSON.stringify(old.narrative)!==JSON.stringify(s.narrative)||JSON.stringify(old.board?.items.filter(n=>n.object!==undefined))!==JSON.stringify(s.board?.items.filter(n=>n.object!==undefined)))drawStory();updateNotebook();updateDynamic();if(old.hunt?.gate!==s.hunt?.gate||old.solved?.[s.role]!==s.solved?.[s.role]||old.evidence!==s.evidence||old.linkReady!==s.linkReady||String(old.confirmations)!==String(s.confirmations)||String(old.votes)!==String(s.votes))drawPuzzle();if(guideOpen)renderGuide()}else updatePresence()}
function updatePresence(){
  if(!state)return;
  const banner=$('#network-status'), label=$('#network-label'), retry=$('#network-retry');
  if(banner&&label&&retry){
    banner.hidden=connectionMode==='connected';
    const message=connectionMode==='offline'?'اینترنت قطع است؛ انتخاب‌هات حفظ می‌شن.':'ارتباط با بازی در حال بازیابی است؛ انتخاب‌هات حفظ می‌شن.';
    if(label.textContent!==message)label.textContent=message;
    retry.disabled=connectionMode==='offline'||!!pollController;
  }
  const badge=$('#connection');
  if(!badge)return;
  const known=connectionMode==='connected';
  const text=known?(state.partner?(state.online?state.partner+' آنلاین':state.partner+' در انتظار اتصال'):'منتظر نفر دوم'):'وضعیت همدست نامشخص';
  const status=text+':'+(known&&state.online);
  if(badge.dataset.status===status)return;
  badge.dataset.status=status;
  badge.innerHTML=`<span class="dot ${known&&state.online?'on':''}" aria-hidden="true"></span>${esc(text)}`;
}
function connectionBanner(){return `<div id="network-status" class="network-status" hidden><span id="network-label" role="status" aria-live="polite"></span><button type="button" class="small ghost" id="network-retry">اتصال مجدد</button></div>`;}
function bindConnection(){const retry=$('#network-retry');if(retry)retry.onclick=retryConnection;updatePresence();}
function render(){let s=state;screen='game';if(s.ending||!s.partner||!s.phase)RaccoonExperience.sceneRoom(null);const focused=document.activeElement?.id;if(s.ending){app.innerHTML=`<section class="ending panel stack appear"><div class="eyebrow">CASE CLOSED</div><img src="${asset(s.ending.face)}" alt="راکون"><h1>${esc(s.ending.title)}</h1><p>${esc(s.ending.text)}</p><div class="ending-summary"><span><strong>${fa(s.total)}</strong> قفل دونفره</span><span><strong>${fa(s.map.length)}</strong> صحنهٔ کشف‌شده</span></div><section class="voice-bar" id="room-voice" aria-label="تماس صوتی"></section><div id="director-recap"></div>${connectionBanner()}<button class="primary" id="new">بازی تازه</button><button class="ghost" id="leave">بازگشت به ورودی</button></section>`;$('#new').onclick=backToLobby;$('#leave').onclick=backToLobby;RaccoonDirector.recap(s);voice.render();bindConnection();return}
app.innerHTML=`
<header class="header stack">
  <div class="row spread"><span class="eyebrow">RACCOON / 007</span><span class="tag" id="connection" role="status"></span></div>
  ${connectionBanner()}
  <div class="row spread"><h1>${s.partner?(s.phase?esc(s.phase.room):'آخرین تصمیم'):'اتاق خصوصی'}</h1><span class="tag">${s.role===0?'بازیکن ۱':'بازیکن ۲'}</span></div>
  <div class="progress" role="progressbar" aria-label="پیشرفت پرونده" aria-valuenow="${s.index}" aria-valuemax="${s.total}"><i style="width:${100*s.index/s.total}%"></i></div>
  <div class="row spread muted"><span>${fa(s.index)} / ${fa(s.total)} قفل مشترک</span><div class="row">${soundButton()}<button class="small ghost guide-trigger" data-open-guide>راهنما</button><button class="small ghost" id="exit">مکث</button></div></div>
  ${s.phase&&s.partner?'<div id="team-status" class="team-status" aria-label="وضعیت حل قفل"></div>':''}
  ${s.partner?'<section class="voice-bar" id="room-voice" aria-label="تماس صوتی"></section>':''}
</header>
<div class="game-grid ${s.partner?'has-partner':''}">
  <section class="story stack ${chapterChanged?'chapter-arrival':''}" id="story" tabindex="-1" aria-label="صحنه"></section>
  <section class="panel puzzle stack" id="puzzle" tabindex="-1" aria-label="قفل"></section>
  <section class="panel stack" id="messages" tabindex="-1" aria-label="چت">
    <h2>پیام‌ها</h2>
    <div class="chat" id="chat" role="log" aria-live="polite" aria-label="پیام‌های اتاق"></div>
    <form class="chat-form" id="chatForm"><input id="msg" maxlength="300" placeholder="پیام یا سرنخت رو بنویس…" aria-label="پیام"><button type="submit">ارسال</button></form>
  </section>
  <section class="panel stack" id="journal" tabindex="-1" aria-label="دفترچه">
    <details id="notebook"><summary>دفترچه و کیف اشیا</summary><div id="notes"></div></details><div id="shared-board"></div><div id="director-recap"></div>
    <div class="map" aria-label="مسیر کشف‌شده">${s.map.map(x=>`<span>${esc(x)}</span>`).join('')}</div>
  </section>
</div>
<footer class="footer muted">کد اتاق <span dir="ltr">${esc(s.code)}</span></footer>
${s.partner?panelNav():''}
<dialog id="scene-dialog" class="scene-dialog"><form method="dialog" class="row spread"><h2></h2><button aria-label="بستن بزرگ‌نمایی">بستن</button></form><img alt=""></dialog>${guideMarkup()}`;
$('#exit').onclick=showResume;bindConnection();
$('#chatForm').onsubmit=async event=>{
  event.preventDefault();
  const input=$('#msg'), message=input.value.trim();
  if(message && await action('chat',{message})){
    const active=$('#msg');
    if(String(loadLocal(chatKey(),'')).trim()===message)writeLocal(chatKey(),null);
    if(active?.value.trim()===message)active.value='';
  }
};
const messageInput=$('#msg');
messageInput.value=loadLocal(chatKey(),'');
messageInput.oninput=()=>writeLocal(chatKey(),messageInput.value);
if(focused==='msg')messageInput.focus({preventScroll:true});
document.querySelectorAll('[data-panel]').forEach(button=>button.onclick=()=>showPanel(button.dataset.panel,true));
showPanel(mobileTab);
drawStory();drawPuzzle();updateDynamic();updateNotebook();bindSound();bindGuide();voice.render();}
function showResume() {
  RaccoonExperience.sceneRoom(null);
  if(voice.stream||voice.pending)voice.hangup();
  guideOpen=false;confirmGuide=false;
  screen='paused';
  stopPoll();
  app.innerHTML=`<section class="lobby panel stack">
    <h2>ادامهٔ پرونده</h2>
    <button class="primary" id="resume">ادامه بازی</button>
    <button class="ghost" id="back-to-lobby">بازگشت به ورودی</button>
    <details class="forget-room">
      <summary>حذف دسترسی این مرورگر</summary>
      <p class="muted">جای تو در اتاق ذخیره می‌مونه. اگر دسترسی این مرورگر رو حذف کنی، برای ادامه به مرورگری نیاز داری که هنوز نشستت رو داره.</p>
      <button class="ghost" id="leave">حذف دسترسی</button>
    </details>
  </section>`;
  $('#resume').onclick=resume;
  $('#back-to-lobby').onclick=backToLobby;
  $('#leave').onclick=leave;
}
async function resume() {
  if(busy||!session)return;
  const identity=session;
  busy=true;
  setButtons(true);
  try{
    const result=await api('state',{},identity);
    if(session===identity)activateRoom(identity,result.state);
  }catch(error){
    if(session!==identity)return;
    if([403,404].includes(error.status))leave();
    else if(!$('#resume'))showResume();
    toast(error.message);
  }finally{busy=false;setButtons(false);}
}
function backToLobby() {
  guideOpen=false;confirmGuide=false;
  if(voice.stream||voice.pending)voice.hangup();
  voice.seq=-1;voice.dismissedId=null;voice.update(null);
  stopPoll();
  session=null;state=null;phaseKey='';clueRequestAck=null;notebookOpen=false;
  previousChat=null;mobileTab='story';unread=0;
  setRoomAddress(null);
  lobby();
}
function leave(){
  if(session){
    if(state){writeLocal(draftKey(),null);writeLocal(chatKey(),null);}
    saveRetries(session,[]);
    forget(session);
  }
  backToLobby();
}
function updateNotebook() {
  const panel=$('#notebook');
  if (!panel) return;
  panel.open=notebookOpen;
  panel.ontoggle=()=>{ notebookOpen=panel.open; };
  $('#notes').innerHTML=state.notebook.length
    ? state.notebook.map((entry,i)=>`<article><strong>${fa(entry.stage)} · ${esc(entry.title)}</strong>${entry.text?`<p>${esc(entry.text)}</p>`:''}${state.partner?`<button class="ghost small" data-board-share="${i}" ${state.board?.items.some(n=>n.role===state.role&&n.source===i)?'disabled':''}>${state.board?.items.some(n=>n.role===state.role&&n.source===i)?'✓ مشترک شد':'↗ روی تخته مشترک'}</button>`:''}</article>`).join('')
    : '<p class="muted">هر چیزی که بررسی کنی، اینجا می‌مونه.</p>';
  RaccoonBoard.render(state);
  panel.querySelectorAll('[data-board-share]').forEach(b=>b.onclick=()=>action('board-share',{note:Number(b.dataset.boardShare)}));
}
let huntSelection={key:'',red:null,blue:null,deepBlue:null,deepRed:null, symbols:[]},huntInspect=null;
let huntMarkers=true, surveyTab='main', surveyDigits='', surveyArchiveStage=null;
function surveyMarkup(s){const v=s.survey;if(!v)return '';const art=roomView(s.phase.room).art;const active=v.archive.find(x=>x.stage===surveyArchiveStage)||v.archive.at(-1);const nav=`<nav class="survey-nav" aria-label="نماهای اتاق">${[['main','نمای اصلی'],['side','نمای جانبی'],['archive','بایگانی']].map(([id,label])=>`<button class="ghost ${surveyTab===id?'active':''}" data-survey-tab="${id}" aria-pressed="${surveyTab===id}">${label}${id==='side'&&v.required&&!v.ready?' •':''}</button>`).join('')}</nav>`;if(surveyTab==='main')return nav;
if(surveyTab==='archive')return nav+`<section class="panel stack survey-archive"><h2>بازدید از مدارک قبلی</h2>${v.archive.length?`<div class="survey-archive-list">${v.archive.map(a=>`<button class="ghost ${active?.stage===a.stage?'active':''}" data-archive-stage="${a.stage}">${fa(a.stage)} · ${esc(a.room)}</button>`).join('')}</div><img class="survey-memory" src="${RaccoonArt.roomAsset(roomView(active.room).art)}" alt="نمای ثبت‌شده اتاق"><div class="survey-paper"><small>مدرک ثبت‌شده · برای همدست</small><div class="survey-mapping" dir="ltr">${active.symbols.map((x,i)=>`<b>${esc(x)} = ${active.digits[i]}</b>`).join('')}</div></div><button class="ghost" id="archive-share">فرستادن مدرک در چت</button>`:'<p class="muted">مدرک بایگانی‌شده‌ای نداری. نمای جانبی اتاق را بررسی کن.</p>'}</section>`;
return nav+`<section class="panel stack survey-side"><div class="row spread"><h2>${esc(v.cabinet)}</h2><span class="tag">${v.ready?'بررسی آزاد':'بررسی ضروری'}</span></div><div class="survey-closet survey-${art} ${v.open?'opened':''}" style="--room-bg:url('${RaccoonArt.roomAsset(art)}')"><div class="survey-wood"><div class="survey-crown"></div>${v.open?`<div class="survey-drawers">${v.drawers.map(d=>`<div class="survey-drawer ${d.open?'opened':''}"><button class="survey-handle" data-survey-drawer="${d.id}" ${d.open?'disabled':''}><span>${esc(d.name)}</span><i></i><small>${d.open?'باز شده':'باز کردن'}</small></button>${d.open?`<div class="survey-inside"><span class="survey-paper-icon" aria-hidden="true">${d.collected?'✓':'▧'}</span><strong>${esc(d.content)}</strong><button class="ghost small" data-survey-collect="${d.id}" ${d.collected?'disabled':''}>${d.collected?'ثبت شد':'بردار و بررسی کن'}</button></div>`:''}</div>`).join('')}</div>`:`<button id="survey-open" class="survey-doors"><span>باز کردن درِ محفظه</span><i></i><i></i></button>`}<div class="survey-base"></div></div></div><p class="muted">${v.ready?'می‌تونی به نمای اصلی برگردی یا بقیه کشوها رو بررسی کنی.':'در محفظه دنبال چیزی بگرد که بررسی اتاق رو کامل کنه.'}</p>${v.terminal?`<div class="survey-terminal stack"><span class="hunt-badge yellow">قفل بایگانی</span><p>مدرک مرحله ${fa(v.terminal.source)} را از همدستت بگیر و عددها را به ترتیب نشانه‌ها وارد کن.</p><div class="deep-code" dir="ltr">${v.terminal.order.map(x=>`<b>${esc(x)}</b>`).join('')}</div>${v.terminal.cleared?'<div class="status">✓ پنل باز شد</div>':`<form id="survey-unlock" class="row"><input id="survey-code" dir="ltr" aria-label="رمز سه رقمی بایگانی" inputmode="numeric" maxlength="3" value="${esc(surveyDigits)}" placeholder="···" required><button class="primary" type="submit">باز کردن</button></form><button class="ghost small" id="archive-request">درخواست مدرک از همدست</button>`}</div>`:''}</section>`;}
function bindSurvey(e,s){const v=s.survey;if(!v)return;e.querySelectorAll('[data-survey-tab]').forEach(b=>b.onclick=()=>{surveyTab=b.dataset.surveyTab;huntInspect=null;tone('tap');drawStory();});e.querySelectorAll('[data-archive-stage]').forEach(b=>b.onclick=()=>{surveyArchiveStage=Number(b.dataset.archiveStage);drawStory()});if($('#survey-open'))$('#survey-open').onclick=()=>action('survey-open');e.querySelectorAll('[data-survey-drawer]').forEach(b=>b.onclick=()=>action('survey-drawer',{drawer:Number(b.dataset.surveyDrawer)}));e.querySelectorAll('[data-survey-collect]').forEach(b=>b.onclick=()=>action('survey-collect',{drawer:Number(b.dataset.surveyCollect)}));if($('#survey-code'))$('#survey-code').oninput=event=>{surveyDigits=latinDigits(event.target.value).replace(/\D/g,'').slice(0,3);event.target.value=surveyDigits;};if($('#survey-unlock'))$('#survey-unlock').onsubmit=event=>{event.preventDefault();if(/^\d{3}$/.test(surveyDigits))action('survey-unlock',{archiveCode:surveyDigits});else toast('سه رقم وارد کن.');};if($('#archive-share'))$('#archive-share').onclick=()=>{const a=v.archive.find(x=>x.stage===surveyArchiveStage)||v.archive.at(-1);action('chat',{message:'مدرک مرحله '+a.stage+' : '+a.symbols.map((x,i)=>x+' = '+a.digits[i]).join(' | ')});};if($('#archive-request'))$('#archive-request').onclick=()=>action('chat',{message:'مدرک بایگانی مرحله '+v.terminal.source+' رو برام بفرست.'});}

const huntLabel={blue:'آبی · ابزار',red:'قرمز · هدف',gray:'خاکستری · بررسی',green:'سبز · مکانیزم',yellow:'زرد · رمز'};
function deepBench(h,found,card){const d=h.deep;return `<section class="deep-panel stack"><div class="row spread"><h2>میز بررسی و مکانیزم</h2><span class="hunt-badge green">${d.solved?'✓ فعال':'در حال بررسی'}</span></div><p class="muted">ابزار تازه را بررسی کن، با هدف قرمز ترکیب کن و دستگاه را با نشانه‌های همدستت تنظیم کن.</p><div class="deep-status"><span>${d.prepared?'✓':'○'} بررسی</span><span>${d.built?'✓':'○'} ساخت</span><span>${d.solved?'✓':'○'} دستگاه</span><span>${d.partnerSolved?'✓':'○'} همدست</span></div><div class="hunt-cards">${found.filter(o=>['5','6','7'].includes(o.id)).map(o=>card(o,o.id,['5','6'].includes(o.id))).join('')}</div>${!d.built?`<div class="hunt-combination"><div class="hunt-slot blue" data-bench-slot="blue" data-empty="ابزار آبی تازه">ابزار آبی تازه</div><b aria-hidden="true">+</b><div class="hunt-slot red" data-bench-slot="red" data-empty="هدف قرمز تازه">هدف قرمز تازه</div></div><button class="primary" id="deep-combine" ${!d.prepared||!huntSelection.deepBlue||!huntSelection.deepRed?'disabled':''}>ساخت دستگاه سبز</button><button type="button" class="ghost small" data-bench-clear>خالی کردن میز</button><p class="bench-status muted" data-bench-status role="status"></p>`:`<div class="deep-device stack"><div class="row spread"><span class="hunt-badge green">⚙ دستگاه سبز</span><span>${d.solved?'✓ روشن':'○ خاموش'}</span></div><div class="deep-code" dir="ltr">${Array.from({length:3},(_,i)=>`<b>${esc(huntSelection.symbols[i]||'·')}</b>`).join('')}</div>${!d.solved?`<div class="deep-symbols" dir="ltr">${d.symbols.map(x=>`<button class="ghost" data-symbol="${esc(x)}" ${huntSelection.symbols.length===3?'disabled':''}>${esc(x)}</button>`).join('')}</div><div class="row"><button id="deep-clear" class="ghost small">پاک کردن</button><button id="deep-solve" class="primary" ${huntSelection.symbols.length!==3?'disabled':''}>فعال‌سازی دستگاه</button></div><p class="muted">نشانه‌های درست در مدرک همدستت هستند.</p>`:'<p>دستگاه فعال شد. حالا ابزار اصلی را برای همدستت بفرست.</p>'}</div>`}<details class="deep-talk" ${d.dialogue.some(x=>x.reply)?'open':''}><summary>حرف زدن با راکون</summary>${d.dialogue.map(x=>`<div class="deep-exchange"><button class="ghost small" data-talk="${x.id}" ${x.reply?'disabled':''}>${esc(x.label)}</button>${x.reply?`<p>🦝 ${esc(x.reply)}</p>`:''}</div>`).join('')}</details></section>`;}

function drawHunt(e,s){
  const h=s.hunt,p=s.phase,art=roomView(p.room).art,clue=s.round?.partnerClue;
  RaccoonExperience.sceneRoom(art);
  const key=s.code+':'+s.index;
  if(huntSelection.key!==key){huntSelection={key,red:null,blue:null,deepBlue:null,deepRed:null,symbols:[]};huntInspect=null;surveyTab='main';surveyDigits='';surveyArchiveStage=null;}
  const marker=o=>`<button class="hunt-hot ${o.seen?'found':''} ${!huntMarkers?'quiet':''}" style="--x:${o.x}%;--y:${o.y}%" data-inspect="${o.id}" aria-label="بررسی ${esc(o.label)}"><span>${o.seen?'✓':'⌕'}</span></button>`;
  const found=h.objects.filter(o=>o.seen);
  const card=(o,id,selectable)=>`<button class="hunt-card ${o.type} ${(id==='5'?huntSelection.deepBlue:id==='6'?huntSelection.deepRed:huntSelection[o.type])===id?'chosen':''}" data-card="${id}" ${selectable?'':'data-static="true"'} aria-pressed="${selectable&&(id==='5'?huntSelection.deepBlue:id==='6'?huntSelection.deepRed:huntSelection[o.type])===id}"><span class="hunt-card-top"><small>${huntLabel[o.type]}</small><b dir="ltr">${o.number??''}</b></span><span class="hunt-icon">${RaccoonArt.objectAsset(art,o.id)?`<img src="${RaccoonArt.objectAsset(art,o.id)}" alt="">`:o.icon}</span><strong>${esc(o.name)}</strong>${selectable?'<span class="bench-grip" data-bench-grip aria-hidden="true">⠿ بکش</span>':''}</button>`;
  const obj=found.find(o=>o.id===huntInspect);
  const detailArt=obj?(RaccoonRoomStates.detailAsset(art,obj)||RaccoonArt.objectAsset(art,obj.id)):null;
  const face=h.events.at(-1)?.startsWith('😐')?'01-neutral':h.combined?'08-cool':p.face;
  e.classList.remove('panel');e.innerHTML=`${surveyMarkup(s)}<figure class="scene hunt-scene" ${s.survey&&surveyTab!=='main'?'hidden':''}><div class="hunt-image ${s.tandem?.solved?'room-activated':''}"><img class="scene-art" src="${RaccoonArt.roomAsset(art)}" alt="${esc(p.room)}">${h.objects.filter(o=>!o.hidden).map(marker).join('')}${RaccoonBoard.pins(s)}</div><figcaption><span>${esc(p.room)} · ${fa(found.length)} از ${fa(h.totalObjects)} شیء</span><button class="ghost small" id="hunt-markers" aria-pressed="${huntMarkers}">${huntMarkers?'نشانگرها روشن':'نشانگرها خاموش'}</button><button type="button" class="scene-zoom" id="scene-zoom" aria-label="بزرگنمایی و کاوش">⤢ کاوش محیط</button></figcaption></figure>${RaccoonScenePlay.markup(s)}${RaccoonExperience.atmosphereMarkup()}
  <div class="panel stack hunt-area"><div class="row reaction"><img class="portrait" src="${asset(face)}" alt="راکون"><div><small class="muted">راکون</small><p class="quote">${esc(h.events.at(-1)||p.line)}</p></div></div><p>${esc(p.story)}</p>${RaccoonDirector.markup(s)}${RaccoonAlternate.progress(s)}${caseMarkup(s)}
  <details class="hunt-list" ${s.survey&&surveyTab!=='main'?'hidden':''}><summary>فهرست اشیای قابل بررسی</summary><div class="hunt-object-list">${h.objects.map(o=>`<button class="ghost small" data-inspect="${o.id}">${o.seen?'✓':'⌕'} ${esc(o.label)}</button>`).join('')}</div></details>
  ${obj?`<section class="hunt-detail stack"><div class="hunt-closeup ${obj.interacted?'revealed':''} ${obj.extra?.active?'extra-active':''} ${obj.id==='1'&&h.combined?'object-open':''}" style="background-image:url('${RaccoonArt.roomAsset(art)}');background-position:${obj.x}% ${obj.y}%">${detailArt?`<img class="object-art ${art==='hall'?'hall-prop-art':''}" src="${detailArt}" alt="${esc(obj.name)}">`:`<div class="object-crop calibrated-crop" data-crop-x="${obj.x}" data-crop-y="${obj.y}"><img src="${RaccoonArt.roomAsset(art)}" alt="${esc(obj.name)}" draggable="false"></div><span class="crop-caption" aria-hidden="true">نمای نزدیک</span>`}</div><div class="row spread"><span class="hunt-badge ${obj.type}">${huntLabel[obj.type]}</span><button class="ghost small" id="close-inspect">بستن</button></div><h3>${esc(obj.name)}</h3><p>${esc(obj.description)}</p>${obj.id==='1'&&h.combined?'<div class="object-status">✓ محفظه باز شده</div>':''}${obj.extra?`<button class="ghost" id="extra-interact" aria-pressed="${obj.extra.active}">${esc(obj.extra.active?'برگرداندن به حالت اول':obj.extra.label)}</button>${obj.extra.active?`<div class="extra-result"><strong>${esc(obj.extra.after)}</strong><p>🦝 ${esc(obj.extra.reply)}</p></div>`:''}`:''}<button class="ghost small" id="board-pin" ${s.board?.items.some(n=>n.role===s.role&&n.stage===s.index+1&&n.object===obj.id)?'disabled':''}>📍 علامت برای همدست</button>${obj.interaction?`<button class="ghost" id="deep-interact" ${obj.interacted?'disabled':''}>${obj.interacted?'✓ بررسی شد':esc(obj.interactionLabel)}</button>${!obj.interacted?'<small class="muted">با کشیدن تصویر به چپ یا راست هم می‌تونی بررسیش کنی.</small>':''}`:''}${obj.partnerSymbols?`<div class="deep-code" dir="ltr">${obj.partnerSymbols.map(x=>`<b>${esc(x)}</b>`).join('')}</div><small>این توالی برای دستگاه همدستته.</small><button class="ghost small" id="share-symbols">فرستادن نشانه‌ها در چت</button>`:''}${obj.hiddenNumber?`<div class="hunt-number-mark"><span>شمارهٔ کم‌رنگ پشت شیء</span><strong dir="ltr">${esc(obj.hiddenNumber)}</strong></div>`:''}</section>`:''}
  ${RaccoonAlternate.markup(s)}${h.deep&&!s.alternate?.solved?(h.deep.solved?`<details class="completed-bench"><summary>✓ دستگاه فعال شد · مرور و گفت‌وگو</summary>${deepBench(h,found,card)}</details>`:deepBench(h,found,card)):''}${workshopMarkup(s)}${RaccoonTandem.markup(s)}${h.hiddenPending?`<form id="hunt-lookup" class="hunt-lookup stack"><label for="hunt-number">کارت پنهان · اگر شماره‌ای در اتاق پیدا کردی وارد کن</label><div class="row"><input id="hunt-number" maxlength="3" inputmode="numeric" placeholder="شماره کارت" required><button type="submit" class="ghost">جست‌وجو</button></div></form>`:''}<div class="hunt-workbench stack"><div class="row spread"><h2>میز کار اشیا</h2><span class="tag">${fa(found.length)} کشف</span></div><p class="muted">ابزار آبی خودت رو بفرست؛ ابزار همدستت رو با یکی از هدف‌های قرمز ترکیب کن.</p><div class="hunt-cards">${found.filter(o=>o.type!=='gray'&&Number(o.id)<5).map(o=>card(o,o.id,o.type==='red')).join('')}${h.received?card(h.received,'partner-tool',true):''}</div>
  ${found.some(o=>o.type==='blue')?`<button class="ghost" id="send-tool" ${h.sent||(h.deep&&!h.deep.solved)||(s.survey&&!s.survey.ready)||(s.workshop&&!s.workshop.solved)||(s.tandem&&!s.tandem.solved)?'disabled':''}>${h.sent?'✓ ابزار برای همدست ارسال شد':h.deep&&!h.deep.solved?'🔒 اول دستگاه سبز رو آماده کن':s.survey&&!s.survey.ready?'🔒 اول نمای جانبی را بررسی کن':s.workshop&&!s.workshop.solved?'🔒 اول دستگاه ویژه را کامل کن':s.tandem&&!s.tandem.solved?'🔒 دستگاه مشترک را فعال کن':'↗ فرستادن ابزار آبی'}</button>`:''}
  ${h.combined?`<div class="status">✓ کارت تازه ${fa(h.resultNumber)} کشف شد</div>`:`<div class="hunt-combination"><div class="hunt-slot blue" data-bench-slot="blue" data-empty="ابزار آبی همدست">ابزار آبی همدست</div><b aria-hidden="true">+</b><div class="hunt-slot red" data-bench-slot="red" data-empty="هدف قرمز">هدف قرمز</div></div><button class="primary" id="combine" ${!huntSelection.blue||!huntSelection.red||(h.deep&&!h.deep.solved)?'disabled':''}>ترکیب اشیا</button><button type="button" class="ghost small" data-bench-clear>خالی کردن میز</button><p class="bench-status muted" data-bench-status role="status"></p>`}
  <div class="hunt-progress"><span>${h.combined?'✓ ترکیب تو':'○ ترکیب تو'}</span><span>${h.partnerCombined?'✓ ترکیب همدست':'○ ترکیب همدست'}</span></div></div>
  ${clue?`<div class="clue"><h3>گزارش کشف‌شده</h3><p class="clue-text">${esc(clue)}</p><div class="row"><button id="shareclue" class="small ghost">فرستادن در چت</button>${s.round.audio?'<button class="small ghost" id="pulse">پخش پالس‌ها</button>':''}<button id="go-puzzle" class="small ghost">${h.gate?'باز کردن مکانیزم':'مشاهده قفل'}</button></div></div>`:''}
  ${s.secretAvailable?`<button class="secret ghost" id="secret" ${s.evidence?'disabled':''}>${s.evidence?'✓ یادداشت بررسی شد':'یه گوشه کاغذ از پشت قاب بیرون زده…'}</button>`:''}</div>`;
  bindSurvey(e,s);
  bindWorkshop(e,s);
  RaccoonTandem.bind(e,s);
  bindCase(e,s);
  RaccoonAlternate.bind(e,s);
  const inspect=async id=>{if(s.survey)surveyTab='main';huntInspect=id;if(!state.hunt.objects.find(o=>o.id===id)?.seen){if(!await action('inspect-object',{object:id}))return;}drawStory();$('#close-inspect')?.focus({preventScroll:true});$('.hunt-detail')?.scrollIntoView({block:'nearest',behavior:'smooth'});};
  e.querySelectorAll('[data-inspect]').forEach(b=>b.onclick=()=>inspect(b.dataset.inspect));
  if($('#close-inspect'))$('#close-inspect').onclick=()=>{huntInspect=null;drawStory();};
  e.querySelectorAll('[data-card][data-static]').forEach(b=>b.onclick=()=>{huntInspect=b.dataset.card;drawStory();});
  RaccoonWorkbench.bind(e,{selection:huntSelection,ready:mode=>mode==='deep'?!!h.deep?.prepared:!h.deep||h.deep.solved,onSelect:()=>tone('tap')});
  if($('#hunt-markers'))$('#hunt-markers').onclick=()=>{huntMarkers=!huntMarkers;drawStory();};
  if($('#extra-interact'))$('#extra-interact').onclick=()=>action('extra-interact',{object:obj.id});
  if($('#board-pin'))$('#board-pin').onclick=()=>action('board-pin',{object:obj.id});
  if($('#deep-interact'))$('#deep-interact').onclick=()=>action('deep-interact',{object:obj.id,method:obj.interaction});
  if($('#share-symbols'))$('#share-symbols').onclick=()=>action('chat',{message:'نشانه‌های دستگاه تو: '+obj.partnerSymbols.join('  ')});
  if($('#deep-combine'))$('#deep-combine').onclick=()=>action('deep-combine',{blue:huntSelection.deepBlue,red:huntSelection.deepRed});
  e.querySelectorAll('[data-symbol]').forEach(b=>b.onclick=()=>{if(huntSelection.symbols.length<3)huntSelection.symbols.push(b.dataset.symbol);tone('tap');drawStory();});
  if($('#deep-clear'))$('#deep-clear').onclick=()=>{huntSelection.symbols=[];drawStory();};
  if($('#deep-solve'))$('#deep-solve').onclick=()=>action('deep-solve',{symbols:huntSelection.symbols.slice()});
  e.querySelectorAll('[data-talk]').forEach(b=>b.onclick=()=>action('deep-talk',{choice:Number(b.dataset.talk)}));
  if($('#hunt-lookup'))$('#hunt-lookup').onsubmit=event=>{event.preventDefault();const number=latinDigits($('#hunt-number').value);if(/^\d{3}$/.test(number))action('unlock-object',{number});else toast('شماره سه‌رقمی وارد کن.');};
  if($('#send-tool'))$('#send-tool').onclick=()=>action('send-tool');
  if($('#combine'))$('#combine').onclick=()=>action('combine-objects',{blue:huntSelection.blue,red:huntSelection.red});
  if($('#shareclue'))$('#shareclue').onclick=async()=>{if(await action('chat',{message:clue}))toast('سرنخ فرستاده شد');};
  if($('#pulse'))$('#pulse').onclick=()=>playPulses(clue);
  if($('#go-puzzle'))$('#go-puzzle').onclick=()=>showPanel('puzzle',true);
  if($('#secret'))$('#secret').onclick=()=>action('evidence');
  $('#scene-zoom').onclick=()=>{const dialog=$('#scene-dialog');RaccoonExperience.openScene(dialog,RaccoonArt.roomAsset(art),p.room,h.objects.filter(o=>!o.hidden).map(marker).join(''),id=>RaccoonSceneInspect.select(dialog,id,()=>state,action,inspect),{inline:true});RaccoonSceneInspect.attach(dialog,state);RaccoonEcho.render(state,action);RaccoonFilm.render(state,action);RaccoonScenePlay.paint(state);RaccoonObjectFeedback.paint(state);RaccoonRoomStates.paint(state);};
  RaccoonExperience.bindTactile(e);RaccoonExperience.bindAtmosphere(e);RaccoonSpatial.bind(e,art);RaccoonScenePlay.render(s,action);RaccoonObjectFeedback.paint(s);RaccoonRoomStates.paint(s);RaccoonArt.bindCloseup(e);RaccoonRoomStates.bindDetail(e,art,obj);if(s.echo&&obj)RaccoonEcho.mount(e.querySelector('.hunt-detail'),obj.id,s,action);RaccoonEcho.render(s,action);if(s.film&&obj)RaccoonFilm.mount(e.querySelector('.hunt-detail'),obj.id,s,action);RaccoonFilm.render(s,action);if(s.tray&&obj)RaccoonTray.mount(e.querySelector('.hunt-detail'),obj.id,s,action);RaccoonTray.render(s,action);RaccoonDirector.render(s);RaccoonArt.react(e,'story',s.code+':'+s.index);
}

function drawStory(){
  RaccoonWorkbench.cancel();
  const s=state,e=$('#story');
  if(!e)return;
  if(!s.partner){
    e.classList.add('panel');
    e.innerHTML=`<h2>نفر دوم رو دعوت کن</h2><div class="roomcode" dir="ltr">${esc(s.code)}</div><div class="invite-actions"><button id="copy" class="primary">کپی لینک دعوت</button>${typeof navigator.share==='function'?'<button id="share-invite" class="ghost">فرستادن لینک</button>':''}</div><input id="invite-url" dir="ltr" value="${esc(inviteLink(s.code))}" readonly hidden aria-label="لینک دعوت"><p class="muted">لینک رو برای همدستت بفرست. وقتی وارد شد، بازی شروع می‌شه.</p>`;
    $('#copy').onclick=copyInvite;
    const share=$('#share-invite');
    if(share)share.onclick=async()=>{
      try{await navigator.share({title:'پرونده ۰۰۷',url:inviteLink(s.code)});}
      catch(error){if(error.name!=='AbortError')await copyInvite();}
    };
    return;
  }
  const p=s.phase, clue=s.round?.partnerClue;
  if(p&&s.hunt){drawHunt(e,s);return;}
  e.classList.toggle('panel',!p);
  e.innerHTML=p?`${scene(p,!!clue)}<div class="panel story-card stack"><div class="row reaction"><img class="portrait" src="${asset(p.face)}" alt="راکون"><div><div class="muted">راکون</div><p class="quote">${esc(p.line)}</p></div></div><p>${esc(p.story)}</p><div class="clue"><h3>${esc(p.station)}</h3>${clue?`<details id="clue-detail" open><summary>سرنخ همدستت</summary><p class="clue-text">${esc(clue)}</p><div class="row"><button class="small ghost" id="shareclue">فرستادن در چت</button><button class="small ghost mobile-tool" id="go-puzzle">رفتن به قفل</button></div>${s.round.audio?'<button class="small ghost" id="pulse">پخش پالس‌ها</button>':''}</details>`:'<button class="ghost" id="search">بررسی شیء</button>'}</div>${s.secretAvailable?`<button class="secret ghost" id="secret" ${s.evidence?'disabled':''}>${s.evidence?'✓ یادداشت بررسی شد':'یه گوشه کاغذ از پشت قاب بیرون زده…'}</button>`:''}</div>`:`<div class="row"><img class="portrait" src="${asset('whisper')}" alt="راکون"><p>خب... حالا تصمیم با شماست.</p></div><p>با هم حرف بزنین. می‌تونین انتخابتون رو عوض کنین یا انتخاب همدستتون رو بپذیرین.</p>`;
  if(p)RaccoonArt.react(e,'story',s.code+':'+s.index);
  if ($('#scene-zoom')) $('#scene-zoom').onclick=()=>showSceneZoom(p);
  if ($('#inspect')) $('#inspect').onclick=()=>{
    if(!clue){action('search');return;}
    const detail=$('#clue-detail');
    detail.open=true;
    detail.scrollIntoView({block:'nearest'});
  };
  if ($('#search')) $('#search').onclick=()=>action('search');
  if ($('#shareclue')) $('#shareclue').onclick=async()=>{
    if(await action('chat',{message:clue}))toast('سرنخ برای همدستت فرستاده شد');
  };
  if ($('#go-puzzle')) $('#go-puzzle').onclick=()=>showPanel('puzzle',true);
  if ($('#pulse')) $('#pulse').onclick=()=>playPulses(clue);
  if ($('#secret')) $('#secret').onclick=()=>action('evidence');
}
function playPulses(clue) {
  try {
    audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();
    audioCtx.resume();
    let time=audioCtx.currentTime+.04;
    const pattern=clue.split(':').at(-1).match(/[.\/\-]/g)||[];
    for (const mark of pattern) {
      if(mark==='/'){time+=.2;continue;}
      const oscillator=audioCtx.createOscillator(), gain=audioCtx.createGain();
      const duration=mark==='-'?.22:.075;
      oscillator.frequency.value=560;
      oscillator.connect(gain);gain.connect(audioCtx.destination);
      gain.gain.setValueAtTime(.055,time);
      gain.gain.exponentialRampToValueAtTime(.001,time+duration);
      oscillator.start(time); oscillator.stop(time+duration);
      time+=duration+.075;
    }
  } catch {toast('پخش صدا در این مرورگر در دسترس نیست. الگوی نوشتاری رو بخون.');}
}
function messageKey(message){
  if(!message)return null;
  return message.seq??JSON.stringify([message.time,message.role,message.text]);
}
function updateDynamic() {
  updatePresence();
  updateTeam();
  const s=state, chat=$('#chat');
  RaccoonDirector.render(s);RaccoonDirector.recap(s);RaccoonScenePlay.render(s,action);RaccoonSceneInspect.render(s);RaccoonEcho.render(s,action);RaccoonFilm.render(s,action);RaccoonTray.render(s,action);RaccoonObjectFeedback.paint(s);RaccoonRoomStates.paint(s);
  if(chat){
    const latest=messageKey(s.chat.at(-1));
    if(previousChat?.code!==s.code)previousChat={code:s.code,latest};
    let offset=s.chat.length;
    while(offset>0 && messageKey(s.chat[offset-1])!==previousChat.latest)offset--;
    const incoming=s.chat.slice(offset).filter(message=>message.role!==s.role).length;
    if(incoming && mobile.matches && mobileTab!=='messages')unread+=incoming;
    previousChat.latest=latest;
    updateUnread();
    const key=JSON.stringify(s.chat);
    if(chat.dataset.key!==key+':'+s.index){
      const nearEnd=chat.scrollHeight-chat.scrollTop-chat.clientHeight<48;
      const previousScroll=chat.scrollTop;
      chat.dataset.key=key+':'+s.index;
      chat.innerHTML=s.chat.length?s.chat.map(message=>{
        const request=message.purpose==='clue-request';
        const reply=request&&message.role!==s.role&&message.stage===s.index&&s.phase;
        return `<div class="msg ${message.role===s.role?'mine':''} ${request?'clue-request':''}"><small>${esc(message.name)}${request?' · درخواست سرنخ':''}</small><span dir="auto">${esc(message.text)}</span>${reply?'<button class="small ghost" data-clue-reply>رفتن به صحنه و سرنخ</button>':''}</div>`;
      }).join(''):'<span class="muted">هنوز پیامی نیست.</span>';
      chat.querySelectorAll('[data-clue-reply]').forEach(button=>button.onclick=()=>showPanel('story',true));
      chat.scrollTop=nearEnd||s.chat.at(-1)?.role===s.role?chat.scrollHeight:previousScroll;
    }
  }
  const partner=$('#partner-status');
  if(partner)partner.textContent=s.solved[1-s.role]?'✓ همدستت قفلش رو باز کرد.':'همدستت داره روی قفلش کار می‌کنه.';
  const secret=$('#secret');
  if(secret&&s.evidence){secret.textContent='✓ یادداشت بررسی شد';secret.disabled=true;}
}
async function action(actionName,data={}) {
  if(!session||!state)return false;
  if(navigator.onLine===false){setConnectionMode('offline');toast('اینترنت قطع است؛ بعد از اتصال دوباره امتحان کن.');return false;}
  if(busy){toast('یه لحظه صبر کن، درخواست قبلی در حال انجامه.');return false;}
  const actingSession=session;
  busy=true;
  const payload=mutationPayload(actionName,data,state.index);
  const id=sendId(actionName,payload,actingSession);
  try {
    const result=await api(actionName,{...payload,requestId:id});
    if(session!==actingSession)return false;
    clearRetry(id,actingSession);
    markConnected();
    receive(result.state);
    if(screen==='paused')return true;
    if(actionName==='answer'){
      tone(result.correct?'win':'error');
      toast(result.correct?(result.state.index>payload.index?'✓ هر دو قفل باز شد':'✓ قفل تو باز شد'):'این ترکیب قفل رو باز نکرد');
      if(!result.correct){
        const feedback=$('#feedback');
        if(feedback){
          feedback.textContent='قفل هنوز بسته‌ست. انتخاب‌هات حفظ شدن.';
          feedback.classList.remove('try-again');
          void feedback.offsetWidth;
          feedback.classList.add('try-again');
        }
      }
    }
    if(actionName==='search'){
      tone('tap');
      toast('سرنخ به دفترچه اضافه شد');
      $('#clue-detail summary')?.focus({preventScroll:true});
    }
    if(actionName==='inspect-object')tone('click');
    if(actionName==='tandem-confirm'&&result.correct!==undefined){tone(result.correct?'win':'error');toast(result.correct?'✓ دستگاه مشترک فعال شد':'تنظیم درست نبود؛ دوباره هماهنگ کنید.');}
    if(actionName==='alt-solve'){tone(result.correct?'win':'error');toast(result.correct?'✓ مسیر جایگزین کامل شد':'هر دو شرط گزارش همدست رو بررسی کن.');}
    if(actionName==='tandem-share')tone('send');
    if(actionName==='tandem-move')tone('gear');
    if(actionName==='tray-place'&&typeof result.trayCorrect==='boolean'){tone(result.trayCorrect?'win':'error');toast(result.trayCorrect?'✓ سینی هماهنگ شد':'ردیف‌ها هنوز هماهنگ نیستند.');}
    if(actionName==='tray-share')tone('send');
    if(actionName==='film-cut'){tone(result.filmCorrect?'win':'error');toast(result.filmCorrect?'✓ ترتیب ثبت شد':'ترتیب هنوز درست نیست.');}
    if(actionName==='film-share')tone('send');
    if(actionName==='scene-mood')tone('tap');
    if(actionName==='scene-gesture')tone('laugh');
    if(actionName==='scene-replay')tone('tap');
    if(actionName==='extra-interact')tone(result.active?'metal':'click');
    if(actionName.startsWith('board-'))tone('send');
    if(actionName==='survey-open')tone('wood');
    if(actionName==='survey-drawer')tone('drawer');
    if(actionName==='survey-collect'){tone('paper');toast('مدرک به دفترچه اضافه شد.');}
    if(actionName==='survey-unlock'){tone(result.correct?'win':'error');toast(result.correct?'پنل بایگانی باز شد':'ترتیب یا رقم‌ها درست نیست.');}
    if(actionName==='deep-interact'){tone(['flip','read'].includes(data.method)?'paper':'gear');toast('✓ شیء دقیق‌تر بررسی شد');}
    if(actionName==='deep-combine'){tone(result.built?'gear':'error');toast(result.built?'دستگاه تازه ساخته شد':'ترکیب سازگار نیست');}
    if(actionName==='deep-solve'){tone(result.correct?'win':'error');toast(result.correct?'دستگاه روشن شد':'ترتیب درست نیست؛ دوباره امتحان کن');}
    if(actionName==='deep-talk')tone('laugh');
    if(actionName==='workshop-scan'){tone(result.discovered?'discover':'tap');}
    if(actionName==='workshop-solve'){tone(result.correct?'win':'error');toast(result.correct?'دستگاه ویژه فعال شد.':'ترکیب درست نیست؛ دوباره امتحان کن.');}
    if(actionName==='workshop-talk'||actionName==='case-talk')tone('laugh');
    if(actionName==='case-inspect')tone('discover');
    if(actionName==='case-solve'){tone(result.correct?'win':'error');toast(result.correct?'✓ مسیر پرونده باز شد':'این گزارش یا مهر درست نیست.');}
    if(actionName==='case-vote'){tone('tap');toast(result.state.narrative?.choice?'تصمیم مشترک ثبت شد.':'انتخابت ثبت شد.');}
    if(actionName==='unlock-object'){tone(result.discovered?'discover':'error');toast(result.discovered?'کارت مخفی کشف شد.':'چیزی با این شماره پیدا نشد.');}
    if(actionName==='send-tool'){tone('send');toast('ابزار به میز کار همدست رسید.');}
    if(actionName==='combine-objects'){tone(result.combined?'win':'error');toast(result.combined?'ترکیب موفق! گزارش رو بررسی کن.':'این دو شیء با هم سازگار نیستن.');}
    if(actionName==='evidence')toast('یادداشت به دفترچه اضافه شد.');
    return true;
  } catch(error) {
    if(session!==actingSession)return false;
    if(error.status && error.status<500 && error.status!==429)clearRetry(id,actingSession);
    if(!error.status||error.status>=500)setConnectionMode(navigator.onLine===false?'offline':'recovering');
    if(error.status===409&&session===actingSession){try{const fresh=await api('state',{},actingSession);if(session===actingSession){markConnected();receive(fresh.state)}}catch{}}
    toast(error.message);
    return false;
  } finally {busy=false;}
}
const col={'آبی':'#78b6ff','سفید':'#f1f5ff','طلایی':'#ffce73','سبز':'#81dcb2','قرمز':'#ed8c92','بنفش':'#c3a7ff'};
function drawPuzzle(){let e=$('#puzzle'),s=state;if(!e)return;if(!s.partner){e.innerHTML='<div class="waiting"><h2>منتظر همدست دوم…</h2><p class="muted">به محض ورود پارتنرت، اینجا قفل اول باز می‌شه.</p></div>';return}if(!s.phase){e.innerHTML=`<h2>انتخاب مشترک</h2><div class="vote">${s.choices?.map(c=>`<button class="${s.votes[s.role]===c.id?'selected primary':''}" data-vote="${c.id}">${esc(c.label)}</button>`).join('')||''}</div><p class="muted">${s.votes[1-s.role]?'همدستت انتخاب کرده. می‌تونی انتخابش رو بپذیری.':'پارتنرت هنوز انتخاب نکرده.'}</p>${s.votes[1-s.role]?`<button class="ghost" id="delegate">پذیرفتن انتخاب همدست</button>`:''}`;if($('#delegate'))$('#delegate').onclick=()=>action('delegate');e.querySelectorAll('[data-vote]').forEach(b=>b.onclick=()=>action('vote',{choice:b.dataset.vote}));return}if(s.hunt&&!s.hunt.gate){e.innerHTML=`<div class="hunt-gate stack"><span class="hunt-badge ${s.hunt.lockType}">${s.hunt.lockType==='yellow'?'🔐 قفل زرد':'⚙ دستگاه سبز'}</span><h2>هنوز فعال نشده</h2><p>هر دو نفر ابزار و هدف رو پیدا و ترکیب کنین تا مکانیزم روشن بشه.</p><div class="hunt-progress"><span>${s.hunt.combined?'✓ میز کار تو':'○ میز کار تو'}</span><span>${s.hunt.partnerCombined?'✓ میز کار همدست':'○ میز کار همدست'}</span></div><button id="hunt-return" class="primary">بازگشت به صحنه</button></div>`;$('#hunt-return').onclick=()=>showPanel('story',true);return;}if(s.linkReady){e.innerHTML=`<h2>مدار مشترک</h2><p>هر دو پنل آماده‌ان. هر نفر کلید اتصال خودش رو فعال کنه.</p><div class="beam" role="status">${s.confirmations[1-s.role]?'مدار همدستت وصله':'منتظر اتصال همدستت…'}</div><button id="confirm-link" class="primary" ${s.confirmations[s.role]?'disabled':''}>${s.confirmations[s.role]?'✓ مدار تو وصله':'اتصال مدار من'}</button>`;$('#confirm-link').onclick=()=>action('confirm');return}if(s.solved[s.role]){e.innerHTML=`<div class="status">✓ قفل تو باز شد!</div><p id="partner-status" class="muted"></p><p>سرنخ این صحنه هنوز در دسترسه؛ به همدستت کمک کن.</p>`;updateDynamic();return}let p=s.round;let html='';const isSeq=['glyph','order','wires','route','grid'].includes(p.kind);if(isSeq)html+=`<div class="seq" id="seq"></div>`;
if(p.kind==='matrix')html+=`<div class="matrix" dir="ltr">${matrix.map((v,i)=>`<button class="lamp ${v?'lit':''}" data-lamp="${i}" aria-label="خانه ${i+1} ${v?'روشن':'خاموش'}" aria-pressed="${!!v}"><i></i><small>${i+1}</small></button>`).join('')}</div>`;
else if(p.kind==='mirrors'){
  const beam=mirrors.reduce((value,turn,i)=>value+turn*2**i,0);
  html+=`<div class="mirror-bank" dir="ltr">${mirrors.map((turn,i)=>`<button data-mirror="${i}" aria-label="آینه ${fa(i+1)}، ${turn?'مورب رو به راست':'مورب رو به چپ'}"><b>${turn?'╱':'╲'}</b><span>${fa(i+1)}</span></button>`).join('')}</div><div class="beam-readout" role="img" aria-label="مسیر فعلی بازتاب"><span class="beam-rail" style="--beam:${100*beam/15}%"></span><span class="muted">بازتاب فعلی</span></div>`;
}
else if(p.kind==='frequency')html+=`<div class="frequency">${freq.map((v,i)=>`<label class="channel"><span>کانال ${fa(i+1)} · ثابت ${fa(p.offset[i])}</span><output>${fa(v)}</output><input type="range" min="0" max="9" value="${v}" data-frequency="${i}" aria-label="کانال ${i+1}"></label>`).join('')}</div>`;
else if(p.kind==='dial')html+=`<div class="mechanical-lock dial">${digits.map((v,i)=>`<div><button data-dial="${i},1" aria-label="رقم ${i+1} بالا">▲</button><input class="digit" data-digit="${i}" value="${v}" inputmode="numeric" pattern="[0-9۰-۹٠-٩]" maxlength="1" autocomplete="off" aria-label="رقم ${fa(i+1)}"><button type="button" class="dial-grip" data-dial-grip="${i}" aria-label="چرخاندن رقم ${fa(i+1)}؛ برای تغییر بکش یا بزن"><span aria-hidden="true">≋</span></button><button data-dial="${i},-1" aria-label="رقم ${i+1} پایین">▼</button></div>`).join('')}</div><p class="mechanic-instruction">رقم‌ها رو با دستگیره‌ها بالا و پایین بکش یا از دکمه‌ها استفاده کن.</p>`;
else if(p.kind==='route')html+=`<div class="board">${Array.from({length:16},(_,i)=>`<button data-pick="${i}" class="${i===p.start?'start':''}" aria-label="خانهٔ ${fa(i+1)}${i===p.start?'، شروع':''}" ${i===p.start?'disabled':''}><span class="route-number">${fa(i+1)}</span>${i===p.start?'<span class="route-start">مبدأ</span>':''}<span class="step"></span></button>`).join('')}</div>`;
else if(p.kind==='rings'){let rr=[93,64,35];html+=`<svg class="rings mechanical-rings" data-rotary-lock viewBox="0 0 220 220" aria-label="قفل سه حلقه؛ حلقه‌ها را بچرخان یا از دکمه‌ها استفاده کن"><circle cx="110" cy="110" r="106" fill="#0c1a2e" stroke="#5d82ae"/>${rr.map((r,i)=>`<g data-rotary-ring="${i}" transform="rotate(${-rings[i]*45} 110 110)"><circle cx="110" cy="110" r="${r}" fill="none" stroke="#36577b" stroke-width="24"/>${p.options[i].map((x,j)=>`<text x="${110+Math.sin(j*Math.PI/4)*r}" y="${115-Math.cos(j*Math.PI/4)*r}" font-size="15" text-anchor="middle" fill="#e9f4ff">${x}</text>`).join('')}<circle cx="110" cy="110" r="${r}" fill="none" stroke="transparent" stroke-width="27" pointer-events="stroke"/></g>`).join('')}<path d="M110 0 L104 10 L116 10 Z" fill="#ffda92"/><circle cx="110" cy="110" r="17" fill="#152b46"/></svg><p class="mechanic-instruction">هر حلقه رو با انگشت بچرخون یا با دکمه‌ها تنظیم کن.</p><div class="ring-controls">${['بیرونی','میانی','داخلی'].map((x,i)=>`<div><span>${x}</span><b>${p.options[i][rings[i]]}</b><div class="ring-buttons"><button type="button" class="small" data-ring-back="${i}" aria-label="حلقه ${x}، جهت قبل">↺</button><button type="button" class="small" data-ring="${i}" aria-label="حلقه ${x}، جهت بعد">↻</button></div></div>`).join('')}</div>`}
else if(p.kind==='cipher')html+=`<div class="cipher">${p.map.map(([a,b])=>`<span>${esc(a)} = ${esc(b)}</span>`).join('')}</div><input id="answerText" dir="ltr" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="رمز چهارحرفی لاتین" placeholder="ABCD" value="${esc(textValue)}">`;
else if(p.kind==='logic')html+=`<div class="options">${p.options.map(x=>`<button class="select" data-pick="${x.id}">${esc(x.animal)} + ${esc(x.item)}</button>`).join('')}</div>`;
else if(p.kind==='weights')html+=`<div class="options">${p.options.map(x=>`<button class="select" data-pick="${x.id}">⚖ ${esc(x.label)}<br>${fa(x.weight)} واحد</button>`).join('')}</div>`;
else if(p.kind==='wires')html+=`<div class="wires">${p.options.map(x=>`<button class="wire select" data-pick="${esc(x)}"><b style="background:${col[x]};color:${col[x]}"></b>${esc(x)}</button>`).join('')}</div>`;
else if(p.kind==='grid')html+=`<div class="board" style="grid-template-columns:repeat(3,1fr)">${p.options.map(x=>`<button data-pick="${x.id}">${esc(x.label)}</button>`).join('')}</div>`;
else html+=`<div class="board">${p.options.map(x=>`<button class="select" data-pick="${esc(x)}" ${p.kind==='order'?'style="font-size:13px"':''}>${esc(x)}</button>`).join('')}</div>`;
e.innerHTML=`<div class="row spread"><h2>${s.hunt?.lockType==='green'?'⚙ مکانیزم سبز':s.hunt?'🔐 قفل زرد':'قفل شخصی تو'}</h2><span class="tag">${fa(s.index+1)} / ${fa(s.total)}</span></div><p>${esc(p.kind==='mirrors'?'آینه‌های ۱ تا ۴ رو طبق الگوی همدستت تنظیم کن. نوار بازتاب با تغییر هر آینه جابه‌جا می‌شه.':p.instruction)}</p>${html}<div class="row"><button id="submit" class="primary" style="flex:1">باز کردن قفل</button><button id="reset" class="ghost">پاک کردن</button></div>${isSeq?'<button id="undo" class="small ghost" disabled>برداشتن آخرین انتخاب</button>':''}<div class="row puzzle-help"><button class="small ghost" data-open-guide>راهنمای راکون</button><button class="small ghost" id="ask-clue">درخواست سرنخ از همدست</button></div><p class="error" id="feedback" aria-live="polite"></p><p class="muted" id="partner-status"></p>`;
e.querySelectorAll('[data-lamp]').forEach(b=>b.onclick=()=>{let i=Number(b.dataset.lamp);matrix=matrix.map((v,j)=>v^Number(j===i||Math.abs(i-j)===3||Math.floor(i/3)===Math.floor(j/3)&&Math.abs(i-j)===1));persistDraft();tone();drawPuzzle();e.querySelector('[data-lamp="'+i+'"]')?.focus({preventScroll:true})});e.querySelectorAll('[data-frequency]').forEach(b=>b.oninput=()=>{freq[Number(b.dataset.frequency)]=Number(b.value);persistDraft();b.parentElement.querySelector('output').textContent=fa(b.value)});
e.querySelectorAll('[data-mirror]').forEach(button=>button.onclick=()=>{
  const i=Number(button.dataset.mirror);
  mirrors[i]^=1; persistDraft(); tone(); drawPuzzle();
  e.querySelector('[data-mirror="'+i+'"]')?.focus({preventScroll:true});
});
const cipherInput=$('#answerText');
if(cipherInput){
  cipherInput.oninput=()=>{
    textValue=cipherInput.value.replace(/[^a-z]/gi,'').toUpperCase().slice(0,4);
    cipherInput.value=textValue;
    persistDraft();
  };
  cipherInput.onkeydown=event=>{
    if(event.key==='Enter'&&!event.isComposing){event.preventDefault();$('#submit').click();}
  };
}
e.querySelectorAll('[data-digit]').forEach(input=>{
  const index=Number(input.dataset.digit);
  input.onfocus=()=>input.select();
  input.oninput=()=>{
    const digit=latinDigits(input.value).match(/[0-9]/)?.[0];
    if(digit!==undefined)digits[index]=Number(digit);
    input.value=digit??'';
    persistDraft();
    if(digit!==undefined && index<digits.length-1)e.querySelector('[data-digit="'+(index+1)+'"]')?.focus({preventScroll:true});
  };
  input.onblur=()=>input.value=digits[index];
});
if($('#undo'))$('#undo').onclick=()=>{selection.pop();persistDraft();refreshSelection();};
RaccoonMechanics.bind(e,{digits,rings,onDigit:(i,v)=>{digits[i]=v;tone('click');persistDraft();drawPuzzle();e.querySelector('[data-dial-grip="'+i+'"]')?.focus({preventScroll:true});},onRing:(i,v)=>{rings[i]=v;tone('gear');persistDraft();drawPuzzle();}});e.querySelectorAll('[data-ring-back]').forEach(b=>b.onclick=()=>{let i=Number(b.dataset.ringBack);rings[i]=(rings[i]+7)%8;tone('gear');persistDraft();drawPuzzle();e.querySelector('[data-ring-back="'+i+'"]')?.focus({preventScroll:true});});e.querySelectorAll('[data-dial]').forEach(b=>b.onclick=()=>{let [i,d]=b.dataset.dial.split(',').map(Number);digits[i]=(digits[i]+d+10)%10;tone('click');persistDraft();drawPuzzle();e.querySelector('[data-dial="'+i+','+d+'"]')?.focus({preventScroll:true})});e.querySelectorAll('[data-ring]').forEach(b=>b.onclick=()=>{let i=Number(b.dataset.ring);rings[i]=(rings[i]+1)%8;tone('gear');persistDraft();drawPuzzle();e.querySelector('[data-ring="'+i+'"]')?.focus({preventScroll:true})});e.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{let x=b.dataset.pick;if(['route','weights','logic','grid'].includes(p.kind))x=Number(x);tone();if(p.kind==='route'){let last=selection.at(-1)??p.start;if(selection.at(-1)===x){selection.pop();persistDraft();refreshSelection();return}if(selection.includes(x)||!(Math.abs(last-x)===4||Math.floor(last/4)===Math.floor(x/4)&&Math.abs(last-x)===1)){toast('فقط به یک خانه کناری حرکت کن.');return}}if(p.kind==='logic'){selection=[x]}else if(['lights','weights'].includes(p.kind)){if(selection.includes(x))selection=selection.filter(y=>y!==x);else if(!p.count||selection.length<p.count)selection.push(x)}else{if(selection.length===p.count)return;selection.push(x)}persistDraft();refreshSelection()});$('#reset').onclick=()=>{selection=[];digits=[0,0,0,0];rings=[0,0,0];textValue='';mirrors=[0,0,0,0];matrix=p.kind==='matrix'?[...p.start]:[];freq=[0,0,0];persistDraft();drawPuzzle()};$('#submit').onclick=()=>{let ans=p.kind==='mirrors'?mirrors.join(''):p.kind==='matrix'?matrix.join(''):p.kind==='frequency'?freq.join('|'):p.kind==='dial'?digits.join(''):p.kind==='cipher'?textValue:p.kind==='rings'?rings.map((x,i)=>p.options[i][x]).join('|'):p.kind==='logic'?selection[0]:selection.join('|');if(isSeq&&selection.length!==p.count||p.kind==='weights'&&selection.length!==2||p.kind==='lights'&&selection.length!==3||p.kind==='logic'&&!selection.length||p.kind==='cipher'&&!/^[a-z]{4}$/i.test(textValue)){toast('اول ترکیب رو کامل کن.');return}action('answer',{answer:ans})};e.querySelector('[data-open-guide]').onclick=openGuide;$('#ask-clue').onclick=askForClue;updateClueRequest();refreshSelection();updateDynamic()}
function refreshSelection(){let p=state.round;if(!p)return;const undo=$('#undo');if(undo)undo.disabled=selection.length===0;let e=$('#seq');if(e){e.innerHTML=Array.from({length:p.count},(_,i)=>{let x=selection[i];let val=x===undefined?'·':p.kind==='route'?fa(x+1):p.kind==='grid'?fa(x+1):x;return `<span class="${['order','wires'].includes(p.kind)?'word':''}">${esc(val)}</span>`}).join('')}document.querySelectorAll('[data-pick]').forEach(b=>{let i=selection.findIndex(x=>String(x)===b.dataset.pick);b.classList.toggle('active',i>=0);b.setAttribute('aria-pressed',String(i>=0));let step=b.querySelector('.step');if(step)step.textContent=i<0?'':fa(i+1)})}
(async()=>{
  const params=new URLSearchParams(location.search);
  const last=loadLocal('raccoon007',null);
  const invite=parseRoomCode(params.get('room'));
  if(last?.code&&last?.token)remember(last);
  if(params.get('lobby')==='1'){lobby();return;}
  if(params.has('room')&&!invite){lobby();toast('کد دعوت کامل نیست. لینک یا کد درست رو وارد کن.');return;}
  session=invite ? roomSessions().find(entry=>entry.code===invite)??null : last;
  if(session?.code&&session?.token){showResume();await resume();}
  else if(invite)lobby();
  else intro();
})();
