'use strict';
const assert = require('node:assert/strict');
const {controlRoomNew,controlRoomView,controlRoomMutate}=require('./control-room');
const {server,rooms}=require('./server');
const orders=new Set(), symbols=new Set();
const ids=['lamp','books','globe','shelves'];
for(let seed=0;seed<576;seed++){
  const s=controlRoomNew(2,seed);const t=s.trace;
  assert.equal(new Set(t.order).size,4);assert.equal(new Set(t.symbols).size,4);
  orders.add(t.order.join(','));symbols.add(t.symbols.join(','));
  const r={controlRoom:s,players:[{name:'A',last:0},{name:'B',last:0}]};
  assert.equal(controlRoomView(r,0).trace.clue,null);
  assert.equal(controlRoomView(r,1).trace.partnerClue,null);
  assert.equal(controlRoomMutate(r,0,'slice-trace-read',{object:'drawers'},{}).status,409);
  s.unlocked=true;s.drawerProgress=100;s.boxOpen=true;
  for(const [role,object] of [[0,'drawers'],[1,'box']]) assert.equal(controlRoomMutate(r,role,'slice-trace-read',{object},{}),null);
  assert.equal(controlRoomView(r,1).trace.partnerClue,null);
  assert(!Object.hasOwn(controlRoomView(r,0).trace,'order'));
  assert(!Object.hasOwn(controlRoomView(r,1).trace,'symbols'));
  // Before any sharing, each representation lacks the counterpart.
  const a=controlRoomView(r,0).trace.clue,b=controlRoomView(r,1).trace.clue;
  assert(!ids.some(id=>a.includes(id)));assert(a&&b);
  assert.equal(controlRoomMutate(r,1,'slice-trace-step',{object:t.order[0]},{}).status,409);
  const wrong=ids.find(x=>x!==t.order[0]);const result={};
  assert.equal(controlRoomMutate(r,0,'slice-trace-step',{object:wrong},result),null);assert(result.incorrect);assert.equal(t.steps.length,0);
  for(let i=0;i<4;i++){const out={};assert.equal(controlRoomMutate(r,i%2,'slice-trace-step',{object:t.order[i]},out),null);assert(out.traceStep);}
  assert.equal(t.done,true);assert(controlRoomView(r,1).trace.reward);assert.equal(controlRoomMutate(r,0,'slice-trace-step',{object:ids[0]},{}).status,409);
}
assert.equal(orders.size,24);assert.equal(symbols.size,24);
async function httpTest(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${server.address().port}/api/`;
 const code='C0FFEE0C0FFE',a={code,token:'a'.repeat(48)},b={code,token:'b'.repeat(48)};
 async function call(action,who,data={},status=200){const res=await fetch(base+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...who,...data})});const body=await res.json();assert.equal(res.status,status,`${action}: ${res.status}`);return body;}
 try{
  await call('slice-create',a,{name:'A'});await call('join',b,{},409);await call('slice-join',b,{name:'B'});await call('state',a,{},409);await call('search',a,{},409);
  await call('slice-inspect',a,{object:'documents'});await call('slice-inspect',b,{object:'monitors'});
  const saved=rooms.get(code).controlRoom;
  await call('slice-set',a,{value:saved.targetLeft});await call('slice-set',b,{value:saved.targetRight});
  await Promise.all([call('slice-confirm',a),call('slice-confirm',b)]);
  await call('slice-trace-read',b,{object:'box'},409);await call('slice-toggle',b,{object:'box'});
  await Promise.all([call('slice-trace-read',a,{object:'drawers'}),call('slice-trace-read',b,{object:'box'})]);
  let av=(await call('slice-state',a)).state,bv=(await call('slice-state',b)).state;
  assert(av.trace.clue);assert(bv.trace.clue);assert.equal(av.trace.partnerClue,null);assert.equal(bv.trace.partnerClue,null);
  await call('slice-trace-share',a);bv=(await call('slice-state',b)).state;assert.equal(bv.trace.partnerClue,av.trace.clue);
  const order=rooms.get(code).controlRoom.trace.order;
  await call('slice-trace-hint',b,{level:3},400);await call('slice-trace-hint',b,{level:1});
  await call('slice-trace-step',b,{object:order[0]},409);
  const requestId='c'.repeat(24);await call('slice-trace-step',a,{object:order[0],requestId});await call('slice-trace-step',a,{object:order[0],requestId});
  assert.equal((await call('slice-state',b)).state.trace.progress,1);
  for(let i=1;i<4;i++)await call('slice-trace-step',i%2?b:a,{object:order[i]});
  for(const auth of [a,b]){const v=(await call('slice-state',auth)).state;assert(v.trace.done);assert(v.trace.reward);assert(!Object.hasOwn(v.trace,'order'));}
  await call('slice-reset',a);assert.equal((await call('slice-state',b)).state.trace.available,false);
  // Legacy saves migrate on first action, without mutating on read.
  const room=rooms.get(code);delete room.controlRoom.trace;room.controlRoom.unlocked=true;room.controlRoom.drawerProgress=100;
  await call('slice-state',a);assert(!room.controlRoom.trace);await call('slice-trace-read',a,{object:'drawers'});assert(rooms.get(code).controlRoom.trace);
  console.log('PASS 576 generated trace combinations, all 24 order/24 symbol permutations, role-private data, wrong-turn and wrong-step recovery, two-role HTTP, replay, migration, isolation, idempotency');
 }finally{rooms.delete(code);await new Promise(resolve=>server.close(resolve));}
}
httpTest().catch(e=>{console.error(e);process.exitCode=1;});
