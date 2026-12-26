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
 const tab=()=>run('ultraSnips.nestedTab');
 for(const [head,args,field] of [
  ['int01',['tk2'],'t'],['int 0 1',['f(\\theta)'],'\\theta'],['pd',['f(u)'],'u'],
  ['cpd',['G(T,V)','T'],'V'],['sum1n binom ',['m'],'i'],['int01 ? ?',['tk2'],'x'],
  ['\\sum_{j=1}^{n} binom',['m'],'j']
 ]){
  const ed=await open('$'+head+'§$');
  await run('ultraSnips.tab');
  for(const arg of args){await type(arg);await tab();}
  assert.equal(ed.document.getText(ed.selection),field,head+' '+ed.document.getText()+' '+ed.selection.active.character);
  if(head==='int01'){
   assert.equal(ed.document.getText(),'$\\int_{0}^{1} t^{2}\\mathrm{d}t$');
   await tab();
   assert.equal(ed.selection.active.character,ed.document.getText().length-1);
   await run('undo');
   assert.equal(ed.document.getText(),'$\\int_{0}^{1} t^{2}\\mathrm{d}x$');
  }
  if(head==='pd'){
   await type('z');
   await run('jumpToPrevSnippetPlaceholder');
   await type('f(v)');
   await tab();
   assert.equal(ed.document.getText(ed.selection),'z');
  }
  await close();
 }
 for(const [prior,head,args,want] of [
  ['f(t)','int01',[],['f(t)']],['','pd',['f(t,u)'],['t','u']],
  ['\\lim_{u\\to \\infty}','lim',['u'],['\\infty']],
  ['\\sum_{k=1}^{m}','sum',['k1'],['m']]
 ]){
  const ed=await open((prior?'$'+prior+'$ ':'')+'$'+head+'§$');
  await run('ultraSnips.tab');
  for(const arg of args){await type(arg);await tab();}
  const items=await completions(ed);
  for(const value of want){
   const hit=items.find(item=>item.insertText===value);
   assert.ok(hit,JSON.stringify([head,ed.document.getText(),items.map(i=>i.label)]));
   assert.ok((hit.range.replacing??hit.range).isEqual(ed.selection),head);
  }
  if(head==='pd'){
   await run('ultraSnips.nearby');
   const version=ed.document.version;
   for(let i=0;i<20 && ed.document.version===version;i++){
    await new Promise(resolve=>setTimeout(resolve,75));
    await run('acceptSelectedSuggestion');
   }
   await run('ultraSnips.internal.waitForIdle');
   assert.equal(ed.document.getText(),'$\\frac{\\partial f(t,u)}{\\partial t}$');
  }
  await close();
 }
 {
  const ed=await open('$int01§$');
  await run('ultraSnips.tab');
  await type('1+tk2');
  await tab();
  assert.ok(ed.selection.isEmpty);
  assert.equal(ed.document.getText().slice(ed.selection.active.character),'\\mathrm{d}x$');
  await tab();
  assert.equal(ed.document.getText(ed.selection),'t');
  await close();
 }
 {
  const ed=await open('$sum§$');
  await run('ultraSnips.tab');
  await type('j1');
  await tab();
  assert.equal(ed.document.getText(ed.selection),'n');
  await tab();
  await type('j1');
  assert.equal(ed.document.getText(),'$\\sum_{j=1}^{n}j_{1}$');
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
  const stepped=await open('$pd§$');
  await run('ultraSnips.tab');
  await type('f(u)');
  await tab();
  assert.equal(stepped.document.getText(stepped.selection),'x');
  await close();
  const nested=await open('$int01§$');
  await run('ultraSnips.tab');
  await type('sqrt');await tab();
  assert.equal(nested.document.getText(),'$\\int_{0}^{1} \\sqrt{}\\mathrm{d}x$');
  await type('t');await tab();await tab();
  assert.equal(nested.document.getText(nested.selection),'x');
  await close();
 }finally{await config.update('contextualParameters',prev,v.ConfigurationTarget.Global);}
 console.log('SEMANTIC DEFAULTS AND CONTEXT COMPLETION PASS');
};
