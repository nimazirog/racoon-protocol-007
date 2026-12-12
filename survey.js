const {phases}=require('./game');
// Version 4.2 exploration. Archive answers never leave the server for their owner.
const SURVEY_SYMBOLS=['☾','✦','◆'];
const SURVEY_ROOMS={
 'ورودی عمارت':['کنسول ورودی','کشوی باریک','جای چترها','جعبه نامه'],
 'مرکز نظارت':['قفسه تجهیزات','کشوی کابل','جعبه فیوز','محفظه گزارش'],
 'آشپزخانه':['کابینت آبی','کشوی قاشق‌ها','جعبه ادویه','قوطی دستور غذا'],
 'سینمای مخفی':['کمد پروژکتور','کشوی بلیت','جعبه فیلم','محفظه پوستر'],
 'گاوصندوق شیرینی':['کابینت شیرینی','کشوی انبر','جعبه نمونه','قوطی فاکتور'],
 'آزمایشگاه آبی':['کمد آزمایش','کشوی فیلتر','جعبه عدسی','محفظه نمونه'],
 'مخفیگاه':['کمد چوبی','کشوی ابزار','جعبه رادیو','محفظه یادداشت'],
 'محموله ۰۰۷':['کنسول جانبی','کشوی نشان','جعبه مهر','محفظه برچسب']
};
const surveyRandom=n=>crypto.getRandomValues(new Uint32Array(1))[0]%n;
function surveyNew(){return {open:[false,false],drawers:[[],[]],collected:[[],[]],slot:[surveyRandom(3),surveyRandom(3)],cleared:[false,false]};}
function surveyPair(){return [0,1].map(()=>{const digits=[];while(digits.length<3){const d=surveyRandom(10);if(!digits.includes(d))digits.push(d);}const order=[0,1,2];for(let i=2;i>0;i--){const j=surveyRandom(i+1);[order[i],order[j]]=[order[j],order[i]];}return {digits,order};});}
function surveyInit(room){room.surveyArchive??={};room.survey??=surveyNew();if(room.index%3===0)room.surveyArchive[room.index]??=surveyPair();}
function surveyReady(room,role){if(!room.survey)return true;const d=room.survey;return room.index%3===0?d.collected[role].includes(d.slot[role]):room.index%3===2?d.cleared[role]:true;}
function surveyView(room,role){if(!room.survey||!room.round)return null;const d=room.survey,i=room.index, names=SURVEY_ROOMS[phases[i].room], source=i-i%3, pair=room.surveyArchive[source];return {cabinet:names[0],open:d.open[role],drawers:names.slice(1).map((name,id)=>({id,name,open:d.drawers[role].includes(id),collected:d.collected[role].includes(id),...(d.drawers[role].includes(id)?{content:id===d.slot[role]?(i%3===0?'برگه مهرخورده':i%3===2?'پنل بایگانی':'یادداشت حاشیه‌ای'):['تکه رسید','گیره فلزی','تکه کاغذ'][id]}:{})})),required:i%3!==1,ready:surveyReady(room,role),terminal:i%3===2&&d.collected[role].includes(d.slot[role])?{order:pair[role].order.map(x=>SURVEY_SYMBOLS[x]),cleared:d.cleared[role],source:source+1}:null,archive:Object.entries(room.surveyArchive).filter(([stage])=>room.notebook[role].some(x=>x.archiveStage===Number(stage))).map(([stage,p])=>({stage:Number(stage)+1,room:phases[Number(stage)].room,symbols:SURVEY_SYMBOLS,digits:p[1-role].digits}))};}
function surveyMutate(room,role,action,payload,result){if(!room.survey||!room.round)return {status:400,body:{error:'این اتاق نمای جانبی ندارد.'}};const d=room.survey,i=room.index,err=error=>({status:400,body:{error}}),id=payload.drawer;
 if(action==='survey-open'){d.open[role]=true;return;}
 if(action==='survey-unlock'){if(i%3!==2||!d.collected[role].includes(d.slot[role]))return err('اول پنل را پیدا کن.');const p=room.surveyArchive[i-2][role];result.correct=d.cleared[role]||String(payload.archiveCode)===p.order.map(x=>p.digits[x]).join('');if(result.correct)d.cleared[role]=true;return;}
 if(!d.open[role]||!Number.isInteger(id)||id<0||id>2)return err('اول محفظه را باز کن.');
 if(action==='survey-drawer'){if(!d.drawers[role].includes(id))d.drawers[role].push(id);return;}
 if(action==='survey-collect'){if(!d.drawers[role].includes(id))return err('اول کشو را باز کن.');if(d.collected[role].includes(id))return;d.collected[role].push(id);const special=id===d.slot[role];let title=SURVEY_ROOMS[phases[i].room][id+1],text=['یک تکه رسید قدیمی؛ شماره‌های آن ناقص است.','گیره‌ای کوچک با رد رنگ آبی؛ چیز دیگری پشت آن نیست.','کاغذی تاخورده با یک طرح نیمه‌کاره.'][id];let entry={stage:i+1,title,text};if(special&&i%3===0){const p=room.surveyArchive[i][1-role];entry={stage:i+1,title:'مدرک بایگانی برای همدست',text:SURVEY_SYMBOLS.map((s,k)=>s+' = '+p.digits[k]).join('   |   '),archiveStage:i};}else if(special&&i%3===2){entry.text='پنل بایگانی باز شد؛ اطلاعات مرحله '+(i-1)+' را از همدستت بگیر.';}else if(special){entry.text='این یادداشت با مهر آبی از همان مسیر قبلی آمده؛ در دفترچه نگهش دار.';}room.notebook[role].push(entry);result.collected=true;return;}
 return err('عملیات نامعتبر.');}
module.exports={surveyNew,surveyInit,surveyReady,surveyView,surveyMutate};
