'use strict';
// R04–05, R10–12. Reuse the menu's actual operation, not its current row index.
const {prepare:base}=require('./construct.cjs');
const {choices,validate}=require('./actions.cjs');
const {plan}=require('./plan.cjs');
function rewrite(text,anchor,active,lang,item){
 if(!item?.patch||!validate(text,anchor,active,lang,item))return;
 const {from,to,insert}=item.patch;
 return {from,to,parts:[insert],target:[item.a,item.b]};
}
function alter(text,anchor,active,lang){
 const items=choices(text,anchor,active,lang);
 const actions=items.filter(x=>x.patch&&(x.key==='b'&&['frac','binom','paren','bracket'].includes(x.name)||x.key==='u'&&x.name==='sqrt'));
 if(actions.length!==1)return;
 const p=plan({text,anchor,active,lang,items},actions[0].key);
 return rewrite(text,anchor,active,lang,p?.action);
}
// A double semicolon explicitly marks a run of Greek symbols.
// Every letter must resolve via the existing dictionary. No partial runs.
function greek(text,at,lang){
 const match=/;;([a-zA-Z](?:[-+=][a-zA-Z]){1,15})$/.exec(text.slice(Math.max(0,at-34),at));
 if(!match)return;
 const from=at-match[0].length;
 if(!/[$\n{=+,-]/.test(text[from-1]||''))return;
 const spelled=match[1].replace(/[a-zA-Z]/g,c=>';'+c);
 const p=base(text.slice(0,from)+spelled+text.slice(at),from+spelled.length,from+spelled.length,lang,'write');
 if(!p||p.from>from||p.parts.length!==1||!p.parts[0]||p.parts[0].includes(';'))return;
 const prefix=text.slice(p.from,from);
 if(!p.parts[0].startsWith(prefix))return;
 return {from,to:at,parts:[p.parts[0].slice(prefix.length)]};
}
function prepare(text,anchor,active,lang,op,fresh=false){
 if(text.length>250000||![anchor,active].every(i=>Number.isInteger(i)&&i>=0&&i<=text.length))return;
 if(op==='alter')return alter(text,anchor,active,lang);
 if((op==='slash'||op==='fr')&&anchor===active){
  const match=/(?:^|[$=+,\-({\[])\s*([A-Za-z0-9;]+)$/.exec(text.slice(Math.max(0,active-512),active));
  const raw=match?.[1];
  if(raw?.includes(';')){
   const value=require('./greek.cjs').expand(raw);
   if(!value)return;
   const from=active-raw.length,end=from+value.length;
   const wrapped=base(text.slice(0,from)+value+text.slice(active),end,end,lang,'fr');
   if(wrapped?.from===from&&wrapped.to===end)return {...wrapped,to:active};
   return;
  }
 }
 // Ctrl+/ can consume a complete compact root as one numerator.
 // Reuse the ordinary fraction reader to verify the exact operand and
 // keep the result reproducible if the denominator outruns insertion.
 if(op==='fr'&&anchor===active&&/(?:^|[$=+,\-({\[\s])rt /.test(text.slice(Math.max(0,active-512),active))){
  const root=base(text,anchor,active,lang,'write');
  if(root&&text.startsWith('rt ',root.from)&&root.to===active){
   const value=require('./notation.cjs').complete(text.slice(root.from,active));
   if(value&&!value.includes('=')&&value.startsWith('\\sqrt{')&&value===root.parts.join('')){
    const expanded=text.slice(0,root.from)+value+text.slice(active);
    const end=root.from+value.length;
    const wrapped=base(expanded,end,end,lang,'fr');
    if(wrapped?.from===root.from&&wrapped.to===end)return {...wrapped,to:active};
   }
  }
 }
 if(op==='slash'){
  if(anchor===active&&text[active-1]==='/'&&/[$=+,(\s{]/.test(text[active-2]||'')){
   const probe=text.slice(0,active-1)+'fr'+text.slice(active);
   const empty=base(probe,active+1,active+1,lang,'write');
   if(empty?.from===active-1)return {...empty,to:active};
  }
  if(anchor!==active||!/[a-zA-Z0-9})\]']/.test(text[active-1]||''))return;
  // Leave pending shorthand literal until the explicit commit.
  if(base(text,anchor,active,lang,'write'))return;
  const p=base(text,anchor,active,lang,'fr');
  if(p&&p.from<active)return p;
  return;
 }
 if((op==='write'||op==='tab')&&anchor===active){
  if(text.slice(active-2,active)==='//'&&/[$=+,(\s{]/.test(text[active-3]||'')){
   const probe=text.slice(0,active-2)+'fr'+text.slice(active);
   const empty=base(probe,active,active,lang,'write');
   if(empty?.from===active-2)return empty;
  }
  const line=text.slice(Math.max(0,active-512),active).split(/[$\n]/).at(-1);
  if(line.includes(';;')&&!/(?:^|[=(\[+,\-\s])(?:fr|rt|sum|int|pm) /.test(line))return greek(text,active,lang);
  const p=base(text,anchor,active,lang,'write');
  if(op==='tab'&&p){
   const s=text.slice(p.from,p.to);
   // Never reinterpret ordinary slash notation on Tab.
   if(s.includes('/')&&!s.includes('@')&&!/^(?:fr|rt|sum|int|pm) /.test(s))return;
  }
  return p;
 }
 return base(text,anchor,active,lang,op,fresh);
}
module.exports={prepare,rewrite};
