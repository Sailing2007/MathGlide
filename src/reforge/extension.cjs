const v=require('vscode'),{stage}=require('./transaction.cjs');
const {layoutAt}=require('./layout.cjs');
const {scanContext,clear:clearScan}=require('./context.cjs');
exports.activate=ctx=>{
 const {create,hint}=require('./status.cjs');
 const status=create(v,ctx);
 const {create:library,proseTrigger}=require('./library.cjs');
 const load=library(ctx,status,()=>{cache=undefined;scope();});
 const symbols=require('./symbols.cjs').watch(v,ctx,load);
 const spacing=require('./spacing.cjs').create(v,ctx,symbols.take);
 const fraction=require('./denominator.cjs').create(v,ctx,visible=>{
  status.preview(visible?'分母已输入 · Tab 确认分式 · 移动取消':'');
  void v.commands.executeCommand('setContext','ultraSnips.reforge.denominator',visible);
 });
 ctx.subscriptions.push(v.commands.registerCommand('ultraSnips.reforge.cancelFraction',fraction.reset));
 const api=require('./menu.cjs').activate(ctx,status,fraction.reset,load);
 let enabled=false,prose=false,trigger=false,nested=false,cellEnd=false,cache;
 function scope(){
  const e=v.window.activeTextEditor;
  let gaps=false,next=false,canInsert=false,canExpand=false,canNest=false,atEnd=false,help='',bounds,spacingText;
  if(cache?.editor!==e){status.clear();clearScan();}
  if(cache&&e&&cache.editor===e&&cache.version===e.document.version&&cache.lang===e.document.languageId&&
     e.selections.length===1&&cache.sel?.isEqual(e.selection))return;
  cache=e?{editor:e,version:e.document.version,lang:e.document.languageId,sel:e.selections.length===1?e.selection:null}:undefined;
  if(e&&e.selections.length===1&&e.selection.isEmpty&&['markdown','quarto','latex'].includes(e.document.languageId)){
   const d=e.document,p=e.selection.active,state=load(d),{config}=state;
   if(config.enabled&&d.lineCount<=12000&&d.offsetAt(p)<=250000&&d.offsetAt(d.lineAt(d.lineCount-1).range.end)<=250000){
    const text=d.getText();
    if(text.length<=250000){
     const c=scanContext(text,d.offsetAt(p),{language:d.languageId==='latex'?'latex':'markdown'});
     bounds=c.mathBounds;
     gaps=config.spaceAfterInlineMath;
     if(gaps||state.auto)spacingText=text;
     canInsert=c.kind==='text'&&!c.mathBounds&&!c.comment&&!c.inlineCode&&!c.codeBlock;
     next=!!c.mathBounds?.closed&&!c.comment&&!c.codeBlock&&!c.inlineCode&&!c.mode.textEnv&&!c.mode.snippetlessEnv;
     // Between two dollars the parser still sees prose until the first
     // keystroke. Arm only Tab early, then validate the live document.
     const at=d.offsetAt(p);
     canExpand=canInsert&&config.snippets.enabled&&(proseTrigger(text,at,state.line)||
      text[at-1]==='$'&&text[at]==='$'&&text[at-2]!=='$'&&text[at+1]!=='$');
     if(next&&config.snippets.enabled&&!state.custom){
      // Prime the two-key template prefix, but keep ordinary field
      // transitions native. Check the actual trigger again on dispatch.
      canNest=symbols.waiting(e)||!!state.nested?.(text,at)||
       /(?:^|[^A-Za-z0-9_\\])[fr]$/.test(text.slice(Math.max(0,at-2),at));
      const layout=c.environments.length?layoutAt(text,d.offsetAt(p),d.languageId):undefined;
      atEnd=layout?.cell?.end===d.offsetAt(p);
      if(config.parameterHints!=='off'){
       help=hint(text,at,bounds,state,layout);
       if(bounds.mode==='inlineMath'&&at===bounds.inner_end&&text[at]==='$'&&d.languageId!=='latex'&&
          symbols.ready(e,text,at,state))help+=(help?'  ·  ':'')+'→ 退出并展开';
      }
     }
    }
   }
  }
  if(e&&e.selections.length===1&&!e.selection.isEmpty&&['markdown','quarto','latex'].includes(e.document.languageId)){
   const d=e.document,state=load(d);
   if(state.config.parameterHints!=='off'&&state.fieldHint&&d.offsetAt(d.lineAt(d.lineCount-1).range.end)<=250000)
    help=state.fieldHint(d.getText(),d.offsetAt(e.selection.start),d.offsetAt(e.selection.end));
  }
  spacing.track(e,spacingText?e.document.offsetAt(e.selection.active):0,bounds,spacingText,gaps);
  status.guide(help);
  if(next!==enabled){enabled=next;void v.commands.executeCommand('setContext','ultraSnips.reforge.math',next);}
  if(cellEnd!==atEnd){cellEnd=atEnd;void v.commands.executeCommand('setContext','ultraSnips.reforge.cellEnd',cellEnd);}
  if(nested!==canNest){nested=canNest;void v.commands.executeCommand('setContext','ultraSnips.reforge.nestedTrigger',nested);}
  if(trigger!==canExpand){trigger=canExpand;void v.commands.executeCommand('setContext','ultraSnips.reforge.proseTrigger',trigger);}
  if(canInsert!==prose){prose=canInsert;void v.commands.executeCommand('setContext','ultraSnips.reforge.prose',canInsert);}
 }
 scope();
 ctx.subscriptions.push(v.window.onDidChangeActiveTextEditor(scope),
  v.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('ultraSnips')){cache=undefined;fraction.reset();spacing.reset();scope();}}),
  v.window.onDidChangeTextEditorSelection(e=>{if(e.textEditor===v.window.activeTextEditor)scope();}),
  // Content events can still carry the previous caret. Avoid toggling the
  // key context at that stale position while a selection update is pending.
  v.workspace.onDidChangeTextDocument(e=>{
   if(e.document!==v.window.activeTextEditor?.document||!e.contentChanges.length)return;
   setImmediate(scope);
  }),{dispose:clearScan});
 // Only the inline command can authorize expansion between newly inserted dollars.
 let ticket;
 const clear=()=>{ticket=undefined;};
 ctx.subscriptions.push(v.window.onDidChangeActiveTextEditor(clear),
  v.workspace.onDidChangeTextDocument(e=>{if(ticket?.doc===e.document)clear();}),
  v.window.onDidChangeTextEditorSelection(e=>{
   if(ticket?.editor===e.textEditor&&(e.selections.length!==1||!e.selections[0].isEmpty||
      ticket.doc.offsetAt(e.selections[0].active)!==ticket.at))clear();
  }),
  v.commands.registerCommand('ultraSnips.reforge.markInline',()=>{
   const editor=v.window.activeTextEditor;
   if(!editor||editor.selections.length!==1||!editor.selection.isEmpty)return;
   const doc=editor.document,at=doc.offsetAt(editor.selection.active);
   if(at>0&&doc.getText(new v.Range(doc.positionAt(at-1),doc.positionAt(at+1)))==='$$')
    ticket={editor,doc,at,version:doc.version};
  }),
  v.commands.registerCommand('ultraSnips.reforge.inline',async()=>{
   fraction.reset();
   clear();
   const editor=v.window.activeTextEditor;
   if(!editor||editor.selections.length!==1||!editor.selection.isEmpty)return false;
   const doc=editor.document,version=doc.version,at=doc.offsetAt(editor.selection.active)+1;
   if(doc.lineCount>12000||doc.getText().length>250000)return false;
   const c=scanContext(doc.getText(),at-1,{language:doc.languageId==='latex'?'latex':'markdown'});
   if(c.kind!=='text'||c.mathBounds||c.comment||c.inlineCode||c.codeBlock)return false;
   const snippet=new v.SnippetString().appendText('$').appendTabstop(0).appendText('$');
   const ok=await editor.insertSnippet(snippet);
   if(!ok||editor!==v.window.activeTextEditor||doc!==editor.document||doc.version!==version+1||
      doc.offsetAt(editor.selection.active)!==at)return false;
   ticket={editor,doc,at,version:doc.version};
   return true;
  }));
 let fast=false;
 const sync=()=>v.commands.executeCommand('setContext','ultraSnips.reforge.fast',fast);
 void sync();
 ctx.subscriptions.push(v.commands.registerCommand('ultraSnips.reforge.toggle',async()=>{
  fraction.reset();fast=!fast;await sync();
  status.message(fast?'斜线建分式 · Option + / 输入字面斜线':'斜线按原文输入',2200);
 }));
 const typeSlash=()=>v.commands.executeCommand('type',{text:'/'});
 ctx.subscriptions.push(v.commands.registerCommand('ultraSnips.reforge.literal',typeSlash));
 let request=0;
 for(const op of ['write','fr','rt','alter','slash','tab']){
  const run=async(args)=>{
   const id=++request;
   if(op==='slash'&&!fast)return typeSlash();
   let continuation;
   if(op==='tab'&&fraction.offered){
    continuation=fraction.take();
    if(!continuation)return false;
   }else fraction.reset();
   const editor=v.window.activeTextEditor;
   if(!editor||!['markdown','quarto','latex'].includes(editor.document.languageId))return false;
   const state=load(editor.document);
   if(!state.config.enabled)return false;
   const nestedTab=op==='tab'&&args?.nested;
   const fallback=()=>v.commands.executeCommand(nestedTab?'jumpToNextSnippetPlaceholder':'tab');
   if(nestedTab){
    if(!editor.selection.isEmpty||!state.nested)return fallback();
    const text=editor.document.getText(),at=editor.document.offsetAt(editor.selection.active);
    const code=state.nested(text,at);
    // Recheck the live source. The context key can lag behind the
    // last keystroke or an idle expansion.
    if(code==='call'&&text[at]==='}'){
     const submitted=symbols.flush(fallback,true);
     if(submitted)return submitted;
    }
    if(!code||state.auto?.has(code)&&/^[;*!<>=~-]/.test(code)){
     const submitted=symbols.flush(fallback);
     if(submitted)return submitted;
     if(!code)return fallback();
    }
   }
   const useLibrary=!continuation&&(op==='tab'||op==='write');
   if(useLibrary&&!state.config.snippets.enabled)return op==='tab'?fallback():false;
   if(useLibrary&&!state.bundle){
    const {document,selection}=editor,version=document.version;
    await state.ready;
    if(editor!==v.window.activeTextEditor||document.version!==version||!selection.isEqual(editor.selection)||
       editor.selections.length!==1||state!==load(document))return false;
   }
   const fields=useLibrary||!state.custom&&(args?.nested||op==='fr'||op==='rt');
   const valid=continuation?.valid??(op==='tab'?()=>id===request:undefined);
   const commit=stage(v,op,ticket,continuation,valid,fields?state:undefined,spacing,args?.nested===true,symbols.prepend);clear();
   if(continuation&&!commit)return false;
   // Only preflight rejection can fall back. Never repeat an uncertain edit.
   if(!commit&&op==='slash')return typeSlash();
   if(!commit&&op==='tab'){
    if(!nestedTab&&!state.custom&&editor.selection.isEmpty){
     const doc=editor.document,at=doc.offsetAt(editor.selection.active);
     const source=doc.getText();
     const cell=layoutAt(source,at,doc.languageId)?.cell;
     if(cell?.end===at||
        require('./actions.cjs').canResume(source,at,doc.languageId,cell))
      return v.commands.executeCommand('ultraSnips.reforge.advance');
    }
    return fallback();
   }
   const result=!commit?'unsupported':op==='fr'||op==='slash'?await fraction.run(op,commit):await commit();
   if(result==='refused'&&(fraction.offered||id!==request)){
    return false;
   }
   if(result!=='applied')status.message(result==='unknown'?
    '编辑期间状态已变化，请核对源码':'未找到确定范围，可选中完整算式再操作',2000);
   return result==='applied';
  };
  ctx.subscriptions.push(v.commands.registerCommand('ultraSnips.reforge.'+op,run));
  // A contributed command can wait for onCommand activation on first
  // use. Route the physical key directly to the already installed handler
  // so the first denominator character cannot win that extra round trip.
  if(op==='fr')ctx.subscriptions.push(v.commands.registerCommand('ultraSnips.reforge.fractionKey',run));
 }
 void v.commands.executeCommand('setContext','ultraSnips.reforge.ready',true);
 return api;
};
