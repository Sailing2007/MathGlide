'use strict';
const {scanContext}=require('./context.cjs');
const {names:layouts}=require('./layout.cjs');
const roles=new Map([['frac',['num','den']],['tfrac',['num','den']],['dfrac',['num','den']],
 ['sqrt',['radicand']],['binom',['top','bottom']],['boldsymbol',['vector']],['vec',['vector']],['hat',['accent']],['overline',['bar']]]);
for(const accent of ['dot','ddot','tilde','widehat','widetilde'])roles.set(accent,['accent']);
for(const name of ['boxed','cancel','underbrace','overbrace'])roles.set(name,['content']);
const symbols=new Set(('alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi rho sigma tau phi psi chi omega Delta Gamma Omega Sigma Phi Pi Theta partial nabla infty sin cos tan log ln exp cdot times pm le ge').split(' '));
for(const name of require('./greek.cjs').names)symbols.add(name);
const binders=new Set('sum prod int lim bigcup bigcap iint iiint oint oiint oiiint'.split(' '));
for(const name of binders)symbols.add(name);
const gapRoles=new Set(['num','den','radicand','top','bottom']);
const pairs=new Map([['(',')'],['[',']'],['\\left(','\\right)'],['\\left[','\\right]']]);
for(const [left,right] of [['|','|'],['\\{','\\}'],['\\langle','\\rangle'],['\\lVert','\\rVert'],
 ['\\lvert','\\rvert'],['\\lfloor','\\rfloor'],['\\lceil','\\rceil'],['\\|','\\|']]){
 pairs.set('\\left'+left,'\\right'+right);
 if(left.startsWith('\\l')||left==='\\{')pairs.set(left,right);
}
const openers=[...pairs.keys()].sort((a,b)=>b.length-a.length);
// An unrelated named declaration must not disable a whole article. Keep
// primitive definitions, redefinitions and ambiguous declarations guarded.
function unsafeMacros(text,b){
 if(/\\(?:def|gdef|edef|xdef|let|renewcommand|catcode|csname|DeclareRobustCommand)\b/.test(text))return true;
 if(!/\\(?:newcommand|providecommand)\b/.test(text))return false;
 const local=new Set(text.slice(b.outer_start,b.outer_end).match(/\\[A-Za-z]+/g));
 for(const match of text.matchAll(/\\(?:newcommand|providecommand)\b/g)){
  const name=/^\*?\s*\{\s*\\([A-Za-z]+)\s*\}/.exec(text.slice(match.index+match[0].length,match.index+match[0].length+128))?.[1];
  if(!name||local.has(match[0])||local.has('\\'+name)||roles.has(name)||symbols.has(name)||
     /^(begin|end|left|right|text|mathrm)$/.test(name))return true;
 }
 return false;
}
function domain(text,at,lang){
 if(!['markdown','quarto','latex'].includes(lang)||text.length>250000)return;
 const c=scanContext(text,at,{language:lang==='latex'?'latex':'markdown'}),b=c.mathBounds;
 if(!b?.closed||!['inlineMath','blockMath'].includes(c.kind)||c.mode.textEnv||c.mode.snippetlessEnv||
    c.comment||c.codeBlock||c.inlineCode||b.inner_end-b.inner_start>8192)return;
 if(c.macros.some(m=>m.command_start<b.inner_start)||b.name&&!layouts.test(b.name))return;
 if(unsafeMacros(text,b))return;
 return {from:b.inner_start,to:b.inner_end,layout:b.name};
}
// The source is never serialized. Keep argument contents, delimiter positions,
// and the owning atom distinct. All spans are absolute UTF-16 half-open ranges.
function read(text,at,lang='markdown'){
 const scope=domain(text,at,lang);
 if(!scope||scope.from>at||scope.to<at)return;
 const fields=[],atoms=[],holes=[],closers=new Map();
 let i=scope.from;
 const end=scope.to;
 const fail=()=>{throw SyntaxError();};
 const space=()=>{while(i<end&&/\s/.test(text[i]))i++;};
 const starts=s=>text.startsWith(s,i)&&(!/[a-zA-Z]$/.test(s)||!/[a-zA-Z]/.test(text[i+s.length]||''));
 function group(role,owner,level){
  space();
  if(text[i]!=='{')fail();
  const open=i++;
  const f=sequence(role,level,owner,false);
  if(text[i]!=='}'||i>=end)fail();
  f.open=open;f.close=i;closers.set(i,f);
  if(gapRoles.has(role)&&i===open+1)holes.push(i);
  i++;
  return f;
 }
 function delimited(role,owner,level,open){
  const close=pairs.get(open);
  i+=open.length;
  const f=sequence(role,level+1,owner,false,close);
  if(!starts(close))fail();
  f.close=i;f.after=i+close.length;closers.set(i,f);
  i=f.after;
  return f;
 }
 function base(level){
  const a={from:i,args:[],scripts:[],kind:'letter'};
  const open=text[i]==='('||text[i]==='['?text[i]:text[i]==='\\'?openers.find(starts):undefined;
  if(open){
   a.kind='pair';a.open=open;
   a.args.push(delimited('body',a,level,open));
  }else if(text[i]==='\\'){
   const m=/^\\([A-Za-z]+)/.exec(text.slice(i,end));
   if(!m)fail();
   a.kind=m[1];i+=m[0].length;
   if(a.kind==='mathrm'||a.kind==='text'){
    // A simple text run is opaque. Never expose its contents as fields.
    const literal=/^\{[^{}\\$%#&\r\n]*\}/.exec(text.slice(i,end));
    if(!literal)fail();
    i+=literal[0].length;
    a.opaque=true;
   }else if(a.kind==='begin'){
    const env=/^\{([a-zA-Z*]+)\}/.exec(text.slice(i,end));
    if(!env||!layouts.test(env[1]))fail();
    i+=env[0].length;
    sequence('layout',level+1,a,env[1]);
    const close='\\end{'+env[1]+'}';
    if(!starts(close))fail();
    i+=close.length;
   }else if(roles.has(a.kind)){
    if(a.kind==='sqrt'&&text[i]==='['){
     a.degree=delimited('degree',a,level,'[');
     if(!a.degree.items.length)fail();
    }
    for(const name of roles.get(a.kind))a.args.push(group(name,a,level+1));
   }else if(!symbols.has(a.kind))fail();
  }else if(/[a-zA-Z0-9*]/.test(text[i]))i++;
  else fail();
  return a;
 }
 function atom(level){
  const a=base(level);
  // TeX primes belong to the preceding atom. Keep their original spelling.
  while(i<end&&text[i]==="'")i++;
  while(i<end&&['_','^'].includes(text[i])){
   const side=text[i++];
   if(a.scripts.some(f=>f.role===side))fail();
   let f;
   if(text[i]==='{')f=group(side,a,level+1);
   else{
    const from=i;
    if(!/^[a-zA-Z0-9]$/.test(text[i]||''))fail();
    f={from,to:++i,role:side,owner:a};
   }
   a.scripts.push(f);
  }
  a.to=i;
  atoms.push(a);
  return a;
 }
 function sequence(role,level,owner,layout,close){
  if(level>32)fail();
  const f={from:i,role,owner,items:[],relation:false};
  fields.push(f);
  let pending=false;
  while(i<end){
   space();
   if(i>=end||(close&&starts(close))||text[i]==='}'||starts('\\end{'))break;
   if(layout&&(text[i]==='&'||starts('\\\\'))){
    if(starts('\\\\['))fail();
    i+=text[i]==='&'?1:2;pending=false;continue;
   }
   if(starts('\\,')){i+=2;continue;}
   if(starts('\\')){
    const relation=/^\\(?:leq?|geq?|neq?|approx|equiv|sim|to)(?![a-zA-Z])/.exec(text.slice(i,end));
    if(relation){f.relation=true;pending=true;i+=relation[0].length;continue;}
   }
   if('+-=,./<>:'.includes(text[i])){
    if('=<>'.includes(text[i]))f.relation=true;
    pending=true;i++;continue;
   }
   f.items.push(atom(level));pending=false;
  }
  if(pending)fail();
  f.to=i;
  return f;
 }
 try{
  sequence('formula',0,null,scope.layout);
  if(i!==end||atoms.some(a=>a.opaque&&a.from<at&&at<a.to))return;
  return {...scope,fields,atoms,holes,closers};
 }catch(e){if(!(e instanceof SyntaxError))throw e;}
}
module.exports={read,domain,binders};
