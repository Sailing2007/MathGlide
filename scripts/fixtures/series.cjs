const v=require('vscode'),assert=require('node:assert/strict');
module.exports=async()=>{
 const run=v.commands.executeCommand;
 const type=async text=>{await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
 const tab=async()=>{await run('ultraSnips.nestedTab');};
 for(const [code,text,last] of [
  ['ivec','(X_{1}-\\mu)/\\sigma','(X_{n}-\\mu)/\\sigma'],
  ['seq','i^2+1','n^2+1'],['pivec','X','X_{n}'],['rvec','Y_i+1','Y_{n}+1'],['prvec','X_{i}+Y_{i}','X_{n}+Y_{n}'],
  ['iseq','frac aj@ bj@+1','\\frac{a_{n}}{b_{n+1}}'],
  ['iseq','Tk1','T^{n}'],['iseq','T^{1}','T^{n}'],['iseq','X_{1}-1','X_{n}-1'],['dmat','d_i^{2}','d_{n}^{2}'],
  ['matmn','B_{i,j}+1','B_{m,n}+1'],['detk','A_{1,1}','A_{k,k}'],
  ['ivec','keys','\\frac{X_{n}}{s}']
 ]){
  const d=await v.workspace.openTextDocument({language:'markdown',content:'$'+code+'$'});
  const e=await v.window.showTextDocument(d);
  e.selection=new v.Selection(0,code.length+1,0,code.length+1);
  const mark=()=>{const at=d.offsetAt(e.selection.active);return d.getText().slice(0,at)+'§'+d.getText().slice(at);};
  await run('ultraSnips.tab');
  if(text==='keys'){
   for(const key of 'X1//s')await type(key);
   await tab();
  } else if(text.startsWith('(')){
   await type('(');
   for(const c of 'X1-;m')await type(c);
   if(mark().includes('§)'))await tab();
   else await type(')');
   await type('/');
   for(const c of ';s')await type(c);
  } else await type(text);
  await tab();
  console.log('SERIES',code,JSON.stringify(mark()));
  assert.ok(d.getText().replaceAll(' ','').includes(last),mark());
  assert.ok(mark().endsWith('§$'),mark());
  assert.ok(e.selection.isEmpty);
  if(code==='ivec'&&text!=='keys'){
   assert.ok(d.getText().replaceAll(' ','').includes('(X_{2}-\\mu)/\\sigma'),mark());
   assert.equal((d.getText().match(/\)/g)||[]).length,3);
   await run('undo');
   assert.ok(d.getText().includes('x_{2}'),mark());
  }
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 for(const code of ['ivec','iseq']){
  const d=await v.workspace.openTextDocument({language:'markdown',content:'align2'});
  const e=await v.window.showTextDocument(d);
  e.selection=new v.Selection(0,6,0,6);
  await run('ultraSnips.tab');
  await run('workbench.action.focusActiveEditorGroup');
  assert.equal(v.window.activeTextEditor,e);
  await type(code);
  assert.ok(d.getText().includes(code),d.getText());
  await tab();
  await type('Y_{i}+1');await tab();
  console.log('SERIES nested',code,JSON.stringify(d.getText()),e.selection.active.line,e.selection.active.character);
  assert.ok(d.getText().includes('Y_{n}+1'),d.getText());
  await tab();await type('z');
  assert.ok(d.getText().includes('&= z'),d.getText());
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 const d=await v.workspace.openTextDocument({language:'markdown',content:'$ivec$'});
 const e=await v.window.showTextDocument(d);
 e.selection=new v.Selection(0,5,0,5);
 await run('ultraSnips.tab');
 await tab();
 assert.equal(d.getText(e.selection),'x_{2}');
 await run('jumpToPrevSnippetPlaceholder');
 assert.equal(d.getText(e.selection),'x_{1}');
 for(const x of ['A','B','C']) {await type(x);await tab();}
 assert.ok(d.getText().includes('A \\\\')&&d.getText().includes('B \\\\')&&d.getText().includes('C\n'),d.getText());
 console.log('SERIES independent PASS');
 await run('workbench.action.revertAndCloseActiveEditor');
};
