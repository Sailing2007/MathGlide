const assert=require('node:assert/strict');
const v=require('vscode');
module.exports=async function distribution(){
 const run=v.commands.executeCommand;
 for(const [input,expected] of [
  ['X~','X\\sim '],['X sim'],['iid','\\overset{\\mathrm{i.i.d.}}{\\sim}'],
  ['xsim','\\overset{}{\\sim}'],['rxn','\\xrightarrow{}'],['\\~'],['~~']
 ]){
  const d=await v.workspace.openTextDocument({language:'markdown',content:'$'+input+'$'});
  const e=await v.window.showTextDocument(d);
  e.selection=new v.Selection(0,input.length+1,0,input.length+1);
  if(expected){
   await run('ultraSnips.tab');
   assert.equal(d.getText(),'$'+expected+'$',input);
   if(input==='xsim'||input==='rxn'){
    await run('type',{text:'P'});
    await run('ultraSnips.nestedTab');
    assert.ok(d.getText().includes('{P}'));
    assert.equal(e.selection.active.character,d.getText().length-1);
   }
  }else assert.equal(await run('ultraSnips.expandSnippet'),false);
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 const d=await v.workspace.openTextDocument({language:'markdown',content:'$X$'});
 const e=await v.window.showTextDocument(d);
 e.selection=new v.Selection(0,2,0,2);
 for(const text of '~='){
  await run('type',{text});
  await run('ultraSnips.internal.waitForIdle');
 }
 assert.equal(d.getText(),'$X\\approx $');
 await run('workbench.action.revertAndCloseActiveEditor');
 console.log('DISTRIBUTION PASS');
};
