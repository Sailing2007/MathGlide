const assert=require('node:assert/strict');
const v=require('vscode');
module.exports=async function projection(){
 const run=v.commands.executeCommand;
 const type=async text=>{await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
 for(const inline of [false,true]){
  const d=await v.workspace.openTextDocument({language:'markdown',content:inline?'im':'投影 $U_{1} = $'});
  const e=await v.window.showTextDocument(d);
  const pos=d.positionAt(d.getText().length-(inline?0:1));
  e.selection=new v.Selection(pos,pos);
  if(inline)await run('ultraSnips.tab');
  const mark=()=>d.getText().slice(0,e.selection.active.character)+'|'+d.getText().slice(e.selection.active.character);
  const tab=async()=>{await run('ultraSnips.nestedTab');};
  for(const c of '//sqrt')await type(c);
  await tab();await type('n');await tab();
  await type('(');
  if(!mark().includes('|)')){await type(')');await run('cursorLeft');}
  for(const c of 'Xbar-;m')await type(c);
  assert.ok(mark().endsWith('\\mu|)}{}$'),mark());
  if(inline){await tab();await tab();}
  else{
   await tab();
   assert.ok(mark().endsWith(')|}{}$'),mark());
   await run('leaveSnippet');
   await run('ultraSnips.tab');
  }
  assert.ok(mark().endsWith(')}{|}$'),mark());
  for(const c of ';s')await type(c);
  assert.ok(d.getText().endsWith(')}{\\sigma}$'),mark());
  await run('workbench.action.revertAndCloseActiveEditor');
 }
};
