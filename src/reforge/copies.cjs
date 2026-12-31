'use strict';
const {read,binders}=require('./read.cjs');

// Only top-level separators delimit a seed. Never cut through an argument.
function tail(source) {
 let depth=0,start=0,slash=-1;
 for(let i=0;i<source.length;i++){
  const c=source[i];
  if('{(['.includes(c)) depth++;
  else if('})]'.includes(c)) depth--;
  else if(!depth){
   if('=+-,'.includes(c)){start=i+1;slash=-1;}
   if(c==='/') slash=slash===-1?i:null;
  }
 }
 if(depth||slash===null)return;
 while(source[start]===' ')start++;
 return {start,slash};
}
function copies(seed,values,sep,count){
 const tree=read('$'+seed+'$',1);
 if(!tree||tree.holes.length||tree.atoms.some(a=>a.opaque||a.kind==='begin'||binders.has(a.kind)))return;
 const fields=tree.atoms.flatMap(a=>a.scripts).sort((a,b)=>b.from-a.from);
 const subs=fields.filter(f=>f.role==='_');
 const value=f=>seed.slice(f.from-1,f.to-1);
 if(!subs.length||subs.some(f=>!/^([A-Za-z]|[0-9]+)$/.test(value(f))))return;
 if(count){
  const unit=value(subs[0]);
  if(!['x','1'].includes(unit)||subs.some(f=>value(f)!==unit))return;
  values=(unit==='x'?['y','z']:['2','3']).slice(0,count-1);
 }
 const result=[];
 for(const item of values){
  const match=/^(?:([a-zA-Z]|\d+):)?([a-zA-Z]|\d+)(?:\^([a-zA-Z]|\d+))?$/.exec(item);
  if(!match)return;
  const [,old,next,power]=match;
  const targets=old?subs.filter(f=>value(f)===old):subs;
  if(!targets.length||new Set(targets.map(value)).size!==1)return;
  if(power){
   const powers=fields.filter(f=>f.role==='^');
   if(powers.length!==1||!/^([a-zA-Z]|\d+)$/.test(value(powers[0])))return;
   targets.push(powers[0]);
  }
  let copy=seed;
  for(const f of targets.sort((a,b)=>b.from-a.from)){
   const v=f.role==='_'?next:power;
   copy=copy.slice(0,f.from-1)+(v.length>1&&f.open===undefined?'{'+v+'}':v)+copy.slice(f.to-1);
  }
  result.push(copy);
 }
 return result.join(sep);
}
function plan(text,at,language='markdown'){
 if(!Number.isInteger(at)||at<1||at>text.length||text.length>250000)return;
 const suffix=/([+,])@([\w:^ ]{1,96})$/.exec(text.slice(Math.max(0,at-99),at));
 const end=at-(suffix?.[0].length||0);
 const tree=read(text.slice(0,end)+text.slice(at),end,language);
 if(!tree||tree.to!==end||tree.layout||tree.holes.length||
    tree.atoms.some(a=>a.opaque||a.kind==='begin'||binders.has(a.kind)))return;
 const source=text.slice(tree.from,end);
 if(/[\r\n<>:]|\s$|\\(?:le|ge|pm)\b/.test(source))return;
 const part=tail(source);
 if(!part)return;
 const {start,slash}=part;
 const raw=source.slice(start);
 if(!raw||(!suffix&&slash===-1))return;
 let seed=raw;
 if(slash!==-1){
  const num=source.slice(start,slash),den=source.slice(slash+1);
  if(!num||!den||/\s/.test(raw))return;
  seed='\\frac{'+num+'}{'+den+'}';
 }
 const extra=suffix?copies(seed,suffix[2].split(' '),suffix[1]):'';
 if(extra===undefined)return;
 const from=slash===-1?end:tree.from+start;
 const insert=(slash===-1?'':seed)+(suffix?suffix[1]+extra:'');
 const after=text.slice(0,from)+insert+text.slice(at);
 if(!read(after,from+insert.length,language))return;
 return {from,to:at,insert};
}
function components(seed,count){
 const extra=copies(seed,undefined,'+',count);
 if(extra)return seed+'+'+extra;
}
module.exports={plan,components};
