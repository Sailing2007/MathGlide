'use strict';
const {scanContext}=require('./context.cjs');
const {stage}=require('./transaction.cjs');

// Only own rectangular Markdown tables with a verified separator row.
// Scan the current contiguous block, never rewrite a neighboring table.
function row(line,start=0){
 const pipes=[];
 let ticks=0;
 for(let i=0;i<line.length;i++){
  if(!ticks&&line[i]==='\\'){i++;continue;}
  if(line.charCodeAt(i)===96){
   let n=1;
   while(line.charCodeAt(i+n)===96)n++;
   if(!ticks)ticks=n;else if(n===ticks)ticks=0;
   i+=n-1;
  }else if(!ticks&&line[i]==='|')pipes.push(i);
 }
 if(ticks||!pipes.length||pipes.length>65)return;
 if(line.slice(0,pipes[0]).trim())pipes.unshift(-1);
 if(line.slice(pipes.at(-1)+1).trim())pipes.push(line.length);
 if(pipes.length<2)return;
 return pipes.slice(1).map((end,i)=>{
  const lo=pipes[i]+1,raw=line.slice(lo,end);
  return {text:raw.trim(),lo:start+lo,end:start+end,at:start+lo+(raw.trim()?raw.trimEnd().length:Math.min(1,raw.length))};
 });
}
function at(text,pos,lang,context){
 if(!['markdown','quarto'].includes(lang)||text.length>250000)return;
 let start=text.lastIndexOf('\n',pos-1)+1;
 const lineEnd=i=>{const n=text.indexOf('\n',i);return n<0?text.length:n;};
 if(!text.slice(start,lineEnd(start)).includes('|'))return;
 const c=context??scanContext(text,pos,{language:'markdown'});
 if(c.kind!=='text'||c.comment||c.inlineCode||c.codeBlock||c.mathBounds)return;
 while(start>0){
  const prev=text.lastIndexOf('\n',start-2)+1;
  if(prev>=start||!text.slice(prev,start).includes('|'))break;
  start=prev;
  if(pos-start>32768)return;
 }
 const rows=[];
 let to=start,idx=-1;
 for(let i=start;i<text.length;i=to+1){
  const end=lineEnd(i),line=text.slice(i,end).replace(/\r$/,'');
  if(!line.includes('|'))break;
  if(end-start>32768||rows.length>=500||/^(?: {4}|\t| *>)/.test(line))return;
  const cells=row(line,i);
  if(!cells||rows.length&&cells.length!==rows[0].length)return;
  if(i<=pos&&pos<=end)idx=rows.length;
  rows.push(cells);to=end;
 }
 if(idx<0||rows.length<2||rows.filter(r=>r.every(x=>/^:?-+:?$/.test(x.text))).length!==1||
    !rows[1].every(x=>/^:?-+:?$/.test(x.text)))return;
 const col=rows[idx].findIndex(x=>x.lo<=pos&&pos<=x.end);
 if(col<0)return;
 const indent=/^ */.exec(text.slice(start,to))[0];
 return {rows,idx,col,from:start,to:text[to-1]==='\r'?to-1:to,indent,eol:text.includes('\r\n')?'\r\n':'\n'};
}
function change(from,to,value,pos){
 return {from,to,parts:[value],target:[pos,pos]};
}
function step(t,back,auto=false){
 const {rows,idx,col,to,indent,eol}=t;
 const cells=rows.flatMap((r,i)=>i===1?[]:r);
 const n=idx===1?rows[0].length-(back?1:0):cells.indexOf(rows[idx][col])+(back?-1:1);
 if(n<0)return {move:cells[0].at};
 if(auto){
  const count=rows[0].length,next=Math.floor(n/count);
  const body=cells[n]?rows:[...rows,rows[0].map(()=>({text:''}))];
  // Formatting and landing in the next cell are one undoable operation.
  const formatted=format({...t,rows:body,idx:next?next+1:0,col:n%count},'format');
  if(formatted)return formatted;
 }
 if(cells[n])return {move:cells[n].at};
 const addition=eol+indent+'|'+'  |'.repeat(rows[0].length);
 return change(to,to,addition,to+eol.length+indent.length+2);
}
const width=s=>Array.from(s).reduce((n,ch)=>n+(/\p{Mark}/u.test(ch)?0:/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\uff01-\uff60]|\p{Extended_Pictographic}/u.test(ch)?2:1),0);
function format(t,op){
 const {idx,col,indent,eol,from,to}=t,data=t.rows.map(r=>r.map(c=>c.text));
 let dest=col;
 if(op==='before'||op==='after'){
  dest=col+Number(op==='after');
  data.forEach((r,i)=>r.splice(dest,0,i===1?'---':''));
 }else if(op==='prev'||op==='next'){
  dest=col+(op==='prev'?-1:1);
  if(dest<0||dest>=data[0].length)return;
  for(const r of data)[r[col],r[dest]]=[r[dest],r[col]];
 }else if(['left','center','right'].includes(op)){
  data[1][col]={left:':---',center:':---:',right:'---:'}[op];
 }
 const widths=data[1].map((s,j)=>Math.max(3+Number(s.startsWith(':'))+Number(s.endsWith(':')),
  ...data.map((r,i)=>i===1?0:width(r[j]))));
 if(widths.reduce((a,b)=>a+b+3,0)*data.length>100000)return;
 let value='',pos;
 for(const [i,r] of data.entries()){
  value+=(i?eol:'')+indent+'|';
  for(const [j,raw] of r.entries()){
   const left=raw.startsWith(':')?':':'',right=raw.endsWith(':')?':':'';
   const cell=i===1?left+'-'.repeat(widths[j]-left.length-right.length)+right:raw;
   const pad=widths[j]-width(cell),align=data[1][j];
   const offset=align.endsWith(':')?(align.startsWith(':')?Math.floor(pad/2):pad):0;
   if(i===idx&&j===dest)pos=from+value.length+1+offset+cell.length;
   value+=' '+' '.repeat(offset)+cell+' '.repeat(pad-offset)+' |';
  }
 }
 return change(from,to,value,pos);
}
const actions=[
 ['format','整理表格 / Format'],['after','右侧插入列 / Insert right'],['before','左侧插入列 / Insert left'],
 ['prev','左移列 / Move left'],['next','右移列 / Move right'],['left','左对齐 / Align left'],
 ['center','居中 / Center'],['right','右对齐 / Align right']
];
// Accept complete, rectangular records only. Embedded newlines need a
// separate import workflow because Markdown cells cannot span lines.
function records(text,from,to,lang,delimiter){
 if(!['markdown','quarto'].includes(lang)||text.length>250000||to-from>32768||
    from&&text[from-1]!=='\n'||to<text.length&&text[to-1]!=='\n'&&!/^\r?\n/.test(text.slice(to,to+2)))return;
 if(text[to-1]==='\n')to-=text[to-2]==='\r'?2:1;
 const lines=text.slice(from,to).split(/\r?\n/);
 if(lines.length<2||lines.length>499)return;
 const sep=delimiter??(lines[0].includes('\t')?'\t':',');
 const rows=[];
 for(const line of lines){
  const cells=[];
  for(let i=0;i<=line.length;){
   let s='';
   if(line[i]==='"'){
    i++;
    for(;;){
     if(i===line.length)return;
     if(line[i++]!=='"'){s+=line[i-1];continue;}
     if(line[i]!=='"')break;
     s+='"';i++;
    }
    if(i<line.length&&line[i]!==sep)return;
   }else while(i<line.length&&line[i]!==sep){
    if(line[i]==='"')return;
    s+=line[i++];
   }
   i++;
   if(/[\\]$/.test(s.trim())||s.includes('\x60'))return;
   cells.push({text:s.trim().replace(/(\\*)\|/g,(m,slashes)=>slashes.length%2?m:slashes+'\\|')});
  }
  if(cells.length<2||cells.length>64||rows.length&&cells.length!==rows[0].length)return;
  rows.push(cells);
 }
 const c=scanContext(text,from,{language:'markdown'});
 if(c.kind!=='text'||c.comment||c.inlineCode||c.codeBlock||c.mathBounds)return;
 rows.splice(1,0,rows[0].map(()=>({text:'---'})));
 return {rows,from,to,idx:0,col:0,indent:'',eol:text.includes('\r\n')?'\r\n':'\n'};
}
// One edit for the document. Only inspect candidate separators, then
// validate their block and Markdown context with the same reader as Tab.
function all(text,lang){
 if(text.length>250000||!['markdown','quarto'].includes(lang))return [];
 const changes=[];
 let size=0;
 for(const m of text.matchAll(/^[ \t|:-]+\r?$/gm)){
  if(!m[0].includes('|')||!m[0].includes('-'))continue;
  const t=at(text,m.index+m[0].indexOf('-'),lang);
  if(!t||t.idx!==1)continue;
  const p=format(t,'format');
  if(!p||p.parts[0]===text.slice(p.from,p.to))continue;
  size+=p.parts[0].length;
  if(size>500000)return;
  changes.push(p);
 }
 return changes;
}
function run(v,back,op){
 const editor=v.window.activeTextEditor;
 if(!editor||editor.selections.length!==1||back!==undefined&&!editor.selection.isEmpty)return;
 const doc=editor.document,{version}=doc,sel=editor.selection,text=doc.getText();
 if(op==='all'){
  const changes=all(text,doc.languageId);
  if(!changes?.length)return Promise.resolve('unchanged');
  return editor.edit(b=>{
   for(const p of changes)b.replace(new v.Range(doc.positionAt(p.from),doc.positionAt(p.to)),p.parts[0]);
  });
 }
 if((op==='csv'||op==='tsv')&&sel.isEmpty||op&&op!=='csv'&&op!=='tsv'&&!sel.isEmpty)return;
 const t=sel.isEmpty?at(text,doc.offsetAt(sel.active),doc.languageId):
  records(text,doc.offsetAt(sel.start),doc.offsetAt(sel.end),doc.languageId,op==='csv'?',':op==='tsv'?'\t':undefined);
 if(!t)return;
 const valid=()=>editor===v.window.activeTextEditor&&doc===editor.document&&version===doc.version&&
  editor.selections.length===1&&sel.isEqual(editor.selection);
 return (async()=>{
  let p;
  if(back!==undefined){
   const auto=op!=='plain'&&v.workspace.getConfiguration('ultraSnips',doc).get('table.formatOnTab',true);
   p=step(t,back,auto);
   if(p?.target&&p.parts[0]===text.slice(p.from,p.to))p={move:p.target[0]};
  }else if(op)p=format(t,op==='csv'||op==='tsv'?'format':op);
  else{
   const options=!sel.isEmpty?[['format','选区转表格 / Convert CSV or TSV']]:actions.filter(([op])=>!(op==='prev'&&!t.col||op==='next'&&t.col===t.rows[0].length-1));
   const item=await v.window.showQuickPick(options.map(([op,label])=>({op,label})),{placeHolder:'Markdown · 第 '+(t.col+1)+' 列'});
   if(!item)return 'cancelled';
   if(!valid())return 'stale';
   p=format(t,item.op);
  }
  if(!p)return 'unsupported';
  if(p.move!==undefined){
   const pos=doc.positionAt(p.move);
   editor.selection=new v.Selection(pos,pos);
   editor.revealRange(editor.selection,v.TextEditorRevealType.InCenterIfOutsideViewport);
   return 'moved';
  }
  const commit=stage(v,'table',undefined,undefined,()=>editor===v.window.activeTextEditor,undefined,undefined,false,undefined,p);
  return commit?commit():'unsupported';
 })();
}
function register(v,ctx,load,status){
 const actionsByCommand={
  format:'format',formatAll:'all',fromCSV:'csv',fromTSV:'tsv',insertLeft:'before',insertRight:'after',
  moveLeft:'prev',moveRight:'next',alignLeft:'left',alignRight:'right',alignCenter:'center',
  nextCell:'forward',previousCell:'back',nextCellWithoutFormat:'plain',previousCellWithoutFormat:'plain'
 };
 for(const [name,op] of Object.entries(actionsByCommand)){
  ctx.subscriptions.push(v.commands.registerCommand('ultraSnips.table.'+name,()=>{
   const doc=v.window.activeTextEditor?.document,state=doc&&load(doc);
   if(!state?.config.enabled||state.custom||!state.config.snippets.enabled)return;
   const back=name.includes('Cell')?name.startsWith('previous'):undefined;
   const result=run(v,back,op);
   if(result)return result;
   status.message(v.env.language.startsWith('zh')?'请选择完整数据行或将光标放入表格单元格':'Select data rows or enter a table cell',3500);
  }));
 }
}
module.exports={at,step,format,records,all,run,register};
