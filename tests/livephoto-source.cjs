// Offline test of the honest MP4 alternative. No Apple device or PhotoKit is exercised.
const { chromium } = require('playwright');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-'));
(async () => {
 let browser;
 try {
  browser = await chromium.launch({executablePath: process.env.CHROMIUM || '/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--disable-dev-shm-usage'], env:{...process.env,HOME:tmp,TMPDIR:tmp,XDG_CACHE_HOME:tmp,XDG_CONFIG_HOME:tmp}});
  const context = await browser.newContext({acceptDownloads:true});
  await context.route(/^https?:/, route => route.abort());
  const page = await context.newPage(); const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.join(root,'index.html')).href);
  await page.waitForFunction(() => typeof ready !== 'undefined' && ready, null, {timeout:30000});
  await page.locator('[data-mode="livephoto"]').click();
  await page.locator('[data-playback=animation]').click();
  await page.locator('#togglePanel').click();
  await page.locator('#backgroundSection').evaluate(e=>e.open=true);
  for(const id of ['w','h']) {await page.locator('#'+id).fill('320');await page.locator('#'+id).dispatchEvent('change')}
  await page.waitForFunction(()=>canvas.width===320&&canvas.height===320);
  assert.equal(await page.locator('#livePhotoPair').isVisible(),true);
  assert.equal(await page.locator('#wallpaperExport').isVisible(),false);
  assert.equal(await page.locator('#livePhotoVideo').isVisible(),true);
  const [dl]=await Promise.all([page.waitForEvent('download',{timeout:30000}),page.locator('#livePhotoVideo').click()]);
  assert.equal(dl.suggestedFilename(),'hands-wallpaper-source.mp4');
  const file=path.join(tmp,'source.mp4');await dl.saveAs(file);
  const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file],{encoding:'utf8'}));
  const video=probe.streams.find(s=>s.codec_type==='video');
  assert.equal(video.codec_name,'h264');assert.equal(video.width,320);assert.equal(video.height,320);
  assert.ok(+probe.format.duration>=2 && +probe.format.duration<5,probe.format.duration);
  execFileSync('ffmpeg',['-v','error','-i',file,'-f','null','-']);
  assert.match(await page.locator('#status').innerText(),/не Live Photo/);
  assert.equal(await page.locator('#livePhotoVideo').isDisabled(),false);
  // No false MP4 fallback when H.264 isn't available.
  await page.evaluate(()=>{window._originalIsTypeSupported=MediaRecorder.isTypeSupported;MediaRecorder.isTypeSupported=()=>false});
  await page.locator('#livePhotoVideo').click();
  assert.match(await page.locator('#status').innerText(),/H\.264 MP4 не поддерживается/);
  await page.evaluate(()=>{MediaRecorder.isTypeSupported=window._originalIsTypeSupported});
  await page.locator('#w').fill('321');await page.locator('#w').dispatchEvent('change');
  await page.locator('#livePhotoVideo').click();
  assert.match(await page.locator('#status').innerText(),/чётные/);
  // Recorder errors free the editor and do not download a misleading file.
  await page.locator('#w').fill('320');await page.locator('#w').dispatchEvent('change');
  await page.evaluate(()=>{window._MediaRecorder=MediaRecorder;window.MediaRecorder=class {static isTypeSupported(){return true} constructor(){this.state='recording'} start(){setTimeout(()=>this.onerror({}),10)}}});
  await page.locator('#livePhotoVideo').click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Ошибка записи'));
  assert.equal(await page.locator('#livePhotoVideo').isDisabled(),false);
  assert.equal(await page.locator('.side').evaluate(e=>e.inert),false);
  await page.evaluate(()=>{window.MediaRecorder=window._MediaRecorder});
  await page.locator('#changeOutputMode').click();
  await page.locator('[data-mode="interactive"]').click();
  await page.locator('[data-playback=animation]').click();
  assert.equal(await page.locator('#livePhotoVideo').isVisible(),false);
  assert.equal(await page.locator('#livePhotoPair').isVisible(),false);
  assert.equal(await page.locator('#wallpaperExport').isVisible(),true);
  assert.match(await page.locator('#wallpaperExport').innerText(),/только Windows/);
  assert.deepEqual(errors,[]);
  console.log('PASS: offline H.264 MP4 source, mode routing, limits and error cleanup (not Live Photo)');
 } finally {if(browser)await browser.close();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
