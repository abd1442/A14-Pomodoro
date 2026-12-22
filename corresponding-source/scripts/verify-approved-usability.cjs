const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const{open,pause}=require('./lib/timer-qa.cjs');
const output=path.resolve('docs/verification/approved-usability-'+Date.now());let q;
(async()=>{try{
q=await open({root:'out/qa-temp/approved-usability-'+Date.now(),output});await q.invoke('settings:set','starterGuideCompleted',true);
const skip=q.page.getByRole('button',{name:'Skip guide',exact:true});if(await skip.isVisible())await skip.click();
const c=await q.invoke('library:createCategory',{name:'Fictional review',color:'#cc00cc',icon:null,parentId:null});
const item=await q.invoke('library:createItem',{categoryId:c.id,name:'History — comparing accounts from several different sources and checking their evidence',color:'#cc00cc',defaultUnit:'pages',totalUnits:null,notesTargetType:'none',notesTarget:null,notesVault:null,priorKnowledge:'some',buildsOn:[],hoursBefore:0,newField:false});
await q.invoke('settings:set','lastItemId',item.id);
for(const language of ['en','ar','es','fr','zh-Hans','pt-BR','de']){
const catalog=JSON.parse(fs.readFileSync('src/core/locales/'+language+'.json'));const t=k=>catalog[k]||k;
await q.invoke('settings:set','language',language);await q.invoke('settings:set','studyExperience','full');
await q.page.getByRole('button',{name:t('Home'),exact:true}).click();
const map=q.page.getByRole('grid',{name:t('Study activity calendar'),exact:true});assert.ok(await map.isVisible());
assert.equal(await q.page.getByRole('button',{name:t('Compact calendar'),exact:true}).count(),0);
await q.page.getByRole('button',{name:t('Settings'),exact:true}).click();
const sections=q.page.getByRole('navigation',{name:t('General settings sections')});
for(const label of ['Study experience','Home','Automatic tracking','Focus','Sound']){await sections.getByRole('button',{name:t(label)+' →',exact:true}).click();assert.ok(await q.page.evaluate(()=>document.activeElement?.id.startsWith('general-')||document.activeElement?.id.includes('study-experience')))}
await sections.getByRole('button',{name:t('Study experience')+' →',exact:true}).click();assert.equal(await q.page.locator('#setting-study-experience').getByRole('switch').count(),1);
await q.page.screenshot({path:path.join(output,'settings-'+language+'.png')});
await q.invoke('settings:set','studyExperience','quick');await q.page.getByRole('button',{name:t('Home'),exact:true}).click();
const row=q.page.getByRole('option').filter({hasText:item.name});assert.ok(await row.isVisible());
await q.page.screenshot({path:path.join(output,'quick-'+language+'.png')});
for(const [width,height] of [[800,600],[1440,1000]]){
await q.main.evaluate(`qaElectron.BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/out/renderer/index.html')).setContentSize(${width},${height})`);await pause(100);
assert.equal(await q.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
await q.page.getByRole('button',{name:t('Start'),exact:true}).scrollIntoViewIfNeeded();
}
}
await q.invoke('settings:set','language','en');await q.invoke('session:start',{itemId:item.id,timerMode:'flow',targetSeconds:1500});
await q.page.getByRole('button',{name:'Focus timer controls',exact:true}).click();await pause(300);
const panel=q.context.pages().find(p=>p.url().endsWith('#panel'));await panel.locator('.fp-btn').first().waitFor();
assert.equal(await panel.evaluate(()=>document.activeElement?.classList.contains('fp-btn')),true);
await panel.keyboard.press('Enter');await pause(150);assert.ok((await q.invoke('session:get')).running.pauses.some(p=>!p.endedAt));
const opacity=(await q.invoke('appearance:get')).panelOpacity;await panel.locator('.floating-panel').hover();await panel.mouse.wheel(0,120);await pause(100);assert.equal((await q.invoke('appearance:get')).panelOpacity,opacity);
await panel.getByRole('button',{name:'Resume',exact:true}).click();await panel.getByRole('button',{name:'Finish',exact:true}).click();
assert.equal((await q.invoke('session:get')).running,null);assert.deepEqual(q.errors,[]);assert.deepEqual(q.network,[]);
fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({success:true,languages:7,calendar:true,settingsLinks:true,keyboardTimer:true,wheelStable:true,errors:q.errors},null,2));console.log('PASS '+output);
}finally{await q?.close()}})().catch(e=>{console.error(e);process.exitCode=1});
