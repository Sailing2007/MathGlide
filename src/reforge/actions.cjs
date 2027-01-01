'use strict';
const {layoutAt,position}=require('./layout.cjs');
const old=require('./transforms.cjs');
const {binders,read,domain}=require('./read.cjs');
const routes=require('./routes.cjs');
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
 const safe=x=>!x.opaque&&!binders.has(x.kind)&&!/^(begin|cdot|times|le|ge)$/.test(x.kind);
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
 if(prev&&safe(prev)&&between(prev.to,p)){
  const body=prev.kind==='pair'&&prev.args[0];
  out.reverse=prev.to!==p?prev.to:body?.after===p?body.to:prev.from;
 }
 if(t.to>p&&/^\s+$/.test(text.slice(p,t.to)))out.forward=t.to;
 return out;
}
// Arrowing out of a placeholder can end VS Code's native snippet session.
// Only resume at a verified argument end, never in arbitrary braces.
function resumeField(text,at,lang,cell){
 const original=at;
 if(!/^[)\]]*}/.test(text.slice(at,at+16)))return false;
 if(cell){
  if(at<cell.lo||at>=cell.end||!domain(text,at,lang))return false;
  const local=text.slice(cell.lo,cell.end);
  if(local.includes('\\begin')||local.includes('$'))return false;
  text='$'+local+'$';
  at-=cell.lo-1;
 }
 const tree=read(text,at,lang);
 if(!tree)return false;
 for(let p=at;tree.closers.has(p);p++){
  const field=tree.closers.get(p);
  if(['num','den','radicand','top','bottom'].includes(field.role)){
   // The outermost final argument has a unique exit. A live Tab can use
   // it without constructing transformations and previews for the picker.
   if(!cell&&p===at&&p+1===tree.to&&field.owner.from===tree.from&&
      field.owner.to===tree.to&&field.owner.args.at(-1)===field)
    return {direct:move('l','退出当前层',tree.to)};
   return {};
  }
  if(field.role!=='body'||field.owner.to!==p+1)break;
  if(p===at&&/[)\]]/.test(text[p])&&tree.fields.some(f=>f.from<=field.owner.from&&f.to>=p+1&&f.owner))
   return {direct:move('l','退出括号',original+1)};
 }
 return false;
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
  // A completed child at the very end of a numerator has no more
  // input of its own. Match the native snippet's next editable stop.
  for(let p=active;t.closers.has(p);p++){
   const field=t.closers.get(p);
   if(p>active&&['num','top'].includes(field.role)&&field.owner.args[1]){
    const next=move('l','下一参数',field.owner.args[1].to);
    const index=out.findIndex(x=>x.key==='l');
    if(index<0)out.push(next);
    else out[index]=next;
    break;
   }
   if(!['radicand','den','bottom','body'].includes(field.role)||field.owner.to!==p+1)break;
  }
  const {forward}=stops(t,text,active);
  if(!out.some(x=>x.key==='l')&&forward>active)out.push(move('l','到下一个结构位置',forward));

 }
 if(source===text)out.push(...require('./wrappers.cjs').wrappers(text,t,anchor,active));
 return out.map(x=>decorate(text,t,x));
}
function move(key,title,p){return {key,title,a:p,b:p,kind:'移动'};}
// Display math often has a line break before the closing delimiter.
// Never skip a later term, alignment row or a comment.
function displayExit(c,at,text){
 const b=c.mathBounds;
 if(c.kind!=='blockMath'||!b?.closed||at<=b.inner_start||at>b.inner_end||
    c.comment||c.inlineCode||c.codeBlock||c.mode.textEnv||c.mode.snippetlessEnv||
    !['$$','\\[\\]','\\begin{equation}','\\begin{equation*}'].includes(b.delimiter))return;
 if(!text.slice(at,b.inner_end).trim()&&text.slice(b.inner_start,at).trim())return b.outer_end;
}
function inlineExit(c,at){
 const b=c.mathBounds;
 if(c.kind==='inlineMath'&&b?.closed&&at===b.inner_end&&b.inner_start<at&&
    !c.comment&&!c.inlineCode&&!c.codeBlock&&!c.mode.textEnv&&!c.mode.snippetlessEnv)return b.outer_end;
}
function reenter(text,at,lang){
 const close=/(?:\$\$?|\\[)\]]|\\end\{equation\*?\})$/.exec(text.slice(Math.max(0,at-24),at))?.[0];
 if(!close)return;
 const end=at-close.length;
 const c=scanContext(text,end,{language:lang==='latex'?'latex':'markdown'}),b=c.mathBounds;
 if(!b?.closed||b.outer_end!==at||b.inner_end!==end||b.inner_start>=end)return;
 if(inlineExit(c,end)===at)return end;
 if(displayExit(c,end,text)===at)return b.inner_start+text.slice(b.inner_start,end).trimEnd().length;
}
function jump(s,key,cycle=false){
 const {text,active,anchor,lang,items,prev}=s;
 if(active!==anchor||text.length>250000)return;
 if(key==='backward'&&prev?.key==='l'&&prev.anchor<active)
  return move(key,'退回结构位置',prev.anchor);
 if(key==='l'&&!cycle){
  const c=scanContext(text,active,{language:lang==='latex'?'latex':'markdown'});
  const b=c.mathBounds;
  const field=c.macros[0];
  if(field?.closed&&field.inner_end===active&&['text','operatorname'].includes(field.name)&&
     b?.closed&&field.outer_end<=b.inner_end&&!c.comment&&!c.inlineCode&&!c.codeBlock&&text[active]==='}')
   return move('l','退出文字参数',field.outer_end);
  const end=inlineExit(c,active);
  if(end!==undefined)return move('l','回到正文',end);
 }
 const layout=layoutAt(text,active,lang,key);
 if(s.routes&&(key==='l'||key==='backward')){
  const scope=domain(text,active,lang);
  if(scope){
   const spans=[[scope.from,scope.to]];
   if(layout?.cell)spans.push([layout.env.start,layout.env.after],[layout.cell.lo,layout.cell.to]);
   const context=scanContext(text,active,{language:lang==='latex'?'latex':'markdown'});
   // A recognized inner expression can already exit multiple completed
   // layers. Do not stop it one brace early just to match a sub-template.
   const native=key==='l'?items.some(item=>item.key==='l'):read(text,active,lang);
   for(const arg of context.macros.slice(0,8)){
    // The generic reader sees integral limits as ordinary scripts. A
    // matching integral route also knows the integrand and differential.
    if(arg.closed&&/^(?:[dtc]?frac|sqrt|binom|boldsymbol|vec)$/.test(arg.name))
     spans.push([arg.inner_start,arg.inner_end,!!native]);
   }
   for(const [from,to,integralsOnly] of spans){
    const body=text.slice(from,to),start=from+body.length-body.trimStart().length;
    const value=body.trimStart().replace(/[\r\n]+\s*$/,'');
    // A coefficient such as \mu_{0} is outside the integral's fields.
    const coefficient=/^(?:\\[A-Za-z]+|[A-Za-z0-9]+)(?:[_^]\{[A-Za-z0-9]+\}){0,2}[ \t]*(?=\\o?i{1,3}nt_)/.exec(value);
    for(const skip of coefficient?[0,coefficient[0].length]:[0]){
     const source=value.slice(skip),at=active-start-skip;
     if(at<0||at>source.length||integralsOnly&&!/^\\o?i{1,3}nt_/.test(source))continue;
     const dest=routes.target(s.routes,source.trimEnd(),at,key==='l')??
      routes.target(s.routes,source.replace(/ +$/,' '),at,key==='l');
     if(dest!==undefined)return move(key,'模板参数',start+skip+dest);
    }
   }
  }
 }
 if(layout){
  const {env,cell,index,holes}=layout;
  if(key==='o'||key==='p'){
   const pos=key==='o'?holes.find(p=>p>active)??holes[0]:holes.findLast(p=>p<active)??holes.at(-1);
   if(pos!==undefined&&pos!==active)return move(key,'空位',pos);
   return;
  }
  if(key==='l'||key==='backward'){
   const forward=key==='l';
   if(active===env.start&&forward&&env.cells.length)return move(key,'进入首格',env.cells[0].end);
   if(active>=env.after&&!forward&&env.cells.length)return move(key,'进入末格',env.cells.at(-1).end);
   if(cell){
    if(active<cell.end&&!cell.empty){
     // Resolve a fraction or a root in this cell without reading its siblings.
     const offset=cell.lo-1,local='$'+text.slice(cell.lo,cell.end)+'$',p=active-offset;
     if(p>=1&&!local.includes('\\begin{')){
      const tree=read(local,p,lang);
      const target=tree&&(forward?choices(local,p,p,lang).find(x=>x.key==='l')?.b:stops(tree,local,p).reverse);
      if(target!==undefined&&target!==p)return move(key,'格内移动',target+offset);
     }
     if(forward)return move(key,'当前格末尾',cell.end);
    }
    const next=env.cells[index+(forward?1:-1)];
    if(next)return move(key,position(env,next),next.end);
    return move(key,'退出当前环境',forward?env.after:env.start);
   }
  }
 }
 // A committed expansion changes the version and invalidates the old
 // movement history. Recover the inline boundary from the current source.
 if(key==='backward'){
  const end=reenter(text,active,lang);
  if(end!==undefined)return move(key,'回到公式',end);
 }
 const t=scope(text,active,lang)?.tree;
 if(!t)return;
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
module.exports={reenter,displayExit,inlineExit,resumeField,scope,preview,choices,validate,jump,holes,marker};
