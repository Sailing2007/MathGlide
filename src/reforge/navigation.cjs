'use strict';
const {plan}=require('./plan.cjs');
const {scope,preview,holes}=require('./actions.cjs');
const last=r=>r.trace.at(-1).item;
const order='rubjkdpolzaevhnmwitscfgxyq';
function view(s,path,mode='compact'){
 const current=path?plan(s,path):undefined;
 if(path&&!current)return;
 const results=(current?.next??s.items).map(x=>plan(s,path+x.key)).filter(Boolean);
 const wider=results.filter(x=>['e','a'].includes(last(x).key))
  .sort((a,b)=>(a.action.b-a.action.a)-(b.action.b-b.action.a))[0];
 const sorted=results.filter(x=>x!==wider).sort((a,b)=>order.indexOf(last(a).key)-order.indexOf(last(b).key));
 const all=sorted.map(result=>{
  const x=last(result);
  return {label:(x.verb?x.verb+' ':'')+x.title,description:x.name?'\\'+x.name:x.kind,detail:x.preview,result};
 });
 const at=s.active;
 const original=preview(s.text,scope(s.text,at,s.lang).tree,s.anchor,at);
 const top={label:current?'确认当前预览':'起点 · 输入名称或选动作',
   description:wider?'→ '+last(wider).title:'',detail:current?.action.preview??original.replace(/\s+/g,' '),result:current};
 const compact=!['group','flat'].includes(mode);
 const extra=all.filter(x=>!('rubjkdpolzae'.includes(last(x.result).key))&&(!compact||last(x.result).verb!=='-'));
 const entries=[top,...all.filter(x=>!extra.includes(x))];
 if(extra.length&&compact){
  top.folder=true;
  top.label=current?'Enter 确认  ·  空格 更多结构 ›':'空格 更多结构  ›  或直接搜索';
 }else if(extra.length){
  const dir={label:'更多结构  ›',description:'向量、帽子、上划线等',detail:'Enter 展开，或直接输入名称',folder:true};
  entries.splice(entries.findLastIndex(x=>x.result&&last(x.result).verb)+1||1,0,dir);
 }
 let indexed;
 function targets(word){
  const state=current?.trace.at(-1)??s;
  if(state.anchor!==state.active||path.length>=8)return [];
  // The open preview holds an immutable snapshot. List targets once and
  // only revalidate the chosen path when that row receives focus.
  indexed??=holes(state.text,state.active,s.lang).filter(x=>
   state.text!==s.text||s.anchor!==s.active||x.b!==s.active);
  const list=indexed.filter(x=>!word||String(x.number)===word||x.role.includes(word));
  const hits=list.slice(0,24).map(item=>{
   let result;
   return {label:item.title,detail:item.preview,alwaysShow:true,
    get result(){return result??=plan(s,path+item.key);}};
  });
  if(hits.length>1||list.length>24)hits.unshift({label:'空位 '+list.length+' 处 · ↑↓ 选择或用 ?编号'+(list.length>24?'（前 24 项）':''),alwaysShow:true});
  return hits;
 }
 return {current,wider,all,extra,targets,entries:mode==='flat'?[top,...all]:entries};
}
function filter(page,q,folder=false){
 const source=folder&&!q?page.extra:page.all;
 if(!q)return folder?[{label:'← 返回上层',up:true},...source]:page.entries;
 q=q.toLowerCase().trim();
 if(/^(?:[?？]|空位|空)/.test(q))return page.targets(q.replace(/^(?:[?？]|空位|空)/,''));
 const op=['+','-','='].includes(q[0])?q[0]:'';
 const word=q.slice(op.length).replace(/^\\/,'');
 if(!op&&!word)return [];
 const hits=source.filter(entry=>{
  const x=last(entry.result);
  return (!op||x.verb===op)&&(x.alias||[x.title]).some(s=>/^[a-z]+$/.test(word)?s.startsWith(word):s.toLowerCase().includes(word));
 }).map(x=>({...x,alwaysShow:true}));
 // Never confirm an ambiguous query from the first row.
 if(hits.length>1)hits.unshift({label:'匹配 '+hits.length+' 项 · 请选择动作',alwaysShow:true});
 return hits;
}
module.exports={view,filter};
