const {huntView,hallPropPosition}=require("./hunt");
const {phases}=require("./game");
// Shared investigation tools. Only explicitly published evidence leaves its owner's private notebook.
function boardData(room){return room.board??={items:[],links:[],next:1};}
function boardView(room){const board=room.board??{items:[],links:[],next:1};return {...board,items:board.items.map(n=>{const pos=n.room==='ورودی عمارت'?hallPropPosition(n.object):null;return pos?{...n,x:pos[0],y:pos[1]}:n;})};}
function boardMutate(room,role,action,payload,result){
 const b=boardData(room),error=(message,status=400)=>({status,body:{error:message}}),clean=(s,max)=>typeof s==='string'?s.trim().slice(0,max):'',find=id=>b.items.find(n=>n.id===id);
 if(action==='board-add'||action==='board-share'||action==='board-pin'){
  let item={role,stage:room.index+1};
  if(action==='board-add'){item.title='یادداشت مشترک';item.text=clean(payload.text,500);if(!item.text)return error('یادداشت خالی است.');}
  if(action==='board-share'){const n=Number.isInteger(payload.note)?room.notebook?.[role]?.[payload.note]:null;if(!n)return error('این مدرک در دفترچه تو نیست.');const existing=b.items.find(x=>x.role===role&&x.source===payload.note);if(existing){result.item=existing.id;return;}item={...item,source:payload.note,stage:n.stage,title:n.title,text:n.text||'مدرک ثبت‌شده'};}
  if(action==='board-pin'){if(payload.index!==room.index||!room.round)return error('صحنه تغییر کرده.',409);const obj=huntView(room,role)?.objects.find(o=>o.id===payload.object&&o.seen);if(!obj)return error('اول شیء را بررسی کن.');const existing=b.items.find(x=>x.role===role&&x.stage===item.stage&&x.object===obj.id);if(existing){result.item=existing.id;return;}item={...item,title:obj.name,text:clean(payload.text,180)||'این قسمت رو هم نگاه کن.',object:obj.id,x:obj.x,y:obj.y,room:phases[room.index].room};}
  if(b.items.length>=120)return error('تخته پر شده؛ چند یادداشت خودت رو پاک کن.');item.id='n'+b.next++;b.items.push(item);result.item=item.id;return;
 }
 if(action==='board-link'){const a=find(payload.a),c=find(payload.b);if(!a||!c||a.id===c.id)return error('دو مدرک متفاوت انتخاب کن.');if(b.links.some(l=>[l.a,l.b].includes(a.id)&&[l.a,l.b].includes(c.id)))return;if(b.links.length>=160)return error('تعداد ارتباط‌ها به حد مجاز رسیده.');b.links.push({id:'l'+b.next++,role,a:a.id,b:c.id,label:clean(payload.label,90)||'ارتباط احتمالی'});return;}
 if(action==='board-remove'){const n=find(payload.id);if(!n||n.role!==role)return error('فقط یادداشت خودت را می‌توانی حذف کنی.',403);b.items=b.items.filter(x=>x.id!==n.id);b.links=b.links.filter(l=>l.a!==n.id&&l.b!==n.id);return;}
 if(action==='board-unlink'){const l=b.links.find(x=>x.id===payload.id);if(!l||l.role!==role)return error('فقط ارتباط خودت را می‌توانی حذف کنی.',403);b.links=b.links.filter(x=>x.id!==l.id);return;}
 return error('عملیات نامعتبر.');
}
module.exports={boardView,boardMutate};
