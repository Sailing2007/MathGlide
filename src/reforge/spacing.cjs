'use strict';
const {scanContext}=require('./context.cjs');
const han=/^\p{Script=Han}/u;

// One candidate at the active caret. Typing inside a formula authorizes
// its left gap. Crossing the closing delimiter arms the right one.
function create(v,ctx){
 let inside,pending,change,timer;
 const busy=new Set();
 function reset(){
  clearTimeout(timer);
  inside=pending=change=undefined;
 }
 function track(editor,at,bounds,text){
  if(!text||!['markdown','quarto'].includes(editor.document.languageId))return reset();
  const doc=editor.document,version=doc.version;
  if(pending){
   // Content notifications can precede several intermediate caret updates.
   const p=pending;
   if(p.shifted&&at===p.at-1)return;
   p.shifted=false;
   if(p.editor===editor&&p.version===version&&at>=p.at&&at<=p.at+p.tail.length){
    if(at===p.at+p.tail.length)schedule(p);
    return;
   }
   reset();
  }
  const changed=change?.doc===doc&&change.version===version;
  const exited=inside?.editor===editor&&inside.version===version&&inside.at===at;
  const closed=changed&&change.end===at&&text[at-1]==='$';
  if(exited||closed){
   const b=exited?inside.bounds:scanContext(text,at-1,{language:'markdown'}).mathBounds;
   if(b?.closed&&b.mode==='inlineMath'&&b.outer_end===at&&b.inner_end>b.inner_start){
    const start=b.outer_start;
    const edited=changed&&change.start>=start&&change.end<=at;
    const left=edited&&/\p{Script=Han}$/u.test(text.slice(Math.max(0,start-2),start))?start:undefined;
    pending={editor,doc,version,at,tail:'',left};
    inside=change=undefined;
    schedule(pending);
    return;
   }
  }
  inside=bounds?.closed&&bounds.mode==='inlineMath'&&at===bounds.inner_end?
   {editor,version,at:bounds.outer_end,bounds}:undefined;
 }
 // Let a refused Tab include both spaces in its single retry.
 function hold(editor){
  const token={editor};
  busy.add(token);
  return ()=>{
   busy.delete(token);
   if(pending?.editor===editor)schedule(pending);
  };
 }
 function gaps(editor,at,tail){
  const p=pending;
  if(p?.editor===editor&&p.version===editor.document.version&&p.at===at&&p.tail===tail)
   return {left:p.left,right:han.test(tail)};
 }
 function schedule(p){
  clearTimeout(timer);
  if(p.left===undefined&&!han.test(p.tail))return;
  if(/^[a-zA-Z']+$/.test(p.tail))return; // Possible IME preedit.
  if(Array.from(busy).some(t=>t.editor===p.editor))return;
  if(p.doc.offsetAt(p.editor.selection.active)===p.at+p.tail.length)
   timer=setTimeout(()=>insert(p),24);
 }
 function insert(p){
  if(pending!==p)return;
  const {editor,doc,version,at,tail,left}=p;
  if(v.window.activeTextEditor!==editor||editor.document!==doc||doc.isClosed||doc.version!==version||
     editor.selections.length!==1||!editor.selection.isEmpty||doc.offsetAt(editor.selection.active)!==at+tail.length||
     doc.getText(new v.Range(doc.positionAt(at),doc.positionAt(at+tail.length)))!==tail)return reset();
  const right=han.test(tail);
  // Keep listening after a left-only edit for text typed after a pause.
  p.leading=!tail&&left!==undefined;
  void editor.edit(b=>{
   if(left!==undefined)b.insert(doc.positionAt(left),' ');
   if(right)b.insert(doc.positionAt(at),' ');
  },{undoStopBefore:false,undoStopAfter:true}).then(()=>{},()=>{});
 }
 ctx.subscriptions.push(v.window.onDidChangeActiveTextEditor(reset),
  v.workspace.onDidChangeTextDocument(e=>{
   const doc=e.document;
   if(doc!==v.window.activeTextEditor?.document||!e.contentChanges.length)return;
   if(e.reason||e.contentChanges.length!==1)return reset();
   const [d]=e.contentChanges;
   const p=pending;
   if(!p){
    change=d.text?{doc,version:doc.version,start:d.rangeOffset,end:d.rangeOffset+d.text.length}:undefined;
    return;
   }
   if(doc!==p.doc||doc.version!==p.version+1)return reset();
   if(p.leading&&d.rangeOffset===p.left&&!d.rangeLength&&d.text===' '){
    p.at++;p.version++;p.left=undefined;p.leading=false;p.shifted=true;
    return;
   }
   if(!d.rangeLength&&d.rangeOffset===p.at+p.tail.length)p.tail+=d.text;
   else if(!han.test(p.tail)&&d.rangeOffset===p.at&&d.rangeLength===p.tail.length)p.tail=d.text;
   else return reset();
   p.version++;
   if(p.tail.length>128||/[\r\n]/.test(p.tail))return reset();
   // Pinyin can arrive as multiple edits before the IME commits Han text.
   if(!han.test(p.tail)&&p.left===undefined&&!/^[a-zA-Z']{0,48}$/.test(p.tail))return reset();
   schedule(p);
  }),{dispose:reset});
 return {track,reset,hold,gaps};
}
module.exports={create};
