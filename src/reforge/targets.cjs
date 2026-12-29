'use strict';
// No parsing during ordinary typing. Derive ALL visible actions from one tree,
// then re-read the chosen edit only. No shortcuts depend on a learned ranking.
const {read}=require('./read.cjs');
const scriptNames={_:'下标','^':'上标'};
const argumentNames={degree:'根指数',body:'括号内',num:'分子',den:'分母',radicand:'根号内',top:'上项',bottom:'下项',...scriptNames};
const binder=/^(sum|prod|int|lim)$/;
const wrapUnsafe=/\\(?:sum|prod|int|lim|begin|end)(?![a-zA-Z])/;
const hint=(s,a,b=a)=>{
 const clip=(start,end)=>s.slice(Math.max(start,0),end).replace(/\s+/g,' ');
 return clip(a-18,a)+(a===b?'▏':'【'+clip(a,Math.min(b,a+30))+(b-a>30?'…':'')+'】')+clip(b,b+18);
};
function choices(text,anchor,active,lang='markdown',back){
 if(![anchor,active].every(p=>Number.isInteger(p)&&p>=0&&p<=text.length))return [];
 const t=read(text,active,lang),lo=Math.min(active,anchor),hi=Math.max(active,anchor);
 if(!t||lo<t.from||hi>t.to)return [];
 const empty=lo===hi;
 const list=[];
 function offer(key,title,a,b=a,patch){
  if(!patch&&a===anchor&&b===active)return;
  const source=patch?text.slice(0,patch.from)+patch.insert+text.slice(patch.to):text;
  const kind=patch?'修改':a===b?'移动':'选中';
  list.push({key,title,kind,preview:hint(source,Math.min(a,b),Math.max(a,b)),a,b,patch});
 }
 const move=(key,title,at)=>offer(key,title,at);
 const edit=(key,title,from,to,insert,at=from+insert.length)=>offer(key,title,at,at,{from,to,insert});
 const ends=x=>x.to===hi&&(empty||x.from===lo);
 const atom=t.atoms.find(ends);
 const targets=t.fields.filter(f=>f.from<=lo&&hi<=f.to&&argumentNames[f.role]);
 const field=targets.at(-1);
 if(empty){
  // A step can only move right. Close consecutive braces, or cross the
  // separator of a fraction at the end of its numerator. Never skip an operand.
  let pos=hi;
  while(t.closers.has(pos)){
   const f=t.closers.get(pos);
   if(f.owner.args.length===2&&f.owner.args[0]===f)break;
   if(f.role==='degree'){pos=f.owner.args[0].to;break;}
   if(f.role==='body'){pos=f.after;break;}
   pos++;
   if(scriptNames[f.role]&&pos<f.owner.to){pos=f.owner.to;break;}
  }
  const paired=t.atoms.find(x=>x.args.length===2&&x.from<hi&&hi<=x.to);
  const [first,last]=paired?.args??[];
  let other;
  if(paired){
   if(hi===paired.to||first.from<=hi&&hi<=first.to)other=last;
   else if(last.from<=hi&&hi<=last.to)other=first;
  }
  if(pos!==hi)move('l','退出当前层',pos);
  else if(first&&hi===first.to)move('l','前进到'+argumentNames[last.role]+'末尾',last.to);
  if(other&&!list.some(x=>x.b===other.to))move('d','到'+argumentNames[other.role]+'末尾',other.to);
  for(const [key,dir] of [['o',1],['p',-1]]){
   const arr=t.holes;
   const dest=dir===1?(arr.find(x=>x>hi)??(hi===t.to?arr[0]:undefined)):
    (arr.findLast(x=>x<hi)??(hi===t.from?arr.at(-1):undefined));
   if(dest!==undefined)move(key,(dir===1?'下一空位':'上一空位')+' · '+argumentNames[t.closers.get(dest).role],dest);
  }
  if(atom&&!binder.test(atom.kind)&&!atom.opaque&&atom.kind!=='begin'){
   for(const [key,side] of [['j','_'],['k','^']]){
    const s=atom.scripts.find(f=>f.role===side);
    if(!s)continue;
    const label='继续'+scriptNames[side];
    if(s.from===s.to)continue;
    if(s.close!==undefined)move(key,label,s.to);
    else edit(key,label+'，补花括号',s.from,s.to,'{'+text.slice(s.from,s.to)+'}',s.to+1);
   }
  }
 }
 // Existing selection takes priority. Never silently extend it.
 const aligned=t.fields.find(f=>f.role!=='layout'&&!(f.role==='formula'&&t.layout)&&
  f.items.some(x=>x.from===lo)&&f.items.some(x=>x.to===hi));
 const whole=t.fields.find(f=>f.to===hi&&f.from!==hi&&!f.relation&&
   (['num','den','radicand','top','bottom','body'].includes(f.role)||f.role==='formula'&&!t.layout)&&
   f.items[0]?.from===f.from&&f.items.at(-1)?.to===hi);
 const start=empty?whole?.from:aligned?lo:undefined;
 if(start!==undefined&&!wrapUnsafe.test(text.slice(start,hi))){
  edit('r','包根号 · '+(empty?(argumentNames[whole.role]||'整式'):'选区'),start,hi,'\\sqrt{'+text.slice(start,hi)+'}');
 }
 if(atom?.kind==='sqrt'&&!atom.degree&&!atom.scripts.length&&atom.args[0].items.length&&
  t.fields.some(f=>f.from===atom.from&&f.to===hi)){
  const a=atom.args[0];
  edit('u','拆除根号',atom.from,hi,text.slice(a.from,a.to));
 }
 if(atom?.kind==='pair'&&['(','[','\\left(','\\left['].includes(atom.open)){
  const body=atom.args[0],square=atom.open.endsWith('[');
  const value=text.slice(atom.from,body.from-1)+(square?'(':'[')+text.slice(body.from,body.after-1)+
   (square?')':']')+text.slice(body.after,hi);
  edit('b',square?'换成圆括号':'换成方括号',atom.from,hi,value,hi);
 }
 if(atom&&['frac','binom'].includes(atom.kind)){
  const name=atom.kind==='frac'?'binom':'frac';
  edit('b','换成 '+name,atom.from+1,atom.from+1+atom.kind.length,name,hi+name.length-atom.kind.length);
 }
 if(field&&field.to>field.from&&(field.from!==lo||field.to!==hi))
  offer('a','选中'+argumentNames[field.role],field.from,field.to);
 const parents=t.atoms.filter(x=>x.from<=lo&&hi<=x.to&&(x.from!==lo||x.to!==hi));
 const ambiguous=empty&&parents.some(x=>x.from===hi)&&parents.some(x=>x.to===hi);
 if(!ambiguous&&parents.length){
  const parent=parents[0];
  const duplicate=list.findIndex(x=>x.key==='a'&&x.a===parent.from&&x.b===parent.to);
  if(duplicate>=0)list.splice(duplicate,1);
  offer('e','选中外层对象',parent.from,parent.to);
 }
 if(back)offer('z','返回上次位置',back.anchor,back.active);
 return list;
}
function validate(text,anchor,active,lang,action){
 const p=action.patch;
 if(!p)return true;
 const before=read(text,active,lang);
 const result=text.slice(0,p.from)+p.insert+text.slice(p.to);
 const after=read(result,action.b,lang);
 return !!(before&&after&&before.from===after.from&&after.to===before.to+p.insert.length-(p.to-p.from));
}
module.exports={choices,validate};
