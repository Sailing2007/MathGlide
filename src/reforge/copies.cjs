'use strict';
const {read,binders,domain}=require('./read.cjs');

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
// Re-read the adjacent row on each invocation. The destination's
// alignment marker and relation belong to that row, never to the copy.
function previous(text,start,end,lang){
 if(!domain(text,start,lang))return;
 const layout=require('./layout.cjs').layoutAt(text,start,lang);
 const cell=layout?.cell;
 if(!cell||!/^(?:align(?:ed)?|split)\*?$/.test(layout.env.name)||
    start<cell.lo||end>cell.to||text.slice(cell.lo,start).trim()||text.slice(end,cell.to).trim())return;
 const prev=layout.env.cells.find(c=>c.row===cell.row-1&&c.col===cell.col);
 if(!prev||prev.empty||prev.end-prev.lo>512)return;
 const seed=text.slice(prev.lo,prev.end).trim();
 if(/[&%#\r\n]|\\\\|\\(?:begin|end)\b|\{\}/.test(seed))return;
 const tree=read('$'+seed+'$',1);
 if(!tree||tree.holes.length||tree.fields[0].relation||tree.atoms.some(a=>a.opaque))return;
 return {seed,tree};
}
function above(text,start,end,lang){
 const m=/^\.u([p0-9xyz])(?![A-Za-z0-9])/.exec(text.slice(start,end));
 if(!m)return;
 const source=previous(text,start,end,lang);
 if(!source)return;
 const value=m[1]==='p'?source.seed:copies(source.seed,[m[1]],'');
 if(value)return {from:start,to:start+3,value};
}

const changes=new Map([['.un','分子'],['.ud','分母'],['.uc','系数']]);
const fraction=a=>/^[dt]?frac$/.test(a.kind);
const number=/^[+-]?\d+(?:\.\d+)?/;
const signLength=s=>/^[+-]/.test(s)?1:0;
function scalar(a){
 return fraction(a)||a.kind==='letter'||require('./greek.cjs').names.has(a.kind);
}
// One leading factor of a product, never the first term of a sum.
// Atom offsets in these trees include the synthetic opening dollar.
function coefficient(seed,tree){
 const items=tree.fields[0].items;
 const first=items[0];
 if(!first||first.from!==1+signLength(seed)||!scalar(first))return;
 const stop=number.exec(seed)?.[0].length??first.to-1;
 const rest=items.filter(a=>a.from>stop);
 const last=rest.at(-1);
 if(!last||last.to!==seed.length+1||!scalar(last)&&!['pair','sqrt'].includes(last.kind))return;
 let at=stop;
 for(const a of rest){
  if(seed.slice(at,a.from-1).trim()||a.kind==='pm')return;
  at=a.to-1;
 }
 return stop;
}
function outerFraction(tree){
 const fractions=tree.atoms.filter(fraction);
 const outer=fractions.filter(a=>!fractions.some(b=>b.from<a.from&&b.to>=a.to));
 if(outer.length===1)return outer[0];
}
const unsafe=t=>t.atoms.some(a=>binders.has(a.kind)||a.opaque||a.kind==='begin');
function suggestions(text,at,lang,cell){
 if(at<cell.lo||at>cell.to||text.slice(at,cell.to).trim())return '';
 const prefix=text.slice(cell.lo,at).trimStart();
 if(!['','.','.u'].includes(prefix))return '';
 const source=previous(text,at-prefix.length,at,lang);
 if(!source)return '';
 const {seed,tree}=source;
 const options=['.up 复用'];
 if(copies(seed,['2'],''))options.push('.u2 换下标');
 if(!unsafe(tree)){
  if(outerFraction(tree))options.push('.un(分子)', '.ud(分母)');
  if(coefficient(seed,tree))options.push('.uc(系数)');
 }
 return options.join(' · ');
}
function change(text,start,end,lang,code,input){
 const source=previous(text,start,end,lang);
 const value=input.trim();
 if(!source||!changes.has(code)||!value||value.length>512||/[&#%$]|\\\\|\\(?:begin|end)\b|\{\}/.test(value))return;
 const {seed,tree}=source;
 const part=read('$'+value+'$',1);
 if(!part||part.holes.length||part.fields[0].relation||
    [tree,part].some(unsafe))return;
 let result;
 if(code==='.uc'){
  const stop=coefficient(seed,tree);
  const [a,...rest]=part.fields[0].items;
  if(!stop||!a||(number.exec(value)?.[0]!==value&&
     (rest.length||a.from!==1+signLength(value)||a.to!==value.length+1||!scalar(a)&&a.kind!=='pair')))return;
  const tail=seed.slice(stop);
  if(/\d$/.test(value)&&/^[.\d]/.test(tail))return;
  const gap=/\\[A-Za-z]+$/.test(value)&&/^[a-zA-Z]/.test(tail)?' ':'';
  result=value+gap+tail;
 }else{
  const outer=outerFraction(tree);
  if(!outer)return;
  const field=outer.args[code==='.un'?0:1];
  result=seed.slice(0,field.from-1)+value+seed.slice(field.to-1);
 }
 if(read('$'+result+'$',1))return result;
}
module.exports={plan,components,above,suggestions,changes,change};
