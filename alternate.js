// A second, genuinely different route through selected repeated workshop gates.
// A player receives only their own plate and the other player's report after inspection.
const ALT_STAGES=new Set([1,2,5,7,10,13]);
const ALT_ORDER_STAGES=new Set([2,5,10]);
const ALT_CONTEXT={2:{title:"ترتیب ثبت نشانه‌ها",intro:"چند ردیف نشانه در پرونده ثبت شده. ترتیب درست را با گزارش همدست بررسی کن.",reply:"😎 چه دقیق!"},5:{title:"ردیف بازبینی",intro:"ردیف‌های مختلف با گزارش بازبینی قابل مقایسه‌اند.",reply:"😎 این شد بررسی دقیق."},10:{title:"نوار نشانه‌ها",intro:"گزارش ترتیب نشانه‌ها را با ردیف‌های موجود مقایسه کن.",reply:"🤫 خوب دیدینش."},1:{title:'پلاک خدمات',intro:'روی یکی از وسایل، نشانی از مسیر سرویس عمارت مانده. گزارش بازرس و پلاک‌ها را با هم مقایسه کنید.',reply:'😎 بازرس کوچولوها، راه فرعی هم بلدین؟'},7:{title:'مهر کنترل کیفیت',intro:'چند مهر شبیه هم روی محموله‌ها دیده می‌شود. گزارش بررسی و نشانه‌های روی مهرها را تطبیق دهید.',reply:'😎 به این میگن کنترل کیفیت. فقط باقلواها رو نشمرین!'},13:{title:'قطعهٔ ثبت‌شده',intro:'شماره‌گذاری قطعه‌ها به هم ریخته، ولی گزارش بازبینی هنوز قابل خواندن است.',reply:'😎 آفرین؛ بعضی وقتا لازم نیست همه چی رو از اول بسازین.'}};
const ALT_SIGNS=['☾','✦','◆','△'];
const ALT_NAMES=['ماه','ستاره','لوزی','مثلث'];
function altRand(n){const a=new Uint32Array(1),limit=Math.floor(2**32/n)*n;do{crypto.getRandomValues(a)}while(a[0]>=limit);return a[0]%n;}
function altShuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=altRand(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}
function altPlate(){
 const sign=altRand(4),count=1+altRand(4),otherSigns=altShuffle([0,1,2,3].filter(x=>x!==sign)),otherCounts=altShuffle([1,2,3,4].filter(x=>x!==count));
 // Each constraint on its own has three matches; their intersection has exactly one.
 const plate=altShuffle([{sign,count},...otherCounts.slice(0,2).map(c=>({sign,count:c})),...otherSigns.slice(0,2).map(s=>({sign:s,count})),{sign:otherSigns[2],count:otherCounts[2]}]);
 const answer=plate.findIndex(x=>x.sign===sign&&x.count===count);
 return {plate,answer,report:`نشان ${ALT_NAMES[sign]}؛ تعداد شیارها ${count===1?'کمتر از دو':count===4?'بیشتر از سه':count===2?'زوج و کمتر از چهار':'فرد و بیشتر از یک'}.`};
}
function altOrder(){
 const [a,b,c,d]=altShuffle([0,1,2,3]);
 const permutations=[];
 for(const x of [0,1,2,3])for(const y of [0,1,2,3])for(const z of [0,1,2,3])if(new Set([x,y,z]).size===3)permutations.push([x,y,z,6-x-y-z]);
 const first=row=>row.indexOf(b)===row.indexOf(a)+1;
 const second=row=>row.indexOf(c)<row.indexOf(d);
 const pick=(f,n)=>altShuffle(permutations.filter(f)).slice(0,n);
 const target=pick(row=>first(row)&&second(row),1)[0];
 const rows=altShuffle([target,...pick(row=>first(row)&&!second(row),2),...pick(row=>!first(row)&&second(row),2),...pick(row=>!first(row)&&!second(row),1)]);
 return {kind:'order',plate:rows.map(order=>({order})),answer:rows.indexOf(target),report:`${ALT_SIGNS[a]} بلافاصله پیش از ${ALT_SIGNS[b]} ؛ ${ALT_SIGNS[c]} پیش از ${ALT_SIGNS[d]}`};
}
function altNew(index){const gen=ALT_ORDER_STAGES.has(index)?altOrder:altPlate;return ALT_STAGES.has(index)?{plates:[gen(),gen()],read:[false,false],solved:[false,false],hints:[0,0],attempts:[0,0]}:null;}
function altView(room,role){const a=room.alternate;if(!a||!room.round)return null;return {title:ALT_CONTEXT[room.index].title,intro:ALT_CONTEXT[room.index].intro,kind:a.plates[role].kind||'plate',plate:a.plates[role].plate.map(x=>x.order?{order:x.order.map(i=>ALT_SIGNS[i])}:{sign:ALT_SIGNS[x.sign],count:x.count}),report:a.read[role]?a.plates[1-role].report:null,read:a.read[role],partnerRead:a.read[1-role],solved:a.solved[role],partnerSolved:a.solved[1-role],standardDone:!!room.hunt?.deep?.solved[role]&&!a.solved[role],hints:a.hints[role],hint:a.hints[role]===1?(a.plates[role].kind==='order'?'هر دو رابطه باید در همان ردیف برقرار باشند.':'هر قطعه دو ویژگی دارد. هیچ‌کدام به تنهایی کافی نیست.'):a.hints[role]===2?(a.plates[role].kind==='order'?'ردیف را از ابتدا به انتها بخوان. بلافاصله یعنی بدون نشانهٔ بین آن دو.':'گزارش همدست را بخوان و هم نشان و هم تعداد شیارها را بررسی کن.'):a.hints[role]===3?a.plates[role].report:null,attempts:a.attempts[role]};}
function altMutate(room,role,action,payload,result){const a=room.alternate,err=(error,status=400)=>({status,body:{error}});if(!a||!room.round||!room.hunt?.deep)return err('مسیر دیگری در این صحنه وجود ندارد.');
 if(action==='alt-read'){if(!room.hunt.seen[role].includes('3'))return err('اول شیء مربوطه را بررسی کن.');if(!a.read[role]){a.read[role]=true;room.notebook[role].push({stage:room.index+1,title:'گزارش قطعه برای همدست',text:a.plates[1-role].report});}return;}
 if(action==='alt-hint'){const l=payload.level;if(!Number.isInteger(l)||l!==a.hints[role]+1||l>3||l===3&&payload.confirmSolution!==true)return err('راهنما را پله‌پله باز کن.');a.hints[role]=l;return;}
 if(action==='alt-solve'){if(!a.read.every(Boolean))return err('هر دو گزارش باید کشف شوند.');if(!Number.isInteger(payload.tile)||payload.tile<0||payload.tile>=6)return err('قطعه نامعتبر است.');if(room.hunt.deep.solved[role])return err('این مسیر قبلاً کامل شده.',409);result.correct=payload.tile===a.plates[role].answer;if(result.correct){a.solved[role]=true;room.hunt.deep.solved[role]=true;room.hunt.events[role].push(ALT_CONTEXT[room.index].reply);room.notebook[role].push({stage:room.index+1,title:'مسیر جایگزین',text:'قطعه با گزارش همدست تطبیق داده شد.'});}else a.attempts[role]++;return;}
 return err('عملیات نامعتبر.');}
module.exports={altNew,altView,altMutate,altPlate,altOrder};
