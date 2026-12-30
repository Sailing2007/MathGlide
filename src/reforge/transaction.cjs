'use strict';
// R02–03, R11. A plan is tied to the original editor and selection. Unknown outcomes never authorize a second edit.
const {prepare,rewrite}=require('./core.cjs');
function stage(v,op,ticket,item,valid=()=>true,library,spacing,nested=false,prepend,wrapper){
 const editor=v.window.activeTextEditor;
 if(!editor||editor.selections.length!==1)return;
 const doc=editor.document,{version,languageId}=doc,text=doc.getText();
 const [anchor,active]=[editor.selection.anchor,editor.selection.active].map(p=>doc.offsetAt(p));
 const plan=(source,end)=>{
  if(op==='tab'&&item)return item(source,end,languageId);
  const basic=wrapper?{...wrapper}:prepare(source,anchor,end,languageId,op,ticket?.editor===editor&&ticket.doc===doc&&ticket.version===version&&ticket.at===end);
  return basic&&library?.resolve?library.resolve(basic,source,anchor,end,op):basic;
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
  if(!opening&&(active!==to||text[to]!=='$'||text[to+1]==='$'||parts.includes(null)||change.snippet))return;
  // The first field can receive input before insertSnippet resolves.
  // Preserve the outer stops only for an acknowledged, exact insertion
  // followed by contiguous first-field keys. This path never writes.
  const firstStop=opening?from+insert.indexOf('{')+1:undefined;
  let inserted=false,invalid=false,math='',prose='',revision=version;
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
     if(d.rangeOffset!==(inserted?firstStop:active)+math.length||!/^[a-zA-Z0-9]$/.test(d.text)||math.length>=8)invalid=true;
     else math+=d.text;
     return;
    }
    if(!prose&&d.rangeOffset===to+math.length&&/^[+=-][a-zA-Z0-9.+-]*$/.test(math+d.text)){
     math+=d.text;
    }else if(d.rangeOffset===to+math.length+1+prose.length&&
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
    // Batched notifications can lag behind several appends. Allow only
    // forward positions within the journal, then verify the final caret.
    if(inserted){
     if(pos<firstStop||pos>firstStop+math.length||pos<last)invalid=true;
     last=pos;return;
    }
    if(pos<last||pos>active+math.length+(opening?0:1)+prose.length)invalid=true;
    last=pos;
   }));
  }
  if(v.workspace.onDidChangeConfiguration)subs.push(v.workspace.onDidChangeConfiguration(e=>{
   if(e.affectsConfiguration('ultraSnips',doc))invalid=true;
  }));
  const release=spacing?.hold(editor);
  return {
   dispose(){for(const sub of subs)sub.dispose();release?.();},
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
     // One refused empty template. Only observed literal keys may move
     // before its first stop. No search, inferred split or selection edit.
     // Refusal, document change and caret updates cross independently.
     // Stop waiting as soon as the first verified append is visible.
     for(let n=0;n<6&&!invalid&&valid()&&live();n++){
      if(math&&doc.offsetAt(editor.selection.active)===active+math.length)break;
      await new Promise(resolve=>setTimeout(resolve,4));
     }
     if(!math||invalid||!valid()||!live()||doc.version!==revision||editor.selections.length!==1||
        !editor.selection.isEmpty||doc.offsetAt(editor.selection.active)!==active+math.length||
        doc.getText()!==text.slice(0,active)+math+text.slice(active))return 'unknown';
     const range=new v.Range(doc.positionAt(from),doc.positionAt(to+math.length));
     const snippet=new v.SnippetString(change.snippet.replace('$1',()=>math+'$1'));
     const first=from+insert.indexOf('{')+1;
     const expected=after.slice(0,first)+math+after.slice(first);
     const next=revision+1;
     try{
      if(await editor.insertSnippet(snippet,range)&&live()&&doc.version===next&&doc.getText()===expected){
       change.remember?.();
       return 'applied';
      }
     }catch{}
     return 'unknown';
    }
    // Only a rejected edit pays this cost. Keep observing the original
    // boundary through the burst, including the move across the closing $.
    // Never spend the single retry while the document keeps changing.
    for(let n=0;n<4;n++){
     if(invalid||!live()||!valid())return 'unknown';
     const before=revision;
     await new Promise(resolve=>setTimeout(resolve,24));
     // A refusal may arrive before the first queued delta. Give it one
     // more delivery window, still requiring proof of an actual append.
     if(before===revision&&(math||prose||n>0))break;
     if(n===3)return 'unknown';
    }
    if(invalid||!(math||prose)||!valid()||!live()||doc.version!==revision||editor.selections.length!==1)return 'unknown';
    const pos=doc.offsetAt(editor.selection.active);
    if(doc.offsetAt(editor.selection.anchor)!==pos||
       !(pos===to+math.length+1+prose.length||(!prose&&pos===to+math.length)))return 'unknown';
    const current=doc.getText();
    if(current!==text.slice(0,to)+math+'$'+prose+text.slice(to+1))return 'unknown';
    // Re-evaluate the committed operand at its recorded boundary. Everything
    // to the right stays in VS Code's buffer, including the current caret.
    const fresh=plan(current.slice(0,to)+current.slice(to+math.length),to);
    if(!fresh||fresh.from!==from||fresh.to!==to||fresh.target||fresh.parts.includes(null)||
       fresh.parts.join('')!==insert)return 'unknown';
    const range=new v.Range(doc.positionAt(from),doc.positionAt(to));
    try{
     const at=to+math.length+1;
     const {left,right}=spacing?.gaps(editor,at,prose)??{};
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
    else if(!change.target&&(parts.includes(null)||anchor!==active)){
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
   if(!mapped&&!replaced)return 'changed';
   editor.selection=new v.Selection(doc.positionAt(start),doc.positionAt(end));
   return 'applied';
  }
  return actual===text&&doc.version===version?'unchanged':'unknown';
 };
}
module.exports={stage};
