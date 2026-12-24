// Two-step choice, export matrix, persistence and integration on desktop and phone.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),http=require('node:http');
(async()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'));
 const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(html)}); await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/local/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1365,height:900},isMobile:mobile,hasTouch:mobile,acceptDownloads:true,reducedMotion:'reduce'});
  await context.addInitScript(()=>{window.events=[];for(const name of ['wallpaper-mode-change','wallpaper-playback-mode-change'])window.addEventListener(name,e=>events.push({name,detail:e.detail}));});
  const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForFunction(()=>ready);
  assert(await p.locator('#modeDialog').evaluate(e=>e.open));assert(await p.getByRole('button',{name:/Linux/}).isDisabled());
  await p.screenshot({path:'/tmp/platform-'+(mobile?'mobile':'desktop')+'-environment.png'});
  await p.keyboard.press('Escape');assert(await p.locator('#modeDialog').evaluate(e=>e.open));
  await p.locator('[data-mode=livephoto]').click();assert(await p.locator('#playbackOptions').isVisible());
  await p.screenshot({path:'/tmp/platform-'+(mobile?'mobile':'desktop')+'-mode.png'});
  await p.locator('#backMode').click();assert(await p.locator('#platformOptions').isVisible());
  await p.locator('[data-mode=livephoto]').click();await p.locator('[data-playback=still]').click();
  assert.equal(await p.evaluate(()=>state.playbackMode),'still');assert.equal(await p.evaluate(()=>wallpaperPlaybackMode),'still');
  assert.deepEqual(await p.evaluate(()=>events.map(e=>e.name)),['wallpaper-playback-mode-change','wallpaper-mode-change']);
  assert.deepEqual(await p.evaluate(()=>events[0].detail),{playbackMode:'still',previousPlaybackMode:'animation',platform:'apple'});
  assert.deepEqual(await p.evaluate(()=>events[1].detail),{mode:'livephoto',platform:'apple',playbackMode:'still'});
  await p.locator('#togglePanel').click();
  async function matrix(expected){for(const id of ['png','heic','gif','video','livePhotoVideo','livePhotoPair','wallpaperExport'])assert.equal(await p.locator('#'+id).isVisible(),expected.includes(id),id+' visibility')}
  await matrix(['png','heic']);assert(await p.locator('#individualEnabled').isChecked());await p.locator('#individualEnabled').uncheck();assert.match(await p.locator('#modeExportHint').innerText(),/HEIC и PNG — статичные изображения/);await p.locator('#modeExportHint').scrollIntoViewIfNeeded();await p.screenshot({path:'/tmp/platform-'+(mobile?'mobile':'desktop')+'-static.png'});
  const [png]=await Promise.all([p.waitForEvent('download'),p.locator('#png').click()]);assert.match(png.suggestedFilename(),/\.png$/);
  await p.locator('#lSpeed').evaluate(e=>{e.value=130;e.dispatchEvent(new Event('input',{bubbles:true}))});
  await p.reload();await p.waitForFunction(()=>ready);assert.equal(await p.evaluate(()=>wallpaperOutputMode),'livephoto');assert.equal(await p.evaluate(()=>state.playbackMode),'still');assert(!(await p.locator('#modeDialog').evaluate(e=>e.open)));await p.locator('#togglePanel').click();assert.equal(await p.inputValue('#lSpeed'),'130');
  await p.selectOption('#playbackMode','animation');assert.deepEqual(await p.evaluate(()=>events[0].detail),{playbackMode:'animation',previousPlaybackMode:'still',platform:'apple'});await matrix(['livePhotoVideo','livePhotoPair']);assert.match(await p.locator('#livePhotoVideo').innerText(),/MP4/);assert.match(await p.locator('#modeExportHint').innerText(),/обычное видео/);
  await p.locator('#changeOutputMode').click();await p.locator('[data-mode=interactive]').click();await p.locator('[data-playback=animation]').click();await matrix(['gif','wallpaperExport']);await p.locator('#modeExportHint').scrollIntoViewIfNeeded();await p.screenshot({path:'/tmp/platform-'+(mobile?'mobile':'desktop')+'-dynamic.png'});assert.match(await p.locator('#modeExportHint').innerText(),/\.mpkg с интерактивностью пока не реализован/);assert.match(await p.locator('#modeExportHint').innerText(),/GIF доступен/);assert.equal(await p.inputValue('#lSpeed'),'130');
  assert(await p.locator('#wallpaperExport').isVisible());assert.match(await p.locator('#wallpaperExport').innerText(),/только Windows/);assert(await p.locator('#mpkgUnavailable').isVisible());assert(await p.locator('#mpkgUnavailable').isDisabled());
  await p.locator('#changeOutputMode').click();await p.locator('[data-mode=livephoto]').click();await p.locator('#cancelMode').click();assert.equal(await p.evaluate(()=>wallpaperOutputMode),'interactive');
  await p.locator('#changeOutputMode').click();await p.locator('[data-mode=interactive]').click();await p.locator('[data-playback=still]').click();await matrix(['png']);assert.equal(await p.inputValue('#playbackMode'),'still');assert(await p.locator('#frameControl').isVisible());
  await p.reload();await p.waitForFunction(()=>ready);assert.equal(await p.evaluate(()=>wallpaperOutputMode),'interactive');assert.equal(await p.evaluate(()=>state.playbackMode),'still');assert.equal(await p.evaluate(()=>state.lSpeed),130);assert.deepEqual(errors,[]);
  console.log('PASS '+(mobile?'mobile':'desktop')+': two-step choice, export matrix, events, cancellation, state & reload');await context.close();
 }
 // Existing v1 selections continue without an onboarding reset.
 const c=await browser.newContext();await c.addInitScript(()=>{localStorage.setItem('wallpaper-output-mode-v1','livephoto');localStorage.setItem('hand-wallpaper-v4',JSON.stringify({playbackMode:'still',frameTime:1200}))});const p=await c.newPage();await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForFunction(()=>ready);assert(!(await p.locator('#modeDialog').evaluate(e=>e.open)));assert.equal(await p.evaluate(()=>wallpaperPlaybackMode),'still');assert.equal(await p.evaluate(()=>state.frameTime),1200);await c.close();console.log('PASS legacy saved choice');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
