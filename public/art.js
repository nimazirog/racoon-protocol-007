/* Presentation only: one animation per distinct reaction, no timers, no puzzle logic. */
window.RaccoonArt=(()=>{
  const last=new Map();
  function react(root,channel,identity){
    const image=root?.querySelector(channel==='director'?'.director-reaction img':'.reaction .portrait');
    if(!image)return;
    const face=image.getAttribute('src')||'';
    const line=image.parentElement?.textContent?.trim()||'';
    const key=String(identity)+'|'+face+'|'+line;
    if(last.get(channel)===key)return;
    last.set(channel,key);
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    image.classList.add('art-new-reaction');
    image.addEventListener('animationend',()=>image.classList.remove('art-new-reaction'),{once:true});
  }
  // Normalized image geometry; crop follows the actual marker, not CSS background-position.
  function cropGeometry(x,y,ratio=883/439){
    const w=.36,h=w*ratio/(4/3);
    const clamp=(n,max)=>Math.max(0,Math.min(max,n));
    return {w,h,left:clamp(x/100-w/2,1-w),top:clamp(y/100-h/2,1-h)};
  }
  function bindCloseup(root){
    const crop=root.querySelector('.calibrated-crop');if(!crop)return;
    const img=crop.querySelector('img');
    const apply=()=>{const x=Number(crop.dataset.cropX),y=Number(crop.dataset.cropY);
      if(!Number.isFinite(x)||!Number.isFinite(y))return;
      const g=cropGeometry(x,y,img.naturalWidth&&img.naturalHeight?img.naturalWidth/img.naturalHeight:883/439);
      img.style.width=100/g.w+'%';img.style.height=100/g.h+'%';
      img.style.left=-g.left/g.w*100+'%';img.style.top=-g.top/g.h*100+'%';
    };apply();if(!img.complete)img.addEventListener('load',apply,{once:true});
  }
  // Shared inventory and inspection art; only presentation assets, no hidden data.
  function objectAsset(art,id){
    if(!['hall','control','kitchen','cinema','vault','lab','hideout','final'].includes(art))return null;
    if(id==='partner-tool')id='0';
    if(['5','6','7'].includes(id)||(art==='hall'&&id==='0'))return `/assets/object-${art}-${id}.svg${art==='hall'?'?v=5010':''}`;
    return null;
  }
  function roomAsset(art){return `/assets/room-${art}.webp${art==='hall'?'?v=5010':['hideout','cinema','kitchen'].includes(art)?'?v=5025':''}`;}
  return {react,bindCloseup,cropGeometry,objectAsset,roomAsset};
})();
