'use strict';
const postfix=require('./postfix.cjs');
const calls=require('./calls.cjs');
const greek=require('./greek.cjs');
const functions=new Set('sin cos tan asin acos atan sinh cosh tanh cot sec csc exp ln log det'.split(' '));
const accents=new Set(Object.keys(postfix.accentsByCode));
const punctuation=/^(?:;{1,2}[A-Za-z]|\*\*|!=|<=|>=|~=|=>|<->|->)$/;

const tokens=new RegExp(String.raw`[A-Za-z]\d+|;{1,2}[A-Za-z]|\*\*|!=|<=|>=|~=|=>|<->|->|${Array.from(accents).join('|')}|sr|cb|invs|nabla(?=xx|\*\*|\()|xx|(?:${Array.from(functions).join('|')})(?=[( ])`,'g');

// Only static built-ins. No replacement function runs while typing.
function compile(snippets){
 const map=new Map();
 for(const s of snippets){
  if(!s.options.mode.inMath()||typeof s.replacement==='function')continue;
  const code=s.description.split(' | ')[0];
  if(functions.has(code)||accents.has(code)||['sr','cb','invs','xx','nabla'].includes(code)){
   const {insert,tabstops}=s.replacement.applyInsert();
   if(!tabstops.length||accents.has(code)&&insert.endsWith('{}'))map.set(code,insert);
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
 for(const m of text.slice(start,end).matchAll(tokens)){
  const code=m[0];
  out.push({code,to:start+m.index+code.length});
 }
 return out;
}
// A raw xx needs evidence on both sides. Never infer multiplication
// from a lowercase word prefix (e.g. exxon), even across a pause.
function cross(before,right,prev,auto){
 const greekRight=right.startsWith(';')&&auto.has(right.slice(0,right[1]===';'?3:2));
 if(!greekRight&&!/^(?:[A-Z](?:vv)?(?:\d+)?(?![A-Za-z])|\()/.test(right))return false;
 const left=prev?.value??before;
 const command=/\\([A-Za-z]+)(?:_\{\d+\}| )?$/.exec(left);
 return !!(command&&greek.names.has(command[1]))||
  /(?:^|[^A-Za-z0-9_\\;^])[a-zA-Z](?:_\{\d+\})?$/.test(left)||/[)\]]$/.test(left);
}
function plan(text,lang,auto,candidates,frame,prior,end=candidates.at(-1)?.to){
 const edits=[];
 for(let {code,to} of candidates){
  let from=to-code.length;
  const index=/^[A-Za-z]\d+$/.test(code);
  if(!index&&!auto.has(code)||text.slice(from,to)!==code||text[from-1]==='\\'||
     code[0]===';'&&text[from-1]===';')continue;
  const start=calls.mathAt(text,lang,from,to,to);
  if(start===undefined)continue;
  const head=text.slice(Math.max(start,text.lastIndexOf('\n',from)+1,from-512),to);
  const filling=/(?:^|[=(\[+,\-\s])(?:fr|rt|sum|int|pm) [^&{}]*$/.test(head)||frame?.(head);
  // Reopening a parenthesized argument loses the live compact job.
  // Keep the new Greek symbol visible without adding a field separator.
  if(filling&&(!code.startsWith(';')||!/[([][^)\]&]*$/.test(head)))continue;
  const prev=edits.at(-1)??prior,before=text.slice(Math.max(start,from-80),from);
  const boundary=prev?.to===from||!/[A-Za-z0-9_\\]$/.test(before);
  let value=auto.get(code);
  if(index){
   if(!boundary||before.endsWith('.')&&code.startsWith('u')||/[;^]$/.test(before)||code.length>17)continue;
   value=code[0]+'_{'+code.slice(1)+'}';
  }else if(code.startsWith(';')){
   const digits=/^j?([0-9]+)/.exec(text.slice(to,to+64));
   if(digits){
    value=value.trimEnd()+'_{'+digits[1]+'}';
    to+=digits[0].length;
   }else if(filling)value=value.trimEnd()+'{}';
   else if(/[\s_^]/.test(text[to]||''))value=value.trimEnd();
  }else if(functions.has(code)){
   if(!boundary||text[to]!=='('&&!(text[to]===' '&&/^(?:a?(?:sin|cos|tan)h?|cot|sec|csc)$/.test(code)))continue;
   value=value.trimEnd();
  }else if(code==='nabla'){
   if(!boundary||text[to]!=='('&&!['xx','**'].includes(text.slice(to,to+2)))continue;
  }else if(code==='xx'){
   // Do not reinterpret a bare xx or an identifier containing xx.
   if(!(prev?.to===from&&(prev.value==='\\nabla '||prev.value.startsWith('\\boldsymbol{')))&&
      !/\\(?:nabla\s*|boldsymbol\{[a-zA-Z]\})$/.test(before)&&
      !cross(before,text.slice(to,end),prev?.to===from?prev:undefined,auto))continue;
  }else if(accents.has(code)){
   if(code==='dot'&&prev?.to!==from&&postfix.reservedDot(before))continue;
   if(/[A-Za-z]/.test(text[to]||'')&&!/^(?:xx|sr|cb|invs)/.test(text.slice(to)))continue;
   const digits=/^\d{1,16}(?!\d)/.exec(text.slice(to,to+17))?.[0];
   const sub=digits?'_{'+digits+'}':'';
   if(digits)to+=digits.length;
   // Keep the accent and its Greek base in one undo step when possible.
   if(prev?.to===from&&prev===edits.at(-1)&&greek.names.has(prev.value.trim().slice(1))&&prev.value.startsWith('\\')){
    prev.value=value.slice(0,-1)+prev.value.trim()+'}'+sub;
    prev.to=to;
    continue;
   }
   if(!/[A-Za-z]$/.test(before)||prev?.to!==from-1&&/[A-Za-z0-9_\\;].$/.test(before))continue;
   value=value.slice(0,-1)+text[--from]+'}'+sub;
  }else if(code==='sr'||code==='cb'||code==='invs'){
   if(/[A-Za-z0-9^]/.test(text[to]||''))continue;
   if(prev?.to===from&&prev===edits.at(-1)){
    const base=prev.value.trimEnd();
    if(postfix.accents.test(base)||/^\\[A-Za-z]+$/.test(base)&&greek.names.has(base.slice(1))||
       /_\{\d+\}$/.test(base)){
     prev.value+=value;
     prev.to=to;
     continue;
    }
   }
   const command=/\\([a-zA-Z]+) $/.exec(before);
   // At a cell boundary a committed Greek symbol may have borrowed
   // the following space. Its recorded endpoint still owns this power.
   const greekBase=command&&greek.names.has(command[1])||
    prior?.to===from&&greek.names.has(prior.value.trim().slice(1));
   if(!greekBase&&!/(?:^|[^A-Za-z0-9_\\;^])(?:[a-zA-Z]|[0-9]+)$|[)\]]$/.test(before)){
    if(!/(?:\}|_[A-Za-z0-9])$/.test(before))continue;
    const a=postfix.operand(text,from,lang,end);
    if(!a||a.scripts.some(x=>x.role==='^')||text[from-1]==="'")continue;
   }
  }
  if(prev&&from<prev.to)continue;
  edits.push({from,to,value});
 }
 return edits;
}
// Read the operand *after* pending symbols. Keep earlier terms outside
// the fraction, even when both sides of a plus sign are still shorthand.
function fraction(text,end,lang,op,edits){
 if(!edits.length||edits.some(e=>e.to>end))return;
 let source=text,at=end;
 for(const {from,to,value} of edits.slice().reverse()){
  const insert=to===end?value.trimEnd():value;
  source=source.slice(0,from)+insert+source.slice(to);
  at+=insert.length-(to-from);
 }
 const wrapped=require('./core.cjs').prepare(source,at,at,lang,op);
 if(!wrapped||wrapped.to!==at||wrapped.parts[0]!=='\\frac{'||!wrapped.parts[1])return;
 const from=Math.min(edits[0].from,wrapped.from);
 const prefix=source.slice(from,wrapped.from);
 return {from,to:end,parts:[prefix+wrapped.parts[0],...wrapped.parts.slice(1)]};
}
function watch(v,ctx,load,held){
 let pending,timer,delivery;
 function reset(){clearTimeout(timer);clearTimeout(delivery);delivery=timer=pending=undefined;}
 function editsFor(job,state,text,parsed){
  const list=hits(text,job.start,job.end);
  if(!state.auto||list.length>64)return [];
  const prior=job.prior;
  const above=text.startsWith('.u',job.start)&&require('./copies.cjs').above(text,job.start,job.end,job.editor.document.languageId);
  let edits=plan(text,job.editor.document.languageId,state.auto,list,state.frame,prior,job.end);
  if(above)edits=[above,...edits.filter(e=>e.from>=above.to)];
  if(job.call){
   const {roots,active}=parsed??calls.scan(text,job.start,job.end);
   if(active)return [];
   // Resolve postfix operations on individual arguments before their
   // enclosing call becomes a single replacement.
   for(const root of roots){
    if(!root.invalid)edits=postfix.apply(text,job.editor.document.languageId,root.from,root.to,edits,state.frame);
   }
   edits=calls.merge(text,job.editor.document.languageId,roots,edits,job.end);
  }
  // Only extend a script this watcher just produced at this caret.
  // A pre-existing _{0} followed by 1 is a separate editing decision.
  if(job.script?.base){
   const suffix=text.slice(job.start,job.end);
   const code=Array.from(accents).find(name=>suffix.startsWith(name));
   const base=/\\[A-Za-z]+ ?$/.exec(text.slice(Math.max(0,job.start-32),job.start))?.[0];
   if(code&&state.auto.has(code)&&base&&greek.names.has(base.trim().slice(1))){
    const rest=/^(\d{1,16})?(sr|cb|invs)?(?![A-Za-z0-9])/.exec(suffix.slice(code.length));
    if(rest){
     const to=job.start+code.length+rest[0].length;
     const value=state.auto.get(code).slice(0,-1)+base.trim()+'}'+
      (rest[1]?'_{'+rest[1]+'}':'')+(state.auto.get(rest[2])||'');
     edits=edits.filter(e=>e.from>=to);
     edits.unshift({from:job.start-base.length,to,value});
    }
   }
  }
  if(job.script){
   const digits=(job.script.base?/^j?(\d+)/:/^(\d+)/).exec(text.slice(job.start,job.end));
   if(digits&&digits[1].length<=16){
    const from=job.start-job.script.drop,to=job.start+digits[0].length;
    edits=edits.filter(e=>e.from>=to);
    edits.unshift({from,to,value:(job.script.base?'_{':'')+digits[1]+'}'});
   }
  }
  edits=postfix.apply(text,job.editor.document.languageId,job.start,job.end,edits,state.frame);
  // A Greek command at a cell boundary reused the following whitespace.
  // If a letter is typed before that space, separate it from the command.
  if(prior&&!(edits[0]?.from<job.start)&&!/^j\d/.test(text.slice(job.start,job.end))&&/^[A-Za-z]/.test(text.slice(job.start,job.end))){
   if(edits[0]?.from===job.start)edits[0].value=' '+edits[0].value;
   else edits.unshift({from:job.start,to:job.start,value:' '});
  }
  return edits;
 }
 function angles(job,text){
  const edits=[];
  // Markdown may have inserted <> in one change. Only remove a matching
  // closer we actually observed, never an existing comparison or tag.
  for(const [i,pair] of job.closers.slice().reverse().entries()){
   if(pair.ch==='>'&&text[pair.at]==='<'&&text[job.end+i]==='>'&&
      calls.mathAt(text,job.editor.document.languageId,pair.at,job.end+i+1,pair.at)!==undefined)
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
 function flush(next,field=false,nested=false){
  const job=pending;
  if(job?.submitting||held?.())return;
  reset();
  if(!job)return;
  const {editor,version,end}=job,doc=editor.document;
  if(editor!==v.window.activeTextEditor||doc.version!==version||editor.selections.length!==1||
     !editor.selection.isEmpty||doc.offsetAt(editor.selection.active)!==end||
     doc.offsetAt(doc.lineAt(doc.lineCount-1).range.end)>250000)return;
  const text=doc.getText(),state=load(doc);
  if(!next&&state.autoEntry&&!/[A-Za-z0-9_]/.test(text[end]||'')&&/(?:mk|dm)$/.test(job.tail)&&
     require('./library.cjs').proseTrigger(text,end)&&
     require('./context.cjs').scanContext(text,end,{language:doc.languageId==='latex'?'latex':'markdown'}).kind==='text'){
   const entry=state.expand(text,end,end,'write');
   if(entry&&entry.to===end&&/^[ \t]*(?:mk|dm)$/.test(text.slice(entry.from,end))){
    const commit=require('./transaction.cjs').stage(v,'write',undefined,undefined,()=>load(doc)===state,state);
    return commit?.();
   }
  }
  const parsed=job.call&&state.auto?calls.scan(text,job.start,end):undefined;
  // Resolve an observed Markdown pair before a line break can move
  // its closer into another argument. Keep the uncommitted call intact.
  const remove=state.auto?angles(job,text):[];
  if(parsed?.active&&!next&&!remove.length){pending=job;return;}
  // An empty TeX group separates a live Greek control word from the
  // next letter without using an argument-separating space.
  const partial=(job.compact||parsed?.active)&&state.auto&&!next;
  const greekEdits=[];
  if(partial&&!parsed?.active){
   const input=text.slice(job.compact,end);
   if(input.length<=512&&!/[&%$#]/.test(input)&&
      calls.mathAt(text,doc.languageId,job.compact,end,end)!==undefined){
    for(const {code,to} of hits(text,job.compact,end)){
     if(!code.startsWith(';')||!state.auto.has(code)||text[to-code.length-1]===';')continue;
     if(text[to-code.length-1]==='\\'||calls.mathAt(text,doc.languageId,to-code.length,to,to)===undefined)continue;
     greekEdits.push({from:to-code.length,to,value:state.auto.get(code).trimEnd()+'{}'});
    }
   }
   if(!greekEdits.length&&!remove.length){pending=job;return;}
  }
  const whole=field&&compact(job,state,text);
  if(field&&!whole)return;
  const edits=partial?greekEdits:whole?withPrefix(job,state,text,whole):editsFor(job,state,text,parsed);
  edits.push(...remove);
  if(!edits.length){
   const tail=text.slice(job.start,end);
   if(!next&&/(?:\.{1,2}[a-z]{0,3}|xx;?)$/.test(tail))pending=job;
   if(job.script?.base&&(tail==='j'||Array.from(accents).some(name=>name.startsWith(tail))))pending=job;
   return;
  }
  const final=nested&&state.finishField?.(text,end,edits);
  if(final){
   const range=new v.Range(doc.positionAt(final.from),doc.positionAt(final.to));
   const snippet=new v.SnippetString().appendText(final.value);
   if(final.afterStop)snippet.appendTabstop(1).appendText(final.afterStop);
   snippet.appendTabstop(0);
   return editor.insertSnippet(snippet,range,{keepWhitespace:true}).then(ok=>{
    if(ok&&!final.afterStop&&doc.version===version+1)state.resetFields();
    return ok;
   },()=>false);
  }
  const at=edits.reduce((pos,e)=>e.to<=end?pos+e.value.length-(e.to-e.from):pos,end);
  // Keep observing single-character appends while an idle edit is
  // crossing the extension-host boundary. Only a definite refusal may
  // re-arm this exact burst, at most once. Our own replacement clears it.
  const observed=!next&&!job.retry&&!job.call&&!job.compact?
   { ...job,submitting:true,retry:true }:undefined;
  if(observed)pending=observed;
  return editor.edit(b=>{
   for(const e of edits)b.replace(new v.Range(doc.positionAt(e.from),doc.positionAt(e.to)),e.value);
  },{undoStopBefore:true,undoStopAfter:true}).then(ok=>{
   if(observed&&pending===observed){
    reset();
    if(ok===false&&editor===v.window.activeTextEditor&&
       observed.version===doc.version&&observed.end-end===doc.version-version){
     pending=observed;
     // A refusal can precede delivery of the competing edit. Without
     // an observed append there is no retry or transfer to another key.
     if(observed.end===end)delivery=setTimeout(reset,64);
     else{
      observed.submitting=false;
      timer=setTimeout(()=>flush(),110);
     }
    }
   }
   if(!ok||editor!==v.window.activeTextEditor||doc.version!==version+1||editor.selections.length!==1||
      !editor.selection.isEmpty||doc.offsetAt(editor.selection.active)!==at)return false;
   if(next)return next();
   // Removing just the Markdown closer must not interrupt a slow <=.
   if(edits.every(e=>e.from>=end&&e.value==='')){
    pending={...job,version:doc.version,closers:job.closers.filter(pair=>pair.ch!=='>')};
    return true;
   }
   if(partial){
    pending={...job,version:doc.version,end:at,tail:doc.getText().slice(Math.max(job.start,at-10),at)};
    return true;
   }
   // Keep an unfinished trigger after a committed symbol (e.g. sin(;
   // followed by a pause and then m). Do not replay the completed edits.
   const last=edits.findLast(e=>e.to<=end);
   const prior=last?.to===end&&/^\\[A-Za-z]+$/.test(last.value)?{to:at,value:last.value+' '}:undefined;
   const script=last?.to!==end?undefined:
    (postfix.accents.test(last.value)||/^\\[A-Za-z]+ ?$/.test(last.value)&&greek.names.has(last.value.trim().slice(1)))?{base:true,drop:last.value.endsWith(' ')?1:0}:
    /(?:_\{|\d)\d*\}$/.test(last.value)&&!last.value.includes('^')?{base:false,drop:1}:undefined;
   if(last&&(last.to<end||prior||script)){
    const tail=text.slice(last.to,end);
    pending={editor,version:doc.version,end:at,prior,script,start:at-tail.length,tail:tail.slice(-10),
     closers:job.closers.filter(pair=>pair.ch!=='>').map(({ch})=>({ch}))};
   }
   return true;
  },()=>{if(observed&&pending===observed)reset();return false;});
 }
 function changed(e){
  const editor=v.window.activeTextEditor,doc=e.document;
  if(editor?.document!==doc||!e.contentChanges.length)return;
  const [change]=e.contentChanges;
  if(e.reason||e.contentChanges.length!==1||editor.selections.length!==1||
     !['markdown','quarto','latex'].includes(doc.languageId))return reset();
  const {rangeOffset:at,text,rangeLength}=change;
  if(pending&&(pending.editor!==editor||pending.end!==at||pending.version+1!==doc.version))reset();
  if(pending?.submitting&&(rangeLength||!/^[a-zA-Z0-9+.;=-]$/.test(text)))reset();
  const pair=['{}','()','[]','<>'].includes(text);
  if(rangeLength===1&&pending?.closers.at(-1)?.ch===text)pending.closers.pop();
  else if(rangeLength&&text.length===1&&!editor.selection.isEmpty&&editor.selection.isEqual(change.range)){
   // A selected placeholder can be replaced by the first key of a code.
   reset();
  }else if(rangeLength||(!pair&&text.length!==1)||/[\r\n]/.test(text))return reset();
  // When the user types &= and the next code without pausing, the
  // relation is already part of the cell prefix, not the abbreviation.
  if(pending&&text==='.'&&/^=[ \t]*$/.test(pending.tail))reset();
  if(!pending){
   if(!pair&&!/^[.a-zA-Z;*!<>=~-]$/.test(text[0]))return;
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
  if(/(?:fr|rt|sq|sum|int|\.u[ndc])\($/.test(job.tail))job.call=true;
  if(delivery){
   clearTimeout(delivery);delivery=undefined;
   job.submitting=false;
  }
  if(job.submitting)return;
  if(!(/(?:mk|dm)$/.test(job.tail)&&load(doc).autoEntry)&&text!=='<>'&&!postfix.ending.test(job.tail)&&!job.retry&&!job.prior&&!job.script&&!timer&&!Array.from(accents).some(code=>job.tail.endsWith(code))&&
     !(job.call&&text===')')&&!/(?:[A-Za-z]\d|;[a-zA-Z]|\*\*|!=|<=|>=|~=|=>|->|sr|cb|invs|xx[A-Z(]?|[a-z]{2}[( ])$/.test(job.tail))return;
  clearTimeout(timer);
  timer=setTimeout(()=>flush(),job.closers.some(c=>c.ch==='>')?8:110);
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
   // During a batched commit VS Code can deliver each unlabelled caret
   // one character behind its edit. Keep only the observed angle pair.
   // flush still requires the exact final caret, editor and version.
   if(e.kind===undefined&&at===pending.end-1&&pending.version===doc.version&&
      pending.closers.some(c=>c.ch==='>'))return;
   if(pending.submitting)return reset();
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
  if(!job||job.submitting||job.editor!==editor||job.end!==end||job.version!==editor.document.version||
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
 // Freeze the original operand for the refusal path. A trailing space
 // belongs to us only when this watcher just inserted the Greek command.
 function wrap(editor,state,op){
  const job=pending,doc=editor.document;
  if(!state.auto||job?.submitting||job?.editor!==editor||job.version!==doc.version||job.compact||
     job.end!==doc.offsetAt(editor.selection.active))return;
  const text=doc.getText(),edits=editsFor(job,state,text);
  if(!edits.length&&job.script?.base&&job.start===job.end&&job.script.drop)
   edits.push({from:job.end-1,to:job.end,value:''});
  return fraction(text,job.end,doc.languageId,op,edits);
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
 function cellPending(editor,text,at){
  const job=pending;
  return job?.editor===editor&&job.version===editor.document.version&&job.end===at&&
   (job.call||/^\.u[p0-9xyz](?![A-Za-z0-9])/.test(text.slice(job.start,at)));
 }
 // A call may pause inside its arguments. Keep native-field Tab
 // available while waiting for the closing key, even without a timer.
 return {wrap,prepend,flush,take,ready,cellPending,
  waiting:editor=>pending?.editor===editor&&!!(timer||pending.call)};
}
module.exports={compile,plan,hits,watch,fraction,accents};
