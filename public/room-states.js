/* State artwork is presentation-only, using the current authenticated player's
   disclosed object status. No server commands or puzzle content. */
window.RaccoonRoomStates=(()=>{
  const art=Array.isArray(window.RaccoonHallStates)?window.RaccoonHallStates:[];
  let previous={key:null,states:new Map()};
  const active=o=>!!(o?.seen&&!o.hidden&&((o.id==='3'&&o.extra?.active===true)||(['2','7'].includes(o.id)&&o.interacted===true)));
  function frontAsset(room,o){return room==='hall'&&o?.seen&&!o.hidden&&['2','3'].includes(o.id)?`/assets/hall-detail-${o.id}-front.webp?v=5017`:null}
  function detailAsset(room,o){return room==='hall'&&active(o)?art.find(p=>p.id===o.id)?.detail||frontAsset(room,o):frontAsset(room,o)}
  // Fall back to the original object art, then a calibrated crop of the room.
  // Avoid retry loops even when every optional detail asset is missing.
  function bindDetail(root,room,o){
    const img=root.querySelector('.hunt-closeup .object-art');if(!img||!o)return;
    if(!detailAsset(room,o))return;
    const candidates=[frontAsset(room,o),window.RaccoonArt.objectAsset(room,o.id)].filter(Boolean);
    const tried=new Set([img.getAttribute('src')]);
    const recover=()=>{
      if(!img.isConnected)return;
      const next=candidates.find(url=>!tried.has(url));
      if(next){tried.add(next);img.src=next;return}
      img.removeEventListener('error',recover);
      const crop=document.createElement('div');crop.className='object-crop calibrated-crop';
      crop.dataset.cropX=o.x;crop.dataset.cropY=o.y;
      const original=document.createElement('img');original.alt=img.alt;original.draggable=false;
      original.addEventListener('error',()=>{crop.remove();},{once:true});
      original.src=window.RaccoonArt.roomAsset(room);crop.append(original);img.replaceWith(crop);
      window.RaccoonArt.bindCloseup(root);
    };
    img.addEventListener('error',recover);
    if(img.complete&&!img.naturalWidth)recover();
  }
  function paint(s){
    const objects=s?.hunt?.objects||[];
    const selected=art.filter(p=>objects.some(o=>o.id===p.id&&active(o)));
    const key=s?.hunt?JSON.stringify([s.code,s.index,s.role]):null;
    const states=new Map(objects.filter(o=>o.seen&&!o.hidden).map(o=>[o.id,active(o)]));
    // First display, room/role changes and rediscovery never replay an action.
    const changed=new Set(key&&previous.key===key?selected.filter(p=>previous.states.get(p.id)===false).map(p=>p.id):[]);
    previous={key,states};
    for(const scene of document.querySelectorAll('.hunt-image,.explorer-world')){
      let layer=scene.querySelector(':scope > .room-state-art');
      if(!key||scene.dataset.roomArt!=='hall'||scene.closest('dialog')&&!scene.closest('dialog').open){layer?.remove();scene.classList.remove('hall-lamp-off');continue}
      if(!layer){layer=document.createElement('div');layer.className='room-state-art';layer.setAttribute('aria-hidden','true');scene.append(layer)}
      if(layer.dataset.key!==key){layer.replaceChildren();layer.dataset.key=key}
      const ids=new Set(selected.map(p=>p.id));
      for(const img of layer.children)if(!ids.has(img.dataset.stateId))img.remove();
      for(const p of selected){if(layer.querySelector(`[data-state-id="${p.id}"]`))continue;
        const img=document.createElement('img');img.className='room-state-patch';img.dataset.stateId=p.id;img.alt='';img.draggable=false;
        Object.assign(img.style,{left:p.x+'%',top:p.y+'%',width:p.w+'%',height:p.h+'%'});
        const motionAllowed=()=>!scene.classList.contains('living-off')&&!document.hidden&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const animate=changed.has(p.id)&&motionAllowed();
        img.addEventListener('load',()=>{if(img.isConnected){
          img.classList.add('state-ready');
          if(animate&&previous.key===key&&previous.states.get(p.id)===true&&motionAllowed()){
            img.classList.add(p.id==='3'?'state-light-arrive':'state-turn-arrive');
            const finish=()=>img.classList.remove('state-light-arrive','state-turn-arrive');
            img.addEventListener('animationend',finish,{once:true});
            img.addEventListener('animationcancel',finish,{once:true});
          }
          if(p.id==='3')scene.classList.add('hall-lamp-off');
        }},{once:true});
        img.addEventListener('error',()=>{img.classList.add('state-failed');if(p.id==='3')scene.classList.remove('hall-lamp-off')},{once:true});
        layer.append(img);img.src=p.src;
      }
      scene.classList.toggle('hall-lamp-off',!!layer.querySelector('[data-state-id="3"].state-ready'));
    }
  }
  return {paint,detailAsset,bindDetail};
})();
