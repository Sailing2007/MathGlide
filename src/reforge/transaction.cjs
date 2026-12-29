'use strict';
// R02–03, R11. A plan is tied to the original editor and selection. Unknown outcomes never authorize a second edit.
const {prepare,rewrite}=require('./core.cjs');
function stage(v,op,ticket,item,valid=()=>true,library){
 const editor=v.window.activeTextEditor;
 if(!editor||editor.selections.length!==1)return;
 const doc=editor.document,{version,languageId}=doc,text=doc.getText();
 const [anchor,active]=[editor.selection.anchor,editor.selection.active].map(p=>doc.offsetAt(p));
 const plan=(source,end)=>op==='tab'&&item?item(source,end,languageId):
  prepare(source,anchor,end,languageId,op,ticket?.editor===editor&&ticket.doc===doc&&ticket.version===version&&ticket.at===end);
 const change=op==='menu'?rewrite(text,anchor,active,languageId,item):
  (library?.custom?undefined:plan(text,active))??library?.expand(text,anchor,active,op);
 if(!change)return;
 const {from,to,parts}=change;
 const insert=parts.join(''),after=text.slice(0,from)+insert+text.slice(to);
 const live=()=>v.window.activeTextEditor===editor&&editor.document===doc&&!doc.isClosed&&doc.languageId===languageId;
 // Tab fixes the end of the input. Journal only literal, disjoint
 // continuations. Never infer a split by searching the final document.
 function watchExit(){
  if(op!=='tab'||anchor!==active||active!==to||parts.includes(null)||change.target||change.snippet||
     text[to]!=='$'||text[to+1]==='$'||!v.workspace)return;
  let invalid=false,math='',prose='',revision=version;
  const subs=[
   v.window.onDidChangeActiveTextEditor(()=>{invalid=true;}),
   v.workspace.onDidChangeTextDocument(e=>{
    if(e.document!==doc||!e.contentChanges.length||invalid)return;
    const [d]=e.contentChanges;
    if(e.reason||e.contentChanges.length!==1||d.rangeLength||doc.version!==++revision||
       math.length+prose.length+d.text.length>64){invalid=true;return;}
    if(!prose&&d.rangeOffset===to+math.length&&/^[+=-][a-zA-Z0-9.+-]*$/.test(math+d.text)){
     math+=d.text;
    }else if(d.rangeOffset===to+math.length+1+prose.length&&
       /^[\p{L}\p{N} .,!?，。！？、：；]+$/u.test(d.text))prose+=d.text;
    else invalid=true;
   })
  ];
  return {
   dispose(){for(const sub of subs)sub.dispose();},
   async finish(){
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
     const accepted=await editor.edit(b=>b.replace(range,insert));
     if(accepted&&live()&&doc.version===revision+1&&
        doc.getText()===current.slice(0,from)+insert+current.slice(to))return 'applied';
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
  let exit=watchExit();
  if(op==='tab'&&item?.ready){
   // The first edit may still succeed. Only an explicit refusal permits
   // this Tab to replace the captured numerator and denominator.
   let result;
   try{result=await item.ready;}finally{exit?.dispose();}
   if(result!=='refused'||!valid()||!live())return 'unknown';
   if(doc.version!==version)return exit?exit.finish():'stale';
   if(editor.selections.length!==1||doc.offsetAt(editor.selection.anchor)!==anchor||
      doc.offsetAt(editor.selection.active)!==active||doc.getText()!==text)return 'stale';
   exit=watchExit();
  }
  let ok;
  try{
   if(change.snippet)ok=await editor.insertSnippet(new v.SnippetString(change.snippet),range);
   else if(!change.target&&(parts.includes(null)||anchor!==active)){
    const snippet=new v.SnippetString();
    for(const part of parts)part===null?snippet.appendTabstop():snippet.appendText(part);
    snippet.appendTabstop(0);
    ok=await editor.insertSnippet(snippet,range);
   }else ok=await editor.edit(b=>b.replace(range,insert));
  }catch{ok=undefined;}finally{exit?.dispose();}
  if(ok===false&&(op==='fr'||op==='slash'))return 'refused';
  if(ok===false&&exit)return exit.finish();
  if(!live())return 'unknown';
  const actual=doc.getText();
  if(actual===after&&doc.version===version+1&&ok){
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
