'use strict';
const {choices,validate,holes}=require('./actions.cjs');
// Rebuild from the captured source on every change, including deletion.
// A trace is bounded, never reinterpreted as input text or a snippet.
function plan(s,path){
 if(!/^[a-z\ue000-\uf8ff]{1,8}$/.test(path))return;
 let {text,anchor,active,items}=s;
 const trace=[];
 for(const key of path){
  const item=(key.charCodeAt(0)>=0xe000?holes(text,active,s.lang):items).find(x=>x.key===key);
  if(!item||!validate(text,anchor,active,s.lang,item))return;
  const p=item.patch;
  if(p)text=text.slice(0,p.from)+p.insert+text.slice(p.to);
  anchor=item.a;active=item.b;
  trace.push({text,anchor,active,item});
  items=choices(text,anchor,active,s.lang);
 }
 const last=trace.at(-1).item;
 if(text===s.text&&anchor===s.anchor&&active===s.active)return;
 let patch;
 if(text!==s.text){
  let from=0,n=0;
  while(from<text.length&&text[from]===s.text[from])from++;
  while(n<Math.min(text.length,s.text.length)-from&&text[text.length-1-n]===s.text[s.text.length-1-n])n++;
  patch={from,to:s.text.length-n,insert:text.slice(from,text.length-n)};
 }
 const action={...last,key:path,patch,kind:patch?'修改':last.kind};
 if(!validate(s.text,s.anchor,s.active,s.lang,action))return;
 return {trace,action,next:path.length<8?items:[]};
}
module.exports={plan};
