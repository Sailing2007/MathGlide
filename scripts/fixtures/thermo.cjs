const v=require('vscode'),assert=require('node:assert/strict');
module.exports=async function thermo(){
 const run=v.commands.executeCommand;
 const close=()=>run('workbench.action.revertAndCloseActiveEditor');
 const type=async text=>{await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
 const tab=()=>run('ultraSnips.tab'),next=()=>run('ultraSnips.nestedTab');
 async function open(marked){
  const d=await v.workspace.openTextDocument({language:'markdown',content:marked.replace('§','')});
  const e=await v.window.showTextDocument(d);
  const go=i=>{e.selection=new v.Selection(d.positionAt(i),d.positionAt(i));};
  go(marked.indexOf('§'));
  return ()=>{const i=d.offsetAt(e.selection.active);return d.getText().slice(0,i)+'§'+d.getText().slice(i);};
 }
 const left='log e frac xjikS kL',factor='frac {\\Delta_{fus}Hjm,i k*} R',diff='(frac 1 T-frac 1 Tjm,i)';
 const short=left+'='+factor+diff;
 const mixed='\\ln \\frac{xji kS}{xji kL}=\\frac{\\Delta_{fus}Hjm,i k*}{R}\\left(\\frac{1}{T}-\\frac{1}{Tjm,i}\\right)';
 const expected='$\\ln \\frac{x_{i}^{S}}{x_{i}^{L}}=\\frac{\\Delta_{fus}H_{m,i}^{*}}{R}\\left( \\frac{1}{T}-\\frac{1}{T_{m,i}} \\right)§$';
 for(const chunks of [[short],[short.replace(factor,"frac {;D jfus Hjm,i k*} R")],[mixed],[left+'=',factor,diff],[left,'='+factor+'(frac 1 T','-frac 1 Tjm,i)']]){
  const state=await open(chunks[0]===mixed?'$'+mixed+'§$':'$§$');
  for(const chunk of chunks){
   if(chunk.includes(';D')){
    for(const c of chunk){await run('workbench.action.focusActiveEditorGroup');await type(c);}
    assert.equal(state(),'$'+short.replace('_{fus}',' jfus ')+'§$');
   }else if(chunk!==mixed){await type(chunk);}
   await tab();
   if(chunk===left+'='){assert.equal(state(),expected.split('=')[0]+'=§$');}
   if(chunk===factor){assert.equal(state(),expected.split('\\left')[0]+'§$');}
  }
  assert.equal(state(),chunks[0]===mixed?expected.replace('( ','(').replace(' \\right','\\right'):expected);
  await close();
 }
 for(const live of [true,false]){
  const state=await open(live?'$RT log e §$':'$RT log e \\frac{xji kS§}{}$');
  if(live){for(const c of '//xji kS')await type(c);}
  const step=live?next:tab;
  await step();
  assert.equal(state(),'$RT log e \\frac{x_{i}^{S}§}{}$');
  await step();
  assert.equal(state(),'$RT \\ln \\frac{x_{i}^{S}}{§}$');
  for(const c of 'xji kL')await type(c);
  await step();
  assert.equal(state(),'$RT \\ln \\frac{x_{i}^{S}}{x_{i}^{L}§}$');
  await step();await tab();
  await type('表示');
  assert.equal(state(),'$RT \\ln \\frac{x_{i}^{S}}{x_{i}^{L}}$ 表示§');
  await close();
 }
 {
  const state=await open('$\\ln \\frac{x_{i}^{S}}{x_{i}^{L}}=\\frac{\\Delta_{fus}H_{m,i}^{*}}{R}\\left(\\frac{1}{T}-1§\\right)$');
  for(const c of '/Tjm,')await type(c);
  assert.ok(state().endsWith('\\frac{1}{Tjm,§}\\right)$'),state());
  await type('i');await next();
  assert.ok(state().endsWith('\\frac{1}{T_{m,i}§}\\right)$'),state());
  await close();
 }
 for(const [text,gap] of [['中文',' '],['a',' '],['3',' '],['。',''],[',',''],[' ','']]){
  const state=await open('设 $x§$');
  await tab();assert.equal(state(),'设 $x$§');
  await type(text);
  assert.equal(state(),'设 $x$'+gap+text+'§');
  await close();
 }
 {
  const state=await open('$\\frac{1}{§}$');
  await type('n');await tab();await tab();await type('结果');
  assert.equal(state(),'$\\frac{1}{n}$ 结果§');
  await close();
 }
 {
  const state=await open('设 $x§$');
  await type('=1');await tab();await type('成立');
  assert.equal(state(),'设 $x = 1$ 成立§');
  await run('undo');await run('ultraSnips.internal.waitForIdle');
  assert.equal(state().replace('§',''),'设 $x = 1$');
  await close();
 }
 {
  const config=v.workspace.getConfiguration('ultraSnips'),old=config.inspect('spaceAfterInlineMath').globalValue;
  try{
   await config.update('spaceAfterInlineMath',false,v.ConfigurationTarget.Global);
   const state=await open('$x§$');
   await tab();await type('值');
   assert.equal(state(),'$x$值§');
   await close();
  }finally{await config.update('spaceAfterInlineMath',old,v.ConfigurationTarget.Global);}
 }
 {
  const state=await open('$ek{frac ? n-frac ? m}§$');
  await tab();assert.equal(state(),'$e^{\\frac{§}{n}-\\frac{}{m}}$');
  await type('xji');await next();assert.equal(state(),'$e^{\\frac{x_{i}}{n}-\\frac{§}{m}}$');
  await type('y');await next();assert.equal(state(),'$e^{\\frac{x_{i}}{n}-\\frac{y}{m}}§$');
  await close();
 }
 {
  const state=await open('$ek{frac ? ?}§$');
  await tab();assert.equal(state(),'$e^{\\frac{§}{}}$');
  await type('xji');await next();assert.equal(state(),'$e^{\\frac{x_{i}}{§}}$');
  await type('n');await next();assert.equal(state(),'$e^{\\frac{x_{i}}{n}}§$');
  await close();
 }
 for(const live of [false,true]){
  const state=await open(live?'$mat2 ? ? ? ?§$':'$mat2 xj1kS kL j2 kL§$');
  await tab();
  if(live){
   for(const text of ['xj1kS','kL','j2','kL']){await type(text);await next();}
   assert.ok(state().includes('x_{2}^{L}§'),state());
   await next();
  }
  assert.equal(state(),'$\\begin{bmatrix} x_{1}^{S} & x_{1}^{L} \\\\ x_{2}^{S} & x_{2}^{L} \\end{bmatrix}§$');
  await close();
 }
 {
  const state=await open('$mat2 {int01 {frac ? n-frac 1 m} t} ? {sum1n aji} 1§$');
  await tab();assert.ok(state().includes('\\frac{§}{n}-\\frac{1}{m}'),state());
  await type('t');await next();assert.ok(state().includes('\\mathrm{d}t & § '),state());
  await type('b');await next();assert.ok(state().endsWith('\\end{bmatrix}§$'),state());
  await close();
 }
 {
  const state=await open('$mat2 {int01 ? t} ? {sum1n aji} 1§$');
  await tab();assert.ok(state().includes('\\int_{0}^{1} §\\mathrm{d}t'),state());
  await type('tk2');await next();assert.ok(state().includes('t^{2}\\mathrm{d}t & § '),state());
  await type('b');await next();
  assert.ok(state().endsWith('b \\\\ \\sum_{i=1}^{n} a_{i} & 1 \\end{bmatrix}§$'),state());
  await close();
 }
 {
  const state=await open('$$\ncases2 {sum1n aji} x>0 0 {x\\le0}§\n$$');
  await tab();
  assert.equal(state(),'$$\n\\begin{cases} \\sum_{i=1}^{n} a_{i} & x>0 \\\\ 0 & x\\le0 \\end{cases}§\n$$');
  await run('undo');
  assert.ok(state().includes('cases2 {sum1n aji}'),state());
  await close();
 }
 console.log('THERMO PASS');
};
