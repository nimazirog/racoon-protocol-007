/* Local, reversible gesture previews. Only committed changes reach the draft. */
const RaccoonMechanics=(()=>{
  const mod=(v,n)=>((v%n)+n)%n;
  const wrapAngle=v=>mod(v+180,360)-180;
  function bindPointer(el,begin,move,finish){
    let drag=null;
    function end(event,commit){
      if(!drag||drag.id!==event.pointerId)return;
      const current=drag;drag=null;
      el.classList.remove('mechanic-dragging');
      if(el.hasPointerCapture(event.pointerId))el.releasePointerCapture(event.pointerId);
      if(el.isConnected)finish(current,commit);
    }
    el.addEventListener('pointerdown',event=>{
      if(drag||!event.isPrimary||event.button!==0)return;
      const data=begin(event);if(!data)return;
      event.preventDefault();drag={...data,id:event.pointerId};
      el.setPointerCapture(event.pointerId);el.classList.add('mechanic-dragging');
    });
    el.addEventListener('pointermove',event=>{if(drag?.id===event.pointerId)move(drag,event);});
    el.addEventListener('pointerup',event=>end(event,true));
    el.addEventListener('pointercancel',event=>end(event,false));
    el.addEventListener('lostpointercapture',event=>end(event,false));
  }
  function bind(root,{digits=[],rings=[],onDigit,onRing}){
    root.querySelectorAll('[data-dial-grip]').forEach(grip=>{
      const i=Number(grip.dataset.dialGrip),input=root.querySelector(`[data-digit="${i}"]`);
      const read=()=>Number(digits[i]);
      const preview=v=>{input.value=v;grip.dataset.preview=String(v);};
      bindPointer(grip,e=>({start:read(),y:e.clientY,step:0,moved:false}), (d,e)=>{
        const dy=d.y-e.clientY;d.moved ||= Math.abs(dy)>7;
        d.step=Math.round(dy/24);preview(mod(d.start+d.step,10));
      },(d,commit)=>{
        preview(d.start);if(commit){const next=mod(d.start+(d.moved?d.step:1),10);if(next!==d.start)onDigit(i,next);}
      });
      // Pointer actions are handled above; native keyboard/assistive clicks remain available.
      grip.addEventListener('click',e=>{if(e.detail===0)onDigit(i,mod(read()+1,10));});
    });
    const svg=root.querySelector('[data-rotary-lock]');if(!svg)return;
    const angle=e=>{const box=svg.getBoundingClientRect();return Math.atan2(e.clientY-box.top-box.height/2,e.clientX-box.left-box.width/2)*180/Math.PI;};
    const setAngle=(g,a)=>g.setAttribute('transform',`rotate(${a} 110 110)`);
    bindPointer(svg,e=>{
      const g=e.target.closest('[data-rotary-ring]');if(!g)return null;
      const i=Number(g.dataset.rotaryRing);return {g,i,start:Number(rings[i]),last:angle(e),total:0,moved:false};
    },(d,e)=>{
      const a=angle(e);d.total+=wrapAngle(a-d.last);d.last=a;d.moved ||= Math.abs(d.total)>7;
      setAngle(d.g,-d.start*45+d.total);
    },(d,commit)=>{
      setAngle(d.g,-d.start*45);
      if(commit){const next=mod(d.start+(d.moved?-Math.round(d.total/45):1),8);if(next!==d.start)onRing(d.i,next);}
    });
  }
  return {bind};
})();
