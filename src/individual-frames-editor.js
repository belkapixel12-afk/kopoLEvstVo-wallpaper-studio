/* Embedded into index.html after the editor is initialized. */
(() => {
 const F=window.IndividualFrames, key='individual-still-frames-v1';
 // Legacy projects already saved in still mode retain the common timeline on load.
 let saved={enabled:state.playbackMode!=='still',frames:{}},hasPreference=false;
 try {const x=JSON.parse(localStorage.getItem(key)||'null');if(x&&typeof x==='object'){if(typeof x.enabled==='boolean'){saved.enabled=x.enabled;hasPreference=true}if(x.frames&&typeof x.frames==='object'&&!Array.isArray(x.frames))saved.frames=x.frames}}catch(_){}
 let selected=null,draft=0,dirty=false,invalid=false,lastSignature='';
 const panel=document.createElement('div');panel.id='individualFramesPanel';
 panel.innerHTML=`<div class="field" id="individualToggleRow"><label><input id="individualEnabled" type="checkbox"> Отдельный кадр для каждого объекта</label></div><div id="individualControls" hidden><p class="hint">Выбери объект на картинке или в списке, настрой момент и подтверди. Красная рамка означает, что кадр не подтверждён. PNG доступен после настройки всех объектов; интерактивные форматы в этом режиме пока недоступны.</p><p id="individualStatus" aria-live="polite"></p><div id="individualList" aria-label="Анимированные объекты"></div><div id="individualEditor" hidden><strong id="individualTitle"></strong><div class="field"><label for="individualTime">Момент, мс <output id="individualTimeOut"></output></label><input id="individualTime" type="range" min="0" max="60000" step="1" value="0"><input id="individualNumber" type="number" min="0" max="1000000000" step="1" aria-label="Момент объекта в миллисекундах"></div><button type="button" id="individualConfirm">Подтвердить кадр</button><button type="button" id="individualCancel">Отменить изменение</button></div></div>`;
 $('timelineSection').append(panel);
 const el=id=>document.getElementById(id), toggle=el('individualEnabled');toggle.checked=saved.enabled;
 const overlay=document.createElement('canvas');overlay.id='individualOverlay';overlay.setAttribute('aria-hidden','true');
 Object.assign(overlay.style,{position:'absolute',pointerEvents:'none',maxWidth:'none',maxHeight:'none',background:'transparent',boxShadow:'none',zIndex:'4',margin:'0',padding:'0'});
 const wrap=canvas.parentElement;wrap.append(overlay);const oc=overlay.getContext('2d');
 function persist(){try{localStorage.setItem(key,JSON.stringify(saved));hasPreference=true;return true}catch(_){status.textContent='Не удалось сохранить индивидуальные кадры на устройстве.';return false}}
 function active(){return saved.enabled&&state.playbackMode==='still'}
 function inv(){return F.inventory(state,decoMedia)}
 function chosenTime(id, fallback){return selected===id&&dirty?draft:F.timeFor(saved.frames,id,fallback)}
 function label(id){if(id==='left')return 'Левая рука';if(id==='right')return 'Правая рука';if(id==='pl')return 'Левое облако';if(id==='pr')return 'Правое облако';let d=state.decs.find(d=>'decor:'+d.id===id);return d?decName(d):id}
 function syncInput(){el('individualTime').max=Math.max(60000,Math.ceil(draft/10000)*10000);el('individualTime').value=draft;el('individualNumber').value=draft;el('individualTimeOut').textContent=(draft/1000).toFixed(3)+' с';}
 function choose(id){const r=inv();if(!r.items.some(x=>x.id===id))return;selected=id;draft=F.timeFor(saved.frames,id,Math.max(0,Math.min(1e9,Math.round(lastFrame))));dirty=false;invalid=false;el('individualTitle').textContent=label(id);el('individualEditor').hidden=false;syncInput();lastSignature='';updateUI();if(document.body.classList.contains('immersive')&&document.body.classList.contains('panel-closed')){pendingSelection=false;$('togglePanel').click()}el('individualEditor').scrollIntoView({block:'nearest'});el('individualTime').focus({preventScroll:true});}
 function setDraft(v){if(!Number.isFinite(v)||v<0||v>1e9){invalid=true;dirty=true;status.textContent='Укажи момент от 0 до 1 000 000 000 мс.';return}invalid=false;draft=Math.round(v);dirty=true;syncInput()}
 el('individualTime').addEventListener('input',e=>setDraft(Number(e.target.value)));
 el('individualNumber').addEventListener('input',e=>{setDraft(e.target.value===''?NaN:Number(e.target.value))});
 el('individualConfirm').onclick=()=>{if(!selected||invalid){status.textContent='Укажи допустимый момент кадра.';return}try{saved.frames=F.setFrame(saved.frames,inv(),selected,draft);dirty=false;const stored=persist();lastSignature='';updateUI();status.textContent=stored?'Кадр сохранён: '+label(selected):'Кадр применён, но не сохранён на устройстве.'}catch(e){status.textContent='Не удалось сохранить кадр: '+e.message}};
 el('individualCancel').onclick=()=>{if(!selected)return;draft=F.timeFor(saved.frames,selected,Math.max(0,Math.min(1e9,Math.round(lastFrame))));dirty=false;invalid=false;syncInput();status.textContent='Изменение кадра отменено.'};
 toggle.addEventListener('change',()=>{saved.enabled=toggle.checked;selected=null;dirty=false;el('individualEditor').hidden=true;persist();lastSignature='';updateUI()});
 $('playbackMode').addEventListener('change',()=>{if(state.playbackMode==='still'&&!hasPreference){saved.enabled=true;toggle.checked=true;persist()}selected=null;dirty=false;el('individualEditor').hidden=true;lastSignature='';updateUI()});
 $('reset').addEventListener('click',()=>{try{localStorage.removeItem(key)}catch(_){}},true);
 function updateUI(){
  const on=active();el('individualToggleRow').hidden=state.playbackMode!=='still';el('individualControls').hidden=!on;el('frameControl').hidden=state.playbackMode!=='still'||on;overlay.hidden=!on;
  if(!on)return;
  const result=inv(),ids=new Set(state.decs.map(d=>'decor:'+d.id));let removed=false;
  for(const id of Object.keys(saved.frames))if(id.startsWith('decor:')&&!ids.has(id)){delete saved.frames[id];removed=true}if(removed)persist();
  if(selected&&!result.items.some(x=>x.id===selected)){selected=null;dirty=false;el('individualEditor').hidden=true}
  const sig=JSON.stringify([result.items.map(i=>[i.id,label(i.id),F.missing({items:[i]},saved.frames).length]),result.unresolved,selected]);
  if(sig!==lastSignature){lastSignature=sig;const list=el('individualList');list.replaceChildren();for(const item of result.items){let button=document.createElement('button');button.type='button';button.textContent=label(item.id)+(F.missing({items:[item]},saved.frames).length?' — не настроен':' — настроен');button.setAttribute('aria-pressed',String(item.id===selected));button.addEventListener('click',()=>choose(item.id));list.append(button)}const n=F.missing(result,saved.frames).length;el('individualStatus').textContent=result.unresolved.length?'Не все данные декора доступны: '+result.unresolved.length+'. Экспорт заблокирован.':n?'Осталось настроить: '+n+'.':'Все активные объекты настроены.'}
 }
 function rotatePoint(x,y,a){const c=Math.cos(a),s=Math.sin(a);return {x:x*c-y*s,y:x*s+y*c}}
 function bounds(id){
  const W=canvas.width,H=canvas.height,t=chosenTime(id,lastFrame);
  if(id==='left'||id==='right'){
   const g=handGeometry(id,t);if(!g)return null;const p=id==='left'?'l':'r',im=imgs[id],ext=armImgs[id+'_'+state[p+'ArmStyle']],unit=g.len/im.width,vertical=(id==='right'?-1:1)*(state[p+'Flip']?-1:1);
   const lo=-g.reserve-(ext?ext.width*unit:0),hi=g.reach,top=ext?-g.height/2-im.height*unit:-g.height/2,bottom=g.height/2;
   const centre=rotatePoint(g.move+(lo+hi)/2,g.sideMove+vertical*(top+bottom)/2,g.angle);
   return {x:g.ax+centre.x,y:g.ay+centre.y,w:hi-lo,h:bottom-top,angle:g.angle};
  }
  if(id==='pl'||id==='pr'){
   const side=id==='pr'?1:0,arr=originalParticles[side],ox=side?772.5:187.5,oy=side?102.1:398.65,scale=(W/960)*(state[id+'w']/35),phase=(t*multiplier(state[id+'Speed'])+motionPhase[id+'Speed'])/4000*Math.PI*2;
   let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;ctx.save();ctx.font=`${Math.max(2,8*(W/960)*(state.psize/100))}px monospace`;
   for(let i=0;i<state.count;i++){const q=arr[i%arr.length],extra=i>=arr.length?i-arr.length+1:0,x=(q[0]-ox+(extra?random(i*7)*20-10:0))*scale+6*(W/960)*Math.sin(phase+q[4]),y=(q[1]-oy+(extra?random(i*11)*20-10:0))*scale+4*(W/960)*Math.sin(phase+q[4]*.7),m=ctx.measureText(q[2]);minX=Math.min(minX,x-m.actualBoundingBoxLeft);maxX=Math.max(maxX,x+m.actualBoundingBoxRight);minY=Math.min(minY,y-m.actualBoundingBoxAscent);maxY=Math.max(maxY,y+m.actualBoundingBoxDescent)}ctx.restore();
   if(!Number.isFinite(minX)||maxX<=minX||maxY<=minY)return null;let a=(Number(state[id+'Angle'])||0)*Math.PI/180,fx=state[id+'FlipX']?-1:1,fy=state[id+'FlipY']?-1:1,c=rotatePoint((minX+maxX)/2*fx,(minY+maxY)/2*fy,a);return {x:W*state[id+'x']/100+c.x,y:H*state[id+'y']/100+c.y,w:maxX-minX,h:maxY-minY,angle:a};
  }
  const d=state.decs.find(d=>'decor:'+d.id===id);if(!d)return null;let g=decoBounds(d),a=(Number(d.angle)||0)*Math.PI/180,dx=0,dy=0,s=1,phase=t/4000*Math.PI*2;
  if(d.animation==='pulse')s=1+.1*Math.sin(phase);else if(d.animation==='float')dy=Math.sin(phase)*W*.01;else if(d.animation==='glitch'){const n=Math.floor(((t%4000)+4000)%4000/150);if(n%11===0)dx=(n%3-1)*W*.008}
  let c=rotatePoint(dx,dy,a);return {x:g.x+c.x,y:g.y+c.y,w:g.w*s,h:g.h*s,angle:a};
 }
 function paintOverlay(){if(!active())return;let cr=canvas.getBoundingClientRect(),wr=wrap.getBoundingClientRect();if(!cr.width||!cr.height)return;
  if(overlay.width!==canvas.width||overlay.height!==canvas.height){overlay.width=canvas.width;overlay.height=canvas.height}Object.assign(overlay.style,{left:(cr.left-wr.left)+'px',top:(cr.top-wr.top)+'px',width:cr.width+'px',height:cr.height+'px'});oc.clearRect(0,0,overlay.width,overlay.height);F.drawMarkers(oc,inv(),saved.frames,bounds);
 }
 const originalDraw=drawFrame;
 drawFrame=function(t){
  if(!active()){originalDraw(t);updateUI();return}
  lastFrame=t;if(ready){const originalDecs=state.decs,pl=state.plVisible,pr=state.prVisible;
   try{paintBackground(canvas.width,canvas.height);drawSpecks();state.prVisible=false;dots(chosenTime('pl',t));state.prVisible=pr;state.plVisible=false;dots(chosenTime('pr',t));state.plVisible=pl;drawHand('left',chosenTime('left',t));drawHand('right',chosenTime('right',t));for(const d of originalDecs){state.decs=[d];drawDecor(chosenTime('decor:'+d.id,t))}}
   finally{state.decs=originalDecs;state.plVisible=pl;state.prVisible=pr}}
  updateUI();paintOverlay();
 };
 let start=null,suppressedClick=null;
 document.addEventListener('click',e=>{if(e.detail!==0&&suppressedClick&&performance.now()-suppressedClick.time<800&&Math.hypot(e.clientX-suppressedClick.x,e.clientY-suppressedClick.y)<32){suppressedClick=null;e.preventDefault();e.stopImmediatePropagation()}},true);
 canvas.addEventListener('pointerdown',e=>{if(active()&&e.isPrimary&&e.button===0)start={id:e.pointerId,x:e.clientX,y:e.clientY}},true);
 canvas.addEventListener('pointercancel',()=>{start=null},true);
 canvas.addEventListener('pointerup',e=>{if(!active()||!start||start.id!==e.pointerId)return;let d=Math.hypot(e.clientX-start.x,e.clientY-start.y);start=null;if(d>6)return;const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;const id=F.hitObject(inv(),bounds,(e.clientX-rect.left)*canvas.width/rect.width,(e.clientY-rect.top)*canvas.height/rect.height);if(!id)return;drag=null;lastCanvasTap=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);e.stopImmediatePropagation();suppressedClick={time:performance.now(),x:e.clientX,y:e.clientY};choose(id)},true);
 for(const id of ['png','heic','gif','video','livePhotoVideo','livePhotoPair','wallpaperExport']){const button=$(id),prior=button.onclick;button.onclick=function(e){if(active()){if(!['png','heic','gif'].includes(id)){status.textContent='В режиме индивидуальных кадров доступны только PNG, HEIC и GIF.';return}if(!F.ready(inv(),saved.frames)||dirty){status.textContent='Подтверди кадры всех объектов и дождись загрузки декора.';return}}return prior.call(this,e)}}
 updateUI();
})();
