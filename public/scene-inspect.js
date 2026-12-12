/* In-place inspection uses only the current authenticated player view. */
window.RaccoonSceneInspect=(()=>{
  let current=null, camera=null;
  const key=s=>s&&`${s.code}:${s.index}:${s.role}`;
  function dispose(){current?.shelf.remove();current=null;}
  // Only explicit, server-published board pins enter this view. Never infer a partner's discoveries.
  function paintPins(s){
    const v=camera;if(!v)return;
    if(!v.dialog.isConnected||!v.dialog.open||key(s)!==v.key){v.layer.remove();v.status.remove();camera=null;return;}
    const pins=(s.board?.items||[]).filter(n=>n.role!==s.role&&n.stage===s.index+1&&n.object!==undefined&&Number.isFinite(n.x)&&Number.isFinite(n.y)&&n.x>=0&&n.x<=100&&n.y>=0&&n.y<=100);
    const sig=JSON.stringify(pins.map(n=>[n.id,n.x,n.y]));if(sig===v.signature)return;v.signature=sig;
    v.layer.replaceChildren();for(const n of pins){const marker=document.createElement('span');marker.className='partner-pin explorer-partner-pin';marker.style.setProperty('--x',n.x+'%');marker.style.setProperty('--y',n.y+'%');marker.textContent='📍';marker.setAttribute('aria-hidden','true');v.layer.append(marker);}
    v.status.textContent=pins.length?`${pins.length.toLocaleString('fa-IR')} علامت از همدست در این اتاق`:'هنوز علامتی از همدست نیست.';
  }
  function attach(dialog,s){
    const markers=dialog.querySelector('.explorer-markers'),tools=dialog.querySelector('.explorer-tools');if(!dialog.open||!markers||!tools)return;
    camera?.layer.remove();camera?.status.remove();
    const layer=document.createElement('div');layer.className='explorer-shared-pins';markers.append(layer);
    const status=document.createElement('p');status.className='explorer-pin-status';status.setAttribute('role','status');tools.after(status);
    const v={dialog,key:key(s),layer,status,signature:null};camera=v;dialog.addEventListener('close',()=>{if(camera===v){layer.remove();status.remove();camera=null;}},{once:true});paintPins(s);
  }
  function render(s){
    paintPins(s);
    const c=current;if(!c)return;
    if(!c.dialog.isConnected||!c.dialog.open||key(s)!==c.key){dispose();return;}
    const objects=s.hunt?.objects||[];
    for(const b of c.dialog.querySelectorAll('[data-inspect]')){
      const o=objects.find(o=>o.id===b.dataset.inspect&&!o.hidden);
      b.hidden=!o;b.disabled=!o;b.classList.toggle('found',!!o?.seen);
      b.classList.toggle('scene-inspect-selected',!!o&&o.id===c.id);
      b.setAttribute('aria-pressed',String(!!o&&o.id===c.id));
      if(o&&b.firstElementChild)b.firstElementChild.textContent=o.seen?'✓':'⌕';
    }
    const o=objects.find(o=>o.id===c.id&&!o.hidden);
    if(!o){c.shelf.hidden=true;return;}c.shelf.hidden=false;
    const title=c.shelf.querySelector('h3'),desc=c.shelf.querySelector('[data-description]'),result=c.shelf.querySelector('[data-result]');
    title.textContent=o.seen?(o.name||o.label):o.label;
    desc.textContent=o.seen?(o.description||''):(c.pending?'در حال بررسی…':'برای بررسی دوباره تلاش کن.');
    result.textContent=o.seen?[o.extra?.active?o.extra.after:null,o.extra?.active?o.extra.reply:null,o.hiddenNumber?`شمارهٔ کم‌رنگ: ${o.hiddenNumber}`:null,o.partnerSymbols?.length?`نشانه‌ها: ${o.partnerSymbols.join('  ')}`:null].filter(Boolean).join('\n'):'';
    result.hidden=!result.textContent;
    const extra=c.shelf.querySelector('[data-extra]'),deep=c.shelf.querySelector('[data-deep]'),retry=c.shelf.querySelector('[data-retry]'),full=c.shelf.querySelector('[data-full]');
    extra.hidden=!o.seen||!o.extra;extra.disabled=c.pending;extra.textContent=o.extra?.active?'برگرداندن به حالت اول':o.extra?.label||'';extra.setAttribute('aria-pressed',String(!!o.extra?.active));
    deep.hidden=!o.seen||!o.interaction;deep.disabled=c.pending||!!o.interacted;deep.textContent=o.interacted?'✓ بررسی شد':o.interactionLabel||'';
    retry.hidden=!!o.seen;retry.disabled=c.pending;full.disabled=c.pending||!o.seen;
    const pin=c.shelf.querySelector('[data-pin]'),pinned=(s.board?.items||[]).some(n=>n.role===s.role&&n.stage===s.index+1&&n.object===o.id);
    pin.hidden=!o.seen;pin.disabled=c.pending||pinned;pin.textContent=pinned?'✓ علامت ثبت شد':'📍 علامت برای همدست';
    c.shelf.setAttribute('aria-busy',String(c.pending));if(s.echo)window.RaccoonEcho?.mount(c.shelf,o.id,s,c.send);if(s.film)window.RaccoonFilm?.mount(c.shelf,o.id,s,c.send);if(s.tray)window.RaccoonTray?.mount(c.shelf,o.id,s,c.send);
  }
  async function run(c,name,payload){if(c!==current||c.pending||key(c.getState())!==c.key||!c.dialog.open)return;
    c.pending=true;render(c.getState());try{await c.send(name,payload)}catch{}finally{c.pending=false;if(c===current)render(c.getState());}}
  function select(dialog,id,getState,send,openDetail){
    const s=getState();if(!dialog?.open||!s?.hunt||!s.hunt.objects.some(o=>o.id===id&&!o.hidden))return;
    if(current?.dialog!==dialog||current.key!==key(s)||!current.shelf.isConnected){
      dispose();const shelf=document.createElement('section');shelf.className='scene-inspect-shelf';shelf.setAttribute('aria-label','بررسی شیء در اتاق');
      shelf.innerHTML='<div class="row spread"><h3></h3><button type="button" class="ghost small" data-dismiss aria-label="بستن بررسی شیء">×</button></div><p data-description></p><p data-result role="status" hidden></p><div class="scene-inspect-actions"><button type="button" class="ghost" data-retry>بررسی دوباره</button><button type="button" class="ghost" data-extra hidden></button><button type="button" class="ghost" data-deep hidden></button><button type="button" class="ghost" data-pin hidden></button><button type="button" class="ghost" data-full>نمای کامل شیء</button></div>';
      dialog.querySelector('.explorer-viewport').after(shelf);
      const c={dialog,key:key(s),shelf,id,getState,send,openDetail,pending:false};current=c;
      const chosen=()=>c.getState()?.hunt?.objects.find(o=>o.id===c.id&&!o.hidden);
      shelf.querySelector('[data-dismiss]').onclick=()=>{c.id=null;render(c.getState());};
      shelf.querySelector('[data-retry]').onclick=()=>{const o=chosen();if(o&&!o.seen)void run(c,'inspect-object',{object:o.id})};
      shelf.querySelector('[data-extra]').onclick=()=>{const o=chosen();if(o?.seen&&o.extra)void run(c,'extra-interact',{object:o.id})};
      shelf.querySelector('[data-deep]').onclick=()=>{const o=chosen();if(o?.seen&&o.interaction&&!o.interacted)void run(c,'deep-interact',{object:o.id,method:o.interaction})};
      shelf.querySelector('[data-pin]').onclick=()=>{const o=chosen(),s=c.getState();if(o?.seen&&!(s.board?.items||[]).some(n=>n.role===s.role&&n.stage===s.index+1&&n.object===o.id))void run(c,'board-pin',{object:o.id});};
      shelf.querySelector('[data-full]').onclick=()=>{const o=chosen();if(o?.seen&&!c.pending&&key(c.getState())===c.key){dialog.close();c.openDetail(o.id);}};
      dialog.addEventListener('close',()=>{if(current===c)dispose()},{once:true});
    }
    const c=current;if(c.pending)return;c.id=id;render(s);
    if(!s.hunt.objects.find(o=>o.id===id).seen)void run(c,'inspect-object',{object:id});
  }
  return {select,render,attach};
})();
