const vscode = require('vscode');
const assert = require('node:assert/strict');
module.exports = async function fractions() {
 const run = vscode.commands.executeCommand;
 const type = async text => {
  await run('type',{text});
  await run('ultraSnips.internal.waitForIdle');
 };
 for(const prefix of ['', 'x', 'part']){
  const d=await vscode.workspace.openTextDocument({language:'markdown',content:'$'+prefix+'$'});
  const e=await vscode.window.showTextDocument(d);
  e.selection=new vscode.Selection(0,prefix.length+1,0,prefix.length+1);
  if(prefix==='part'){
   await run('ultraSnips.tab');await type('x');await type('/');
   assert.equal(d.getText(),'$\\frac{\\partial x}{}$');
  }else{
   await run('type',{text:'/'});await run('type',{text:'/'});
   await run('ultraSnips.internal.waitForIdle');
   assert.equal(d.getText(),'$\\frac{'+prefix+'}{}$');
  }
  console.log('fraction-test','rapid/inline',prefix,'PASS');
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 for(const [prefix,keys,expected] of [
  ['','//','\\frac{}{}'],['x','/','\\frac{x}{}'],['x','//','\\frac{x}{}'],
  ['a\\mathrm{d}x','/','a\\frac{\\mathrm{d}x}{}'],['a\\partial x','/','a\\frac{\\partial x}{}'],
  ['a∂x','/','a\\frac{∂x}{}'],['ff','','ff'],
 ]){
  const d=await vscode.workspace.openTextDocument({language:'markdown',content:'$'+prefix+'$'});
  const e=await vscode.window.showTextDocument(d);
  e.selection=new vscode.Selection(0,prefix.length+1,0,prefix.length+1);
  if(keys==='')assert.equal(await run('ultraSnips.expandSnippet'),false);
  for(const key of keys) await type(key);
  assert.equal(d.getText(),'$'+expected+'$',prefix+keys+' produced '+d.getText());
  if(keys){
   assert.equal(e.selection.active.character,d.getText().indexOf('{}')+1);
   if(!prefix){
    await type('u');await run('ultraSnips.nestedTab');
   }
   await type('v');
   assert.ok(d.getText().endsWith(prefix?'}{v}$':'{u}{v}$'),d.getText());
  }
  console.log('fraction-test',prefix+keys,'PASS');
  await run('workbench.action.revertAndCloseActiveEditor');
 }
};
