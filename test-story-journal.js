const assert=require('node:assert/strict');
const {narrativeNew,narrativeMutate,narrativeJournal,narrativeView,NARRATIVE_CASES}=require('./narrative');
const room={narrativeEnabled:true,players:[{},{}],index:2,narrative:narrativeNew(2),narrativeHistory:[],notebook:[[],[]]};
// Older snapshots have no shared array or discovery archive.
delete room.narrative.shared;
assert.deepEqual(narrativeView(room,0).partnerEvidence,[]);
assert.equal(narrativeJournal(room).length,3);
assert.equal(narrativeJournal(room).at(-1).discovery,null);
const x=room.narrative;
for(let r=0;r<2;r++) narrativeMutate(room,r,'case-inspect',{object:0},{});
assert.deepEqual(narrativeView(room,1).partnerEvidence,[]);
narrativeMutate(room,0,'case-share',{object:0},{});
assert.equal(narrativeView(room,1).partnerEvidence.length,1);
assert.equal(narrativeView(room,0).partnerEvidence.length,0);
for(let r=0;r<2;r++){const result={};narrativeMutate(room,r,'case-solve',{method:'deduction',candidate:x.target[0]*2+x.target[1]},result);assert(result.correct);}
assert.equal(narrativeJournal(room).at(-1).discovery.text,NARRATIVE_CASES[2].discovery);
room.index=3;room.narrative=null;
assert.equal(narrativeJournal(room)[2].discovery.decision,null);assert(narrativeJournal(room)[2].completed);
assert.equal(narrativeJournal(room).length,4);
assert(!JSON.stringify(narrativeJournal(room)).includes('partnerEvidence'));
room.narrativeDiscoveries=undefined;room.narrativeHistory=[{stage:2,choice:'trace'}];
assert(narrativeJournal(room)[2].discovery.decision);
room.players[1]=null;assert.deepEqual(narrativeJournal(room),[]);
room.players[1]={};room.narrativeEnabled=false;assert.deepEqual(narrativeJournal(room),[]);
console.log('PASS legacy snapshots, optional discovery without vote, historical decision, role consent, reached-only journal and disabled mode');
