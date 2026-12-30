'use strict';
const calls=require('./calls.cjs');
const functions=new Set('sin cos tan asin acos atan sinh cosh tanh cot sec csc exp ln log det'.split(' '));
const punctuation=/^(?:;{1,2}[A-Za-z]|\*\*|!=|<=|>=|~=|=>|<->|->)$/;

// Only static built-ins. No replacement function runs while typing.
function compile(snippets){
 const map=new Map();
 for(const s of snippets){
  if(!s.options.mode.inMath()||typeof s.replacement==='function')continue;
  const code=s.description.split(' | ')[0];
  if(functions.has(code)||['sr','cb','xx','nabla','vv'].includes(code)){
   const {insert,tabstops}=s.replacement.applyInsert();
   if(!tabstops.length||code==='vv'&&insert.endsWith('{}'))map.set(code,insert);
  }
  if(s.type==='string'&&s.options.automatic&&punctuation.test(s.trigger)&&typeof s.source.replacement==='string')
   map.set(s.trigger,s.source.replacement);
 }
 return map;
}
// Scan only the contiguous keystrokes delivered by the active editor.
// Long arrows win over their suffix. Parentheses stay native VS Code pairs.
function hits(text,start,end){
 const out=[];
 const tokens=/;{1,2}[A-Za-z]|\*\*|!=|<=|>=|~=|=>|<->|->|vv|sr|cb|nabla(?=xx|\*\*)|xx|[a-z]{2,4}(?=\()/g;
 for(const m of text.slice(start,end).matchAll(tokens)){
  const code=m[0];
  out.push({code,to:start+m.index+code.length});
 }
 return out;
}
function plan(text,lang,auto,candidates,frame,prior){
 const edits=[];
 for(const {code,to} of candidates){
  let from=to-code.length;
  if(!auto.has(code)||text.slice(from,to)!==code||text[from-1]==='\\'||
     code[0]===';'&&text[from-1]===';')continue;
  const start=calls.mathAt(text,lang,from,to,to);
  if(start===undefined)continue;
  const head=text.slice(Math.max(start,text.lastIndexOf('\n',from)+1,from-512),to);
  if(/(?:^|[=(\[+,\-\s])(?:fr|rt|sum|int|pm) [^&{}]*$/.test(head)||frame?.(head))continue;
  const prev=edits.at(-1)??prior,before=text.slice(Math.max(start,from-80),from);
  const boundary=prev?.to===from||!/[A-Za-z0-9_\\]$/.test(before);
  let value=auto.get(code);
  if(functions.has(code)){
   if(!boundary||text[to]!=='(')continue;
   value=value.trimEnd();
  }else if(code==='nabla'){
   if(!boundary||!['xx','**'].includes(text.slice(to,to+2)))continue;
  }else if(code==='xx'){
   // Do not reinterpret a bare xx or an identifier containing xx.
   if(!(prev?.to===from&&(prev.value==='\\nabla '||prev.value.startsWith('\\boldsymbol{')))&&
      !/\\(?:nabla\s*|boldsymbol\{[a-zA-Z]\})$/.test(before))continue;
  }else if(code==='vv'){
   if(!/[A-Za-z]$/.test(before)||prev?.to!==from-1&&/[A-Za-z0-9_\\;].$/.test(before))continue;
   value=value.slice(0,-1)+text[--from]+'}';
  }else if(code==='sr'||code==='cb'){
   const greek=prev?.to===from?prev.value:/\\[a-zA-Z]+ $/.exec(before)?.[0];
   if(!/(?:^|[^A-Za-z0-9_\\;^])(?:[a-zA-Z]|[0-9]+)$|[)\]]$/.test(before)&&
      !(greek&&Array.from(auto).some(([name,result])=>name[0]===';'&&result===greek)))continue;
   if(/[A-Za-z0-9^]/.test(text[to]||''))continue;
  }else if(code.startsWith(';')&&/[\s_^]/.test(text[to]||''))value=value.trimEnd();
  if(prev&&from<prev.to)continue;
  edits.push({from,to,value});
 }
 return edits;
}
function watch(v,ctx,load){
 let pending,timer;
 function reset(){clearTimeout(timer);timer=pending=undefined;}
 function editsFor(job,state,text,parsed){
  const list=hits(text,job.start,job.end);
  if(!state.auto||list.length>64)return [];
  const prior=job.prior;
  let edits=plan(text,job.editor.document.languageId,state.auto,list,state.frame,prior);
  if(job.call){
   const {roots,active}=parsed??calls.scan(text,job.start,job.end);
   if(active)return [];
   edits=calls.merge(text,job.editor.document.languageId,roots,edits);
  }
  // A Greek command at a cell boundary reused the following whitespace.
  // If a letter is typed before that space, separate it from the command.
  if(prior&&/^[A-Za-z]/.test(text.slice(job.start,job.end))){
   if(edits[0]?.from===job.start)edits[0].value=' '+edits[0].value;
   else edits.unshift({from:job.start,to:job.start,value:' '});
  }
  // Markdown may have inserted <> in one change. Only remove a matching
  // closer we actually observed, never an existing comparison or tag.
  for(const [i,pair] of job.closers.slice().reverse().entries()){
   if(pair.ch==='>'&&text[job.end+i]==='>'&&edits.some(e=>e.from===pair.at&&text.slice(e.from,e.to)==='<='))
    edits.push({from:job.end+i,to:job.end+i+1,value:''});
  }
  return edits;
 }
 function compact(job,state,text){
  if(!state.auto||!job.compact)return;
  const {compact:from,end:to}=job;
  if(!/[$={]/.test(text[from-1]||'')||calls.mathAt(text,job.editor.document.languageId,from,to,to)===undefined)return;
  const value=require('./notation.cjs').complete(text.slice(from,to));
  if(value)return {from,to,value};
 }
 function withPrefix(job,state,text,whole){
  const edits=whole.from===job.start?[]:editsFor(job,state,text).filter(e=>e.to<=whole.from);
  return [...edits,whole];
 }
 function ready(editor,text,at,state){
  return pending?.editor===editor&&pending.version===editor.document.version&&
   pending.end===at&&!!compact(pending,state,text);
 }
 function flush(next,field=false){
  const job=pending;
  reset();
  if(!job)return;
  const {editor,version,end}=job,doc=editor.document;
  if(editor!==v.window.activeTextEditor||doc.version!==version||editor.selections.length!==1||
     !editor.selection.isEmpty||doc.offsetAt(editor.selection.active)!==end||
     doc.offsetAt(doc.lineAt(doc.lineCount-1).range.end)>250000)return;
  const text=doc.getText(),state=load(doc);
  const parsed=job.call&&state.auto?calls.scan(text,job.start,end):undefined;
  if((parsed?.active||job.compact&&state.auto)&&!next){pending=job;return;}
  const whole=field&&compact(job,state,text);
  if(field&&!whole)return;
  const edits=whole?withPrefix(job,state,text,whole):editsFor(job,state,text,parsed);
  if(!edits.length)return;
  const at=edits.reduce((pos,e)=>e.to<=end?pos+e.value.length-(e.to-e.from):pos,end);
  return editor.edit(b=>{
   for(const e of edits)b.replace(new v.Range(doc.positionAt(e.from),doc.positionAt(e.to)),e.value);
  },{undoStopBefore:true,undoStopAfter:true}).then(ok=>{
   if(!ok||editor!==v.window.activeTextEditor||doc.version!==version+1||editor.selections.length!==1||
      !editor.selection.isEmpty||doc.offsetAt(editor.selection.active)!==at)return false;
   if(next)return next();
   // Keep an unfinished trigger after a committed symbol (e.g. sin(;
   // followed by a pause and then m). Do not replay the completed edits.
   const last=edits.findLast(e=>e.to<=end);
   const prior=last?.to===end&&/^\\[A-Za-z]+$/.test(last.value)?{to:at,value:last.value+' '}:undefined;
   if(last&&(last.to<end||prior)){
    const tail=text.slice(last.to,end);
    pending={editor,version:doc.version,end:at,prior,start:at-tail.length,tail:tail.slice(-10),
     closers:job.closers.filter(pair=>pair.ch!=='>').map(({ch})=>({ch}))};
   }
   return true;
  },()=>false);
 }
 function changed(e){
  const editor=v.window.activeTextEditor,doc=e.document;
  if(editor?.document!==doc||!e.contentChanges.length)return;
  const [change]=e.contentChanges;
  if(e.reason||e.contentChanges.length!==1||editor.selections.length!==1||
     !['markdown','quarto','latex'].includes(doc.languageId))return reset();
  const {rangeOffset:at,text,rangeLength}=change;
  if(pending&&(pending.editor!==editor||pending.end!==at||pending.version+1!==doc.version))reset();
  const pair=['{}','()','[]','<>'].includes(text);
  if(rangeLength===1&&pending?.closers.at(-1)?.ch===text)pending.closers.pop();
  else if(rangeLength&&text.length===1&&!editor.selection.isEmpty&&editor.selection.isEqual(change.range)){
   // A selected placeholder can be replaced by the first key of a code.
   reset();
  }else if(rangeLength||(!pair&&text.length!==1)||/[\r\n]/.test(text))return reset();
  if(!pending){
   if(!pair&&!/^[a-z;*!<>=~-]$/.test(text[0]))return;
   // An outer pair may predate this burst. Only overtype the exact
   // suffix observed here. An existing > never authorizes a deletion.
   const after=doc.positionAt(at+text.length);
   const suffix=doc.lineAt(after.line).text.slice(after.character,after.character+16);
   const closers=Array.from(/^[)\]}]*/.exec(suffix)[0],ch=>({ch})).reverse();
   pending={editor,start:at,tail:'',closers};
  }
  const job=pending;
  job.end=at+1;job.version=doc.version;
  if(job.end-job.start>1024)return reset();
  if(pair)job.closers.push({ch:text[1],at});
  job.tail=(job.tail+text[0]).slice(-10);
  if(!job.compact&&text===' '){
   const match=/(?:^|=)((?:fr|rt|sum|int) )$/.exec(job.tail);
   if(match)job.compact=job.end-match[1].length;
  }
  if(/(?:fr|rt|sum|int)\($/.test(job.tail))job.call=true;
  if(!job.prior&&!timer&&!(job.call&&text===')')&&!/(?:;[a-zA-Z]|\*\*|!=|<=|>=|~=|=>|->|vv|sr|cb|xx|[a-z]{2}\()$/.test(job.tail))return;
  clearTimeout(timer);
  timer=setTimeout(()=>flush(),110);
 }
 ctx.subscriptions.push(v.workspace.onDidChangeTextDocument(changed),
  v.window.onDidChangeActiveTextEditor(reset),v.workspace.onDidChangeConfiguration(e=>{
   if(e.affectsConfiguration('ultraSnips'))reset();
  }),
  v.window.onDidChangeTextEditorSelection(e=>{
   if(pending?.editor!==e.textEditor)return;
   if(e.selections.length!==1||!e.selections[0].isEmpty)return reset();
   const doc=e.textEditor.document,at=doc.offsetAt(e.selections[0].active);
   if(at===pending.end)return;
   if(at===pending.end+1){
    const closer=doc.getText(new v.Range(doc.positionAt(at-1),doc.positionAt(at)));
    // The inline exit handler consumes the same immutable burst.
    if(closer==='$'&&(timer||pending.compact))return;
    if(/^[)\]}]$/.test(closer)||pending.closers.at(-1)?.ch===closer){
     if(pending.closers.at(-1)?.ch===closer)pending.closers.pop();
     pending.end=at;
     if(pending.call&&closer===')'){
      clearTimeout(timer);
      timer=setTimeout(()=>flush(),110);
     }
     return;
    }
   }
   reset();
  }),{dispose:reset});
 // A following template can commit before the idle timer. Include pending
 // symbols and the unchanged intervening source in the same insertion.
 function prepend(editor,state,text,end,change){
  const job=pending;
  if(!job||job.editor!==editor||job.end!==end||job.version!==editor.document.version||
     !state.auto||change.target||change.to!==end)return;
  reset();
  let prefix='';
  const edits=editsFor(job,state,text);
  for(const edit of edits.reverse()){
   if(edit.to>change.from)continue;
   prefix=edit.value+text.slice(edit.to,change.from)+prefix;
   change.from=edit.from;
  }
  if(!prefix)return;
  change.parts.unshift(prefix);
  const child=change.template;
  if(child)change.template={...child,insert:prefix+child.insert,tabstops:child.tabstops.map(
   t=>({...t,from:t.from+prefix.length,to:t.to+prefix.length}))};
 }
 // Transfer a pending expansion to the verified inline exit transaction.
 function take(editor,text,bounds){
  const job=pending;
  if(!timer&&!job?.compact||job?.editor!==editor||job.version!==editor.document.version||
     job.end!==bounds.inner_end||text[job.end]!=='$')return [];
  reset();
  const state=load(editor.document);
  const whole=compact(job,state,text);
  if(whole)return withPrefix(job,state,text,whole);
  return editsFor(job,state,text).filter(e=>e.from>=bounds.inner_start&&e.to<=job.end);
 }
 return {prepend,flush,take,ready,waiting:editor=>pending?.editor===editor&&!!timer};
}
module.exports={compile,plan,hits,watch};
