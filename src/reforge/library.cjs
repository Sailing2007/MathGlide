'use strict';
// Use the shared vocabulary, parser and trust gate without starting another
// input controller. Only an explicit command evaluates replacements.
const v=require('vscode');
const {getConfig}=require('../config.ts');
const {SnippetRepository}=require('../snippetRepository.ts');
const {guides,guide,shape}=require('./status.cjs');
const {matchFirstSnippet,canMatchAnySnippetTrigger}=require('../core/snippets.ts');
const {createFunctionAdapter,normalizeReplacementEol}=require('../editor/edits.ts');
const {parameterPath}=require('../core/parameters.ts');
const {formulaInput}=require('../editor/notation.ts');
const {fields,finish,join,linear,locate}=require('./fields.cjs');
const {toVscodeSnippet}=require('../core/vscodeSnippet.ts');
const {scanContext}=require('./context.cjs');
const {showCatalog}=require('../editor/picker.ts');
const {catalog}=require('../core/catalog.ts');

function create(ctx,status,refresh,slash){
 const log=v.window.createOutputChannel('MathGlide');
 const repo=new SnippetRepository(log);
 let active;
 function load(doc){
  if(doc===active?.doc)return active;
  const config=getConfig(doc);
  const custom=v.workspace.isTrusted&&!!(config.snippets.source.trim()||config.snippets.files.some(x=>x.trim()));
  const state=active={doc,config,custom};
  if(!config.enabled||!config.snippets.enabled)return state;
  const options=v.workspace.getConfiguration('ultraSnips',doc);
  state.autoEntry=!custom&&options.get('autoMathEntry',false);
  if(!custom&&options.get('matrixShortcuts.enabled'))
   state.grids=new Set(options.get('matrixShortcuts.environments'));
  if(!custom&&options.get('tabOut.enabled'))
   state.closing=new Set(options.get('tabOut.closingSymbols'));
  if(state.closing&&options.get('bracketEnlargement.enabled')){
   const names=options.get('bracketEnlargement.triggers');
   const triggers=new Set(Array.isArray(names)?names:[]);
   const spaces=options.get('bracketEnlargement.insertSpaces');
   state.enlarge=(text,at)=>require('./wrappers.cjs').enlarge(text,at,doc.languageId,triggers,spaces);
  }
  state.ready=repo.get(doc,config).then(bundle=>{
   if(repo.isCurrent(bundle)){
    state.bundle=bundle;
    if(!custom){
     if(config.autoSymbols)state.auto=require('./symbols.cjs').compile(bundle.snippets);
     state.guides=guides(bundle.snippets);
     if(config.snippets.compactInput)state.modules=require('./modules.cjs').compile(bundle.snippets);
     state.routes=require('./routes.cjs').compile(bundle.snippets);
     const lines=bundle.snippets.filter(s=>s.options.mode.text);
     state.line=before=>canMatchAnySnippetTrigger(lines,{before,automatic:false});
     // Only a complete, distinctive built-in code can take a native field Tab.
     const names=new Set(bundle.snippets.filter(s=>s.options.mode.inMath()).map(s=>s.description.split(' | ')[0]));
     state.nested=(text,at)=>{
      if(state.auto&&require('./postfix.cjs').ending.test(text.slice(Math.max(0,at-5),at)))return 'postfix';
      const code=/(?:;{1,2}[a-zA-Z]|<->|[!<>=+*~-][>*=+-]|(?<![a-zA-Z0-9_\\])(?:[a-zA-Z]{3,}[1-9]?(?:x[1-9])?|af[1-9]|vv|xx|fr|rt))$/.exec(text.slice(Math.max(0,at-64),at))?.[0];
      if(/\\[A-Za-z]+(?:\{\}| ?)j(?:[A-Za-z]|\d+[A-Za-z]*)$/.test(text.slice(Math.max(0,at-64),at)))return 'script';
      if(code&&!names.has(code)&&require('./notation.cjs').indexed(code))return 'script';
      if(code&&(names.has(code)||shape(code)||code==='fr'||code==='rt'))return code;
      const line=text.slice(Math.max(0,at-512),at).split(/[\n&{(\[]/).at(-1);
      if(/(?:^|[=+\-,]) *(?:fr|rt|sum|int|pm) \S/.test(line)||state.frame?.(line))return 'call';
     };
     state.frame=line=>parameterPath(line,repo.templates).at(-1);
     if(active===state)refresh();
    }
   }
   for(const error of bundle.errors)log.appendLine(error);
  }).catch(err=>log.appendLine(String(err)));
  let parent;
  state.finishField=(text,end,edits)=>finish(parent,text,end,edits);
  state.resetFields=()=>{parent=undefined;};
  state.fieldHint=(text,from,to)=>{
   const match=locate(parent,text,from,to);
   if(!match||match.current===match.tabstops.length-1)return '';
   return match.tabstops[match.current].hint||'';
  };
  state.prepareFields=(change,text,nested)=>{
   if(!change.template&&!change.parts.includes(null))return;
   if(custom){change.snippet=toVscodeSnippet(change.template);return;}
   const child=change.template??fields(change.parts);
   const code=text.slice(change.from,change.to);
   if(change.missing){
    for(const [i,[name,index]] of change.missing.entries())child.tabstops[i].hint=guide(name,index,state.guides);
   }else if(state.guides?.has(code)||['fr','rt','sum','int'].includes(code)){
    child.tabstops=child.tabstops.map(s=>({...s,hint:guide(code,s.index[0],state.guides)}));
   }
   const carried=nested&&join(parent,child,text,change.from,change.to);
   const template=carried||child;
   if(carried){
    change.to+=carried.insert.length-child.insert.length;
    change.parts=[carried.insert];
    change.keepWhitespace=true;
   }
   change.snippet=toVscodeSnippet(template);
   change.fieldTemplate=template;
   change.remember=()=>{
    parent=linear(template)?{from:change.from,trailing:text.length-change.to,template}:undefined;
    if(active===state)refresh();
   };
  };
  if(!custom&&config.snippets.compactInput)state.modulePlan=(text,at)=>require('./modules.cjs').plan(text,at,doc.languageId,(name,args)=>{
   // Use the same built-in layout and tabstop order as name + Tab.
   const raw='$$\n'+name+'\n$$',end=3+name.length;
   const result=state.expand(raw,end,end,'tab');
   if(result?.from===3)return require('./modules.cjs').fill(result.template,args);
  },state.modules);
  state.resolve=(basic,source,anchor,end,op)=>{
   // The shared index grammar understands k0, oo and the running index.
   // Accept it only for the same call. Keep explicit fractions and holes.
   if(/^(?:tab|write)$/.test(op)){
    const input=source.slice(basic.from,basic.to);
    if(/^sum (?:[a-z]\d+ |.*\boo\b)/.test(input)&&!/[/?]/.test(input)){
     const named=state.expand(source,anchor,end,op);
     if(named?.from===basic.from&&named.to===basic.to)return named;
    }
   }
   return basic;
  };
  state.expand=(text,anchor,at,op)=>{
   if(!['tab','write'].includes(op)||text.length>250000||!state.bundle||!repo.isCurrent(state.bundle)||
      !config.enabled||!config.snippets.enabled||!['markdown','latex','quarto'].includes(doc.languageId))return;
   const start=Math.min(anchor,at),end=Math.max(anchor,at);
   const c=scanContext(text,end,{language:doc.languageId==='latex'?'latex':'markdown'});
   const math=c.mathBounds?.closed&&!c.mode.textEnv&&!c.mode.snippetlessEnv;
   if(c.inlineCode||c.codeBlock||c.comment||(!math&&(c.kind!=='text'||!proseTrigger(text,end,state.line))))return;
   if(math&&start<c.mathBounds.inner_start)return;
   if(math&&!custom&&/\\(?:arc)?(?:sin|cos|tan|cot|sec|csc)h?[ \t]+k[A-Za-z]+$/.test(text.slice(Math.max(0,end-80),end)))return;
   const floor=math?c.mathBounds.inner_start:0;
   try{
    const parsed=math?formulaInput(repo.templates,text,c,config,false,start===end?undefined:start,undefined,true):undefined;
    const match=start===end?matchFirstSnippet(state.bundle.snippets,{
     before:text.slice(0,end),after:text.slice(end),mode:c.mode,scopes:c.latexStack,automatic:math&&!custom?undefined:false,
     wordDelimiters:config.snippets.wordDelimiters,adapter:createFunctionAdapter(doc,text,start,end)
    }):null;
    // The empty integrand follows an operator, not a postfix operand.
    // Keep that boundary even when there is no live snippet session.
    const operator=parsed&&match&&/^\\(?:o?i{1,3}nt|sum|prod)(?:[_^]\{[^{}]*\}){0,2}\s+$/.test(
     text.slice(parsed.start,match.replaceStart));
    const use=parsed&&!operator&&(!match||parsed.start<match.replaceStart);
    const result=use?parsed:match?.replacement;
    if(!result)return;
    const from=use?parsed.start:match.replaceStart,to=use?parsed.finish:match.replaceEnd;
    if(from<floor||to>(math?c.mathBounds.inner_end:text.length))return;
    if(!use&&!custom&&match.snippet.options.automatic&&
       (text[from-1]==='\\'||text[from]===';'&&text[from-1]===';'))return;
    // A control word needs a separator before letters, never a second
    // space before an existing gap or an alignment boundary.
    if(!use&&!custom&&match.snippet.options.automatic&&!result.tabstops.length&&
       (/^\s/.test(text.slice(to,to+1))||text[from]===';'&&!/[a-zA-Z]/.test(text[to]||''))){
     return {from,to,parts:[result.insert.trimEnd()]};
    }
    const normalized=normalizeReplacementEol(result,doc.eol);
    return {from,to,parts:[normalized.insert],template:normalized.tabstops.length?normalized:undefined};
   }catch(error){log.appendLine(String(error));}
  };
  return state;
 }
 function invalidate(){active=undefined;}
 ctx.subscriptions.push(log,repo,
  v.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('ultraSnips'))invalidate();}),
  v.workspace.onDidGrantWorkspaceTrust(invalidate),
  v.workspace.onDidChangeTextDocument(e=>{if(e.reason&&active?.doc===e.document)active.resetFields?.();}),
  v.workspace.onDidCloseTextDocument(doc=>{if(active?.doc===doc)invalidate();}));
 const register=(id,run)=>ctx.subscriptions.push(v.commands.registerCommand('ultraSnips.'+id,run));
 register('find',async()=>{
  const ed=v.window.activeTextEditor;if(!ed)return;
  const state=load(ed.document);await state.ready;
  if(state!==active||ed!==v.window.activeTextEditor||!state.bundle)return;
  const entries=catalog(state.bundle.snippets);
  if(!state.custom){
   for(const [label,description,preview,sample] of [
    ['fr','分式 / Fraction','\\frac{□}{□}','fr x y'],
    ...(slash()?[['/','斜线分式 / Auto fraction','\\frac{x}{□}','x/'],['//','空分式 / Empty fraction','\\frac{□}{□}','//']]:[]),
    ["'","导数 / Prime","f'(x)","f'(x)"],
    ...(state.auto?[['sq(x)','平方根 / Square root','\\sqrt{x}','sq(x)']]:[]),
    ...(state.auto?Array.from(require('./postfix.cjs').wrappers,([code,name])=>
     [code,'就地变换 / Postfix '+name,'\\'+name+'{(x+y)}','(x+y)'+code]):[]),
    ...(state.auto?Array.from(require('./postfix.cjs').wrappers,([code,name])=>
     ['.'+code,'当前表达式 / Wrap current expression '+name,'\\'+name+'{x+y}','x+y.'+code]):[]),
    ...(state.auto?[2,3].map(n=>['.sum'+n,'分量求和 / Component sum',
     ['v_{1}^{2}','v_{2}^{2}','v_{3}^{2}'].slice(0,n).join('+'),'v1sr.sum'+n]):[]),
    ...(state.auto?[
     ['.un','上一行换分子 / Replace numerator','\\frac{x^{2}}{b}','.un(xsr)'],
     ['.ud','上一行换分母 / Replace denominator','\\frac{a}{2m}','.ud(2m)'],
     ['.uc','上一行换系数 / Replace coefficient','3x^{2}','.uc(3)']
    ]:[]),
    ...(state.auto?[['.up','复用上一行同列 / Copy previous aligned cell','F_{1}s_{1}','.up'],
     ['.u2','复用上一行换下标 / Reindex previous cell · 0–9 x y z','F_{2}s_{2}','.u2']]:[]),
    ['rt','根号 / Square root','\\sqrt{□}','rt x']
   ])entries.push({label,description,preview,examples:[sample],group:'公式结构/分式与根式',terms:description,aliases:[]});
  }
  showCatalog(entries,repo.templates,undefined,state.auto,state.autoEntry);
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
  if(name.startsWith('reforge.')||name.startsWith('table.')||name in aliases||['matrixCell','matrixNewline','matrixExit','find','reloadSnippets','openSettings','toggleEnabled'].includes(name))continue;
  register(name,()=>v.window.showInformationMessage(v.env.language.startsWith('zh')?
   'MathGlide 2 已停用该命令。请在命令面板搜索 MathGlide。':
   'This command was retired in MathGlide 2. Search the Command Palette for MathGlide.'));
 }
 return load;
}
function proseTrigger(text,end,line){
 const before=text.slice(text.lastIndexOf('\n',end-1)+1,end);
 return /(?:^|[^A-Za-z0-9_\\])mk$/.test(before)||
  (!/[^\r\n]/.test(text[end]||'')&&(/^[ \t]*dm$/.test(before)||
   !!line&&/^[ \t]*[a-zA-Z0-9]+$/.test(before)&&line(before)));
}
module.exports={create,proseTrigger};
