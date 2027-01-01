'use strict';
const {scanContext}=require('./context.cjs');
const {read,domain}=require('./read.cjs');
const reuse=require('./copies.cjs');
const {expand,normalize}=require('./greek.cjs');
// Odd positions are arguments. Missing arguments are native snippet stops.
// Text nodes never become snippet source or commands.
const forms=new Map(Object.entries({
 fr:['\\frac{','}{','}'],rt:['\\sqrt{','}'],sum:['\\sum_{','}^{','} ',''],
 int:['\\int_{','}^{','} ',''],pm:['\\begin{pmatrix} ',' & ',' \\\\ ',' & ',' \\end{pmatrix}']
}));
// k alone after j is the index letter, as in the shared script grammar.
// When followed by an exponent it may instead introduce the power.
const scriptPattern=/^([a-zA-Z])(?:j([a-jl-zA-Z0-9]+|k))?(?:k([a-zA-Z0-9]+))?$/;
const indexed=s=>s?.[1]==='j'&&scriptPattern.test(s);
function atom(s,argument=false){
 if(/[+=-]/.test(s)){
  const terms=s.split(/([+=-])/);
  const expanded=terms.map((x,i)=>i%2||!x?x:atom(x,argument));
  return expanded.includes(undefined)?undefined:expanded.join('');
 }
 if(argument){
  const term=require('./postfix.cjs').chain(s);
  if(term)return term;
 }
 if(s.includes(';'))return expand(s);
 if(argument){
  const index=/^([a-zA-Z])(?:j\{([a-zA-Z0-9]+)\}|j?(\d+))([a-zA-Z]?)$/.exec(s);
  if(index)return index[1]+'_{'+(index[2]||index[3])+'}'+index[4];
 }
 if(!s||!/^[a-zA-Z0-9_+^=().'-]+$/.test(s))return;
 const power=/^([a-zA-Z])(sr|cb)$/.exec(s);
 if(power)return power[1]+(power[2]==='sr'?'^{2}':'^{3}');
 const scripted=scriptPattern.exec(s);
 if(scripted&&(scripted[2]||scripted[3])){
  const [,base,sub,power]=scripted;
  if(s.length>2&&!/^[jk]$/.test(base))
   return base+(sub?'_{'+sub+'}':'')+(power?'^{'+power+'}':'');
 }
 return s;
}
function parse(input){
 const tokens=input.split(' ');
 if(tokens.some(s=>!s)||tokens.length>64)return;
 let i=0;
 function take(depth){
  if(depth>10)return;
  const s=tokens[i++];
  if(s===undefined||s==='?')return [null];
  const form=forms.get(s);
  if(form){
   const out=[form[0]];
   for(const close of form.slice(1)){
    const next=take(depth+1);
    if(!next)return;
    out.push(...next,close);
   }
   return out;
  }
  if(s.includes('/')){
   const [num,den,...extra]=s.split('/');
   // At top level a slash consumes the last term only. Inside a
   // named argument the separating space already bounds the argument.
   if(!depth&&/[+=-]/.test(num+den))return;
   const a=atom(num),b=den?atom(den):null;
   if(!a||extra.length||b===undefined)return;
   return ['\\frac{',a,'}{',b,'}'];
  }
  const literal=atom(s,depth>0);
  if(literal!==undefined)return [literal];
 }
 const out=take(0);
 if(i>=tokens.length&&out&&out.join('')!==input&&out.join(''))return out;
}
function plan(text,at,lang='markdown'){
 if(!['markdown','latex','quarto'].includes(lang)||text.length>250000||
    !Number.isInteger(at)||at<1||at>text.length)return;
 const ctx=scanContext(text,at,{language:lang==='latex'?'latex':'markdown'});
 const b=ctx.mathBounds;
 if(!b?.closed||at>b.inner_end||at<b.inner_start||b.inner_end-b.inner_start>8192||
    ctx.mode.textEnv||ctx.mode.snippetlessEnv||ctx.comment||ctx.inlineCode||ctx.codeBlock)return;
 const head=text.slice(b.inner_start,at);
 if(head.includes('{}')&&/(?:sum|int) /.test(head)){
  const limit=require('./modules.cjs').limits(head.split(/[\n&]/).at(-1));
  if(limit&&(at===b.inner_end||/^[\s&}\])$\\]/.test(text[at]))&&domain(text,at,lang))
   return {from:at-limit.length,to:at,parts:[limit.value]};
 }
 const script=/(?:^|[\n&=+\-,(])\s*([a-zA-Z]j[a-zA-Z0-9]+)$/.exec(head)?.[1];
 if(indexed(script)&&/^[ \t]*(?:&|\\\\|\\end\b)/.test(text.slice(at,at+80))){
  const cell=require('./layout.cjs').layoutAt(text,at,lang)?.cell;
  const parts=parse(script);
  if(cell?.end===at&&at-script.length>=cell.lo&&parts&&domain(text,at,lang))
   return {from:at-script.length,to:at,parts};
 }
 // Paused Greek symbols have a TeX control-word terminator. Keep original
 // offsets and normalize only the argument string, never the document.
 const tail=head.slice(-520).split(/[\n&]/).at(-1);
 const named=/(?:^|[=(\[+,\-\s])((?:fr|rt|sum|int|pm) .*)$/.exec(tail)?.[1];
 if(named&&/[;\\{]/.test(named)&&named.length<=512&&
    (at===b.inner_end||/^[\s&}\])$\\]/.test(text[at]))&&domain(text,at,lang)){
  const raw=normalize(named);
  const parts=parse(raw);
  if(parts&&read('$'+parts.join('')+'$',1))return {from:at-named.length,to:at,parts};
 }

 // A pending sibling, open parenthesis or later row cannot invalidate a
 // self-contained named call. Never take an operand from the surrounding text.
 if((at===b.inner_end||/^[\s&}\])$\\]/.test(text[at]))&&
    !ctx.macros.length&&!head.includes('@')){
  const line=head.split(/[\n&{}]/).at(-1);
  const call=/(?:^|[=(\[+,\-])\s*((?:fr|rt|sum|int|pm)(?: .*)?)$/.exec(line);
  if(call&&call[1].length<=512&&domain(text,at,lang)){
   if(/=(?:fr|rt|sum|int) /.test(call[1])){
    const value=complete(call[1]);
    if(value)return {from:at-call[1].length,to:at,parts:[value]};
   }
   const parts=parse(call[1]);
   if(parts&&read('$'+parts.join('')+'$',1)){
    return {from:at-call[1].length,to:at,parts};
   }
  }
 }
 if(!/^[}\])$\n]/.test(text[at]||'')&&at!==b.inner_end&&!text.startsWith('\\right',at))return;
 // Preserve the same digit boundary as an unexpanded ;mj0I. A complete
 // named call above owns its arguments before a local script is considered.
 const greek=/(\\[A-Za-z]+(?:\{\}| ?))j([A-Za-z]|\d+[A-Za-z]*)$/.exec(head);
 if(greek&&head.at(-greek[0].length-1)!=='\\'){
  const base=normalize(greek[1].trimEnd());
  const value=base.startsWith(';')&&expand(base+'j'+greek[2]);
  if(value&&domain(text,at,lang))return {from:at-greek[0].length,to:at,parts:[value]};
 }
 if(/[+,]@/.test(head)){
  // Materialize a compact first term before resolving the explicit copies.
  const marker=head.search(/[+,]@/);
  const first=head.slice(0,marker);
  if(first.length<=512&&!/[\\{}@]/.test(first)){
   const parts=parse(first);
   if(parts&&!parts.includes(null)){
    const seed=parts.join('');
    const input=text.slice(0,b.inner_start)+seed+text.slice(b.inner_start+marker);
    const change=reuse.plan(input,at+seed.length-marker,lang);
    if(change&&change.from===b.inner_start+seed.length)
     return {from:b.inner_start,to:at,parts:[seed+change.insert]};
    return;
   }
  }
  const p=reuse.plan(text,at,lang);
  if(p)return {from:p.from,to:at,parts:[p.insert]};
  return;
 }
 // Match only a complete field, or the operand after a clear separator.
 let raw=head.split(/[{}\n&]/).at(-1);
 // A balanced pair may itself be an argument of the surrounding call.
 // Cut only at the innermost still-open pair. read() validates the result.
 if(/^[)\]]|^\\right[)\]]/.test(text.slice(at,at+7))){
  let depth=0;
  for(let i=raw.length-1;i>=0;i--){
   if(')]'.includes(raw[i]))depth++;
   if('(['.includes(raw[i])&&depth--===0){raw=raw.slice(i+1);break;}
  }
 }
 if(!raw||raw.length>512)return;
 if(!raw.includes(' ')&&/\/.*[+=-]/.test(raw))return;
 const cuts=[0];
 for(let i=0;i<raw.length;i++)if('+=-,'.includes(raw[i]))cuts.push(i+1);
 for(const start of cuts){
  const s=raw.slice(start).trimStart();
  if(!s)continue;
  const parts=parse(s);
  if(!parts)continue;
  const from=at-s.length;
  const rendered=parts.join('');
  const output=text.slice(0,from)+rendered+text.slice(at);
  const tree=read(output,from,lang);
  if(!tree||tree.atoms.some(a=>a.opaque&&a.from<=from&&a.to>=from))return;
  if(tree.fields.some(f=>['_','^'].includes(f.role)&&f.open===undefined&&f.from<=from&&from<f.to))return;
  return {from,to:at,parts};
 }
 // An already typeset numerator can still be used by the previous reader.
 if(raw.includes('/')){
  const p=reuse.plan(text,at,lang);
  if(p)return {from:p.from,to:at,parts:[p.insert]};
 }
}
// Only an observed, fully filled named call may commit on exit. Never
// infer the boundary of the last argument from a pause or a plus sign.
function complete(raw){
 raw=normalize(raw);
 if(raw.length>512||!/^(?:fr|rt|sum|int) /.test(raw)||/[?\\]|(?:^| )pm /.test(raw))return;
 const calls=raw.split(/=(?=(?:fr|rt|sum|int) )/);
 const values=[];
 for(const call of calls){
  // Shared vocabulary resolves these index aliases on explicit Tab.
  if(/(?:^| )sum [a-z]\d+ |\boo\b/.test(call))return;
  const parts=parse(call);
  if(!parts||parts.includes(null))return;
  const value=parts.join('');
  if(/[a-zA-Z]{3}/.test(value.replace(/\\[a-zA-Z]+/g,''))||!read('$'+value+'$',1))return;
  values.push(value);
 }
 return values.join('=');
}
module.exports={plan,forms,complete,parse,indexed};
