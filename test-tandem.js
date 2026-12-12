const assert=require('node:assert/strict');const {tandemNew,tandemView,tandemMutate,tandemReady}=require('./tandem');
for(const index of [3,8,12])for(let n=0;n<200;n++){
 const t=tandemNew(index),room={index,round:true,tandem:t,notebook:[[],[]]};const act=(r,a,p={})=>{const out={};const error=tandemMutate(room,r,'tandem-'+a,p,out);return {error,out}};const v=r=>tandemView(room,r);
 assert.equal(t.layers[0].filter(x=>t.layers[1].includes(x)).length,1);assert(!('target' in v(0)));assert.equal(v(0).remoteLayer,null);assert.equal(v(1).remoteClue,null);assert(!tandemReady(room));
 assert(act(0,'hint',{level:3,confirmSolution:true}).error);act(0,'hint',{level:1});act(0,'hint',{level:2});assert(act(0,'hint',{level:3}).error);act(0,'hint',{level:3,confirmSolution:true});assert(v(0).hint&&!v(1).hint);
 act(0,'share');assert.equal(v(0).remoteLayer,null);act(1,'share');if(t.kind==='overlay')assert.deepEqual(v(0).remoteLayer,t.layers[1]);else assert.equal(v(0).remoteClue,Math.floor(t.target/4));
 const row=Math.floor(t.target/4),col=t.target%4,wrong=(row+1)%4;act(0,'move',{value:wrong});act(1,'move',{value:col});act(0,'confirm',{position:[wrong,col]});assert.equal(act(1,'confirm',{position:[wrong,col]}).out.correct,false);assert.deepEqual(t.confirmed,[false,false]);
 act(0,'confirm',{position:[wrong,col]});act(0,'move',{value:row});assert.deepEqual(t.confirmed,[false,false]);assert(act(1,'confirm',{position:[wrong,col]}).error);act(0,'confirm',{position:[row,col]});assert(!t.solved);assert(act(1,'confirm',{position:[row,col]}).out.correct);assert(tandemReady(room));assert.equal(room.notebook[0].length,1);assert(act(0,'move',{value:wrong}).error);
}
assert(tandemReady({}));assert.equal(tandemNew(1),null);console.log('PASS: 600 generated cooperative devices; unique overlap, private sharing, axis ownership, hints, wrong attempts, stale confirmation, lock and migration compatibility.');
