'use strict';
// Use the shared vocabulary, parser and trust gate without starting another
// input controller. Only an explicit command evaluates replacements.
const v=require('vscode');
const {getConfig}=require('../config.ts');
const {SnippetRepository}=require('../snippetRepository.ts');
const {matchFirstSnippet}=require('../core/snippets.ts');
const {createFunctionAdapter,normalizeReplacementEol}=require('../editor/edits.ts');
const {formulaInput}=require('../editor/notation.ts');
const {toVscodeSnippet}=require('../core/vscodeSnippet.ts');
const {scanContext}=require('./context.cjs');
const {showCatalog}=require('../editor/picker.ts');
const {catalog}=require('../core/catalog.ts');

function create(ctx,status){
 const log=v.window.createOutputChannel('MathGlide');
 const repo=new SnippetRepository(log);
 let active;
 function load(doc){
  if(doc===active?.doc)return active;
  const config=getConfig(doc);
  const custom=v.workspace.isTrusted&&!!(config.snippets.source.trim()||config.snippets.files.some(x=>x.trim()));
  const state=active={doc,config,custom};
  if(!config.enabled||!config.snippets.enabled)return state;
  state.ready=repo.get(doc,config).then(bundle=>{
   if(repo.isCurrent(bundle))state.bundle=bundle;
   for(const error of bundle.errors)log.appendLine(error);
  }).catch(err=>log.appendLine(String(err)));
  state.expand=(text,anchor,at,op)=>{
   if(!['tab','write'].includes(op)||text.length>250000||!state.bundle||!repo.isCurrent(state.bundle)||
      !config.enabled||!config.snippets.enabled||!['markdown','latex','quarto'].includes(doc.languageId))return;
   const start=Math.min(anchor,at),end=Math.max(anchor,at);
   const c=scanContext(text,end,{language:doc.languageId==='latex'?'latex':'markdown'});
   const math=c.mathBounds?.closed&&!c.mode.textEnv&&!c.mode.snippetlessEnv;
   if(c.inlineCode||c.codeBlock||c.comment||(!math&&(c.kind!=='text'||!proseTrigger(text,end))))return;
   if(math&&start<c.mathBounds.inner_start)return;
   const floor=math?c.mathBounds.inner_start:0;
   try{
    const parsed=math?formulaInput(repo.templates,text,c,config,false,start===end?undefined:start,undefined,true):undefined;
    const match=start===end?matchFirstSnippet(state.bundle.snippets,{
     before:text.slice(0,end),after:text.slice(end),mode:c.mode,scopes:c.latexStack,automatic:false,
     wordDelimiters:config.snippets.wordDelimiters,adapter:createFunctionAdapter(doc,text,start,end)
    }):null;
    const use=parsed&&(!match||parsed.start<match.replaceStart);
    const result=use?parsed:match?.replacement;
    if(!result)return;
    const from=use?parsed.start:match.replaceStart,to=use?parsed.finish:match.replaceEnd;
    if(from<floor||to>(math?c.mathBounds.inner_end:text.length))return;
    const normalized=normalizeReplacementEol(result,doc.eol);
    return {from,to,parts:[normalized.insert],snippet:normalized.tabstops.length?toVscodeSnippet(normalized):undefined};
   }catch(error){log.appendLine(String(error));}
  };
  return state;
 }
 function invalidate(){active=undefined;}
 ctx.subscriptions.push(log,repo,
  v.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('ultraSnips'))invalidate();}),
  v.workspace.onDidGrantWorkspaceTrust(invalidate),
  v.workspace.onDidCloseTextDocument(doc=>{if(active?.doc===doc)invalidate();}));
 const register=(id,run)=>ctx.subscriptions.push(v.commands.registerCommand('ultraSnips.'+id,run));
 register('find',async()=>{
  const ed=v.window.activeTextEditor;if(!ed)return;
  const state=load(ed.document);await state.ready;
  if(state===active&&ed===v.window.activeTextEditor&&state.bundle)showCatalog(catalog(state.bundle.snippets),repo.templates);
 });
 register('reloadSnippets',()=>{repo.clear();invalidate();status.message('MathGlide · 词库缓存已清除');});
 register('openSettings',()=>v.commands.executeCommand('workbench.action.openSettings','@ext:zhengze.mathglide'));
 register('toggleEnabled',()=>{
  const config=v.workspace.getConfiguration('ultraSnips');
  return config.update('enabled',!config.get('enabled'),v.ConfigurationTarget.Global);
 });
 const aliases={tab:'tab',nestedTab:'write',expandSnippet:'write',autoFraction:'fr',
  nextBracketOrEquation:'advance',reshape:'choose',returnToMath:'backward'};
 for(const [name,command] of Object.entries(aliases))register(name,()=>v.commands.executeCommand('ultraSnips.reforge.'+command));
 for(const {command} of ctx.extension.packageJSON.contributes.commands){
  const name=command.slice('ultraSnips.'.length);
  if(name.startsWith('reforge.')||name in aliases||['find','reloadSnippets','openSettings','toggleEnabled'].includes(name))continue;
  register(name,()=>v.window.showInformationMessage(v.env.language.startsWith('zh')?
   'MathGlide 2 已停用该命令。请在命令面板搜索 MathGlide。':
   'This command was retired in MathGlide 2. Search the Command Palette for MathGlide.'));
 }
 return load;
}
function proseTrigger(text,end){
 const before=text.slice(text.lastIndexOf('\n',end-1)+1,end);
 return /(?:^|[^A-Za-z0-9_\\])im$/.test(before)||/^[ \t]*dm$/.test(before);
}
module.exports={create,proseTrigger};
