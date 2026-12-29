// Return original editor coordinates, even while a staged operation has
// changed the length of the virtual source. Never move native selections.
function focus(result){
 if(!result)return;
 const {trace}=result;
 const x=trace.at(-1).item;
 let a=x.patch?.from??Math.min(x.a,x.b),b=x.patch?.to??Math.max(x.a,x.b);
 for(let i=trace.length-2;i>=0;i--){
  const p=trace[i].item.patch;
  if(!p)continue;
  const end=p.from+p.insert.length;
  if(b<=p.from)continue;
  if(a>=end){a+=p.to-end;b+=p.to-end;continue;}
  a=Math.min(a,p.from);b=b>end?b+p.to-end:p.to;
 }
 return {a,b,kind:x.patch?'change':a===b?'point':'range'};
}
module.exports={focus};
