'use strict';
// A line is one argument, even when its TeX contains spaces. A bare
// module name opens a child. Only limits may consume a blank line.
const {read,domain}=require('./read.cjs');
const {forms,parse}=require('./notation.cjs');
const greek=require('./greek.cjs');
const {linear}=require('./fields.cjs');
// Reuse only public static codes with ordered, unlinked native fields.
// No catalog replacement function runs when the caret moves.
function compile(snippets){
 const templates=new Map();
 for(const s of snippets){
  if(!s.options.mode.inMath()||typeof s.replacement==='function')continue;
  const code=s.description.split(' | ')[0];
  if(!/^[A-Za-z][A-Za-z0-9]+$/.test(code)||forms.has(code)||templates.has(code))continue;
  if(typeof s.trigger==='string'?s.trigger!==code:s.trigger.exec(code)?.[0]!==code)continue;
  const t=s.replacement.applyInsert();
  if(!linear(t)||t.tabstops.length>65||/[\r\n]/.test(t.insert))continue;
  templates.set(code,t);
 }
 return templates;
}
function fill(t,args){
 if(!t||!linear(t)||t.tabstops.length!==args.length+1)return;
 let value=t.insert;
 for(let i=args.length-1;i>=0;i--){
  const stop=t.tabstops[i];
  value=value.slice(0,stop.from)+args[i]+value.slice(stop.to);
 }
 return value;
}
function spec(code,templates){
 const form=forms.get(code);
 if(form)return {code,count:form.length-1,form};
 const template=templates?.get(code);
 if(template)return {code,template,count:template.tabstops.length-1};
 const matrix=/^(?:p?mat|det)([1-9])(?:x([1-9]))?$/.exec(code);
 if(matrix){
  if(matrix[2]&&(matrix[1]===matrix[2]||code.startsWith('det')))return;
  return {code,count:Number(matrix[1])*Number(matrix[2]||matrix[1])};
 }
 const m=/^(chain|align|cases|gather|af)([1-9])$/.exec(code);
 if(!m)return;
 const n=Number(m[2]);
 return {code,count:m[1]==='chain'?n+1:['gather','af'].includes(m[1])?n:2*n};
}
// Prefer the outermost unfinished module. A later module name is a
// child, even when the caret is back in an earlier argument.
function header(head,templates){
 if(head.length>8192)return;
 for(const m of head.matchAll(/(?:^|[\s=+,(])([A-Za-z][A-Za-z0-9]{1,32})[ \t]*(?=\r?\n|$)/g)){
  const code=m[1];
  if(spec(code,templates))return m.index+m[0].indexOf(code);
 }
}
function lines(input){
 if(input.length>4096||!input.includes('\n'))return;
 const rows=input.split(/\r?\n/).map(s=>s.trim());
 if(rows.length<=96)return rows;
}
function path(rows,templates){
 const stack=[];
 for(const row of rows){
  const current=stack.at(-1);
  if(current)current.index++;
  const item=spec(row,templates);
  if(item)stack.push({...item,index:0});
  if(stack.length>11)return;
  while(stack.length&&stack.at(-1).index===stack.at(-1).count)stack.pop();
  if(!stack.length)return;
 }
 return stack;
}
function hint(head,guide,templates){
 const start=header(head,templates);
 if(start===undefined)return '';
 const codeOnly=head.slice(start);
 if(codeOnly&&!/\s/.test(codeOnly)&&spec(codeOnly,templates)){
  const label=guide(codeOnly,0);
  if(label)return label+' · Tab 填参 · Enter 逐行';
 }
 const rows=lines(codeOnly);
 if(!rows)return '';
 const stack=path(rows.slice(0,-1),templates);
 const item=stack?.at(-1);
 if(!item)return '';
 const {code,index,count}=item;
 const role=code.startsWith('chain')?(index?'第 '+index+' 行右侧':'起始式'):undefined;
 const label=role?code+' 【'+role+'】':guide(code,index);
 const final=index===count-1&&stack.slice(0,-1).every(x=>x.index===x.count);
 const step=final?'Tab 展开':
  /^(sum|int)$/.test(code)&&index<2?'Enter 下一项，留空省略 · Tab 补齐':'Enter 下一项 · Tab 补齐';
 return stack.slice(0,-1).map(x=>x.code+' › ').join('')+label+' · '+(index+1)+'/'+count+' · '+step;
}
function literal(row){
 if(!row||row.length>1024||/[&#%$]|\\\\|\\(?:begin|end)\b/.test(row))return;
 // Keep typed TeX intact. Only discard the separator of a Greek control
 // word before a non-letter. Never reinterpret the payload of a macro.
 let s=row.replace(/\\([A-Za-z]+)\{\}(?![A-Za-z])/g,(raw,name)=>greek.names.has(name)?'\\'+name:raw);
 if(!s.includes('\\')){
  const parts=parse(s);
  if(parts&&!parts.includes(null))s=parts.join('');
 }
 if(s.includes(';'))s=s.replace(/;;?[a-zA-Z]/g,(key,at)=>{
   const value=greek.expand(key);
   return value?value.trimEnd()+(/[A-Za-z]/.test(s[at+key.length]||'')?' ':''):key;
  });
 if(s.includes(';')||!read('$'+s+'$',1))return;
 return s;
}
function render(rows,layout,templates,missing){
 let i=0;
 function take(depth){
  if(depth>10||i>=rows.length)return;
  const row=rows[i++],item=spec(row,templates);
  if(!item)return literal(row);
  const args=[];
  for(let j=0;j<item.count;j++){
   if((row==='sum'||row==='int')&&j<2&&['','{}'].includes(rows[i])){
    i++;args.push('');continue;
   }
   if(i===rows.length&&missing){
    missing.push([row,j]);
    args.push('\u0000');
    continue;
   }
   const value=take(depth+1);
   if(!value)return;
   args.push(value);
  }
  if(item.template)return fill(item.template,args);
  if(!item.form)return layout?.(row,args);
  if(row==='sum'||row==='int'){
   const [lo,hi,body]=args;
   return item.form[0].split('_')[0]+(lo?'_{'+lo+'}':'')+(hi?'^{'+hi+'}':'')+' '+body;
  }
  return args.reduce((s,arg,j)=>s+arg+item.form[j+1],item.form[0]);
 }
 const out=take(0);
 if(i===rows.length)return out;
}
// Only split at top level. Retain the TeX gap between an indexed
// operator and its operand. Use line mode for other ambiguous spaces.
function separate(input){
 const rows=[],stack=[];
 let start=0;
 for(let i=0;i<input.length;i++){
  const ch=input[i];
  if(ch==='\\'){i++;continue;}
  if('({['.includes(ch))stack.push(ch);
  if(')}]'.includes(ch)&&stack.pop()!=='({['[')}]'.indexOf(ch)])return;
  if(stack.length||ch!==' ')continue;
  const row=input.slice(start,i);
  while(input[i+1]===' ')i++;
  if(/\\(?:sum|prod|int)(?:[_^]\{[^{}]*\}){1,2}$/.test(row))continue;
  rows.push(row);start=i+1;
 }
 if(!stack.length)return [...rows,input.slice(start)];
}
function limits(head){
 const m=/(?:^|[=+(,\-]) *(sum|int) +(\S+) +(\S+) +(.+)$/.exec(head);
 if(!m||m[2]!=='{}'&&m[3]!=='{}')return;
 const value=render(m.slice(1));
 if(value)return {value,length:m[0].length-m[0].indexOf(m[1])};
}
function plan(text,at,lang,layout,templates){
 const tail=text.slice(Math.max(0,at-4096),at);
 if(!/(?:^|[\s$=+,(])(?:[A-Za-z][A-Za-z0-9]{1,32}[ \t]*\r?\n|chain[1-9] )/.test(tail))return;
 const b=domain(text,at,lang);
 if(!b||b.layout||at>b.to)return;
 const source=text.slice(b.from,b.to),pos=at-b.from;
 const inline=!['$$','\\['].includes(text.slice(b.from-2,b.from));
 const start=header(source,templates);
 if(start===undefined){
  const input=source.slice(0,pos).trimStart();
  if(inline||!/^chain[1-9] /.test(input)||input.includes('\n')||source.slice(pos).trim()||input.length>4096)return;
  const args=separate(input);
  const value=args&&render(args,layout,templates);
  if(value)return {from:at-input.length,to:at,parts:[value]};
  return;
 }
 if(start>=pos||source.includes('\u0000'))return;
 const end=Math.max(pos,source.trimEnd().length);
 const input=source.slice(start,end),rows=lines(input);
 if(!rows||pos<start+rows[0].length+1)return;
 if(inline&&rows.some(row=>{const item=spec(row,templates);return item&&!item.form&&!item.template;}))return;
 // A fresh line awaiting input differs from an empty, completed limit.
 if(!rows.at(-1))rows.pop();
 const missing=[];
 const value=render(rows,layout,templates,missing);
 if(!value)return;
 const from=b.from+start,to=b.from+end;
 if(!missing.length){
  const exit=from+value.length;
  return {from,to,parts:[value],...(at===to?{}:{target:[exit,exit]})};
 }
 // Never interpret user content as VS Code snippet syntax.
 const parts=value.split('\u0000').flatMap((part,i)=>i?[null,part]:[part]);
 if(parts.length!==2*missing.length+1)return;
 return {from,to,parts,missing};
}
module.exports={compile,fill,limits,plan,hint,render};
