const v=require('vscode'),{stage,confirmChild}=require('./transaction.cjs');
const {reenter,displayExit,inlineExit,resumeField}=require('./actions.cjs');
const {layoutAt}=require('./layout.cjs');
const {scanContext,clear:clearScan}=require('./context.cjs');
exports.activate=ctx=>{
 const {create,hint}=require('./status.cjs');
 const status=create(v,ctx);
 const {create:library,proseTrigger}=require('./library.cjs');
 const load=library(ctx,status,()=>{cache=undefined;scope();},()=>fast);
 const symbols=require('./symbols.cjs').watch(v,ctx,load,()=>fraction.offered);
 const spacing=require('./spacing.cjs').create(v,ctx,symbols.take);
 const fraction=require('./denominator.cjs').create(v,ctx,visible=>{
  status.preview(visible?'分母已输入 · Tab 确认分式 · 移动取消':'');
  void v.commands.executeCommand('setContext','ultraSnips.reforge.denominator',visible);
 });
 ctx.subscriptions.push(v.commands.registerCommand('ultraSnips.reforge.cancelFraction',fraction.reset));
 require('./table.cjs').register(v,ctx,load,status);
 const api=require('./menu.cjs').activate(ctx,status,fraction.reset,load);
 let fast=false,override;
 function syncSlash(editor){
  const next=override??v.workspace.getConfiguration("ultraSnips",editor?.document).get("autoFraction.enabled",true);
  if(fast!==next){fast=next;void v.commands.executeCommand("setContext","ultraSnips.reforge.fast",fast);}
 }
 let enabled=false,prose=false,trigger=false,nested=false,cellEnd=false,gridEnd=false,cache,tabScope=false;
 let tableActive=false,outside=false,visual=false,guideTimer,contentTimer;
 function scope(){
  clearTimeout(contentTimer);
  const e=v.window.activeTextEditor;
  let table=false,gaps=false,next=false,canInsert=false,canExpand=false,canNest=false,atEnd=false,grid=false,help='',bounds,spacingText,edge=false,returnable=false;
  if(cache?.editor!==e){status.clear();clearScan();syncSlash(e);}
  if(cache&&e&&cache.editor===e&&cache.version===e.document.version&&cache.lang===e.document.languageId&&
     e.selections.length===1&&cache.sel?.isEqual(e.selection))return;
  clearTimeout(guideTimer);
  cache=e?{editor:e,version:e.document.version,lang:e.document.languageId,sel:e.selections.length===1?e.selection:null}:undefined;
  if(e&&e.selections.length===1&&e.selection.isEmpty&&['markdown','quarto','latex'].includes(e.document.languageId)){
   const d=e.document,p=e.selection.active,state=load(d),{config}=state;
   if(config.enabled&&d.lineCount<=12000&&d.offsetAt(p)<=250000&&d.offsetAt(d.lineAt(d.lineCount-1).range.end)<=250000){
    const text=d.getText();
    if(text.length<=250000){
     const c=scanContext(text,d.offsetAt(p),{language:d.languageId==='latex'?'latex':'markdown'});
     bounds=c.mathBounds;
     cache.context=inputContext(c,text,d.offsetAt(p));
     gaps=config.spaceAfterInlineMath;
     if(gaps||state.auto)spacingText=text;
     canInsert=c.kind==='text'&&!c.mathBounds&&!c.comment&&!c.inlineCode&&!c.codeBlock;
     next=!!c.mathBounds?.closed&&!c.comment&&!c.codeBlock&&!c.inlineCode&&!c.mode.textEnv&&!c.mode.snippetlessEnv;
     // Between two dollars the parser still sees prose until the first
     // keystroke. Arm only Tab early, then validate the live document.
     const at=d.offsetAt(p);
     // A cursor move and Tab can reach the workbench before setContext
     // returns from the extension host. Keep only Tab armed across the
     // closing delimiter and the initial selection of a formula line.
     if(canInsert&&!state.custom&&config.snippets.enabled&&d.languageId!=='latex'&&d.lineAt(p.line).text.includes('|'))
      table=!!require('./table.cjs').at(text,at,d.languageId,c);
     if(canInsert&&state.closing){
      returnable=reenter(text,at,d.languageId)!==undefined;
      const before=text[at-1]==='$'?at-1:text.slice(at-2,at)==='\\)'?at-2:-1;
      edge=before>=0&&inlineExit(scanContext(text,before,{language:d.languageId==='latex'?'latex':'markdown'}),before)===at||
       (p.character===0&&/\$|\\[([]/.test(d.lineAt(p.line).text.slice(0,256)));
     }
     canExpand=canInsert&&config.snippets.enabled&&(proseTrigger(text,at,state.line)||
      text[at-1]==='$'&&text[at]==='$'&&text[at-2]!=='$'&&text[at+1]!=='$');
     if(config.parameterHints!=='off'&&!state.custom){
      if(table)help='表格 · Tab 下一格 · Shift+Tab 上一格 · Ctrl+Alt+J 编辑列';
      else if(returnable)help='Shift+Tab 返回公式';
      else if(canExpand&&!state.autoEntry&&/(?:mk|dm)$/.test(text.slice(at-2,at)))
       help=text[at-1]==='k'?'mk · Tab 行内公式':'dm · Tab 独立公式';
     }
     if(next&&config.snippets.enabled&&!state.custom){
      // Prime before the final key so a fast iint + Tab cannot skip the
      // template while VS Code is still updating the keybinding context.
      canNest=state.closing?.has(text[at])&&/[)\]]/.test(text[at])||text[at-1]==='{'&&text.startsWith('}{',at)||symbols.waiting(e)||
       /(?:[a-zA-Z]{2}|;|(?:^|[^A-Za-z0-9_\\])[fr])$/.test(text.slice(Math.max(0,at-2),at))||
       text.slice(Math.max(0,at-9),at)==='\\frac{}{}'||
       !!state.nested?.(text,at);
      const layout=c.environments.length?layoutAt(text,d.offsetAt(p),d.languageId):undefined;
      atEnd=layout?.cell?.end===d.offsetAt(p);
      grid=atEnd&&!!state.grids?.has(layout.env.name.replace(/\*$/,''));
      if(config.parameterHints!=='off'){
       help=()=>{
        let message=hint(text,at,bounds,state,layout);
        if(bounds.mode==='inlineMath'&&at===bounds.inner_end&&text[at]==='$'&&d.languageId!=='latex'&&
           symbols.ready(e,text,at,state))message+=(message?'  ·  ':'')+'→ 退出并展开';
        return message;
       };
      }
     }
    }
   }
  }
  let direct=false;
  if(e&&e.selections.length===1&&!e.selection.isEmpty&&['markdown','quarto','latex'].includes(e.document.languageId)){
   const d=e.document,state=load(d);
   const hints=state.config.parameterHints!=='off';
   const keys=v.workspace.getConfiguration('ultraSnips',d).get('selectionShortcuts',false);
   if((hints||keys)&&state.fieldHint&&d.lineCount<=12000&&d.offsetAt(d.lineAt(d.lineCount-1).range.end)<=250000){
    const text=d.getText(),a=d.offsetAt(e.selection.anchor),b=d.offsetAt(e.selection.active);
    const field=state.fieldHint(text,Math.min(a,b),Math.max(a,b));
    const legend=field?'':api.selectionGuide(text,a,b,d.languageId);
    direct=keys&&!!legend;
    const menuKey='Ctrl+Alt+J';
    if(hints)help=field||(legend?(direct?'选区 · ':menuKey+' → ')+legend:'');
   }
  }
  if(tableActive!==table){
   tableActive=table;
   void v.commands.executeCommand('setContext','ultraSnips.reforge.table',table);
  }
  if(outside!==returnable){
   outside=returnable;
   void v.commands.executeCommand('setContext','ultraSnips.reforge.returnable',outside);
  }
  if(visual!==direct){
   visual=direct;
   void v.commands.executeCommand('setContext','ultraSnips.reforge.selectionActions',direct);
  }
  if(tabScope!==(next||edge)){
   tabScope=next||edge;
   void v.commands.executeCommand('setContext','ultraSnips.reforge.tabScope',tabScope);
  }
  if(next!==enabled){enabled=next;void v.commands.executeCommand('setContext','ultraSnips.reforge.math',next);}
  if(gridEnd!==grid){gridEnd=grid;void v.commands.executeCommand('setContext','ultraSnips.reforge.gridEnd',grid);}
  if(cellEnd!==atEnd){cellEnd=atEnd;void v.commands.executeCommand('setContext','ultraSnips.reforge.cellEnd',cellEnd);}
  if(nested!==canNest){nested=canNest;void v.commands.executeCommand('setContext','ultraSnips.reforge.nestedTrigger',nested);}
  if(trigger!==canExpand){trigger=canExpand;void v.commands.executeCommand('setContext','ultraSnips.reforge.proseTrigger',trigger);}
  if(canInsert!==prose){prose=canInsert;void v.commands.executeCommand('setContext','ultraSnips.reforge.prose',canInsert);}
  spacing.track(e,spacingText?e.document.offsetAt(e.selection.active):0,bounds,spacingText,gaps);
  // Coalesce only display work. Never debounce input, selection or spacing.
  if(typeof help==='function'){
   const snapshot=cache;
   guideTimer=setTimeout(()=>{
    if(cache===snapshot&&e===v.window.activeTextEditor&&e.document.version===snapshot.version)status.guide(help());
   },24);
  }else status.guide(help);
 }
 // Other editor integrations may need the same classification while
 // their own document mirror lags. Return only a label, never source text.
 function inputContext(c,text,at){
  if(c.comment||c.codeBlock||c.inlineCode||c.mode.snippetlessEnv)return 'prose';
  if(c.mode.textEnv)return 'text';
  if(c.mathBounds?.closed)return 'math';
  if(c.kind==='text'&&text.slice(at-1,at+1)==='$$'&&text[at-2]!=='$'&&
     text[at-2]!=='\\'&&text[at+1]!=='$')return 'math';
  return 'prose';
 }
 ctx.subscriptions.push(v.commands.registerCommand('ultraSnips.reforge.tableStep',back=>
  require('./table.cjs').run(v,back===true)??v.commands.executeCommand(back?'outdent':'tab')));
 ctx.subscriptions.push(v.commands.registerCommand('ultraSnips.reforge.inputContext',()=>{
  scope();
  if(cache?.context)return cache.context;
  const e=v.window.activeTextEditor;
  if(!e||e.selections.length!==1||e.selection.isEmpty||!['markdown','quarto','latex'].includes(e.document.languageId))return 'prose';
  const d=e.document,at=d.offsetAt(e.selection.start);
  if(!load(d).config.enabled||d.lineCount>12000||d.offsetAt(d.lineAt(d.lineCount-1).range.end)>250000)return 'prose';
  const text=d.getText();
  return inputContext(scanContext(text,at,{language:d.languageId==='latex'?'latex':'markdown'}),text,at);
 }));
 scope();
 ctx.subscriptions.push(v.window.onDidChangeActiveTextEditor(scope),
  v.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('ultraSnips')){if(e.affectsConfiguration('ultraSnips.autoFraction.enabled'))override=undefined;cache=undefined;fraction.reset();spacing.reset();scope();}}),
  v.workspace.onDidOpenTextDocument(doc=>{if(doc===v.window.activeTextEditor?.document){cache=undefined;scope();}}),
  v.window.onDidChangeTextEditorSelection(e=>{if(e.textEditor===v.window.activeTextEditor)scope();}),
  // Content events can still carry the previous caret. Avoid toggling the
  // key context at that stale position while a selection update is pending.
  v.workspace.onDidChangeTextDocument(e=>{
   if(e.document!==v.window.activeTextEditor?.document||!e.contentChanges.length)return;
   // Re-arm native field jumps only once the new root is in the buffer.
   // A rejected insert can still receive a Tab in the original session.
   if(nested&&!e.reason&&e.contentChanges.length===1&&e.contentChanges[0].text.startsWith('\\sqrt{}')){
    nested=false;
    void v.commands.executeCommand('setContext','ultraSnips.reforge.nestedTrigger',false);
   }
   clearTimeout(contentTimer);
   contentTimer=setTimeout(scope,16);
  }),{dispose(){clearTimeout(guideTimer);clearTimeout(contentTimer);clearScan();}});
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

 ctx.subscriptions.push(v.commands.registerCommand('ultraSnips.reforge.toggle',async()=>{
  fraction.reset();override=!fast;syncSlash(v.window.activeTextEditor);
  status.message(fast?'斜线建分式 · Option + / 输入字面斜线':'斜线按原文输入',2200);
 }));
 const typeSlash=()=>v.commands.executeCommand('type',{text:'/'});
 ctx.subscriptions.push(v.commands.registerCommand('ultraSnips.reforge.literal',typeSlash));
 function gridAction(command,auto=false){
  const editor=v.window.activeTextEditor;
  if(!editor||editor.selections.length!==1||!editor.selection.isEmpty)return;
  const doc=editor.document,state=load(doc),at=doc.offsetAt(editor.selection.active);
  if(!state.grids)return;
  const source=doc.getText(),layout=layoutAt(source,at,doc.languageId);
  if(layout?.cell?.end!==at||!state.grids.has(layout.env.name.replace(/\*$/,'')))return;
  const {env,cell,index}=layout;
  if(!auto&&symbols.cellPending(editor,source,at)){
   const submitted=symbols.flush(()=>gridAction(command));
   if(submitted)return submitted;
  }
  if(command==='matrixExit'){
   const pos=doc.positionAt(env.after);
   editor.selection=new v.Selection(pos,pos);
   editor.revealRange(editor.selection);
   return true;
  }
  // Prefer existing cells. Grow a free first row or an incomplete row.
  if(auto&&(index!==env.cells.length-1||cell.empty||
     cell.row>1&&!env.cells.some(c=>c.row===cell.row-1&&c.col>cell.col)))return;
  const line=doc.lineAt(editor.selection.active).text;
  const row=' \\\\'+(source.slice(env.start,env.after).includes('\n')?'\n'+line.match(/^[ \t]*/)[0]:' ');
  const insert=command==='matrixCell'?' & ':row;
  return editor.edit(b=>b.insert(editor.selection.active,insert));
 }
 for(const command of ['matrixCell','matrixNewline','matrixExit']){
  for(const prefix of ['ultraSnips.','ultraSnips.reforge.'])
   ctx.subscriptions.push(v.commands.registerCommand(prefix+command,()=>gridAction(command)));
 }
 let request=0;
 for(const op of ['write','fr','rt','alter','slash','tab']){
  const run=async(args)=>{
   if(op==='tab'&&confirmChild(v.window.activeTextEditor))return true;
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
   if(op==='slash'&&(state.custom||!state.config.snippets.enabled))return typeSlash();
   const nestedTab=op==='tab'&&args?.nested;
   const fallback=()=>v.commands.executeCommand(nestedTab?'jumpToNextSnippetPlaceholder':'tab');
   let scriptEnd;
   if(nestedTab){
    if(!editor.selection.isEmpty||!state.nested)return fallback();
    const text=editor.document.getText(),at=editor.document.offsetAt(editor.selection.active);
    const code=state.nested(text,at);
    if((!code||state.auto?.has(code))&&state.closing?.has(text[at])&&/[)\]]/.test(text[at])){
     const leavePair=()=>{
      if(id!==request||editor!==v.window.activeTextEditor||!editor.selection.isEmpty)return false;
      const doc=editor.document,p=doc.offsetAt(editor.selection.active),source=doc.getText();
      if(source[p]!==text[at]||!require('./read.cjs').domain(source,p,doc.languageId))return false;
      const dest=doc.positionAt(p+1);
      editor.selection=new v.Selection(dest,dest);
      return true;
     };
     return symbols.flush(leavePair)??leavePair();
    }
    if(code==='script'){
     const p=require('./notation.cjs').plan(text,at,editor.document.languageId);
     if(p&&!p.parts.includes(null))scriptEnd=p.from+p.parts.join('').length;
    }
    // Recheck the live source. The context key can lag behind the
    // last keystroke or an idle expansion.
    if(code==='call'&&text[at]==='}'){
     const submitted=symbols.flush(fallback,true,true);
     if(submitted)return submitted;
    }
    if(!code||code==='postfix'||state.auto?.has(code)&&/^[;*!<>=~-]/.test(code)){
     const submitted=symbols.flush(fallback,false,true);
     if(submitted)return submitted;
     if(!code||code==='postfix')return fallback();
    }
   }
   const useLibrary=!continuation&&(op==='tab'||op==='write');
   if(useLibrary&&!state.config.snippets.enabled)return op==='tab'?fallback():false;
   // A lone variable has no built-in expansion. Avoid waiting for the
   // catalogue or dispatching a second command before an IME commit.
   const moveTo=end=>{
    const pos=editor.document.positionAt(end);
    editor.selection=new v.Selection(pos,pos);
    editor.revealRange(editor.selection);
    return true;
   };
   if(!continuation&&op==='tab'&&!nestedTab&&state.closing&&editor.selections.length===1&&editor.selection.isEmpty){
    const doc=editor.document,at=doc.offsetAt(editor.selection.active),text=doc.getText();
    if(text.length<=250000&&/^[a-zA-Z0-9]$/.test(text[at-1]||'')&&
       (text[at]==='$'||text.startsWith('\\)',at))){
     const c=scanContext(text,at,{language:doc.languageId==='latex'?'latex':'markdown'});
     const end=inlineExit(c,at);
     if(end&&at-c.mathBounds.inner_start===1){clear();return moveTo(end);}
    }
   }
   if(useLibrary&&!state.bundle){
    const {document,selection}=editor,version=document.version;
    await state.ready;
    if(editor!==v.window.activeTextEditor||document.version!==version||!selection.isEqual(editor.selection)||
       editor.selections.length!==1||state!==load(document))return false;
   }
   if(op==='tab'&&!nestedTab&&!continuation&&symbols.waiting(editor)&&!state.custom){
    const doc=editor.document,text=doc.getText(),at=doc.offsetAt(editor.selection.active);
    const code=state.nested?.(text,at);
    if(symbols.cellPending(editor,text,at)&&layoutAt(text,at,doc.languageId)?.cell?.end===at){
     const submitted=symbols.flush(()=>id===request&&(gridAction('matrixCell',true)??api.advance()));
     if(submitted)return submitted;
    }
    if(code==='postfix'||text[at]==='}'&&(!code||state.auto?.has(code))){
     const submitted=symbols.flush(()=>{
      const source=doc.getText(),p=doc.offsetAt(editor.selection.active);
      const step=resumeField(source,p,doc.languageId,layoutAt(source,p,doc.languageId)?.cell);
      if(step)return api.advance(step.direct);
      if(code==='postfix'&&state.closing){
       const c=scanContext(source,p,{language:doc.languageId==='latex'?'latex':'markdown'});
       const target=inlineExit(c,p)??displayExit(c,p,source);
       if(target)return moveTo(target);
      }
      return true;
     });
     if(submitted)return submitted;
    }
   }
   const fields=useLibrary||!state.custom&&(args?.nested||op==='fr'||op==='rt'||op==='slash');
   const valid=continuation?.valid??(op==='tab'||op==='slash'?()=>id===request:undefined);
   const wrapper=(op==='fr'||op==='slash')&&editor.selection.isEmpty?symbols.wrap(editor,state,op):undefined;
   const commit=stage(v,op,ticket,continuation,valid,fields?state:undefined,spacing,args?.nested===true,symbols.prepend,wrapper);clear();
   if(continuation&&!commit)return false;
   // Only preflight rejection can fall back. Never repeat an uncertain edit.
   if(!commit&&op==='slash')return typeSlash();
   if(!commit&&op==='tab'){
    if(!nestedTab&&!state.custom&&editor.selection.isEmpty){
     const doc=editor.document,at=doc.offsetAt(editor.selection.active);
     const source=doc.getText();
     const cell=layoutAt(source,at,doc.languageId)?.cell;
     const context=scanContext(source,at,{language:doc.languageId==='latex'?'latex':'markdown'});
     const inline=state.closing&&inlineExit(context,at);
     if(inline)return moveTo(inline);
     const display=state.closing&&displayExit(context,at,source);
     if(display)return moveTo(display);
     if(cell?.end===at){
      const added=gridAction('matrixCell',true);
      if(added)return added;
     }
     const step=cell?.end===at?{}:resumeField(source,at,doc.languageId,cell);
     if(step)return api.advance(step.direct);
     if(state.closing&&context.mathBounds?.closed&&at<context.mathBounds.inner_end&&
        !context.comment&&!context.codeBlock&&!context.inlineCode&&!context.mode.textEnv&&!context.mode.snippetlessEnv){
      const end=require('../core/features.ts').findTabOutTarget(source,at,context.mathBounds,state.closing,true);
      if(end>at&&end<=context.mathBounds.inner_end){
       const resize=end===at+1&&state.enlarge?.(source,at);
       if(resize){
        const apply=stage(v,'menu',undefined,resize,valid);
        if(apply)return (await apply())==='applied';
       }
       return moveTo(end);
      }
     }
    }
    return fallback();
   }
   const result=!commit?'unsupported':op==='fr'||op==='slash'?await fraction.run(op,commit,wrapper):await commit();
   if(result==='applied'&&scriptEnd!==undefined&&valid()&&editor===v.window.activeTextEditor&&
      editor.selections.length===1&&editor.selection.isEmpty&&editor.document.offsetAt(editor.selection.active)===scriptEnd)return fallback();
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
