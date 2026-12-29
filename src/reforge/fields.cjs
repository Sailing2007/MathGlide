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
function join(parent,child,text,from,to){
 if(!linear(child))return;
 let match=locate(parent,text,from,to),closing='';
 // Paired parentheses typed inside the field belong before the unchanged
 // outer tail. Preserve them and keep the child exit inside the pair.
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
 // When the final value already reaches the exit, Tab goes straight on.
 const last=stops.at(-1);
 if(last.from===last.to&&stops.at(-2).to===last.from)stops.pop();
 const shift=child.insert.length+closing.length-cut;
 for(const s of tail)stops.push({...s,from:s.from+shift,to:s.to+shift,index:[stops.length]});
 return {insert:child.insert+closing+insert.slice(cut),tabstops:stops};
}
module.exports={fields,join,linear,locate};
