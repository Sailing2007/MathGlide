const v=require('vscode'),assert=require('node:assert/strict');
module.exports=async function ranking(){
 const run=v.commands.executeCommand;
 const clear=()=>run('ultraSnips.clearSuggestionHistory');
 const close=()=>run('workbench.action.revertAndCloseActiveEditor');
 const open=async before=>{
  const doc=await v.workspace.openTextDocument({language:'markdown',content:before+'$'});
  const ed=await v.window.showTextDocument(doc);
  const pos=doc.positionAt(before.length);
  ed.selection=new v.Selection(pos,pos);
  return ed;
 };
 const top=async before=>{
  const ed=await open(before);
  const {items}=await run('vscode.executeCompletionItemProvider',ed.document.uri,ed.selection.active);
  const first=items.find(i=>i.sortText==='000');
  await close();
  assert.ok(first,before);
  return first;
 };
 const accept=async ed=>{
  const version=ed.document.version;
  await run('ultraSnips.nearby');
  for(let i=0;i<20 && ed.document.version===version;i++){
   await new Promise(resolve=>setTimeout(resolve,75));
   await run('acceptSelectedSuggestion');
  }
  await run('ultraSnips.internal.waitForIdle');
  assert.ok(ed.document.version>version,'suggestion accepted');
 };
 const config=v.workspace.getConfiguration('ultraSnips');
 const old=config.inspect('personalizedSuggestions').globalValue;
 try{
  await clear();
  const base=(await top('$co')).insertText;
  assert.ok(typeof base!=="string" || base.trim()!=="\\cosh");
  await open('$cosh');
  await run('ultraSnips.tab');
  await close();
  assert.equal((await top('$co')).insertText.trim(),'\\cosh');
  assert.equal((await top('$cos')).insertText.trim(),'\\cos');
  assert.equal((await top('$\\cos x+co')).insertText.trim(),'\\cos');
  assert.equal((await top('$\\text{\\cos}+co')).insertText.trim(),'\\cosh');
  const predicted=await open('$co');
  await accept(predicted);
  assert.equal(predicted.document.getText().replace(/ /g,''),'$\\cosh$');
  await close();
  await clear();
  assert.deepEqual((await top('$co')).insertText,base);
  const nearby=await open('$x_{j}$ $x');
  await accept(nearby);
  assert.equal(nearby.document.getText(),'$x_{j}$ $x_{j}$');
  await close();
  assert.equal((await top('$x_{j}+x_{i}$ $x')).insertText,'x_{j}');
  assert.equal((await top('$x_{j}$ $x_{i}+x')).insertText,'x_{i}');
  const ed=await open('$pd f(u,t) ');
  await accept(ed);
  assert.equal(ed.document.getText(),'$pd f(u,t) u$');
  await close();
  assert.equal((await top('$int01 f(t,u) ')).insertText,'u');
  assert.equal((await top('$pd f(t,v) ')).insertText,'t');
  await config.update('personalizedSuggestions',false,v.ConfigurationTarget.Global);
  assert.equal((await top('$int01 f(t,u) ')).insertText,'t');
  const off=await open('$pd f(u,t) ');
  await accept(off);
  await close();
  await config.update('personalizedSuggestions',true,v.ConfigurationTarget.Global);
  assert.equal((await top('$int01 f(t,u) ')).insertText,'t');
  await open('$sum1n aji');
  await run('ultraSnips.tab');
  await close();
  assert.equal((await top('$su')).label.description.split(' ')[0],'sum');
 }finally{
  await config.update('personalizedSuggestions',old,v.ConfigurationTarget.Global);
  await clear();
 }
 console.log('SESSION RANKING PASS');
};
