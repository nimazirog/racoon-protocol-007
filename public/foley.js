/* Local procedural sound effects. No puzzle data, network requests or clue audio. */
window.RaccoonFoley=(()=>{
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  let enabled=false,volume=.65,duck=false,ctx=null,bus=null,noise=null,epoch=0;
  const live=new Set();let last=new Map();
  try{const x=localStorage.getItem('raccoonEffectsVolume');if(x!==null&&Number.isFinite(Number(x)))volume=clamp(Number(x),0,1)}catch{}
  function level(){return enabled&&!document.hidden?volume*(duck?.24:1):0}
  function update(){if(bus){const t=ctx.currentTime;bus.gain.cancelScheduledValues(t);bus.gain.setTargetAtTime(level(),t,.025)}}
  function stop(){epoch++;for(const n of live){try{n.stop()}catch{}}live.clear();last.clear()}
  function setEnabled(v){enabled=!!v;if(!enabled)stop();update()}
  function setVolume(v){if(!Number.isFinite(v))return;volume=clamp(v,0,1);try{localStorage.setItem('raccoonEffectsVolume',String(volume))}catch{}update()}
  function setCallActive(v){if(duck!==!!v){duck=!!v;update()}}
  async function unlock(){if(!enabled||document.hidden)return false;try{if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();bus=ctx.createGain();bus.gain.value=level();const compressor=ctx.createDynamicsCompressor();bus.connect(compressor).connect(ctx.destination);noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.65),ctx.sampleRate);const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;}if(ctx.state!=='running')await ctx.resume();return ctx.state==='running'}catch{return false}}
  function track(n,cleanup,t,d){live.add(n);n.onended=()=>{live.delete(n);try{n.disconnect();for(const x of cleanup)x.disconnect()}catch{}};n.start(t);n.stop(t+d+.005)}
  function hit(t,d,f,end,amp,type='sine'){const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+d);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(amp,t+.005);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(bus);track(o,[g],t,d)}
  function rustle(t,d,cut,amp,kind='bandpass'){const n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();n.buffer=noise;f.type=kind;f.frequency.setValueAtTime(cut,t);f.frequency.exponentialRampToValueAtTime(cut*.6,t+d);f.Q.value=.7;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(amp,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+d);n.connect(f).connect(g).connect(bus);track(n,[f,g],t,d)}
  const effects={
    tap:t=>hit(t,.045,460,200,.07,'triangle'),
    click:t=>{rustle(t,.035,2800,.13);hit(t,.045,720,330,.035,'triangle')},
    paper:t=>{rustle(t,.13,2600,.17);rustle(t+.075,.16,4400,.12)},
    wood:t=>{rustle(t,.24,420,.15,'lowpass');hit(t,.14,145,65,.1,'triangle');hit(t+.22,.08,120,55,.09)},
    drawer:t=>{rustle(t,.29,750,.13);hit(t,.12,115,75,.045);hit(t+.26,.075,150,60,.11,'triangle')},
    metal:t=>{rustle(t,.055,3200,.12);hit(t,.18,1220,920,.055);hit(t,.11,1870,1650,.025)},
    gear:t=>{for(let i=0;i<3;i++){rustle(t+i*.045,.028,1900,.1);hit(t+i*.045,.045,460-i*55,190,.04,'triangle')}},
    glass:t=>{hit(t,.22,1480,1430,.06);hit(t,.13,2220,2110,.022)},
    open:t=>{rustle(t,.15,900,.12);hit(t+.12,.14,440,280,.07,'triangle')},
    discover:t=>{hit(t,.14,440,440,.055);hit(t+.085,.19,659,659,.05)},
    send:t=>{hit(t,.11,330,680,.045,'triangle');hit(t+.08,.08,760,820,.045)},
    win:t=>[392,523,659].forEach((f,i)=>hit(t+i*.095,.23,f,f,.065)),
    error:t=>{hit(t,.13,180,145,.055,'triangle');hit(t+.10,.12,145,115,.035)},
    laugh:t=>[440,520,440,580].forEach((f,i)=>hit(t+i*.085,.085,f,f*.85,.045,'triangle'))
  };
  async function play(name='tap'){if(!enabled||!volume||document.hidden)return false;const token=epoch; if(!await unlock()||token!==epoch||!enabled||!volume||document.hidden)return false;const now=ctx.currentTime,fn=Object.hasOwn(effects,name)?effects[name]:effects.tap;if(live.size>32||now-(last.get(fn)??-Infinity)<.055)return false;last.set(fn,now);try{fn(now+.005);return true}catch{return false}}
  document.addEventListener('pointerdown',()=>{if(enabled)void unlock()},{passive:true});document.addEventListener('keydown',()=>{if(enabled)void unlock()});document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();update()});window.addEventListener('pagehide',stop);
  return {play,setEnabled,setVolume,setCallActive,getVolume:()=>volume};
})();
