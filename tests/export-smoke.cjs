// Run from the worktree. No network or external test service is required.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
const temp = fs.mkdtempSync(path.join(root, '.export-test-'));
const probe = (file) => JSON.parse(execFileSync('ffprobe', ['-v','error','-show_streams','-show_format','-of','json',file], {encoding:'utf8'}));
const decode = (file) => execFileSync('ffmpeg', ['-v','error','-i',file,'-f','null','-'], {stdio:'pipe'});
(async () => {
 let browser;
 try {
  browser = await chromium.launch({executablePath: '/usr/local/bin/chromium', headless:true, args:['--no-sandbox','--disable-dev-shm-usage'], env:{...process.env, HOME:temp, TMPDIR:temp, XDG_CACHE_HOME:temp, XDG_CONFIG_HOME:temp}});
  const context = await browser.newContext({acceptDownloads:true});
  await context.route(/^https?:/, r => r.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(pathToFileURL(path.join(root,'index.html')).href);
  await page.locator('[data-mode=interactive]').click();
  await page.locator('[data-playback=animation]').click();
  await page.waitForFunction(() => typeof ready !== 'undefined' && ready, null, {timeout:30000});
  await page.locator('#togglePanel').click();
  await page.locator('#backgroundSection').evaluate(e => e.open = true);
  for (const id of ['w','h']) {await page.locator('#'+id).fill('320'); await page.locator('#'+id).dispatchEvent('change');}
  await page.waitForFunction(() => document.querySelector('#canvas').width === 320 && document.querySelector('#canvas').height === 320);
  await page.locator('#formatHelp').evaluate(e => e.open = true);
  const help = await page.locator('#formatHelp').innerText();
  for (const text of ['Android','не создаётся','GIF']) assert.ok(help.includes(text), text);
  async function save(id, name) {
   const [dl] = await Promise.all([page.waitForEvent('download', {timeout:120000}), id==='gif' ? page.locator('#'+id).click({timeout:30000}) : page.locator('#'+id).evaluate(el=>el.click())]);
   assert.equal(dl.suggestedFilename(), name);
   const dest = path.join(temp, name); await dl.saveAs(dest); assert.ok(fs.statSync(dest).size > 100, name); return dest;
  }
  const png = await save('png','hands-wallpaper-320x320.png');
  let info = probe(png); assert.equal(info.streams[0].codec_name,'png'); assert.equal(info.streams[0].width,320); assert.equal(info.streams[0].height,320); decode(png);
  const gif = await save('gif','hands-wallpaper-320x320.gif');
  info = probe(gif); assert.equal(info.streams[0].codec_name,'gif'); assert.equal(info.streams[0].width,320); assert.equal(info.streams[0].height,320); decode(gif);
  const video = await save('video','hands-wallpaper.webm');
  info = probe(video); assert.ok(['vp8','vp9'].includes(info.streams[0].codec_name), info.streams[0].codec_name); assert.equal(info.streams[0].width,320); assert.equal(info.streams[0].height,320); decode(video);
  const mp4 = path.join(temp,'hands-wallpaper.mp4');
  execFileSync('ffmpeg',['-v','error','-i',video,'-vf','scale=in_range=auto:out_range=tv,pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart','-an',mp4],{stdio:'pipe'});
  info = probe(mp4); assert.equal(info.streams[0].codec_name,'h264'); assert.equal(info.streams[0].pix_fmt,'yuv420p'); assert.equal(info.streams[0].width,320); assert.equal(info.streams[0].height,320); decode(mp4);
  const html = await save('wallpaperExport','interactive-wallpaper.html');
  assert.ok((await page.locator('#status').innerText()).includes('Windows'));
  const output = await context.newPage(); output.on('pageerror', err => errors.push(err.message));
  const consoleErrors=[]; output.on('console', msg => {if(msg.type()==='error')consoleErrors.push(msg.text())});
  await output.goto(pathToFileURL(html).href);
  await output.waitForFunction(() => {let c=document.querySelector('#wallpaper'); return c && c.width===320 && c.height===320 && c.getContext('2d').getImageData(0,0,1,1).data[3] > 0}, null, {timeout:30000});
  await output.waitForTimeout(500);
  await page.setViewportSize({width:390,height:844});
  await page.locator('#formatHelp > summary').click();
  assert.equal(await page.locator('#formatHelp').evaluate(e => e.open), false);
  await page.locator('#formatHelp > summary').click();
  assert.equal(await page.locator('#formatHelp').evaluate(e => e.open), true);
  assert.deepEqual(errors,[]); assert.deepEqual(consoleErrors,[]);
  console.log('PASS: help, PNG, GIF, WebM, MP4 conversion and offline HTML downloads/render');
 } finally { if(browser) await browser.close(); fs.rmSync(temp,{recursive:true,force:true}); }
})().catch(e => { console.error(e); process.exitCode=1; });
