'use strict';
const {read}=require('./read.cjs');
const {mathAt}=require('./calls.cjs');
const greek=require('./greek.cjs');
const accentsByCode={vv:'boldsymbol',avec:'vec',hat:'hat',bar:'overline',ddot:'ddot',dot:'dot',til:'tilde',wh:'widehat',wt:'widetilde'};
const powers={sr:'^{2}',cb:'^{3}',invs:'^{-1}'};
// Named arguments are parsed without a loaded snippet repository.
// check-search verifies these spellings against the active built-ins.
// Keep cdot/ldots, odot, tdot/qdot and the prefix of vdots literal.
const reservedDot=base=>/[cloqtv]$/.test(base);
function chain(raw){
 const m=/^([A-Za-z]|;;?[A-Za-z])(vv|avec|hat|bar|ddot|dot|til|wh|wt)?(?:j?(\d{1,16}))?(sr|cb|invs)?$/.exec(raw);
 if(!m||!m[2]&&!m[4])return;
 const base=m[1][0]===';'?greek.expand(m[1]):m[1];
 if(!base||m[2]==='dot'&&reservedDot(base))return;
 const symbol=m[2]?'\\'+accentsByCode[m[2]]+'{'+base+'}':base;
 return symbol+(m[3]?'_{'+m[3]+'}':'')+(powers[m[4]]||'');
}
const wrappers=new Map([
 ['.rt','sqrt'],['.box','boxed'],['.bar','overline'],['.hat','hat'],['.vv','boldsymbol']
]);
const codes=/(?<!\.)(?:\.{1,2}(?:rt|box|bar|hat|vv)|\.sum[23])(?![A-Za-z0-9])/g;
const ending=/\.(?:rt|box|bar|hat|vv|sum[23]|u[p0-9xyz])$/;
const accents=/^\\(?:boldsymbol|vec|hat|overline|tilde|widehat|widetilde|ddot|dot)\{(?:[A-Za-z]|\\[a-zA-Z]+)\}$/;
const simple=/^(?:letter|pair|sqrt|[dt]?frac|binom|boxed|boldsymbol|vec|hat|overline|tilde|widehat|widetilde|ddot|dot)$/;

function operand(text,at,lang,end=at){
 // A following unfinished operator or Greek code must not invalidate
 // this operand. Never hide a brace, command or formula boundary.
 if(end>at&&/^[A-Za-z0-9+.*;=^-]+$/.test(text.slice(at,end)))
  text=text.slice(0,at)+text.slice(end);
 const tree=read(text,at,lang);
 const a=tree?.atoms.findLast(x=>x.to===at);
 if(!a||!simple.test(a.kind)&&!greek.names.has(a.kind))return;
 const raw=text.slice(a.from,at);
 if(/[&%#\r\n]|\\\\|\\(?:begin|end)\b|\{\}/.test(raw))return;
 if(a.kind==='letter'&&(!/^[A-Za-z]/.test(raw)||/[A-Za-z0-9_\\^]/.test(text[a.from-1]||'')))return;
 if(a.kind==='pair'&&/[a-zA-Z\\]/.test(text[a.from-1]||''))return;
 return a;
}

// Walk siblings in this argument only. Inspect gaps between complete
// atoms so an equals sign or a minus inside a subscript cannot split it.
function range(source,at,lang,end,term){
 const tail=source.slice(at,end);
 if(/^[A-Za-z0-9+.*;=^-]+$/.test(tail))source=source.slice(0,at)+source.slice(end);
 const tree=read(source,at,lang);
 const field=tree?.fields.findLast(f=>f.items.some(a=>a.to===at));
 if(!field)return;
 let i=field.items.findIndex(a=>a.to===at);
 let from=field.items[i].from;
 while(i>0){
  const prev=field.items[--i],gap=source.slice(prev.to,from);
  if(/[&,=<>]|\\\\|\\(?:leq?|geq?|neq?|approx|equiv|sim|to)\b/.test(gap))break;
  if(term&&/[+-]/.test(gap))break;
  if(!/^[ \t+-]*$/.test(gap))return;
  from=prev.from;
 }
 // A leading sign belongs to the whole side. Duplicating a term
 // after a minus would change its meaning without explicit grouping.
 const sign=/[+-][ \t]*$/.exec(source.slice(field.from,from));
 if(sign){
  if(term&&sign[0][0]==='-')return;
  if(!term)from-=sign[0].length;
 }
 const raw=source.slice(from,at);
 if(raw.length>512||/[&%#\r\n]|\\\\|\\(?:begin|end)\b|\{\}|(?<![\\A-Za-z])[A-Za-z]{3}/.test(raw))return;
 if(!read('$'+raw+'$',1))return;
 return {from};
}

// Work against the already planned symbols and calls, then project only
// the complete operand back to the original source for one undoable edit.
function apply(text,lang,start,end,edits,frame){
 const input=text.slice(start,end);
 if(!input.includes('.'))return edits;
 const matches=Array.from(input.matchAll(codes));
 if(matches.length>8)return edits;
 for(const m of matches){
  const dot=start+m.index,to=dot+m[0].length;
  if(text[dot-1]==='.'||/[A-Za-z0-9]/.test(text[to]||'')||edits.some(e=>e.from<to&&e.to>dot))continue;
  const first=mathAt(text,lang,dot,to,to);
  if(first===undefined)continue;
  const head=text.slice(Math.max(first,dot-512),dot);
  if(/(?:^|[=(\[+,\-\s])(?:fr|rt|sum|int|pm) [^&{}]*$/.test(head)||frame?.(head))continue;
  const before=edits.filter(e=>e.to<=dot);
  let source=text,at=dot;
  for(const e of before.reverse()){
   const value=e.to===dot?e.value.trimEnd():e.value;
   source=source.slice(0,e.from)+value+source.slice(e.to);
   at+=value.length-(e.to-e.from);
  }
  const code=m[0],sum=code.startsWith('.sum'),wide=code.startsWith('..');
  const a=sum||wide?range(source,at,lang,at+end-dot,sum):operand(source,at,lang,at+end-dot);
  if(!a)continue;
  let from=a.from;
  // Undo offsets in the opposite order to the virtual replacements.
  for(const e of before.reverse()){
   if(from<=e.from)break;
   const length=e.to===dot?e.value.trimEnd().length:e.value.length;
   if(from<e.from+length){from=-1;break;}
   from+=e.to-e.from-length;
  }
  if(from<first||before.some(e=>e.from<from&&e.to>from))continue;
  const seed=source.slice(a.from,at);
  const value=sum?require('./copies.cjs').components(seed,Number(code.at(-1))):
   '\\'+wrappers.get(wide?code.slice(1):code)+'{'+seed+'}';
  if(!value)continue;
  edits=edits.filter(e=>e.to<=from||e.from>=to);
  edits.push({from,to,value});
  edits.sort((a,b)=>a.from-b.from);
 }
 return edits;
}
// Probe the same planner used for typing. No edits are sent to the editor.
function suggestions(text,at,lang,frame){
 const prefix=/(?<!\.)\.{1,2}$/.exec(text.slice(Math.max(0,at-3),at))?.[0];
 if(!prefix)return '';
 const start=at-prefix.length;
 const probe=code=>apply(text.slice(0,start)+code+text.slice(at),lang,start,start+code.length,[],frame)[0];
 const item=probe(prefix+'rt');
 const options=[];
 if(item){
  const raw=text.slice(item.from,start);
  options.push((raw.length>18?'…'+raw.slice(-17):raw)+' → '+['rt 根号','box 加框','hat 帽号','bar 横线','vv 向量'].map(x=>prefix+x).join(' · '));
 }
 if(prefix==='.'&&probe('.sum3'))options.push('.sum3 分量和');
 return options.join(' · ');
}
module.exports={reservedDot,suggestions,chain,accentsByCode,powers,apply,ending,wrappers,operand,accents};
