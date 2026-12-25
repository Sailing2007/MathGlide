const assert=require('node:assert/strict');
const v=require('vscode');
module.exports=async function checkDelimiters(){
 const run=v.commands.executeCommand;
 const type=async text=>{await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
 for(const [l,r] of [['(',')'],['[',']']]){
  const d=await v.workspace.openTextDocument({language:'markdown',content:'$$\nI_{L} = '+l+'C_{1}'+r+'\n$$'});
  const e=await v.window.showTextDocument(d);
  const pos=d.positionAt(d.getText().lastIndexOf(r));
  e.selection=new v.Selection(pos,pos);
  await type('/');await type('L');
  await run('ultraSnips.nestedTab');
  const at=()=>d.offsetAt(e.selection.active);
  const marked=()=>d.getText().slice(0,at())+'|'+d.getText().slice(at());
  console.log('DELIMITER',marked().split('\n')[1]);
  assert.equal(at(),d.getText().indexOf(' \\right'+r),marked());
  await type('+x');
  assert.ok(d.getText().includes('{L}+x \\right'+r),marked());
  await run('ultraSnips.tab');
  assert.equal(at(),d.getText().lastIndexOf(r)+1,marked());
  await run('workbench.action.revertAndCloseActiveEditor');
 }
};
