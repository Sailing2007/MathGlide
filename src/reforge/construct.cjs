'use strict';
// R01, R04–07, R10–12. Source ranges authorize wrapping, not re-expansion.
const {layoutAt}=require('./layout.cjs');
const {binders,read,domain}=require('./read.cjs');
const {plan}=require('./notation.cjs');
const patterns=new Map(['fr','rt'].map(name=>[name,plan('$'+name+'$',name.length+1).parts]));
function address(text,tree,lo,hi,op){
 if(tree.layout||tree.atoms.some(a=>a.opaque||binders.has(a.kind)||/^(begin|le|ge|pm)$/.test(a.kind)))return;
 const field=tree.fields.findLast(f=>f.from<=lo&&hi<=f.to);
 if(!field||!['formula','num','den','radicand','top','bottom','body'].includes(field.role))return;
 // A command may not select half a control word, a bare script or half a pair.
 const start=field.items.findIndex(a=>a.from===lo);
 const last=field.items.findIndex(a=>a.to===hi);
 if(lo!==hi){
  if(start<0||last<start||!read('$'+text.slice(lo,hi)+'$',1))return;
  return lo;
 }
 if(field.from===hi&&field.to===hi)return hi;
 if(last<0||field.to!==hi&&(field.role!=='formula'||text.slice(hi,field.to).trim()))return;
 // Ignore display padding outside the expression, never inside it.
 const startAt=field.role==='formula'?field.from+text.slice(field.from,hi).search(/\S/):field.from;
 const content=text.slice(startAt,hi);
 if(/[\r\n]/.test(content))return;
 // Delimiters between top-level atoms only. Never inspect nested arguments.
 let from=startAt;
 for(let i=0;i<=last;i++){
  const before=i?field.items[i-1].to:startAt;
  const gap=text.slice(before,field.items[i].from);
  if(!/^[ \t]*(?:[=+,\-<>]|\\(?:leq?|geq?|neq?|approx|equiv|sim|to))?[ \t]*$/.test(gap))return;
  if(/[=,<>\\]/.test(gap)||op==='fr'&&/[+-]/.test(gap))from=field.items[i].from;
 }
 while(/[ \t]/.test(text[from]))from++;
 return from;
}
function prepare(text,anchor,active,lang,op,fresh=false){
 if(![anchor,active].every(n=>Number.isInteger(n)&&n>=0&&n<=text.length))return;
 if(op==='write')return anchor===active?plan(text,active,lang):undefined;
 if(!patterns.has(op))return;
 const lo=Math.min(anchor,active),to=Math.max(anchor,active);
 if(fresh&&lo===to&&text.slice(lo-1,lo+1)==='$$'){
  const probe=read(text.slice(0,lo)+'x'+text.slice(lo),lo,lang);
  if(probe?.from===lo&&probe.to===lo+1)return {from:lo,to,parts:patterns.get(op).slice()};
 }
 const layout=layoutAt(text,to,lang);
 if(layout){
  const {cell}=layout;
  if(!cell||lo<cell.lo||to>cell.end||!domain(text,to,lang))return;
  const from=cell.empty?lo:cell.lo+text.slice(cell.lo,cell.end).search(/\S/);
  if(lo<from||cell.empty&&lo!==to)return;
  if(cell.empty)return {from:lo,to,parts:patterns.get(op).slice()};
  const local=text.slice(from,cell.end);
  if(local.includes('\\begin')||local.includes('$'))return;
  const shift=from-1;
  const change=prepare('$'+local+'$',anchor-shift,active-shift,lang,op);
  if(change)return {...change,from:change.from+shift,to:change.to+shift};
  return;
 }
 const tree=read(text,to,lang);
 if(!tree||lo<tree.from||to>tree.to)return;
 const from=address(text,tree,lo,to,op);
 if(from===undefined||tree.holes.some(p=>from<p&&p<to))return;
 const parts=patterns.get(op).slice();
 if(from!==to)parts[parts.indexOf(null)]=text.slice(from,to);
 const result=text.slice(0,from)+parts.join('')+text.slice(to);
 if(!read(result,from,lang))return;
 return {from,to,parts};
}
module.exports={prepare};
