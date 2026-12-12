/* Render only the authenticated player's already-disclosed optional object state.
   No puzzle evaluation, no partner state, and no new controls or network requests. */
window.RaccoonObjectFeedback=(()=>{
  const lights={hall:{'3':'dark'},control:{'3':'warm'},cinema:{'4':'warm'},lab:{'3':'blue'}};
  let key=null,previous=new Map();
  const sceneSelector='.hunt-image,.explorer-world';
  function read(s){return new Map((s?.hunt?.objects||[]).filter(o=>o.seen&&!o.hidden&&typeof o.id==='string'&&Number.isFinite(o.x)&&Number.isFinite(o.y)&&o.x>=0&&o.x<=100&&o.y>=0&&o.y<=100&&o.extra&&typeof o.extra.active==='boolean').map(o=>[o.id,{id:o.id,x:o.x,y:o.y,active:o.extra.active}]));}
  function anchor(el,o){el.style.setProperty('--object-x',o.x+'%');el.style.setProperty('--object-y',o.y+'%');}
  function paint(s){
    const next=s?.hunt?JSON.stringify([s.code,s.index,s.role]):null;
    const objects=read(s),changes=[];
    if(next!==null&&next===key)for(const o of objects.values())if(previous.has(o.id)&&previous.get(o.id).active!==o.active)changes.push(o);
    key=next;previous=objects;
    for(const scene of document.querySelectorAll(sceneSelector)){
      const dialog=scene.closest('dialog');
      if(dialog&&!dialog.open)continue;
      let layer=scene.querySelector(':scope > .object-feedback');
      if(!next){layer?.remove();continue;}
      if(!layer){layer=document.createElement('div');layer.className='object-feedback';layer.setAttribute('aria-hidden','true');scene.append(layer);}
      if(layer.dataset.key!==next){layer.replaceChildren();layer.dataset.key=next;delete layer.dataset.signature;}
      const modes=lights[scene.dataset.roomArt]||{};
      const active=[...objects.values()].filter(o=>o.active&&Object.hasOwn(modes,o.id));
      const signature=JSON.stringify(active.map(o=>[o.id,o.x,o.y,modes[o.id]]));
      if(layer.dataset.signature!==signature){
        layer.querySelectorAll('.object-state-light').forEach(el=>el.remove());
        for(const o of active){const light=document.createElement('i');light.className='object-state-light';light.dataset.mode=modes[o.id];anchor(light,o);layer.prepend(light);}
        layer.dataset.signature=signature;
      }
      for(const o of changes){
        const pulse=document.createElement('i');pulse.className='object-action-pulse';anchor(pulse,o);layer.append(pulse);
        pulse.addEventListener('animationend',()=>pulse.remove(),{once:true});
        // Also remove when motion is disabled, or the page is hidden.
        setTimeout(()=>pulse.remove(),700);
      }
    }
  }
  return {paint};
})();
