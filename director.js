const {surveyReady}=require('./survey');
const {workshopReady}=require('./workshop');
const {tandemReady}=require('./tandem');
// A small deterministic, role-private director. No puzzle answer or private partner clue is used.
const DIRECTOR_LINES={
 discover:[['04-shush','این یکی رو خوب نگاه کردی.'],['05-moon','اِ، پیداش کردی؟ من که چیزی ندیدم.'],['11-whisper','خب خب… اینو داشته باش.']],
 progress:[['08-cool','اوه! داره یه چیزایی درست می‌شه.'],['10-giggle','موهیهیهیهی، این شد یه حرکت!'],['08-cool','یه قدم جلوتر. کارآگاه‌بازی بلدین‌ها.']],
 team:[['08-cool','تیمی کار کردنتون یه‌کم زیادی خوبه.'],['10-giggle','آها! دوتایی حسابی راه افتادین.'],['04-shush','این همکاری رو من ندیده می‌گیرم.']],
 mistake:[['01-neutral','اون یکی نبود. ولی خب، امتحانش کردیم.'],['06-peek','من چیزی ندیدم. دوباره نگاه کنین.'],['05-moon','خود قفل هم یه‌کم لجبازه انگار.']],
 playful:[['10-giggle','موهیهیهیهیهی! به اینم دست زدی؟'],['05-moon','این حرکت در پروندهٔ من ثبت نمی‌شه. شاید.'],['02-laugh','خوب شد کسی دوربین نداشت.']],
 };
function directorSeat(index,now){return {index,progressAt:now,misses:0,counts:{},history:[],last:null,actions:0,context:'',level:0};}
function directorInit(index,now=Date.now()){return [directorSeat(index,now),directorSeat(index,now)];}
// All entries are derived only from already authorized progress flags. Never use a solution.
function directorContext(room,role){const h=room.hunt,d=h?.deep;
 if(!room.round||!room.players[1])return 'wait';
 if(room.index===11&&room.solved.every(Boolean))return 'link';
 if(room.solved[role])return 'wait';
 if(!h)return room.searched?.[role]?'lock':'search';
 if(d&&!d.solved[role])return !d.built[role]?'build':'device';
 if(!surveyReady(room,role))return 'survey';
 if(!workshopReady(room,role))return 'workshop';
 if(!tandemReady(room))return 'tandem';
 if(!h.sent[role])return 'send';
 if(!h.sent[1-role])return 'receive';
 if(!h.combined[role])return 'combine';
 if(!h.combined.every(Boolean))return 'team';
 return 'lock';
}
const DIRECTOR_HELP={
 link:['هر دو کارتون رو انجام دادین.','پنل قفل رو باز کنین.','هر نفر کلید اتصال خودش رو فعال کنه.'],
 wait:['کار فعلی تو انجام شده یا هنوز همدستت وارد نشده.','اگر همدستت در حال بازیه، ازش بپرس چیزی لازم داره.','می‌تونی دفترچه‌ات رو مرور کنی یا بازی رو مکث کنی.'],
 search:['هنوز چیزهایی توی صحنه هست که بررسی نکردی.','نمای نزدیک و فهرست اشیا رو امتحان کن.','از اشیای قابل بررسی شروع کن؛ مدرک رو برای همدست نگه دار.'],
 build:['بعضی وسایل هنوز آمادهٔ استفاده نیستن.','میز مکانیزم و جزئیات اشیای رنگی رو بررسی کن.','ابزار آبی تازه رو آماده کن و به هدف قرمز سازگار وصل کن؛ مسیر فرعی هم اگر موجوده قابل بررسیه.'],
 device:['یه بخش از اطلاعات ممکنه دست همدستت باشه.','مدارک بررسی‌شده و دستگاه سبز رو کنار هم در نظر بگیر.','از همدستت بخواه نشانه‌های مدرکش رو توضیح بده و ترتیب رو روی دستگاه تنظیم کن.'],
 survey:['شاید لازم باشه از یه زاویهٔ دیگه نگاه کنی.','نمای جانبی و بایگانی رو مرور کن.','محفظه‌ها رو بررسی کن؛ اگر پنل بایگانی فعاله، مدرک مرحلهٔ مشخص‌شده رو از همدست بخواه.'],
 workshop:['یه دستگاه هنوز آماده نیست.','به دستگاه ویژهٔ صحنه و راهنمای خودش نگاه کن.','کنترل‌های دستگاه رو با اطلاعاتی که همدستت پیدا کرده تطبیق بده.'],
 tandem:['اینجا یک نفر به تنهایی کافی نیست.','پنل مشترک و وضعیت هر دو کنترل رو بررسی کن.','اطلاعات رو با هم توضیح بدین یا به اشتراک بذارین؛ هر نفر کنترل خودش رو تنظیم و تأیید کنه.'],
 send:['شاید چیزی توی کیف تو برای نفر دیگه مفید باشه.','ابزار آبی رو پیدا کن و میز کار رو نگاه کن.','ابزار آبی آماده رو برای همدستت بفرست.'],
 receive:['یه جای کار به همدستت وابسته‌ست.','وضعیت ابزار همدست رو توی میز کار نگاه کن.','ازش بخواه ابزار آبی خودش رو پیدا و برات ارسال کنه.'],
 combine:['همهٔ اشیا جداگانه کاربرد ندارن.','ابزار رسیده و هدف‌های قرمز رو مقایسه کن.','ابزار آبی همدست رو با هدفی که از نظر کاربرد سازگاره ترکیب کن.'],
 team:['یکی از میزهای کار هنوز آماده نیست.','وضعیت هر دو نفر رو نگاه کن.','از همدستت بپرس برای ترکیب ابزار به کمک نیاز داره یا نه.'],
 lock:['حالا وقت کنار هم گذاشتن اطلاعاته.','قفل و گزارش‌های کشف‌شده رو مرور کن.','اگر گیر کردی، از راهنمای اختصاصی قفل استفاده کن؛ جواب کامل فقط با تأیید باز می‌شه.']
};
function directorFingerprint(room,role){const h=room.hunt,d=h?.deep,s=room.survey,w=room.workshop,t=room.tandem,a=room.alternate;return JSON.stringify([room.index,h?.seen[role].length,h?.sent[role],h?.combined[role],d?.prepared[role],d?.read[role],d?.flipped[role],d?.built[role],d?.solved[role],s?.open[role],s?.drawers[role]?.length,s?.collected[role]?.length,s?.cleared[role],w?.scanned[role]?.length,w?.opened[role],w?.solved[role],room.narrative?.seen[role]?.length,room.narrative?.solved[role],room.narrative?.choice,t?.shared[role],t?.solved,a?.read[role],a?.solved[role],room.solved[role],room.notebook[role]?.length]);}
function directorRecord(room,role,action,result,before,oldIndex,now=Date.now()){
 if(!room.director)return; // Existing rooms remain compatible; new rooms opt into the new director.
 if(room.index!==oldIndex){room.director=room.director.map(old=>({...directorSeat(room.index,now),counts:old.counts,history:old.history,actions:old.actions}));return;}
 const d=room.director[role];if(!d||!room.round)return;
 const progress=before!==directorFingerprint(room,role);
 const incorrect=result.correct===false||result.combined===false||result.discovered===false&&action==='unlock-object'||result.built===false;
 const kind=incorrect?'mistake':action==='extra-interact'?'playful':progress?(['send-tool','tandem-share','tandem-confirm','combine-objects'].includes(action)?'team':action==='inspect-object'?'discover':'progress'):null;
 if(progress){d.progressAt=now;d.misses=0;}else if(incorrect)d.misses=Math.min(999,d.misses+1);
 if(!kind)return;d.actions++;
 // A short cooldown prevents repeated toggles/errors from drowning out the narrative.
 if(d.last&&now-d.last.time<2000&&kind===d.last.kind)return;
 const lines=DIRECTOR_LINES[kind],count=d.counts[kind]||0,[face,text]=lines[count%lines.length];d.counts[kind]=count+1;
 const event={kind,face,text,time:now,id:d.actions,stage:room.index+1};d.last=event;d.history=[...d.history.slice(-7),event];
}
function directorView(room,role){const d=room.director?.[role];if(!d||!room.round)return null;const context=directorContext(room,role);return {last:d.last,history:d.history,misses:d.misses,progressAt:d.progressAt,context,level:d.context===context?d.level:0,hints:DIRECTOR_HELP[context].slice(0,d.context===context?d.level:0)};}
function directorMutate(room,role,payload){const d=room.director?.[role];if(!d||!room.round)return {status:400,body:{error:'این راهنما در این اتاق فعال نیست.'}};const context=directorContext(room,role),level=d.context===context?d.level:0;if(payload.context!==context||!Number.isInteger(payload.level)||payload.level!==level+1||payload.level>3)return {status:409,body:{error:'وضعیت عوض شده؛ راهنما رو دوباره بررسی کن.'}};d.context=context;d.level=payload.level;}
module.exports={directorInit,directorFingerprint,directorRecord,directorView,directorMutate};
