// Local selection only. The existing explicit combine button owns all server commands.
const RaccoonWorkbench=(()=>{
 let active=null;
 function cancel(){if(active)active.finish(null);}
 function bind(root,{selection,ready,onSelect}){
  cancel();
  for(const scope of root.querySelectorAll('.deep-panel,.hunt-workbench')){
   const deep=scope.classList.contains('deep-panel'),mode=deep?'deep':'main';
   const confirm=scope.querySelector(deep?'#deep-combine':'#combine');if(!confirm){scope.querySelectorAll('[data-bench-grip]').forEach(g=>g.hidden=true);continue;}
   const cards=[...scope.querySelectorAll('[data-card]:not([data-static])')];
   const slots=[...scope.querySelectorAll('[data-bench-slot]')];
   const clear=scope.querySelector('[data-bench-clear]');
   const live=scope.querySelector('[data-bench-status]');
   const type=c=>c.classList.contains('blue')?'blue':'red';
   const key=t=>deep?'deep'+t[0].toUpperCase()+t.slice(1):t;
   const name=c=>c?.querySelector('strong')?.textContent||'';
   const current=()=>scope.isConnected&&root.contains(scope);
   function refresh(){
    for(const t of ['blue','red'])if(!cards.some(c=>type(c)===t&&c.dataset.card===selection[key(t)]))selection[key(t)]=null;
    for(const c of cards){const yes=selection[key(type(c))]===c.dataset.card;c.classList.toggle('chosen',yes);c.setAttribute('aria-pressed',String(yes));}
    for(const slot of slots){const c=cards.find(c=>type(c)===slot.dataset.benchSlot&&c.dataset.card===selection[key(type(c))]);slot.textContent=c?name(c):slot.dataset.empty;slot.classList.toggle('filled',!!c);}
    const pair=!!selection[key('blue')]&&!!selection[key('red')];confirm.disabled=!pair||!ready(mode);if(clear)clear.disabled=!selection[key('blue')]&&!selection[key('red')];
    if(live)live.textContent=pair?'دو شیء روی میز آماده‌اند. برای امتحان، ترکیب را بزن.':'با لمس کارت‌ها یا کشیدن دستگیره، اشیا رو روی میز بذار.';
   }
   function choose(card,other=null,toggle=false){if(!current())return;const k=key(type(card));selection[k]=toggle&&selection[k]===card.dataset.card?null:card.dataset.card;if(other)selection[key(type(other))]=other.dataset.card;refresh();onSelect?.();}
   for(const c of cards){
    const grip=c.querySelector('[data-bench-grip]');let suppressUntil=0;
    c.onclick=()=>{if(performance.now()<suppressUntil)return;choose(c,null,true);};
    if(!grip)continue;
    grip.addEventListener('pointerdown',e=>{
     if(!e.isPrimary||e.button!==0||active||!current())return;
     const id=e.pointerId,x=e.clientX,y=e.clientY;let moved=false,ghost=null,target=null,raf=0,px=x,py=y,observer;
     const allowed=t=>cards.includes(t)&&t!==c&&type(t)!==type(c)||slots.includes(t)&&t.dataset.benchSlot===type(c);
     const locate=(a,b)=>{const hit=document.elementFromPoint(a,b)?.closest('[data-card],[data-bench-slot]');return allowed(hit)?hit:null;};
     function paint(){raf=0;if(!ghost)return;ghost.style.transform=`translate3d(${px+14}px,${py+14}px,0)`;const next=locate(px,py);if(next!==target){target?.classList.remove('bench-drop-over');target=next;target?.classList.add('bench-drop-over');}}
     function move(ev){if(ev.pointerId!==id)return;if(!current()){finish(null);return;}px=ev.clientX;py=ev.clientY;if(!moved&&Math.hypot(px-x,py-y)<9)return;if(!moved){moved=true;ghost=document.createElement('div');ghost.className='bench-drag-preview '+type(c);ghost.setAttribute('aria-hidden','true');ghost.textContent=name(c);document.body.append(ghost);c.classList.add('bench-lifted');scope.classList.add('bench-dragging');}ev.preventDefault();if(!raf)raf=requestAnimationFrame(paint);}
     function finish(drop){if(active?.finish!==finish)return;active=null;observer?.disconnect();if(raf)cancelAnimationFrame(raf);ghost?.remove();target?.classList.remove('bench-drop-over');c.classList.remove('bench-lifted');scope.classList.remove('bench-dragging');grip.removeEventListener('pointermove',move);grip.removeEventListener('pointerup',up);grip.removeEventListener('pointercancel',abort);grip.removeEventListener('lostpointercapture',abort);window.removeEventListener('keydown',escape);window.removeEventListener('blur',abort);document.removeEventListener('visibilitychange',hidden);if(grip.hasPointerCapture(id))grip.releasePointerCapture(id);if(moved){suppressUntil=performance.now()+350;if(drop&&current())choose(c,cards.includes(drop)?drop:null);}}
     function up(ev){if(ev.pointerId===id)finish(moved?locate(ev.clientX,ev.clientY):null);}
     function abort(ev){if(ev.pointerId===undefined||ev.pointerId===id)finish(null);}
     function escape(ev){if(ev.key==='Escape')finish(null);}
     function hidden(){if(document.hidden)finish(null);}
     active={finish};try{grip.setPointerCapture(id);}catch{finish(null);return;}
     grip.addEventListener('pointermove',move);grip.addEventListener('pointerup',up);grip.addEventListener('pointercancel',abort);grip.addEventListener('lostpointercapture',abort);window.addEventListener('keydown',escape);window.addEventListener('blur',abort);document.addEventListener('visibilitychange',hidden);observer=new MutationObserver(()=>{if(!current())finish(null)});observer.observe(root,{childList:true,subtree:true});
    });
   }
   if(clear)clear.onclick=()=>{cancel();selection[key('blue')]=selection[key('red')]=null;refresh();};refresh();
  }
 }
 return {bind,cancel};
})();
