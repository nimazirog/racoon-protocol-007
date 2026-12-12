const assert=require('node:assert/strict');const {server,rooms,buckets}=require('./server');const {phases,types,choices}=require('./game');const {unlockedGuide}=require('./guide');
async function main(){await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;async function call(a,d){let r=await fetch(base+'/api/'+a,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});let j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j}
async function status(action,body,expected) {
  const response=await fetch(base+'/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal(response.status,expected);
  return response.json();
}
async function prepareHunt(pa,pb,i){
  const a=await call('state',pa), b=await call('state',pb);
  assert.equal(a.state.hunt.totalObjects,8);
  assert.equal(a.state.hunt.received,null);
  assert.equal(a.state.round.partnerClue,undefined);
  assert(!('type' in a.state.hunt.objects[0]));
  await status('search',{...pa,index:i},400);
  await status('answer',{...pa,index:i,answer:'wrong'},409);
  await status('send-tool',{...pa,index:i},400);
  await status('inspect-object',{...pa,index:i,object:'99'},400);
  for(const p of [pa,pb]){const snapshot=(await call('state',p)).state; if(snapshot.hunt.hiddenPending){const missing=['0','1'].find(id=>!snapshot.hunt.objects.some(o=>o.id===id));await status('inspect-object',{...p,index:i,object:missing},400);await status('unlock-object',{...p,index:i,number:'999'},400);const gray=await call('inspect-object',{...p,index:i,object:'2'});assert.equal(gray.state.hunt.objects.find(o=>o.id==='2').hiddenNumber,undefined);await status('deep-interact',{...p,index:i,object:'2',method:'uv'},400);const flipped=await call('deep-interact',{...p,index:i,object:'2',method:'flip'});const num=flipped.state.hunt.objects.find(o=>o.id==='2').hiddenNumber;assert.equal((await call('unlock-object',{...p,index:i,number:'999'})).discovered,false);assert.equal((await call('unlock-object',{...p,index:i,number:String(num)})).discovered,true);assert.equal((await call('state',p)).state.hunt.hiddenPending,false);}await call('inspect-object',{...p,index:i,object:'0'});await call('inspect-object',{...p,index:i,object:'1'});await call('inspect-object',{...p,index:i,object:'4'});}
  if([1,2,5,7,10,13].includes(i)&&process.env.ALT_ROUTE==='1'){
    const players=[pa,pb], reports=[];
    for(const p of players){const v=(await call('state',p)).state.alternate;assert.equal(v.report,null);assert(!('answer' in v));await status('alt-read',{...p,index:i},400);await status('alt-solve',{...p,index:i,tile:0},400);await call('inspect-object',{...p,index:i,object:'3'});const x=await call('alt-read',{...p,index:i});reports.push(x.state.alternate.report);assert(x.state.alternate.read);}
    for(const [j,p] of players.entries()){const v=(await call('state',p)).state.alternate;const report=reports[1-j];const signs={'ماه':'☾','ستاره':'✦','لوزی':'◆','مثلث':'△'};const sign=signs[report.split(' ')[1].replace('؛','')];const count=report.includes('کمتر از دو')?1:report.includes('بیشتر از سه')?4:report.includes('زوج')?2:3;const hits=v.kind==='order'?v.plate.map((x,k)=>{const [a,b,c,d]=report.match(/[☾✦◆△]/g);return x.order.indexOf(b)===x.order.indexOf(a)+1&&x.order.indexOf(c)<x.order.indexOf(d)?k:-1}).filter(k=>k>=0):v.plate.map((x,k)=>x.sign===sign&&x.count===count?k:-1).filter(k=>k>=0);assert.equal(hits.length,1);const target=hits[0];assert.equal((await call('alt-solve',{...p,index:i,tile:(target+1)%6})).correct,false);const got=await call('alt-solve',{...p,index:i,tile:target});assert(got.correct&&got.state.hunt.deep.solved&&got.state.alternate.solved);assert(!got.state.hunt.deep.built);}
  }else{
  const clues=[];
  for(const p of [pa,pb]){
    await status('deep-solve',{...p,index:i,symbols:['☾','✦','◆']},400);
    await status('deep-interact',{...p,index:i,object:'5',method:'turn'},400);
    const tool=await call('inspect-object',{...p,index:i,object:'5'});
    await call('inspect-object',{...p,index:i,object:'6'});
    const paper=await call('inspect-object',{...p,index:i,object:'7'});
    assert.equal(paper.state.hunt.objects.find(o=>o.id==='7').partnerSymbols,undefined);
    await status('deep-combine',{...p,index:i,blue:'5',red:'6'},400);
    await call('deep-interact',{...p,index:i,object:'5',method:tool.state.hunt.objects.find(o=>o.id==='5').interaction});
    const read=await call('deep-interact',{...p,index:i,object:'7',method:'read'});
    clues.push(read.state.hunt.objects.find(o=>o.id==='7').partnerSymbols);
    assert.equal((await call('deep-combine',{...p,index:i,blue:'5',red:'4'})).built,false);
    assert.equal((await call('deep-combine',{...p,index:i,blue:'5',red:'6'})).built,true);
    const talk=await call('deep-talk',{...p,index:i,choice:0});assert(talk.state.hunt.deep.dialogue[0].reply);
    await status('send-tool',{...p,index:i},400);
  }
  for(const [j,p] of [pa,pb].entries()){
    assert.equal((await call('deep-solve',{...p,index:i,symbols:['☾','☾','☾']})).correct,false);
    assert.equal((await call('deep-solve',{...p,index:i,symbols:clues[1-j]})).correct,true);
  }
  }
  const players=[pa,pb];
  for(const p of players){
    const v=(await call('state',p)).state.survey;
    assert(v.drawers.every(x=>!('content' in x)));assert.equal(v.terminal,null);
    await status('survey-collect',{...p,index:i,drawer:0},400);
    if(v.required)await status('send-tool',{...p,index:i},409);
    await call('survey-open',{...p,index:i});
    await status('survey-collect',{...p,index:i,drawer:0},400);
    for(let d=0;d<3;d++){await call('survey-drawer',{...p,index:i,drawer:d});await call('survey-collect',{...p,index:i,drawer:d});}
    const current=(await call('state',p)).state.survey;assert(current.drawers.every(x=>x.collected));
    if(i%3===2){assert(current.terminal);assert.equal(current.terminal.source,i-1);assert(!('digits' in current.terminal));assert.equal((await call('survey-unlock',{...p,index:i,archiveCode:'999'})).correct,false);}
  }
  if(i%3===2){for(const [j,p] of players.entries()){const current=(await call('state',p)).state.survey,other=(await call('state',players[1-j])).state.survey;const archive=other.archive.find(x=>x.stage===current.terminal.source);assert(archive);const code=current.terminal.order.map(sym=>archive.digits[archive.symbols.indexOf(sym)]).join('');assert.equal((await call('survey-unlock',{...p,index:i,archiveCode:code})).correct,true);}}
  for(const p of players)assert((await call('state',p)).state.survey.ready);
  const w=(await call('state',pa)).state.workshop;
  if(w){
    assert.equal(w.clue,null);assert.equal(w.solution,null);
    await status('workshop-solve',{...pa,index:i,sequence:[0,1,2]},400);
    await status('send-tool',{...pa,index:i},409);
    await status('workshop-scan',{...pa,index:i,cell:9},400);
    const clues=[];
    for(const p of players){
      await status('workshop-hint',{...p,index:i,level:3,confirmSolution:true},400);
      await call('workshop-hint',{...p,index:i,level:1});
      await call('workshop-hint',{...p,index:i,level:2});
      await status('workshop-hint',{...p,index:i,level:3},400);
      for(let cell=0;cell<9;cell++){const got=await call('workshop-scan',{...p,index:i,cell});if(got.discovered){clues.push(got.state.workshop.clue);break;}}
      assert.equal((await call('state',p)).state.workshop.solution,null);
      const talk=await call('workshop-talk',{...p,index:i,choice:'challenge'});assert.equal(talk.state.workshop.talk,'challenge');
    }
    for(const [j,p] of players.entries()){
      const wrong=await call('workshop-solve',{...p,index:i,sequence:[99]});assert.equal(wrong.correct,false);
      const solved=await call('workshop-solve',{...p,index:i,sequence:clues[1-j]});assert.equal(solved.correct,true);
      const confirmed=await call('workshop-hint',{...p,index:i,level:3,confirmSolution:true});assert.deepEqual(confirmed.state.workshop.solution,clues[1-j]);
    }
  }

  const t=(await call('state',pa)).state.tandem;
  if(t){
    const u=(await call('state',pb)).state.tandem;
    assert.equal(t.remoteLayer,null);assert.equal(u.remoteClue,null);assert(!('target' in t));
    await status('send-tool',{...pa,index:i},409);
    await status('tandem-move',{...pa,index:i,value:4},400);
    await call('tandem-share',{...pa,index:i});await call('tandem-share',{...pb,index:i});
    const x=(await call('state',pa)).state.tandem,y=(await call('state',pb)).state.tandem;
    const target=x.kind==='overlay'?x.layer.find(v=>x.remoteLayer.includes(v)):y.axisClue*4+x.axisClue;
    assert(Number.isInteger(target));
    await call('tandem-move',{...pa,index:i,value:Math.floor(target/4)});await call('tandem-move',{...pb,index:i,value:target%4});
    const pos=[Math.floor(target/4),target%4];
    const one=await call('tandem-confirm',{...pa,index:i,position:pos});assert(!one.state.tandem.solved);
    const two=await call('tandem-confirm',{...pb,index:i,position:pos});assert(two.correct&&two.state.tandem.solved);
  }
  await status('combine-objects',{...pa,index:i,blue:'partner-tool',red:'1'},400);
  await Promise.all([call('send-tool',{...pa,index:i}),call('send-tool',{...pb,index:i})]);
  const wrong=await call('combine-objects',{...pa,index:i,blue:'partner-tool',red:'4'});
  assert.equal(wrong.combined,false);assert.equal(wrong.state.round.partnerClue,undefined);
  const results=await Promise.all([call('combine-objects',{...pa,index:i,blue:'partner-tool',red:'1'}),call('combine-objects',{...pb,index:i,blue:'partner-tool',red:'1'})]);
  assert(results.every(x=>x.combined&&x.state.hunt.resultNumber>0));
  assert(results.some(x=>x.state.hunt.gate));
  return results;
}
async function playOptional(pa,pb,i,run){
  const a=(await call('state',pa)).state.narrative,b=(await call('state',pb)).state.narrative;
  if(!a)return;
  assert.equal(a.clue,null);assert.equal(b.fragment,null);assert.equal(a.discovery,null);assert.equal(a.decisions.length,0);
  assert(!('target' in a)&&!('fragments' in a));
  assert.deepEqual(a.partnerEvidence,[]);assert.deepEqual(a.partnerReady,[false,false]);
  await status('case-share',{...pa,index:i,object:0},409);
  await status('case-share',{...pa,index:i,object:2},400);
  assert.equal((await call('state',pa)).state.storyJournal.at(-1).discovery,null);
  await status('case-vote',{...pa,index:i,choice:'trace'},409);
  await status('case-solve',{...pa,index:i,method:'deduction',candidate:0},409);
  for(const p of [pa,pb]){await status('case-inspect',{...p,index:i,object:99},400);await call('case-inspect',{...p,index:i,object:0});await call('case-inspect',{...p,index:i,object:1});await call('case-inspect',{...p,index:i,object:2});await call('case-talk',{...p,index:i,choice:'ask'});}
  const x=(await call('state',pa)).state.narrative,y=(await call('state',pb)).state.narrative;
  const label=x.clue.split(': ')[1]+' · '+y.clue.split(': ')[1],candidate=x.options.find(o=>o.label===label).id;
  const seal=x.fragment+y.fragment;
  assert.deepEqual(x.partnerReady,[true,true]);assert.deepEqual(x.partnerEvidence,[]);
  const before=(await call('state',pb)).state.notebook.length;
  await Promise.all([call('case-share',{...pa,index:i,object:0}),call('case-share',{...pa,index:i,object:0})]);
  const received=(await call('state',pb)).state;
  assert.deepEqual(received.narrative.partnerEvidence,[{id:0,text:x.clue}]);assert.equal(received.notebook.length,before+1);
  assert.deepEqual((await call('state',pa)).state.narrative.partnerEvidence,[]);
  await call('case-share',{...pb,index:i,object:1});
  assert.equal((await call('state',pa)).state.narrative.partnerEvidence[0].id,1);
  assert.equal((await call('case-solve',{...pa,index:i,method:'deduction',candidate:(candidate+1)%4})).correct,false);
  assert.equal((await call('case-solve',{...pb,index:i,method:'seal',seal:'xxxx'})).correct,false);
  await status('case-hint',{...pa,index:i,level:3,confirmSolution:true},400);
  await call('case-hint',{...pa,index:i,level:1});await call('case-hint',{...pa,index:i,level:2});await status('case-hint',{...pa,index:i,level:3},400);
  const both=await Promise.all([call('case-solve',{...pa,index:i,method:'deduction',candidate}),call('case-solve',{...pb,index:i,method:'seal',seal})]);assert(both.every(z=>z.correct));
  const open=(await call('state',pa)).state.narrative;assert(open.open&&open.discovery&&open.decisions.length===2);const journal=(await call('state',pa)).state.storyJournal;assert.equal(journal.length,i+1);assert.equal(journal.at(-1).discovery.text,open.discovery);assert.equal(journal.at(-1).discovery.decision,null);assert.deepEqual(journal,(await call('state',pb)).state.storyJournal);
  const choice=run===1||run===6?'trace':'manual',other=choice==='trace'?'manual':'trace';
  await call('case-vote',{...pa,index:i,choice});const mismatch=await call('case-vote',{...pb,index:i,choice:other});assert.equal(mismatch.state.narrative.choice,null);
  const agreed=await call('case-vote',{...pb,index:i,choice});assert.equal(agreed.state.narrative.choice,choice);assert(agreed.state.storyJournal.at(-1).discovery.decision);
  await status('case-vote',{...pa,index:i,choice:other},400);
  assert.equal((await call('state',pa)).state.narrative.choice,choice);
}
for(let run=0;run<7;run++){buckets.clear();let a=await call('create',{name:'A'}),b=await call('join',{name:'B',code:a.state.code}),room=rooms.get(a.state.code),pa={code:a.state.code,token:a.token},pb={code:a.state.code,token:b.token};assert(!('answer' in a.state.round));const initial=await call('state',pa);assert.equal(initial.state.partner,'B');const smaller=await call('state',{...pa,knownSeq:initial.state.seq});assert.deepEqual(smaller,{unchanged:true,seq:initial.state.seq,online:true,voice:null});if(run===0){
const offered=await call('voice',{...pa,command:'start'});
const callId=offered.call.id;
assert.deepEqual(offered.call.joined,[true,false]);
assert.equal((await call('voice-state',pb)).remote,null);
await call('voice',{...pb,callId,command:'accept'});
const offer={type:'offer',sdp:'v=0\r\n'};
const candidate={candidate:'candidate:test',sdpMid:'0',sdpMLineIndex:0};
const signal={...pa,callId,command:'signal',description:offer,candidates:[candidate]};
await call('voice',signal);
await call('voice',signal);
assert.deepEqual((await call('voice-state',pb)).remote,{description:offer,candidates:[candidate]});
assert.equal((await call('state',pb)).state.voice.descriptions,undefined);
const recovered=await Promise.all([pa,pb].map(p=>call('voice',{...p,callId,command:'recover',epoch:0})));
assert(recovered.every(x=>x.call.epoch===1));
assert.deepEqual((await call('voice-state',pb)).remote,{description:null,candidates:[]});
await status('voice',{...signal,epoch:0},409);
await call('voice',{...signal,epoch:1});
assert.deepEqual((await call('voice-state',pb)).remote,{description:offer,candidates:[candidate]});
assert.equal((await call('voice',{...pb,callId,command:'recover',epoch:0})).call.epoch,1);
await status('voice',{...pb,callId,command:'recover',epoch:9},409);
for(let epoch=1;epoch<3;epoch++)assert.equal((await call('voice',{...pa,callId,command:'recover',epoch})).call.epoch,epoch+1);
await status('voice',{...pa,callId,command:'recover',epoch:3},409);

assert.equal((await call('voice',{...pb,callId,command:'hangup'})).call,null);
assert.equal((await call('voice-state',pa)).call,null);
assert.deepEqual(initial.state.round.guide,[]);
await status('hint',{...pa,index:0,level:3},400);
for(let level=1;level<=4;level++){
  const guided=await call('hint',{...pb,index:0,level});
  assert.equal(guided.state.round.guide.length,level);
  assert(!('answer' in guided.state.round));
}
await status('hint',{...pb,index:0,level:5},400);
const solution=await call('hint',{...pb,index:0,level:5,confirmSolution:true});
assert.equal(solution.state.round.guide.length,5);
const repeated=await call('hint',{...pb,index:0,level:5,confirmSolution:true});
assert.deepEqual(repeated.state.round.guide,solution.state.round.guide);
assert.equal((await call('state',pa)).state.round.guide.length,0);
const requested=await call('chat',{...pb,index:0,message:'clue please',purpose:'clue-request'});
assert.equal(requested.state.chat.at(-1).purpose,'clue-request');

}for(let i=0;i<phases.length;i++){buckets.clear();room=rooms.get(a.state.code);assert.equal(room.index,i);let before=await call('state',pa);if((run<2||run===6)&&[2,7,12].includes(i))await playOptional(pa,pb,i,run);if((run<2||run===6)&&[3,8,13].includes(i)){const {NARRATIVE_CASES}=require('./narrative');const expected=NARRATIVE_CASES[i-1].decisions.find(d=>d.id===(run===1||run===6?'trace':'manual')).next;const generated=types[expected]();assert.equal(before.state.round.kind,generated.kind);assert(before.state.phase.story.includes(NARRATIVE_CASES[i-1].decisions.find(d=>d.id===(run===1||run===6?'trace':'manual')).note));}const [object,other]=await prepareHunt(pa,pb,i);if(i===0){assert.equal(before.state.round.partnerClue,undefined);assert.equal(object.state.round.partnerClue,room.round[1].clue);assert.equal(other.state.round.partnerClue,room.round[0].clue);assert(!('clue' in object.state.round));assert.equal(object.state.notebook.length,6);const changed=await call('state',{...pa,knownSeq:before.state.seq});assert(changed.state.seq>before.state.seq);assert.equal(changed.state.notebook.length,6);assert(changed.state.seq>=other.state.seq);}if(run%2&&i===6){await call('evidence',{...pa,index:i});await call('evidence',{...pb,index:i})}let answer0=room.round[0].answer,answer1=room.round[1].answer;if(i===0){assert.equal((await call('answer',{...pa,index:i,answer:'wrong'})).correct,false);assert((await call('hint',{...pa,index:i})).state.round.firstHint);assert.equal((await call('hint',{...pa,index:i})).state.round.hint,room.round[0].hint);const msg={...pa,requestId:'b'.repeat(24),message:'test'};await Promise.all([call('chat',msg),call('chat',msg)]);assert.equal((await call('state',pb)).state.chat.filter(message=>message.text==='test').length,1)};let s=await call('answer',{...pa,index:i,answer:answer0});assert.equal(s.state.index,i);assert(s.state.solved[0]);s=await call('answer',{...pb,index:i,answer:answer1});if(s.state.linkReady){assert.equal(s.state.index,i);const results=await Promise.all([call('confirm',{...pa,index:i}),call('confirm',{...pb,index:i})]);assert(results.some(result=>result.state.index===i+1));}else assert.equal(s.state.index,i+1);
if(run===0&&i===0){
  const duplicate=await call('chat',{...pa,index:1,requestId:'b'.repeat(24),message:'test'});
  assert.equal(duplicate.state.chat.filter(message=>message.text==='test').length,1);
  await status('chat',{...pb,index:0,message:'clue please',purpose:'clue-request'},409);
  assert.equal((await call('state',pb)).state.chat.filter(message=>message.purpose==='clue-request').length,1);
}
}let choice=choices[run===6?0:Math.floor(run/2)].id;await call('vote',{...pa,index:phases.length,choice});let disagreement=await call('vote',{...pb,index:phases.length,choice:choices.find(option=>option.id!==choice).id});assert.equal(disagreement.state.ending,null);let s=await call('delegate',{...pb,index:phases.length});assert(s.state.ending.title);assert.equal(s.state.storyJournal.length,phases.length);assert(s.state.storyJournal.every(e=>e.completed));if(run===6){assert.equal(s.state.ending.title,require('./game').endings.trust1[0]);assert.equal(rooms.get(a.state.code).evidence.every(Boolean),false);}assert.equal((await call('state',pa)).state.ending.title,s.state.ending.title)}
for (const generate of Object.values(types)) {
  for (let trial=0;trial<20;trial++){
    const puzzle=generate();
    const full=unlockedGuide(puzzle,5);
    assert.equal(full.length,5);
    assert(full.every(step=>typeof step==='string' && !step.includes('undefined')));
    assert.deepEqual(unlockedGuide(puzzle,4),full.slice(0,4));
    if(puzzle.kind==='matrix'){
      const digits='۰۱۲۳۴۵۶۷۸۹';
      const presses=[...full[4].matchAll(/[۱-۹]/g)].map(match=>digits.indexOf(match[0])-1);
      const actual=presses.reduce((lights,cell)=>lights.map((value,index)=>value^Number(Math.abs(Math.floor(cell/3)-Math.floor(index/3))+Math.abs(cell%3-index%3)<=1)),puzzle.start);
      assert.equal(actual.join(''),puzzle.answer);
    }
  }
}
for(let i=0;i<200;i++){let p=types.weights();let sums=[];for(let j=0;j<p.options.length;j++)for(let k=j+1;k<p.options.length;k++)sums.push(p.options[j].weight+p.options[k].weight);let a=p.answer.split('|').map(Number),target=a.reduce((s,j)=>s+p.options[j].weight,0);assert.equal(sums.filter(v=>v===target).length,1);p=types.route();let last=p.start;let set=new Set([last]);for(let x of p.answer.split('|').map(Number)){assert(!set.has(x));assert(Math.abs(last-x)===4||Math.floor(last/4)===Math.floor(x/4)&&Math.abs(last-x)===1);set.add(x);last=x}}
for(let i=0;i<200;i++){let p=types.matrix();let possible=new Set();for(let mask=0;mask<512;mask++){let a=[...p.start];for(let j=0;j<9;j++)if(mask>>j&1)a=a.map((v,k)=>v^Number(k===j||Math.abs(j-k)===3||Math.floor(j/3)===Math.floor(k/3)&&Math.abs(j-k)===1));possible.add(a.join(''))}assert(possible.has(p.answer));let f=types.frequency();assert(f.answer.split('|').every(x=>Number(x)>=1&&Number(x)<=9))}assert.equal((await fetch(base+'/')).status,200);assert.equal((await fetch(base+'/assets/intro.webp')).status,200);assert.equal((await fetch(base+'/game.js')).status,404);assert.equal((await fetch(base+'/guide.js')).status,404);const room=rooms.values().next().value;const post=(action,body)=>fetch(base+'/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal((await post('join',{code:room.code,name:'Third'})).status,409);assert.equal((await post('state',{code:room.code,token:'invalid'})).status,403);assert.equal((await post('chat',{message:'x'.repeat(4500)})).status,413);console.log('PASS: 6 endings, 9 optional cases with both solution paths, joint decisions and alternate next locks, 105 paired rounds, 35 paired special mechanisms with nested drawers, cross-stage archive codes, deep interaction, device construction, private symbol sequences, dialogue and object discovery, tool transfer, wrong combinations, valid combinations and lock gating, chat, hints, wrong answers, private clue separation, static assets, 200 generated routes and scales.');}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
