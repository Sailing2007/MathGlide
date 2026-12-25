const v=require('vscode'), assert=require('node:assert/strict');
module.exports=async function revisit(){
 const run=v.commands.executeCommand;
 const type=async text=>{await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
 const tab=()=>run('ultraSnips.tab'), next=()=>run('ultraSnips.nestedTab');
 const back=()=>run('ultraSnips.returnToMath');
 const close=()=>run('workbench.action.revertAndCloseActiveEditor');
 async function open(text,language='markdown'){
  const d=await v.workspace.openTextDocument({language,content:text.replace('§','')});
  const e=await v.window.showTextDocument(d);
  const p=d.positionAt(text.indexOf('§'));
  e.selection=new v.Selection(p,p);
  return ()=>{const i=d.offsetAt(e.selection.active);return d.getText().slice(0,i)+'§'+d.getText().slice(i);};
 }
 for(const [code,out] of [['xx','times'],['inn','in'],['iff','Leftrightarrow']]){
  for(const gap of ['',' ']){
   const mark=await open('$'+code+'§'+gap+'$');
   await tab();await type('a');
   assert.equal(mark(),'$\\'+out+' a§$');
   await close();
  }
 }
 const m=await open('前 $sqrt§$ 后 $z$');
 await tab();await type('ab');await next();
 await type('+');await type('/');await type('/');
 await type('x');await next();await type('y');await next();
 console.log('REVISIT',m());
 assert.ok(m().endsWith('\\frac{x}{y}§$ 后 $z$'),m());
 await back();assert.ok(m().includes('{y§}'),m());
 await back();assert.ok(m().includes('{x§}'),m());
 await run('deleteLeft');await type('long');
 await back();assert.ok(m().includes('ab}§+'),m());
 await back();assert.ok(m().includes('ab§}'),m());
 await run('deleteLeft');
 await tab();assert.ok(m().includes('a}§+'),m());
 await tab();assert.ok(m().includes('{long§}'),m());
 await tab();assert.ok(m().includes('{y§}'),m());
 await tab();await tab();assert.ok(m().includes('$§ 后'),m());
 await new Promise(r=>setTimeout(r,250));
 await back();await back();assert.ok(m().includes('{y§}'),m());
 await close();
 console.log('REVISIT PASS');
 for(const [language,code,expected] of [
  ['markdown','table3x2','| 列1 | 列2 |\n| --- | --- |'],['latex','table','\\begin{tabular}{ccc}'],
  ['markdown','flow','flowchart TD'],['markdown','seqd','sequenceDiagram'],['markdown','mind','mindmap'],
  ['markdown','code','python'],['markdown','fold','<details>'],['latex','fig','\\includegraphics'],
  ['latex','enum','\\item'],['latex','item','\\item']
 ]){
  const mark=await open(code+'§',language);
  await tab();
  const content=()=>mark().replace('§','');
  assert.ok(content().includes(expected),mark());
  if(code==='table3x2'){
   for(let i=1;i<=8;i++){await type(String(i));await next();}
   assert.equal(content(),'| 1 | 2 |\n| --- | --- |\n| 3 | 4 |\n| 5 | 6 |\n| 7 | 8 |\n');
  }
  await close();
 }
 console.log('STRUCTURES PASS');
};
