'use strict';
const old=require('./transforms.cjs');
const {read}=require('./read.cjs');
const {scanContext}=require('./context.cjs');
const roles={num:'分子',den:'分母',top:'上项',bottom:'下项',radicand:'根号内'};
const marker=i=>String.fromCharCode(0xe000+i);
function scope(text,p,lang){
 if(text.length>250000)return;
 const tree=read(text,p,lang);
 if(tree)return {tree,source:text};
 // Bare display rows are not an aligned environment. Read separators
 // as hard relation boundaries, never serialize this shadow document.
 const c=scanContext(text,p,{language:lang==='latex'?'latex':'markdown'}),b=c.mathBounds;
 if(c.kind!=='blockMath'||!b?.closed||b.name||b.inner_end-b.inner_start>8192)return;
 const inner=text.slice(b.inner_start,b.inner_end);
 if(!/\\\\|&/.test(inner)||/\\(?:begin|end|text|mathrm)|%|\\\\[ \t]*\[/.test(inner))return;
 let depth=0;
 const masked=inner.replace(/\\\\|[{}&]/g,x=>{
  if(x==='{')depth++;else if(x==='}')depth--;
  else if(!depth)return x.length===2?'= ':'=';
  return x;
 });
 const source=text.slice(0,b.inner_start)+masked+text.slice(b.inner_end);
 const fallback=read(source,p,lang);
 if(fallback)return {tree:fallback,source};
}
function preview(text,t,a,b=a){
 const clip=(x,y)=>text.slice(x,y).replace(/\s+/g,' ');
 const left=Math.min(a,b),right=Math.max(a,b);
 if(left<t.from||right>t.to)return '';
 const mid=left===right?'▏':'【'+clip(left,Math.min(right,left+42))+(right-left>42?'…':'')+'】';
 return clip(Math.max(t.from,left-19),left)+mid+clip(right,Math.min(right+19,t.to));
}
function decorate(text,t,item){
 const p=item.patch;
 if(!p)return {...item,preview:preview(text,t,item.a,item.b)};
 const after=text.slice(0,p.from)+p.insert+text.slice(p.to);
 const delta=p.insert.length-(p.to-p.from);
 const end=p.from+p.insert.length;
 const bounds={from:t.from,to:t.to+delta};
 return {...item,preview:preview(after,bounds,p.from,end)};
}
function stops(t,text,p){
 const field=t.fields.findLast(f=>f.from<=p&&p<=f.to);
 if(!field)return {};
 const safe=x=>!x.opaque&&!/^(begin|sum|prod|int|lim|cdot|times|le|ge)$/.test(x.kind);
 const prev=field.items.findLast(x=>x.to<=p),next=field.items.find(x=>x.to>p);
 const between=(a,b)=>/^[ \t\r\n]*[+-]?[ \t\r\n]*$/.test(text.slice(a,b));
 const out={};
 if(next&&safe(next)){
  if(next.from<p){
   // Within a control word, prefer its first editable argument.
   if(text[next.from]==='\\'&&p<=next.from+1+next.kind.length)
    out.forward=next.args[0]?.to??next.to;
   else if(next.args.length===2&&p>next.args[0].to&&p<next.args[1].from)
    out.forward=next.args[1].to;
   else if(next.scripts.length)out.forward=next.to;
   out.reverse=next.from;
  }else if(between(p,next.from)&&(!prev||between(prev.to,next.from))&&
    !(next.kind==='letter'&&/\d/.test(text[next.from])&&/\d/.test(text[next.to]||'')))out.forward=next.to;
 }
 if(prev&&safe(prev)&&between(prev.to,p))out.reverse=prev.to===p?prev.from:prev.to;
 if(t.to>p&&/^\s+$/.test(text.slice(p,t.to)))out.forward=t.to;
 return out;
}
function choices(text,anchor,active,lang='markdown',back){
 const s=scope(text,active,lang);
 if(!s)return [];
 const {tree:t,source}=s;
 if(anchor<t.from||anchor>t.to)return [];
 const same=anchor===active;
 const out=old.choices(source,anchor,active,lang,back).filter(x=>{
  if(!x.patch)return true;
  const {from,to}=x.patch;
  return text.slice(from,to)===source.slice(from,to);
 });
 if(same){
  const {forward}=stops(t,text,active);
  if(!out.some(x=>x.key==='l')&&forward>active)out.push(move('l','到下一个结构位置',forward));

 }
 return out.map(x=>decorate(text,t,x));
}
function move(key,title,p){return {key,title,a:p,b:p,kind:'移动'};}
function jump(s,key,cycle=false){
 const {text,active,anchor,lang,items,prev}=s;
 if(active!==anchor||text.length>250000)return;
 if(key==='backward'&&prev?.key==='l'&&prev.anchor<active)
  return move(key,'退回结构位置',prev.anchor);
 if(key==='l'&&!cycle){
  const c=scanContext(text,active,{language:lang==='latex'?'latex':'markdown'});
  const b=c.mathBounds;
  if(c.kind==='inlineMath'&&b?.closed&&active===b.inner_end&&b.inner_start<active&&
     !c.comment&&!c.inlineCode&&!c.codeBlock&&!c.mode.textEnv&&!c.mode.snippetlessEnv)
   return move('l','回到正文',b.outer_end);
 }
 const t=scope(text,active,lang)?.tree;
 if(!t)return;
 if(key==='l'||key==='backward'){
  const field=t.fields.findLast(f=>f.from<=active&&active<=f.to);
  const cells=field?.cells;
  if(cells){
   const index=cells.findIndex(c=>c.end<=active&&active<=c.to);
   const cell=index<0?undefined:cells[index+(key==='l'?1:-1)];
   if(cell)return move(key,key==='l'?'下一格':'上一格',cell.end);
  }
 }
 if(key==='backward'){
  const target=stops(t,text,active).reverse;
  if(target!==undefined&&target<active)return move(key,'退回结构位置',target);
  return;
 }
 const item=items.find(x=>x.key===key);
 // Keep the menu directional. Only the explicit hole keys wrap around.
 if(!item&&(key==='o'||key==='p')){
  const pos=key==='o'?t.holes[0]:t.holes.at(-1);
  if(pos!==undefined&&pos!==active)return move(key,'绕回空位',pos);
 }
 if(item||!cycle||key!=='l'||active!==t.to)return item;
 const first=t.fields[0].items[0];
 if(first&&first.to<active)return move('l','绕回公式开头',first.to);
}
function holes(text,active,lang){
 const t=scope(text,active,lang)?.tree;
 if(!t)return [];
 let start=0,breaks=0;
 return t.holes.flatMap((p,i)=>{
  breaks+=text.slice(start,p).split('\n').length-1;start=p;
  if(p===active)return [];
  const role=roles[t.closers.get(p).role];
  const line=1+breaks;
  return [{...move(marker(i),'第 '+line+' 行 · '+role+' · '+(i+1),p),role,number:i+1,preview:preview(text,t,p)}];
 });
}
function validate(text,a,b,lang,item){
 if(!item.patch)return true;
 const {from,to,insert}=item.patch;
 const before=scope(text,b,lang)?.tree;
 if(!before||from<before.from||to>before.to)return false;
 const after=scope(text.slice(0,from)+insert+text.slice(to),item.b,lang)?.tree;
 return !!after&&after.from===before.from&&after.to===before.to+insert.length-(to-from);
}
module.exports={scope,preview,choices,validate,jump,holes,marker};
