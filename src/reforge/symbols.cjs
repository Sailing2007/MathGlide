'use strict';
const {scanContext}=require('./context.cjs');

// A small positive list, independent of the upstream "automatic" flag on
// suffixes and functions. Never evaluate a replacement while typing.
function compile(snippets){
 const map=new Map();
 for(const s of snippets){
  if(s.description.startsWith('vv | ')&&typeof s.replacement!=='function'&&s.options.mode.inMath()){
   const {insert,tabstops}=s.replacement.applyInsert();
   if(tabstops[0]?.to===insert.length-1&&insert.endsWith('{}'))map.set('vv',insert);
  }
  if(s.type==='string'&&s.options.automatic&&s.options.mode.inMath()&&
     /^(?:;{1,2}[A-Za-z]|\*\*)$/.test(s.trigger)&&typeof s.source.replacement==='string')
   map.set(s.trigger,s.source.replacement);
 }
 return map;
}
function plan(text,lang,auto,hits,frame){
 const edits=[];
 for(const {code,to} of hits){
  let from=to-code.length;
  if(!auto.has(code)||text.slice(from,to)!==code||text[from-1]==='\\'||
     (code[0]===';'&&text[from-1]===';'))continue;
  const c=scanContext(text,to,{language:lang==='latex'?'latex':'markdown'});
  if(!c.mathBounds?.closed||from<c.mathBounds.inner_start||c.mode.textEnv||c.mode.snippetlessEnv||
     c.comment||c.inlineCode||c.codeBlock||c.macros.some(m=>['ce','pu','label','ref','operatorname'].includes(m.name)))continue;
  // A compact call owns its arguments until the user confirms it.
  const head=text.slice(Math.max(c.mathBounds.inner_start,text.lastIndexOf('\n',from)+1,from-512),to);
  if(/(?:^|[=(\[+,\-\s])(?:fr|rt|sum|int|pm) [^&{}]*$/.test(head)||frame?.(head))continue;
  let value=auto.get(code);
  if(code==='vv'){
   // Only a single independent letter. A bare vv still opens a field on Tab.
   if(!/[A-Za-z]/.test(text[from-1]||'')||/[A-Za-z0-9_\\;]/.test(text[from-2]||'')||
      from<=c.mathBounds.inner_start)continue;
   value=value.slice(0,-1)+text[--from]+'}';
  }
  edits.push({from,to,value:code!=='**'&&/[\s_^]/.test(text[to]||'')?value.trimEnd():value});
 }
 return edits;
}
function watch(v,ctx,load){
 let pending,timer;
 function reset(){clearTimeout(timer);pending=undefined;}
 function flush(){
  const job=pending;
  reset();
  if(!job)return;
  const {editor,version,end,hits}=job,doc=editor.document;
  if(editor!==v.window.activeTextEditor||doc.version!==version||editor.selections.length!==1||
     !editor.selection.isEmpty||doc.offsetAt(editor.selection.active)!==end||
     doc.offsetAt(doc.lineAt(doc.lineCount-1).range.end)>250000)return;
  const {auto,frame}=load(doc);
  if(!auto)return;
  const edits=plan(doc.getText(),doc.languageId,auto,hits,frame);
  if(!edits.length)return;
  // Only replace typed codes. Let VS Code move its cursor and snippet ranges.
  void editor.edit(b=>{
   for(const e of edits)b.replace(new v.Range(doc.positionAt(e.from),doc.positionAt(e.to)),e.value);
  },{undoStopBefore:true,undoStopAfter:true}).then(undefined,()=>{});
 }
 function changed(e){
  const editor=v.window.activeTextEditor,doc=e.document;
  if(editor?.document!==doc||!e.contentChanges.length)return;
  const [change]=e.contentChanges;
  if(e.reason||e.contentChanges.length!==1||editor.selections.length!==1||
     !['markdown','quarto','latex'].includes(doc.languageId))return reset();
  const {rangeOffset:at,text,rangeLength}=change;
  if(pending&&(pending.editor!==editor||pending.end!==at||pending.version+1!==doc.version))reset();
  const pair=['{}','()','[]'].includes(text);
  // VS Code can also report overtyping as a one-character replacement.
  if(rangeLength===1&&pending?.closers.at(-1)===text)pending.closers.pop();
  else if(rangeLength||(!pair&&text.length!==1))return reset();
  if(!pending){
   if(text!==';'&&text!=='*'&&text!=='v')return;
   pending={editor,hits:[],prefix:'',closers:[]};
  }
  const job=pending;
  job.end=at+1;job.version=doc.version;
  if(pair)job.closers.push(text[1]);
  const code=job.prefix+text;
  if(code==='vv'||code==='**'||/^;{1,2}[a-zA-Z]$/.test(code)){
   job.hits.push({code,to:job.end});
   job.prefix='';
  }else job.prefix=code===';;'?code:/^[;*v]$/.test(text)?text:'';
  if(!job.hits.length&&!job.prefix)return reset();
  clearTimeout(timer);
  if(job.hits.length>32)return reset();
  if(job.hits.length)timer=setTimeout(flush,110);
 }
 ctx.subscriptions.push(v.workspace.onDidChangeTextDocument(changed),
  v.window.onDidChangeActiveTextEditor(reset),v.workspace.onDidChangeConfiguration(reset),
  v.window.onDidChangeTextEditorSelection(e=>{
   if(pending?.editor!==e.textEditor)return;
   if(e.selections.length!==1||!e.selections[0].isEmpty)return reset();
   const doc=e.textEditor.document,at=doc.offsetAt(e.selections[0].active);
   if(at===pending.end)return;
   // VS Code overtypes a paired closer by advancing without a text edit.
   if(at===pending.end+1&&pending.closers.length&&
      doc.getText(new v.Range(doc.positionAt(at-1),doc.positionAt(at)))===pending.closers.at(-1)){
    pending.closers.pop();pending.end=at;return;
   }
   reset();
  }),{dispose:reset});
 // A fast Tab can arrive before the quiet period, e.g. **dvec Tab.
 // Fold the immediately adjacent codes into that same versioned insertion.
 return function prepend(editor,state,text,end,change){
  const job=pending;
  if(!job||job.editor!==editor||job.end!==end||job.version!==editor.document.version||
     !state.auto||change.target||change.to!==end)return;
  reset();
  let prefix='';
  const edits=plan(text,editor.document.languageId,state.auto,job.hits,state.frame);
  for(const edit of edits.reverse()){
   if(edit.to>change.from)continue;
   if(edit.to!==change.from)break;
   prefix=edit.value+prefix;
   change.from=edit.from;
  }
  if(!prefix)return;
  change.parts.unshift(prefix);
  const child=change.template;
  if(child)change.template={...child,insert:prefix+child.insert,tabstops:child.tabstops.map(
   t=>({...t,from:t.from+prefix.length,to:t.to+prefix.length}))};
 };
}
module.exports={compile,plan,watch};
