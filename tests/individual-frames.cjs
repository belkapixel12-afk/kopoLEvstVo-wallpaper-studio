// Isolated module tests and a real-renderer experiment, not an integrated feature test.
const assert=require('node:assert/strict'), path=require('node:path');
const {chromium}=require('playwright');
const F=require('../src/individual-frames.js');
const state={lVisible:true,rVisible:true,plVisible:true,prVisible:true,lSpeed:200,rSpeed:0,plSpeed:200,prSpeed:200,count:2,opacity:100,decs:[
 {id:'z',type:'zombie',speed:1,animation:'none'}, {id:'t',type:'text',animation:'type'},
 {id:'gif',type:'file',speed:1,animation:'pulse'}, {id:'missing',type:'file',speed:0},
 {id:'3d',type:'model3d',animation:'none'}, {id:'3da',type:'model3d',animation:'float'},
 {id:'moon',type:'moon',animation:'none'}]};
const media=new Map([['gif',{frames:[{},{}],duration:200}]]);
let result=F.inventory(state,media);
assert.deepEqual(result.items.map(x=>x.id),['left','pl','pr','decor:z','decor:t','decor:gif','decor:3da']);
assert.deepEqual(result.unresolved,[{id:'decor:missing',reason:'media-unavailable'}]);
let frames={}; for(const item of result.items)frames=F.setFrame(frames,result,item.id,0);
assert.equal(F.ready(result,frames),false); media.set('missing',{frames:[{}],duration:1000}); result=F.inventory(state,media);assert.equal(F.ready(result,frames),true);
assert.equal(F.timeFor(frames,'left',42),0);assert.equal(F.timeFor({left:NaN},'left',42),42);
assert.throws(()=>F.setFrame(frames,result,'left',-1));assert.throws(()=>F.setFrame(frames,result,'left',Infinity));assert.throws(()=>F.setFrame(frames,result,'not-an-item',1));
const bad=F.inventory({...state,decs:[{id:'x',type:'future',animation:'none'},{id:'x',type:'moon'}]},media);assert.deepEqual(bad.unresolved.map(x=>x.reason),['unknown-decor-type','invalid-or-duplicate-id']);
const b={x:50,y:50,w:40,h:10,angle:Math.PI/2}; assert.equal(F.hitMarker({items:[{id:'left'}]}, {},()=>b,50,68),'left');assert.equal(F.hitMarker({items:[{id:'left'}]}, {},()=>b,68,50),null);
const gif='R0lGODlhBAAEAIEAAP8AAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQACgAAACwAAAAABAAEAAAICQABCBxIsCCAgAAh+QQBCgABACwAAAAABAAEAIEAAP8AAAAAAAAAAAAICQABCBxIsCCAgAA7';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/local/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
 const p=await browser.newPage({viewport:{width:1200,height:900}}), errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('file://'+path.resolve('index.html'));await p.locator('[data-mode=interactive]').click();await p.locator('[data-playback=animation]').click();await p.waitForFunction(()=>ready&&zombieImg.complete&&zombieImg.naturalWidth);
 await p.addScriptTag({path:path.resolve('src/individual-frames.js')});
 const output=await p.evaluate(async gif=>{
   $('w').value=320;$('h').value=320;dims();state.playbackMode='still';anchorClock(0);
   let a=addDec('text','text-test');Object.assign(a,{x:50,y:20,text:'FRAME',animation:'type'});
   let z=addDec('zombie','zombie-test');Object.assign(z,{x:25,y:40,speed:1});
   let bytes=Uint8Array.from(atob(gif),x=>x.charCodeAt(0));decoMedia.set('gif-test',await decodeMedia(new Blob([bytes],{type:'image/gif'})));
   let f=addDec('file','gif-test');Object.assign(f,{x:75,y:40,speed:1,animation:'pulse'});
   const inv=IndividualFrames.inventory(state,decoMedia);
   // Reference: unmodified drawFrame. Prototype composites the same real renderer pieces,
   // once per cloud and decoration. This is NOT wired into the editor or export.
   drawFrame(1250);const original=canvas.toDataURL();
   function composite(times){
     const savedDecs=state.decs, pl=state.plVisible, pr=state.prVisible;
     try{
       paintBackground(canvas.width,canvas.height);drawSpecks();
       state.prVisible=false;dots(times.pl);state.prVisible=pr;
       state.plVisible=false;dots(times.pr);state.plVisible=pl;
       drawHand('left',times.left);drawHand('right',times.right);
       for(const d of savedDecs){state.decs=[d];drawDecor(times['decor:'+d.id])}
     } finally {state.decs=savedDecs;state.plVisible=pl;state.prVisible=pr}
     return canvas.toDataURL();
   }
   const same=Object.fromEntries(inv.items.map(i=>[i.id,1250]));
   const matching=composite(same)===original;
   const independent=composite({...same,'decor:text-test':0})!==original;
   const stillOther=composite(same)===original;
   let overlay=document.createElement('canvas');overlay.id='frame-test-overlay';overlay.width=100;overlay.height=100;overlay.style.cssText='position:fixed;top:0;left:0;width:100px;height:100px;z-index:99999';document.body.append(overlay);
   let r={items:[{id:'left'}],unresolved:[]},box=()=>({x:50,y:50,w:40,h:40});window.chosen=[];window.overlayFrames={};
   IndividualFrames.drawMarkers(overlay.getContext('2d'),r,{},box);
   const pixel=[...overlay.getContext('2d').getImageData(30,50,1,1).data];
   window.detachFrameOverlay=IndividualFrames.attachOverlay(overlay,()=>r,()=>window.overlayFrames,box,id=>window.chosen.push(id));
   window.redrawFrameOverlay=()=>{let c=overlay.getContext('2d');c.clearRect(0,0,100,100);IndividualFrames.drawMarkers(c,r,window.overlayFrames,box)};
   return {matching,independent,stillOther,pixel,ids:inv.items.map(i=>i.id),unresolved:inv.unresolved};
 },gif);
 assert.equal(output.matching,true,'split render at same time matches original');assert.equal(output.independent,true);assert.equal(output.stillOther,true);
 for(const id of ['left','right','pl','pr','decor:text-test','decor:zombie-test','decor:gif-test'])assert(output.ids.includes(id),id);
 assert.deepEqual(output.unresolved,[]);assert(output.pixel[0]>150&&output.pixel[1]<50&&output.pixel[3]>0);
 await p.mouse.click(50,50);assert.deepEqual(await p.evaluate(()=>window.chosen),['left']);
 await p.evaluate(()=>{window.overlayFrames={left:0};window.redrawFrameOverlay()});assert.equal(await p.evaluate(()=>document.querySelector('#frame-test-overlay').getContext('2d').getImageData(30,50,1,1).data[3]),0);
 await p.mouse.click(50,50);assert.deepEqual(await p.evaluate(()=>window.chosen),['left','left']);
 await p.mouse.move(50,50);await p.mouse.down();await p.mouse.move(70,70);await p.mouse.up();assert.deepEqual(await p.evaluate(()=>window.chosen),['left','left']);
 await p.evaluate(()=>window.detachFrameOverlay());await p.mouse.click(50,50);assert.deepEqual(await p.evaluate(()=>window.chosen),['left','left']);
 assert.deepEqual(errors,[]);console.log('PASS inventory, validation, overlay clicks, and real renderer split-composition experiment');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
