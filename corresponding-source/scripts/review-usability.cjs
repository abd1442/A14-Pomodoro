// Review only: isolated fictional data, never the installed application.
const fs=require('node:fs'),path=require('node:path');
const {open,pause}=require('./lib/timer-qa.cjs');
const output=path.resolve('docs/verification/usability-20261022/'+Date.now());
(async()=>{let q;try{
 q=await open({root:'out/qa-temp/usability-'+Date.now(),output});
 await q.invoke('settings:set','starterGuideCompleted',true);
 const skip=q.page.getByRole('button',{name:'Skip guide',exact:true});if(await skip.count())await skip.click();
 const c=await q.invoke('library:createCategory',{name:'Fictional review',color:'#dd22cc',icon:null,parentId:null});
 const subjects=[];
 for(const [name,color] of [['Biology','#dd22cc'],['History — comparing accounts from several different sources','#ffd900'],['Languages','#00bbff']])subjects.push(await q.invoke('library:createItem',{categoryId:c.id,name,color,defaultUnit:'pages',totalUnits:null,notesTargetType:'none',notesTarget:null,notesVault:null,priorKnowledge:'some',buildsOn:[],hoursBefore:0,newField:false}));
 await q.invoke('settings:set','lastItemId',subjects[0].id);
 const assert=require('node:assert/strict'),themes=[];
 await q.page.getByRole('button',{name:'Home',exact:true}).click();
 const seeds=[...fs.readFileSync('src/core/themeSeeds.ts','utf8').matchAll(/\{"id":"([^"]+)","name":"[^"]+","mode":"([^"]+)"/g)].map(m=>({id:m[1],mode:m[2]}));
 const originalAppearance=await q.invoke('appearance:get');
 for(const theme of seeds){
  await q.invoke('appearance:set',{...originalAppearance,mode:theme.mode,[theme.mode+'Theme']:theme.id});await pause(400);
  const colors=await q.page.evaluate(()=>{const sample=document.createElement('span');document.body.append(sample);const resolve=v=>{sample.style.color='var('+v+')';return getComputedStyle(sample).color};const result={selection:getComputedStyle(document.querySelector('.subject-colour-card[aria-selected="true"]')).outlineColor,accent:resolve('--tf-focus'),frame:getComputedStyle(document.querySelector('[data-session-launch-panel]')).borderColor,neutral:resolve('--tf-border')};sample.remove();return result});
  assert.equal(colors.selection,colors.accent);assert.equal(colors.frame,colors.neutral);themes.push(theme.id);
 }
 assert.equal(themes.length,26);await q.invoke('appearance:set',originalAppearance);
 fs.writeFileSync(path.join(output,'selection-themes.json'),JSON.stringify(themes,null,2));
 for(const tab of ['Home','History','Stats','Library','Learn','Settings']){
  await q.page.getByRole('button',{name:tab,exact:true}).click();await pause(500);
  await q.page.screenshot({path:path.join(output,tab+'.png')});
  fs.writeFileSync(path.join(output,tab+'.txt'),await q.page.locator('body').innerText());
 }
 await q.invoke('settings:set','studyExperience','quick');
 await q.page.getByRole('button',{name:'Home',exact:true}).click();
 await q.page.screenshot({path:path.join(output,'Quick.png')});
 await q.invoke('session:start',{itemId:subjects[0].id,timerMode:'flow',targetSeconds:1500});
 await q.invoke('settings:set','panelOpen',true);
 const p=q.context.pages().find(p=>p.url().endsWith('#panel'));await p.locator('.fp-actions').waitFor();
 await p.screenshot({path:path.join(output,'panel.png')});
 const clicks=[];
 assert.deepEqual(await p.evaluate(()=>['.floating-panel','.fp-actions','.fp-controls','.fp-stage'].map(s=>getComputedStyle(document.querySelector(s)).getPropertyValue('app-region'))),['no-drag','no-drag','no-drag','drag']);
 const wheelPermission=await p.evaluate(async()=>{try{await window.api.invoke('appearance:set',{...await window.api.invoke('appearance:get'),panelOpacity:0.9});return 'allowed'}catch(e){return String(e)}});
 fs.writeFileSync(path.join(output,'wheel-permission.json'),JSON.stringify({result:wheelPermission},null,2));
 for(const display of ['digital','circular'])for(const size of ['small','medium','large']){
  await q.invoke('appearance:set',{...await q.invoke('appearance:get'),panelTimerDisplay:display,panelSize:size});
  await p.getByRole('button',{name:'Distracted',exact:true}).click();await pause(150);
  assert.ok((await q.invoke('session:get')).running.pauses.some(x=>x.endedAt===null));
  await p.getByRole('button',{name:'Resume',exact:true}).click();await pause(150);
  assert.ok((await q.invoke('session:get')).running.pauses.every(x=>x.endedAt!==null));
  await p.getByRole('button',{name:'Compact panel',exact:true}).click();await p.getByRole('button',{name:'Expand panel',exact:true}).click();
  clicks.push({display,size,pauseResumeExpand:true});
 }
 await p.getByRole('button',{name:'Finish',exact:true}).click();await pause(200);assert.equal((await q.invoke('session:get')).running,null);
 for(const tab of ['History','Stats']){
  await q.page.getByRole('button',{name:tab,exact:true}).click();await pause(800);
  await q.page.screenshot({path:path.join(output,tab+'-recorded.png')});
 }
 await q.page.getByRole('button',{name:'Learn',exact:true}).click();
 await q.page.getByRole('button',{name:'Explore',exact:true}).click();await pause(200);
 await q.page.screenshot({path:path.join(output,'Explore.png')});
 fs.writeFileSync(path.join(output,'clicks.json'),JSON.stringify({clicks,finish:true,input:'Playwright pointer events, not physical Windows mouse verification'},null,2));
 console.log('PASS '+output);
 assert.deepEqual(q.errors,[]);assert.deepEqual(q.network,[]);
 fs.writeFileSync(path.join(output,'result.json'),JSON.stringify({errors:q.errors,network:q.network,state:await q.invoke('session:get')},null,2));
 }finally{await q?.close()}})().catch(e=>{console.error(e);process.exitCode=1});
