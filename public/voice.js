'use strict';

class RoomVoice {
  constructor(request, identity, mediaDevices = navigator.mediaDevices) {
    this.request = request;
    this.identity = identity;
    this.mediaDevices = mediaDevices;
    this.call = null;
    this.seq = -1;
    this.stream = null;
    this.peer = null;
    this.generation = 0;
    this.pending = false;
    this.message = '';
    this.seenCandidates = new Set();
    this.outgoing = [];
    this.didDescribe = false;
    this.lastHeartbeat = 0;
    this.startedAt = 0;
    this.timer = null;
    this.epoch = 0;
    this.recoverySince = 0;
    this.networkLostAt = 0;
    this.audio = document.createElement('audio');
    this.audio.autoplay = true;
    this.audio.playsInline = true;
    this.audio.hidden = true;
    document.body.append(this.audio);
  }

  update(call, seq) {
    if(Number.isSafeInteger(seq) && seq<this.seq)return;
    if(Number.isSafeInteger(seq))this.seq=seq;
    if(call?.id===this.dismissedId)call=null;
    const changed = this.call?.id !== call?.id;
    const wasActive = this.stream && this.call;
    this.call = call;
    if (!changed && call && (call.epoch??0)>this.epoch && this.stream) {
      this.resetPeer();
      this.epoch=call.epoch;
      this.connectionDeadline=Date.now()+32000;
      this.message='در حال بازیابی تماس…';
    }
    if (changed && wasActive && !this.pending) {
      this.release();
      this.message = 'تماس تموم شد.';
    }
    this.render();
  }

  render() {
    const active=!!this.stream;
    window.RaccoonFoley?.setCallActive(active);
    window.RaccoonExperience?.setCallActive(active);
    const target = document.querySelector('#room-voice');
    if (!target) return;
    if (!this.mediaDevices?.getUserMedia || !window.RTCPeerConnection || !window.isSecureContext) {
      target.innerHTML = '<p class="muted">تماس صوتی در این مرورگر در دسترس نیست.</p>';
      return;
    }
    const role = this.identity()?.role;
    const joined = this.call?.joined[role];
    const ringing = this.call && !joined;
    const connected = this.connected();
    const muted = this.stream?.getAudioTracks().every(track => !track.enabled);
    const micLabel = muted ? 'وصل میکروفون' : 'میوت';
    const label = this.pending ? 'در حال آماده‌کردن تماس…'
      : this.networkLostAt || this.recoverySince || (this.epoch>0 && this.stream && !connected) ? 'در حال بازیابی تماس…'
      : connected ? (muted ? 'تماس وصله · میکروفون میوته' : 'تماس وصله')
      : ringing ? 'همدستت داره زنگ می‌زنه.'
      : joined && this.stream ? (this.call.joined.every(Boolean) ? 'در حال وصل شدن…' : 'منتظر قبول تماس…')
      : 'تماس صوتی';
    const buttons = this.pending ? '<button id="voice-end" class="ghost small">لغو</button>'
      : joined && this.stream ? `<button id="voice-mute" class="ghost small" aria-pressed="${muted}">${micLabel}</button><button id="voice-end" class="danger small">قطع تماس</button>`
      : ringing ? '<button id="voice-start" class="primary small">قبول تماس</button><button id="voice-end" class="ghost small">رد تماس</button>'
      : '<button id="voice-start" class="ghost small">شروع تماس</button>';
    const html = `<span class="voice-label" role="status">${label}</span><div class="row voice-actions">${buttons}${this.needsPlayback?'<button id="voice-play" class="primary small">پخش صدای تماس</button>':''}</div>${this.message?`<p class="voice-feedback" role="status">${this.message}</p>`:''}`;
    if (target.dataset.voice===html) return;
    const focused=document.activeElement?.id;
    target.dataset.voice=html;
    target.innerHTML=html;
    if (focused && target.querySelector('[id="'+focused+'"]')) document.getElementById(focused).focus({preventScroll:true});
    target.querySelector('#voice-start')?.addEventListener('click',()=>this.start());
    target.querySelector('#voice-end')?.addEventListener('click',()=>this.hangup());
    target.querySelector('#voice-mute')?.addEventListener('click',()=>this.mute());
    target.querySelector('#voice-play')?.addEventListener('click',()=>this.playRemote());
  }

  async start() {
    if (this.pending || this.stream) return;
    const identity=this.identity();
    if (!identity) return;
    const invitation=this.call;
    const generation=++this.generation;
    this.pending=true;
    this.message='';
    this.render();
    try {
      const stream=await this.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
      if(generation!==this.generation){stream.getTracks().forEach(track=>track.stop());return;}
      this.stream=stream;
      for(const track of stream.getAudioTracks()){
        track.addEventListener('ended',()=>{
          if(generation===this.generation)this.hangup('میکروفون از دسترس خارج شد.');
        },{once:true});
      }
      // Prime playback in the same interaction as microphone access when the browser allows it.
      this.audio.play().catch(()=>{});
      const result=await this.request('voice',{command:invitation?'accept':'start',callId:invitation?.id},identity);
      if(generation!==this.generation) {
        this.notifyHangup(identity,result.call?.id);
        return;
      }
      if(!result.call || (result.seq<this.seq && this.call?.id!==result.call.id)){
        this.hangup('این تماس تموم شده. دوباره تماس بگیر.',{notify:false});
        return;
      }
      this.call=result.seq<this.seq && this.call?.id===result.call.id ? this.call : result.call;
      this.epoch=this.call.epoch??0;
      this.seq=Math.max(this.seq,result.seq??-1);
      this.startedAt=this.lastHeartbeat=Date.now();
      this.loop(generation);
    } catch (error) {
      if(generation!==this.generation)return;
      this.release();
      this.message=error.name==='NotAllowedError'?'دسترسی میکروفون رو از تنظیمات مرورگر فعال کن.'
        :error.name==='NotFoundError'?'میکروفونی پیدا نشد.':'تماس شروع نشد. دوباره امتحان کن.';
      this.render();
    } finally { if(generation===this.generation){this.pending=false;this.render();} }
  }

  mute() {
    const tracks=this.stream?.getAudioTracks();
    if(!tracks?.length)return;
    const enable=tracks.every(track=>!track.enabled);
    tracks.forEach(track=>{track.enabled=enable;});
    this.render();
  }

  async playRemote() {
    try { await this.audio.play(); this.needsPlayback=false; }
    catch { this.needsPlayback=true; }
    this.render();
  }

  connected() {
    const state=this.peer?.connectionState;
    if(['failed','disconnected','closed'].includes(state))return false;
    return state==='connected' || ['connected','completed'].includes(this.peer?.iceConnectionState);
  }

  createPeer() {
    const peer=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]});
    peer.onicecandidate=event=>{
      if(event.candidate && this.peer===peer) this.outgoing.push(event.candidate.toJSON());
    };
    peer.ontrack=event=>{
      if(this.peer!==peer)return;
      this.audio.srcObject=event.streams[0]??new MediaStream([event.track]);
      this.playRemote();
    };
    const updateConnection=()=>{
      if(this.peer!==peer)return;
      if(this.connected()){
        this.recoverySince=0;this.connectionDeadline=0;
        if(!this.networkLostAt)this.message='';
      } else if(['failed','disconnected'].includes(peer.connectionState)||['failed','disconnected'].includes(peer.iceConnectionState)){
        this.recoverySince ||= Date.now();
      }
      this.render();
    };
    peer.onconnectionstatechange=updateConnection;
    peer.oniceconnectionstatechange=updateConnection;
    for(const track of this.stream.getAudioTracks())peer.addTrack(track,this.stream);
    this.peer=peer;
    return peer;
  }

  async negotiate(result, generation, identity) {
    const peer=this.peer??this.createPeer();
    const epoch=this.epoch, callId=this.call.id;
    const valid=()=>generation===this.generation && peer===this.peer && epoch===this.epoch;
    const isCaller=this.call.caller===identity.role;
    const remote=result.remote;
    if(remote?.description && !peer.remoteDescription)await peer.setRemoteDescription(remote.description);
    if(!valid())return;
    if(peer.remoteDescription)for(const candidate of remote?.candidates??[]){
      const key=candidate.candidate+'|'+candidate.sdpMid;
      if(this.seenCandidates.has(key))continue;
      try{await peer.addIceCandidate(candidate);if(valid())this.seenCandidates.add(key);}catch{}
      if(!valid())return;
    }
    if(!valid())return;
    if(!peer.localDescription && (isCaller || peer.remoteDescription)){
      const description=isCaller?await peer.createOffer():await peer.createAnswer();
      if(!valid())return;
      await peer.setLocalDescription(description);
    }
    if(!valid())return;
    const local=peer.localDescription;
    const description=!this.didDescribe&&local?{type:local.type,sdp:local.sdp}:undefined;
    const candidates=this.outgoing.slice(0,16);
    if(description||candidates.length){
      await this.request('voice',{command:'signal',callId,epoch,description,candidates},identity);
      if(!valid())return;
      this.didDescribe ||= Boolean(description);
      this.outgoing.splice(0,candidates.length);
    }
  }

  async loop(generation) {
    const identity=this.identity();
    if(generation!==this.generation || !this.stream || !identity)return;
    try {
      const state=await this.request('voice-state',{},identity);
      if(generation!==this.generation || state.seq<this.seq)return;
      if(!state.call || state.call.id!==this.call?.id){
        this.update(state.call,state.seq);
        return;
      }
      this.update(state.call,state.seq);
      const now=Date.now();
      const together=this.call.joined.every(Boolean);
      if(this.networkLostAt){this.networkLostAt=0;this.message='';}
      if(this.connected()){this.connectionDeadline=0;this.recoverySince=0;}
      else if(together && !this.connectionDeadline)this.connectionDeadline=now+32000;
      if(!together && now-this.startedAt>60000){this.hangup('همدستت هنوز تماس رو قبول نکرده.');return;}
      if(now-this.lastHeartbeat>18000){
        await this.request('voice',{command:'heartbeat',callId:this.call.id},identity);
        if(generation!==this.generation)return;
        this.lastHeartbeat=Date.now();
      }
      if(generation!==this.generation || (state.call.epoch??0)!==this.epoch)return;
      const failed=this.peer?.connectionState==='failed'||this.peer?.iceConnectionState==='failed';
      const dropped=this.recoverySince && now-this.recoverySince>=8000;
      const expired=this.connectionDeadline && now>this.connectionDeadline;
      if(together && !this.connected() && (failed||dropped||expired)){
        if(this.epoch>=3){this.hangup('تماس بازیابی نشد؛ دوباره تماس بگیر یا از چت استفاده کن.');return;}
        const result=await this.request('voice',{command:'recover',callId:this.call.id,epoch:this.epoch},identity);
        if(generation!==this.generation)return;
        this.update(result.call,result.seq);
        return;
      }
      if(together)await this.negotiate(state,generation,identity);
      this.render();
    } catch (error) {
      if(generation!==this.generation)return;
      // A stale signaling write is resolved by the next authoritative poll.
      if(error.status===409)return;
      if([403,404].includes(error.status)){this.hangup('تماس تموم شد.',{notify:false});return;}
      this.networkLostAt ||= Date.now();
      this.render();
      if(Date.now()-this.networkLostAt>65000){this.hangup('ارتباط تماس قطع شد.');}
    } finally {
      if(generation===this.generation && this.stream){
        this.timer=setTimeout(()=>this.loop(generation),this.connected()&&!this.networkLostAt?4200:1000);
      }
    }
  }

  resetPeer() {
    const peer=this.peer;
    this.peer=null;
    if(peer){peer.onicecandidate=null;peer.ontrack=null;peer.onconnectionstatechange=null;peer.oniceconnectionstatechange=null;peer.close();}
    this.audio.srcObject=null;
    this.needsPlayback=false;
    this.seenCandidates.clear();
    this.outgoing=[];
    this.didDescribe=false;
    this.recoverySince=0;
  }

  release() {
    this.generation++;
    clearTimeout(this.timer);
    this.resetPeer();
    this.stream?.getTracks().forEach(track=>track.stop());
    this.stream=null;
    this.epoch=0;
    this.networkLostAt=0;
    this.connectionDeadline=0;
    this.pending=false;
  }

  notifyHangup(identity,callId) {
    if(!identity||!callId)return;
    fetch('/api/voice',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,body:JSON.stringify({
      code:identity.code,token:identity.token,command:'hangup',callId
    })}).catch(()=>{});
  }

  hangup(message='تماس قطع شد.', { notify=true } = {}) {
    const identity=this.identity();
    const id=this.call?.id;
    this.release();
    this.call=null;
    this.dismissedId=id;
    this.message=message;
    if(notify)this.notifyHangup(identity,id);
    this.render();
  }
}
