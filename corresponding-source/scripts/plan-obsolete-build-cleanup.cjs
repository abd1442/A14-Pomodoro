// Bounded metadata inventory for owner-requested cleanup. Does not delete files.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=fs.realpathSync(process.cwd()),dist=path.join(root,'dist'),temp=path.join(root,'out/qa-temp');
const newest='dist/A14-Pomodoro-Beta-2-LogoFit-20261101/A14-Pomodoro-0.1.6-beta.2-setup.exe';
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
if(!fs.existsSync(path.join(root,newest)))throw Error('Latest verified installer missing.');
const candidates=[],skipped=[];
function inspect(dir){let bytes=0,files=0;const pending=[dir];while(pending.length){const folder=pending.pop();for(const entry of fs.readdirSync(folder,{withFileTypes:true})){
 const file=path.join(folder,entry.name),stat=fs.lstatSync(file);
 if(stat.isSymbolicLink())throw Error('Linked descendant: '+path.relative(root,file));
 if(entry.isDirectory())pending.push(file);else{bytes+=stat.size;files++}
 }}return{bytes,files}}
function add(relative,reason){const dir=path.resolve(root,relative);if(!dir.startsWith(root+path.sep))throw Error('Outside workspace');if(!fs.existsSync(dir))return;try{if(fs.lstatSync(dir).isSymbolicLink())throw Error('Linked root');const info=inspect(dir);candidates.push({path:relative,absolute:dir,reason,...info})}catch(e){skipped.push({path:relative,reason:String(e)})}}
for(const name of ['a14-beta1','a14-pomodoro','A14-Pomodoro-Beta-2-20261101','A14-Pomodoro-Beta-2-BlackWhite-20261101','a14-qa','appearance-20261101','appearance-orbs-qa-20261101','appearance-preview-20261101','appearance-qa-20261101','black-white-qa-20261101','chrome-picker-qa-20261101','development'])add('dist/'+name,'Superseded generated app/installer or isolated QA package; newest installer and published-release archives retained.');
for(const entry of fs.readdirSync(temp,{withFileTypes:true}).filter(e=>e.isDirectory()&&/^installer-payload-\d+$/.test(e.name))){
 const dir=path.join(temp,entry.name),names=fs.readdirSync(dir);
 if(names.every(n=>['nsis','application'].includes(n))&&names.includes('nsis')&&names.includes('application'))add('out/qa-temp/'+entry.name,'Disposable extracted copy from verify-installer-payload.cjs; installer and validation receipts retained.');
 else skipped.push({path:'out/qa-temp/'+entry.name,reason:'Unexpected payload layout; retained.'});
}
add('publication-local/beta2-20261027/repository/corresponding-source/out','Generated duplicate source-rebuild output; committed source and verification records retained.');
const receipt={date:'2026-11-01',root,scope:'Known generated build duplicates and installer extractions only. No personal profile, recovery, backup, uncertain historic source or installed app cleanup.',retained:[newest,'dist/coach-sync-local','out/main','out/preload','out/renderer','out/native-foreground','out/private-recovery-20261018','publication-local/user-data-backups','publication-local/beta2-20261027/repository','all published-release archives','docs/archive','src','native','resources','build','scripts','node_modules','documentation and audit receipts'],latestInstaller:{path:newest,sha256:hash(path.join(root,newest)),bytes:fs.statSync(path.join(root,newest)).size},candidates,skipped,totalBytes:candidates.reduce((a,b)=>a+b.bytes,0),totalFiles:candidates.reduce((a,b)=>a+b.files,0)};
const output=path.join(root,'docs/verification/cleanup-20261101');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'deletion-plan.json'),JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify({candidates:candidates.map(({path,bytes,files})=>({path,GiB:Number((bytes/2**30).toFixed(3)),files})),totalGiB:Number((receipt.totalBytes/2**30).toFixed(2)),totalFiles:receipt.totalFiles,skipped},null,2));
