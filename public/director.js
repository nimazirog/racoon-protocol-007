// Optional character layer. Never changes the puzzle, opens a hint automatically or interrupts input.
const RaccoonDirector=(()=>{
 let muted=false,helpKey='',helpOpen=false,journalKey='',journalOpen=false;
 try{muted=localStorage.getItem('raccoonDirectorMuted')==='1'}catch{}
 function markup(s){return s.director?'<section id="director-card" class="director-card" aria-label="راکون همراه"></section>':'';}
 function render(s){const root=document.querySelector('#director-card'),d=s?.director;if(!root||!d||!s.partner)return;
 const key=s.code+':'+s.index+':'+d.context;if(helpKey!==key){helpKey=key;helpOpen=false;}
 const offer=s.online&&!s.solved[s.role]&&(d.misses>=2||Date.now()-d.progressAt>90000)&&!['wait','receive','team'].includes(d.context);
 const line=d.last;const html=`<div class="row spread"><small>🦝 راکون همراه</small><button class="ghost small" id="director-mute" aria-pressed="${muted}">${muted?'واکنش‌ها خاموش':'واکنش‌ها روشن'}</button></div>${!muted&&line?`<div class="director-reaction"><img src="${asset(line.face)}" alt=""><p>${esc(line.text)}</p></div>`:''}<details id="director-help" ${helpOpen?'open':''}><summary>${offer?'یه اشاره کوچیک می‌خوای؟':'از راکون یه اشاره بگیر'}</summary><div class="director-hints">${d.hints.map((h,i)=>`<p><small>${fa(i+1)}.</small> ${esc(h)}</p>`).join('')}${d.level<3?`<button id="director-next" class="ghost small">${['یه اشاره دور','یه کم نزدیک‌تر','الان چیکار کنم؟'][d.level]}</button>`:'<button class="ghost small" id="director-lock-guide">راهنمای قفل اصلی</button>'}</div><small class="muted">فقط به درخواست تو؛ بدون جریمه یا تغییر جواب.</small></details>`;
 if(root.dataset.director===html)return;
 const focused=root.contains(document.activeElement)?document.activeElement.id:null;
 root.dataset.director=html;root.innerHTML=html;window.RaccoonArt?.react(root,'director',s.code+':'+s.index);
 if(focused)root.querySelector('#'+focused)?.focus({preventScroll:true});
 root.querySelector('#director-mute').onclick=()=>{muted=!muted;try{localStorage.setItem('raccoonDirectorMuted',muted?'1':'0')}catch{};render(s);};
 const details=root.querySelector('#director-help');details.ontoggle=()=>{if(details.isConnected)helpOpen=details.open;};
 root.querySelector('#director-next')?.addEventListener('click',()=>{helpOpen=true;action('director-hint',{context:d.context,level:d.level+1});});
 root.querySelector('#director-lock-guide')?.addEventListener('click',()=>openGuide());
 }
 function recap(s){const root=document.querySelector('#director-recap');if(!root)return;const key=s?.code??'';if(key!==journalKey){journalKey=key;journalOpen=false;}const items=s?.director?.history||[],journal=s?.storyJournal||[];const html=(journal.length?`<details class="story-journal" ${journalOpen?'open':''}><summary>مرور داستان و کشف‌های مشترک <small>${fa(journal.length)} مرحله</small></summary><p class="muted">فقط اتفاقات تا اینجا؛ بدون رمزها یا مدارک خصوصی.</p>${journal.slice().reverse().map(e=>`<article class="story-journal-entry"><small>مرحله ${fa(e.stage)} · ${e.completed?'پشت سر گذاشته شد':'فعلی'}</small><p>${esc(e.story)}</p>${e.discovery?`<div class="story-journal-discovery"><b>${esc(e.discovery.title)}</b><p>${esc(e.discovery.text)}</p>${e.discovery.decision?`<p>✓ ${esc(e.discovery.decision)}</p>`:''}</div>`:''}${e.trayMemory?`<div class="story-journal-discovery"><b>یادداشت بازیافته</b><p>${esc(e.trayMemory)}</p></div>`:''}${e.filmMemory?`<div class="story-journal-discovery"><b>تصویر بازیافته</b><p>${esc(e.filmMemory)}</p></div>`:''}${e.echoMemory?`<div class="story-journal-discovery"><b>صدای بازیافته</b><p>${esc(e.echoMemory)}</p></div>`:''}</article>`).join('')}</details>`:'')+(items.length?`<details class="reaction-memory"><summary>آخرین واکنش‌های راکون</summary>${items.slice().reverse().map(e=>`<div class="director-memory"><small>مرحله ${fa(e.stage)}</small><p>${esc(e.text)}</p></div>`).join('')}</details>`:'');const sig=JSON.stringify([journal,items]);if(root.dataset.recap!==sig){const reactionOpen=root.querySelector('.reaction-memory')?.open;root.dataset.recap=sig;root.innerHTML=html;const d=root.querySelector('.story-journal');if(d)d.ontoggle=()=>{if(d.isConnected)journalOpen=d.open;};const reaction=root.querySelector('.reaction-memory');if(reaction)reaction.open=!!reactionOpen;}}

 return {markup,render,recap};
})();
