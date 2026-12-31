'use strict';
// TextEditor.insertSnippet starts a new session. Carry untouched later
// fields in the same versioned edit. Never select a range and then issue
// an unversioned insert command against whichever editor now has focus.
function linear({insert,tabstops}){
 return tabstops.length>1&&tabstops.at(-1).to===insert.length&&
  tabstops.every((s,i)=>!s.link&&s.index.length===1&&s.index[0]===i&&(!i||tabstops[i-1].to<=s.from));
}
function fields(parts){
 let insert='';
 const tabstops=[];
 const stop=()=>tabstops.push({from:insert.length,to:insert.length,index:[tabstops.length]});
 for(const part of parts)part===null?stop():insert+=part;
 stop();
 return {insert,tabstops};
}
// A refused insertion may have carried later fields from a parent. Only
// plain, empty stops can be reconstructed from a sequence of typed Tabs.
function emptyParts(template){
 if(!linear(template))return;
 const parts=[];
 let start=0;
 for(const s of template.tabstops.slice(0,-1)){
  if(s.from!==s.to)return;
  parts.push(template.insert.slice(start,s.from),null);
  start=s.to;
 }
 return [...parts,template.insert.slice(start)];
}
function locate(parent,text,from,to){
 if(!parent||from<parent.from)return;
 const {insert,tabstops}=parent.template;
 // Account for text typed in earlier fields without relocating by search.
 const end=text.length-parent.trailing;
 const cut=insert.length-(end-to);
 if(cut<0||cut>insert.length||text.slice(to,end)!==insert.slice(cut)||
    !text.startsWith(insert.slice(0,tabstops[0].from),parent.from))return;
 const current=tabstops.findIndex(s=>s.to===cut);
 if(current<0||from<parent.from+tabstops[0].from)return;
 return {current,cut,insert,tabstops};
}
// Materialize pending symbols and the next caret in one native edit.
// Preserve a following empty argument only if its stop matches exactly.
function finish(parent,text,end,edits){
 if(!edits.length)return;
 const from=edits[0].from;
 const match=locate(parent,text,from,end);
 if(!match)return;
 const tail=match.insert.slice(match.cut);
 const next=match.tabstops[match.current+1];
 const advance=tail==='}{}'&&match.current===match.tabstops.length-3&&
  next.from===match.cut+2&&next.to===next.from;
 if(!advance&&(match.current!==match.tabstops.length-2||!/^[}\])]{1,32}$/.test(tail)))return;
 let value='',at=from;
 for(const e of edits){
  if(e.from<at||e.to<e.from||e.to>end)return;
  value+=text.slice(at,e.from)+e.value;
  at=e.to;
 }
 value+=text.slice(at,end);
 if(advance)return {from,to:end+tail.length,value:value+'}{',afterStop:'}'};
 return {from,to:end+tail.length,value:value+tail};
}
function join(parent,child,text,from,to){
 if(!linear(child))return;
 let match=locate(parent,text,from,to),closing='';
 // Paired parentheses typed inside the field belong before the unchanged
 // outer tail. Carry them along with the remaining fields.
 if(!match&&parent){
  let left=text.slice(Math.max(parent.from,from-256),from);
  while(closing.length<12&&/^[)\]]$/.test(text[to+closing.length]||'')){
   const open=text[to+closing.length]===')'?'(':'[';
   const at=left.lastIndexOf(open);
   if(at<0||/[()[\]]/.test(left.slice(at+1)))return;
   left=left.slice(0,at);
   closing+=text[to+closing.length];
   match=locate(parent,text,from,to+closing.length);
   if(match)break;
  }
 }
 if(!match||match.cut===match.insert.length)return;
 const {current,cut,insert,tabstops}=match;
 const tail=tabstops.slice(current+1);
 const stops=child.tabstops.slice();
 // Only the outer session needs an exit. Never discard a selected value.
 const last=stops.at(-1);
 if(last.from===last.to)stops.pop();
 const shift=child.insert.length+closing.length-cut;
 for(const s of tail)stops.push({...s,from:s.from+shift,to:s.to+shift,index:[stops.length]});
 return {insert:child.insert+closing+insert.slice(cut),tabstops:stops};
}
module.exports={fields,emptyParts,finish,join,linear,locate};
