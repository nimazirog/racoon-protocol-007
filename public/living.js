/* Presentation only. Anchors are light sources, never puzzle coordinates. */
window.RaccoonLiving=(()=>{
  const lights={
    hall:[[50,14,32,62,'#83bcff','window'],[92,21,17,42,'#ffd3a0','lamp']],
    control:[[30,22,46,46,'#77cfff','screen'],[39,44,20,29,'#c7ffb8','lamp']],
    kitchen:[[50,8,36,48,'#ffd09b','lamp'],[94,17,22,45,'#78bbff','window']],
    cinema:[[48,37,42,38,'#eed5b3','screen'],[95,9,15,28,'#ffd09b','lamp']],
    vault:[[48,14,25,48,'#ffd29a','lamp'],[95,14,20,48,'#ffca85','lamp']],
    lab:[[13,18,26,54,'#75c6ff','window'],[55,9,25,45,'#ffdbab','lamp']],
    hideout:[[70,17,45,57,'#78baff','window'],[34,36,26,36,'#ffce87','lamp']],
    final:[[21,36,25,55,'#ffd29b','lamp'],[92,21,20,60,'#82b5ff','window']]
  };
  let enabled=true;try{enabled=localStorage.getItem('raccoonLiving')!=='off'}catch{}
  const scenes=new Set();
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const entry of entries)entry.target.classList.toggle('living-in-view',entry.isIntersecting);
  }):null;
  function prune(){for(const scene of scenes)if(!scene.isConnected){observer?.unobserve(scene);scenes.delete(scene)}}
  // One observer, no animation JS loop. Remove detached scenes after story redraws.
  const cleanup=new MutationObserver(prune);cleanup.observe(document.body,{childList:true,subtree:true});
  function update(){prune();for(const scene of scenes)scene.classList.toggle('living-off',!enabled);document.querySelectorAll('[data-living-toggle]').forEach(b=>{b.setAttribute('aria-pressed',String(enabled));b.textContent=enabled?'حرکت محیط: روشن':'حرکت محیط: خاموش'});document.documentElement.classList.toggle('living-page-hidden',document.hidden)}
  document.addEventListener('visibilitychange',update);
  function control(container){if(!container||container.querySelector('[data-living-toggle]'))return;const b=document.createElement('button');b.type='button';b.className='ghost small living-toggle';b.dataset.livingToggle='';b.title='حرکت تزئینی نور و محیط؛ روی معماها اثر ندارد';b.onclick=()=>{enabled=!enabled;try{localStorage.setItem('raccoonLiving',enabled?'on':'off')}catch{}update()};container.append(b);update()}
  // Keep the baked image and the combined layer as fallbacks. All sprites are
  // presentation-only; the existing server-authorized markers remain the controls.
  const layerUrls=['/assets/room-hall-base-layer.webp?v=5011','/assets/room-hall-prop-layer.webp?v=5011'];
  const manifest=Array.isArray(window.RaccoonHallProps)?window.RaccoonHallProps:[];
  const decode=src=>{const img=new Image();img.src=src;return img.decode()};
  let hallReady;
  function loadHall(){return hallReady??=(async()=>{
    try{await decode(layerUrls[0])}catch{return 'baked'}
    if(manifest.length===4){try{await Promise.all(manifest.map(p=>decode(p.src)));return 'independent'}catch{}}
    try{await decode(layerUrls[1]);return 'combined'}catch{return 'baked'}
  })()}
  function hallLayers(scene,mode){
    const split=document.createElement('div');split.className='living-hall-layers';split.setAttribute('aria-hidden','true');
    const base=document.createElement('i');base.style.backgroundImage=`url('${layerUrls[0]}')`;split.append(base);
    if(mode==='independent')for(const p of manifest){
      const el=document.createElement('i');el.className='living-prop';el.dataset.propId=p.id;
      Object.assign(el.style,{left:p.x+'%',top:p.y+'%',width:p.w+'%',height:p.h+'%',right:'auto',bottom:'auto',backgroundImage:`url('${p.src}')`});split.append(el);
    }else{const el=document.createElement('i');el.style.backgroundImage=`url('${layerUrls[1]}')`;split.append(el)}
    scene.prepend(split);scene.classList.add('living-layered');
  }
  function decorate(scene,art){if(!scene||scene.querySelector(':scope > .living-atmosphere')||!lights[art])return;prune();scenes.add(scene);scene.classList.toggle('living-off',!enabled);if(observer)observer.observe(scene);else scene.classList.add('living-in-view');
    const layer=document.createElement('div');layer.className='living-atmosphere';layer.setAttribute('aria-hidden','true');
    lights[art].forEach(([x,y,w,h,color,kind],i)=>{const l=document.createElement('i');l.className=`living-source living-${kind}`;l.style.cssText=`--lx:${x}%;--ly:${y}%;--lw:${w}%;--lh:${h}%;--lc:${color};--ld:${i*-3}s`;layer.append(l)});scene.append(layer);
    if(art==='hall')void loadHall().then(mode=>{if(mode==='baked'||!scene.isConnected||!layer.isConnected||scene.querySelector(':scope > .living-hall-layers'))return;hallLayers(scene,mode)});update();
  }
  return {decorate,control};
})();
