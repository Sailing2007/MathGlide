const v=require('vscode'),assert=require('node:assert/strict');
module.exports=async function sequences(){
 const run=v.commands.executeCommand;
 const type=async text=>{await run('type',{text}); await run('ultraSnips.internal.waitForIdle');};
 const F=(n,d)=>'\\frac{'+n+'}{'+d+'}';
 for(const [keys,expected] of [
  ['1/2,1/2',F('1','2')+','+F('1','2§')],
  ['1/2|,1/2',F('1','2')+','+F('1','2§')],
  ['1/2，3/4;5/6',F('1','2')+'，'+F('3','4')+';'+F('5','6§')],
  ['1/2+1/3+1/4',F('1','2+'+F('1','3+'+F('1','4§')))],
  ['1/2+1/3,4/5',F('1','2+'+F('1','3'))+','+F('4','5§')],
  ['x,/', 'x,/§'],['x,//a|b','x,'+F('a','b§')],
  ['//1|2,3/4',F('1','2')+','+F('3','4§')],
  ['1/2,3/4|/', F('1','2')+','+F(F('3','4'),'§')],
 ]){
  const d=await v.workspace.openTextDocument({language:'markdown',content:'$a $'});
  const e=await v.window.showTextDocument(d);
  await run("workbench.action.focusActiveEditorGroup");
  assert.equal(v.window.activeTextEditor,e);
  e.selection=new v.Selection(0,3,0,3);
  for(const key of keys) {
   if(key==='|') await run('ultraSnips.nestedTab');
   else await type(key);
  }
  const at=d.offsetAt(e.selection.active);
  const mark=d.getText().slice(0,at)+'§'+d.getText().slice(at);
  console.log('SEQUENCE',keys,mark);
  assert.equal(mark,'$a '+expected+'$');
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 for(const [initial,keys,expected] of [
  ['align2','1/2,1/2',F('1','2')+','+F('1','2')],
  ['$a $','1/2,1/2',F('1','2')+','+F('1','2')],
  ['$a $','1/2\\,x',F('1','2\\,x')],
 ]){
  const d=await v.workspace.openTextDocument({language:'markdown',content:initial});
  const e=await v.window.showTextDocument(d);
  await run("workbench.action.focusActiveEditorGroup");
  assert.equal(v.window.activeTextEditor,e);
  const aligned=initial==='align2';
  const pos=aligned?6:3;
  e.selection=new v.Selection(0,pos,0,pos);
  if(aligned)await run('ultraSnips.tab');
  for(const key of keys)await run('type',{text:key});
  await run('ultraSnips.internal.waitForIdle');
  console.log('SEQUENCE rapid',keys,JSON.stringify(d.getText()));
  assert.ok(d.getText().includes(expected),d.getText());
  if(aligned){
   await run('ultraSnips.nestedTab');
   await run('ultraSnips.nestedTab');
   await type('z');
   assert.ok(d.getText().includes(expected+' &= z'),d.getText());
  }
  await run('workbench.action.revertAndCloseActiveEditor');
 }
};
