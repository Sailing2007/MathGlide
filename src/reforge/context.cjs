'use strict';
const {parseContext}=require('../core/context.ts');

// A cut is safe only if no token, macro argument, delimiter, comment or
// Markdown construct can span it. Refuse unfamiliar syntax instead of
// guessing from the previous line. The caller cuts only immediately after LF.
// Accept only unambiguous same-line code and fully closed, non-math
// backtick fences. Any unfamiliar marker sends the text to the full parser.
function stripCode(s){
 if(s.includes('~')||s.includes('\\`'))return '';
 const lines=s.split('\n');
 let fenced=false;
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(fenced){
   if(/^ {0,3}```[ \t]*\r?$/.test(line))fenced=false;
   else if(/^ {0,3}```/.test(line))return '';
   lines[i]='';continue;
  }
  if(!line.includes('`'))continue;
  const open=/^ {0,3}```([\w+-]*)[ \t]*\r?$/.exec(line);
  if(open){
   if(open[1].toLowerCase()==='math')return '';
   fenced=true;lines[i]='';continue;
  }
  if(line.includes('``'))return '';
  lines[i]=line.replace(/`[^`]+`/g,'X');
  if(lines[i].includes('`'))return '';
 }
 return fenced?'':lines.join('\n');
}
function independent(s,lang){
 if(lang==='markdown'&&s.includes('`'))s=stripCode(s);
 if(!s.endsWith('\n')||!/[。！？.!?:;,，；：$]\s*$/u.test(s))return false;
 if(/[%`~]|\\(?:[^A-Za-z]|begin|end)/.test(s))return false;
 let single=false,double=false;
 const stack=[];
 for(const [token] of s.matchAll(/\$+|[{}()[\]]/g)){
  if(token==='$')single=!single;
  else if(token==='$$')double=!double;
  else if(token.startsWith('$'))return false;
  else if('({['.includes(token))stack.push(token);
  else if(stack.pop()!=='({['[')}]'.indexOf(token)])return false;
 }
 return !single&&!double&&!stack.length;
}
function translate(c,base){
 if(!base)return c;
 c.offset+=base;
 // The scanner shares range objects between the stack and its other views.
 const moved=new Map();
 function shift(r){
  if(!r)return r;
  if(!moved.has(r)){
   const copy={...r};
   for(const k of ['inner_start','inner_end','outer_start','outer_end','command_start','command_end','openLineEnd','closeLineStart'])
    if(k in copy)copy[k]+=base;
   moved.set(r,copy);
  }
  return moved.get(r);
 }
 for(const k of ['mathBounds','innerMathBounds','codeBlock','inlineCode','comment'])c[k]=shift(c[k]);
 for(const k of ['macros','environments','latexStack'])c[k]=c[k].map(shift);
 return c;
}
function createScanner(){
 let prefix,prefixLanguage,safe,source,language,parsed;
 function scanContext(text,at,options){
  let base=0,end=text.length;
  if(text.length>=4096&&at>0){
   const cut=text.lastIndexOf('\n',at-1)+1;
   if(cut>=2048){
    const before=text.slice(0,cut);
    if(before!==prefix||prefixLanguage!==options.language){
     prefix=before;prefixLanguage=options.language;safe=independent(before,options.language);
    }
    if(safe)base=cut;
   }
  }
  if(text.length-at>=2048&&(base||at<2048)){
   const next=text.indexOf('\n',at)+1;
   if(next&&next-base<=8192&&independent(text.slice(base,next),options.language))end=next;
  }
  const part=text.slice(base,end);
  if(source!==part||language!==options.language){
   parsed=parseContext(part,options);
   source=part;language=options.language;
  }
  return translate(parsed.at(at-base),base);
 }
 function clear(){prefix=source=parsed=language=undefined;}
 return {scanContext,clear};
}
module.exports={...createScanner(),createScanner};
