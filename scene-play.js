// Optional shared ambience and playful interactions. No progression, clue or hint dependency.
const SCENE_MOODS=['original','warm','cool'];
const SCENE_GESTURES=['wink','shush','puff','salute'];
const SCENE_ROUNDS=3;
// Each unordered pair has two independent, spoiler-free responses; role order is immaterial.
const SCENE_REPLIES={
  'wink,wink':[['02-laugh','موهیهیهیهی! قرار بود من مشکوک باشم، نه شما دوتا!'],['08-cool','دوتا چشمک؟ عینک آفتابی‌مو لازم دارم.']],
  'shush,shush':[['04-shush','هیسسس... چرا هر سه‌تامون داریم به هم می‌گیم هیس؟'],['11-whisper','باشه، از این به بعد حتی سبیلام آروم حرف می‌زنن.']],
  'wink,shush':[['06-peek','یکی چشمک می‌زنه، یکی می‌گه هیس. منم خیلی عادی به سقف نگاه می‌کنم.'],['10-giggle','حالا من نخندم، شما هم نخندید... آخ نشد!']],
  'wink,puff':[['10-giggle','یکی چشمک، یکی لپ باد کرده؟ عکس دسته‌جمعی بگیریم؟'],['05-moon','حالت چهره‌هاتونو ذخیره کردم برای پرونده‌ی آبروی راکون.']],
  'wink,salute':[['08-cool','چه تیم شیکی! فقط منم یه عینک کم دارم.'],['02-laugh','خب، حالا نوبت سلام رسمی با دم راه‌راهه.']],
  'shush,puff':[['06-peek','یکی سکوت می‌خواد، یکی آماده‌ی فوت کردنه. من کجا وایستم؟'],['11-whisper','فقط آروم فوت کن، پشمای من تازه مرتب شده.']],
  'shush,salute':[['04-shush','سلام نظامیِ بی‌صدا! خیلی حرفه‌ای شدیم.'],['08-cool','با احترام اعلام می‌کنم که هیچ چیزی اعلام نمی‌کنم.']],
  'puff,puff':[['02-laugh','این مسابقه‌ی لپه؟ من با پشمام تقلب می‌کنم!'],['07-tear','من هرچی لپامو باد می‌کنم باز شبیه خودمم.']],
  'puff,salute':[['05-moon','یکی فرمانده، یکی بادکنک. من مسئول پذیرایی می‌شم.'],['10-giggle','بله قربان! عملیات پف‌پفی با موفقیت نامعلومی انجام شد.']],
  'salute,salute':[['08-cool','به افتخار شما، یه سلام با هر دو پنجه!'],['02-laugh','منم سلام می‌دم ولی دُمم رعایت مقررات نمی‌کنه.']]
};
function scenePlayNew(index){return {index,mood:'original',by:null,gestures:[null,null],cycle:0,replay:[false,false]};}
function scenePlayState(room){const p=room.scenePlay?.index===room.index?room.scenePlay:scenePlayNew(room.index);return {...p,gestures:p.gestures.slice(),cycle:p.cycle??0,replay:(p.replay??[false,false]).slice()};}
function scenePlayView(room){if(!room.round||!room.hunt||!room.players[1])return null;const p=scenePlayState(room);const pair=p.gestures.slice().sort((a,b)=>SCENE_GESTURES.indexOf(a)-SCENE_GESTURES.indexOf(b)).join(',');const variants=SCENE_REPLIES[pair];const line=variants?.[(room.index+p.cycle)%variants.length];return {mood:p.mood,by:p.by,gestures:p.gestures,cycle:p.cycle,replay:p.replay,canReplay:p.cycle<SCENE_ROUNDS-1,reaction:line?{face:line[0],text:line[1]}:null};}
function scenePlayMutate(room,role,action,payload){const err=error=>({status:400,body:{error}}),conflict=error=>({status:409,body:{error}});if(!room.round||!room.hunt||!room.players[1])return err('این سرگرمی در این مرحله فعال نیست.');const p=scenePlayState(room);if(action==='scene-mood'){
  if(!SCENE_MOODS.includes(payload.mood))return err('حالت نور نامعتبر است.');
  if(p.mood!==payload.mood){p.mood=payload.mood;p.by=role;}
}else if(action==='scene-gesture'||action==='scene-replay'){
  // Legacy clients may submit gestures only in cycle zero. Stale commands never enter the next cycle.
  const cycle=payload.cycle??(action==='scene-gesture'?0:-1);
  if(!Number.isInteger(cycle)||cycle!==p.cycle)return conflict('دور بازیگوشی عوض شده؛ دوباره امتحان کن.');
  if(action==='scene-gesture'){
    if(!SCENE_GESTURES.includes(payload.gesture))return err('حرکت نامعتبر است.');
    if(p.gestures[role]&&p.gestures[role]!==payload.gesture)return conflict('حرکتت قبلاً ثبت شده.');
    p.gestures[role]=payload.gesture;
  }else{
    if(!p.gestures.every(Boolean)||p.cycle>=SCENE_ROUNDS-1)return conflict('دور تازه در دسترس نیست.');
    p.replay[role]=true;
    if(p.replay.every(Boolean)){p.cycle++;p.gestures=[null,null];p.replay=[false,false];}
  }
}else return err('عملیات نامعتبر.');room.scenePlay=p;}
module.exports={scenePlayNew,scenePlayView,scenePlayMutate};
