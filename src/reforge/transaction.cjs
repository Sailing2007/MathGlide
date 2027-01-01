'use strict';
// R02–03, R11. A plan is tied to the original editor and selection. Unknown outcomes never authorize a second edit.
const {prepare,rewrite}=require('./core.cjs');
const {parse}=require('./notation.cjs');
const {emptyParts}=require('./fields.cjs');
// While a template insertion is in flight, later Tabs may arrive before
// the reply. Only the live journal can prove where those fields ended.
const openings=new WeakMap();
function confirmChild(editor){
 return openings.get(editor)?.()??false;
}
function stage(v,op,ticket,item,valid=()=>true,library,spacing,nested=false,prepend,wrapper){
 const editor=v.window.activeTextEditor;
 if(!editor||editor.selections.length!==1)return;
 const doc=editor.document,{version,languageId}=doc,text=doc.getText();
 const [anchor,active]=[editor.selection.anchor,editor.selection.active].map(p=>doc.offsetAt(p));
 const plan=(source,end)=>{
  if(op==='tab'&&item)return item(source,end,languageId);
  // A line is still an ordinary math editor. Resolve its local shorthand
  // first. Never take a match that spans the preceding argument boundary.
  const group=!nested&&anchor===end&&(op==='tab'||op==='write')&&library?.modulePlan?.(source,end);
  const basic=wrapper?{...wrapper}:prepare(source,anchor,end,languageId,op,ticket?.editor===editor&&ticket.doc===doc&&ticket.version===version&&ticket.at===end);
  const local=basic&&library?.resolve?library.resolve(basic,source,anchor,end,op):basic;
  if(!group)return local;
  const line=source.lastIndexOf('\n',end-1)+1;
  if(line<=group.from)return group;
  const entry=local??library.expand(source,anchor,end,op);
  if(entry&&entry.from>=line&&entry.from<end&&entry.to===end&&
     (entry.template||entry.parts.includes(null)||entry.parts.join('')!==source.slice(entry.from,end)))return entry;
  return group;
 };
 const change=op==='menu'?rewrite(text,anchor,active,languageId,item):
  (library?.custom?undefined:plan(text,active))??library?.expand(text,anchor,active,op);
 if(!change)return;
 if(library&&anchor===active&&(op==='tab'||op==='write'))prepend?.(editor,library,text,active,change);
 library?.prepareFields?.(change,text,nested&&anchor===active&&active===change.to);
 const {from,to,parts}=change;
 const insert=parts.join(''),after=text.slice(0,from)+insert+text.slice(to);
 const live=()=>v.window.activeTextEditor===editor&&editor.document===doc&&!doc.isClosed&&doc.languageId===languageId;
 // Tab fixes the end of the input. Journal only literal, disjoint
 // continuations. Never infer a split by searching the final document.
 function watchExit(){
  const emptySlash=op==='slash'&&text.slice(from,active)==='/'&&text[active]==='$'&&parts.filter(x=>x===null).length===2;
  if(op!=='tab'&&!emptySlash||anchor!==active||change.target||!v.workspace)return;
  // Carrying outer fields extends the replacement past the actual key.
  const opening=!library?.custom&&active<=to&&(emptySlash||/^(fr|rt)$/.test(text.slice(from,active)))&&
   /^\\(?:frac|sqrt)\{/.test(insert)&&change.snippet?.includes('$1');
  const fixed=!!item?.fixedRight;
  if(!opening&&(active!==to||(!fixed&&(text[to]!=='$'||text[to+1]==='$'))||parts.includes(null)||change.snippet))return;
  // The first field can receive input before insertSnippet resolves.
  // Preserve the outer stops only for an acknowledged, exact insertion
  // followed by contiguous first-field keys. This path never writes.
  const firstStop=opening?from+insert.indexOf('{')+1:undefined;
  let inserted=false,invalid=false,math='',prose='',revision=version,confirmed,cut=0,moves=0;
  const exactOpening=()=>!inserted&&!invalid&&valid()&&live()&&doc.version===revision&&
   editor.selections.length===1&&editor.selection.isEmpty&&
   doc.offsetAt(editor.selection.active)===active+math.length&&
   doc.getText()===text.slice(0,active)+math+text.slice(active);
  const confirm=()=>{
   if(!exactOpening())return false;
   const token=math.slice(cut);
   const greek=/^;;?[A-Za-z]$/.test(token)&&library.auto?.get(token);
   if(!greek&&!/^(?:rt|fr|[a-zA-Z0-9])$/.test(token))return false;
   const current=confirmed??(change.fieldTemplate?emptyParts(change.fieldTemplate):parts);
   const stop=current?.indexOf(null)??-1;
   if(stop<0)return false;
   const value=greek?[greek]:token.length===1?[token]:parse(token);
   if(!value)return false;
   confirmed=[...current.slice(0,stop),...value,...current.slice(stop+1)];
   cut=math.length;
   return true;
  };
  if(opening&&!emptySlash)openings.set(editor,confirm);
  const releaseOpening=()=>{if(openings.get(editor)===confirm)openings.delete(editor);};
  const subs=[
   v.window.onDidChangeActiveTextEditor(()=>{invalid=true;}),
   v.workspace.onDidChangeTextDocument(e=>{
    if(e.document!==doc||!e.contentChanges.length||invalid)return;
    const [d]=e.contentChanges;
    if(opening&&revision===version&&!e.reason&&e.contentChanges.length===1&&
       doc.version===version+1&&d.rangeOffset===from&&d.rangeLength===to-from&&d.text===insert){
     inserted=true;revision++;return;
    }
    if(e.reason||e.contentChanges.length!==1||d.rangeLength||doc.version!==++revision||
       math.length+prose.length+d.text.length>64){invalid=true;return;}
    if(opening){
     const allowed=confirmed&&!confirmed.includes(null)?/^[a-zA-Z0-9+=-]$/:/^[a-zA-Z0-9;]$/;
     if(d.rangeOffset!==(inserted?firstStop:active)+math.length||!allowed.test(d.text)||math.length>=16)invalid=true;
     else math+=d.text;
     return;
    }
    if(!prose&&d.rangeOffset===to+math.length&&/^[+=-][a-zA-Z0-9.+-]*$/.test(math+d.text)){
     math+=d.text;
    }else if(!fixed&&d.rangeOffset===to+math.length+1+prose.length&&
       /^[\p{L}\p{N} .,!?，。！？、：；]+$/u.test(d.text))prose+=d.text;
    else invalid=true;
   })
  ];
  if(v.window.onDidChangeTextEditorSelection){
   let last=active;
   subs.push(v.window.onDidChangeTextEditorSelection(e=>{
    if(e.textEditor!==editor||invalid)return;
    const [sel]=e.selections;
    if(e.selections.length!==1||!sel.isEmpty){invalid=true;return;}
    const pos=doc.offsetAt(sel.active);
    if(pos!==last)moves++;
    // Batched notifications can lag behind several appends. Allow only
    // forward positions within the journal, then verify the final caret.
    if(inserted){
     if(pos<firstStop||pos>firstStop+math.length||pos<last)invalid=true;
     last=pos;return;
    }
    if(pos<last||pos>active+math.length+(opening||fixed?0:1)+prose.length)invalid=true;
    last=pos;
   }));
  }
  if(v.workspace.onDidChangeConfiguration)subs.push(v.workspace.onDidChangeConfiguration(e=>{
   if(e.affectsConfiguration('ultraSnips',doc))invalid=true;
  }));
  const release=spacing?.hold(editor);
  return {
   dispose(){releaseOpening();for(const sub of subs)sub.dispose();release?.();},
   received(){
    if(!inserted||!math||invalid||!valid()||!live()||doc.version!==revision||
       editor.selections.length!==1||!editor.selection.isEmpty||
       doc.offsetAt(editor.selection.active)!==firstStop+math.length||
       doc.getText()!==after.slice(0,firstStop)+math+after.slice(firstStop))return false;
    change.remember?.();
    return true;
   },
   async finish(){
    if(inserted)return 'unknown';
    if(opening){
     // Only after explicit refusal, allow queued keys and their Tabs to
     // arrive before spending the one retry. Time never determines a split.
     for(let n=0;n<8&&!invalid&&valid()&&live();n++){
      const before=revision,prior=cut;
      await new Promise(resolve=>setTimeout(resolve,20));
      if(!math&&n>=1)return 'unknown';
      if(math&&before===revision&&prior===cut&&exactOpening())break;
      if(n===7)return 'unknown';
     }
     releaseOpening();
     if(!math||!exactOpening())return 'unknown';
     const literal=math.slice(cut);
     const retry=confirmed?{from,to:to+math.length,parts:confirmed}:change;
     if(confirmed)library.prepareFields(retry,doc.getText(),false);
     const range=new v.Range(doc.positionAt(from),doc.positionAt(to+math.length));
     const output=retry.parts.join('');
     const first=retry.fieldTemplate?.tabstops[0].from??(confirmed?output.length:output.indexOf('{')+1);
     const snippet=retry.snippet?new v.SnippetString(retry.snippet.replace('$1',()=>literal+'$1')):
      new v.SnippetString().appendText(output+literal).appendTabstop(0);
     const expected=text.slice(0,from)+output.slice(0,first)+literal+output.slice(first)+text.slice(to);
     const next=revision+1;
     try{
      if(await editor.insertSnippet(snippet,range)&&live()&&doc.version===next&&doc.getText()===expected){
       retry.remember?.();
       if(!retry.snippet)library.resetFields?.();
       return 'applied';
      }
     }catch{}
     return 'unknown';
    }
    // Only a rejected edit pays this cost. Keep observing the original
    // boundary through the burst, including the move across the closing $.
    // Never spend the single retry while the document keeps changing.
    for(let n=0;n<6;n++){
     if(invalid||!live()||!valid())return 'unknown';
     const before=revision,prior=moves;
     await new Promise(resolve=>setTimeout(resolve,24));
     // A refusal may arrive before the first queued delta. Give it one
     // more delivery window, still requiring proof of an actual append.
     if(before===revision&&prior===moves&&(math||prose||n>0))break;
     if(n===5)return 'unknown';
    }
    if(invalid||!(math||prose)||!valid()||!live()||doc.version!==revision||editor.selections.length!==1)return 'unknown';
    const pos=doc.offsetAt(editor.selection.active);
    const inside=!prose&&pos===to+math.length;
    const outside=!fixed&&pos===to+math.length+1+prose.length;
    if(doc.offsetAt(editor.selection.anchor)!==pos||!(inside||outside))return 'unknown';
    const current=doc.getText();
    if(current!==text.slice(0,to)+math+(fixed?text.slice(to):'$'+prose+text.slice(to+1)))return 'unknown';
    // Re-evaluate the committed operand at its recorded boundary. Everything
    // to the right stays in VS Code's buffer, including the current caret.
    const fresh=plan(current.slice(0,to)+current.slice(to+math.length),to);
    if(!fresh||fresh.from!==from||fresh.to!==to||fresh.target||fresh.parts.includes(null)||
       fresh.parts.join('')!==insert)return 'unknown';
    const range=new v.Range(doc.positionAt(from),doc.positionAt(to));
    try{
     const at=to+math.length+1;
     const {left,right}=fixed?{}:spacing?.gaps(editor,at,prose)??{};
     const prefix=left===undefined?current.slice(0,from):current.slice(0,left)+' '+current.slice(left,from);
     const suffix=right?current.slice(to,at)+' '+current.slice(at):current.slice(to);
     const accepted=await editor.edit(b=>{
      b.replace(range,insert);
      if(left!==undefined)b.insert(doc.positionAt(left),' ');
      if(right)b.insert(doc.positionAt(at),' ');
     });
     if(accepted&&live()&&doc.version===revision+1&&
        doc.getText()===prefix+insert+suffix)return 'applied';
    }catch{}
    return 'unknown';
   }
  };
 }
 let used=false;
 return async()=>{
  if(used)return 'consumed';
  used=true;
  if(!valid()||!live()||doc.version!==version||doc.getText()!==text||editor.selections.length!==1||
     doc.offsetAt(editor.selection.anchor)!==anchor||doc.offsetAt(editor.selection.active)!==active)return 'stale';
  const range=new v.Range(doc.positionAt(from),doc.positionAt(to));
  const exit=watchExit();
  let ok;
  try{
   if(op==='tab'&&item?.ready){
    // The first edit may still succeed. Only an explicit refusal permits
    // this Tab to replace the captured numerator and denominator.
    const result=await item.ready;
    if(result!=='refused'||!valid()||!live())return 'unknown';
    if(doc.version!==version)return exit?await exit.finish():'stale';
    if(editor.selections.length!==1||doc.offsetAt(editor.selection.anchor)!==anchor||
       doc.offsetAt(editor.selection.active)!==active||doc.getText()!==text)return 'stale';
   }
   try{
    if(change.snippet)ok=await editor.insertSnippet(new v.SnippetString(change.snippet),range,{keepWhitespace:!!change.keepWhitespace,undoStopBefore:true,undoStopAfter:true});
    else if(change.target&&change.target[0]===change.target[1]&&
            change.target[0]>=from&&change.target[0]<=from+insert.length){
     // Submit literal TeX and the exit together. An interior cursor may
     // otherwise stay at its old offset inside the replacement.
     const split=change.target[0]-from;
     const snippet=new v.SnippetString().appendText(insert.slice(0,split))
      .appendTabstop(0).appendText(insert.slice(split));
     ok=await editor.insertSnippet(snippet,range,{keepWhitespace:true,undoStopBefore:true,undoStopAfter:true});
    }else if(!change.target&&(parts.includes(null)||anchor!==active)){
     const snippet=new v.SnippetString();
     for(const part of parts)part===null?snippet.appendTabstop():snippet.appendText(part);
     snippet.appendTabstop(0);
     ok=await editor.insertSnippet(snippet,range);
    }else ok=await editor.edit(b=>b.replace(range,insert));
   }catch{ok=undefined;}
   if(ok===false&&exit)return await exit.finish();
   if(ok===false&&(op==='fr'||op==='slash'))return 'refused';
   if(ok===true&&exit?.received())return 'applied';
  }finally{exit?.dispose();}
  if(!live())return 'unknown';
  const actual=doc.getText();
  if(actual===after&&doc.version===version+1&&ok){
   change.remember?.();
   if(!change.target)return 'applied';
   if(!valid()||editor.selections.length!==1)return 'changed';
   // Never restore the old caret over a more recent user selection.
   const map=n=>n<from?n:n<=to?from+insert.length:n+insert.length-(to-from);
   const a=doc.offsetAt(editor.selection.anchor),b=doc.offsetAt(editor.selection.active);
   const [start,end]=change.target;
   if(a===start&&b===end)return 'applied';
   const mapped=a===map(anchor)&&b===map(active);
   const replaced=Math.min(anchor,active)<=from&&Math.max(anchor,active)>=to&&
    Math.min(a,b)===Math.min(anchor,active)&&Math.max(a,b)===map(Math.max(anchor,active))&&
    (a<b)===(anchor<active);
   // Formatting can preserve the exact pre-edit offset in a wider row.
   const unchangedTable=op==='table'&&a===anchor&&b===active;
   if(!mapped&&!replaced&&!unchangedTable)return 'changed';
   editor.selection=new v.Selection(doc.positionAt(start),doc.positionAt(end));
   return 'applied';
  }
  return actual===text&&doc.version===version?'unchanged':'unknown';
 };
}
module.exports={stage,confirmChild};
