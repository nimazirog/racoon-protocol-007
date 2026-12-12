const assert=require('node:assert/strict');const {server,rooms}=require('./server');const {directorInit,directorRecord,directorFingerprint,directorView}=require('./director');
async function main(){await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
async function call(action,data,status=200){const r=await fetch(base+'/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});assert.equal(r.status,status,action);return r.json();}
const created=await call('create',{name:'A'});const a={code:created.state.code,token:created.token,index:0};const joined=await call('join',{code:a.code,name:'B'});const b={code:a.code,token:joined.token,index:0};
let d=(await call('state',a)).state.director;assert.equal(d.level,0);assert.deepEqual(d.hints,[]);assert.equal(d.last,null);const ctx=d.context;
await call('director-hint',{...a,context:ctx,level:3},409);await call('director-hint',{...a,context:'bogus',level:1},409);await call('director-hint',{...a,index:1,context:ctx,level:1},409);
for(let level=1;level<=3;level++){const res=await call('director-hint',{...a,context:ctx,level});assert.equal(res.state.director.hints.length,level);assert.equal(res.state.round.guide.length,0);assert.equal(res.state.director.last,null);}await call('director-hint',{...a,context:ctx,level:4},409);
assert.equal((await call('state',b)).state.director.hints.length,0);
const x=await call('inspect-object',{...a,object:'3',requestId:'a'.repeat(24)});assert.equal(x.state.director.last.kind,'discover');assert.equal(x.state.director.history.length,1);
const dup=await call('inspect-object',{...a,object:'3',requestId:'a'.repeat(24)});assert.equal(dup.state.director.history.length,1);
await call('inspect-object',{...a,object:'3'});assert.equal((await call('state',a)).state.director.history.length,1);
const e=await call('extra-interact',{...a,object:'3'});assert.equal(e.state.director.last.kind,'playful');const again=await call('extra-interact',{...a,object:'3'});assert.equal(again.state.director.history.length,2);assert.equal((await call('state',b)).state.director.history.length,0);
// deterministic clock tests: misses, no repetition, phase reset, bounded recap, no mutation on view.
const room=structuredClone(rooms.get(a.code));room.director=directorInit(0,1000);let now=5000;
for(let i=0;i<20;i++){directorRecord(room,0,'answer',{correct:false},directorFingerprint(room,0),0,now+=2100);}assert.equal(room.director[0].misses,20);assert.equal(room.director[0].history.length,8);assert.notEqual(room.director[0].history.at(-1).text,room.director[0].history.at(-2).text);
const saved=JSON.stringify(room);directorView(room,0);assert.equal(JSON.stringify(room),saved);room.index=1;directorRecord(room,0,'answer',{correct:true},'',0,now);assert.equal(room.director[0].misses,0);assert.equal(room.director[0].history.length,8);assert.equal(room.director[0].last,null);assert.equal(room.director[1].history.length,0);
// Existing rooms are not migrated or forced to use the director.
delete rooms.get(a.code).director;assert.equal((await call('state',a)).state.director,null);await call('director-hint',{...a,context:ctx,level:1},400);
const privateResponse=await fetch(base+'/developer/DESIGN_KNOWLEDGE.md');assert.equal(privateResponse.status,404);
console.log('PASS: role privacy, progressive hints, stale/invalid requests, deduplication, cooldown, bounded memory, non-repeating reactions, phase reset, legacy rooms, private docs');}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
