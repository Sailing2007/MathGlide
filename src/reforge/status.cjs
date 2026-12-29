'use strict';
// R15. Never put hint text or preview decorations in the document.
const {forms}=require('./notation.cjs');
const {read}=require('./read.cjs');
const {parameterLabels}=require('../snippets/parameterLabels.ts');
const labels={
 fr:['分子','分母'],rt:['根号内'],sum:['下限','上限','求和项'],
 int:['下限','上限','被积式'],pm:['第 1 格','第 2 格','第 3 格','第 4 格']
};
function guide(name,index){
 const list=Object.hasOwn(labels,name)?labels[name]:parameterLabels.get(name);
 if(!list||index>=list.length)return '';
 return name+'  '+list.map((s,i)=>i===index?'【'+s+'】':s).join(' ');
}
function shorthand(head,frame){
 head=head.split(/[\n&]/).at(-1);
 if(head.length>512)return '';
 const code=/(?<![a-zA-Z0-9_\\])([a-zA-Z]+)$/.exec(head)?.[1];
 if(code&&parameterLabels.has(code)&&!forms.has(code))return guide(code,0);
 if(frame&&head.includes(' ')){
  const current=frame(head);
  if(current&&!forms.has(current.code))return guide(current.code,current.index);
 }
 const raw=head.split(/[{}\n&]/).at(-1).trimStart();
 const first=/(?:^|[+=(,\-]) *(fr|rt|sum|int|pm)(?= |$)/.exec(raw);
 if(!first)return '';
 const words=raw.slice(first.index+first[0].length-first[1].length).split(' ');
 if(words.length>64)return '';
 const stack=[];
 for(const [i,w] of words.entries()){
  const top=stack.at(-1);
  if(forms.has(w)){
   if(top)top.slot++;
   stack.push({name:w,slot:0});
  }else{
   if(!top||i<words.length-1&&!w)return '';
   if(i===words.length-1)return guide(top.name,top.slot);
   top.slot++;
  }
  while(stack.length&&stack.at(-1).slot===forms.get(stack.at(-1).name).length-1)stack.pop();
 }
 const last=stack.at(-1);
 return last?guide(last.name,last.slot):'';
}
function hint(text,at,b,frame){
 if(!b||!b.closed||b.inner_start>at||b.inner_end<at||b.inner_end-b.inner_start>8192)return '';
 const source=text.slice(b.inner_start,b.inner_end),p=at-b.inner_start;
 const short=shorthand(source.slice(0,p),frame);
 if(short)return short;
 if(!source.includes('\\')||source.length>1500)return '';
 const tree=read('$'+source+'$',p+1);
 const field=tree?.fields.findLast(f=>f.from<=p+1&&p+1<=f.to);
 if(!field?.owner)return '';
 const kind=field.owner.kind;
 if(field.role==='degree')return 'sqrt  【根指数】 根号内';
 if(['int','sum'].includes(kind)&&['_','^'].includes(field.role))return guide(kind,field.role==='_'?0:1);
 const entry={num:['fr',0],den:['fr',1],radicand:['rt',0]}[field.role];
 return entry?guide(...entry):'';
}
function create(v,ctx){
 const item=v.window.createStatusBarItem('ultraSnips.reforge.guide',v.StatusBarAlignment.Left,110);
 item.name='MathGlide · 数学输入提示';
 let base='',preview='',notice='',timer,shown='';
 function draw(){
  const next=preview||notice||base;
  if(shown===next)return;
  shown=next;
  if(!next){item.hide();return;}
  item.text='MathGlide  '+next;
  item.show();
 }
 ctx.subscriptions.push(item,{dispose(){clearTimeout(timer);}});
 return {
  guide(text){base=text;draw();},
  preview(text){preview=text;draw();},
  clear(){clearTimeout(timer);notice=base=preview='';draw();},
  message(text,ms=1800){
   clearTimeout(timer);notice=text;draw();
   timer=setTimeout(()=>{notice='';draw();},ms);
  }
 };
}
module.exports={create,hint,shorthand,labels};
