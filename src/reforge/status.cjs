'use strict';
// R15. Never put hint text or preview decorations in the document.
const {forms}=require('./notation.cjs');
const {position}=require('./layout.cjs');
const {read}=require('./read.cjs');
const {parameterLabels}=require('../snippets/parameterLabels.ts');
const labels={
 fr:['分子','分母'],rt:['根号内'],sum:['下限','上限','求和项'],
 int:['下限','上限','被积式'],pm:['第 1 格','第 2 格','第 3 格','第 4 格']
};
// Only inspect static built-ins. Function replacements are command-only.
function guides(snippets){
 const map=new Map();
 for(const s of snippets){
  if(!s.options.mode.inMath()||typeof s.replacement==='function')continue;
  const name=s.description.split(' | ')[0];
  const count=new Set(s.replacement.applyInsert().tabstops.map(t=>t.index[0])).size-1;
  if(count<1)continue;
  const list=parameterLabels.get(name);
  map.set(name,list??Array.from({length:count},(_,i)=>count===1?'内容':'第 '+(i+1)+' 项'));
 }
 return map;
}
function shape(name,index=0){
 const m=/^(mat|pmat|det|cases|align|chain|gather|af)([1-9])(?:x([1-9]))?$/.exec(name);
 if(!m)return '';
 const [,kind,r,c]=m,rows=Number(r),cols=Number(c||r);
 if(c&&(!['mat','pmat'].includes(kind)||rows===cols))return '';
 if(['mat','pmat','det'].includes(kind))
  return name+'  '+rows+' × '+cols+'  【第 '+(1+Math.floor(index/cols))+' 行 第 '+(1+index%cols)+' 列】';
 const roles={align:'左侧 右侧',chain:'起始式 逐行填右侧',cases:'表达式 条件',af:'手动对齐',gather:'居中公式'};
 if(kind==='chain'&&index>0)return name+'  '+rows+' 行  【第 '+index+' 行右侧】';
 if(kind==='gather'||kind==='af')return name+'  '+rows+' 行  【第 '+(index+1)+' 行】';
 const row=1+Math.floor(index/2);
 return name+'  '+rows+' 行  第 '+row+' 行  '+roles[kind].split(' ').map((s,i)=>i===index%2?'【'+s+'】':s).join(' ');
}
function guide(name,index,map=parameterLabels){
 const list=Object.hasOwn(labels,name)?labels[name]:map.get(name);
 if(!list)return shape(name,index);
 if(index>=list.length)return '';
 if(list.length>5)return name+'  【'+list[index]+'】 共 '+list.length+' 项';
 return name+'  '+list.map((s,i)=>i===index?'【'+s+'】':s).join(' ');
}
function shorthand(head,frame,map=parameterLabels){
 head=head.split(/[\n&]/).at(-1);
 if(head.length>512)return '';
 const limit=/(?:^|[=(\s])(sum|int) \S+ \{\}(?: |$)/.exec(head);
 if(limit)return guide(limit[1],2)+' · 上限已省略';
 const code=/(?<![a-zA-Z0-9_\\])([a-zA-Z][a-zA-Z0-9]*)$/.exec(head)?.[1];
 if(code&&!forms.has(code)){
  const direct=guide(code,0,map);
  if(direct)return direct;
 }
 if(frame&&head.includes(' ')){
  const current=frame(head);
  if(current&&!forms.has(current.code))return guide(current.code,current.index);
 }
 const raw=require('./greek.cjs').normalize(head).replace(/\{\}/g,'?').split(/[{}\n&]/).at(-1).trimStart();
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
function hint(text,at,b,state={},layout){
 if(!b||!b.closed||b.inner_start>at||b.inner_end<at||b.inner_end-b.inner_start>8192)return '';
 const source=text.slice(b.inner_start,b.inner_end),p=at-b.inner_start;
 if(state.modulePlan&&!layout){
  const step=require('./modules.cjs').hint(source.slice(0,p),(code,i)=>guide(code,i,state.guides),state.modules);
  if(step){
   const code=state.nested?.(text,at);
   if(step.includes('/')&&code){
    const action=code==='script'?'下标':code==='call'||code==='postfix'?'本行短写':code;
    return step.split(' · Tab ')[0]+' · Tab 先展开'+action;
   }
   return step;
  }
 }
 if(state.auto&&source.includes('(')){
  const start=layout?.cell?layout.cell.lo-b.inner_start:0;
  const left=Math.max(start,p-1024);
  const call=require('./calls.cjs').scan(source,left+source.slice(left,p).search(/\S|$/),p).active;
  if(call?.code.startsWith('.u')){
   const copies=require('./copies.cjs'),cell=layout?.cell;
   const start=b.inner_start+call.arg-call.code.length-1;
   if(!cell||!copies.change(text,start,cell.to,state.doc?.languageId,call.code,'x'))return '';
   return '上一行 · 替换'+copies.changes.get(call.code)+'  ·  ) 结束';
  }
  if(call&&call.index<forms.get(call.code).length-1)return guide(call.code,call.index)+'  ·  '+(call.index<forms.get(call.code).length-2?', 下一项':') 结束');
 }
 if(state.auto&&text[at-1]==='.'){
  const help=require('./postfix.cjs').suggestions(text,at,state.doc?.languageId,state.frame);
  if(help)return help;
 }
 const short=shorthand(source.slice(0,p),state.frame,state.guides);
 if(short)return short;
 const fieldHint=state.fieldHint?.(text,at,at);
 if(fieldHint)return fieldHint;
 if(layout?.cell){
  const {cell,env}=layout;
  const local=text.slice(cell.lo,cell.end);
  const inner=at>=cell.lo&&at<=cell.end&&!local.includes('\\begin')?inside(local,at-cell.lo):'';
  if(inner)return inner;
  const options=state.auto&&cell.row>0&&require('./copies.cjs').suggestions(text,at,state.doc?.languageId,cell);
  return position(env,cell)+(options?' · '+options:'');
 }
 return inside(source,p);
}
function inside(source,p){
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
module.exports={create,hint,shorthand,labels,guides,guide,shape};
