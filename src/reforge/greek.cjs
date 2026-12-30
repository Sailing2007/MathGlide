'use strict';
// Static spelling for the standalone parser. check-search verifies every
// entry against the built-in catalog, including variants and capitals.
const letters={
 a:'alpha',b:'beta',g:'gamma',d:'delta',e:'epsilon',z:'zeta',h:'eta',q:'theta',i:'iota',
 k:'kappa',l:'lambda',m:'mu',n:'nu',x:'xi',p:'pi',r:'rho',s:'sigma',t:'tau',
 u:'upsilon',f:'phi',c:'chi',y:'psi',w:'omega',D:'Delta',S:'Sigma',G:'Gamma',L:'Lambda',W:'Omega',
 F:'Phi',P:'Pi',Q:'Theta',U:'Upsilon',X:'Xi',Y:'Psi',
 ';e':'varepsilon',';f':'varphi',';k':'varkappa',';p':'varpi',';q':'vartheta',';r':'varrho',';s':'varsigma'
};
const codes=new Map(Object.entries(letters).map(([key,name])=>[name,';'+key]));
function normalize(raw){
 return raw.replace(/\\([A-Za-z]+)(?:\{\})?/g,(all,name)=>codes.get(name)??all);
}
function expand(raw){
 if(!/^[a-zA-Z0-9;_^{}().'-]+$/.test(raw))return;
 const value=raw.replace(/;(;?[a-zA-Z])(?:j\{([A-Za-z0-9]+)\}|j?([0-9]+)|j([a-zA-Z])|(sr|cb))?/g,
  (all,key,group,digits,index,power,at)=>{
   const name=key==='O'?'Omega':letters[key];
   if(!name)return all;
   const sub=group||digits||index;
   const suffix=sub?'_{'+sub+'}':power?'^{'+(power==='sr'?2:3)+'}':
    /[A-Za-z]/.test(raw[at+all.length]||'')?' ':'';
   return '\\'+name+suffix;
  });
 if(!value.includes(';'))return value;
}
module.exports={expand,normalize,names:new Set(codes.keys())};
