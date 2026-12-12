const { phases } = require('./game');
// Server-only exploration graph. Coordinates follow the current room illustrations.
const HALL_PROP_POSITIONS={'0':[84,63],'5':[34,35],'6':[36,61],'7':[66,79]};
function hallPropPosition(id){return Object.hasOwn(HALL_PROP_POSITIONS,id)?HALL_PROP_POSITIONS[id]:null;}
const HUNT_ROOMS = {
 'ورودی عمارت': [['ابزار باریک','🔑',84,60,'کلید برنجی'],['درگاه آبی','🚪',51,48,'قفل درگاه'],['قاب دیوار','🖼️',88,32],['چراغ دیواری','💡',93,18],['پله‌ها','🪜',19,65]],
 'مرکز نظارت': [['ابزار تعمیر','🪛',78,67,'پیچ‌گوشتی'],['کنسول نظارت','📟',26,30,'دریچه سرویس'],['کتاب‌ها','📚',20,69],['چراغ مطالعه','💡',43,56],['قفسه پرونده','🗄️',69,26]],
 'آشپزخانه': [['وسیله آشپزی','🥄',55,70,'کفگیر چوبی'],['محفظه آشپزی','🍲',26,49,'درپوش محفظه'],['تخته کار','🪵',55,85],['ظرف‌ها','🥣',68,22],['گلدان','🌿',73,48]],
 'سینمای مخفی': [['ابزار سینما','🎞️',82,22,'حلقه فیلم'],['پروژکتور','📽️',88,57,'محفظه فیلم'],['پرده','🎬',46,35],['صندلی','💺',24,77],['چراغ','💡',17,23]],
 'گاوصندوق شیرینی': [['وسیله پیشخوان','🥄',19,81,'انبر شیرینی'],['محفظه شیرینی','🍰',24,53,'زبانه زیر محفظه'],['قفسه','🫙',47,32],['گل‌ها','🌷',8,20],['در صندوق','🚪',73,48]],
 'آزمایشگاه آبی': [['ابزار نوری','🔍',31,56,'عدسی'],['دستگاه نوری','🔬',63,46,'جایگاه عدسی'],['منشور','🔺',48,73],['چراغ','💡',55,14],['شیشه‌ها','🧪',83,35]],
 'مخفیگاه': [['ابزار رادیو','🔌',59,62,'سوکت'],['رادیو','📻',47,49,'ورودی گیرنده'],['کتابخانه','📚',14,52],['پنجره','🪟',70,23],['صندوق','📦',81,71]],
 'محموله ۰۰۷': [['ابزار صندوق','🧲',18,78,'نشان مغناطیسی'],['در نهایی','🚪',49,44,'جایگاه نشان'],['چراغ','💡',20,30],['گلدان','🌿',76,59],['پله','🪜',92,75]]
};
const HUNT_LINES=['عه، این یکی رو از کجا پیدا کردی؟','حالا اگه یه ذره به اطراف نگاه کنی...','من فعلاً به عنوان شاهد حاضر نیستم چیزی بگم.','اوه! دستت درد نکنه، همدست!','این وسیله رو نگه دار، شاید اون یکی لازم داشت.','با اجازه، من دارم کاملاً بی‌گناه به سقف نگاه می‌کنم.'];
const HUNT_STORIES=[
 'روی کاغذ یک طرح دو نفره کشیده شده؛ کنار طرح فقط علامت ماه و یک خط خوردگی است.',
 'اثر چسب قدیمی روی پشت قاب نشان می‌دهد این اتاق قبلاً چیدمان دیگری داشته.',
 'گزارش شیفت قبلی می‌گوید یک صدا قبل از قطع دوربین‌ها شنیده شده؛ نویسنده کلمه آخر را پاک کرده.',
 'در حاشیه یادداشت آشپز، جمله‌ای نیمه‌کاره درباره دو بشقاب نوشته شده است.',
 'روی پارچه کنار میز طرح دو قاشق گلدوزی شده؛ یکی از قاشق‌ها با نخ آبی تعمیر شده.',
 'یک برنامه اکران قدیمی هست: نام چند فیلم روی آن نوشته شده، اما تاریخ سانس خالی مانده.',
 'پشت بلیت سینما یک طرح از سه دایره وجود دارد. کسی روی دایره آخر یک ضربدر کوچک گذاشته.',
 'برگه سفارش‌ها برای دو نفر نوشته شده؛ یک سفارش با خطی متفاوت بعداً اضافه شده.',
 'کاغذ بسته‌بندی شیرینی یک مهر ناآشنا دارد. انگار این بسته از اتاق دیگری آمده.',
 'روی طرح آزمایش، خط آبی از یک نقطه شروع می‌شود و به دو نقطه مستقل می‌رسد.',
 'نامه‌ای قدیمی کنار رادیو تا شده؛ فقط تاریخ و کلمه «همدست» از بیرون پیداست.',
 'یادداشت تعمیرکار: بعضی مدارها فقط وقتی هر دو پایانه روشن باشند کار می‌کنند.',
 'روی دفتر فرکانس‌ها یک پیام پاک‌شده دیده می‌شود؛ حاشیه آن هنوز بوی چوب می‌دهد.',
 'در کاغذ راهنما، از سه راه خروج حرف زده شده و کنار یکی از آنها یک علامت پرسش است.',
 'برچسب محموله به جای نام گیرنده، جای دو امضا دارد.'
];
const HUNT_FLAVOR=['لبهٔ شیء یک نشان آبی دارد؛ انگار قبلاً کسی اینجا را بررسی کرده.','روی سطح چند خط کم‌رنگ دیده می‌شود. هیچ رمز مستقیمی اینجا نیست.','راکون از دیدن این وسیله کمی جا می‌خورد و بعد وانمود می‌کند چیزی نشده.'];
function huntNew(withDeep=true){const nums=new Set();while(nums.size<10)nums.add(100+crypto.getRandomValues(new Uint16Array(1))[0]%300);const cards=[...nums];return {deep:withDeep?deepNew():null,seen:[[],[]],sent:[false,false],combined:[false,false],events:[[],[]],cards:[cards.slice(0,5),cards.slice(5)]};}
function huntHidden(room,role){if(room.index%3===0)return null;return (room.index+role)%2?'0':'1';}
function huntObjects(room,role){const source=HUNT_ROOMS[phases[room.index]?.room];if(!source)return [];const base=source.map((o,i)=>({id:String(i),label:o[0],icon:o[1],x:o[2],y:o[3],type:i===0?'blue':i===1||i===4?'red':'gray',name:o[4]||o[0],number:room.hunt?.cards?.[role]?.[i]??101+room.index*19+role*7+i,description:i===0?'ابزار آبی؛ برای همدستت بفرست.':i===1?'این وسیله یک جایگاه مخصوص ابزار دارد.':i===4?'سطح آن جایگاهی برای ابزار نشان نمی‌دهد؛ احتمالاً چیز دیگری لازم است.':i===2?HUNT_STORIES[room.index]:HUNT_FLAVOR[(i+room.index+role)%3]}));const all=room.hunt?.deep?base.concat(deepObjects(room,role)):base;return phases[room.index]?.room==='ورودی عمارت'?all.map(o=>{const pos=hallPropPosition(o.id);return pos?{...o,x:pos[0],y:pos[1]}:o;}):all;}
function huntView(room,role){if(!room.hunt||!room.round)return null;const h=room.hunt,objects=huntObjects(room,role),hidden=huntHidden(room,role),seen=h.seen[role];return {totalObjects:objects.length,hiddenPending:!!hidden&&!seen.includes(hidden),objects:objects.filter(o=>o.id!==hidden||seen.includes(o.id)).map(o=>({id:o.id,label:o.label,icon:o.icon,x:o.x,y:o.y,hidden:o.id===hidden,seen:seen.includes(o.id),...(seen.includes(o.id)?{type:o.type,name:o.name,number:o.number,description:o.description,...(o.id==='2'&&hidden&&(!h.deep||h.deep.flipped[role])?{hiddenNumber:objects.find(x=>x.id===hidden).number}:{}),...(h.deep?deepDetails(room,role,o):{}),...extraView(room,role,o)}:{})})),sent:h.sent[role],received:h.sent[1-role]?{id:'partner-tool',type:'blue',name:huntObjects(room,1-role)[0].name,number:huntObjects(room,1-role)[0].number,icon:objects[0].icon}:null,combined:h.combined[role],resultNumber:h.combined[role]?objects[1].number+huntObjects(room,1-role)[0].number:null,partnerCombined:h.combined[1-role],events:h.events[role].slice(-4),gate:h.combined.every(Boolean),deep:h.deep?deepView(room,role):null,lockType:['dial','cipher','grid'].includes(room.round[role].kind)?'yellow':'green'};}
function huntMutate(room,role,action,payload,result){const h=room.hunt;if(!h||!room.round)return {status:400,body:{error:'این اتاق میز کار اشیا ندارد.'}};const objects=huntObjects(room,role),seen=h.seen[role];const err=error=>({status:400,body:{error}});if(action==='extra-interact')return extraMutate(room,role,payload,result);if(action.startsWith('deep-'))return deepMutate(room,role,action,payload,result);if(action==='inspect-object'){const o=objects.find(o=>o.id===payload.object);if(!o||o.id===huntHidden(room,role)&&!seen.includes(o.id))return err('شیء پیدا نشد.');if(!seen.includes(o.id)){seen.push(o.id);h.events[role].push(HUNT_LINES[(room.index+Number(o.id)+role)%HUNT_LINES.length]);if(o.type==='gray'){const hidden=huntHidden(room,role);const number=o.id==='2'&&hidden&&!h.deep?objects.find(x=>x.id===hidden).number:null;room.notebook[role].push({stage:room.index+1,title:o.name,text:o.description+(number?' · شمارهٔ روی کاغذ: '+number:'')});}}return;}if(action==='unlock-object'){const hidden=huntHidden(room,role),o=objects.find(o=>o.id===hidden);if(!o||!seen.includes('2')||(h.deep&&!h.deep.flipped[role]))return err('اول نشانه را در اتاق پیدا کن.');if(String(payload.number).trim()!==String(o.number)){result.discovered=false;return;}if(!seen.includes(hidden)){seen.push(hidden);h.events[role].push('عه! یه کارت دیگه پیدا شد!');}result.discovered=true;return;}if(action==='send-tool'){if(h.deep&&!h.deep.solved[role])return err('اول دستگاه سبز میز کارت را آماده کن.');if(!seen.includes('0'))return err('اول ابزار را پیدا کن.');h.sent[role]=true;return;}if(action==='combine-objects'){if(h.deep&&!h.deep.solved[role])return err('اول دستگاه سبز را آماده کن.');if(h.combined[role]){result.combined=true;return;}if(payload.blue!=='partner-tool'||!['1','4'].includes(payload.red)||!seen.includes(payload.red)||!h.sent[1-role])return err('اول هدف قرمز و ابزار آبی همدستت را پیدا کن.');if(payload.red==='4'){result.combined=false;h.events[role].push('😐 نه بابا، این دوتا به هم نمی‌خورن.');return;}h.combined[role]=true;room.searched[role]=true;room.notebook[role].push({stage:room.index+1,title:objects[1].name,text:room.round[1-role].clue});h.events[role].push('موهیهیهیهی! بالاخره این دوتا به هم رسیدن.');result.combined=true;return;}return err('عملیات نامعتبر.');}

// Versioned room extension. Secrets live on the server; old rooms retain their rules.
const DEEP_SYMBOLS=['☾','✦','◆','♣','⚓','△'];
const DEEP_ROOMS={
 'ورودی عمارت':[['مهر برنجی','🔎'],['قاب مُهرخورده','🖼️'],['پاکت نگهبان','✉️']],
 'مرکز نظارت':[['فیوز یدک','🔋'],['پنل خاموش','📟'],['برگه شیفت','📄']],
 'آشپزخانه':[['قاشق اندازه‌گیری','🥄'],['جعبه ادویه','🫙'],['کارت سفارش','🧾']],
 'سینمای مخفی':[['عدسی پروژکتور','🔍'],['جعبه فریم','🎞️'],['کارت سانس','🎟️']],
 'گاوصندوق شیرینی':[['کفگیر شیرینی','🥄'],['جعبه نمونه','📦'],['برگه فاکتور','🧾']],
 'آزمایشگاه آبی':[['فیلتر نوری','🔷'],['محفظه منشور','🔬'],['کارت طیف','📋']],
 'مخفیگاه':[['پیچ تنظیم','⚙️'],['گیرنده قدیمی','📻'],['کارت فرکانس','📝']],
 'محموله ۰۰۷':[['دسته برنجی','🗝️'],['جعبه رابط','🧰'],['برچسب بسته','🏷️']]
};
const DEEP_METHODS=[{id:'turn',label:'پشت و رو کردن',hint:'لبهٔ شیء را بگیر و آن را برگردان.'},{id:'open',label:'باز کردن محفظه',hint:'درز باریکی دارد؛ محفظه را باز کن.'},{id:'uv',label:'بررسی با نور آبی',hint:'با نور آبی نوشتهٔ محو را بررسی کن.'}];
const DEEP_TALK=[
 ['این علامت چیه؟','بهت مشکوکم 🌚','چی رو بررسی کنیم؟','یه علامت قدیمیه. بعضیاش فقط از پشت دیده می‌شن.','مدرک داری؟ وکیل من فعلاً رفته باقلوا بخره.','پشت قاب و کاغذها رو هم نگاه کن.'],
 ['چه کسی اینجا بوده؟','صدای دستگاه از چیه؟','دوربین‌ها سالم‌ان؟','آخرین نفر یه گزارش گذاشته، بیشتر از این نمی‌تونم بگم.','اگه فکر می‌کنی من بودم، من یه راکون کاملاً بی‌صدام. تقریباً.','به جای حدس زدن، برگه‌های کنار کنسول رو نگاه کن.'],
 ['پاستا آماده‌ست؟','این ظرف چرا بسته‌ست؟','کی دستور رو نوشته؟','فقط یه قول رو یادت نره: پاستای واقعی با نسخه مجازی فرق داره.','من به چیزی دست نزدم. به جز مزه‌کردن. و اونم علمی بود.','یادداشت کنار ظرف‌ها شاید اطلاعاتی برای همدستت داشته باشه.'],
 ['فیلم چی ببینیم؟','بلیت‌ها مال کیه؟','پروژکتور چرا خاموشه؟','یه فیلم جانی دپ! ولی اول باید این دستگاه رو از خواب بیدار کنیم.','بلیت دونفره‌ست. سهم من فقط پاپ‌کورنه.','قطعات کوچک بعضی دستگاه‌ها جدا از بدنه پیدا می‌شن.'],
 ['باقلوا کجاست؟','چیزکیک هم داریم؟','چرا جعبه بسته‌ست؟','با این لحن انگار من متهم ردیف اولم. البته به حق.','آره، ولی فعلاً دربارهٔ تعداد برش‌ها مذاکره نمی‌کنم.','جعبه‌ای که باز نمی‌شه ممکنه ابزار متفاوتی بخواد.'],
 ['این نور آبی چیه؟','این دستگاه خطرناکه؟','نور رو عوض کنیم؟','آبی همیشه انتخاب خوبیه؛ حتی برای کشف یه نوشته کم‌رنگ.','نه، حداکثر غرور من آسیب می‌بینه.','اگه نوشته رو نمی‌بینی، روش بررسی رو عوض کن.'],
 ['این وسایل مال توئه؟','چرا رادیو اینجاست؟','چیزی قایم کردی؟','این سؤال از نظر حقوقی خیلی پیچیده‌ست.','بعضی پیام‌ها فقط وقتی به هر دو طرف برسن معنی دارن.','من؟ فقط دارم به دکور نگاه می‌کنم.'],
 ['نزدیک شدیم؟','بالاخره راست می‌گی؟','این نشان چیه؟','از اینجا به بعد به چیزایی که خودتون پیدا کردین اعتماد کنین.','به هرحال من خیلی حرفه‌ای چرت می‌گم.','به جزئیات نگاه کن و با همدستت هماهنگ باش.']
];
function deepNew(){const code=()=>{const a=[...DEEP_SYMBOLS];return Array.from({length:3},()=>a.splice(crypto.getRandomValues(new Uint32Array(1))[0]%a.length,1)[0]);};return {codes:[code(),code()],prepared:[false,false],read:[false,false],flipped:[false,false],built:[false,false],solved:[false,false],talk:[[],[]]};}
function deepMethod(room,role){return DEEP_METHODS[(room.index+role)%DEEP_METHODS.length];}
function deepObjects(room,role){const a=DEEP_ROOMS[phases[room.index]?.room];if(!a)return [];const coords=[[42,23],[36,61],[66,79]];return a.map((v,i)=>({id:String(i+5),label:v[0],name:v[0],icon:v[1],x:coords[i][0],y:coords[i][1],type:['blue','red','gray'][i],number:501+role*30+i,description:[deepMethod(room,role).hint,'جایگاه یک قطعهٔ کوچک دارد. با ابزار تازه امتحانش کن.','نشانه‌های کم‌رنگ پشت این مدرک دیده می‌شوند.'][i]}));}
function deepDetails(room,role,o){const d=room.hunt.deep;if(o.id==='2')return {interaction:'flip',interactionLabel:'پشت و رو کردن',interacted:d.flipped[role]};if(o.id==='5'){const m=deepMethod(room,role);return {interaction:m.id,interactionLabel:m.label,interacted:d.prepared[role]};}if(o.id==='7')return {interaction:'read',interactionLabel:'بررسی پشت مدرک',interacted:d.read[role],...(d.read[role]?{partnerSymbols:d.codes[1-role]}:{})};return {};}
function deepView(room,role){const d=room.hunt.deep,lines=DEEP_TALK[Object.keys(DEEP_ROOMS).indexOf(phases[room.index]?.room)]||DEEP_TALK[0];return {prepared:d.prepared[role],read:d.read[role],built:d.built[role],solved:d.solved[role],partnerSolved:d.solved[1-role],symbols:DEEP_SYMBOLS,dialogue:lines.slice(0,3).map((label,id)=>({id,label,reply:d.talk[role].includes(id)?lines[id+3]:null}))};}
function deepMutate(room,role,action,payload,result){const h=room.hunt,d=h.deep,seen=h.seen[role],err=error=>({status:400,body:{error}});if(!d)return err('این قابلیت برای اتاق‌های تازه است.');const note=(title,text)=>room.notebook[role].push({stage:room.index+1,title,text});if(action==='deep-interact'){
 const o=huntObjects(room,role).find(o=>o.id===payload.object);if(!o||!seen.includes(o.id))return err('اول شیء را پیدا کن.');const detail=deepDetails(room,role,o);if(!detail.interaction||payload.method!==detail.interaction)return err('این ابزار بررسی برای این شیء مناسب نیست.');if(o.id==='2'){if(!d.flipped[role]){d.flipped[role]=true;const hidden=huntHidden(room,role);if(hidden)note(o.name,'شماره روی پشت: '+huntObjects(room,role).find(o=>o.id===hidden).number);}}else if(o.id==='5'){d.prepared[role]=true;}else if(o.id==='7'&&!d.read[role]){d.read[role]=true;note(o.name,'نشانه‌های دستگاه همدست: '+d.codes[1-role].join('  '));}result.interacted=true;return;
 }if(action==='deep-combine'){if(!seen.includes('5')||!seen.includes('6')||!d.prepared[role])return err('ابزار و هدف را پیدا و ابزار را بررسی کن.');if(payload.blue!=='5'||payload.red!=='6'){result.built=false;return;}d.built[role]=true;result.built=true;return;}
 if(action==='deep-solve'){if(!d.built[role])return err('اول دستگاه را بساز.');if(!Array.isArray(payload.symbols)||payload.symbols.length!==3||!payload.symbols.every(x=>DEEP_SYMBOLS.includes(x)))return err('سه نشانه را انتخاب کن.');result.correct=d.solved[role]||payload.symbols.join('')===d.codes[role].join('');if(result.correct){d.solved[role]=true;h.events[role].push('😎 دستگاه آماده شد. حالا نوبت ابزار اصلیه!');}else h.events[role].push('😐 این ترتیب به دستگاه نمی‌خوره.');return;}
 if(action==='deep-talk'){const id=payload.choice;if(!Number.isInteger(id)||id<0||id>2)return err('دیالوگ نامعتبر است.');if(!d.talk[role].includes(id))d.talk[role].push(id);result.talked=true;return;}
 return err('عملیات نامعتبر.');}

module.exports={huntNew,huntView,huntMutate,hallPropPosition};

// Optional small physical interactions: local changes never block the main puzzle.
const EXTRA_ACTIONS=[
 [{label:'چراغ رو خاموش کن',after:'چراغ خاموش شد',reply:'عه! سایه‌اش شبیه گوشای منه.'},{label:'یه ضربه به پله بزن',after:'صدای چوب توخالی',reply:'نه، در مخفی زیر همه‌چیز نیست!'}],
 [{label:'چراغ مطالعه رو روشن کن',after:'چراغ مطالعه روشن شد',reply:'این یکی فقط تست چراغ بود.'},{label:'روی قفسه ضربه بزن',after:'صدای فلز',reply:'لطفاً تجهیزات رو سالم تحویل بده.'}],
 [{label:'در ظرف رو بردار',after:'بوی ادویه',reply:'با پاستا شوخی نداریم.'},{label:'گلدان رو تکون بده',after:'برگ‌ها تکان خوردند',reply:'آشپزِ دوم، گزارش بده!'}],
 [{label:'صندلی رو امتحان کن',after:'صدای فنر صندلی',reply:'سینما بدون نورپردازی که نمی‌شه.'},{label:'چراغ رو روشن کن',after:'نور گرم',reply:'اون نور برای مهمون ویژه‌ست.'}],
 [{label:'گل‌ها رو کنار بزن',after:'گل‌ها کنار رفتند',reply:'من فقط یه ذره مزه کردم. شاید.'},{label:'به در صندوق ضربه بزن',after:'صدای فلز',reply:'این همه سوءظن به یه راکون؟'}],
 [{label:'نور آزمایشی رو روشن کن',after:'نور آبی روشن شد',reply:'آبی از همه بهتره.'},{label:'شیشه رو بچرخون',after:'سطح پشتی شیشه پیدا شد',reply:'به آرامی لطفاً، تجهیزات گرونن.'}],
 [{label:'پنجره رو باز کن',after:'پنجره باز شد',reply:'این وسیله کاملاً عادیه. کاملاً.'},{label:'ضربه کوچولو بزن',after:'صدای تق',reply:'من چیزی نشنیدم.'}],
 [{label:'گلدان رو جابه‌جا کن',after:'گلدان جابه‌جا شد',reply:'حالا بهتر می‌شه دید.'},{label:'به پله ضربه بزن',after:'صدای تق چوب',reply:'آفرین، همین‌قدر کنجکاو بمون.'}]
];
function extraView(room,role,o){if(!['3','4'].includes(o.id))return {};const spec=EXTRA_ACTIONS[Object.keys(HUNT_ROOMS).indexOf(phases[room.index]?.room)]?.[Number(o.id)-3];if(!spec)return {};const active=!!room.hunt.extra?.[role]?.[o.id];return {extra:{label:spec.label,active,after:active?spec.after:null,reply:active?spec.reply:null}};}
function extraMutate(room,role,payload,result){const h=room.hunt,o=huntObjects(room,role).find(x=>x.id===payload.object);if(!o||!h.seen[role].includes(o.id)||!extraView(room,role,o).extra)return {status:400,body:{error:'اول شیء مناسب را بررسی کن.'}};h.extra??=[{},{}];h.extra[role][o.id]=!h.extra[role][o.id];result.active=h.extra[role][o.id];return;}
