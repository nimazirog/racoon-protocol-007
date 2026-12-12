'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
let now=100000;
class Peer {
  constructor(){this.connectionState='new';this.iceConnectionState='new';this.added=[];}
  addTrack(t){this.added.push(t)}
  close(){this.closed=true}
  async createOffer(){return {type:'offer',sdp:'v=0'}}
  async setLocalDescription(x){this.localDescription=x}
  async setRemoteDescription(x){this.remoteDescription=x}
  async addIceCandidate(){}
}
const audio={play:async()=>{},srcObject:null};
const context=vm.createContext({navigator:{},document:{createElement:()=>audio,body:{append(){}},querySelector:()=>null},window:{},RTCPeerConnection:Peer,Date:{now:()=>now},setTimeout:()=>1,clearTimeout(){},fetch:async()=>{},console});
vm.runInContext(fs.readFileSync('public/voice.js','utf8')+'\nglobalThis.RoomVoice=RoomVoice;',context);
(async()=>{
const id={role:0,token:'synthetic',code:'test'};let epoch=0, seq=1, active=true, fail=false,recoveries=0,signals=[];
const call=()=>active?{id:'call1',caller:0,joined:[true,true],epoch}:null;
const snapshot=()=>({call:call(),seq,remote:{description:null,candidates:[]}});
const voice=new context.RoomVoice(async(action,payload)=>{
 if(fail)throw Error('offline');
 if(payload.command==='recover'){assert.equal(payload.epoch,epoch);epoch++;seq++;recoveries++;}
 if(payload.command==='signal'){assert.equal(payload.epoch,epoch);signals.push(payload);}
 return snapshot();
},()=>id,{});
let stops=0;const track={enabled:false,stop(){stops++}};voice.stream={getAudioTracks:()=>[track],getTracks:()=>[track]};voice.call=call();voice.lastHeartbeat=now;voice.startedAt=now;
await voice.loop(0);assert.equal(signals.length,1);const old=voice.peer;
old.connectionState='connected';old.onconnectionstatechange();
old.connectionState='disconnected';old.onconnectionstatechange();now+=4000;await voice.loop(0);assert.equal(recoveries,0);
old.connectionState='connected';old.onconnectionstatechange();await voice.loop(0);assert.equal(recoveries,0);
old.connectionState='failed';old.onconnectionstatechange();await voice.loop(0);assert.equal(recoveries,1);assert(old.closed);assert.equal(stops,0);assert.equal(track.enabled,false);assert.equal(voice.epoch,1);
await voice.loop(0);assert.equal(signals.at(-1).epoch,1);assert.notEqual(voice.peer,old);assert.equal(voice.peer.added[0],track);
const peer2=voice.peer;epoch=2;seq++;voice.update(call(),seq);assert(peer2.closed);assert.equal(voice.epoch,2);voice.update({...call(),epoch:1},seq-1);assert.equal(voice.epoch,2);
await voice.loop(0);fail=true;now+=2000;await voice.loop(0);assert(voice.networkLostAt);assert.equal(stops,0);fail=false;now+=4000;await voice.loop(0);assert.equal(voice.networkLostAt,0);assert.equal(track.enabled,false);
voice.mute();assert.equal(track.enabled,true);active=false;seq++;await voice.loop(0);assert.equal(stops,1);assert.equal(voice.stream,null);assert.equal(voice.peer,null);
console.log('PASS voice controller: transient disconnect, failed recovery, peer reset, stale epoch, offline/online, mute preservation, remote hangup (mock RTC/API).');
})().catch(e=>{console.error(e);process.exitCode=1;});
