const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const {createHash}=require('node:crypto');
process.chdir(__dirname);
const modes=process.argv.slice(2);
const installed=modes[0]==='--installed';
if(installed)modes.shift();
const vsix=path.resolve('../..',installed?'Current/mathglide.vsix':'mathglide-'+require('../../package.json').version+'.vsix');
const sha=createHash('sha256').update(fs.readFileSync(vsix)).digest('hex');
const bin='/Applications/Visual Studio Code.app/Contents/MacOS/Code';
const companions={md:['yzhang.markdown-all-in-one','shd101wyy.markdown-preview-enhanced'],vim:['asvetliakov.vscode-neovim']};
companions.combined=[...companions.md,...companions.vim,'jdinhlife.gruvbox'];
companions['bridge-vim']=companions['modules-vim']=companions['natural-vim']=companions['derive-vim']=companions['chain-vim']=companions['wrappers-vim']=companions['first-tab-vim']=companions['layouts-vim']=companions['aligned-vim']=companions.combined;
companions.daily=[...companions.md,'jdinhlife.gruvbox'];
companions.lint=[...companions.daily,'davidanson.vscode-markdownlint'];
companions.control=companions.compare=companions.daily;
const root=path.join(os.homedir(),'.vscode/extensions');
for(const mode of modes){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'mathglide-')),profile=path.join(tmp,'user'),extensions=path.join(tmp,'extensions'),harness=path.join(tmp,'test');
 try{
  for(const d of [harness,extensions,path.join(profile,'User')])fs.mkdirSync(d,{recursive:true});
  const base=['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--user-data-dir='+profile,'--extensions-dir='+extensions,'--disable-updates','--disable-telemetry','--skip-welcome','--skip-release-notes'];
  fs.writeFileSync(path.join(harness,'package.json'),JSON.stringify({name:'glide-tests',publisher:'local',version:'0.0.1',engines:{vscode:'^1.137.0'},capabilities:{untrustedWorkspaces:{supported:true}}}));
  const settings={'workbench.startupEditor':'none','extensions.autoUpdate':false,'security.workspace.trust.startupPrompt':'never','files.autoSave':'off','vscode-neovim.neovimClean':true,'extensions.experimental.affinity':{'asvetliakov.vscode-neovim':1}};
  if(['daily','combined','bridge-vim','modules-vim','natural-vim','derive-vim','chain-vim','wrappers-vim','first-tab-vim','aligned-vim','layouts-vim','compare','control'].includes(mode))Object.assign(settings,{'workbench.colorTheme':'Gruvbox Dark Medium','editor.wordWrap':'on'});
  fs.writeFileSync(path.join(profile,'User/settings.json'),JSON.stringify(settings));
  if(mode!=='control')cp.execFileSync('code',[...base,'--install-extension',vsix],{timeout:60000});
  const ids=companions[mode]||[];
  for(const id of ids){
   const folder=fs.readdirSync(root).find(n=>n.startsWith(id+'-'));
   if(!folder)throw Error('missing '+id);
   fs.cpSync(path.join(root,folder),path.join(extensions,folder),{recursive:true});
  }
  if(ids.length&&mode!=='control')fs.rmSync(path.join(extensions,'extensions.json'),{force:true});
  const env={...process.env,LAB_DIR:tmp,LAB_MODE:mode,LAB_IDS:JSON.stringify(ids)};
  if(mode==='regression')Object.assign(env,{GLIDE_RESULTS:path.join(tmp,'result.json')});
  delete env.ELECTRON_RUN_AS_NODE;
  const result=cp.spawnSync(bin,[...base,'--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--extensionDevelopmentPath='+harness,'--extensionTestsPath='+path.resolve(mode==='regression'?'regression.cjs':'keyboard.cjs')],{env,encoding:'utf8',maxBuffer:8e6,timeout:300000});
  if(result.status!==0||!fs.existsSync(path.join(tmp,'result.json'))){
   if(fs.existsSync(path.join(tmp,'failure.txt')))console.log(fs.readFileSync(path.join(tmp,'failure.txt'),'utf8'));
   console.log(mode,result.status,result.error?.message,(result.stderr+result.stdout).split('\n').filter(line=>!line.includes('ChatModelSelection')).slice(-38).join('\n').slice(-3000));process.exitCode=1;continue;
  }
  const report=JSON.parse(fs.readFileSync(path.join(tmp,'result.json')));
  fs.mkdirSync('results',{recursive:true});
  fs.writeFileSync('results/'+mode+'.json',JSON.stringify({...report,sha:mode==='control'?null:sha},null,1)+'\n');
  const failed=report.rows.filter(r=>!r.ok).concat((report.rapid||[]).filter(r=>!r.ok));
  console.log(mode,report.extensions,report.rows.length,'focused',report.rows.filter(row=>row.focused).length,'failed',failed.map(r=>[r.name,r.actual]));
  if(failed.length)process.exitCode=1;
 }finally{fs.rmSync(tmp,{recursive:true,force:true,maxRetries:4});}
}
