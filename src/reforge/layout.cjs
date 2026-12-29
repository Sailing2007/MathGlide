'use strict';
const {scanContext}=require('./context.cjs');
const names=/^(?:[pbBvV]?(?:small)?matrix|[dr]?cases|align(?:ed)?|gather(?:ed)?|split)\*?$/;
const alignment=/^(?:align|split)/;
const side=/^(?:[dr]?cases)/;
function position(env,cell){
 const role=side.test(env.name)?['表达式','条件'][cell.col-1]:
  alignment.test(env.name)?['左侧','右侧'][cell.col-1]:undefined;
 return env.name+'  第 '+cell.row+' 行 '+(role||'第 '+cell.col+' 列');
}
// The context parser owns the outer bounds. Inside them, only TeX groups,
// environments and escaped characters affect alignment separators. Ordinary
// parentheses, unfinished operands and unfamiliar symbols do not.
function layoutAt(text,at,lang='markdown',edge=''){
 if(text.length>250000)return;
 let p=at;
 if(edge==='l'||edge==='o'||edge==='p'){
  const open=/^\\begin\{([A-Za-z*]+)\}/.exec(text.slice(at,at+48));
  if(open&&names.test(open[1]))p+=open[0].length;
 }
 if(p===at&&(edge==='backward'||edge==='o'||edge==='p')){
  const end=/\\end\{([A-Za-z*]+)\}(?:\s*\$\$)?$/.exec(text.slice(Math.max(0,at-64),at));
  if(end&&names.test(end[1]))p-=end[0].length;
 }
 const c=scanContext(text,p,{language:lang==='latex'?'latex':'markdown'});
 if(!c.mathBounds?.closed||c.comment||c.inlineCode||c.codeBlock||c.mode.textEnv||c.mode.snippetlessEnv)return;
 const active=c.environments[0],root=c.environments.findLast(e=>names.test(e.name));
 if(!root?.closed||!active?.closed||!names.test(active.name)||root.inner_end-root.inner_start>8192)return;
 if(at>active.outer_end&&at!==c.mathBounds.outer_end)return;
 const holes=[];
 let i=root.inner_start,focus;
 function parse(name,start,level){
  if(level>24)return;
  const env={name,start,cells:[]};
  const cells=env.cells;
  let from=i,row=1,col=1;
  const braces=[];
  let secondAt=-1;
  function finish(){
   const raw=text.slice(from,i);
   // A continuation row beginning with &= has no left operand.
   if(col===1&&text[i]==='&'&&alignment.test(name)&&!raw.trim()&&!raw.endsWith(' '))return;
   const prefix=alignment.test(name)&&col>1?/^[ \t]*(?:=|\\(?:leq?|geq?|approx|sim|equiv)\b)/.exec(raw)?.[0]:'';
   const lo=from+(prefix?.length||0);
   const value=text.slice(lo,i);
   const empty=!value.trim();
   let end=lo+value.trimEnd().length;
   if(empty){
    const first=value.search(/[\r\n]/);
    end=first<0?i:lo+first;
    if(col===1&&value===' ')end=lo;
    if(first===0&&col===1)end=lo+(value.startsWith('\r\n')?2:1);
    if(end===i&&col>1&&value.endsWith('  '))end--;
   }
   const cell={from,to:i,lo,end,row,col,empty};
   cells.push(cell);
   if(empty)holes.push(end);
  }
  while(i<=root.inner_end){
   const ch=text[i];
   if(ch==='%')return;
   if(ch==='\\'){
    const token=/^\\(begin|end)\{([A-Za-z*]+)\}/.exec(text.slice(i,i+64));
    if(token){
     if(token[1]==='begin'){
      const child=i;i+=token[0].length;
      if(!names.test(token[2])||!parse(token[2],child,level+1))return;
      continue;
     }
     if(token[2]!==name||braces.length)return;
     finish();
     env.close=i;i+=token[0].length;env.after=i;
     if(start===active.outer_start)focus=env;
     return true;
    }
    if(text[i+1]!=='\\'||braces.length){i+=2;continue;}
   }
   if(!braces.length&&(ch==='&'||ch==='\\')){
    finish();
    if(ch==='&'){col++;i++;}
    else{
     row++;col=1;i+=2;
     const gap=/^\*?(?:\[[^\\\]{}\r\n]*\])?/.exec(text.slice(i,i+64))[0];
     i+=gap.length;
    }
    from=i;continue;
   }
   if(ch==='{'){
    const prior=text.slice(Math.max(from,i-32),i);
    const arg=/\\(?:[dt]?frac|binom|sqrt(?:\[[^\]]*\])?)\s*$/.test(prior);
    const second=secondAt===i;
    braces.push({open:i,protected:/\\(?:text|mathrm|operatorname|ce|pu)\s*$/.test(prior),arg:arg||second,pair:/\\(?:[dt]?frac|binom)\s*$/.test(prior)});
   }else if(ch==='}'){
    const group=braces.pop();if(!group)return;
    if(group.arg&&group.open+1===i&&!braces.some(b=>b.protected))holes.push(i);
    if(group.pair)secondAt=i+1;
   }
   i++;
  }
 }
 if(!parse(root.name,root.outer_start,0)||i!==root.outer_end||!focus)return;
 const index=focus.cells.findIndex(cell=>cell.from<=p&&p<=cell.to);
 return {env:focus,cell:focus.cells[index],index,holes};
}
module.exports={layoutAt,position,names};
