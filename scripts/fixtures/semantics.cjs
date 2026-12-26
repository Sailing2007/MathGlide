const v=require('vscode'),assert=require('node:assert/strict');
module.exports=async function semantics(){
 const run=v.commands.executeCommand;
 const close=()=>run('workbench.action.revertAndCloseActiveEditor');
 const type=async text=>{await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
 const open=async marked=>{
  const doc=await v.workspace.openTextDocument({language:'markdown',content:marked.replace('§','')});
  const ed=await v.window.showTextDocument(doc);
  const pos=doc.positionAt(marked.indexOf('§'));
  ed.selection=new v.Selection(pos,pos);
  return ed;
 };
 const completions=async (ed,key)=>(await run('vscode.executeCompletionItemProvider',ed.document.uri,ed.selection.active,key)).items;
 {
  const ed=await open('$§$');
  for(const c of 'int01 tk2')await type(c);
  await run('ultraSnips.tab');
  assert.equal(ed.document.getText(),'$\\int_{0}^{1} t^{2}\\mathrm{d}t$');
  assert.equal(ed.document.getText(ed.selection),'t');
  await run('ultraSnips.nestedTab');
  assert.equal(ed.selection.active.character,ed.document.getText().length-1);
  await run('undo');
  assert.equal(ed.document.getText(),'$int01 tk2$');
  await close();
 }
 for(const [input,field] of [
  ['pd f(u)','u'],['cpd G(T,V) T','V'],['int01 f(u,t)','x'],['int01 tk2 ?','x'],
  ['sum1n binom n','i'],['sum1n binom n ?','k']
 ]){
  const ed=await open('$'+input+'§$');
  await run('ultraSnips.tab');
  assert.equal(ed.document.getText(ed.selection),field,input);
  if(input==='pd f(u)'){
   await type('z');
   assert.equal(ed.document.getText(),'$\\frac{\\partial f(u)}{\\partial z}$');
  }
  await close();
 }
 for(const [input,want,trigger] of [
  ['$f(t)$ `$f(z)$` $pd f §$','t'],
  ['$cpd G(T,p) T §$','p'],
  ['$int01 \\theta §$','\\theta'],
  ['$\\lim_{u\\to \\infty}$ $lim u §$','\\infty'],
  ['$\\sum_{k=1}^{m}$ $sum k1 §$','m'],
  ['$sumk1n a§$','a_{k}'],
  ['$\\sum_{j=1}^{n} b_§$','b_{j}','_']
 ]){
  const ed=await open(input);
  const items=await completions(ed,trigger);
  const hit=items.find(item=>item.insertText===want);
  assert.ok(hit,JSON.stringify([input,items.map(i=>i.label)]));
  assert.equal(hit.sortText,'000',input);
  if(input.includes('theta')){
   assert.ok((hit.range.replacing??hit.range).isEmpty,'preserve preceding control word');
  }
  if(input.includes('sumk1n')){
   const range=hit.range.replacing??hit.range;
   assert.equal(ed.document.getText(range),'a');
   await ed.edit(b=>b.replace(range,hit.insertText));
   await run('ultraSnips.tab');
   assert.equal(ed.document.getText(),'$\\sum_{k=1}^{n} a_{k}$');
  }
  await close();
 }
 const config=v.workspace.getConfiguration('ultraSnips');
 const prev=config.inspect('contextualParameters').globalValue;
 try{
  await config.update('contextualParameters',false,v.ConfigurationTarget.Global);
  const ed=await open('$int01 tk2§$');
  await run('ultraSnips.tab');
  assert.equal(ed.document.getText(ed.selection),'x');
  await close();
 }finally{await config.update('contextualParameters',prev,v.ConfigurationTarget.Global);}
 console.log('SEMANTIC DEFAULTS AND CONTEXT COMPLETION PASS');
};
