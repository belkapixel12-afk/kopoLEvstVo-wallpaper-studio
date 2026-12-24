// Static GitHub Pages subpath, real local WASM export, offline and phone viewport.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),prefix='/project-pages/';
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://local');if(!u.pathname.startsWith(prefix)){res.writeHead(404).end();return}let file=path.resolve(root,decodeURIComponent(u.pathname.slice(prefix.length))||'index.html');if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res)});
(async()=>{const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'heic-test-'));let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}${prefix}`;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/local/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const W=process.env.HEIC_LARGE?1080:320,H=process.env.HEIC_LARGE?1920:320;
 for(const mobile of (process.env.HEIC_LARGE?[false]:[false,true])){
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1365,height:900},isMobile:mobile,hasTouch:mobile,acceptDownloads:true,reducedMotion:'reduce'});
  const p=await context.newPage(), errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(base);await p.waitForFunction(()=>ready);await p.locator('[data-mode=livephoto]').click();await p.locator('[data-playback=still]').click();await p.locator('#togglePanel').click();assert(await p.locator('#individualEnabled').isChecked());await p.locator('#heic').click();assert.match(await p.locator('#status').innerText(),/Подтверди кадры/);await p.locator('#individualEnabled').uncheck();
  await p.locator('#backgroundSection').evaluate(e=>e.open=true);for(const [id,n] of [['w',W],['h',H]]){await p.locator('#'+id).fill(String(n));await p.locator('#'+id).dispatchEvent('change')};await p.waitForFunction(({w,h})=>canvas.width===w&&canvas.height===h,{w:W,h:H});
  await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload();await p.waitForFunction(()=>ready&&navigator.serviceWorker.controller);await p.locator('#togglePanel').click();
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>ready);await p.locator('#togglePanel').click();assert(await p.locator('#heic').isVisible());
  async function download(id,file){const [d]=await Promise.all([p.waitForEvent('download',{timeout:180000}),p.locator('#'+id).click()]);assert.equal(d.suggestedFilename(),file);let out=path.join(tmp,(mobile?'mobile-':'desktop-')+file);await d.saveAs(out);return out}
  const png=await download('png',`hands-wallpaper-${W}x${H}.png`), heic=await download('heic',`hands-wallpaper-${W}x${H}.heic`);
  const bytes=fs.readFileSync(heic);assert.equal(bytes.toString('ascii',4,8),'ftyp');assert.match(bytes.toString('ascii',8,40),/hei[cfmx]/);assert.notEqual(bytes.toString('hex',0,8),'89504e470d0a1a0a');assert(bytes.includes(Buffer.from('hvc1')),'missing HEVC item');
  console.log((mobile?'Mobile':'Desktop')+': '+execFileSync('python3',[path.join(root,'tests/heic-decode.py'),heic,png],{encoding:'utf8'}).trim());
  assert(await p.locator('#heicLink').isVisible());assert.match(await p.locator('#modeExportHint').innerText(),/статичные/);
  await p.selectOption('#playbackMode','animation');assert(await p.locator('#heic').isHidden());assert.match(await p.locator('#modeExportHint').innerText(),/непрерывное видео/);
  await p.selectOption('#playbackMode','still');await p.locator('#individualEnabled').uncheck();await p.locator('#backgroundSection').evaluate(e=>e.open=true);
  for(const id of ['w','h']){await p.locator('#'+id).fill('2048');await p.locator('#'+id).dispatchEvent('change')}await p.locator('#heic').click();assert.match(await p.locator('#status').innerText(),/до 4 мегапикселей/);
  for(const id of ['w','h']){await p.locator('#'+id).fill('320');await p.locator('#'+id).dispatchEvent('change')}
  await p.evaluate(()=>{window.RealWorker=window.Worker;window.Worker=class{postMessage(){} terminate(){window.heicTerminated=true}}});await p.locator('#heic').click();assert(await p.locator('#heicCancel').isVisible());await p.locator('#heicCancel').click();assert.match(await p.locator('#status').innerText(),/отменено/);assert(await p.evaluate(()=>window.heicTerminated));assert(await p.locator('#heic').isEnabled());
  await p.evaluate(()=>{window.Worker=class{constructor(){throw Error('blocked')}}});await p.locator('#heic').click();assert.match(await p.locator('#status').innerText(),/Не удалось создать HEIC/);assert(await p.locator('#heic').isEnabled());await p.evaluate(()=>window.Worker=window.RealWorker);
  assert.deepEqual(errors,[]);await context.close();
 }
 console.log('PASS: static HEIC, offline subpath, desktop/mobile UI and independent decode');
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));fs.rmSync(tmp,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
