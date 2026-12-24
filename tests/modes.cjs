// End-to-end mode selection and editor preservation on desktop and mobile.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
function glb(animated=false){
 const floats=new Float32Array([-1,-1,0,1,-1,0,0,1,0,0,0,1]); const ind=new Uint16Array([0,1,2,0,3,1,1,3,2,2,3,0]); const bin=Buffer.concat([Buffer.from(floats.buffer),Buffer.from(ind.buffer)]);
 const j={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],buffers:[{byteLength:bin.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:48},{buffer:0,byteOffset:48,byteLength:24}],accessors:[{bufferView:0,componentType:5126,count:4,type:'VEC3',min:[-1,-1,0],max:[1,1,1]},{bufferView:1,componentType:5123,count:12,type:'SCALAR'}],...(animated?{animations:[{channels:[],samplers:[]}]}:{})};
 const json=Buffer.from(JSON.stringify(j)),jp=Buffer.alloc((json.length+3)&~3,32);json.copy(jp);const out=Buffer.alloc(28+jp.length+bin.length);out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);out.writeUInt32LE(jp.length,12);out.writeUInt32LE(0x4e4f534a,16);jp.copy(out,20);out.writeUInt32LE(bin.length,20+jp.length);out.writeUInt32LE(0x004e4942,24+jp.length);bin.copy(out,28+jp.length);return out;
}
(async()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'));const server=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end(html)});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/local/bin/chromium',headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try {for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1365,height:900},hasTouch:mobile,isMobile:mobile,acceptDownloads:true,reducedMotion:'reduce'});
  await context.addInitScript(()=>{if(!localStorage.getItem('hand-wallpaper-v4'))localStorage.setItem('hand-wallpaper-v4',JSON.stringify({width:320,height:320,lSpeed:130,playbackMode:'still',frameTime:1200}));window.modeEvents=[];window.addEventListener('wallpaper-mode-change',e=>window.modeEvents.push(e.detail.mode))});
  const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForFunction(()=>ready);
  assert(await p.locator('#modeDialog').evaluate(e=>e.open));assert.equal(await p.evaluate(()=>window.wallpaperOutputMode),'interactive');
  await p.keyboard.press('Escape');assert(await p.locator('#modeDialog').evaluate(e=>e.open),'first choice required');
  await p.locator('[data-mode=livephoto]').click();assert.equal(await p.evaluate(()=>wallpaperOutputMode),'livephoto');assert.deepEqual(await p.evaluate(()=>modeEvents),['livephoto']);
  await p.locator('#togglePanel').click();assert(await p.locator('#wallpaperExport').isHidden());assert(await p.locator('#gif').isHidden());assert(await p.locator('#png').isVisible());assert(await p.locator('#video').isVisible());assert.match(await p.locator('#modeExportHint').innerText(),/не создаётся/);assert.match(await p.locator('#modeExportHint').innerText(),/касания/);await p.evaluate(()=>document.querySelector('#wallpaperExport').click());assert.equal(await p.evaluate(()=>wallpaperOutputMode),'livephoto');
  await p.reload();await p.waitForFunction(()=>ready);assert.equal(await p.evaluate(()=>wallpaperOutputMode),'livephoto');assert(!(await p.locator('#modeDialog').evaluate(e=>e.open)));await p.locator('#togglePanel').click();assert.equal(await p.inputValue('#lSpeed'),'130');assert.equal(await p.inputValue('#playbackMode'),'still');
  await p.locator('#decorSection summary').click();await p.locator('#modelFile').setInputFiles({name:'static.glb',mimeType:'model/gltf-binary',buffer:glb()});await p.waitForFunction(()=>state.decs.some(d=>d.type==='model3d')&&document.querySelector('#modelControls').hidden===false);
  const image=await p.evaluate(()=>decoMedia.get(selDec().id).frames[0].image.toDataURL());await p.locator('#rotY').fill('65');assert.notEqual(await p.evaluate(()=>decoMedia.get(selDec().id).frames[0].image.toDataURL()),image);
  // Actual pointer movement of a selected model in the editor, not wallpaper interaction.
  await p.selectOption('#dragTarget',await p.evaluate(()=>'decor:'+selDec().id));const before=await p.evaluate(()=>({x:selDec().x,y:selDec().y}));await p.locator('#togglePanel').click();const c=p.locator('#canvas'),box=await c.boundingBox();
  if(mobile){const cdp=await context.newCDPSession(p);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width*.5,y:box.y+box.height*.45}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:box.x+box.width*.62,y:box.y+box.height*.52}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}else{await p.mouse.move(box.x+box.width*.5,box.y+box.height*.45);await p.mouse.down();await p.mouse.move(box.x+box.width*.62,box.y+box.height*.52,{steps:5});await p.mouse.up();}
  assert.notDeepEqual(await p.evaluate(()=>({x:selDec().x,y:selDec().y})),before);await p.locator('#togglePanel').click();
  await p.locator('#modelFile').setInputFiles({name:'animated.glb',mimeType:'model/gltf-binary',buffer:glb(true)});await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('Анимация и скелеты GLB'));
  let [png]=await Promise.all([p.waitForEvent('download'),p.locator('#png').click()]);assert.match(png.suggestedFilename(),/\.png$/);
  let [video]=await Promise.all([p.waitForEvent('download',{timeout:20000}),p.locator('#video').click()]);assert.match(video.suggestedFilename(),/\.webm$/);
  await p.locator('#changeOutputMode').click();await p.locator('[data-mode=interactive]').click();assert.deepEqual(await p.evaluate(()=>modeEvents),['interactive']);assert(await p.locator('#wallpaperExport').isVisible());assert(await p.locator('#gif').isVisible());assert.equal(await p.inputValue('#lSpeed'),'130');assert.equal(await p.inputValue('#rotY'),'65');
  const [dl]=await Promise.all([p.waitForEvent('download',{timeout:30000}),p.locator('#wallpaperExport').click()]);assert.equal(dl.suggestedFilename(),'interactive-wallpaper.html');
  await p.locator('#changeOutputMode').click();await p.locator('#cancelMode').click();assert.equal(await p.evaluate(()=>wallpaperOutputMode),'interactive');await p.reload();await p.waitForFunction(()=>ready);assert(!(await p.locator('#modeDialog').evaluate(e=>e.open)));assert.equal(await p.evaluate(()=>wallpaperOutputMode),'interactive');assert.deepEqual(errors,[]);
  console.log(`PASS ${mobile?'mobile':'desktop'}: choice, mode event, preserving state, GLB, rotation, drag, exports, switch, reload`);await context.close();
 }}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
