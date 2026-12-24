// Browser-level test only: does not run Wallpaper Engine or Android.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'), temp=fs.mkdtempSync('/tmp/we-');
(async()=>{let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/local/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage'],env:{...process.env,HOME:temp,TMPDIR:temp,XDG_CACHE_HOME:temp,XDG_CONFIG_HOME:temp}});
  const context=await browser.newContext({acceptDownloads:true,viewport:{width:800,height:800}});
  await context.route(/^https?:/,r=>r.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.join(root,'index.html')).href);
  await page.locator('[data-mode=interactive]').click();await page.locator('[data-playback=animation]').click();await page.waitForFunction(()=>ready);
  await page.evaluate(()=>{state.width=320;state.height=320;canvas.width=320;canvas.height=320;addDec('moon','test-moon')});
  await page.locator('#togglePanel').click();
  assert(await page.locator('#wallpaperExport').isVisible());assert.match(await page.locator('#wallpaperExport').innerText(),/только Windows/);
  assert(await page.locator('#mpkgUnavailable').isDisabled());
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#wallpaperExport').click()]);
  assert.equal(download.suggestedFilename(),'interactive-wallpaper.html');const output=path.join(temp,'wallpaper.html');await download.saveAs(output);
  const result=await context.newPage();result.on('pageerror',e=>errors.push(e.message));await result.goto(pathToFileURL(output).href);
  await result.waitForFunction(()=>typeof lastDraw!=='undefined'&&lastDraw>=0);
  assert.equal(await result.evaluate(()=>state.decs.find(d=>d.id==='test-moon').phase),4);
  const box=await result.locator('#wallpaper').boundingBox();await result.mouse.click(box.x+box.width*.5,box.y+box.height*.45);
  assert.equal(await result.evaluate(()=>state.decs.find(d=>d.id==='test-moon').phase),5,'mouse click changes moon phase');
  assert.deepEqual(errors,[]);await context.close();console.log('PASS: visible Windows-only HTML; offline render and mouse reaction in Chromium; no Wallpaper Engine or Android test');
 }finally{if(browser)await browser.close();fs.rmSync(temp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
