const assert=require('node:assert/strict');
const {server,rooms}=require('./server');
async function main(){await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/api/';
 async function call(a,p,status=200){const r=await fetch(url+a,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)});const j=await r.json();assert.equal(r.status,status,a);return j;}
 const a=await call('create',{name:'A'});const pa={code:a.state.code,token:a.token,index:0};assert.equal(a.state.scenePlay,null);await call('scene-mood',{...pa,mood:'warm'},409);
 const b=await call('join',{code:pa.code,name:'B'});const pb={code:pa.code,token:b.token,index:0};assert.equal(b.state.scenePlay.mood,'original');assert.deepEqual(b.state.scenePlay.gestures,[null,null]);
 const before=(await call('state',pa)).state;
 await call('scene-mood',{...pa,mood:'bad'},400);await call('scene-gesture',{...pa,gesture:'bad'},400);await call('scene-mood',{...pa,index:1,mood:'warm'},409);await call('scene-mood',{...pa,token:'0'.repeat(48),mood:'warm'},403);
 const set=await call('scene-mood',{...pa,mood:'warm',requestId:'a'.repeat(24)});assert.equal(set.state.scenePlay.mood,'warm');assert.equal((await call('state',pb)).state.scenePlay.by,0);
 await call('scene-mood',{...pb,mood:'cool'});const dup=await call('scene-mood',{...pa,mood:'warm',requestId:'a'.repeat(24)});assert.equal(dup.state.scenePlay.mood,'cool');
 await Promise.all([call('scene-gesture',{...pa,gesture:'wink'}),call('scene-gesture',{...pb,gesture:'shush'})]);const after=(await call('state',pa)).state;assert.deepEqual(after.scenePlay.gestures,['wink','shush']);assert(after.scenePlay.reaction.text);assert.deepEqual((await call('state',pb)).state.scenePlay,after.scenePlay);
 await call('scene-gesture',{...pa,gesture:'wink'});await call('scene-gesture',{...pa,gesture:'shush'},409);
 for(const field of ['round','hunt','survey','workshop','tandem','alternate','narrative','director','notebook','solved','attempts','evidence','board'])assert.deepEqual(after[field],before[field],field+' changed');
 // Replay is a new round only after both opt in, and stale actions cannot affect it.
 await call('scene-replay',{...pa,cycle:1},409);
 const wait=await call('scene-replay',{...pa,cycle:0,requestId:'b'.repeat(24)});assert.deepEqual(wait.state.scenePlay.replay,[true,false]);assert.equal(wait.state.scenePlay.cycle,0);
 const fresh=await call('scene-replay',{...pb,cycle:0});assert.equal(fresh.state.scenePlay.cycle,1);assert.deepEqual(fresh.state.scenePlay.gestures,[null,null]);assert.equal(fresh.state.scenePlay.mood,'cool');
 await call('scene-gesture',{...pa,gesture:'puff',cycle:0},409);await call('scene-gesture',{...pa,gesture:'puff'},409);await call('scene-replay',{...pb,cycle:0},409);
 const replayDup=await call('scene-replay',{...pa,cycle:0,requestId:'b'.repeat(24)});assert.equal(replayDup.state.scenePlay.cycle,1);
 await Promise.all([call('scene-gesture',{...pa,gesture:'puff',cycle:1}),call('scene-gesture',{...pb,gesture:'salute',cycle:1})]);
 await Promise.all([call('scene-replay',{...pa,cycle:1}),call('scene-replay',{...pb,cycle:1})]);
 await Promise.all([call('scene-gesture',{...pa,gesture:'puff',cycle:2}),call('scene-gesture',{...pb,gesture:'salute',cycle:2})]);
 const final=(await call('state',pa)).state;assert.equal(final.scenePlay.cycle,2);assert.equal(final.scenePlay.canReplay,false);assert(final.scenePlay.reaction.text);await call('scene-replay',{...pa,cycle:2},409);
 for(const field of ['round','hunt','survey','workshop','tandem','alternate','narrative','director','notebook','solved','attempts','evidence','board'])assert.deepEqual(final[field],before[field],field+' changed');
 // All gesture pairs, all 3 rounds and 15 stages; symmetric output and nonempty responses.
 const {scenePlayView,scenePlayNew}=require('./scene-play');const gs=['wink','shush','puff','salute'],texts=new Set();let checks=0;
 for(let index=0;index<15;index++)for(let cycle=0;cycle<3;cycle++)for(const g of gs)for(const h of gs){const r={index,round:{},hunt:{},players:[{},{}],scenePlay:{...scenePlayNew(index),cycle,gestures:[g,h]}};const v=scenePlayView(r);assert(v.reaction?.text);texts.add(v.reaction.text);r.scenePlay.gestures.reverse();assert.deepEqual(scenePlayView(r).reaction,v.reaction);checks++;}assert.equal(texts.size,20);console.log('PASS '+checks+' gesture combinations, '+texts.size+' distinct replies, replay agreement, stale commands and round cap');
 const room=rooms.get(pa.code);delete room.scenePlay;assert.equal((await call('state',pa)).state.scenePlay.mood,'original');await call('scene-mood',{...pa,mood:'warm'});const active=rooms.get(pa.code);active.index++;assert.equal((await call('state',{...pa,index:1})).state.scenePlay.mood,'original');await call('scene-mood',{...pa,mood:'cool'},409);
 console.log('PASS optional shared mood, simultaneous gestures, retries, old saves, stage isolation, authorization and puzzle invariance');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
