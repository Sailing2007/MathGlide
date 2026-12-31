'use strict';
const {forms}=require('./notation.cjs');
const {scanContext}=require('./context.cjs');
const copies=require('./copies.cjs');
const pairs={'(':')','[':']','{':'}'};
const name=/(?<![A-Za-z0-9_\\;])(fr|rt|sq|sum|int)$/;

// Read only the observed keystrokes. A native auto-paired ')' to the
// right of the caret is not a completed argument. Keep nested edits
// private until the entire outer call has the right arity.
function scan(text,start,end){
 const stack=[],roots=[];
 let root,active;
 for(let i=start;i<end;i++){
  const ch=text[i];
  if(ch==='\\'){i++;continue;}
  if(pairs[ch]){
   if(stack.length>=48)return {roots};
   const alias=ch==='('&&name.exec(text.slice(Math.max(0,i-4),i))?.[1];
   const update=ch==='('&&!root&&i===start+3&&copies.changes.has(text.slice(start,i));
   const code=update?text.slice(start,i):alias==='sq'?'rt':alias;
   const item={close:pairs[ch]};
   if(code&&i-code.length>=start){
    const from=i-code.length;
    root??={from,marks:[]};
    if(update)root.update=code;
    Object.assign(item,{code,index:0,arg:i+1,parent:active,form:update?['','']:forms.get(code)});
    active=item;
    root.marks.push({from,to:i+1,value:item.form[0]});
   }
   stack.push(item);
   continue;
  }
  const top=stack.at(-1);
  if(!top||!',)]}'.includes(ch))continue;
  if(ch!==','&&top.close!==ch)return {roots};
  if(top.code){
   const form=top.form;
   top.index++;
   if(!text.slice(top.arg,i).trim()||top.index>=form.length)root.invalid=true;
   top.arg=i+1;
   root.marks.push({from:i,to:i+1,value:form[top.index]});
   if(ch===')'){
    if(top.index!==form.length-1)root.invalid=true;
    active=top.parent;
    if(!active){
     roots.push({...root,to:i+1});
     root=undefined;
    }
   }
  }
  if(ch!==',')stack.pop();
 }
 return {roots,active};
}
function mathAt(text,lang,from,to,at){
 const c=scanContext(text,at,{language:lang==='latex'?'latex':'markdown'});
 const b=c.mathBounds;
 if(!b?.closed||from<b.inner_start||to>b.inner_end||c.mode.textEnv||c.mode.snippetlessEnv||
    c.comment||c.inlineCode||c.codeBlock||c.macros.some(m=>/^(?:ce|pu|label|ref|operatorname|url|href|verb|cite)$/.test(m.name)))return;
 return b.inner_start;
}
function merge(text,lang,roots,edits,end){
 if(roots.length>32)return edits;
 for(const {from,to,marks,invalid,update} of roots){
  // An invalid outer call must not partially expand its arguments.
  const outside=edits.filter(e=>e.to<=from||e.from>=to);
  const inside=edits.filter(e=>e.from>=from&&e.to<=to);
  if(update)edits=outside;
  if(invalid){edits=outside;continue;}
  const input=text.slice(from,to);
  if(/[&%$#\r\n]|\\(?:\\|begin|end|text\w*|operatorname|label|ref|ce|pu|url|href|verb|cite)/.test(input))continue;
  const start=mathAt(text,lang,from,to,from);
  if(start===undefined)continue;
  const before=text.slice(Math.max(start,from-512),from);
  if(/(?:^|[=(\[+,\-\s])(?:fr|rt|sum|int|pm) [^&{}]*$/.test(before))continue;

  let value='',at=from;
  for(const e of [...marks,...inside].sort((a,b)=>a.from-b.from)){
   if(e.from<at)return edits;
   value+=text.slice(at,e.from)+e.value;
   at=e.to;
  }
  edits=outside;
  if(update){
   value=copies.change(text,from,end??to,lang,update,value);
   if(!value)continue;
  }
  edits.push({from,to,value});
 }
 return edits.sort((a,b)=>a.from-b.from);
}
module.exports={scan,merge,mathAt};
