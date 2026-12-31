'use strict';
const {read}=require('./read.cjs');

// Menu keys are internal. The public names and aliases are searchable.
function edit(key,title,alias,from,to,insert,verb='+',at=from+insert.length){
 return {key,title,alias,verb,name:alias[0],kind:'修改',patch:{from,to,insert},a:at,b:at};
}
function size(text,atom,spaces){
 const body=atom.args[0],start=atom.from,end=body.after;
 const enlarged=atom.open.startsWith('\\left');
 const raw=text.slice(body.from,body.to);
 const left=spaces&&!/^\s/.test(raw)?' ':'',right=spaces&&!/\s$/.test(raw)?' ':'';
 const open=atom.open.at(-1),close=text[end-1];
 // Preserve scripts on the pair, including primes, and all internal whitespace.
 const value=enlarged?open+raw+close:'\\left'+open+left+raw+right+'\\right'+close;
 return edit('q',enlarged?'恢复普通括号':'放大括号',['left','right','size','括号大小','放大','还原'],start,end,value,'=');
}
const crossesLayout=raw=>/&|\\\\|\\(?:begin|end)\b/.test(raw);
const pair=a=>a.kind==='pair'&&['(','[','\\left(','\\left['].includes(a.open);
function enlarge(text,at,lang,triggers,spaces){
 if(text[at]!==')'&&text[at]!==']')return;
 const tree=read(text,at,lang),field=tree?.closers.get(at);
 if(!field||field.role!=='body'||!pair(field.owner)||field.owner.open.length!==1)return;
 if(crossesLayout(text.slice(field.from,field.to)))return;
 if(!tree.atoms.some(a=>a.from>=field.from&&a.to<=field.to&&text[a.from]==='\\'&&triggers.has('\\'+a.kind)))return;
 return size(text,field.owner,spaces);
}
function wrappers(text,tree,anchor,active){
 const out=[],lo=Math.min(anchor,active),hi=Math.max(anchor,active),empty=lo===hi;
 const enclosing=tree.atoms.find(a=>pair(a)&&(empty?
  a.from<=lo&&hi<=a.args[0].after:a.from===lo&&(hi===a.to||hi===a.args[0].after)));
 if(enclosing&&!crossesLayout(text.slice(enclosing.from,enclosing.args[0].after)))out.push(size(text,enclosing,false));
 // No selection means the entire equation. Never wrap a row separator,
 // an alignment tab or an incomplete part of a TeX command.
 const line=tree.fields[0];
 const from=empty?line.from+text.slice(line.from,line.to).search(/\S/):lo;
 const to=empty?line.from+text.slice(line.from,line.to).trimEnd().length:hi;
 if(from<tree.from||from>=to||to>tree.to||empty&&tree.layout)return out;
 if(!empty&&!tree.fields.some(f=>f.items.some(x=>x.from===lo)&&f.items.some(x=>x.to===hi)))return out;
 const raw=text.slice(from,to);
 if(crossesLayout(raw))return out;
 const atom=tree.atoms.find(a=>a.from===from&&a.to===to);
 for(const [key,name,label,short] of [
  ['c','boxed','加框','box'],['x','cancel','划消（需 cancel 宏包）','can'],
  ['g','underbrace','下方标注','ubr'],['y','overbrace','上方标注','obr']
 ]){
  if(atom?.kind===name)continue;
  const script=name==='underbrace'?'_{}':name==='overbrace'?'^{}':'';
  const value='\\'+name+'{'+raw+'}'+script;
  out.push(edit(key,label+(empty?' · 整式':' · 选区'),[name,short,label],from,to,value,'+',from+value.length-(script?1:0)));
 }
 if(atom&&['boxed','cancel'].includes(atom.kind)&&atom.args[0].close+1===atom.to&&
    (empty||tree.fields.some(f=>f.from===from&&f.to===to))){
  const body=atom.args[0],box=atom.kind==='boxed';
  out.push(edit('f',box?'去框':'移除划消',[atom.kind,box?'unbox':'uncancel',box?'去框':'移除划消'],from,to,text.slice(body.from,body.to),'-'));
 }
 return out;
}
module.exports={wrappers,enlarge};
