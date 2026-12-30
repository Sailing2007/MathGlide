'use strict';
const {scanContext}=require('./context.cjs');
const han=/^\p{Script=Han}/u;

// One candidate at the active caret. Typing inside a formula authorizes
// its left gap. Crossing the closing delimiter arms the right one.
function create(v,ctx,take){
 let inside,pending,change,timer;
 const busy=new Set();
 function reset(){
  clearTimeout(timer);
  inside=pending=change=undefined;
 }
 function track(editor,at,bounds,text,gaps=true){
  if(!text||!['markdown','quarto'].includes(editor.document.languageId))return reset();
  const doc=editor.document,version=doc.version;
  if(pending){
   // Content notifications can precede several intermediate caret updates.
   const p=pending;
   if(p.shifted&&at===p.at-p.shifted)return;
   p.shifted=false;
   if(p.editor===editor&&p.version===version&&at>=p.at&&at<=p.at+p.tail.length){
    if(at===p.at+p.tail.length)schedule(p);
    return;
   }
   reset();
  }
  const changed=change?.doc===doc&&change.version===version;
  // IME commit, deletion and retyping can outlive the original exit
  // event. Recheck only the delimiter touching the newly inserted word.
  if(gaps&&changed&&change.word&&change.end===at&&
     (text[change.start-1]==='$'||text.slice(change.start-2,change.start)==='\\)')){
   const b=scanContext(text,change.start-1,{language:'markdown'}).mathBounds;
   if(b?.closed&&b.mode==='inlineMath'&&b.outer_end===change.start&&b.inner_start<b.inner_end){
    pending={editor,doc,version,at:change.start,tail:text.slice(change.start,at),edits:[],gaps,inner:b.inner_start};
    change=inside=undefined;
    schedule(pending);
    return;
   }
  }
  const exited=inside?.editor===editor&&inside.version===version&&inside.at===at;
  // VS Code may coalesce the selection inside a just-filled formula
  // with the move across its closing dollar, even with the first Han edit.
  const tail=changed?change.tail||'':'';
  if(tail&&at!==change.exit+tail.length)return;
  at-=tail.length;
  const closed=changed&&(change.end===at||change.end===at-1)&&text[at-1]==='$';
  if(exited||closed){
   const b=exited?inside.bounds:scanContext(text,at-1,{language:'markdown'}).mathBounds;
   if(b?.closed&&b.mode==='inlineMath'&&b.outer_end===at&&b.inner_end>b.inner_start){
    const start=b.outer_start;
    if(!exited&&change.end===at-1&&change.start<b.inner_start)return reset();
    const edited=changed&&change.start>=start&&change.end<=at;
    const left=gaps&&edited&&/\p{Script=Han}$/u.test(text.slice(Math.max(0,start-2),start))?start:undefined;
    const edits=take?.(editor,text,b)??[];
    if(!gaps&&!edits.length)return reset();
    pending={editor,doc,version,at,tail,left,edits,gaps,inner:b.inner_start};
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
  if(p?.editor===editor&&p.version===editor.document.version&&p.at===at&&p.tail===tail&&p.gaps)
   return {left:p.left,right:han.test(tail)};
 }
 function schedule(p){
  clearTimeout(timer);
  if(!p.edits.length&&p.left===undefined&&!han.test(p.tail))return;
  if(/^[a-zA-Z']+$/.test(p.tail))return; // Possible IME preedit.
  if(Array.from(busy).some(t=>t.editor===p.editor))return;
  if(p.doc.offsetAt(p.editor.selection.active)===p.at+p.tail.length)
   timer=setTimeout(()=>insert(p),p.edits.length?90:24);
 }
 function insert(p){
  if(pending!==p)return;
  const {editor,doc,version,at,tail,left}=p;
  if(v.window.activeTextEditor!==editor||editor.document!==doc||doc.isClosed||doc.version!==version||
     editor.selections.length!==1||!editor.selection.isEmpty||doc.offsetAt(editor.selection.active)!==at+tail.length||
     doc.getText(new v.Range(doc.positionAt(at),doc.positionAt(at+tail.length)))!==tail)return reset();
  const changes=p.edits.slice();
  if(left!==undefined)changes.push({from:left,to:left,value:' '});
  if(p.gaps&&han.test(tail))changes.push({from:at,to:at,value:' '});
  // A delayed Han commit may follow a left gap or an inline expansion.
  if(!tail&&p.gaps)p.leading=changes;
  void editor.edit(b=>{
   for(const e of changes)b.replace(new v.Range(doc.positionAt(e.from),doc.positionAt(e.to)),e.value);
  },{undoStopBefore:!!p.edits.length,undoStopAfter:true}).then(()=>{},()=>{});
 }
 ctx.subscriptions.push(v.window.onDidChangeActiveTextEditor(reset),
  v.workspace.onDidChangeTextDocument(e=>{
   const doc=e.document;
   if(doc!==v.window.activeTextEditor?.document||!e.contentChanges.length)return;
   if(e.reason)return reset();
   if(pending?.leading&&doc===pending.doc&&doc.version===pending.version+1){
    const p=pending;
    if(p.leading.length===e.contentChanges.length&&p.leading.every(x=>e.contentChanges.some(
     d=>d.rangeOffset===x.from&&d.rangeLength===x.to-x.from&&d.text===x.value))){
     p.shifted=p.leading.reduce((n,x)=>n+x.value.length-(x.to-x.from),0);
     p.at+=p.shifted;p.version++;p.left=p.leading=undefined;p.edits=[];
     return;
    }
   }
   if(e.contentChanges.length!==1)return reset();
   const [d]=e.contentChanges;
   const p=pending;
   if(!p){
    // The host can report several Han edits before the next selection.
    // Keep offsets until that event instead of copying the whole phrase.
    if(change?.word&&change.doc===doc&&change.version+1===doc.version&&
       d.rangeOffset>=change.start&&d.rangeOffset+d.rangeLength<=change.end&&
       !/[\r\n$]/.test(d.text)&&(d.rangeOffset>change.start||han.test(d.text))){
     change.end+=d.text.length-d.rangeLength;
     change.version++;
     return;
    }
    if(change?.doc===doc&&change.version+1===doc.version&&!d.rangeLength&&
       !/[\r\n]/.test(d.text)&&han.test(d.text)){
     const exit=change.exit??d.rangeOffset;
     const pos=doc.positionAt(exit);
     if((change.end===exit||change.end===exit-1)&&d.rangeOffset===exit+(change.tail?.length||0)&&
        doc.lineAt(pos.line).text[pos.character-1]==='$'){
      change={...change,version:doc.version,exit,tail:(change.tail||'')+d.text};
      return;
     }
    }
    let word=false;
    if(han.test(d.text)&&!/[\r\n$]/.test(d.text)&&d.rangeOffset){
     const pos=doc.positionAt(d.rangeOffset);
     const before=doc.lineAt(pos.line).text.slice(Math.max(0,pos.character-2),pos.character);
     word=before.endsWith('$')||before==='\\)';
    }
    change=d.text?{doc,version:doc.version,start:d.rangeOffset,end:d.rangeOffset+d.text.length,word}:undefined;
    return;
   }
   if(doc!==p.doc||doc.version!==p.version+1)return reset();
   // The arrow can cross '$' before a held Tab replacement lands.
   // A retry can leave a typed continuation (+z) between the edit and
   // the dollar. Verify both bounds before moving the pending gap.
   if(!p.tail&&!p.edits.length&&Array.from(busy).some(t=>t.editor===p.editor)&&
      d.rangeLength&&d.rangeOffset>=p.inner&&d.rangeOffset+d.rangeLength<=p.at-1&&
      d.text&&!/[$\r\n]/.test(d.text)){
    const delta=d.text.length-d.rangeLength;
    const text=doc.getText(),end=p.at+delta;
    const bounds=scanContext(text,end-1,{language:'markdown'}).mathBounds;
    if(text[end-1]!=='$'||!bounds?.closed||bounds.mode!=='inlineMath'||
       bounds.inner_start!==p.inner||bounds.outer_end!==end)return reset();
    p.at+=delta;p.shifted=delta;p.version++;
    schedule(p);
    return;
   }
   // An IME can replace only a suffix of its preedit or commit a word
   // in several edits. Do not authorize any change to the math itself.
   const offset=d.rangeOffset-p.at;
   if(offset<0||offset+d.rangeLength>p.tail.length)return reset();
   p.tail=p.tail.slice(0,offset)+d.text+p.tail.slice(offset+d.rangeLength);
   p.version++;
   if(/[\r\n]/.test(p.tail))return reset();
   // Pinyin can arrive as multiple edits before the IME commits Han text.
   if(!p.edits.length&&!han.test(p.tail)&&p.left===undefined&&!/^[a-zA-Z']*$/.test(p.tail))return reset();
   schedule(p);
  }),{dispose:reset});
 return {track,reset,hold,gaps};
}
module.exports={create};
