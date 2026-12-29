'use strict';
// Recover native field order from literal template fragments. These rules
// only authorize navigation, never edits or execution of snippet functions.
function compile(snippets){
 const rules=[];
 for(const s of snippets){
  if(!s.options.mode.inMath()||typeof s.replacement==='function')continue;
  const {insert,tabstops}=s.replacement.applyInsert();
  if(tabstops.length<2||tabstops.some((t,i)=>t.index.length!==1||i&&tabstops[i-1].to>t.from))continue;
  const gaps=tabstops.map((t,i)=>insert.slice(i?tabstops[i-1].to:0,t.from));
  if(!gaps.some(g=>g.trim())||tabstops.at(-1).to!==insert.length)continue;
  const add=parts=>rules.push({gaps:parts,order:tabstops.map(t=>t.index[0]),weight:parts.join('').length});
  add(gaps);
  // Typing the same integral with ** can omit either side's source space.
  if(gaps.some(g=>g.startsWith(' \\cdot \\mathrm{d}'))){
   for(const dot of ['\\cdot ',' \\cdot','\\cdot'])
    add(gaps.map(g=>g.replace(' \\cdot ',dot)));
  }
 }
 return rules.sort((a,b)=>b.weight-a.weight);
}
function boundary(text,start,token){
 const stack=[];
 for(let i=start;i<=text.length;i++){
  if(!stack.length&&(token?text.startsWith(token,i):i===text.length))return i;
  const ch=text[i];
  if(ch==='\\'){if(!stack.length&&text[i+1]==='\\')return;i++;continue;}
  if(!stack.length&&ch==='&')return;
  if('([{'.includes(ch))stack.push(ch);
  if(')]}'.includes(ch)&&stack.pop()!=='([{'[')]}'.indexOf(ch)])return;
 }
}
function recover(text,rule){
 const {gaps,order}=rule;
 if(!text.startsWith(gaps[0])||!text.endsWith(gaps.at(-1)))return;
 let p=gaps[0].length;
 const stops=new Map(),values=new Map();
 for(let i=1;i<gaps.length;i++){
  const token=gaps[i];
  let end;
  if(token)end=boundary(text,p,token);
  else if(i===gaps.length-1){
   if(boundary(text,p,'')!==text.length)return;
   end=text.length;
  }else{
   // Only a previously bound mirror can split adjacent fields (aT in T(n)=aT(n/b)+f(n)).
   const mirror=values.get(order[i]);
   if(!mirror||!gaps[i+1])return;
   end=boundary(text,p,mirror+gaps[i+1]);
   if(end===undefined){
    // A manually changed mirror leaves the adjacent split unknown.
    end=boundary(text,p,gaps[i+1]);
    if(end===undefined)return;
    p=end+gaps[++i].length;
    continue;
   }
  }
  if(end===undefined)return;
  if(!stops.has(order[i-1])){
   stops.set(order[i-1],end);
   values.set(order[i-1],text.slice(p,end));
  }
  p=end+token.length;
 }
 if(p!==text.length)return;
 stops.set(order.at(-1),p);
 return stops;
}
function target(rules,text,at,forward){
 if(!rules||text.length>4096||/[%$#]/.test(text))return;
 let best,weight=-1;
 for(const rule of rules){
  if(rule.weight<weight)break;
  const stops=recover(text,rule);
  if(!stops)continue;
  for(const [index,end] of stops){
   if(end!==at)continue;
   const dest=stops.get(index+(forward?1:-1));
   if(dest===undefined||(forward?dest<=at:dest>=at))continue;
   if(best!==undefined&&best!==dest)return;
   best=dest;weight=rule.weight;
  }
 }
 return best;
}
module.exports={compile,target};
