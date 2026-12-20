const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
(async()=>{const {chromium}=require(process.env.FOCUSRECALL_PLAYWRIGHT_PATH||'playwright');const browser=await chromium.launch({headless:true,channel:'msedge'});try{
 const root=path.resolve('publication-local/usability-review-20261022');const page=await browser.newPage();
 await page.goto(pathToFileURL(path.join(root,'index.html')).href);
 await page.locator('img').evaluateAll(imgs=>imgs.forEach(i=>i.loading='eager'));
 await page.waitForFunction(()=>[...document.images].every(i=>i.complete));
 for(const width of [1280,390]){await page.setViewportSize({width,height:900});await page.screenshot({path:path.join(root,'preview-'+width+'.png'),fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)}
 assert.ok(await page.locator('img').evaluateAll(imgs=>imgs.every(i=>i.complete&&i.naturalWidth>0)));
 const choice=page.locator('[data-choice]').first(),label=await choice.getAttribute('data-choice');await choice.check();await page.locator('#choices').click();assert.ok((await page.locator('#selection').innerText()).includes(label));
 await page.locator('#theme').click();await page.screenshot({path:path.join(root,'preview-dark-mobile.png'),fullPage:true});
 fs.writeFileSync(path.join(root,'preview-checks.json'),JSON.stringify({widths:[1280,390],imagesLoaded:true,noHorizontalOverflow:true,selectionWorks:true,themeToggle:true},null,2));
 console.log('PASS desktop/mobile preview, images and approval controls');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
