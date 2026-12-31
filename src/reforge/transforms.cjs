'use strict';
const legacy=require('./targets.cjs');
const {binders,read}=require('./read.cjs');
// Stable internal identifiers. The picker accepts names, not these IDs.
const forms=[
 ['sqrt','根号','r','s'],['vec','向量','v','w'],
 ['hat','帽子','h','i'],['overline','上划线','n','t']
];
const verbs={'+':'加','-':'拆','=':'换成'};
function describe(action,verb,name,label){
 return {...action,verb,name,title:verbs[verb]+label,alias:[name,label,verbs[verb]+label]};
}
function forward(t,text,p){
 // Only advance from an object boundary. A following sign must introduce
 // exactly one local operand. Don't cross a relation, cell or delimiter.
 const f=t.fields.findLast(x=>x.from<=p&&p<x.to);
 if(!f)return;
 const a=f.items.find(x=>x.from===p||x.scripts.some(s=>s.open!==undefined?s.open-1===p:s.from-1===p)||
   (x.from>p&&/^[ \t]*[+-]?[ \t]*$/.test(text.slice(p,x.from))));
 if(!a||a.opaque||binders.has(a.kind)||/^(begin|cdot|times|le|ge)$/.test(a.kind))return;
 if(a.from>p&&p!==f.from&&!f.items.some(x=>x.to===p)&&!/[+\-]/.test(text[p]))return;
 // A digit in a multi-digit number is not an independent stop.
 if(a.kind==='letter'&&/\d/.test(text[a.from])&&/\d/.test(text[a.to]||''))return;
 return a.to;
}
function choices(text,anchor,active,lang='markdown',back){
 const out=legacy.choices(text,anchor,active,lang,back);
 const t=read(text,active,lang);
 const lo=Math.min(anchor,active),hi=Math.max(anchor,active);
 if(!t||lo<t.from||hi>t.to)return out;
 function offer(key,from,to,insert,b,verb,name,label){
  const source=text.slice(0,from)+insert+text.slice(to);
  const preview=(source.slice(Math.max(0,b-24),b)+'▏'+source.slice(b,b+18)).replace(/\s+/g,' ');
  const item={key,kind:verb?'修改':'移动',a:b,b,preview,title:label};
  if(verb)item.patch={from,to,insert};
  out.push(verb?describe(item,verb,name,label):item);
 }
 const atom=t.atoms.find(x=>x.to===hi&&(lo===hi||x.from===lo));
 const unary=forms.find(x=>x[0]===atom?.kind);
 const root=out.find(x=>x.key==='r');
 if(root){
  const {from,to}=root.patch;
  for(const [name,label,key] of forms.slice(1)){
   const value='\\'+name+'{'+text.slice(from,to)+'}';
   offer(key,from,to,value,from+value.length,'+',name,label);
  }
 }
 if(unary&&!atom.degree&&!atom.scripts.length&&atom.args[0].items.length){
  const a=atom.args[0];
  if(unary[0]!=='sqrt'&&t.fields.some(f=>f.from===atom.from&&f.to===hi)){
   const value=text.slice(a.from,a.to);
   offer('m',atom.from,hi,value,atom.from+value.length,'-',unary[0],unary[1]);
  }
  for(const [name,label,,key] of forms)if(name!==atom.kind)
   offer(key,atom.from+1,atom.from+1+atom.kind.length,name,hi+name.length-atom.kind.length,'=',name,label);
 }
 if(lo===hi&&!out.some(x=>x.key==='l')){
  const b=forward(t,text,hi);
  if(b>hi)offer('l',hi,hi,'',b,null,null,'前进到对象末尾');
 }
 return out.map(x=>{
  if(x.key==='r')return describe(x,'+','sqrt','根号');
  if(x.key==='u')return describe(x,'-','sqrt','根号');
  if(x.key==='b'&&atom.kind==='pair')return describe(x,'=',atom.open.endsWith('[')?'paren':'bracket',x.title.slice(2));
  if(x.key==='b')return atom.kind==='frac'?describe(x,'=','binom','二项式'):describe(x,'=','frac','分式');
  return x;
 });
}
module.exports={choices,validate:legacy.validate,forms};
