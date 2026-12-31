'use strict';
const {prepare}=require('./core.cjs');

// If the first denominator key overtakes insertSnippet, remember only the
// contiguous literal input at the original split. Tab is a separate request.
// A new command, movement, rewrite, undo or editor switch ends the offer.
function create(v,ctx,show=()=>{}){
 let pending,generation=0;
 const reset=()=>{
  generation++;
  if(pending?.visible)show(false);
  pending=undefined;
 };
 ctx.subscriptions.push(v.window.onDidChangeActiveTextEditor(reset),
  v.window.onDidChangeTextEditorSelection(e=>{
   const p=pending;
   if(!p||e.textEditor!==p.editor)return;
   if(e.selections.length!==1||!e.selections[0].isEmpty)return reset();
   // Several document events may arrive before their forward caret updates.
   // Tab still requires the exact final selection and source.
   const at=p.doc.offsetAt(e.selections[0].active);
   if(at<p.last||at>p.split+p.tail.length)return reset();
   p.last=at;
  }),
  v.workspace.onDidChangeTextDocument(e=>{
   const p=pending;
   if(!p||p.doc!==e.document||!e.contentChanges.length)return;
   const [d]=e.contentChanges;
   if(e.reason||e.contentChanges.length!==1||d.rangeLength||p.doc.version!==p.version+1||
      d.rangeOffset!==p.split+p.tail.length||!/^[A-Za-z0-9;+.-]$/.test(d.text)||p.tail.length>=64)return reset();
   p.tail+=d.text;p.version++;
  }),{dispose:reset});
 function run(op,commit,wrapper){
  reset();
  const editor=v.window.activeTextEditor;
  if(!editor.selection.isEmpty)return commit();
  const doc=editor.document,split=doc.offsetAt(editor.selection.active),source=doc.getText();
  // The staged fraction already validated the operand. Its right boundary
  // can also be a grid separator or a closing delimiter in a larger formula.
  const right=source.slice(split);
  if(source[split-1]==='$'||!(/^\$(?!\$)/.test(right)||
    /^\s*(?:&|\\\\|\$\$|\\end\{|\\[)\]]|[)}\]])/.test(right)))return commit();
  const p=pending={editor,doc,source,split,last:split,op,wrapper,lang:doc.languageId,tail:'',version:doc.version};
  p.done=commit().then(async result=>{
   p.result=result;
   // The version refusal and the document delta travel separately. Keep
   // the original split for one delivery window, never infer a missing key.
   if(result==='refused'&&pending===p&&!p.tail)
    await new Promise(resolve=>setTimeout(resolve,24));
   if(pending===p){
    if(result!=='refused'||!p.tail)reset();
    else {p.visible=true;show(true);}
   }
   return result;
  });
  return p.done;
 }
 function take(){
  const p=pending;
  if(!p?.tail){reset();return;}
  const {editor,doc,source,split,lang,op,tail,version}=p;
  const at=split+tail.length;
  const fixed=source[split]!=='$'||source[split+1]==='$';
  function plan(text,end,language){
   if(language!==lang||end!==at||text.length>250000||
      text.slice(0,at)!==source.slice(0,split)+tail||
      (fixed?text.slice(at)!==source.slice(split):text[at]!=='$'))return;
   const before=text.slice(0,split)+text.slice(at);
   const original=p.wrapper??prepare(before,split,split,lang,op);
   if(!original||original.from>=split||original.to!==split||
      original.parts.filter(x=>x===null).length!==1)return;
   const value=tail.replace(/;{1,2}[A-Za-z](?:j?\d+)?[A-Za-z]*/g,code=>require('./greek.cjs').expand(code)??code);
   return {from:original.from,to:at,parts:original.parts.map(x=>x===null?value:x)};
  }
  // Freeze the denominator on Tab, before awaiting insertSnippet. The
  // transaction observes subsequent input from this exact boundary.
  const matches=v.window.activeTextEditor===editor&&editor.document===doc&&!doc.isClosed&&
   doc.version===version&&doc.languageId===lang&&editor.selections.length===1&&
   editor.selection.isEmpty&&doc.offsetAt(editor.selection.active)===at&&
   doc.getText()===source.slice(0,split)+tail+source.slice(split);
  reset();
  if(!matches)return;
  const id=generation;
  plan.fixedRight=fixed;
  plan.valid=()=>id===generation;
  if(!p.result)plan.ready=p.done;
  return plan;
 }
 return {run,take,reset,get offered(){return !!pending?.tail;}};
}
module.exports={create};
